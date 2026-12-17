// Renders the widget's pieces from the real Song Rider Suite page in every skin, so the widget looks like the app.
import { createRequire } from 'module';
const { chromium } = createRequire('/home/user/Chord-Rider-Pro/tests/package.json')('playwright');
const OUT = process.argv[2], BASE = process.argv[3] || 'http://127.0.0.1:8790';
const only = process.argv[4] ? process.argv[4].split(',') : null;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: 3 });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto(BASE + '/index.html'); await p.waitForTimeout(1500);
const skins = (await p.evaluate(() => window.SRSSkins.skins.map((s) => s.id))).filter((s) => !only || only.includes(s));
const meta = {};
for (const s of skins) {
  await p.evaluate((s) => localStorage.setItem('srs-skin-v1', s), s); await p.reload(); await p.waitForTimeout(1800);
  const geo = await p.evaluate(() => {
    const imp = (e, css) => { for (const [k, v] of Object.entries(css)) e.style.setProperty(k, v, 'important'); };
    const main = document.querySelector('main.app-shell');
    const mock = document.createElement('section'); mock.className = 'panel composer-panel'; mock.id = 'wmock';
    main.prepend(mock);
    imp(mock, { position: 'fixed', left: '6px', top: '6px', 'z-index': '2147483647', width: '400px', height: '200px', margin: '0', padding: '12px 14px 12px', 'box-sizing': 'border-box', display: 'flex', 'flex-direction': 'column', 'justify-content': 'space-between', overflow: 'hidden', 'border-radius': '26px', visibility: 'visible', transform: 'none', 'min-height': '0', 'max-width': 'none' });
    const nav = document.getElementById('workspaceModeSwitch');
    mock.appendChild(nav);
    imp(nav, { display: 'flex', 'justify-content': 'space-around', 'align-items': 'flex-start', background: 'none', border: '0', 'box-shadow': 'none', padding: '22px 0 0', margin: '0', width: '100%', gap: '0', position: 'static', 'grid-template-columns': 'none', 'min-height': '0', height: 'auto' });
    nav.querySelectorAll('.workspace-mode-btn').forEach((btn) => {
      btn.classList.remove('active'); btn.setAttribute('aria-pressed', 'false');
      imp(btn, { width: '104px', height: '104px', 'min-width': '0', 'min-height': '0', 'max-width': 'none', 'border-radius': '50%', padding: '0', display: 'flex', 'align-items': 'center', 'justify-content': 'center', flex: '0 0 auto', margin: '0', 'grid-template-columns': 'none' });
      const copy = btn.querySelector('.mode-copy'); if (copy) imp(copy, { display: 'none' });
      const ic = btn.querySelector('.srs-theme-mode-icon'); if (ic) imp(ic, { width: '66px', height: '66px', 'min-width': '0', margin: '0', flex: '0 0 auto', transform: 'none' });
      const img = btn.querySelector('.srs-theme-mode-icon img'); if (img) imp(img, { width: '100%', height: '100%', 'object-fit': 'contain' });
    });
    const bot = document.createElement('div'); bot.id = 'wbot'; mock.appendChild(bot);
    imp(bot, { display: 'flex', 'justify-content': 'space-between', 'align-items': 'center', gap: '12px', width: '100%' });
    const tmRow = document.querySelector('.track-master-nav-row'); bot.appendChild(tmRow);
    imp(tmRow, { width: '180px', flex: '0 0 180px', padding: '0', margin: '0', background: 'none', border: '0', 'box-shadow': 'none', display: 'block', position: 'static' });
    const tm = document.getElementById('trackMasterBtn');
    imp(tm, { width: '180px', height: '44px', 'min-height': '0', margin: '0', padding: '0', display: 'flex', 'align-items': 'center', 'justify-content': 'center', 'font-size': '13px', 'white-space': 'nowrap' });
    // Scale Rider is drawn as a second Track Master button (the 24k gold bar in the gold skins).
    const srOld = document.getElementById('scaleRiderBtn'); srOld.id = 'scaleRiderBtnOld'; imp(srOld, { display: 'none' });
    const sr = tm.cloneNode(true); sr.id = 'scaleRiderBtn'; sr.textContent = 'Scale Rider'; sr.title = 'Open Scale Rider'; bot.appendChild(sr);
    // Labels above the circles, in the panel's text colour.
    const col = getComputedStyle(mock).color, m = col.match(/\d+(\.\d+)?/g).map(Number), lum = (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
    const names = { chordRiderModeBtn: 'Chord Rider', babyDawModeBtn: 'Baby DAW', songRiderModeBtn: 'Song Rider' };
    const mr = mock.getBoundingClientRect(), cells = [];
    nav.querySelectorAll('.workspace-mode-btn').forEach((btn) => {
      const r = btn.getBoundingClientRect(), lab = document.createElement('div'); lab.className = 'wlabel'; lab.dataset.for = btn.id; lab.textContent = names[btn.id];
      mock.appendChild(lab);
      imp(lab, { position: 'absolute', left: `${r.left - mr.left + r.width / 2 - 60}px`, top: `${r.top - mr.top - 21}px`, width: '120px', 'text-align': 'center', font: '800 13.5px/18px Inter, ui-sans-serif, system-ui, sans-serif', color: col, 'letter-spacing': '.01em', 'text-shadow': lum > 0.5 ? '0 1px 2px rgba(0,0,0,.85), 0 0 6px rgba(0,0,0,.55)' : '0 0 3px rgba(255,255,255,.95), 0 0 7px rgba(255,255,255,.8)', 'white-space': 'nowrap' });
      cells.push({ id: btn.id, x: r.left + r.width / 2 - 60, y: r.top - 23, w: 120, h: r.height + 31 });
    });
    const bars = ['trackMasterBtn', 'scaleRiderBtn'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { id, x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 }; });
    // The skin's colours, for the widget's song list and buttons.
    const rs = getComputedStyle(document.documentElement), norm = (c) => { if (!c) return null; const d = document.createElement('div'); d.style.color = c; if (!d.style.color) return null; document.body.appendChild(d); const r = getComputedStyle(d).color; d.remove(); return r; };
    const ms = getComputedStyle(mock);
    const palette = { panel: norm(rs.getPropertyValue('--srs-skin-panel').trim()) || ms.backgroundColor, text: norm(rs.getPropertyValue('--srs-skin-text').trim()) || col, muted: norm(rs.getPropertyValue('--srs-skin-muted').trim()) || col, accent: norm(rs.getPropertyValue('--srs-skin-accent').trim()) || norm(rs.getPropertyValue('--srs-skin-gold').trim()) || 'rgb(227, 184, 78)', input: norm(rs.getPropertyValue('--srs-skin-input').trim()) || ms.backgroundColor, line: norm(rs.getPropertyValue('--srs-skin-line').trim()) || col };
    return { cells, bars, mock: { x: mr.left, y: mr.top, w: mr.width, h: mr.height }, labelColor: col, light: lum > 0.5, palette };
  });
  meta[s] = { labelColor: geo.labelColor, palette: geo.palette };
  await p.evaluate(() => {
    for (const e of [document.documentElement, document.body]) { e.style.setProperty('background', 'none', 'important'); e.style.setProperty('background-image', 'none', 'important'); }
    const st = document.createElement('style'); st.textContent = 'html::before,html::after,body::before,body::after{display:none!important}body>*{visibility:hidden!important}#wmock,#wmock *{visibility:visible!important}';
    document.head.appendChild(st);
  });
  // 1. Preview of the whole widget.
  await p.locator('#wmock').screenshot({ path: `${OUT}/preview-${s}.png`, omitBackground: true });
  // 2. Background only (no rounded corners: the phone rounds the widget itself).
  await p.evaluate(() => { const m = document.getElementById('wmock'); for (const c of m.querySelectorAll('*')) c.style.setProperty('visibility', 'hidden', 'important'); m.style.setProperty('border-radius', '0', 'important'); m.style.setProperty('border-color', 'transparent', 'important'); m.style.setProperty('box-shadow', 'none', 'important'); });
  await p.screenshot({ path: `${OUT}/bg-${s}.png`, clip: { x: geo.mock.x + 2, y: geo.mock.y + 2, width: geo.mock.w - 4, height: geo.mock.h - 4 } });
  // 3. Buttons on a see-through background.
  await p.evaluate(() => {
    const m = document.getElementById('wmock'); for (const c of m.querySelectorAll('*')) c.style.setProperty('visibility', 'visible', 'important');
    for (const k of ['background', 'background-image']) m.style.setProperty(k, 'none', 'important');
    m.style.setProperty('border-color', 'transparent', 'important');
    const st = document.createElement('style'); st.textContent = '#wmock::before,#wmock::after{display:none!important}'; document.head.appendChild(st);
  });
  for (const c of [...geo.cells, ...geo.bars]) {
    // Only this piece (and its label) shows, so the crop never catches a neighbour.
    await p.evaluate((id) => {
      const show = new Set([id]);
      for (const e of document.querySelectorAll('#wmock .workspace-mode-btn, #trackMasterBtn, #scaleRiderBtn, #wmock .wlabel')) {
        const on = show.has(e.id) || e.dataset.for === id;
        for (const x of [e, ...e.querySelectorAll('*')]) x.style.setProperty('visibility', on ? 'visible' : 'hidden', 'important');
      }
    }, c.id);
    await p.screenshot({ path: `${OUT}/${c.id}-${s}.png`, clip: { x: c.x, y: c.y, width: c.w, height: c.h }, omitBackground: true });
  }
}
await import('fs').then((fs) => fs.writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta, null, 1)));
console.log('rendered', skins.length);
await b.close();
