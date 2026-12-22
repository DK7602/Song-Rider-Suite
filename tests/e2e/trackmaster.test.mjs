// Track Master works as a DAW on a phone, a tablet and a computer: real taps (touch) and clicks + keys
// (desktop) on a small song, checking the song data after each action. Copy / cut / paste (also where you
// tap on a track), delete, split, undo / redo, Multi Select, range Select (also by finger), moving and
// resizing clips, keyboard shortcuts, transport, mute / solo and recording a vocal take.
//   BASE_URL=http://127.0.0.1:8787 node tests/e2e/trackmaster.test.mjs   (DEVICE=phone|tablet|desktop, ONLY=<name part>)
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const DEV = {
  phone: { ...devices['Pixel 7'] },
  tablet: { ...devices['iPad (gen 7)'], defaultBrowserType: undefined },
  desktop: { viewport: { width: 1400, height: 900 } },
};
delete DEV.tablet.defaultBrowserType;
const which = (process.env.DEVICE || process.argv[2] || 'all') === 'all' ? Object.keys(DEV) : [process.env.DEVICE || process.argv[2]];
const ONLY = process.env.ONLY || '';
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const results = [];
for (const dev of which) {
  const touch = !!DEV[dev].hasTouch;
  const run = async (name, fn) => {
    if (ONLY && !name.includes(ONLY)) return;
    const ctx = await b.newContext({ ...DEV[dev], permissions: ['microphone'] });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|status of 40[14]/.test(m.text())) errors.push(m.text()); });
    let res;
    try {
      await page.goto(`${BASE}/?workspace=baby-daw`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.CRPParts && window.CRPBeatMaker); await page.waitForTimeout(700);
      await setup(page);
      const h = helpers(page, touch);
      res = await fn(h, page);
    } catch (e) { res = { ok: false, note: 'ERROR ' + String(e.message).split('\n')[0].slice(0, 160) }; }
    if (errors.length) res = { ...res, ok: false, note: (res.note || '') + ' | page errors: ' + errors.slice(0, 2).join(' / ').slice(0, 200) };
    results.push({ dev, name, ...res });
    console.log(`  ${res.ok ? 'ok  ' : 'FAIL'} ${dev}: ${name}${res.note ? ' — ' + res.note : ''}`);
    await ctx.close();
  };
  await run('copy+paste a chord clip at the playhead', async (h) => {
    await h.tap(h.clip('chord', 1)); await h.tap('#voxCopyBtn'); await h.seek(10); await h.tap('#voxPasteBtn');
    const cards = await h.chordCards();
    return { ok: cards.some(c => c.value === 'Fmaj7' && Math.abs(c.start - 10) < .01) && cards.length === 5, note: JSON.stringify(cards.map(c => `${c.value}@${c.start}`)) + ' status: ' + await h.status() };
  });
  await run('copy a chord, tap empty space on its track, paste: it lands where you tapped', async (h) => {
    await h.tap(h.clip('chord', 1)); await h.tap('#voxCopyBtn');
    // the chord lane is full for beats 0-16: tap beat 18 (empty), scrolled into view first
    const pos = await h.lanePoint('chord', 18);
    if (h.touch) await h.page.touchscreen.tap(pos.x, pos.y); else await h.page.mouse.click(pos.x, pos.y); await h.page.waitForTimeout(400);
    await h.tap('#voxPasteBtn');
    const cards = await h.chordCards();
    return { ok: cards.some(c => c.value === 'Fmaj7' && Math.abs(c.start - 18) < .3), note: JSON.stringify(cards.map(c => `${c.value}@${c.start}`)) + ' playhead ' + (await h.playhead()).toFixed(2) + ' status: ' + await h.status() };
  });
  await run('cut+paste a lead note', async (h) => {
    await h.tap(h.clip('lead', 0)); await h.tap('#voxCutBtn'); await h.seek(6); await h.tap('#voxPasteBtn');
    const ev = await h.leadEvents();
    return { ok: ev.length === 4 && ev.some(e => Math.abs(e.start - 6) < .01), note: JSON.stringify(ev.map(e => `${e.midi}@${e.start}`)) + ' status: ' + await h.status() };
  });
  await run('copy+paste a drum region', async (h) => {
    await h.tap(h.clip('drum', 0)); await h.tap('#voxCopyBtn'); await h.seek(8); await h.tap('#voxPasteBtn');
    const r = await h.drumRegions();
    return { ok: r.length === 2 && r.some(x => Math.abs(x.start - 8) < .01), note: JSON.stringify(r.map(x => `${x.start}+${x.dur}`)) + ' status: ' + await h.status() };
  });
  await run('delete a chord clip', async (h) => {
    await h.tap(h.clip('chord', 2)); await h.tap('#voxDeleteBtn');
    const cards = await h.chordCards();
    return { ok: cards.length === 3 && !cards.some(c => c.value === 'Dm7'), note: JSON.stringify(cards.map(c => c.value)) };
  });
  await run('split a drum region at the playhead', async (h) => {
    await h.seek(2); await h.tap(h.clip('drum', 0)); await h.tap('#voxSplitBtn');
    const r = await h.drumRegions();
    return { ok: r.length === 2 && r.some(x => Math.abs(x.start - 2) < .01), note: JSON.stringify(r.map(x => `${x.start}+${x.dur}`)) + ' status: ' + await h.status() };
  });
  await run('undo and redo a paste', async (h) => {
    await h.tap(h.clip('chord', 0)); await h.tap('#voxCopyBtn'); await h.seek(12); await h.tap('#voxPasteBtn');
    const a = (await h.chordCards()).length; await h.tap('#voxUndoBtn'); const b2 = (await h.chordCards()).length; await h.tap('#voxRedoBtn'); const c = (await h.chordCards()).length;
    return { ok: a === 5 && b2 === 4 && c === 5, note: `after paste ${a}, undo ${b2}, redo ${c}` };
  });
  await run('multi select two clips, copy, paste', async (h) => {
    await h.tap('#voxToolModeBtn'); await h.tap(h.clip('chord', 0)); await h.tap(h.clip('chord', 1)); await h.tap('#voxCopyBtn'); await h.seek(16); await h.tap('#voxPasteBtn');
    const cards = await h.chordCards();
    return { ok: cards.length === 6 && cards.some(c => c.value === 'Am7' && Math.abs(c.start - 16) < .01) && cards.some(c => c.value === 'Fmaj7' && Math.abs(c.start - 20) < .01), note: JSON.stringify(cards.map(c => `${c.value}@${c.start}`)) + ' status: ' + await h.status() };
  });
  await run('range select on the chord track, copy, paste', async (h) => {
    await h.tap('#voxCropBtn');
    await h.page.evaluate(() => { document.getElementById('voxTimelineScroller').scrollLeft = 0; });
    await h.dragLane('chord', 0, 4);
    await h.tap('#voxCopyBtn'); await h.tap('#voxCropBtn'); await h.seek(16); await h.tap('#voxPasteBtn');
    const cards = await h.chordCards();
    return { ok: cards.length === 5 && cards.some(c => c.value === 'Am7' && Math.abs(c.start - 16) < .3), note: JSON.stringify(cards.map(c => `${c.value}@${c.start}`)) + ' status: ' + await h.status() };
  });
  await run('drag a chord clip to a new time', async (h) => {
    const before = await h.chordCards();
    await h.dragClip(h.clip('chord', 3), 2);
    const after = await h.chordCards();
    return { ok: JSON.stringify(after) !== JSON.stringify(before), note: `${JSON.stringify(before.map(c => c.start))} -> ${JSON.stringify(after.map(c => c.start))}` };
  });
  await run('deleting chords in Chord Rider closes the gap in Track Master; a gap placed in Track Master stays', async (h, page) => {
    await h.tap('#voxBoxCloseBtn'); await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const s = window.CRPCore.snapshot(); let n = 0; const C = (v, st) => ({ type: 'chord', value: v, durationBeats: 4, voxDurationBeats: 4, voxStartBeat: st, voxId: `g${n++}` });
      // Every chord has a fixed Track Master start (as after a Track Master edit); Gm7 sits after a 2-bar gap.
      s.rows = [[C('Fm9', 0), C('Bb13', 4), C('Ebmaj9', 8), C('Cm9', 12), C('Fm9', 16), C('Bb13', 20)], [C('Ebmaj9', 24), C('Cm9', 28)], [C('Gm7', 40)]];
      const p = window.CRPParts.capture(); p.items.find(x => x.type === 'chord').data = s; window.CRPParts.loadProject({ parts: p });
      const t = window.CRPCore.snapshot(); t.rows[0].splice(4, 2); window.CRPCore.apply(t); window.CRPParts.syncCoreLive();
      const d = window.CRPParts.capture().items.find(x => x.type === 'chord').data; let at = 0;
      return d.rows.map(r => r.map(c => { const st = c.voxStartBeat != null && isFinite(+c.voxStartBeat) ? +c.voxStartBeat : at; at = Math.max(at, st + 4); return `${c.value}@${st}`; }).join(' '));
    });
    return { ok: JSON.stringify(r) === JSON.stringify(['Fm9@0 Bb13@4 Ebmaj9@8 Cm9@12', 'Ebmaj9@16 Cm9@20', 'Gm7@40']), note: JSON.stringify(r) };
  });
  await run('the playhead follows what is heard: a 0.25 s speaker delay holds it back by that much', async (h, page) => {
    await page.evaluate(() => Object.defineProperty(AudioContext.prototype, 'outputLatency', { configurable: true, get: () => 0.25 }));
    await page.evaluate(() => window.CRPParts.startPlayback({ fromBeat: 0 })); await page.waitForTimeout(2200);
    const r = await page.evaluate(() => { const x = window.CRPParts.playheadBeats(), bpm = +document.getElementById('bpmInput').value; return { ...x, bpm, want: x.delay * bpm / 60 }; });
    await page.evaluate(() => window.CRPParts.togglePlayback()); await page.waitForTimeout(200);
    const lag = r.scheduled - r.heard, shownLag = r.scheduled - r.shown;
    return { ok: r.delay >= 0.25 && Math.abs(lag - r.want) < 0.08 && shownLag > r.want * 0.6 && shownLag < r.want + 0.4, note: JSON.stringify({ delay: +r.delay.toFixed(3), lag: +lag.toFixed(3), shownLag: +shownLag.toFixed(3), want: +r.want.toFixed(3) }) };
  });
  await run('Sustain is per chord track: a duplicated track keeps its own setting', async (h, page) => {
    await h.tap('#voxBoxCloseBtn'); await page.waitForTimeout(300);
    const r = await page.evaluate(async () => {
      const wait = ms => new Promise(res => setTimeout(res, ms)), btn = () => document.getElementById('sustainBtn');
      const p = window.CRPParts.capture(), orig = p.items.find(x => x.type === 'chord'), copy = JSON.parse(JSON.stringify(orig));
      copy.id = 'chord-copy'; copy.name = 'Chords 1 Copy'; p.items.splice(1, 0, copy); window.CRPParts.loadProject({ parts: p }); await wait(200);
      const open = id => document.querySelector(`.part-pill[data-part-id="${id}"] .part-open`).click();
      const sus = () => Object.fromEntries(window.CRPParts.capture().items.filter(x => x.type === 'chord').map(x => [x.id, x.data.sustain]));
      open('chord-1'); await wait(150); if (btn().getAttribute('aria-pressed') !== 'true') btn().click(); await wait(100);
      open('chord-copy'); await wait(150); const copyShowedBefore = btn().getAttribute('aria-pressed'); if (btn().getAttribute('aria-pressed') !== 'false') btn().click(); await wait(100);
      const s1 = sus(); open('chord-1'); await wait(150); const origShows = btn().getAttribute('aria-pressed'); open('chord-copy'); await wait(150); const copyShows = btn().getAttribute('aria-pressed');
      return { copyShowedBefore, s1, origShows, copyShows, s2: sus() };
    });
    return { ok: r.s1['chord-1'] === true && r.s1['chord-copy'] === false && r.origShows === 'true' && r.copyShows === 'false' && r.s2['chord-1'] === true && r.s2['chord-copy'] === false, note: JSON.stringify(r) };
  });
  await run('one-time cleanup: chords hidden under others are removed, partly covered ones trimmed, lines put back in time order', async (h, page) => {
    const r = await page.evaluate(() => {
      const s = window.CRPCore.snapshot(); const C = (v, st, d, id) => ({ type: 'chord', value: v, durationBeats: d, voxDurationBeats: d, voxStartBeat: st, voxId: id });
      // Line 1 holds Gm7 at beat 40 (completely under Line 3's Ebmaj9) and an Ebmaj9 that runs 2 beats under Cm9.
      s.rows = [[C('Fm9', 0, 4, 'a'), C('Bb13', 4, 4, 'b'), C('Gm7', 40, 4, 'x'), C('Ebmaj9', 8, 6, 'c'), C('Cm9', 12, 4, 'd'), C('Ab9', 28, 4, 'y')],
        [C('Ebmaj9', 16, 4, 'e'), C('Cm9', 20, 4, 'f')], [C('Fm9', 32, 4, 'g'), C('Bb13', 36, 4, 'h'), C('Ebmaj9', 40, 4, 'i'), C('Cm9', 44, 4, 'j')]];
      const sum = () => window.CRPParts.capture().items.find(x => x.type === 'chord').data.rows.map(r => r.map(c => `${c.value}@${c.voxStartBeat}/${c.voxDurationBeats}`).join(' '));
      const p = window.CRPParts.capture(); const cp = p.items.find(x => x.type === 'chord'); cp.data = s; delete cp.hiddenChordsCleaned; delete cp.hiddenChordsBackup;
      window.CRPParts.loadProject({ parts: p }); const after = sum(), saved = window.CRPParts.capture(), part = saved.items.find(x => x.type === 'chord');
      // Loading the cleaned song again changes nothing, even with a chord now tucked under another (done once only).
      part.data.rows[0].push(C('Dm7', 0, 2, 'z')); window.CRPParts.loadProject({ parts: saved });
      return { after, again: sum(), flag: !!part.hiddenChordsCleaned, backup: (part.hiddenChordsBackup || []).flat().length, crp: window.CRPCore.snapshot().rows.map(r => r.map(c => c.value).join(' ')) };
    });
    const want = ['Fm9@0/4 Bb13@4/4 Ebmaj9@8/4 Cm9@12/4', 'Ebmaj9@16/4 Cm9@20/4 Ab9@28/4', 'Fm9@32/4 Bb13@36/4 Ebmaj9@40/4 Cm9@44/4'];
    return { ok: JSON.stringify(r.after) === JSON.stringify(want) && r.flag && r.backup === 12 && r.again[0].endsWith('Dm7@0/2') && r.crp[0] === 'Fm9 Bb13 Ebmaj9 Cm9 Dm7', note: JSON.stringify(r) };
  });
  await run('a chord moved onto another line lands in that CRP line, nothing after it shifts; a chord added in CRP pushes later chords along', async (h, page) => {
    // Three CRP lines of four 4-beat chords, laid out one after another (no Track Master starts yet).
    await page.evaluate(() => {
      const s = window.CRPCore.snapshot(); let n = 0;
      s.rows = [['Fm9', 'Bb13', 'Ebmaj9', 'Cm9'], ['Ebmaj9', 'Cm9', 'Fm9', 'Bb13'], ['Fm9', 'Bb13', 'Ebmaj9', 'Cm9']].map(r => r.map(v => ({ type: 'chord', value: v, durationBeats: 4, voxId: `k${n++}` })));
      const p = window.CRPParts.capture(); p.items.find(x => x.type === 'chord').data = s; window.CRPParts.loadProject({ parts: p });
    });
    await page.waitForTimeout(300); await page.evaluate(() => window.CRPParts.openTrackMaster()); await page.waitForTimeout(500);
    const lines = () => page.evaluate(() => { const p = window.CRPParts.capture().items.find(x => x.type === 'chord'); let at = 0; return p.data.rows.map(r => r.map(c => { const st = c.voxStartBeat != null && isFinite(+c.voxStartBeat) ? +c.voxStartBeat : at; at = Math.max(at, st + (+c.voxDurationBeats || +c.durationBeats || 4)); return { v: c.value, id: c.voxId, st: Math.round(st * 100) / 100 }; })); });
    await page.evaluate(() => { document.getElementById('voxTimelineScroller').scrollLeft = 0; });
    const clip = page.locator('.vox-chord-event').nth(3); await clip.scrollIntoViewIfNeeded(); const bx = await clip.boundingBox(), b2 = await page.locator('.vox-chord-event').nth(2).boundingBox(), ppb = (bx.x - b2.x) / 4, y = bx.y + bx.height / 2;
    // Line 1's Cm9 (beat 12) dragged about 8 beats later, onto Line 2's chords (beats 16-32).
    await h.drag(bx.x + bx.width / 2, y, bx.x + bx.width / 2 + 8 * ppb, y, h.touch ? 550 : 0);
    const a = await lines(), moved = a.flat().find(c => c.id === 'k3'), rowOf = id => a.findIndex(r => r.some(c => c.id === id));
    const others = a.flat().filter(c => c.id !== 'k3').map(c => `${c.id}@${c.st}`).join(' '), want = Array.from({ length: 12 }, (_, i) => i).filter(i => i !== 3).map(i => `k${i}@${i * 4}`).join(' ');
    const movedOk = moved && moved.st >= 17 && moved.st < 31 && rowOf('k3') === 1 && a[0].length === 3 && a[1].every((c, i) => !i || a[1][i - 1].st <= c.st);
    // Back in CRP: add an 8-beat Gm7 to the end of Line 1 (beats 12-20). Line 2 moves along instead of covering it.
    await h.tap('#voxBoxCloseBtn'); await page.waitForTimeout(300);
    await page.evaluate(() => { const s = window.CRPCore.snapshot(); s.rows[0].push({ type: 'chord', value: 'Gm7', durationBeats: 8 }); window.CRPCore.apply(s); window.CRPParts.syncCoreLive(); });
    await page.waitForTimeout(200);
    const b = await lines(), g = b[0].find(c => c.v === 'Gm7'), firstL2 = b[1][0];
    const pushOk = g && g.st === 12 && firstL2 && firstL2.st >= 20 && b.flat().every(c => c === g || !(c.st < 20 && c.st + 4 > 12) || c.st < 12);
    return { ok: movedOk && others === want && pushOk, note: `moved ${JSON.stringify(moved)} line ${rowOf('k3') + 1}; others shifted: ${others !== want}; Gm7@${g?.st}, Line 2 starts ${firstL2?.v}@${firstL2?.st}` };
  });
  await run('dragging a clip to the edge of the screen scrolls the timeline that way (right, then back left)', async (h, page) => {
    const view = () => page.evaluate(() => { const sc = document.getElementById('voxTimelineScroller'), r = sc.getBoundingClientRect(); return { left: sc.scrollLeft, top: sc.scrollTop, right: r.right, labelRight: document.querySelector('.vox-track-label').getBoundingClientRect().right, start: window.CRPParts.capture().drumEvents[0].startBeat }; });
    await page.evaluate(() => { document.getElementById('voxTimelineScroller').scrollLeft = 0; });
    const loc = page.locator('.vox-drum-event').first(); await loc.scrollIntoViewIfNeeded(); let bx = await loc.boundingBox();
    const v0 = await view(), y = bx.y + bx.height / 2;
    // Grab the middle of the region and rest the finger at the right edge of the screen.
    await h.drag(bx.x + bx.width / 2, y, v0.right - 3, y, h.touch ? 550 : 0, 1600);
    const v1 = await view(), ppb = await page.evaluate(() => window.innerWidth <= 600 ? 44 : 56), visibleBeats = (v0.right - v0.labelRight) / ppb;
    const right = v1.left > 150 && v1.start > visibleBeats + 2;
    // Back to the left edge: the timeline scrolls back and the region moves earlier.
    await page.waitForTimeout(300); bx = await loc.boundingBox();
    const y2 = bx.y + bx.height / 2;
    await h.drag(Math.min(bx.x + bx.width / 2, (bx.x + v1.right) / 2), y2, v1.labelRight + 3, y2, h.touch ? 550 : 0, 1600); // grab the part that is on screen
    const v2 = await view();
    const left = v2.left < v1.left - 100 && v2.start < v1.start - 4;
    return { ok: right && left, note: `start ${v0.start} -> ${v1.start} -> ${v2.start}; scrollLeft ${v0.left} -> ${v1.left} -> ${v2.left}; scrollTop ${v0.top} -> ${v1.top} -> ${v2.top}; visible ${visibleBeats.toFixed(1)} beats` };
  });
  await run('resize a chord clip by dragging its right edge', async (h, page) => {
    // Bring the clip to the middle of the screen: a drag past the screen edge scrolls the timeline on.
    await page.evaluate(() => { const sc = document.getElementById('voxTimelineScroller'), c = document.querySelectorAll('.vox-chord-event')[3].getBoundingClientRect(), r = sc.getBoundingClientRect(); sc.scrollLeft += c.left - (r.left + r.width * .3); });
    await page.waitForTimeout(200);
    await h.tap(h.clip('chord', 3));
    const handle = h.clip('chord', 3).locator('.vox-inst-handle').last(); const hb = await handle.boundingBox(); const ppb = (await h.clip('chord', 0).boundingBox()).width / 4;
    if (!hb) return { ok: false, note: 'no resize handle on the selected clip' };
    await h.drag(hb.x + hb.width / 2, hb.y + hb.height / 2, hb.x + hb.width / 2 + 2 * ppb, hb.y + hb.height / 2);
    const d = await page.evaluate(() => { const c = window.CRPParts.capture().items[0].data.rows.flat()[3]; return +c.voxDurationBeats || +c.durationBeats; });
    return { ok: Math.abs(d - 6) < .3, note: `E7 length ${d} beats (was 4)` };
  });
  await run('a plain tap on a clip selects it without moving it', async (h) => {
    const before = await h.chordCards(); await h.tap(h.clip('chord', 2)); await h.tap(h.clip('chord', 1)); const after = await h.chordCards();
    const sel = await h.page.locator('.vox-chord-event.is-selected').count();
    return { ok: JSON.stringify(before) === JSON.stringify(after) && sel === 1, note: `selected ${sel}; ${JSON.stringify(after.map(c => c.start))}` };
  });
  if (touch) await run('touch: a swipe on clips scrolls; in Select mode a sideways drag selects', async (h, page) => {
    const ta = () => page.evaluate(() => [getComputedStyle(document.querySelector('.vox-chord-event')).touchAction, getComputedStyle(document.querySelector('.vox-instrument-lane')).touchAction]);
    const normal = await ta(); await h.tap('#voxCropBtn'); const select = await ta();
    return { ok: /pan-x/.test(normal[0]) && normal[1] !== 'none' && select.every(v => v === 'pan-y'), note: `normal ${normal}, select ${select}` };
  });
  await run('paste a chord clip onto the bass track', async (h, page) => {
    await h.tap(h.clip('chord', 0)); await h.tap('#voxCopyBtn');
    const pos = await h.lanePoint('lead', 18); if (h.touch) await page.touchscreen.tap(pos.x, pos.y); else await page.mouse.click(pos.x, pos.y); await page.waitForTimeout(400);
    await h.tap('#voxPasteBtn'); const ev = await h.leadEvents();
    return { ok: ev.length === 5 && ev.some(e => Math.abs(e.start - 18) < .3), note: JSON.stringify(ev.map(e => `${e.midi}@${e.start}`)) + ' status: ' + await h.status() };
  });
  if (!touch) await run('keyboard: Ctrl+C, Ctrl+V, Delete, Ctrl+Z', async (h, page) => {
    await h.tap(h.clip('chord', 1)); await page.keyboard.press('Control+c'); await h.seek(10); await page.keyboard.press('Control+v');
    const a = (await h.chordCards()).length;
    await page.keyboard.press('Delete'); const bb = (await h.chordCards()).length;
    await page.keyboard.press('Control+z'); const c = (await h.chordCards()).length;
    return { ok: a === 5 && bb === 4 && c === 5, note: `paste ${a}, delete ${bb}, undo ${c} status: ${await h.status()}` };
  });
  await run('transport: play moves the playhead, pause holds, stop returns', async (h, page) => {
    await h.tap('#voxToStartBtn'); await h.tap('#voxPlayTransportBtn'); await page.waitForTimeout(2500);
    const p1 = await h.playhead(); await h.tap('#voxPauseTransportBtn'); await page.waitForTimeout(600); const p2 = await h.playhead(); await page.waitForTimeout(600); const p3 = await h.playhead();
    await h.tap('#voxStopTransportBtn'); await page.waitForTimeout(500); const p4 = await h.playhead();
    return { ok: p1 > 1 && Math.abs(p3 - p2) < .05 && p4 <= p2, note: `playing ${p1.toFixed(2)}, paused ${p2.toFixed(2)}→${p3.toFixed(2)}, stopped ${p4.toFixed(2)}` };
  });
  await run('mute and solo buttons change the track', async (h) => {
    await h.tap('.vox-instrument-track[data-vox-kind="lead"] .vox-track-ms button:first-child');
    const m = await h.page.evaluate(() => window.CRPParts.capture().items.find(p => p.type === 'lead').muted);
    await h.tap('.vox-instrument-track[data-vox-kind="chord"] .vox-track-ms button:last-child');
    const s = await h.page.evaluate(() => window.CRPParts.capture().items.find(p => p.type === 'chord').solo);
    return { ok: m === true && s === true, note: `lead muted ${m}, chords solo ${s}` };
  });
  await run('record a vocal take at the playhead, then copy+paste it', async (h, page) => {
    await h.seek(4);
    await h.tap('.vox-track-row:not(.vox-instrument-track) .vox-track-label strong, .vox-track-row:not(.vox-instrument-track) .vox-track-label');
    await h.tap('#voxRecordTransportBtn'); await page.waitForTimeout(3000); await h.tap('#voxStopTransportBtn'); await page.waitForTimeout(2500);
    const v1 = await h.vocalEvents();
    if (!v1.length) return { ok: false, note: 'no take recorded; status: ' + await h.status() };
    await h.tap('.vox-event'); await h.tap('#voxCopyBtn'); await h.seek(12); await h.tap('#voxPasteBtn');
    const v2 = await h.vocalEvents();
    await h.tap(h.page.locator('.vox-event').last()); await h.tap('#voxDeleteBtn'); const v3 = await h.vocalEvents();
    return { ok: v3.length === 1 && v2.length === 2 && v2.some(e => Math.abs(e.start - 12) < .05), note: `takes ${JSON.stringify(v1.map(e => e.start))} -> ${JSON.stringify(v2.map(e => e.start))} -> deleted ${JSON.stringify(v3.map(e => e.start))} status: ${await h.status()}` };
  });
  await run('track titles stay below the ruler; the timeline only scrolls down when tracks need it', async (h, page) => {
    const fit = await page.evaluate(() => { const sc = document.getElementById('voxTimelineScroller'), t = document.getElementById('voxTracks'); const bottom = t.getBoundingClientRect().bottom - sc.getBoundingClientRect().top + sc.scrollTop; return { sh: sc.scrollHeight, ch: sc.clientHeight, bottom: Math.round(bottom) }; });
    const noExtra = fit.sh <= Math.max(fit.ch, fit.bottom) + 2;
    await page.evaluate(() => { const cap = window.CRPParts.capture(); for (let i = 2; i <= 9; i++) cap.items.push({ id: `lead-${i}`, type: 'lead', name: `Lead ${i}`, enabled: true, volume: .8, sound: 'acoustic_grand_piano', resolution: 16, bars: 1, events: [{ step: 0, midi: 60, durationSteps: 4, voxId: `x${i}` }] }); window.CRPParts.loadProject({ parts: cap }); });
    await page.waitForTimeout(300); await page.evaluate(() => window.CRPParts.openTrackMaster()); await page.waitForTimeout(500);
    const covered = await page.evaluate(async () => {
      const sc = document.getElementById('voxTimelineScroller'); sc.scrollTop = 140; await new Promise(r => setTimeout(r, 250));
      const rr = document.getElementById('voxRuler').getBoundingClientRect(), lab = document.querySelector('.vox-track-label').getBoundingClientRect();
      const pts = [[lab.left + 10, rr.top + 8], [lab.left + lab.width / 2, rr.bottom - 4], [lab.right - 8, rr.top + rr.height / 2], [rr.left + rr.width * .6, rr.bottom - 4]];
      return { scrolled: sc.scrollTop, scrollable: sc.scrollHeight > sc.clientHeight + 40, hits: pts.map(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.vox-track-row')) };
    });
    return { ok: noExtra && covered.scrollable && covered.scrolled > 0 && !covered.hits.some(Boolean), note: `4 tracks: scroll ${fit.sh} / view ${fit.ch} / tracks end ${fit.bottom}; 11 tracks scrolled ${covered.scrolled}, track under ruler/corner ${JSON.stringify(covered.hits)}` };
  });
  await run('a song with no vocal track has no blank band above its tracks', async (h, page) => {
    await page.evaluate(() => { const cap = window.CRPParts.capture(); cap.items = cap.items.filter(p => p.type !== 'vocal'); window.CRPParts.loadProject({ parts: cap }); });
    await page.waitForTimeout(300); await page.evaluate(() => window.CRPParts.openTrackMaster()); await page.waitForTimeout(500);
    const r = await page.evaluate(() => { const t = document.getElementById('voxTracks'), first = t.firstElementChild, ruler = document.getElementById('voxRuler').getBoundingClientRect(); const inner = document.getElementById('voxTimelineInner'), ph = document.getElementById('voxPlayhead'), sc = document.getElementById('voxTimelineScroller'); return { first: first?.dataset?.voxTrackKey || first?.className || 'none', gap: Math.round(first.getBoundingClientRect().top - ruler.bottom), rows: t.children.length, gridPastTracks: Math.round(inner.getBoundingClientRect().bottom - t.getBoundingClientRect().bottom), playheadPastTracks: Math.round(ph.getBoundingClientRect().bottom - t.getBoundingClientRect().bottom), scrollerBg: getComputedStyle(sc).backgroundColor }; });
    // Below the last track the skin's background shows: no grid, playhead or timeline colour there.
    return { ok: r.first === 'part:chord-1' && r.gap <= 2 && r.rows === 3 && r.gridPastTracks <= 2 && r.playheadPastTracks <= 2 && r.scrollerBg === 'rgba(0, 0, 0, 0)', note: JSON.stringify(r) };
  });
  await run('a chord whose tail runs under the next chord stops where the next one starts', async (h, page) => {
    // Bb13 dragged longer (8 → 14) so its tail hides under the Cm9 at 12: only Cm9 should sound there.
    await page.evaluate(() => { const cap = window.CRPParts.capture(), p = cap.items.find(x => x.type === 'chord'); p.data.rows = [[
      { type: 'chord', value: 'Fm9', durationBeats: 4, voxId: 'k0' }, { type: 'chord', value: 'Ab', durationBeats: 4, voxId: 'k1' },
      { type: 'chord', value: 'Bb13', durationBeats: 6, voxDurationBeats: 6, voxStartBeat: 8, voxId: 'k2' },
      { type: 'chord', value: 'Cm9', durationBeats: 4, voxDurationBeats: 4, voxStartBeat: 12, voxId: 'k3' },
      { type: 'chord', value: 'Ebmaj9', durationBeats: 4, voxDurationBeats: 4, voxStartBeat: 16, voxId: 'k4' }]]; window.CRPParts.loadProject({ parts: cap }); });
    await page.waitForTimeout(300); await page.evaluate(() => window.CRPParts.openTrackMaster()); await page.waitForSelector('.vox-chord-event'); await page.waitForTimeout(400);
    await h.seek(13);
    const used = await page.evaluate(() => [...document.querySelectorAll('#voxChordsUsed .vox-harmony-chip')].map(c => c.textContent));
    const widths = await page.evaluate(() => { const w = k => document.querySelector(`.vox-chord-event[data-vox-key="chord:chord-1:${k}"]`).getBoundingClientRect().width; return Math.round(w('k2') / w('k3') * 100) / 100; });
    await h.dawChoose('part:chord-1', 'All'); const midi = await h.dawFile();
    const at13 = midi.spans.filter(s => s.t <= 13 * 480 && s.end > 13 * 480).map(s => s.note).sort((a, b) => a - b);
    const saved = await page.evaluate(() => window.CRPParts.capture().items.find(x => x.type === 'chord').data.rows[0][2].voxDurationBeats);
    // Cm9 = C Eb G Bb D: whatever voicing, every sounding note at beat 13 is one of its pitch classes.
    const cm9 = [0, 3, 7, 10, 2], onlyCm9 = at13.length > 0 && at13.every(n => cm9.includes(n % 12));
    return { ok: JSON.stringify(used) === '["Cm9"]' && Math.abs(widths - 1) < .05 && onlyCm9 && saved === 6, note: `chords used ${JSON.stringify(used)}; Bb13 clip / Cm9 clip width ${widths}; sounding at beat 13 ${JSON.stringify(at13)}; saved Bb13 length ${saved}` };
  });
  await run('a chord hidden completely under another chord is silent', async (h, page) => {
    // A Bb13 tucked under the Cm9 at beat 12 (same start) and another inside it at 13.5: only Cm9 should sound.
    await page.evaluate(() => { const cap = window.CRPParts.capture(), p = cap.items.find(x => x.type === 'chord'); p.data.rows = [[
      { type: 'chord', value: 'Fm9', durationBeats: 4, voxId: 'k0' },
      { type: 'chord', value: 'Bb13', durationBeats: 4, voxDurationBeats: 4, voxStartBeat: 12, voxId: 'h1' },
      { type: 'chord', value: 'Bb13', durationBeats: 1, voxDurationBeats: 1, voxStartBeat: 13.5, voxId: 'h2' },
      { type: 'chord', value: 'Cm9', durationBeats: 4, voxDurationBeats: 4, voxStartBeat: 12, voxId: 'k3' },
      { type: 'chord', value: 'Ebmaj9', durationBeats: 4, voxDurationBeats: 4, voxStartBeat: 16, voxId: 'k4' }]]; window.CRPParts.loadProject({ parts: cap }); });
    await page.waitForTimeout(300); await page.evaluate(() => window.CRPParts.openTrackMaster()); await page.waitForSelector('.vox-chord-event'); await page.waitForTimeout(400);
    await h.seek(13);
    const used = await page.evaluate(() => [...document.querySelectorAll('#voxChordsUsed .vox-harmony-chip')].map(c => c.textContent));
    await h.dawChoose('part:chord-1', 'All'); const midi = await h.dawFile();
    const in12to16 = [...new Set(midi.spans.filter(s => s.t < 16 * 480 && s.end > 12 * 480).map(s => s.note % 12))].sort((a, b) => a - b);
    const events = await page.evaluate(() => document.querySelectorAll('.vox-chord-event').length);
    return { ok: JSON.stringify(used) === '["Cm9"]' && JSON.stringify(in12to16) === JSON.stringify([0, 2, 3, 7, 10]) && events === 5, note: `chords used ${JSON.stringify(used)}; pitch classes sounding in beats 12-16 ${JSON.stringify(in12to16)}; clips ${events}` };
  });
  await run('long-press a track title: menu with Move Track + Drag to DAW; Move Track drags it to a new place', async (h, page) => {
    const order = () => page.evaluate(() => [...document.querySelectorAll('#voxTracks > .vox-track-row[data-vox-track-key]')].map(r => r.dataset.voxTrackKey).join(','));
    const before = await order();
    await h.longPress('.vox-track-row[data-vox-track-key="part:lead-1"] > .vox-track-label');
    const items = await page.evaluate(() => [...document.querySelectorAll('#voxTrackContextMenu button')].map(b => b.textContent));
    const afterPress = await order();
    if (!items.includes('Move Track') || !items.includes('Drag to DAW')) return { ok: false, note: `menu ${JSON.stringify(items)}` };
    await h.tap(page.locator('#voxTrackContextMenu button', { hasText: 'Move Track' }));
    const armed = await page.evaluate(() => !!document.querySelector('.vox-track-row[data-vox-track-key="part:lead-1"].is-move-armed'));
    const from = await page.locator('.vox-track-row[data-vox-track-key="part:lead-1"] > .vox-track-label').boundingBox(), to = await page.locator('.vox-track-row[data-vox-track-key="part:chord-1"] > .vox-track-label').boundingBox();
    await h.drag(from.x + 20, from.y + 12, from.x + 20, to.y + 4);
    const after = await order(), saved = await page.evaluate(() => window.CRPParts.capture().items.map(p => p.id).join(','));
    const disarmed = await page.evaluate(() => !document.querySelector('.is-move-armed'));
    return { ok: afterPress === before && armed && after.startsWith('part:lead-1,part:chord-1') && saved.startsWith('lead-1,chord-1') && disarmed, note: `menu ${JSON.stringify(items)}; ${before} → ${after}; saved ${saved}; armed ${armed}; status: ${await h.status()}` };
  });
  await run('Drag to DAW: All on Drums gives a MIDI file with every hit; Select on Bass gives only the tapped notes', async (h, page) => {
    await h.dawChoose('drum-map', 'All');
    const drums = await h.dawFile();
    await page.locator('#voxDawBar .vox-daw-close').click();
    await h.dawChoose('part:lead-1', 'Select');
    const empty = await page.evaluate(() => ({ text: document.querySelector('#voxDawBar')?.textContent || '', ready: !!document.querySelector('#voxDawBar .vox-daw-chip.is-ready') }));
    await h.tap(h.clip('lead', 0)); await h.tap(h.clip('lead', 1));
    const bass = await h.dawFile();
    await page.locator('#voxDawBar .vox-daw-close').click();
    await h.dawChoose('part:chord-1', 'All'); const chords = await h.dawFile();
    let saved = 'n/a';
    if (!h.touch) { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.locator('#voxDawBar .vox-daw-save').click()]); saved = dl.suggestedFilename(); }
    const kick = drums.notes.filter(n => n.note === 36).map(n => n.t), hat = drums.notes.filter(n => n.note === 42).map(n => n.t);
    const ok = drums.mime === 'audio/midi' && drums.tempo && JSON.stringify(kick) === '[0,960]' && JSON.stringify(hat) === '[0,480,960,1440]'
      && !empty.ready && /Tap Bass events/.test(empty.text)
      && JSON.stringify(bass.notes.map(n => [n.t, n.note])) === '[[0,57],[1920,53]]'
      && chords.notes.length >= 12 && chords.notes[0].t === 0 && (h.touch || /Chords-1\.mid$/.test(saved));
    return { ok, note: `drums ${drums.name} kick ${JSON.stringify(kick)} hat ${JSON.stringify(hat)} tempo ${drums.tempo}; select: "${empty.text.slice(0, 60)}" → bass ${JSON.stringify(bass.notes.map(n => [n.t, n.note]))}; chords ${chords.notes.length} notes; saved ${saved}` };
  });
  await run('Drag to DAW: a vocal take becomes a WAV that starts at bar 1', async (h, page) => {
    await h.seek(4);
    await h.tap('.vox-track-row:not(.vox-instrument-track) .vox-track-label strong, .vox-track-row:not(.vox-instrument-track) .vox-track-label');
    await h.tap('#voxRecordTransportBtn'); await page.waitForTimeout(2500); await h.tap('#voxStopTransportBtn'); await page.waitForTimeout(2500);
    const v = await page.evaluate(() => { const p = window.CRPParts.capture().items.find(x => x.type === 'vocal'); return (p.voxEvents || []).map(e => e.startBeat); });
    if (!v.length) return { ok: false, note: 'no take recorded; status: ' + await h.status() };
    await h.dawChoose('part:vox-1', 'All');
    await page.waitForFunction(() => document.querySelector('#voxDawBar .vox-daw-chip.is-ready'), null, { timeout: 15000 });
    const wav = await h.dawFile(), bpm = await page.evaluate(() => Number(document.getElementById('voxBpmInput')?.value) || 120);
    const startSec = v[0] * 60 / bpm;
    return { ok: wav.mime === 'audio/wav' && wav.rate === 48000 && wav.seconds > startSec + 1 && wav.silentUntil >= startSec - .15, note: `take at beat ${v[0].toFixed(2)} (${startSec.toFixed(2)}s); ${wav.name}: ${wav.seconds.toFixed(2)}s @${wav.rate}, first sound ${wav.silentUntil.toFixed(2)}s` };
  });
}
await b.close();
const fails = results.filter(r => !r.ok);
console.log(`\n${results.length - fails.length} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);

async function setup(page) {
  await page.evaluate(() => {
    const s = window.CRPCore.snapshot();
    s.rows = [['Am7', 'Fmaj7', 'Dm7', 'E7'].map((v, i) => ({ type: 'chord', value: v, durationBeats: 4, voxId: `c${i}` }))];
    const pat = window.CRPBeatMaker.getBeat(); for (const k of Object.keys(pat.tracks)) pat.tracks[k] = pat.tracks[k].map(() => []); pat.tracks.kick1[0] = [0, 32]; pat.tracks.chh[0] = [0, 16, 32, 48]; pat.bars = 1; pat.enabled = true;
    window.CRPBeatMaker.setBeat(pat, { persist: false });
    window.CRPParts.loadProject({ parts: { items: [
      { id: 'chord-1', type: 'chord', name: 'Chords 1', enabled: true, volume: .85, data: s },
      { id: 'lead-1', type: 'lead', name: 'Bass', enabled: true, volume: .8, sound: 'acoustic_grand_piano', resolution: 16, bars: 4, events: [0, 16, 32, 48].map((st, i) => ({ step: st, midi: [57, 53, 50, 52][i], durationSteps: 8, voxId: `l${i}` })) },
      { id: 'vox-1', type: 'vocal', name: 'Vocals 1', enabled: true, volume: 1, recordings: [], voxEvents: [] }],
      loadedChordPartId: 'chord-1', activePartId: 'chord-1',
      drumEvents: [{ id: 'd0', startBeat: 0, durationBeats: 4, pattern: pat }] } });
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => window.CRPParts.openTrackMaster());
  await page.waitForSelector('.vox-chord-event'); await page.waitForTimeout(400);
}
function helpers(page, touch) {
  const press = async (loc) => { await loc.scrollIntoViewIfNeeded().catch(() => {}); try { if (touch) await loc.tap({ timeout: 4000 }); else await loc.click({ timeout: 4000 }); } catch (e) { const why = String(e.message).split('\n').filter(l => /intercepts|not visible|disabled|outside/.test(l)).slice(-1)[0] || ''; throw new Error(`could not tap ${loc}: ${why.trim()} | status: ${await page.evaluate(() => document.getElementById('voxBoxStatus')?.textContent)}`); } await page.waitForTimeout(250); };
  const h = {
    page, touch,
    tap: (sel) => press(typeof sel === 'string' ? page.locator(sel).first() : sel),
    clip: (kind, i) => page.locator(`.vox-${kind}-event`).nth(i),
    status: () => page.evaluate(() => document.getElementById('voxBoxStatus')?.textContent || ''),
    // Move the playhead the way a user does: tap the ruler at that beat.
    async seek(beat) {
      const r = page.locator('#voxRuler'); await r.scrollIntoViewIfNeeded().catch(() => {});
      const x = await page.evaluate((beat) => { const inner = document.getElementById('voxTimelineInner'), sc = document.getElementById('voxTimelineScroller'); const lw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vox-label-width')) || document.querySelector('.vox-track-label')?.getBoundingClientRect().width || 0; const ppb = (document.querySelector('.vox-chord-event')?.getBoundingClientRect().width || 0) / 4; const want = inner.getBoundingClientRect().left + lw + beat * ppb; const scr = sc.getBoundingClientRect(); if (want > scr.right - 30 || want < scr.left + lw + 10) sc.scrollLeft += want - (scr.left + scr.width / 2); return { lw, ppb }; }, beat);
      await page.waitForTimeout(150);
      const pos = await page.evaluate(({ beat, lw, ppb }) => { const inner = document.getElementById('voxTimelineInner'), rr = document.getElementById('voxRuler').getBoundingClientRect(); return { x: inner.getBoundingClientRect().left + lw + beat * ppb, y: rr.top + rr.height / 2 }; }, { beat, ...x });
      if (touch) await page.touchscreen.tap(pos.x, pos.y); else await page.mouse.click(pos.x, pos.y);
      await page.waitForTimeout(300);
      const got = await h.playhead();
      if (Math.abs(got - beat) > .3) throw new Error(`ruler tap put the playhead at ${got.toFixed(2)}, wanted ${beat}`);
    },
    playhead: () => page.evaluate(() => { const ph = document.getElementById('voxPlayhead'), inner = document.getElementById('voxTimelineInner'), ev = document.querySelector('.vox-chord-event'), lane = document.querySelector('.vox-track-lane'); const ppb = ev.getBoundingClientRect().width / 4; return (ph.getBoundingClientRect().left + ph.getBoundingClientRect().width / 2 - lane.getBoundingClientRect().left) / ppb; }),
    chordCards: () => page.evaluate(() => { const p = window.CRPParts.capture().items.find(x => x.type === 'chord'); let at = 0; const out = []; for (const c of p.data.rows.flat()) { if (!c) continue; const st = Number.isFinite(+c.voxStartBeat) && c.voxStartBeat != null ? +c.voxStartBeat : at; const d = +c.voxDurationBeats || +c.durationBeats || 4; out.push({ value: c.value, start: Math.round(st * 100) / 100 }); at = st + d; } return out.sort((a, b) => a.start - b.start); }),
    leadEvents: () => page.evaluate(() => { const p = window.CRPParts.capture().items.find(x => x.type === 'lead'); return (p.events || []).map(e => ({ midi: e.midi, start: Math.round((e.voxStartBeat ?? e.step * 4 / p.resolution) * 100) / 100 })).sort((a, b) => a.start - b.start); }),
    drumRegions: () => page.evaluate(() => (window.CRPParts.capture().drumEvents || []).map(e => ({ start: Math.round(e.startBeat * 100) / 100, dur: Math.round(e.durationBeats * 100) / 100 })).sort((a, b) => a.start - b.start)),
    vocalEvents: () => page.evaluate(() => (window.CRPParts.capture().items.find(x => x.type === 'vocal').voxEvents || []).map(e => ({ start: Math.round(e.startBeat * 100) / 100 })).sort((a, b) => a.start - b.start)),
    // A point on a track lane at a beat, scrolling the timeline so it is on screen.
    async lanePoint(kind, beat) {
      return page.evaluate(({ kind, beat }) => {
        const sc = document.getElementById('voxTimelineScroller'), lane = document.querySelector(`.vox-instrument-lane[data-vox-kind="${kind}"]`);
        const ppb = document.querySelector('.vox-chord-event').getBoundingClientRect().width / 4;
        let x = lane.getBoundingClientRect().left + beat * ppb; const r = sc.getBoundingClientRect();
        if (x > r.right - 20 || x < r.left + 90) { sc.scrollLeft += x - (r.left + r.width * .6); x = lane.getBoundingClientRect().left + beat * ppb; }
        const lr = lane.getBoundingClientRect(); return { x, y: lr.bottom - 5 };
      }, { kind, beat });
    },
    async dragLane(kind, b0, b1) {
      const lane = page.locator(`.vox-instrument-lane[data-vox-kind="${kind}"]`).first(); await lane.scrollIntoViewIfNeeded();
      await page.evaluate(() => { document.getElementById('voxTimelineScroller').scrollLeft = 0; }); await page.waitForTimeout(150);
      const box = await lane.boundingBox(); const ppb = (await page.locator('.vox-chord-event').first().boundingBox()).width / 4;
      const c0 = await page.locator('.vox-chord-event').first().boundingBox();
      const y = box.y + box.height - 6, x0 = c0.x + b0 * ppb + 2, x1 = c0.x + b1 * ppb - 2;
      await h.drag(x0, y, x1, y);
    },
    async dragClip(loc, beats) {
      await loc.scrollIntoViewIfNeeded(); const bx = await loc.boundingBox(); const ppb = (await page.locator('.vox-chord-event').first().boundingBox()).width / 4;
      const x = bx.x + bx.width / 2, y = bx.y + bx.height / 2;
      await h.drag(x, y, x + beats * ppb, y, touch ? 550 : 0);
    },
    // Long-press with a finger (touch) or right-click (desktop).
    async longPress(sel) {
      const loc = page.locator(sel).first(); await loc.scrollIntoViewIfNeeded().catch(() => {}); const bx = await loc.locator('strong, .vox-track-name').first().boundingBox();
      const x = bx.x + bx.width / 2, y = bx.y + bx.height / 2;
      if (touch) { const cdp = await page.context().newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] }); await page.waitForTimeout(700); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else await page.mouse.click(x, y, { button: 'right' });
      await page.waitForTimeout(300);
    },
    // Track menu → Drag to DAW → All / Select.
    async dawChoose(trackKey, choice) {
      await h.longPress(`.vox-track-row[data-vox-track-key="${trackKey}"] > .vox-track-label`);
      await h.tap(page.locator('#voxTrackContextMenu button', { hasText: 'Drag to DAW' }));
      await h.tap(page.locator('#voxDawChooser button', { hasText: choice })); await page.waitForTimeout(300);
    },
    // The file the chip hands a DAW when dragged (its DownloadURL), read back and parsed.
    dawFile: () => page.evaluate(async () => {
      const chip = document.querySelector('#voxDawBar .vox-daw-chip'), dt = new DataTransfer();
      chip.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true, cancelable: true }));
      const spec = dt.getData('DownloadURL'); if (!spec) return { error: 'no DownloadURL', bar: document.querySelector('#voxDawBar')?.textContent };
      const [mime, name, ...rest] = spec.split(':'), buf = new Uint8Array(await (await fetch(rest.join(':'))).arrayBuffer());
      if (mime === 'audio/wav') {
        const v = new DataView(buf.buffer), rate = v.getUint32(24, true), n = (buf.length - 44) / 4; let first = n;
        for (let i = 0; i < n; i++) if (Math.abs(v.getInt16(44 + i * 4, true)) > 40) { first = i; break; }
        return { mime, name, rate, seconds: n / rate, silentUntil: first / rate };
      }
      let i = 22, t = 0, run = 0, tempo = 0; const notes = [], spans = [], open = new Map();
      const vlq = () => { let n = 0, c; do { c = buf[i++]; n = (n << 7) | (c & 127); } while (c & 128); return n; };
      while (i < buf.length) { t += vlq(); let st = buf[i]; if (st & 128) i++; else st = run;
        if (st === 0xff) { const type = buf[i++], len = vlq(); if (type === 0x51) tempo = (buf[i] << 16) | (buf[i + 1] << 8) | buf[i + 2]; i += len; if (type === 0x2f) break; continue; }
        run = st; const a = buf[i++], b2 = buf[i++]; if ((st & 0xf0) === 0x90 && b2 > 0) { notes.push({ t, note: a }); open.set(a, t); } else if (open.has(a)) { spans.push({ note: a, t: open.get(a), end: t }); open.delete(a); } }
      return { mime, name, tempo, notes, spans };
    }),
    // hold: ms before moving (a touch long-press grabs the clip); dwell: ms resting at the end before letting go.
    async drag(x0, y0, x1, y1, hold = 0, dwell = 0) {
      const cdp = await page.context().newCDPSession(page);
      if (touch) {
        const pt = (x, y) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0, y0) });
        if (hold) await page.waitForTimeout(hold);
        for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12) }); await page.waitForTimeout(25); }
        if (dwell) await page.waitForTimeout(dwell);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= 12; i++) { await page.mouse.move(x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12); await page.waitForTimeout(20); } if (dwell) await page.waitForTimeout(dwell); await page.mouse.up();
      }
      await page.waitForTimeout(400);
    },
  };
  return h;
}
