// Drum playback end-to-end tests: Beat Maker drums under the Track Master /
// Baby DAW transport and Chord Rider's Play, in headless Chromium:
//   BASE_URL=http://127.0.0.1:8787 node tests/e2e/drums.test.mjs
// Every drum hit and note the app schedules is recorded with its AudioContext
// start time, so a test can check that the drums keep playing, on the song's
// beat (against the chord onsets), for as long as the song plays.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const DESKTOP = { viewport: { width: 1400, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
let failures = 0, passes = 0;

// ---- Fixtures ----
function toneWavBase64(seconds = 0.4, rate = 22050) {
  const n = Math.round(seconds * rate), buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 330 * i / rate) * Math.exp(-6 * i / n) * 12000), 44 + i * 2);
  return buf.toString('base64');
}
// MIDI.js soundfont: every note gets the same short tone (pitch does not matter here).
const SOUNDFONT = (() => {
  const names = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'], tone = `data:audio/wav;base64,${toneWavBase64()}`;
  let body = 'if (typeof(MIDI) === "undefined") var MIDI = {};\nMIDI.Soundfont = MIDI.Soundfont || {};\nMIDI.Soundfont.test = {\n';
  for (let midi = 21; midi <= 108; midi++) body += `"${names[midi % 12]}${Math.floor(midi / 12) - 1}": "${tone}",\n`;
  return body + '}\n';
})();
// Tags each decoded buffer with the URL it was fetched from, then records every
// buffer source started on a live AudioContext: drum samples by file name,
// everything else (SoundFont notes) as "note"; `when` is its start time, `now`
// the time it was scheduled. A source stopped before it starts is "cancelled".
const INSTRUMENT = `(() => {
  const urlOf = new WeakMap(), arrayBuffer = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = async function () { const r = await arrayBuffer.call(this); try { urlOf.set(r, this.url); } catch {} return r; };
  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (data, ...rest) {
    const url = urlOf.get(data) || '';
    return decode.call(this, data, ...rest).then(b => { try { b.__url = url; } catch {} return b; });
  };
  window.__hits = [];
  const start = AudioBufferSourceNode.prototype.start, stop = AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.start = function (when = 0, ...a) {
    if (this.context instanceof AudioContext) {
      const m = /assets\\/drums\\/([\\w-]+)\\.wav/.exec(this.buffer?.__url || '');
      window.__hits.push(this.__hit = { id: m ? m[1] : 'note', when, now: this.context.currentTime });
    }
    return start.call(this, when, ...a);
  };
  AudioBufferSourceNode.prototype.stop = function (when = 0, ...a) {
    if (this.__hit && Math.max(when, this.context.currentTime) <= this.__hit.when) this.__hit.cancelled = true;
    return stop.call(this, when, ...a);
  };
})();`;

// ---- Harness ----
let browser;
async function withPage(device, fn, { path = '/?workspace=baby-daw', drumDelayMs = 0 } = {}) {
  const context = await browser.newContext({ ...device, serviceWorkers: 'block' });
  await context.route('https://gleitz.github.io/**', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: SOUNDFONT }));
  if (drumDelayMs) await context.route('**/assets/drums/**', async route => { await new Promise(r => setTimeout(r, drumDelayMs)); await route.continue(); });
  await context.addInitScript({ content: INSTRUMENT });
  const page = await context.newPage(), errors = [];
  page.touch = !!device.hasTouch;
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('dialog', d => d.accept());
  try {
    await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.CRPCore && window.CRPParts && window.CRPBeatMaker);
    await page.waitForTimeout(700); // let the app finish restoring its startup project
    await fn(page);
    assert.deepEqual(errors, [], 'page errors');
  } finally { await context.close(); }
}
async function test(name, fn) {
  try { await fn(); passes++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.log(`  FAIL ${name}\n       ${String(e.message).split('\n').join('\n       ')}`); }
}

// ---- Page helpers ----
const press = (page, locator) => page.touch ? locator.tap() : locator.click();
const tap = (page, selector) => press(page, page.locator(selector).first());
const audioNow = page => page.evaluate(() => window.CRPAudio.context().currentTime);
const hits = page => page.evaluate(() => window.__hits.filter(h => !h.cancelled));
// A song of four 4-beat chords with one Track Master drum region [0,16) that
// plays a kick on every beat. Options: bpm, song end marker, an extra disabled
// Lead part that is longer than the song.
async function loadSong(page, { bpm = 120, endBeat = null, longDisabledLead = false } = {}) {
  await page.evaluate(({ bpm, endBeat, longDisabledLead }) => {
    const box = document.getElementById('bpmInput'); box.value = String(bpm); box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('loopToggle').checked = true;
    const snap = window.CRPCore.snapshot(); snap.rows = [['C', 'F', 'G', 'C'].map(value => ({ type: 'chord', value, durationBeats: 4 }))];
    const beat = window.CRPBeatMaker.getBeat(); beat.enabled = true; beat.muted = false; beat.solo = false; beat.bars = 1;
    for (const id of Object.keys(beat.tracks)) beat.tracks[id] = beat.tracks[id].map(() => []);
    beat.tracks.kick1[0] = [0, 16, 32, 48];
    window.CRPBeatMaker.setBeat(beat, { persist: false });
    const items = [{ id: 'chord-1', type: 'chord', name: 'Chords 1', enabled: true, volume: .85, data: snap }];
    if (longDisabledLead) items.push({ id: 'lead-1', type: 'lead', name: 'Lead 1', enabled: false, volume: .8, sound: 'acoustic_grand_piano', resolution: 16, bars: 5, barsMode: 'fixed', events: [] });
    window.CRPParts.loadProject({ parts: { items, loadedChordPartId: 'chord-1', activePartId: 'chord-1', songEndBeat: endBeat, drumEvents: [{ id: 'drums-1', startBeat: 0, durationBeats: 16, patternOffsetBeats: 0, pattern: beat }] } });
    window.CRPBeatMaker.setBeat(beat, { persist: false });
  }, { bpm, endBeat, longDisabledLead });
  await page.waitForTimeout(200);
}
async function openTrackMaster(page) {
  await page.evaluate(() => window.CRPParts.openTrackMaster());
  await page.waitForSelector('.vox-drum-event');
}
async function playTrackMaster(page) {
  await page.evaluate(() => { window.__hits.length = 0; });
  await tap(page, '#voxPlayTransportBtn');
  await page.waitForFunction(() => window.CRPParts.getPlaybackTiming().ready);
}
// Chord onsets: note starts more than 50 ms apart begin a new chord. `since`:
// only notes scheduled from then on (this playback, not one stopped before).
function chordOnsets(all, since = -Infinity) {
  const times = all.filter(h => h.id === 'note' && h.now >= since).map(h => h.when).sort((a, b) => a - b), out = [];
  for (const t of times) if (!out.length || t - out[out.length - 1] > 0.05) out.push(t);
  return out;
}
// Kicks between `from` and `to` (AudioContext seconds) must land on the song's
// beats, measured from the chord that was sounding (or, before the first chord
// of this playback, the next one), with none missing. `since`: when this
// playback started (chords from before a pause or Stop do not count).
function assertKicksOnBeat(all, from, to, beatSec, label, { tolerance = 0.003, since = -Infinity } = {}) {
  const onsets = chordOnsets(all, since);
  assert.ok(onsets.length, `${label}: no chords played`);
  const kicks = all.filter(h => h.id === 'kick-1' && h.when >= from && h.when < to).map(h => h.when).sort((a, b) => a - b);
  const expected = Math.round((to - from) / beatSec);
  assert.ok(kicks.length >= expected - 1 && kicks.length <= expected + 1, `${label}: ${kicks.length} kicks between ${from.toFixed(2)}s and ${to.toFixed(2)}s, expected ~${expected} (one per beat)`);
  for (const k of kicks) {
    const chord = onsets.filter(o => o <= k + tolerance).pop() ?? onsets[0];
    const beats = (k - chord) / beatSec, off = Math.abs(beats - Math.round(beats)) * beatSec;
    assert.ok(off <= tolerance, `${label}: kick at ${k.toFixed(3)}s is ${(off * 1000).toFixed(1)} ms off the beat (${beats.toFixed(3)} beats after the chord at ${chord.toFixed(3)}s)`);
  }
}
async function playWindow(page, ms) {
  const from = await audioNow(page);
  await page.waitForTimeout(ms);
  return { from, to: await audioNow(page) };
}
async function doubleTapDrumRegion(page) {
  const box = await page.locator('.vox-drum-event').first().boundingBox();
  const x = box.x + Math.min(40, box.width / 3), y = box.y + box.height / 2;
  if (page.touch) { await page.touchscreen.tap(x, y); await page.waitForTimeout(80); await page.touchscreen.tap(x, y); }
  else await page.mouse.dblclick(x, y);
  await page.waitForSelector('#crpBeatModal.open');
}

// ---- Tests ----
// The reported bug: drums stop during Track Master playback and do not come
// back. Editing a drum region (or previewing in Beat Maker) stopped the song's
// drums, and nothing restarted them once the editor closed.
async function drumsSurviveRegionEditing(page) {
  await loadSong(page, { bpm: 120 });
  await openTrackMaster(page);
  await playTrackMaster(page);
  await page.waitForTimeout(1000);
  await doubleTapDrumRegion(page);
  let w = await playWindow(page, 2100);
  assertKicksOnBeat(await hits(page), w.from + 0.6, w.to, 0.5, 'while the drum region editor is open');
  // An edit made in the editor is heard in the playing song.
  const snareAt = await audioNow(page);
  await tap(page, '#crpBeatGrid .crp-step[data-drum="snare1"][data-canonical="32"]');
  await page.waitForTimeout(2600);
  assert.ok((await hits(page)).some(h => h.id === 'snare-1' && h.when > snareAt + 0.1), 'the edited pattern plays in the song');
  // Preview silences the song's drums; stopping it brings them back on the beat.
  await tap(page, '#crpPreview'); await page.waitForTimeout(1200); await tap(page, '#crpPreview');
  w = await playWindow(page, 2100);
  assertKicksOnBeat(await hits(page), w.from + 0.6, w.to, 0.5, 'after Preview stops');
  await tap(page, '#crpBeatSave');
  await page.waitForFunction(() => !document.getElementById('crpBeatModal').classList.contains('open'));
  w = await playWindow(page, 2600);
  assertKicksOnBeat(await hits(page), w.from + 0.6, w.to, 0.5, 'after the editor closes');
  assert.ok(await page.evaluate(() => window.CRPParts.isPlaying()), 'the song is still playing');
  // Pause/resume from between two beats and Stop -> Play stay on the beat.
  await page.waitForTimeout(370);
  await tap(page, '#voxPauseTransportBtn');
  const pausedAt = await audioNow(page); await page.waitForTimeout(500);
  let since = await audioNow(page);
  assert.ok(!(await hits(page)).some(h => h.id !== 'note' && h.when > pausedAt + 0.05 && h.when < since), 'no drums while paused');
  await tap(page, '#voxPlayTransportBtn');
  await page.waitForFunction(() => window.CRPParts.getPlaybackTiming().ready);
  w = await playWindow(page, 2600);
  assertKicksOnBeat(await hits(page), w.from + 0.3, w.to, 0.5, 'after pause/resume', { since });
  await tap(page, '#voxStopTransportBtn'); await page.waitForTimeout(400);
  since = await audioNow(page);
  await tap(page, '#voxPlayTransportBtn');
  await page.waitForFunction(() => window.CRPParts.getPlaybackTiming().ready);
  w = await playWindow(page, 2600);
  assertKicksOnBeat(await hits(page), w.from + 0.3, w.to, 0.5, 'after Stop -> Play', { since });
  await tap(page, '#voxStopTransportBtn');
  const stoppedAt = await audioNow(page); await page.waitForTimeout(900);
  assert.ok(!(await hits(page)).some(h => h.id !== 'note' && h.when > stoppedAt + 0.05), 'no drums after Stop');
}

// A song whose end is not on the drum grid (a vocal clip or a dragged end
// marker) repeated with the drums a little later on every pass.
async function drumsStayOnBeatAcrossRepeats(page) {
  await loadSong(page, { bpm: 240, endBeat: 13.97 });
  await openTrackMaster(page);
  await playTrackMaster(page);
  const start = await audioNow(page);
  await page.waitForTimeout(14500); // four passes through the 3.5 s song
  assertKicksOnBeat(await hits(page), start + 0.3, await audioNow(page), 0.25, 'over four repeats');
  await tap(page, '#voxStopTransportBtn');
}

// A live edit handed Beat Maker a repeat point that counted a disabled part,
// while the transport repeats at the end of what is playing.
async function drumsRepeatWithTheTransportAfterEdits(page) {
  await loadSong(page, { bpm: 240, longDisabledLead: true });
  await openTrackMaster(page);
  await playTrackMaster(page);
  await page.waitForTimeout(800);
  await page.evaluate(() => { const v = document.querySelector('.vox-track-volume-input[data-drum-track]'); v.value = '55'; v.dispatchEvent(new Event('input', { bubbles: true })); v.dispatchEvent(new Event('change', { bubbles: true })); });
  const w = await playWindow(page, 9000); // more than two passes through the 4 s song
  assertKicksOnBeat(await hits(page), w.from + 0.6, w.to, 0.25, 'after a live edit');
  await tap(page, '#voxStopTransportBtn');
}

// Drums switched off when Play was pressed never started when switched back on.
async function drumsSwitchedOnDuringPlaybackJoin(page) {
  await loadSong(page, { bpm: 120 });
  await openTrackMaster(page);
  const drumsBox = '.vox-drum-region-row .vox-track-label input[type=checkbox]';
  await tap(page, drumsBox);
  assert.equal(await page.evaluate(() => window.CRPBeatMaker.getBeat().enabled), false, 'drums are off');
  await playTrackMaster(page);
  await page.waitForTimeout(1000);
  assert.ok(!(await hits(page)).some(h => h.id === 'kick-1'), 'no drums while they are off');
  await tap(page, drumsBox);
  await page.waitForTimeout(300);
  const w = await playWindow(page, 3000);
  assertKicksOnBeat(await hits(page), w.from, w.to, 0.5, 'after switching the drums on');
  await tap(page, '#voxStopTransportBtn');
}

// Stop pressed while the drum samples were still loading left the drums
// playing on their own.
async function stopWhileDrumsLoad(page) {
  await loadSong(page, { bpm: 120 });
  await openTrackMaster(page);
  await page.evaluate(() => { window.__hits.length = 0; });
  await tap(page, '#voxPlayTransportBtn');
  await page.waitForTimeout(300);
  await tap(page, '#voxStopTransportBtn');
  await page.waitForTimeout(3000);
  assert.equal(await page.evaluate(() => window.CRPParts.isPlaying()), false);
  assert.deepEqual((await hits(page)).filter(h => h.id !== 'note').length, 0, 'no drums after Stop');
  assert.equal(await page.evaluate(() => window.CRPBeatMaker.isMainPlaying()), false, 'Beat Maker is not playing');
  await playTrackMaster(page);
  const w = await playWindow(page, 2000);
  assertKicksOnBeat(await hits(page), w.from + 0.3, w.to, 0.5, 'Play after that');
  await tap(page, '#voxStopTransportBtn');
}

// Chord Rider's own Play button drives the same transport and drums.
async function chordRiderPlayDrums(page) {
  await page.evaluate(() => {
    const box = document.getElementById('bpmInput'); box.value = '120'; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('loopToggle').checked = true;
    const snap = window.CRPCore.snapshot(); snap.rows = [['C', 'F', 'G', 'C'].map(value => ({ type: 'chord', value, durationBeats: 4 }))];
    window.CRPCore.apply(snap); window.CRPParts.syncActiveChord();
    const beat = window.CRPBeatMaker.getBeat(); beat.enabled = true; beat.bars = 1;
    for (const id of Object.keys(beat.tracks)) beat.tracks[id] = beat.tracks[id].map(() => []);
    beat.tracks.kick1[0] = [0, 16, 32, 48];
    window.CRPBeatMaker.setBeat(beat, { persist: true });
    window.__hits.length = 0;
  });
  await page.waitForTimeout(300);
  await tap(page, '#playAllBtn');
  await page.waitForFunction(() => window.CRPParts.getPlaybackTiming().ready);
  const w = await playWindow(page, 9000); // past the 8 s repeat
  assertKicksOnBeat(await hits(page), w.from + 0.3, w.to, 0.5, 'Chord Rider Play');
  await tap(page, '#playAllBtn');
  const stoppedAt = await audioNow(page); await page.waitForTimeout(900);
  assert.ok(!(await hits(page)).some(h => h.id !== 'note' && h.when > stoppedAt + 0.05), 'no drums after Stop');
}

// Swing: the off-beats play late, the grid stays straight. At 120 BPM (0.5 s a beat) a closed hat on
// every 8th and a ride on every 16th: shuffle puts the off-beat 8th on the last triplet (+1/3 s) and the
// 16ths 1-e-& on triplets; 16th swing pushes the off-beat 16ths. Also: the new cymbals (ride, ride bell,
// crash) play, and Track Master's region (Chord Rider Play) and the Studio MIDI follow the swing.
async function drumSwing(page) {
  await page.evaluate(() => {
    const box = document.getElementById('bpmInput'); box.value = '120'; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('loopToggle').checked = true;
    const snap = window.CRPCore.snapshot(); snap.rows = [['C', 'F', 'G', 'C'].map(value => ({ type: 'chord', value, durationBeats: 4 }))];
    window.CRPCore.apply(snap); window.CRPParts.syncActiveChord();
    const beat = window.CRPBeatMaker.getBeat(); beat.enabled = true; beat.bars = 1; beat.feel = 'normal';
    for (const id of Object.keys(beat.tracks)) beat.tracks[id] = beat.tracks[id].map(() => []);
    beat.tracks.kick1[0] = [0, 16, 32, 48]; beat.tracks.chh[0] = [0, 8, 16, 24, 32, 40, 48, 56];
    beat.tracks.ride[0] = [0, 4, 8]; beat.tracks.rideBell[0] = [16]; beat.tracks.crash[0] = [32];
    window.CRPBeatMaker.setBeat(beat, { persist: true });
  });
  const check = async (swing, hatOff, rideOffs) => {
    await tap(page, '#crpBeatBtn'); await page.waitForSelector('#crpBeatModal.open');
    await page.selectOption('#crpSwing', swing);
    await tap(page, '#crpBeatSave');
    await page.waitForFunction(() => !document.getElementById('crpBeatModal').classList.contains('open'));
    assert.equal(await page.evaluate(() => window.CRPBeatMaker.getBeat().swing), swing, 'the swing is saved with the beat');
    await page.evaluate(() => { window.__hits.length = 0; });
    await tap(page, '#playAllBtn');
    await page.waitForFunction(() => window.CRPParts.getPlaybackTiming().ready);
    await page.waitForTimeout(2900);
    await tap(page, '#playAllBtn'); await page.waitForTimeout(300);
    const all = (await hits(page)).filter(h => h.id !== 'note').sort((a, b) => a.when - b.when);
    const at = id => all.filter(h => h.id === id).map(h => h.when);
    const k0 = at('kick-1')[0];
    assert.ok(k0 != null, `${swing}: a kick`);
    const rel = id => at(id).map(t => +(t - k0).toFixed(3)).filter(x => x > -1e-3 && x < 2 - 1e-3);
    assert.deepEqual(rel('closed-hat'), [0, 1, 2, 3].flatMap(b => [b * .5, b * .5 + hatOff]).map(x => +x.toFixed(3)), `${swing}: the 8th-note hats`);
    assert.deepEqual(rel('ride'), rideOffs.map(x => +x.toFixed(3)), `${swing}: the ride 16ths`);
    assert.deepEqual(rel('ride-bell'), [.5], `${swing}: the ride bell on 2`);
    assert.deepEqual(rel('crash'), [1], `${swing}: the crash on 3`);
  };
  await check('shuffle', 1 / 3, [0, 1 / 6, 1 / 3]);
  await check('swing16', .25, [0, .58 * .25, .25]);
  await check('light', .3, [0, .15, .3]);
  await check('straight', .25, [0, .125, .25]);
  // The Studio MIDI follows the swing: the off-beat hat 2/3 of a beat in (320 of 480 ticks).
  const ticks = await page.evaluate(() => {
    const b = window.CRPBeatMaker.getBeat(); b.swing = 'shuffle'; window.CRPBeatMaker.setBeat(b, { persist: true });
    return window.CRPBeatMaker.swingOffsetSteps(b, 8);
  });
  assert.ok(Math.abs(ticks - 8 / 3) < 1e-9, `shuffle pushes the off-beat 8th by 8/3 64ths (got ${ticks})`);
}

// The Beat Generator offers Scale Rider's genres and styles, starts on the style last
// picked in Scale Rider, and every style at every complexity makes a beat.
async function beatGeneratorGenres(page) {
  const lists = await page.evaluate(() => ({ sr: window.ScaleRider.genres(), bm: window.CRPBeatMaker.getStyles() }));
  const sorted = o => Object.fromEntries(Object.keys(o).sort().map(g => [g, [...o[g]].sort()]));
  assert.deepEqual(sorted(lists.bm), sorted(lists.sr), 'the same genres and styles as Scale Rider');
  // Pick Jazz • Bossa Nova in Scale Rider, then open the Beat Maker.
  await tap(page, '#scaleRiderBtn');
  await tap(page, '.sr-choice[data-g="Jazz"]');
  await tap(page, '.sr-choice[data-s="Bossa Nova"]');
  await page.waitForSelector('.sr-prog-list');
  await page.evaluate(() => document.querySelectorAll('.sr-layer').forEach(l => l.remove()));
  await tap(page, '#crpBeatBtn'); await page.waitForSelector('#crpBeatModal.open');
  assert.deepEqual(await page.evaluate(() => [document.getElementById('crpBeatGenre').value, document.getElementById('crpBeatStyle').value]), ['Jazz', 'Bossa Nova'], 'starts on the Scale Rider style');
  const genres = await page.$$eval('#crpBeatGenre option', os => os.map(o => o.value));
  assert.deepEqual(genres, Object.keys(lists.sr).sort(), 'the genre list');
  // Change genre/style in the Beat Maker: Blues • 12-Bar, Busy. Randomize: a shuffle beat.
  await page.selectOption('#crpBeatGenre', 'Blues');
  assert.deepEqual(await page.$$eval('#crpBeatStyle option', os => os.map(o => o.value)), [...lists.sr.Blues].sort(), 'the Blues styles');
  await page.selectOption('#crpBeatStyle', '12-Bar');
  await page.selectOption('#crpBeatComplexity', 'busy');
  await tap(page, '#crpRandomizeBeat');
  assert.equal(await page.$eval('#crpSwing', e => e.value), 'shuffle', 'a blues shuffle swings');
  assert.match(await page.$eval('#crpBeatStatus', e => e.textContent), /Blues • 12-Bar • busy/);
  await tap(page, '#crpBeatSave');
  // Reopened, it stays on the Beat Maker's own choice (newer than Scale Rider's).
  await tap(page, '#crpBeatBtn'); await page.waitForSelector('#crpBeatModal.open');
  assert.deepEqual(await page.evaluate(() => [document.getElementById('crpBeatGenre').value, document.getElementById('crpBeatStyle').value]), ['Blues', '12-Bar']);
  await tap(page, '#crpBeatSave');
  // Every style, every complexity: hits; patterns with a two-bar clave get two bars; signature parts.
  const r = await page.evaluate(() => {
    const bm = window.CRPBeatMaker, st = bm.getStyles(), out = { empty: [], beats: {} };
    for (const g of Object.keys(st)) for (const s of st[g]) for (const cx of ['simple', 'medium', 'busy']) {
      const b = bm.generateBeat({ genre: g, style: s, complexity: cx }); let n = 0;
      for (const id in b.tracks) for (let i = 0; i < b.bars; i++) n += b.tracks[id][i].length;
      if (!n) out.empty.push(`${g}|${s}|${cx}`);
      if (cx === 'simple') out.beats[`${g}|${s}`] = { swing: b.swing, bars: b.bars, t: Object.fromEntries(Object.entries(b.tracks).map(([id, bars]) => [id, bars[0]])) };
    }
    out.legacy = (bm.generateBeat({ style: 'trap', complexity: 'medium' }), bm.getStyleChoice());
    return out;
  });
  assert.deepEqual(r.empty, [], 'every style makes a beat');
  assert.deepEqual(r.legacy, { genre: 'Rap', style: 'Trap' }, 'the older one-word styles still work');
  const b = r.beats;
  assert.deepEqual(b['Reggae|Roots'].t.kick1, [32], 'one drop: the kick on 3 only');
  assert.deepEqual(b['EDM|House'].t.kick2, [0, 16, 32, 48], 'house: four on the floor');
  assert.deepEqual(b['Latin|Reggaeton'].t.snare3, [12, 24, 44, 56], 'reggaeton: the dembow');
  assert.deepEqual(b['Jazz|Standards'].t.ride, [0, 16, 24, 32, 48, 56], 'jazz: the ride pattern');
  assert.equal(b['Jazz|Standards'].swing, 'shuffle');
  assert.equal(b['Jazz|Bossa Nova'].swing, 'straight');
  assert.equal(b['Latin|Salsa'].bars, 2, 'salsa: two bars for the clave');
  assert.equal(b['Rap|Boom Bap'].swing, 'swing16');
}

// Feel: half time plays the pattern at half speed, double time at twice. Pattern: kick on 1, snare on 2
// and 4. At 120 BPM a normal pattern bar is 2 s; half time 4 s (snare on song beats 3 and 7), double 1 s.
// Chosen in the editor; heard in Chord Rider's Play and in Track Master (the drum region follows).
async function drumFeel(page) {
  await page.evaluate(() => {
    const box = document.getElementById('bpmInput'); box.value = '120'; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('loopToggle').checked = true;
    const snap = window.CRPCore.snapshot(); snap.rows = [['C', 'F', 'G', 'C', 'C', 'F', 'G', 'C'].map(value => ({ type: 'chord', value, durationBeats: 4 }))];
    window.CRPCore.apply(snap); window.CRPParts.syncActiveChord();
    const beat = window.CRPBeatMaker.getBeat(); beat.enabled = true; beat.bars = 1;
    for (const id of Object.keys(beat.tracks)) beat.tracks[id] = beat.tracks[id].map(() => []);
    beat.tracks.kick1[0] = [0]; beat.tracks.snare1[0] = [16, 48];
    window.CRPBeatMaker.setBeat(beat, { persist: true });
  });
  const check = async (feel, barSec) => {
    await tap(page, '#crpBeatBtn'); await page.waitForSelector('#crpBeatModal.open');
    await page.selectOption('#crpFeel', feel);
    await tap(page, '#crpBeatSave');
    await page.waitForFunction(() => !document.getElementById('crpBeatModal').classList.contains('open'));
    assert.equal(await page.evaluate(() => window.CRPBeatMaker.getBeat().feel), feel, 'the feel is saved with the beat');
    await page.evaluate(() => { window.__hits.length = 0; });
    await tap(page, '#playAllBtn');
    await page.waitForFunction(() => window.CRPParts.getPlaybackTiming().ready);
    await page.waitForTimeout(Math.max(4600, barSec * 2000 + 600));
    await tap(page, '#playAllBtn'); await page.waitForTimeout(300);
    const all = (await hits(page)).filter(h => h.id !== 'note').sort((a, b) => a.when - b.when);
    const kicks = all.filter(h => h.id === 'kick-1').map(h => h.when), snares = all.filter(h => h.id === 'snare-1').map(h => h.when);
    assert.ok(kicks.length >= 2, `${feel}: ${kicks.length} kicks`);
    for (let i = 1; i < kicks.length; i++) assert.ok(Math.abs(kicks[i] - kicks[i - 1] - barSec) < 0.004, `${feel}: kicks ${(kicks[i] - kicks[i - 1]).toFixed(3)} s apart, expected ${barSec} s`);
    const k0 = kicks[0], after = snares.filter(t => t > k0 - 1e-3 && t < k0 + barSec - 1e-3).map(t => +(t - k0).toFixed(3));
    assert.deepEqual(after, [barSec / 4, barSec * 3 / 4].map(x => +x.toFixed(3)), `${feel}: snares after the kick`);
  };
  await check('half', 4);
  await check('double', 1);
  await check('normal', 2);
  // Track Master: the first drum region is long enough to hold a half-time pattern bar (8 beats).
  await page.evaluate(() => { const b = window.CRPBeatMaker.getBeat(); b.feel = 'half'; window.CRPBeatMaker.setBeat(b, { persist: true }); });
  await page.waitForTimeout(200);
  const region = await page.evaluate(() => window.CRPParts.capture().drumEvents);
  assert.ok(region.length, 'a drum region');
  assert.equal(region[0].pattern.feel, 'half', 'the drum region keeps the feel');
  assert.ok(region[0].durationBeats >= 8, `region ${region[0].durationBeats} beats`);
}

// Track Master loop: 🔁 makes a loop, the ⟦ ⟧ markers are dragged to beats 4–10, and with Repeat off the
// song repeats that section: kicks only on each bar's beat 1, so they come 4 beats then 2 beats apart.
// Chords restart with the loop. L toggles it; it is saved with the song; turning it off ends the repeat.
async function trackMasterLoop(page) {
  await loadSong(page, { bpm: 120 });
  await page.evaluate(() => {
    document.getElementById('loopToggle').checked = false;
    const beat = window.CRPBeatMaker.getBeat(); for (const id of Object.keys(beat.tracks)) beat.tracks[id] = beat.tracks[id].map(() => []);
    beat.tracks.kick1[0] = [0]; window.CRPBeatMaker.setBeat(beat, { persist: false });
    window.CRPParts.loadProject({ parts: { ...window.CRPParts.capture(), drumEvents: [{ id: 'drums-1', startBeat: 0, durationBeats: 16, patternOffsetBeats: 0, pattern: beat }] } });
    window.CRPBeatMaker.setBeat(beat, { persist: false });
  });
  await openTrackMaster(page);
  // The ruler names bars beside the beat numbers: beat 5 is Bar 2.
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.vox-ruler-bar')].slice(0, 3).map(e => e.textContent)), ['Bar 1', 'Bar 2', 'Bar 3']);
  await tap(page, '#voxLoopBtn');
  assert.equal(await page.evaluate(() => window.CRPParts.capture().loop.on), true, 'Loop on');
  // Drag the end marker to beat 10, then the start marker to beat 4. Like a finger on a phone: scroll the
  // marker into view, drag at most 3 beats at a time.
  const loopNow = () => page.evaluate(() => { const l = window.CRPParts.capture().loop; return [l.start, l.end]; });
  const drag = async (sel, target) => {
    const edge = sel.includes('end') ? 1 : 0;
    for (let guard = 0; guard < 8; guard++) {
      const cur = (await loopNow())[edge]; if (Math.abs(cur - target) < 1e-6) return;
      const next = cur + Math.max(-3, Math.min(3, target - cur));
      const geo = await page.evaluate(([lo]) => {
        const sc = document.getElementById('voxTimelineScroller'), l = window.CRPParts.capture().loop, band = document.getElementById('voxLoopBand');
        const ppb = band.getBoundingClientRect().width / (l.end - l.start); sc.scrollLeft = Math.max(0, (lo - .5) * ppb);
        const r = band.getBoundingClientRect(); return { ppb, zero: r.left - l.start * ppb };
      }, [Math.min(cur, next)]);
      await page.waitForTimeout(80);
      const h = await page.locator(sel).boundingBox(), from = { x: h.x + h.width / 2, y: h.y + h.height / 2 }, toX = from.x + (next - cur) * geo.ppb;
      if (page.touch) {
        const fire = (type, x) => page.evaluate(([type, x, y]) => { const target = type === 'pointerdown' ? document.elementFromPoint(x, y) : window; target.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 })); }, [type, x, from.y]);
        await fire('pointerdown', from.x); for (let i = 1; i <= 8; i++) await fire('pointermove', from.x + (toX - from.x) * i / 8); await fire('pointerup', toX);
      } else { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(toX, from.y, { steps: 8 }); await page.mouse.up(); }
      await page.waitForTimeout(150);
    }
  };
  await drag('.vox-loop-handle.end', 10);
  await drag('.vox-loop-handle.start', 4);
  assert.deepEqual(await loopNow(), [4, 10]);
  await page.evaluate(() => { document.getElementById('voxTimelineScroller').scrollLeft = 0; });
  await playTrackMaster(page);
  const w = await playWindow(page, 7600);
  const all = await hits(page), kicks = all.filter(h => h.id === 'kick-1' && h.when >= w.from - .3 && h.when < w.to).map(h => h.when).sort((a, b) => a - b);
  const gaps = kicks.slice(1).map((k, i) => +(k - kicks[i]).toFixed(2));
  assert.ok(gaps.length >= 3, `kicks: ${gaps.length + 1}`);
  for (let i = 0; i < gaps.length; i++) assert.ok(Math.abs(gaps[i] - (i % 2 ? 1 : 2)) < .01, `kick gaps ${gaps.join(', ')} (expected 2, 1, 2, 1…: beats 4 and 8, then back to 4)`);
  // Chords: F (beat 4) and G (beat 8) alternate; the song never reaches C at beat 12.
  const onsets = chordOnsets(all).filter(t => t >= kicks[0] - .01);
  const og = onsets.slice(1).map((k, i) => +(k - onsets[i]).toFixed(2));
  for (let i = 0; i < Math.min(og.length, 4); i++) assert.ok(Math.abs(og[i] - (i % 2 ? 1 : 2)) < .02, `chord gaps ${og.join(', ')}`);
  // L turns the loop off: the song then plays on to its end and stops (Repeat is off).
  await page.keyboard.press('l'); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.CRPParts.capture().loop.on), false, 'L turns it off');
  await page.waitForTimeout(5200);
  assert.equal(await page.evaluate(() => window.CRPParts.isPlaying()), false, 'without the loop the song ends');
  const saved = await page.evaluate(() => window.CRPParts.capture().loop);
  assert.deepEqual([saved.start, saved.end], [4, 10], 'the markers are kept (saved with the song)');
}

browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
console.log(`Drum playback e2e tests against ${BASE}`);
try {
  await test('desktop: Track Master drums keep playing through drum-region editing, Preview, pause and Stop -> Play', () => withPage(DESKTOP, drumsSurviveRegionEditing));
  await test('phone: Track Master drums keep playing through drum-region editing, Preview, pause and Stop -> Play', () => withPage(PHONE, drumsSurviveRegionEditing));
  await test('desktop: drums stay on the beat across repeats when the song end is between drum steps', () => withPage(DESKTOP, drumsStayOnBeatAcrossRepeats));
  await test('phone: drums stay on the beat across repeats when the song end is between drum steps', () => withPage(PHONE, drumsStayOnBeatAcrossRepeats));
  await test('desktop: drums repeat with the transport after a live edit (longer disabled part)', () => withPage(DESKTOP, drumsRepeatWithTheTransportAfterEdits));
  await test('desktop: drums switched on during playback join on the beat', () => withPage(DESKTOP, drumsSwitchedOnDuringPlaybackJoin));
  await test('phone: drums switched on during playback join on the beat', () => withPage(PHONE, drumsSwitchedOnDuringPlaybackJoin));
  await test('desktop: Stop while the drum samples load leaves no drums playing', () => withPage(DESKTOP, stopWhileDrumsLoad, { drumDelayMs: 1500 }));
  await test('desktop: Chord Rider Play plays the drums on the beat and Stop stops them', () => withPage(DESKTOP, chordRiderPlayDrums, { path: '/' }));
  await test('desktop: Track Master loop: drag the markers, the section repeats (drums and chords), L turns it off', () => withPage(DESKTOP, trackMasterLoop));
  await test('phone: Track Master loop: drag the markers, the section repeats (drums and chords), L turns it off', () => withPage(PHONE, trackMasterLoop));
  await test('desktop: Feel plays the pattern at half time and double time (chosen in the drum editor)', () => withPage(DESKTOP, drumFeel, { path: '/' }));
  await test('phone: Feel plays the pattern at half time and double time (chosen in the drum editor)', () => withPage(PHONE, drumFeel, { path: '/' }));
  await test('phone: Chord Rider Play plays the drums on the beat and Stop stops them', () => withPage(PHONE, chordRiderPlayDrums, { path: '/' }));
  await test('desktop: Swing plays the off-beats late (shuffle, 16th, light); ride, ride bell and crash play', () => withPage(DESKTOP, drumSwing, { path: '/' }));
  await test('phone: Swing plays the off-beats late (shuffle, 16th, light); ride, ride bell and crash play', () => withPage(PHONE, drumSwing, { path: '/' }));
  await test('phone: the Beat Generator has Scale Rider\'s genres and styles and starts on the last one picked there', () => withPage(PHONE, beatGeneratorGenres, { path: '/' }));
  await test('desktop: the Beat Generator has Scale Rider\'s genres and styles and starts on the last one picked there', () => withPage(DESKTOP, beatGeneratorGenres, { path: '/' }));
} finally { await browser.close(); }
console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
