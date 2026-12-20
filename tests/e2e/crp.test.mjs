// Chord Rider Pro browser tests (Playwright + Chromium). Run against a local `wrangler dev`:
//   BASE_URL=http://127.0.0.1:8787 node tests/e2e/crp.test.mjs
// Each test uses fresh browser contexts (separate storage and cookies = separate devices).
// Uncaught page errors fail the test that produced them.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); // resolved through NODE_PATH / global installs

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const INVITE = process.env.INVITE_CODE || 'test-invite';
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const uniq = () => Math.random().toString(36).slice(2, 8);
let browser, passes = 0, failures = 0;

async function device(opts = DESKTOP) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto(BASE + '/index.html', { waitUntil: 'networkidle' });
  return { ctx, page };
}
async function test(name, fn) {
  const opened = [];
  const open = async opts => { const d = await device(opts); opened.push(d); return d.page; };
  try {
    await fn(open);
    const errors = opened.flatMap(d => d.page.errors);
    assert.deepEqual(errors, [], 'page errors');
    passes++; console.log(`  ok  ${name}`);
  } catch (e) {
    failures++; console.log(`  FAIL ${name}\n       ${e.message.split('\n').join('\n       ')}`);
  } finally {
    for (const d of opened) await d.ctx.close().catch(() => {});
  }
}

const cards = page => page.$$eval('#progression .progression-line:not(.carousel-clone) .chord-name', els => els.map(e => e.textContent));
const chips = page => page.$$eval('#compatibleChords .chip', els => els.map(e => e.textContent));
async function build(page, chords) { await page.fill('#chordInput', chords); await page.click('#buildBtn'); }
async function addLine(page, chords) { await page.click('#addLineBtn'); await build(page, chords); }
async function save(page, name) {
  await page.fill('#projectName', name); await page.click('#saveProjectBtn'); await sleep(1200);
  return page.evaluate(() => localStorage.getItem('crp-active-project-id'));
}
async function register(page) {
  const email = `e2e-${uniq()}@example.com`;
  const status = await page.evaluate(async ([email, inviteCode]) => (await fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'password123', inviteCode }) })).status, [email, INVITE]);
  assert.ok(status === 200 || status === 201, `register status ${status}`);
  await page.reload({ waitUntil: 'networkidle' }); await sleep(800);
  return email;
}
async function signIn(page, email) {
  await page.evaluate(async email => { await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'password123' }) }); }, email);
  await page.reload({ waitUntil: 'networkidle' }); await sleep(800);
}
const serverProjects = page => page.evaluate(() => fetch('/api/projects').then(r => r.json()));
const localProjects = page => page.evaluate(() => JSON.parse(localStorage.getItem('crp-projects') || '[]'));
const chordText = p => (p?.rows || []).flat().map(c => c.value).join(' ');

async function main() {
  browser = await chromium.launch();

  await test('unsaved song survives a reload (draft slot)', async open => {
    const page = await open(PHONE);
    await build(page, 'Em C G D'); await sleep(900);
    await page.reload({ waitUntil: 'networkidle' }); await sleep(300);
    assert.deepEqual(await cards(page), ['Em', 'C', 'G', 'D']);
    assert.match(await page.$eval('#syncNotice', e => e.textContent), /Restored the unsaved song/);
  });

  await test('phone: the line carousel is as tall as the line in view (no blank space under a short line)', async open => {
    const page = await open(PHONE);
    for (const [i, l] of ['Am G F C', 'Am G F C Dm Em G Am', 'Am G F C', 'Am G F C'].entries()) {
      if (i) await page.click('#addLineBtn');
      await build(page, l); await sleep(200);
    }
    const show = ri => page.evaluate(ri => {
      const w = document.getElementById('progression'), l = w.querySelector(`.progression-line:not(.carousel-clone)[data-row="${ri}"]`);
      w.style.scrollBehavior = 'auto'; w.scrollLeft = l.offsetLeft - w.offsetLeft; w.dispatchEvent(new Event('scroll'));
    }, ri);
    const gap = () => page.evaluate(() => { const w = document.getElementById('progression'), l = w.querySelector('.progression-line.selected:not(.carousel-clone)'); return { blank: Math.round(w.getBoundingClientRect().bottom - l.getBoundingClientRect().bottom), line: document.getElementById('mobileLineIndicator').textContent }; });
    for (const ri of [0, 1, 2, 0]) {
      await show(ri); await sleep(1000);
      const g = await gap();
      assert.equal(g.line, `Line ${ri + 1} / 4`);
      // The carousel's own padding plus a few px while a swipe settles; the bug was ~950 px.
      assert.ok(g.blank >= 0 && g.blank <= 24, `${g.line}: ${g.blank}px of blank space under the line`);
    }
  });

  await test('phone: CRP setup stays compact on open when Baby DAW last had a non-chord part selected', async open => {
    const page = await open(PHONE);
    await page.click('[data-workspace-mode="baby-daw"]');
    await page.waitForFunction(() => window.CRPParts);
    await page.click('#addPartBtn'); await page.click('.part-choice[data-part-type="vocal"]'); await sleep(300);
    await page.evaluate(() => localStorage.setItem('crp-workspace-mode-v1', 'chord-rider'));
    await page.reload({ waitUntil: 'networkidle' }); await sleep(800);
    const geo = () => page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      const mode = r('#modeTabs'), oct = r('.octave-control'), sus = r('.sustain-control'), input = r('#chordInput'), build = r('#buildBtn');
      const mid = b => b.top + b.height / 2;
      return { oneSetupRow: Math.abs(mid(oct) - mid(sus)) < 12 && oct.left > mode.right && mid(oct) > mode.top && mid(oct) < mode.bottom + 30,
        buildBesideInput: Math.abs(mid(input) - mid(build)) < 12 && build.left >= input.right };
    });
    assert.deepEqual(await geo(), { oneSetupRow: true, buildBesideInput: true }, 'on open');
    await page.click('#toggleCrpControlsBtn'); await page.click('#toggleCrpControlsBtn'); await sleep(200);
    assert.deepEqual(await geo(), { oneSetupRow: true, buildBesideInput: true }, 'after Hide/Show');
  });

  await test('flat input gives a flat key and flat suggestions', async open => {
    const page = await open();
    await build(page, 'Bb Eb F Bb');
    assert.equal(await page.inputValue('#keyInput'), 'Bb');
    assert.deepEqual(await cards(page), ['Bb', 'Eb', 'F', 'Bb'], 'typed chords keep their spelling');
    const bb = await chips(page);
    assert.ok(bb.includes('Bb') && bb.includes('Eb') && !bb.some(c => c.includes('#')), `Bb major chips: ${bb.join(' ')}`);
    await page.fill('#keyInput', 'F'); await page.dispatchEvent('#keyInput', 'input');
    const f = await chips(page);
    assert.ok(f.includes('Bb') && !f.includes('A#'), `F major chips: ${f.join(' ')}`);
  });

  await test('chords typed in capitals (phone keyboard, Caps Lock) are read as meant', async open => {
    const page = await open();
    // The chord and key boxes no longer ask phone keyboards for all capitals.
    assert.equal(await page.getAttribute('#chordInput', 'autocapitalize'), 'off');
    assert.equal(await page.getAttribute('#keyInput', 'autocapitalize'), 'off');
    await build(page, 'EM AM7 BB CMAJ7 F#M7B5 D/F#');
    assert.deepEqual(await cards(page), ['Em', 'Am7', 'Bb', 'Cmaj7', 'F#m7b5', 'D/F#']);
    // A line with any lowercase keeps the usual reading: CM7 is C major 7.
    await addLine(page, 'Am CM7 F');
    assert.deepEqual((await cards(page)).slice(-3), ['Am', 'Cmaj7', 'F']);
    // The Key box too: BBM is B flat minor.
    await page.fill('#keyInput', 'BBM'); await page.dispatchEvent('#keyInput', 'input'); await page.dispatchEvent('#keyInput', 'change'); await sleep(300);
    assert.match(await page.textContent('#keyHint'), /Bb minor/);
  });

  await test('slash chords are accepted, shown and voiced with the bass note', async open => {
    const page = await open();
    await build(page, 'G G/B C D/F#');
    assert.equal(await page.textContent('#status'), '');
    assert.deepEqual(await cards(page), ['G', 'G/B', 'C', 'D/F#']);
    const notes = await page.evaluate(() => window.CRPCore.notesFor({ type: 'chord', value: 'G/B' }, window.CRPCore.snapshot()));
    assert.equal(notes[0], 'B3', `G/B voicing ${notes.join(' ')}`);
  });

  await test('extended chords: 13ths, 11ths, 6/9, altered dominants and "Maj" spellings are read, voiced and drawn', async open => {
    const page = await open();
    await build(page, 'Fm9, Bb13, EbMaj9, Cm9');
    assert.equal(await page.textContent('#status'), '');
    assert.deepEqual(await cards(page), ['Fm9', 'Bb13', 'Ebmaj9', 'Cm9']);
    // ii9–V13–Imaj9–vi9 is in Eb major (the 9ths and 13th count as the 7th chords they grow from), not F minor.
    assert.equal(await page.inputValue('#keyInput'), 'Eb');
    await addLine(page, 'Dm11 G13 Cmaj13 C6/9 C69 Am7(b5) Cm(maj7) G7alt Bbmaj9#11 F13sus4 E7b13 CM13 Gsus');
    assert.equal(await page.textContent('#status'), '');
    assert.deepEqual((await cards(page)).slice(4), ['Dm11', 'G13', 'Cmaj13', 'C6/9', 'C6/9', 'Am7b5', 'CmMaj7', 'G7alt', 'Bbmaj9#11', 'F13sus4', 'E7b13', 'Cmaj13', 'Gsus4']);
    // Bb13 = Bb D F Ab C G: the 7th is there, the 13th on top.
    const pcs = await page.evaluate(() => window.CRPCore.notesFor({ type: 'chord', value: 'Bb13' }, window.CRPCore.snapshot()).map(n => n.replace(/-?\d+$/, '')));
    for (const n of ['A#', 'D', 'F', 'G#', 'C', 'G']) assert.ok(pcs.includes(n), `Bb13 has ${n}: ${pcs.join(' ')}`);
    // Every card draws a diagram on piano and on guitar (every neck style).
    const diagramsOk = () => page.$$eval('#progression .progression-line:not(.carousel-clone) .chord-card', els => els.every(e => e.querySelector('.diagram svg')));
    assert.ok(await diagramsOk(), 'piano diagrams');
    for (const neck of ['open', 'triad', 'barre', 'power', 'shell', 'inversion', 'color']) {
      await page.evaluate(n => window.CRPCore.apply({ ...window.CRPCore.snapshot(), instrument: 'guitar', neck: n }), neck); await sleep(150);
      assert.ok(await diagramsOk(), `guitar ${neck} diagrams`);
    }
    // Still not chords.
    await addLine(page, 'Hm7 C7x Abc');
    assert.match(await page.textContent('#status'), /Skipped unrecognized: Hm7, C7x, Abc/);
  });

  await test('Scale Rider has R&B and the other common genres, and every progression in every key is playable', async open => {
    const page = await open(PHONE);
    const audit = await page.evaluate(() => window.ScaleRider.audit());
    assert.deepEqual(audit.problems, [], 'every progression resolves to chords Chord Rider can play');
    await page.evaluate(() => window.ScaleRider.open());
    const genres = await page.$$eval('[data-g]', els => els.map(e => e.dataset.g));
    for (const g of ['R&B', 'Soul', 'Funk', 'Jazz', 'Blues', 'Reggae', 'Folk', 'Latin', 'Afrobeats', 'Pop', 'Rap', 'Worship']) assert.ok(genres.includes(g), `${g} in ${genres}`);
    await page.click('[data-g="R&B"]');
    assert.equal(await page.locator('#srDialogTitle').textContent(), 'R&B — Choose Style');
    await page.click('[data-s="Neo-Soul"]');
    await page.waitForSelector('.sr-prog');
    await page.click('.sr-prog [data-add]');
    await sleep(600);
    assert.deepEqual(await cards(page), ['Dm9', 'G9', 'Cmaj9', 'Am9'], 'an R&B progression drops into the song');
  });

  await test('a saved song whose key was filled in automatically follows the chords when reopened; a typed key stays', async open => {
    const page = await open(PHONE);
    const ch = v => v.split(' ').map(value => ({ type: 'chord', value }));
    const keyAfterOpening = async (id, projects) => {
      await page.evaluate(([id, projects]) => { localStorage.setItem('crp-projects', JSON.stringify(projects)); localStorage.setItem('crp-active-project-id', id); }, [id, projects]);
      await page.reload({ waitUntil: 'networkidle' }); await sleep(400);
      return page.inputValue('#keyInput');
    };
    const now = Date.now();
    // Saved by an earlier version, whose key guesser called this F minor: it is Eb major.
    assert.equal(await keyAfterOpening('k-old', [{ id: 'k-old', name: 'Old', key: 'Fm', rows: [ch('Fm9 Bb13 Ebmaj9 Cm9')], updatedAt: now }]), 'Eb', 'old one-line song');
    // The same with a second line (the song key is locked once a second line exists, but the automatic key is corrected first).
    assert.equal(await keyAfterOpening('k-two', [{ id: 'k-two', name: 'Two', key: 'Fm', rows: [ch('Fm9 Bb13 Ebmaj9 Cm9'), ch('Abmaj7 Gm7 Fm7 Bb7')], updatedAt: now }]), 'Eb', 'old two-line song');
    // With a Baby DAW chord part saved alongside (it keeps its own copy of the key).
    assert.equal(await keyAfterOpening('k-parts', [{ id: 'k-parts', name: 'Parts', key: 'Fm', rows: [ch('Fm9 Bb13 Ebmaj9 Cm9')], parts: { items: [{ id: 'c1', type: 'chord', name: 'Chords 1', data: { rows: [ch('Fm9 Bb13 Ebmaj9 Cm9')], key: 'Fm' } }], activePartId: 'c1' }, updatedAt: now }]), 'Eb', 'old song with a Baby DAW part');
    // A key the user typed (recorded, or one the earlier guesser would not have picked) is kept.
    assert.equal(await keyAfterOpening('k-typed', [{ id: 'k-typed', name: 'Typed', key: 'Fm', keyAuto: false, rows: [ch('Fm9 Bb13 Ebmaj9 Cm9')], updatedAt: now }]), 'Fm', 'recorded as typed');
    assert.equal(await keyAfterOpening('k-typed2', [{ id: 'k-typed2', name: 'Typed 2', key: 'G', rows: [ch('Fm9 Bb13 Ebmaj9 Cm9')], updatedAt: now }]), 'G', 'a key no guesser picked');
    // Typing a key and reloading keeps it; the saved song records that it was typed.
    await page.fill('#keyInput', 'Ab'); await page.dispatchEvent('#keyInput', 'input'); await sleep(1500);
    await page.reload({ waitUntil: 'networkidle' }); await sleep(400);
    assert.equal(await page.inputValue('#keyInput'), 'Ab');
    assert.equal((await localProjects(page)).find(p => p.id === 'k-typed2')?.keyAuto, false);
  });

  await test('Scale Rider offers colourful versions of each progression in the colours its style uses', async open => {
    const page = await open();
    await page.fill('#keyInput', 'C'); await page.dispatchEvent('#keyInput', 'input'); await page.dispatchEvent('#keyInput', 'change');
    const rows = async (g, s) => {
      await page.evaluate(() => window.ScaleRider.open()); await page.click(`[data-g="${g}"]`); await page.click(`[data-s="${s}"]`); await page.waitForSelector('.sr-prog');
      const r = await page.$$eval('.sr-prog', els => els.map(e => [e.querySelector('.sr-prog-meta').textContent.split(' • ').pop(), e.querySelector('.sr-prog-chords').textContent]));
      await page.keyboard.press('Escape'); return r;
    };
    const jazz = await rows('Jazz', 'Standards');
    assert.deepEqual(jazz.slice(0, 4), [['Core', 'Dm7 • G7 • Cmaj7'], ['9th color', 'Dm9 • G9 • Cmaj9'], ['13th color', 'Dm11 • G13 • C6/9'], ['Altered', 'Dm9 • G7alt • Cmaj9']]);
    const pop = await rows('Pop', 'Contemporary');
    assert.deepEqual(pop.slice(0, 5).map(r => r[0]), ['Core', '7th color', 'Color', 'Add9 & sus', '9th color'], 'the written progression and the older versions stay first');
    assert.deepEqual(pop[3], ['Add9 & sus', 'Cadd9 • Gsus4 • Am7 • Fmaj7']);
    const trap = await rows('Rap', 'Trap');
    assert.ok(trap.some(r => r[0] === 'Dark color' && r[1] === 'Amadd9 • Fmaj7#11 • Cmaj7 • G6'), JSON.stringify(trap.slice(0, 5)));
    const blues = await rows('Blues', 'Chicago Blues');
    assert.ok(blues.some(r => r[0] === '9th & 13th' && r[1] === 'C9 • F13 • G7#9 • C9'), JSON.stringify(blues));
    // Punk stays in power chords and plain triads.
    assert.ok((await rows('Rock', 'Punk')).every(r => ['Core', '7th color', 'Color'].includes(r[0])));
  });

  await test('Scale Rider plays major progressions in the relative major of a minor key', async open => {
    const page = await open();
    await page.fill('#keyInput', 'Am'); await page.dispatchEvent('#keyInput', 'input');
    await page.click('#scaleRiderBtn'); await page.click('[data-g="Pop"]'); await page.click('[data-s="Contemporary"]');
    const first = await page.$eval('.sr-prog .sr-prog-chords', e => e.textContent);
    assert.equal(first, 'C • G • Am • F');
    // The song key's notes, numbered, sit in the toolbar beside Scales.
    assert.deepEqual(await page.$$eval('.sr-toolbar .sr-key-note', els => els.map(e => `${e.querySelector('small').textContent}${e.querySelector('b').textContent}`)),
      ['1A', '2B', '3C', '4D', '5E', '6F', '7G']);
    await page.click('#srFav');
    assert.equal(await page.$$eval('.sr-toolbar .sr-key-note b', els => els.map(e => e.textContent).join(' ')), 'A B C D E F G', 'Favorites shows the key notes too');
    await page.click('.sr-back'); await page.click('.sr-back');
    await page.fill('#keyInput', 'Bb'); await page.dispatchEvent('#keyInput', 'input');
    await page.click('[data-s="Contemporary"]');
    assert.equal(await page.$$eval('.sr-toolbar .sr-key-note b', els => els.map(e => e.textContent).join(' ')), 'Bb C D Eb F G A');
    await page.keyboard.press('Escape');
    assert.equal(await page.$('.sr-layer'), null, 'Escape closes Scale Rider');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'scaleRiderBtn', 'focus returns to the trigger');
  });

  await test('undo and redo cover builds and deletes', async open => {
    const page = await open();
    await build(page, 'C F G');
    await build(page, 'C F G Am');
    await page.click('#progression .progression-line:not(.carousel-clone) .chord-card .remove');
    assert.deepEqual(await cards(page), ['F', 'G', 'Am']);
    await page.click('#undoBtn');
    assert.deepEqual(await cards(page), ['C', 'F', 'G', 'Am']);
    await page.click('#undoBtn');
    assert.deepEqual(await cards(page), ['C', 'F', 'G']);
    await page.click('#redoBtn');
    assert.deepEqual(await cards(page), ['C', 'F', 'G', 'Am']);
  });

  await test('stale device edit becomes a conflict copy instead of overwriting', async open => {
    const pc = await open(), phone = await open();
    const email = await register(pc);
    await build(pc, 'C F G C'); const id = await save(pc, `Clash ${uniq()}`);
    await signIn(phone, email);
    await phone.evaluate(id => window.CRPCore.loadProjectById(id), id); await sleep(300);
    await phone.context().setOffline(true);
    await addLine(phone, 'Bb Eb F Bb'); await sleep(1200);          // edit on the phone while offline
    await addLine(pc, 'Am Dm E7 Am'); await sleep(1500);             // edit on the PC (saved to cloud)
    await phone.context().setOffline(false);
    await phone.evaluate(() => window.dispatchEvent(new Event('online'))); await sleep(3000);
    const { projects } = await serverProjects(pc);
    const original = projects.find(p => p.id === id), copy = projects.find(p => / \(conflict copy /.test(p.name));
    assert.match(chordText(original), /Am Dm E7 Am/, 'the PC edit is kept on the original song');
    assert.ok(copy, 'a conflict copy was uploaded');
    assert.match(chordText(copy), /Bb Eb F Bb/, 'the phone edit is kept in the conflict copy');
    assert.match(await phone.$eval('#syncNotice', e => e.textContent), /Both versions are kept/);
  });

  await test('a song deleted on one device stays deleted on the other', async open => {
    const a = await open(), b = await open();
    const email = await register(a);
    await build(a, 'D G A D'); const id = await save(a, `Doomed ${uniq()}`);
    await signIn(b, email);
    assert.ok((await localProjects(b)).some(p => p.id === id), 'device B has the song');
    await a.click('#projectList .project-item.current .delete'); await sleep(1500);
    await b.reload({ waitUntil: 'networkidle' }); await sleep(1500);
    await b.reload({ waitUntil: 'networkidle' }); await sleep(1500);
    assert.ok(!(await localProjects(b)).some(p => p.id === id), 'device B dropped the song');
    assert.ok(!(await serverProjects(a)).projects.some(p => p.id === id), 'device B did not re-upload it');
  });

  await test('line Duplicate/Delete buttons have separated 44px targets', async open => {
    const page = await open(PHONE);
    await build(page, 'C G');
    const r = await page.evaluate(() => {
      const line = document.querySelector('#progression .progression-line:not(.carousel-clone)');
      const box = s => { const b = line.querySelector(s).getBoundingClientRect(), a = getComputedStyle(line.querySelector(s), '::after'); return { cx: b.left + b.width / 2, w: parseFloat(a.width), h: parseFloat(a.height) }; };
      return { dup: box('.duplicate-line'), del: box('.delete-line') };
    });
    assert.ok(r.dup.w >= 44 && r.dup.h >= 44 && r.del.w >= 44 && r.del.h >= 44, JSON.stringify(r));
    assert.ok((r.del.cx - r.del.w / 2) - (r.dup.cx + r.dup.w / 2) >= 8, 'hit areas do not touch');
  });

  await test('home-screen widget links: Scale Rider opens from its link, and the page hands the chosen skin to the widget on Android', async open => {
    const ANDROID = { ...PHONE, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' };
    const page = await open(ANDROID);
    // Stand in for Android: record the app links instead of following them.
    await page.addInitScript(() => { window.__links = []; window.__srsOpenAppLink = u => window.__links.push(u); });
    await page.evaluate(() => localStorage.setItem('srs-skin-v1', 'rider-light'));
    await page.goto(`${BASE}/index.html?workspace=chord-rider&scaleRider=1&srsWidget=1&srsWidgetSkin=black-label-plain`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.sr-layer', { timeout: 5000 });
    assert.equal(await page.evaluate(() => location.search), '?workspace=chord-rider', 'widget and Scale Rider markers are cleaned from the address');
    // The widget shows Black Label Plain, the app is on Rider Light: one tap matches them.
    await page.waitForSelector('#srsWidgetPrompt', { timeout: 5000 });
    assert.match(await page.textContent('#srsWidgetPrompt'), /Match your home-screen widget to Rider Light\?/);
    await page.click('#srsWidgetPrompt .srs-widget-prompt-go');
    let links = await page.evaluate(() => window.__links);
    assert.equal(links.length, 1);
    assert.match(links[0], /^intent:\/\/skin\/rider-light#Intent;scheme=songridersuite;package=com\.songridersuite\.widget;S\.browser_fallback_url=[^;]+;end$/);
    assert.equal(await page.$('#srsWidgetPrompt'), null, 'the prompt goes away');
    // Picking a skin sends it straight away, with no prompt after.
    await page.click('.sr-layer .sr-close'); await page.waitForSelector('.sr-layer', { state: 'detached' });
    await page.evaluate(() => window.SRSSkins.open());
    await page.click('[data-srs-skin-choice="candy-pop"]');
    links = await page.evaluate(() => window.__links);
    assert.match(links[1] || '', /^intent:\/\/skin\/candy-pop#Intent;/);
    await sleep(1900);
    assert.equal(await page.$('#srsWidgetPrompt'), null, 'no prompt once the widget has the skin');
    // Opened again later with the skin the widget shows: nothing to ask.
    await page.goto(`${BASE}/song-rider/index.html?crpMode=1&srsWidget=1&srsWidgetSkin=candy-pop`, { waitUntil: 'networkidle' });
    assert.equal(await page.evaluate(() => location.search), '?crpMode=1');
    await sleep(1900);
    assert.equal(await page.$('#srsWidgetPrompt'), null);
    // The widget app was removed: Android sends the page to its fallback, and the page stops asking.
    await page.evaluate(() => { location.hash = 'srs-widget-missing'; });
    await sleep(300);
    assert.deepEqual(await page.evaluate(() => [localStorage.getItem('srs-widget-v1'), location.hash]), [null, '']);
    // Not on Android (or never opened from the widget): never asks.
    const pc = await open(DESKTOP);
    await pc.goto(`${BASE}/index.html?srsWidget=1&srsWidgetSkin=black-label-plain`, { waitUntil: 'networkidle' });
    await sleep(1900);
    assert.equal(await pc.$('#srsWidgetPrompt'), null);
  });

  await test('widget feed: a widget link opens that song, and the page posts the song list the widget reads (no login)', async open => {
    const page = await open(PHONE);
    const posts = []; page.on('request', r => { if (r.url().includes('/api/widget/feed') && r.method() === 'POST') posts.push(JSON.parse(r.postData())); });
    await page.evaluate(() => {
      const now = Date.now();
      localStorage.setItem('crp-projects', JSON.stringify([
        { id: 'p-a', name: 'Alpha Song', bpm: 100, rows: [[{ type: 'chord', value: 'Am' }, { type: 'chord', value: 'F' }]], updatedAt: now - 5000 },
        { id: 'p-b', name: 'Bravo Song', bpm: 120, rows: [[{ type: 'chord', value: 'G' }]], updatedAt: now },
      ]));
      localStorage.setItem('crp-active-project-id', 'p-b');
    });
    const tok = 'tokE2E_' + uniq() + 'abcdefghijklmnopqrstu';
    await page.goto(`${BASE}/index.html?workspace=chord-rider&srsWidget=1&srsWidgetSkin=black-label-plain&srsWidgetFeed=${tok}&srsProject=p-a`, { waitUntil: 'networkidle' });
    assert.equal(await page.inputValue('#projectName'), 'Alpha Song', 'the tapped song is open');
    assert.equal(await page.evaluate(() => location.search), '?workspace=chord-rider', 'widget markers are cleaned from the address');
    for (let i = 0; i < 40 && !posts.length; i++) await sleep(250);
    assert.ok(posts.length >= 1, 'the page posted the song list');
    const got = await page.evaluate(async t => (await fetch('/api/widget/feed', { headers: { Authorization: 'Bearer ' + t } })).json(), tok);
    assert.equal(got.feed?.app, 'crp');
    assert.equal(got.feed?.crp?.current?.name, 'Alpha Song');
    assert.match(got.feed?.crp?.current?.detail || '', /100 BPM/);
    assert.deepEqual(got.feed.crp.list.map(x => x.name), ['Bravo Song', 'Alpha Song'], 'newest first');
    assert.equal(got.feed.crp.sync.signedIn, false);
    assert.equal(got.feed.crp.sync.state, 'local');
    // Renaming the song updates the widget (after a short pause), without the widget asking.
    posts.length = 0;
    await save(page, 'Alpha Song 2');
    for (let i = 0; i < 40 && !posts.some(p => p.feed?.crp?.current?.name === 'Alpha Song 2'); i++) await sleep(250);
    assert.ok(posts.some(p => p.feed?.crp?.current?.name === 'Alpha Song 2'), 'the new name is posted');
    // A link without a token, or a song that is gone, does nothing harmful.
    await page.goto(`${BASE}/index.html?workspace=chord-rider&srsProject=nope`, { waitUntil: 'networkidle' });
    assert.equal(await page.inputValue('#projectName'), 'Alpha Song 2');
  });

  await test('widget Archive and cloud dot: archived songs are posted apart from the list and open from a link; red only when the server turns an upload down', async open => {
    const page = await open(PHONE);
    const posts = []; page.on('request', r => { if (r.url().includes('/api/widget/feed') && r.method() === 'POST') posts.push(JSON.parse(r.postData())); });
    await page.evaluate(() => {
      const now = Date.now();
      localStorage.setItem('crp-projects', JSON.stringify([
        { id: 'p-a', name: 'Alpha Song', bpm: 100, rows: [[{ type: 'chord', value: 'Am' }]], updatedAt: now },
        { id: 'p-old', name: 'Old Archived', bpm: 84, rows: [[{ type: 'chord', value: 'D' }]], archived: true, updatedAt: now - 9000 },
      ]));
      localStorage.setItem('crp-active-project-id', 'p-a');
      // What Song Rider left last time: a check for other devices' changes cut short, and an error from an older build.
      localStorage.setItem('srs-widget-parts-v1', JSON.stringify({ srp: { current: null, list: [{ id: 's1', name: 'Hook', detail: '', updatedAt: 1 }],
        archived: [{ id: 's-old', name: 'Retired Verse', detail: '', updatedAt: 2 }], sync: { signedIn: true, state: 'syncing', pending: 0 } } }));
    });
    const tok = 'tokARC_' + uniq() + 'abcdefghijklmnopqrstu';
    await page.goto(`${BASE}/index.html?workspace=chord-rider&srsWidget=1&srsWidgetFeed=${tok}&srsProject=p-old`, { waitUntil: 'networkidle' });
    assert.equal(await page.inputValue('#projectName'), 'Old Archived', 'an archived song opens from its widget link');
    for (let i = 0; i < 40 && !posts.length; i++) await sleep(250);
    const got = await page.evaluate(async t => (await fetch('/api/widget/feed', { headers: { Authorization: 'Bearer ' + t } })).json(), tok);
    assert.deepEqual(got.feed.crp.list.map(x => x.name), ['Alpha Song'], 'archived songs stay off the song list');
    assert.deepEqual(got.feed.crp.archived.map(x => [x.id, x.name, x.detail]), [['p-old', 'Old Archived', '84 BPM']]);
    assert.equal(got.feed.crp.current.id, 'p-old');
    assert.deepEqual(got.feed.srp.archived.map(x => x.name), ['Retired Verse'], "Song Rider's archive is kept");
    assert.equal(got.feed.srp.sync.state, 'ok', 'Song Rider is not running, so it is not still saving');
    // An error kept from an older build (maybe only a dropped connection): songs waiting show as not uploaded, not failed.
    await page.evaluate(() => {
      const parts = JSON.parse(localStorage.getItem('srs-widget-parts-v1'));
      parts.srp.sync = { signedIn: true, state: 'error', pending: 2 };
      localStorage.setItem('srs-widget-parts-v1', JSON.stringify(parts));
      localStorage.removeItem('srs-widget-feed-sent-v1');
      window.SRSWidgetLink.publish();
    });
    await sleep(800);
    const got2 = await page.evaluate(async t => (await fetch('/api/widget/feed', { headers: { Authorization: 'Bearer ' + t } })).json(), tok);
    assert.deepEqual([got2.feed.srp.sync.state, got2.feed.srp.sync.pending], ['pending', 2]);
    // The rules the pages use.
    const rules = await page.evaluate(() => {
      const f = (s) => { const r = window.SRSWidgetLink.syncOf(s); return r.state + (r.note ? ':' + r.note : ''); };
      const net = new TypeError('Failed to fetch'), err = (status, message = 'x') => Object.assign(new Error(message), { status });
      return [
        f({ signedIn: false, pending: 3 }),
        f({ signedIn: true, pending: 0 }),
        f({ signedIn: true, pending: 0, syncing: true }),
        f({ signedIn: true, pending: 2, syncing: true }),
        f({ signedIn: true, pending: 2, error: net }),
        f({ signedIn: true, pending: 0, error: net, uploading: true }),
        f({ signedIn: true, pending: 0, error: Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' }) }),
        f({ signedIn: true, pending: 0, error: err(503) }),
        f({ signedIn: true, pending: 1, error: err(500) }),
        f({ signedIn: true, pending: 0, error: err(401, 'Please log in.') }),
        f({ signedIn: true, pending: 0, error: err(413), uploading: true }),
        f({ signedIn: true, pending: 1, error: err(409, 'Song changed elsewhere') }),
      ];
    });
    assert.deepEqual(rules, ['local', 'ok', 'ok', 'syncing', 'pending', 'ok', 'ok', 'ok', 'error:server error 500', 'error:signed out', 'error:song too large', 'error:Song changed elsewhere']);
  });

  await test('widget Play: after a pause the open song gets an audio copy under the widget code, and the feed marks it so the widget plays it on the phone (no login)', async open => {
    const page = await open(PHONE);
    await page.context().addInitScript(() => { window.__srsWidgetAudioIdleMs = 1200; });
    // Counted once the server has answered (it stores the copy first), so the copy can be fetched straight after.
    const puts = []; page.on('response', r => { if (r.url().includes('/api/widget/audio') && r.request().method() === 'PUT' && r.ok()) puts.push(r.url()); });
    await page.evaluate(() => {
      const now = Date.now();
      localStorage.setItem('crp-projects', JSON.stringify([
        { id: 'p-a', name: 'Alpha Song', bpm: 120, beats: 4, rows: [['C', 'G', 'Am', 'F'].map(value => ({ type: 'chord', value }))], updatedAt: now },
        { id: 'p-b', name: 'Bravo Song', bpm: 90, rows: [[{ type: 'chord', value: 'D' }]], updatedAt: now - 5000 },
      ]));
      localStorage.setItem('crp-active-project-id', 'p-a');
    });
    const tok = 'tokAUD_' + uniq() + 'abcdefghijklmnopqrstu';
    await page.goto(`${BASE}/index.html?workspace=chord-rider&srsWidget=1&srsWidgetFeed=${tok}`, { waitUntil: 'networkidle' });
    for (let i = 0; i < 120 && !puts.length; i++) await sleep(250);
    assert.equal(puts.length, 1, 'one copy is sent');
    assert.match(puts[0], /\/api\/widget\/audio\?key=crp%7Cp-a&v=[0-9a-f]{18}$/);
    const fetchCopy = () => page.evaluate(async t => {
      const r = await fetch('/api/widget/audio?key=crp%7Cp-a', { headers: { Authorization: 'Bearer ' + t } });
      const ab = await r.arrayBuffer(), head = Array.from(new Uint8Array(ab.slice(0, 4)));
      let dur; try { dur = (await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(ab)).duration; } catch (e) { dur = String(e); }
      return { status: r.status, v: r.headers.get('x-audio-version'), head, dur };
    }, tok);
    const copy = await fetchCopy();
    assert.equal(copy.status, 200);
    assert.deepEqual(copy.head, [0x1a, 0x45, 0xdf, 0xa3], 'a WebM file');
    assert.ok(copy.dur > 1, 'it plays: ' + copy.dur);
    const feedNow = () => page.evaluate(async t => (await fetch('/api/widget/feed', { headers: { Authorization: 'Bearer ' + t } })).json(), tok);
    let feed;
    for (let i = 0; i < 40; i++) { feed = (await feedNow()).feed; if (feed?.crp?.current?.audio) break; await sleep(250); }
    assert.deepEqual([feed.crp.current.audioKey, feed.crp.current.audio], ['crp|p-a', copy.v], 'the widget is told the open song can play');
    assert.equal(feed.crp.list.find(x => x.id === 'p-a').audio, copy.v);
    assert.equal(feed.crp.list.find(x => x.id === 'p-b').audio, undefined, 'a song not opened since has no copy (Play opens the suite)');
    // Nothing changed: nothing sent again. A changed song: a new copy, after the pause.
    await sleep(2500);
    assert.equal(puts.length, 1, 'no second copy of the same song');
    await addLine(page, 'Em D');
    await save(page, 'Alpha Song');
    for (let i = 0; i < 120 && puts.length < 2; i++) await sleep(250);
    assert.equal(puts.length, 2, 'the changed song is sent again');
    const v2 = new URL(puts[1]).searchParams.get('v');
    assert.notEqual(v2, copy.v, 'a new version');
    const copy2 = await fetchCopy();
    assert.equal(copy2.v, v2, 'the new copy replaces the old one');
    assert.ok(copy2.dur > copy.dur, `longer song, longer copy: ${copy.dur} -> ${copy2.dur}`);
    // A Song Rider song linked to this Chord Rider song plays its copy. One not linked plays its own newest audio
    // (Song Rider points the widget at it, see srp.test.mjs), as does a linked one whose Chord Rider song has no
    // copy; with neither, Play opens the suite.
    await page.evaluate(() => {
      const parts = JSON.parse(localStorage.getItem('srs-widget-parts-v1') || '{}');
      parts.srp = { current: { id: 's1', name: 'Hook', detail: '', linked: 'p-a' },
        list: [{ id: 's1', name: 'Hook', detail: '', linked: 'p-a', updatedAt: 4 }, { id: 's2', name: 'Free Verse', detail: '', updatedAt: 3 },
          { id: 's3', name: 'Linked, no copy', detail: '', linked: 'p-zz', updatedAt: 2 }, { id: 's4', name: 'Nothing', detail: '', updatedAt: 1 }],
        archived: [{ id: 's5', name: 'Old Take', detail: '', updatedAt: 0 }], sync: { signedIn: false, pending: 0, state: 'local' } };
      localStorage.setItem('srs-widget-parts-v1', JSON.stringify(parts));
      const m = JSON.parse(localStorage.getItem('srs-widget-audio-v1') || '{}');
      for (const id of ['s1', 's2', 's3', 's5']) m['srp|' + id] = { sig: 'x', v: 'own-' + id, at: Date.now() };
      localStorage.setItem('srs-widget-audio-v1', JSON.stringify(m));
      localStorage.removeItem('srs-widget-feed-sent-v1');
      window.SRSWidgetLink.publish();
    });
    for (let i = 0; i < 40; i++) { feed = (await feedNow()).feed; if (feed?.srp?.list?.[0]?.audio === copy2.v) break; await sleep(250); }
    assert.deepEqual(feed.srp.list.map(x => [x.id, x.audioKey, x.audio]), [['s1', 'crp|p-a', copy2.v], ['s2', 'srp|s2', 'own-s2'], ['s3', 'srp|s3', 'own-s3'], ['s4', undefined, undefined]]);
    assert.deepEqual(feed.srp.archived.map(x => [x.id, x.audioKey, x.audio]), [['s5', 'srp|s5', 'own-s5']], 'archived Song Rider songs play too');
    assert.equal(feed.srp.current.audioKey, 'crp|p-a');
  });

  await test('widget link to another song while a never-saved song is open: asks first, keeps the unsaved song, then opens the picked one', async open => {
    const page = await open(PHONE);
    await page.evaluate(() => localStorage.setItem('crp-projects', JSON.stringify([{ id: 'p-a', name: 'Alpha Song', bpm: 100, rows: [[{ type: 'chord', value: 'Am' }]], updatedAt: Date.now() }])));
    await page.reload({ waitUntil: 'networkidle' });
    await build(page, 'Em C G D'); await sleep(900);
    assert.deepEqual(await page.evaluate(() => [!!localStorage.getItem('crp-unsaved-draft-v1'), localStorage.getItem('crp-active-project-id')]), [true, null]);
    const tok = 'tokDraft_' + uniq() + 'abcdefghijklmnopqrstu';
    // Cancel: stays on the unsaved song.
    await page.goto(`${BASE}/index.html?workspace=chord-rider&srsWidgetFeed=${tok}&srsProject=p-a&srsAction=play`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#unsavedProjectExitDialog:not([hidden])', { timeout: 15000 });
    assert.deepEqual(await cards(page), ['Em', 'C', 'G', 'D'], 'the unsaved song is on screen behind the question');
    await page.click('#unsavedProjectExitDialog [data-cancel]');
    await sleep(600);
    assert.deepEqual(await cards(page), ['Em', 'C', 'G', 'D']);
    assert.equal(await page.evaluate(() => window.CRPParts.isPlaying()), false, 'no action after Cancel');
    // Save: the unsaved song is kept in Projects, then the picked song opens.
    await page.goto(`${BASE}/index.html?workspace=chord-rider&srsWidgetFeed=${tok}&srsProject=p-a`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#unsavedProjectExitDialog:not([hidden])', { timeout: 15000 });
    await page.fill('#unsavedProjectNameInput', 'Kept Draft');
    await page.click('#unsavedProjectExitDialog [data-save]');
    await page.waitForFunction(() => document.getElementById('projectName').value === 'Alpha Song', null, { timeout: 8000 });
    const names = (await localProjects(page)).map(p => p.name);
    assert.ok(names.includes('Kept Draft') && names.includes('Alpha Song'), JSON.stringify(names));
  });

  await test('widget opens skip the suite logo screen (Android has just shown its own); a normal first open still shows it once', async open => {
    const page = await open(PHONE);
    // A new tab is a fresh app start: its own session, so the logo screen has not been shown in it yet.
    const fresh = async () => { const p = await page.context().newPage(); p.on('pageerror', e => page.errors.push(e.message)); return p; };
    const logo = p => p.evaluate(() => [document.documentElement.classList.contains('srs-booted'), !!document.getElementById('srsBoot')]);
    const widgetQuery = 'srsWidget=1&srsWidgetSkin=black-label-plain';
    for (const path of [`/?workspace=chord-rider&${widgetQuery}`, `/song-rider/index.html?crpMode=1&${widgetQuery}`]) {
      const p = await fresh();
      await p.goto(BASE + path, { waitUntil: 'domcontentloaded' });
      assert.deepEqual(await logo(p), [true, false], `no logo screen when the widget opens ${path}`);
      // Moving between apps in the same visit shows none either.
      await p.goto(BASE + (path.startsWith('/song') ? '/?workspace=chord-rider' : '/song-rider/index.html?crpMode=1'), { waitUntil: 'domcontentloaded' });
      assert.deepEqual(await logo(p), [true, false], `no logo screen moving on from ${path}`);
      await p.close();
    }
    for (const path of ['/?workspace=chord-rider', '/song-rider/index.html?crpMode=1']) {
      const p = await fresh();
      await p.goto(BASE + path, { waitUntil: 'domcontentloaded' });
      assert.deepEqual(await logo(p), [false, true], `the logo screen shows on a normal first open of ${path}`);
      await p.waitForFunction(() => !document.getElementById('srsBoot'), null, { timeout: 8000 });
      await p.reload({ waitUntil: 'domcontentloaded' });
      assert.deepEqual(await logo(p), [true, false], 'once per visit');
      await p.close();
    }
  });

  await test('Scale Rider buttons (Chord Rider and Baby DAW Lead/Bass) are the same 24k gold as Track Master in every skin', async open => {
    const page = await open(PHONE);
    const skins = await page.evaluate(() => window.SRSSkins.skins.map(s => s.id));
    assert.ok(skins.length >= 10);
    for (const id of skins) {
      await page.evaluate(id => window.SRSSkins.apply(id), id);
      const r = await page.evaluate(() => {
        const look = id => { const e = document.getElementById(id), c = getComputedStyle(e); return [c.backgroundImage, c.color, c.webkitTextFillColor, getComputedStyle(e.querySelector('span')).color]; };
        return { tm: look('trackMasterBtn')[0], sr: look('scaleRiderBtn'), lead: look('leadScaleRiderBtn') };
      });
      assert.match(r.tm, /linear-gradient/, `${id}: Track Master is gold`);
      for (const k of ['sr', 'lead']) assert.deepEqual(r[k], [r.tm, 'rgb(23, 16, 5)', 'rgb(23, 16, 5)', 'rgb(23, 16, 5)'], `${id}: ${k}`);
    }
  });

  await browser.close();
  console.log(`\n${passes} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
