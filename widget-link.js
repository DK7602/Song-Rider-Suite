// Song Rider Suite <-> the Android home-screen widget (android-widget/).
//
// 1. The widget makes a random token and adds it to every page it opens (?srsWidgetFeed=<token>). The page
//    keeps it and posts a small "feed" to /api/widget/feed under it: the Chord Rider and Song Rider song lists
//    (and their archives), the song in view, and whether the latest work reached the cloud. The widget reads the feed back with the
//    same token. Song names only; no lyrics, chords or audio.
// 2. Widget buttons open pages with ?srsAction=play|stop|record and/or ?srsProject=<id>. Chord Rider opens the
//    song by naming it the active project before app.js restores it (the same hand-over Song Rider Pro uses).
//    Song Rider Pro, play, stop and record run once the page has started, through the adapter each page
//    registers (window.SRSWidgetLink.register).
// Loaded before app.js on both pages. Does nothing inside frames (Song Rider's hidden playback bridge).
(() => {
  'use strict';
  const noop = { register() {}, changed() {}, publish() {}, embedded: true };
  let q0; try { q0 = new URLSearchParams(location.search); } catch { q0 = new URLSearchParams(); }
  let framed = true; try { framed = window.top !== window; } catch {}
  if (framed || q0.get('playbackBridge') === '1' || q0.get('lyricsOverlay') === '1') { window.SRSWidgetLink = noop; return; }

  const TOKEN_KEY = 'srs-widget-feed-token', PARTS_KEY = 'srs-widget-parts-v1', SENT_KEY = 'srs-widget-feed-sent-v1', AUDIO_KEY = 'srs-widget-audio-v1';
  const ENDPOINT = '/api/widget/feed', LIST_MAX = 40, ARCHIVE_MAX = 30;
  const isSrp = /\/song-rider\//.test(location.pathname);
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
  };

  // ---- the widget's link -------------------------------------------------------------------------------
  const link = { action: null, project: null, isNew: false };
  try {
    const u = new URL(location.href), q = u.searchParams, keys = ['srsWidgetFeed', 'srsAction', 'srsProject', 'srsNew'];
    const tok = q.get('srsWidgetFeed');
    if (tok && /^[A-Za-z0-9_-]{22,128}$/.test(tok)) ls.set(TOKEN_KEY, tok);
    const a = q.get('srsAction'); if (['play', 'stop', 'record'].includes(a)) link.action = a;
    const p = q.get('srsProject'); if (p) link.project = p.slice(0, 200);
    link.isNew = q.get('srsNew') === '1';
    if (keys.some(k => q.has(k))) {
      keys.forEach(k => q.delete(k));
      history.replaceState(history.state, '', u.pathname + (q.toString() ? '?' + q.toString() : '') + u.hash);
    }
  } catch {}
  // Chord Rider: name the song as the active project before app.js starts, so it opens straight away. Not while
  // a never-saved song is open (it would be hidden in its draft slot): then the page opens the song once it is up,
  // through the "unsaved song" question (the adapter's openProject).
  if (!isSrp && link.project) {
    try {
      const all = JSON.parse(ls.get('crp-projects') || '[]');
      let draft = null; try { draft = JSON.parse(ls.get('crp-unsaved-draft-v1') || 'null'); } catch {}
      const unsavedOpen = !!draft?.project && !ls.get('crp-active-project-id');
      if (!(Array.isArray(all) && all.some(p => p && String(p.id) === link.project))) link.project = null;
      else if (!unsavedOpen) { ls.set('crp-active-project-id', link.project); link.project = null; }
    } catch { link.project = null; }
  }

  // ---- the feed ----------------------------------------------------------------------------------------
  const adapters = {};
  let timer = 0;
  const readParts = () => { try { const x = JSON.parse(ls.get(PARTS_KEY) || '{}'); return x && typeof x === 'object' ? x : {}; } catch { return {}; } };
  const clip = (s, n = 80) => String(s ?? '').trim().slice(0, n);
  // linked: a Song Rider song's Chord Rider song (its audio copy plays for it on the widget).
  const cleanItem = x => x && x.id != null ? { id: clip(x.id, 200), name: clip(x.name) || 'Untitled', detail: clip(x.detail, 60), updatedAt: Number(x.updatedAt) || 0, ...(x.linked ? { linked: clip(x.linked, 200) } : {}) } : null;
  const cleanList = (a, n) => (Array.isArray(a) ? a : []).map(cleanItem).filter(Boolean).slice(0, n);
  // The cloud dot answers one question: is all of this person's work in the cloud?
  //   ok: yes. pending/syncing: some songs are still only on this phone (offline, or the app was put away
  //   mid-upload; they go up next time). error: the server turned an upload down, or the account is signed out.
  // A dropped connection is not a failed save, and neither is a failed check for other devices' changes.
  const NET_WORDS = /failed to fetch|load failed|networkerror|network request failed|network connection was lost|internet connection appears to be offline|err_internet|err_network|aborted|timed? ?out/i;
  function isNetworkError(e) {
    if (!e) return false;
    if (Number(e.status) > 0) return false; // the server answered
    if (e.name === 'AbortError' || e.name === 'TimeoutError') return true;
    try { if (navigator.onLine === false) return true; } catch {}
    return NET_WORDS.test(String(e.message || e));
  }
  function errorNote(e) {
    const st = Number(e?.status) || 0;
    if (st === 401 || st === 403) return 'signed out';
    if (st === 413) return 'song too large';
    if (st >= 500) return `server error ${st}`;
    return clip(e?.message || e || 'unknown error', 48);
  }
  // From the page: { signedIn, pending, syncing, error, uploading } (uploading: the error came while sending work up).
  function syncOf(s) {
    const signedIn = !!s.signedIn, pending = Math.max(0, Number(s.pending) || 0), e = s.error || null;
    if (!signedIn) return { signedIn, state: 'local', pending: 0, note: '' };
    const refused = e && !isNetworkError(e) && (pending > 0 || s.uploading || [401, 403].includes(Number(e.status)));
    if (refused) return { signedIn, state: 'error', pending, note: errorNote(e) };
    if (pending > 0) return { signedIn, state: s.syncing ? 'syncing' : 'pending', pending, note: '' };
    return { signedIn, state: 'ok', pending: 0, note: '' };
  }
  function cleanSync(s) {
    if (!s || typeof s !== 'object') return { signedIn: false, state: 'local', pending: 0, note: '' };
    if (typeof s.state !== 'string') return syncOf(s);
    // Already worked out (kept from the last time a page ran).
    return { signedIn: !!s.signedIn, state: ['ok', 'syncing', 'pending', 'error', 'local'].includes(s.state) ? s.state : 'local', pending: Math.max(0, Number(s.pending) || 0), note: clip(s.note, 48) };
  }
  function cleanPart(part) {
    if (!part || typeof part !== 'object') return null;
    const c = part.current;
    return {
      current: c ? { id: c.id == null ? null : clip(c.id, 200), name: clip(c.name) || 'Untitled', detail: clip(c.detail, 60), ...(c.linked ? { linked: clip(c.linked, 200) } : {}) } : null,
      list: cleanList(part.list, LIST_MAX),
      archived: cleanList(part.archived, ARCHIVE_MAX),
      sync: cleanSync(part.sync),
    };
  }
  // A part kept from a page that is not running: it is not uploading now, so "syncing" means its songs wait for
  // the next time it opens. An error noted by a build before this one may have been a dropped connection.
  function settle(part) {
    const s = part?.sync; if (!s || typeof s !== 'object') return part;
    if (s.state === 'syncing' || (s.state === 'error' && !('note' in s))) {
      part.sync = { ...s, state: s.pending > 0 ? 'pending' : 'ok', note: '' };
    }
    return part;
  }
  // This page's part comes from its adapter; the other page's part is what it left the last time it ran.
  function capture() {
    const parts = readParts();
    for (const app of ['crp', 'srp']) if (!adapters[app] && parts[app]) parts[app] = settle(parts[app]);
    for (const [app, a] of Object.entries(adapters)) {
      try { const part = cleanPart(a.part?.()); if (part) parts[app] = part; } catch (e) { console.warn('Widget feed: could not read', app, e); }
    }
    if (document.visibilityState === 'visible') {
      const inView = isSrp ? 'srp' : (adapters.crp?.app?.() || 'crp');
      if (['crp', 'bd', 'srp'].includes(inView)) parts.lastApp = inView;
    }
    ls.set(PARTS_KEY, JSON.stringify(parts));
    return parts;
  }
  // Songs with audio play on the widget itself: audio is the version, audioKey the audio's song. A Chord Rider
  // song plays its rendered copy (widget-audio.js); a Song Rider song linked to one plays that song's copy, and
  // any other Song Rider song (or a linked one whose Chord Rider song has no copy yet) plays its newest take or
  // uploaded audio (song-rider/app.js, shareWidgetAudio).
  function withAudio(part, app) {
    if (!part) return null;
    let map = {}; try { map = JSON.parse(ls.get(AUDIO_KEY) || '{}') || {}; } catch {}
    const mark = x => {
      if (!x || x.id == null) return x;
      const key = app === 'crp' ? 'crp|' + x.id : x.linked && map['crp|' + x.linked]?.v ? 'crp|' + x.linked : 'srp|' + x.id, v = map[key]?.v;
      const { audio, audioKey, ...rest } = x;
      return v ? { ...rest, audio: clip(v, 64), audioKey: key } : rest;
    };
    return { ...part, current: mark(part.current), list: (part.list || []).map(mark), archived: (part.archived || []).map(mark) };
  }
  function buildFeed() {
    const parts = capture();
    return { v: 1, app: parts.lastApp || (isSrp ? 'srp' : 'crp'), skin: ls.get('srs-skin-v1') || 'black-label-plain', crp: withAudio(parts.crp, 'crp'), srp: withAudio(parts.srp, 'srp') };
  }
  function publish({ leaving = false } = {}) {
    clearTimeout(timer); timer = 0;
    const token = ls.get(TOKEN_KEY); if (!token) return;
    let feed; try { feed = buildFeed(); } catch (e) { console.warn('Widget feed failed', e); return; }
    const sig = token.slice(0, 8) + JSON.stringify(feed); // a new widget key (reinstalled widget) posts again
    if (sig === ls.get(SENT_KEY)) return;
    let body = JSON.stringify({ token, feed: { ...feed, at: Date.now() } });
    if (body.length > 46000) { // very long names: send fewer archived songs before giving up
      for (const k of ['crp', 'srp']) if (feed[k]) feed[k] = { ...feed[k], archived: feed[k].archived.slice(0, 8) };
      body = JSON.stringify({ token, feed: { ...feed, at: Date.now() } });
      if (body.length > 46000) return;
    }
    try {
      if (leaving && navigator.sendBeacon) {
        if (navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))) ls.set(SENT_KEY, sig);
        return;
      }
      fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true, credentials: 'same-origin' })
        .then(r => { if (r.ok) ls.set(SENT_KEY, sig); }).catch(() => {});
    } catch {}
  }
  function changed() {
    if (!ls.get(TOKEN_KEY)) return;
    clearTimeout(timer); timer = setTimeout(publish, 2500);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') publish({ leaving: true }); else changed(); });
  window.addEventListener('pagehide', () => publish({ leaving: true }));
  window.addEventListener('srs-skin-change', changed);
  window.addEventListener('storage', e => { if (e.key === PARTS_KEY || e.key === AUDIO_KEY) changed(); });

  // ---- the widget's buttons: play, stop, record a take, open a song ------------------------------------------
  const css = `
.srs-wl{position:fixed!important;inset:0!important;z-index:2147483646!important;display:flex!important;align-items:center!important;justify-content:center!important;background:rgba(0,0,0,.55)!important;padding:18px!important;box-sizing:border-box!important}
.srs-wl-card{width:min(380px,100%)!important;background:var(--srs-skin-panel,#15171b)!important;color:var(--srs-skin-text,#f4f1e8)!important;border:2px solid var(--srs-skin-accent,#e3b84e)!important;border-radius:20px!important;padding:18px!important;box-shadow:0 18px 50px rgba(0,0,0,.55)!important;display:flex!important;flex-direction:column!important;gap:10px!important;font:600 15px/1.3 Inter,ui-sans-serif,system-ui,sans-serif!important;text-align:left!important}
.srs-wl-title{font-size:19px!important;font-weight:800!important;margin:0 0 2px!important;color:inherit!important}
.srs-wl-sub{font-size:13px!important;font-weight:500!important;opacity:.8!important;margin:0!important;color:inherit!important}
.srs-wl-btn{appearance:none!important;display:block!important;width:100%!important;min-height:48px!important;border-radius:14px!important;border:1.5px solid var(--srs-skin-accent,#e3b84e)!important;background:transparent!important;color:inherit!important;font:700 16px/1.2 Inter,ui-sans-serif,system-ui,sans-serif!important;padding:10px 14px!important;text-align:center!important;cursor:pointer!important;margin:0!important;box-shadow:none!important;text-transform:none!important;letter-spacing:0!important}
.srs-wl-go{background:var(--srs-skin-accent,#e3b84e)!important;color:#111!important}
.srs-wl-rec{background:#c62828!important;border-color:#c62828!important;color:#fff!important}
.srs-wl-x{border-color:transparent!important;opacity:.85!important;min-height:40px!important;font-weight:600!important}
.srs-wl-name{display:block!important;width:100%!important;box-sizing:border-box!important;min-height:44px!important;border-radius:12px!important;border:1.5px solid var(--srs-skin-line,rgba(255,255,255,.3))!important;background:var(--srs-skin-input,rgba(255,255,255,.08))!important;color:inherit!important;font:600 16px/1.2 Inter,ui-sans-serif,system-ui,sans-serif!important;padding:8px 12px!important;margin:0!important}
.srs-wl-toast{position:fixed!important;left:50%!important;bottom:28px!important;transform:translateX(-50%)!important;z-index:2147483646!important;background:var(--srs-skin-panel,#15171b)!important;color:var(--srs-skin-text,#f4f1e8)!important;border:1.5px solid var(--srs-skin-accent,#e3b84e)!important;border-radius:999px!important;padding:10px 18px!important;font:700 15px/1.2 Inter,ui-sans-serif,system-ui,sans-serif!important;box-shadow:0 10px 30px rgba(0,0,0,.45)!important}`;
  function addStyle() { if (document.getElementById('srsWidgetLinkStyle')) return; const st = document.createElement('style'); st.id = 'srsWidgetLinkStyle'; st.textContent = css; document.head.appendChild(st); }
  function closeCard() { document.getElementById('srsWidgetCard')?.remove(); }
  // A small card: title, optional line, then buttons [{label, cls, run}] and an optional name field.
  function card({ title, sub = '', buttons = [], name = null }) {
    addStyle(); closeCard();
    const wrap = document.createElement('div'); wrap.id = 'srsWidgetCard'; wrap.className = 'srs-wl'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
    const box = document.createElement('div'); box.className = 'srs-wl-card'; wrap.appendChild(box);
    const h = document.createElement('div'); h.className = 'srs-wl-title'; h.textContent = title; box.appendChild(h);
    if (sub) { const s = document.createElement('div'); s.className = 'srs-wl-sub'; s.textContent = sub; box.appendChild(s); }
    for (const b of buttons) {
      if (b.field) { const i = document.createElement('input'); i.className = 'srs-wl-name'; i.type = 'text'; i.maxLength = 160; i.value = name || ''; i.setAttribute('aria-label', 'New project name'); box.appendChild(i); continue; }
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'srs-wl-btn ' + (b.cls || ''); btn.textContent = b.label;
      btn.addEventListener('click', () => { const field = box.querySelector('.srs-wl-name'); closeCard(); b.run?.(field ? field.value.trim() : ''); });
      box.appendChild(btn);
    }
    wrap.addEventListener('click', e => { if (e.target === wrap) closeCard(); });
    document.body.appendChild(wrap);
    return wrap;
  }
  function toast(msg) {
    addStyle(); document.getElementById('srsWidgetToast')?.remove();
    const t = document.createElement('div'); t.id = 'srsWidgetToast'; t.className = 'srs-wl-toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
  }
  // Playing without a tap: allowed for installed apps on most phones. When the browser says no, ask for one tap.
  function canPlayWithoutTap() {
    if (typeof window.__srsAutoplayAllowed === 'boolean') return window.__srsAutoplayAllowed; // tests
    try {
      if (navigator.userActivation?.isActive) return true;
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return false;
      const c = new C(), ok = c.state === 'running'; c.close?.().catch?.(() => {}); return ok;
    } catch { return false; }
  }
  const quoted = name => `“${name || 'Untitled'}”`;
  function ideaName() {
    const d = new Date();
    return `Idea ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  }
  function runAction(a) {
    const name = a.currentName?.() || '';
    if (link.action === 'play') {
      if (canPlayWithoutTap()) { a.play(); toast(`Playing ${quoted(name)}`); }
      else card({ title: 'Play', sub: name ? `Song: ${name}` : '', buttons: [{ label: '▶ Play', cls: 'srs-wl-go', run: () => a.play() }, { label: 'Cancel', cls: 'srs-wl-x' }] });
    } else if (link.action === 'stop') {
      a.stop(); toast('Stopped');
    } else if (link.action === 'record') {
      const startNew = nm => Promise.resolve(a.newProject(nm || ideaName())).then(created => {
        if (created === false) return;
        card({ title: 'Record a take', sub: `New project: ${a.currentName?.() || nm}`, buttons: [{ label: '● Start recording', cls: 'srs-wl-rec', run: () => a.recordTake() }, { label: 'Not now', cls: 'srs-wl-x' }] });
      });
      if (link.isNew) { startNew(''); return; }
      card({
        title: 'Record a take', name: ideaName(),
        buttons: [
          ...(a.hasCurrent?.() !== false ? [{ label: `● Record in ${quoted(name)}`, cls: 'srs-wl-rec', run: () => a.recordTake() }] : []),
          { field: true },
          { label: '+ New project', cls: 'srs-wl-go', run: v => startNew(v) },
          { label: 'Cancel', cls: 'srs-wl-x' },
        ],
      });
    }
  }
  let actionStarted = false;
  function maybeRunActions() {
    if (actionStarted || (!link.action && !link.project)) return;
    const app = isSrp ? 'srp' : 'crp', a = adapters[app]; if (!a) return;
    actionStarted = true;
    const t0 = Date.now();
    const act = () => { if (link.action) setTimeout(() => { try { runAction(a); } catch (e) { console.warn('Widget action failed', e); } }, 250); };
    const tick = () => {
      if (!a.ready?.()) { if (Date.now() - t0 < 15000) setTimeout(tick, 150); return; }
      if (link.project && a.openProject) {
        const r = a.openProject(link.project);
        // Chord Rider with an unsaved song open asks first: act once the song is open (not at all on Cancel).
        if (r && typeof r.then === 'function') { link.project = null; r.then(ok => { if (ok !== false) act(); }, () => {}); return; }
        // Song Rider Pro's song list can arrive a moment after start-up (signed-in accounts): keep trying briefly.
        if (!r && Date.now() - t0 < 8000) { setTimeout(tick, 250); return; }
      }
      link.project = null;
      act();
    };
    tick();
  }

  window.SRSWidgetLink = {
    embedded: false,
    register(app, adapter) { adapters[app] = adapter; changed(); maybeRunActions(); },
    changed, publish, syncOf,
    get linked() { return !!ls.get(TOKEN_KEY); },
    get pending() { return { ...link }; },
  };
  window.addEventListener('load', () => setTimeout(() => { if (ls.get(TOKEN_KEY)) publish(); }, 3000), { once: true });
})();
