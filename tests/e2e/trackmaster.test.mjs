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
  await run('resize a chord clip by dragging its right edge', async (h, page) => {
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
    async drag(x0, y0, x1, y1, hold = 0) {
      const cdp = await page.context().newCDPSession(page);
      if (touch) {
        const pt = (x, y) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0, y0) });
        if (hold) await page.waitForTimeout(hold);
        for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12) }); await page.waitForTimeout(25); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= 12; i++) { await page.mouse.move(x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12); await page.waitForTimeout(20); } await page.mouse.up();
      }
      await page.waitForTimeout(400);
    },
  };
  return h;
}
