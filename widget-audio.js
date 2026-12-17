// Song Rider Suite -> the Android widget's Play button (android-widget/.../PlayerService.java).
//
// While the widget is linked (widget-link.js holds its token), Chord Rider / Baby DAW keep an audio copy of the
// song that's open. Once the page has sat idle for a moment after the song opened or changed (visible, nothing
// playing or recording), it renders the song's mix offline with Baby DAW's Export audio mix engine
// (CRPParts.renderWidgetMix), encodes it as Opus in a WebM file (WebCodecs), and puts it under the widget token
// (PUT /api/widget/audio). widget-link.js then tells the widget which songs have a copy (and Song Rider songs
// linked to one), and the widget plays the copy itself. Songs without a copy still open the suite to play.
// Loaded after parts.js on the Chord Rider page only. Does nothing in frames or without WebCodecs.
(() => {
  'use strict';
  const MAP_KEY = 'srs-widget-audio-v1', TOKEN_KEY = 'srs-widget-feed-token';
  const PROJECTS_KEY = 'crp-projects', ACTIVE_KEY = 'crp-active-project-id';
  const IDLE_MS = Number(window.__srsWidgetAudioIdleMs) || 8000; // tests shorten it
  const CHECK_MS = Math.min(4000, IDLE_MS);
  const RETRY_MS = 2 * 60 * 1000, MAP_MAX = 80, BITRATE = 96000;
  // What changes the sound of a saved song (not its name, notes, archive flag or which part is selected).
  const SOUND_FIELDS = ['instrument', 'mode', 'sound', 'octave', 'capo', 'transpose', 'rows', 'bpm', 'beats', 'loop', 'key', 'beatMaker', 'parts'];

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };
  const readMap = () => { try { const m = JSON.parse(ls.get(MAP_KEY) || '{}'); return m && typeof m === 'object' ? m : {}; } catch { return {}; } };
  function writeMap(m) {
    // Chord Rider copies only (Song Rider keeps its own entries): the server keeps the newest MAP_MAX as well.
    const keys = Object.keys(m).filter(k => k.startsWith('crp|'));
    if (keys.length > MAP_MAX) keys.sort((a, b) => (m[a]?.at || 0) - (m[b]?.at || 0)).slice(0, keys.length - MAP_MAX).forEach(k => delete m[k]);
    ls.set(MAP_KEY, JSON.stringify(m));
  }

  // ---- Opus in WebM -------------------------------------------------------------------------------------------
  const concat = arrs => { const n = arrs.reduce((t, a) => t + a.length, 0), out = new Uint8Array(n); let o = 0; for (const a of arrs) { out.set(a, o); o += a.length; } return out; };
  const idBytes = id => { const b = []; for (let x = id; x > 0; x = Math.floor(x / 256)) b.unshift(x & 0xff); return Uint8Array.from(b); };
  function sizeBytes(n) { // EBML variable-size integer, shortest form
    for (let w = 1; w <= 8; w++) {
      if (n < 2 ** (7 * w) - 1) {
        const b = new Uint8Array(w);
        for (let i = w - 1, x = n; i >= 0; i--, x = Math.floor(x / 256)) b[i] = x & 0xff;
        b[0] |= 0x80 >> (w - 1);
        return b;
      }
    }
    throw new Error('EBML element too large');
  }
  const el = (id, ...payload) => { const body = concat(payload); return concat([idBytes(id), sizeBytes(body.length), body]); };
  const uint = n => { const b = []; let x = Math.max(0, Math.floor(n)); do { b.unshift(x & 0xff); x = Math.floor(x / 256); } while (x > 0); return Uint8Array.from(b); };
  const f64 = f => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, f); return b; };
  const text = s => new TextEncoder().encode(s);
  function opusHead(channels, sampleRate, preSkip = 312) {
    const b = new Uint8Array(19), v = new DataView(b.buffer);
    b.set(text('OpusHead')); b[8] = 1; b[9] = channels; v.setUint16(10, preSkip, true); v.setUint32(12, sampleRate, true); v.setInt16(16, 0, true); b[18] = 0;
    return b;
  }
  // A plain WebM file: one Opus track, the frames in 5-second clusters. Android plays it (Matroska + Opus).
  function muxWebm(frames, head, { sampleRate, channels, durationMs }) {
    const preSkip = head.length >= 12 ? head[10] | (head[11] << 8) : 312;
    const ebml = el(0x1a45dfa3, el(0x4286, uint(1)), el(0x42f7, uint(1)), el(0x42f2, uint(4)), el(0x42f3, uint(8)), el(0x4282, text('webm')), el(0x4287, uint(4)), el(0x4285, uint(2)));
    const info = el(0x1549a966, el(0x2ad7b1, uint(1000000)), el(0x4d80, text('Song Rider Suite')), el(0x5741, text('Song Rider Suite')), el(0x4489, f64(durationMs)));
    const tracks = el(0x1654ae6b, el(0xae,
      el(0xd7, uint(1)), el(0x73c5, uint(1)), el(0x83, uint(2)), el(0x9c, uint(0)), el(0x86, text('A_OPUS')), el(0x63a2, head),
      el(0x56aa, uint(Math.round(preSkip / 48000 * 1e9))), el(0x56bb, uint(80000000)),
      el(0xe1, el(0xb5, f64(sampleRate)), el(0x9f, uint(channels)))));
    const clusters = [];
    let i = 0;
    while (i < frames.length) {
      const start = frames[i].ms, blocks = [];
      while (i < frames.length && frames[i].ms - start < 5000) {
        const f = frames[i++], hdr = new Uint8Array(4);
        hdr[0] = 0x81; new DataView(hdr.buffer).setInt16(1, f.ms - start); hdr[3] = 0x80;
        blocks.push(el(0xa3, hdr, f.data));
      }
      clusters.push(el(0x1f43b675, el(0xe7, uint(start)), ...blocks));
    }
    return new Blob([ebml, el(0x18538067, info, tracks, ...clusters)], { type: 'audio/webm' });
  }
  async function encodeWebm(buffer) {
    const sampleRate = buffer.sampleRate, channels = Math.min(2, buffer.numberOfChannels);
    const config = { codec: 'opus', sampleRate, numberOfChannels: channels, bitrate: BITRATE };
    if (!(await AudioEncoder.isConfigSupported(config)).supported) throw new Error('Opus encoding is not available');
    const frames = []; let head = null, failure = null, t0 = null;
    const encoder = new AudioEncoder({
      output(chunk, meta) {
        const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data);
        if (t0 === null) t0 = chunk.timestamp;
        frames.push({ ms: Math.round((chunk.timestamp - t0) / 1000), data });
        const d = meta?.decoderConfig?.description;
        if (d && !head) head = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
      },
      error(e) { failure = e; },
    });
    encoder.configure(config);
    for (let off = 0; off < buffer.length && !failure; off += sampleRate) {
      const n = Math.min(sampleRate, buffer.length - off), data = new Float32Array(n * channels);
      for (let ch = 0; ch < channels; ch++) data.set(buffer.getChannelData(ch).subarray(off, off + n), ch * n);
      const audio = new AudioData({ format: 'f32-planar', sampleRate, numberOfFrames: n, numberOfChannels: channels, timestamp: Math.round(off / sampleRate * 1e6), data });
      encoder.encode(audio); audio.close();
      while (encoder.encodeQueueSize > 4 && !failure) await new Promise(r => setTimeout(r, 5));
    }
    await encoder.flush(); encoder.close();
    if (failure) throw failure;
    if (!frames.length) throw new Error('Nothing was encoded');
    if (!head || head.length < 19 || new TextDecoder().decode(head.subarray(0, 8)) !== 'OpusHead') head = opusHead(channels, sampleRate);
    return muxWebm(frames, head, { sampleRate, channels, durationMs: buffer.length / sampleRate * 1000 });
  }

  // ---- when to render -----------------------------------------------------------------------------------------
  async function soundSignature(record) {
    const pick = {};
    for (const k of SOUND_FIELDS) if (record[k] !== undefined) pick[k] = record[k];
    if (pick.parts && typeof pick.parts === 'object') { const { activePartId, updatedAt, ...rest } = pick.parts; pick.parts = rest; }
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(pick)));
    return [...new Uint8Array(digest).slice(0, 9)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let lastRaw = null, lastId = null, sig = null, sigSince = 0, busy = false, failed = {}, supported = null;
  async function savedSong() {
    const id = ls.get(ACTIVE_KEY); if (!id) return null; // a never-saved song: nothing to keep yet
    const raw = ls.get(PROJECTS_KEY) || '';
    if (raw !== lastRaw || id !== lastId) {
      lastRaw = raw; lastId = id;
      let record = null; try { record = (JSON.parse(raw) || []).find(p => p && String(p.id) === id) || null; } catch {}
      const next = record ? await soundSignature(record) : null;
      if (next !== sig) { sig = next; sigSince = Date.now(); }
    }
    return sig ? { id, key: 'crp|' + id, sig } : null;
  }
  async function canEncode() {
    if (supported !== null) return supported;
    try { supported = typeof AudioEncoder === 'function' && typeof AudioData === 'function' && (await AudioEncoder.isConfigSupported({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate: BITRATE })).supported === true; }
    catch { supported = false; }
    return supported;
  }
  async function check() {
    if (busy || !ls.get(TOKEN_KEY) || document.visibilityState !== 'visible') return;
    const P = window.CRPParts; if (!P?.renderWidgetMix || P.isPlaying?.() || P.isRecording?.()) return;
    const song = await savedSong(); if (!song) return;
    const have = readMap()[song.key];
    if (have?.sig === song.sig) return;
    if (Date.now() - sigSince < IDLE_MS) return;
    if (failed[song.key] === song.sig && Date.now() - (failed.at || 0) < RETRY_MS) return;
    if (!(await canEncode())) return;
    busy = true;
    try { await renderAndSend(song); }
    catch (e) { console.warn('Widget audio copy failed', e); failed = { [song.key]: song.sig, at: Date.now() }; }
    finally { busy = false; }
  }
  async function renderAndSend(song) {
    const mix = await window.CRPParts.renderWidgetMix();
    const now = await savedSong();
    if (!now || now.key !== song.key || now.sig !== song.sig) return; // changed meanwhile: next round
    const map = readMap();
    if (!mix?.buffer) { map[song.key] = { sig: song.sig, v: null, at: Date.now() }; writeMap(map); return; } // nothing to hear
    const file = await encodeWebm(mix.buffer);
    const token = ls.get(TOKEN_KEY); if (!token) return;
    const r = await fetch(`/api/widget/audio?key=${encodeURIComponent(song.key)}&v=${song.sig}`, { method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'audio/webm' }, body: file });
    if (!r.ok) throw new Error('Upload failed (' + r.status + ')');
    const fresh = readMap();
    fresh[song.key] = { sig: song.sig, v: song.sig, at: Date.now(), sec: Math.round(mix.seconds || 0), bytes: file.size };
    writeMap(fresh);
    window.SRSWidgetLink?.changed?.();
  }

  let framed = true; try { framed = window.top !== window; } catch {}
  if (framed || window.SRSWidgetLink?.embedded) return;
  setInterval(() => { check().catch(() => {}); }, CHECK_MS);
  window.SRSWidgetAudio = { check, encodeWebm, muxWebm };
})();
