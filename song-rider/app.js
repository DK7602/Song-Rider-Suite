/* app.js (FULL REPLACE MAIN v47_audio_player_follows_recording) */
(() => {
  // v2.9.3 — canonical workspace routes.
  function canonicalSuiteRoot(){
    try{
      const path=location.pathname||'/';
      const marker='/song-rider/';
      if(path.includes(marker)) return path.slice(0,path.indexOf(marker)+1);
      if(path.endsWith('/index.html')) return path.slice(0,-'index.html'.length);
      if(path.endsWith('/')) return path;
      return path.slice(0,path.lastIndexOf('/')+1);
    }catch{return '/'}
  }
  function normalizeWorkspaceLinks(){
    try{
      const root=canonicalSuiteRoot();
      document.querySelectorAll('.workspace-mode-switch a.workspace-mode-btn').forEach(a=>{
        const txt=(a.textContent||'').toLowerCase();
        if(txt.includes('chord rider')) a.href=new URL(root+'index.html?workspace=chord-rider',location.origin).href;
        else if(txt.includes('baby daw')) a.href=new URL(root+'index.html?workspace=baby-daw',location.origin).href;
        else if(txt.includes('song rider')) a.href=new URL(root+'song-rider/index.html?crpMode=1',location.origin).href;
      });
      const trackMaster=document.getElementById('srpTrackMasterBtn');
      if(trackMaster)trackMaster.href=new URL(root+'index.html?workspace=baby-daw&trackMaster=1&return=song-rider',location.origin).href;
    }catch{}
  }


"use strict";

let sheetHeaderBtnLock = false;
let pendingFullBlockScroll = null;

/* v3.3.16 — keep the canonical suite service worker alive across SRP navigation. */

/***********************
Utils
***********************/
const $ = (id) => document.getElementById(id);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const now = () => Date.now();

const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
const nextTick = () => new Promise(r => setTimeout(r, 0));



/***********************
Textarea autosize (Full page blocks)
- Makes each section body expand to fit content
- Prevents inner scrolling between headings
***********************/
function autosizeTextarea(ta){
  if(!ta) return;
  // Reset then expand to scrollHeight
  ta.style.height = "auto";
  ta.style.overflowY = "hidden";
  // Use scrollHeight; add a tiny buffer to avoid jitter on Android
  const h = (ta.scrollHeight || 0) + 2;
  if(h > 0) ta.style.height = h + "px";
}
function _typingViewportBottom(pad = 18){
  try{
    const vv = window.visualViewport;
    if(vv && Number.isFinite(vv.height)){
      return Math.min(window.innerHeight || 0, (vv.offsetTop || 0) + vv.height) - pad;
    }
  }catch{}
  return (window.innerHeight || document.documentElement.clientHeight || 0) - pad;
}
function _getSheetScroller(){
  return document.getElementById("sheetBody") || document.scrollingElement || document.documentElement;
}
function keepFullTextareaSteady(ta, snap){
  if(!ta) return;
  const scroller = _getSheetScroller();
  if(!scroller) return;

  const lockedTop  = Number(snap && snap.scrollTop);
  const prevTop    = Number(snap && snap.top);
  const prevBottom = Number(snap && snap.bottom);

  const apply = () => {
    // ✅ Strongly preserve the editor viewport while typing.
    // Android/WebView can auto-scroll after textarea autosize,
    // which makes Full Song View bounce while typing.
    if(Number.isFinite(lockedTop)){
      scroller.scrollTop = lockedTop;
    }

    // If the textarea itself drifted in the viewport, cancel that drift too.
    if(Number.isFinite(prevTop)){
      const rectNow = ta.getBoundingClientRect();
      const drift = rectNow.top - prevTop;
      if(Math.abs(drift) > 0.5){
        scroller.scrollTop += Math.round(drift);
      }
    }

    // Minimal rescue only if the textarea bottom actually drops below the visible typing area.
    const rect = ta.getBoundingClientRect();
    const limit = _typingViewportBottom(18);
    if(rect.bottom > limit && (!Number.isFinite(prevBottom) || prevBottom <= limit)){
      scroller.scrollTop += Math.ceil(rect.bottom - limit);
    }
  };

  apply();
  requestAnimationFrame(apply);
  setTimeout(apply, 0);
  setTimeout(apply, 60);
}
function ensureFullTextareaVisible(ta){
  if(!ta) return;
  const scroller = _getSheetScroller();
  if(!scroller) return;
  const rect = ta.getBoundingClientRect();
  const limit = _typingViewportBottom(22);

  if(rect.bottom > limit){
    scroller.scrollTop += Math.ceil(rect.bottom - limit);
  }else if(rect.top < 92){
    scroller.scrollTop -= Math.ceil(92 - rect.top);
  }
}

// Keep the actual typing caret above the mobile keyboard in CRP-integrated mode.
// The Full Song textareas autosize, so scrolling the textarea itself is not useful;
// we measure the caret with a hidden mirror and move the PAGE instead.
function ensureFullCaretVisible(ta){
  if(!ta || !document.documentElement.classList.contains('crp-integrated')) return;
  const sel = (typeof ta.selectionEnd === 'number') ? ta.selectionEnd : String(ta.value || '').length;
  const cs = getComputedStyle(ta);
  const mirror = document.createElement('div');
  mirror.setAttribute('aria-hidden','true');
  Object.assign(mirror.style,{
    position:'fixed', left:'-100000px', top:'0', visibility:'hidden',
    boxSizing:cs.boxSizing, width:ta.getBoundingClientRect().width+'px',
    paddingTop:cs.paddingTop, paddingRight:cs.paddingRight, paddingBottom:cs.paddingBottom, paddingLeft:cs.paddingLeft,
    borderTopWidth:cs.borderTopWidth, borderRightWidth:cs.borderRightWidth, borderBottomWidth:cs.borderBottomWidth, borderLeftWidth:cs.borderLeftWidth,
    borderStyle:'solid', fontFamily:cs.fontFamily, fontSize:cs.fontSize, fontWeight:cs.fontWeight,
    fontStyle:cs.fontStyle, letterSpacing:cs.letterSpacing, lineHeight:cs.lineHeight, textTransform:cs.textTransform,
    whiteSpace:'pre-wrap', overflowWrap:'break-word', wordBreak:cs.wordBreak || 'normal'
  });
  mirror.textContent = String(ta.value || '').slice(0, sel);
  const marker = document.createElement('span');
  marker.textContent = '\u200b';
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  const markerTop = marker.offsetTop;
  const lineH = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize)||16)*1.25;
  mirror.remove();

  const taRect = ta.getBoundingClientRect();
  const caretTop = taRect.top + markerTop;
  const caretBottom = caretTop + lineH;
  let bottomLimit = _typingViewportBottom(18);
  // The open rhyme dock covers the bottom too: keep the line being typed above it.
  const dock = document.getElementById('rhymeDock');
  if(dock && dock.style.display === 'block'){ const dt = dock.getBoundingClientRect().top; if(dt > 160) bottomLimit = Math.min(bottomLimit, dt - 10); }
  const topLimit = 92;
  let delta = 0;
  if(caretBottom > bottomLimit) delta = Math.ceil(caretBottom - bottomLimit);
  else if(caretTop < topLimit) delta = -Math.ceil(topLimit - caretTop);
  if(delta){
    const scroller = document.scrollingElement || document.documentElement;
    scroller.scrollTop = Math.max(0, (Number(scroller.scrollTop)||0) + delta);
  }
}
function scrollFullSectionCardIntoView(card, opts={}){
  if(!card) return;
  const scroller = _getSheetScroller();
  if(!scroller) return;

  const focusTextarea = !!opts.focusTextarea;
  const hostRect = scroller.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const currentTop = Number(scroller.scrollTop) || 0;

  const topPad = 92;
  const bottomPad = 34;
  const desiredTop = currentTop + (cardRect.top - hostRect.top) - topPad;
  const desiredBottom = currentTop + (cardRect.bottom - hostRect.bottom) + bottomPad;

  let targetTop = currentTop;
  if(cardRect.top < hostRect.top + topPad){
    targetTop = desiredTop;
  }else if(cardRect.bottom > hostRect.bottom - bottomPad){
    targetTop = desiredBottom;
  }else if(opts.forceAlignTop){
    targetTop = desiredTop;
  }

  targetTop = Math.max(0, Math.round(targetTop));

  try{
    if(typeof scroller.scrollTo === "function") scroller.scrollTo({ top: targetTop, behavior: "auto" });
    else scroller.scrollTop = targetTop;
  }catch{
    scroller.scrollTop = targetTop;
  }

  if(focusTextarea){
    const ta = card.querySelector('textarea.fullSectionText');
    if(ta){
      try{ ta.focus({ preventScroll:true }); }catch{ try{ ta.focus(); }catch{} }
      try{
        const end = String(ta.value || "").length;
        ta.setSelectionRange(end, end);
      }catch{}
      requestAnimationFrame(() => ensureFullTextareaVisible(ta));
      setTimeout(() => ensureFullTextareaVisible(ta), 60);
    }
  }
}
function clampToViewport(el, pad=12){
  if(!el) return;

  el.style.position = "fixed";
  el.style.maxWidth  = `calc(100vw - ${pad*2}px)`;
  el.style.maxHeight = `calc(100vh - ${pad*2}px)`;
  el.style.overflow  = "auto";

  const r = el.getBoundingClientRect();
  let left = r.left;
  let top  = r.top;

  if(r.right > window.innerWidth - pad) left -= (r.right - (window.innerWidth - pad));
  if(r.left  < pad)                    left += (pad - r.left);

  if(r.bottom > window.innerHeight - pad) top -= (r.bottom - (window.innerHeight - pad));
  if(r.top    < pad)                      top += (pad - r.top);

  el.style.left = `${left}px`;
  el.style.top  = `${top}px`;
}
function uuid(){
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Runtime <style> elements keep their historical cascade position: after the head styles
// and skins.css, but before the late SRP blocks (#srp241WorkflowPolish onward) and the
// shared compact header sheet, which must stay last.
function appendAppStyle(style){
  const anchor = document.getElementById("srp241WorkflowPolish");
  if(anchor && anchor.parentNode) anchor.parentNode.insertBefore(style, anchor);
  else document.head.appendChild(style);
}

function escapeHtml(s){
  return String(s ?? "")
    .replace(/&/g,"&amp;")
    .replace(/</g,"&lt;")
    .replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;")
    .replace(/'/g,"&#039;");
}

/***********************
DOM
***********************/
const el = {
horseWrap: $("horseWrap"),
horseRight: $("horseRight"),
horseLeft: $("horseLeft"),

   uploadAudioBtn: $("uploadAudioBtn"),
  beat1Btn: $("beat1Btn"),
  nowPlaying: $("nowPlaying"),
  audioProgressWrap: $("audioProgressWrap"),
  audioNativeHost: $("audioNativeHost"),
  audioProgress: $("audioProgress"),
  audioProgressFill: $("audioProgressFill"),
  audioProgressThumb: $("audioProgressThumb"),
  audioCurrentTime: $("audioCurrentTime"),
  audioDuration: $("audioDuration"),

  
  togglePanelBtn: $("togglePanelBtn"),
  panelBody: $("panelBody"),
  miniBar: $("miniBar"),

 undoBtn: $("undoBtn"),
redoBtn: $("redoBtn"),
saveBtn: $("saveBtn"),
  bpmInput: $("bpmInput"),
  capoInput: $("capoInput"),
  keyOutput: $("keyOutput"),

  instrumentSelect: $("instrumentSelect"),
  mInstrumentSelect: $("mInstrumentSelect"),
  noteLenSelect: $("noteLenSelect"),
  mNoteLenSelect: $("mNoteLenSelect"),

  exportBtn: $("exportBtn"),
  notesBtn: $("notesBtn"),
  archiveBtn: $("archiveBtn"),
  archiveModal: $("archiveModal"),
  archiveCloseBtn: $("archiveCloseBtn"),
  archiveSortSelect: $("archiveSortSelect"),
  archiveAddBtn: $("archiveAddBtn"),
  archiveList: $("archiveList"),
  archiveAddPanel: $("archiveAddPanel"),
  archiveAddList: $("archiveAddList"),
  archiveMoveModal: $("archiveMoveModal"),
  archiveMoveText: $("archiveMoveText"),
  archiveMoveConfirmBtn: $("archiveMoveConfirmBtn"),
  archiveMoveCancelBtn: $("archiveMoveCancelBtn"),
  projectPickerBtn: $("projectPickerBtn"),
  projectPickerLabel: $("projectPickerLabel"),
  projectModal: $("projectModal"),
  projectCloseBtn: $("projectCloseBtn"),
  projectSortSelect: $("projectSortSelect"),
  projectList: $("projectList"),
  notesModal: $("notesModal"),
  notesEditor: $("notesEditor"),
  notesCloseBtn: $("notesCloseBtn"),
  notesToolbar: $("notesToolbar"),
  notesUndoBtn: $("notesUndoBtn"),
  notesRedoBtn: $("notesRedoBtn"),
  notesFontSize: $("notesFontSize"),
  notesTextColor: $("notesTextColor"),
  notesChecklistBtn: $("notesChecklistBtn"),
  notesAttachBtn: $("notesAttachBtn"),
  notesImageInput: $("notesImageInput"),

  drumSelect: $("drumSelect"),
  mDrumSelect: $("mDrumSelect"),

  autoPlayBtn: $("autoPlayBtn"),
  autoStopBtn: $("autoStopBtn"),
  mScrollBtn: $("mScrollBtn"),
  mAutoStopBtn: $("mAutoStopBtn"),
  srpAutoFloat: $("srpAutoFloat"),
  srpFloatAutoBtn: $("srpFloatAutoBtn"),
  srpFloatAutoStop: $("srpFloatAutoStop"),

  recordBtn: $("recordBtn"),
  mRecordBtn: $("mRecordBtn"),

  sortSelect: $("sortSelect"),
  projectSelect: $("projectSelect"),
  newProjectBtn: $("newProjectBtn"),
  renameProjectBtn: $("renameProjectBtn"),
  deleteProjectBtn: $("deleteProjectBtn"),

  recordingsList: $("recordingsList"),

  tabs: $("tabs"),
  sheetTitle: $("sheetTitle"),
  sheetHint: $("sheetHint"),
sheetBody: $("sheetBody"),
sheetInner: $("sheetInner"),
sheetActions: $("sheetActions"),
  rBtn: $("rBtn"),
  rhymeDock: $("rhymeDock"),
  hideRhymeBtn: $("hideRhymeBtn"),
  rhymeWords: $("rhymeWords"),
  rhymeTitle: $("rhymeTitle")
};
/***********************
SRP -> BSP CARD SIZE + FONT MATCH (CSS OVERRIDES)
- Bigger cards like Beat Sheet Pro
- Bigger + bolder lyric + beat fonts
- Keeps your existing colors
***********************/
function injectBspCardLook(){
  // prevent duplicates on hot reload
  const old = document.getElementById("srpBspCardLook");
  if(old) old.remove();

  const style = document.createElement("style");
  style.id = "srpBspCardLook";
  style.textContent = `
    /* ===== REEL-IN CARD LOOK (2 cards visible, smaller text) ===== */

.cards{
  /* ✅ enough runway for last card without giant slack */
  padding-bottom: calc(clamp(140px, 35vh, 260px) + env(safe-area-inset-bottom));
}

    .card{
      position: relative !important;      /* needed for + / × positioning */
      margin: 10px 0 !important;          /* tighter so 2 cards fit */
      padding: 12px !important;
      border-radius: 16px !important;
      padding-top: 12px !important;       /* top bar is in-flow now */
    }

    /* Top row (number + syllables pill) smaller */
    .cardTop{
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 8px !important;
      margin-bottom: 8px !important;
      overflow: visible !important;
    }
    .cardTopLeft{
      display: flex !important;
      align-items: center !important;
      gap: 8px !important;
      flex: 1 1 auto !important;
      min-width: 0 !important;
      padding: 4px 10px 4px 0 !important;
      overflow: visible !important;
    }
    .cardTopRight{
      display: flex !important;
      align-items: center !important;
      gap: 4px !important;
      flex: 0 0 auto !important;
      overflow: visible !important;
    }
    .cardNum{
      width: 34px !important;
      height: 34px !important;
      font-size: 16px !important;
      font-weight: 800 !important;
      display:flex !important;
      align-items:center !important;
      justify-content:center !important;
      flex: 0 0 auto !important;
    }
    .syllPill{
      font-size: 14px !important;
      font-weight: 800 !important;
      padding: 7px 14px !important;
      border-radius: 14px !important;
      margin: 2px 10px 2px 0 !important;
      max-width: none !important;
      flex: 0 1 auto !important;
      white-space: nowrap !important;
      position: relative !important;
      z-index: 1 !important;
    }

    /* Notes row tighter + smaller */
    .notesRow{
      gap: 8px !important;
      margin-bottom: 10px !important;
    }
    input.noteCell{
      height: 40px !important;
      min-height: 40px !important;
      font-size: 14px !important;
      font-weight: 900 !important;
      border-radius: 12px !important;
      text-align: center !important;
    }

    /* LYRICS: smaller + shorter so 2 cards show */
    textarea.lyrics{
      font-size: 17px !important;
      font-weight: 900 !important;
      line-height: 1.18 !important;
      padding: 9px !important;
      border-radius: 12px !important;
      min-height: 70px !important;
    }

    /* Beat boxes: smaller + shorter */
    textarea.beatCell{
      font-size: 13px !important;
      font-weight: 900 !important;
      line-height: 1.15 !important;
      padding: 7px !important;
      border-radius: 12px !important;
      min-height: 70px !important;
    }

    /* ===== Card top right buttons (in-flow) ===== */
    .cardUtilBtn, .cardAdd, .cardDel{
      position: static !important;
      width: 32px !important;
      height: 32px !important;
      font-size: 17px !important;
      border-radius: 999px !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 0 !important;
      line-height: 1 !important;
      border: 1px solid rgba(0,0,0,.16) !important;
      background: rgba(255,255,255,.92) !important;
      flex: 0 0 auto !important;
    }
    .cardUtilBtn{
      font-size: 15px !important;
      font-weight: 900 !important;
    }
`;

  appendAppStyle(style);
}
function injectHeaderMiniIconBtnStyle(){
  const old = document.getElementById("srpMiniIconBtnStyle");
  if(old) old.remove();

  const style = document.createElement("style");
  style.id = "srpMiniIconBtnStyle";
  style.textContent = `
    .miniIconBtn{
      width:32px;
      height:32px;
      border-radius:999px;
      border:1px solid rgba(0,0,0,.18);
      background:#fff;
      display:inline-flex;
      align-items:center;
      justify-content:center;
      font-weight:900;
      line-height:1;
      cursor:pointer;
      box-shadow: 0 6px 14px rgba(0,0,0,.08);
      user-select:none;
      -webkit-tap-highlight-color: transparent;
    }
    .miniIconBtn:active{ transform: translateY(1px); }
    .miniIconBtn[disabled]{
      opacity:.35;
      cursor:default;
      transform:none;
    }
    .miniIconBtn.savedFlash{
      outline: 3px solid rgba(34,197,94,.40);
      box-shadow: 0 0 0 6px rgba(34,197,94,.18);
    }
  `;
  appendAppStyle(style);
}
function injectHeaderControlTightStyle(){
  const old = document.getElementById("srpHeaderControlTightStyle");
  if(old) old.remove();

  const style = document.createElement("style");
  style.id = "srpHeaderControlTightStyle";
style.textContent = `
  /* ===== TOP CONTROLS ROW: FIT — NO HORIZONTAL SCROLL ===== */
  #topControlsRow{
    display:flex !important;
    flex-wrap:nowrap !important;
    align-items:center !important;
    gap:4px !important;
    overflow:hidden !important;              /* ✅ no scroll */
  }
  #topControlsRow > *{
    flex:0 0 auto !important;
    min-width:0 !important;
  }

  /* ===== BPM: compact on mobile, roomier on desktop ===== */
  #bpmInput{
    width:34px !important;
    min-width:34px !important;
    max-width:34px !important;
    padding:6px 4px !important;
    text-align:center !important;
    font-weight:900 !important;
  }

  @media (min-width: 431px){
    #bpmInput{
      width:42px !important;
      min-width:42px !important;
      max-width:42px !important;
      font-size:14px !important;
    }
  }

  /* ===== CAPO/STEP input: slightly tighter ===== */
  #capoInput{
    width:46px !important;
    min-width:46px !important;
    max-width:46px !important;
    padding:6px 6px !important;
    text-align:center !important;
    font-weight:900 !important;
  }

  /* ===== KEY output: slightly tighter ===== */
  #keyOutput{
    width:50px !important;
    min-width:50px !important;
    max-width:50px !important;
    text-align:center !important;
    font-weight:900 !important;
  }

  /* ===== CAPO/STEP vertical pill ===== */
  #capoStepToggle{
    display:inline-flex !important;
    flex:0 0 auto !important;

    width:24px !important;
    height:32px !important;
    padding:0 !important;
    margin-left:0 !important;

    border-radius:999px !important;
    border:1px solid rgba(0,0,0,.18) !important;
    background:#fff !important;
    color:#090a0c !important;
    -webkit-text-fill-color:#090a0c !important;

    align-items:center !important;
    justify-content:center !important;

    writing-mode:vertical-rl !important;
    transform:rotate(180deg) !important;

    font-size:10px !important;
    font-weight:900 !important;
    letter-spacing:1px !important;
    line-height:1 !important;

    white-space:nowrap !important;
    overflow:hidden !important;
  }
  #capoStepToggle.on{ background:#fff !important; color:#090a0c !important; -webkit-text-fill-color:#090a0c !important; }
`;
  appendAppStyle(style);
}


function injectChordCopyModeStyle(){
  const old = document.getElementById("srpChordCopyModeStyle");
  if(old) old.remove();

  const style = document.createElement("style");
  style.id = "srpChordCopyModeStyle";
  style.textContent = `
    body.chordCopyMode .noteCell{
      transition: box-shadow .14s ease, transform .14s ease, filter .14s ease;
    }
    body.chordCopyMode .noteCell.chordCopyTarget{
      box-shadow: 0 0 0 2px rgba(37,99,235,.22), 0 0 0 5px rgba(37,99,235,.10);
    }
    body.chordCopyMode .noteCell.chordCopySource{
      box-shadow: 0 0 0 2px rgba(22,163,74,.28), 0 0 0 6px rgba(22,163,74,.14);
      filter: brightness(1.04);
    }
    body.chordCopyMode .card.chordCopySourceCard{
      box-shadow: 0 0 0 3px rgba(22,163,74,.16);
      border-radius: 18px;
    }
  `;
  appendAppStyle(style);
}

const chordDragCopy = {
  active: false,
  timer: null,
  sourceLineId: "",
  sourceNotes: Array(8).fill(""),
  sourceInput: null,
  sourceCard: null,
  startX: 0,
  startY: 0,
  pointerId: null
};

function clearChordCopyTimer(){
  if(chordDragCopy.timer){
    clearTimeout(chordDragCopy.timer);
    chordDragCopy.timer = null;
  }
}

function clearChordCopyClasses(){
  try{
    document.body.classList.remove("chordCopyMode");
    document.querySelectorAll('.noteCell.chordCopyTarget, .noteCell.chordCopySource').forEach(elm => {
      elm.classList.remove('chordCopyTarget','chordCopySource');
    });
    document.querySelectorAll('.card.chordCopySourceCard').forEach(elm => {
      elm.classList.remove('chordCopySourceCard');
    });
  }catch{}
}

function cancelChordDragCopy(){
  clearChordCopyTimer();
  chordDragCopy.active = false;
  chordDragCopy.sourceLineId = "";
  chordDragCopy.sourceNotes = Array(8).fill("");
  chordDragCopy.sourceInput = null;
  chordDragCopy.sourceCard = null;
  chordDragCopy.pointerId = null;
  try{ document.querySelectorAll('.noteCell[data-pending-tap-focus="1"]').forEach(elm => delete elm.dataset.pendingTapFocus); }catch{}
  clearChordCopyClasses();
}

function forceCollapseMobileKeyboard(sourceInput){
  try{
    const active = document.activeElement;
    if(active && active !== document.body && typeof active.blur === 'function') active.blur();
    if(sourceInput && typeof sourceInput.blur === 'function') sourceInput.blur();

    const sink = document.createElement("button");
    sink.type = "button";
    sink.tabIndex = -1;
    sink.setAttribute("aria-hidden", "true");
    sink.style.position = "fixed";
    sink.style.left = "-9999px";
    sink.style.top = "0";
    sink.style.width = "1px";
    sink.style.height = "1px";
    sink.style.opacity = "0";
    sink.style.pointerEvents = "none";
    document.body.appendChild(sink);
    try{ sink.focus({ preventScroll:true }); }catch{ try{ sink.focus(); }catch{} }
    setTimeout(() => {
      try{ sink.blur(); }catch{}
      try{ sink.remove(); }catch{}
    }, 40);
  }catch{}
}

function activateChordDragCopy(sourceInput, line, card){
  if(!line) return;
  cancelChordDragCopy();
  const notes = getLineNotes8(line);
  if(!notes.some(Boolean)) return;

  chordDragCopy.active = true;
  chordDragCopy.sourceLineId = String(line.id || "");
  chordDragCopy.sourceNotes = notes.slice(0,8);
  chordDragCopy.sourceInput = sourceInput || null;
  chordDragCopy.sourceCard = card || null;

  try{
    forceCollapseMobileKeyboard(sourceInput);
    document.body.classList.add('chordCopyMode');
    document.querySelectorAll('.noteCell').forEach(elm => {
      elm.classList.add('chordCopyTarget');
    });
    if(sourceInput) sourceInput.classList.add('chordCopySource');
    if(card) card.classList.add('chordCopySourceCard');
  }catch{}
}

function scheduleChordDragCopyHold(sourceInput, line, card, e){
  clearChordCopyTimer();
  chordDragCopy.startX = Number(e?.clientX || 0);
  chordDragCopy.startY = Number(e?.clientY || 0);
  chordDragCopy.pointerId = (e && Number.isFinite(e.pointerId)) ? e.pointerId : null;
  chordDragCopy.timer = setTimeout(() => {
    chordDragCopy.timer = null;
    activateChordDragCopy(sourceInput, line, card);
  }, 380);
}

function maybeCancelChordCopyHoldFromMove(e){
  if(!chordDragCopy.timer) return;
  if(chordDragCopy.pointerId != null && e && Number.isFinite(e.pointerId) && e.pointerId !== chordDragCopy.pointerId) return;
  const x = Number(e?.clientX || 0);
  const y = Number(e?.clientY || 0);
  if(Math.abs(x - chordDragCopy.startX) > 12 || Math.abs(y - chordDragCopy.startY) > 12){
    clearChordCopyTimer();
  }
}

function commitChordDragCopyToLine(targetLine, targetCard){
  if(!chordDragCopy.active || !targetLine) return false;
  const src = Array.isArray(chordDragCopy.sourceNotes) ? chordDragCopy.sourceNotes.slice(0,8) : Array(8).fill('');
  if(!src.some(Boolean)) return false;

  editProject('dragChordCopy', () => {
    setLineNotes8(targetLine, src);
    syncFullTextFromSections();
  });

  const targetInputs = Array.from((targetCard || document).querySelectorAll?.('.noteCell') || []);
  applyChordRowUiRefresh(targetCard, targetLine, targetInputs);
  cancelChordDragCopy();
  return true;
}

function wireChordDragCopyGlobalCancel(){
  if(document.body && document.body.dataset.chordCopyGlobalWired === '1') return;
  if(document.body) document.body.dataset.chordCopyGlobalWired = '1';

  document.addEventListener('click', (e) => {
    if(!chordDragCopy.active) return;
    const inNoteCell = !!(e.target && e.target.closest && e.target.closest('.noteCell'));
    if(!inNoteCell) cancelChordDragCopy();
  }, true);

  document.addEventListener('pointerup', () => {
    clearChordCopyTimer();
  }, true);
  document.addEventListener('pointercancel', () => {
    clearChordCopyTimer();
  }, true);

  const cancelOnScroll = () => {
    clearChordCopyTimer();
  };
  window.addEventListener('scroll', cancelOnScroll, { passive:true, capture:true });
  document.getElementById('sheetBody')?.addEventListener('scroll', cancelOnScroll, { passive:true });
}

/***********************
Active card + active lyrics
***********************/
let lastLyricsTextarea = null;

// Persist caret positions for rhyme seeding (mobile safe)
function _rememberCaret(ta){
  try{
    if(!ta || ta.tagName !== "TEXTAREA") return;
    if(typeof ta.selectionStart === "number") ta.__lastSelStart = ta.selectionStart;
    if(typeof ta.selectionEnd === "number") ta.__lastSelEnd = ta.selectionEnd;
  }catch{}
}
function _attachCaretRemember(ta){
  if(!ta || ta.__caretRememberAttached) return;
  ta.__caretRememberAttached = true;
  const fn = () => _rememberCaret(ta);
  ta.addEventListener("keyup", fn, {passive:true});
  ta.addEventListener("click", fn, {passive:true});
  ta.addEventListener("touchend", fn, {passive:true});
  ta.addEventListener("input", fn, {passive:true});
  ta.addEventListener("select", fn, {passive:true});
}

// ✅ Capture caret position BEFORE clicking the rhyme button (mobile blur can move caret to end)
function _captureRhymeCaret(){
  try{
    const a = document.activeElement;
    if(a && a === el.notesEditor){
      cacheNotesSelection();
      placeNotesRhymeMarker();
      return;
    }
    if(a && a.tagName === "TEXTAREA" && (a.classList.contains("lyrics") || a.classList.contains("fullBox") || a.classList.contains("fullSectionText"))){
      _rememberCaret(a);
      // store a short-lived "rhyme-open" caret snapshot
      a.__rhymeSelStart = (typeof a.selectionStart === "number") ? a.selectionStart : a.__lastSelStart;
      a.__rhymeSelTs = Date.now();
      lastLyricsTextarea = a;
    }else if(lastLyricsTextarea && lastLyricsTextarea.tagName === "TEXTAREA") {
      // IMPORTANT: if the textarea is not focused, do NOT call _rememberCaret() here.
      // On Android, blur can make selectionStart jump to end, and _rememberCaret would overwrite __lastSelStart.
      const focused = (document.activeElement === lastLyricsTextarea);
      if(focused) _rememberCaret(lastLyricsTextarea);
      const snap = (focused && (typeof lastLyricsTextarea.selectionStart === "number")) ? lastLyricsTextarea.selectionStart : lastLyricsTextarea.__lastSelStart;
      if(typeof snap === "number") lastLyricsTextarea.__rhymeSelStart = snap;
      lastLyricsTextarea.__rhymeSelTs = Date.now();
    }
  }catch{}
}



let lastActiveCardEl = null;

document.addEventListener("focusin", (e) => {
  const t = e.target;

  // ✅ Track BOTH card lyrics textarea AND Full textarea
  if(t && t.tagName === "TEXTAREA" && (t.classList.contains("lyrics") || t.classList.contains("fullBox"))){
    lastLyricsTextarea = t;
    _attachCaretRemember(t);
    _rememberCaret(t);

    // Only set active card when it's a card textarea
    if(t.classList.contains("lyrics")){
      const card = t.closest(".card");
      if(card) lastActiveCardEl = card;
    }

    refreshRhymesFromActive();
    return;
  }

  if(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")){
    const card = t.closest(".card");
    if(card) lastActiveCardEl = card;
  }
});


document.addEventListener("pointerdown", (e) => {
  const card = e.target && e.target.closest ? e.target.closest(".card") : null;
  if(card) lastActiveCardEl = card;

  if(e.target && e.target.tagName === "TEXTAREA" && e.target.classList.contains("lyrics")){
    lastLyricsTextarea = e.target;
    _attachCaretRemember(e.target);
    _rememberCaret(e.target);
    refreshRhymesFromActive();
  }
}, { passive:true });

document.addEventListener("selectionchange", () => {
  if(!lastLyricsTextarea) return;
  // ✅ Only update stored caret when the textarea is actually focused.
  // Mobile can blur the textarea when you tap the Rhyme button, which can make selectionStart jump to the end.
  if(document.activeElement !== lastLyricsTextarea) return;
  _rememberCaret(lastLyricsTextarea);
  refreshRhymesFromActive();
});

/***********************
Sections (PAGES)
- No preset titles.
- 10 base pages always exist.
- Extra pages can be added after Page 10.
***********************/
const BASE_PAGES = Array.from({length:10}, (_,i)=>`PAGE ${i+1}`);
const SECTIONS = ["Full", ...BASE_PAGES];
const MIN_LINES_PER_SECTION = 1;

/***********************
FULL PAGE (Break-Line sections)
- Full view uses "__________" as the section break line
- Optional title line appears right after a break line
- Upload/copy-paste can still use headings like INTRO / VERSE / CHORUS / BRIDGE / OUTRO / INTERLUDE, etc.
***********************/
const BREAK_LINE = "__________"; // 10 underscores
const FULL_EDIT_SECTIONS = BASE_PAGES.slice(); // all non-Full pages

// Global break-line parser
// Used by both the legacy full-text parser and the newer Full-page block editor.
// A "break" is either the raw BREAK_LINE, a single underscore "_", or underscore(s)
// followed by a title (ex: "________VERSE 1" or "_VERSE 1").
function _parseBreakLine(line){
  const t = String(line || "").trim();
  if(!t) return null;
  if(t === BREAK_LINE) return { title: "" };
  if(t === "_") return { title: "" };
  if(t[0] === "_"){
    const m = t.match(/^_{1,}\s*(.+)$/);
    if(m){
      const title = String(m[1] || "").trim();
      return { title };
    }
  }
  return null;
}

// match headings like "VERSE 1" or "VERSE 1:" (case-insensitive)
function normalizeLineBreaks(s){
  return String(s || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function isSectionHeadingLine(line){
  // Accept: VERSE 4, [Verse 4], (Verse4), "Verse 4:" etc.
  let t = String(line || "").trim();
  if(!t) return null;
  t = t.replace(/:$/, "");
  t = t.replace(/^[\[\(\{]+\s*/, "").replace(/\s*[\]\)\}]+$/, "");
  t = t.toUpperCase().replace(/\s+/g," ").trim();
  t = t.replace(/^(VERSE|CHORUS)\s*(\d+)$/, "$1 $2");

  // 1) direct match on known section keys
  if(FULL_EDIT_SECTIONS.includes(t)) return t;

  // 2) allow custom titles (EXTRA pages) to act as headings in Full page
  //    If the line matches a stored custom title, map it back to the real section key.
  try{
    const titles = state?.project?.sectionTitles;
    if(titles && typeof titles === "object"){
      for(const k of Object.keys(titles)){
        const v = String(titles[k] || "").trim();
        if(!v) continue;
        const vNorm = v.toUpperCase().replace(/\s+/g," ").trim();
        if(vNorm === t){
          const key = String(k || "").toUpperCase().replace(/\s+/g," ").trim();
          return FULL_EDIT_SECTIONS.includes(key) ? key : null;
        }
      }
    }
  }catch{}

  
  // 3) headings that are NOT base pages (VERSE 4+, CHORUS 4+, OUTRO) -> auto EXTRA page
  const mVC = t.match(/^(VERSE|CHORUS)\s+(\d+)$/);
  if(mVC){
    const n = parseInt(mVC[2],10);
    if(n >= 4){
      const extra = getOrCreateExtraSectionForTitle(`${mVC[1]} ${n}`);
      if(extra) return extra;
    }
  }
  if(t === "OUTRO"){
    const extra = getOrCreateExtraSectionForTitle("OUTRO");
    if(extra) return extra;
  }
return null;
}

// Common song-sheet headings used by PDF/web copy imports (Ultimate Guitar, chord sheets, etc.).
// This is intentionally separate from the app's PAGE 1/PAGE 2 navigation labels.
// ---- Chord names (one check for import, Full view, capo/transpose and export) ----
// A chord is a capital root A–G with an optional sharp/flat, then the usual chord words and numbers
// (m, min, maj, M, dim, °, ø, Δ, aug, +, -, sus, add, alt, no, 2/4/5/6/7/9/11/13, b/# alterations, parentheses such
// as C(add9) or Bm7(b5), 6/9), then an optional /bass note. N.C. (no chord) counts too. Words such as
// "Amazing", "Grace", "Be", "Am I" or "Add" are lyrics, not chords.
const SRP_CHORD_RE = /^[A-G](?:#|b)?(?:maj|Maj|MAJ|min|mi|m|M|dim|aug|sus|add|alt|(?:no|omit)[35]?|°|ø|Δ|\+|-|#|b|13|11|9|7|6|5|4|2|\(|\)|\/(?=9|11|13)|,(?=\d))*(?:\/[A-G](?:#|b)?)?$/;
function srpNormChordToken(tok){
  let t = String(tok || "").trim().replace(/♯/g, "#").replace(/♭/g, "b").replace(/\u00A0/g, "");
  if(/^\(?N\.?C\.?\)?$/i.test(t)) return "N.C.";
  t = t.replace(/[.,;:!?]+$/, "");
  if(/^[\[(]/.test(t) && /[\])]$/.test(t)) t = t.slice(1, -1).trim();
  return t;
}
function isSrpChordToken(tok){
  const t = srpNormChordToken(tok);
  if(!t) return false;
  if(/^N\.?C\.?$|^N\/C$/i.test(t)) return true;
  if(!SRP_CHORD_RE.test(t)) return false;
  // Parentheses must balance: "C(add9)" yes, "C(add9" no.
  let depth = 0;
  for(const ch of t){ if(ch === "(") depth++; else if(ch === ")" && --depth < 0) return false; }
  return depth === 0;
}
// Chords typed in lowercase on a phone ("am g f"): the same chord with a capital root and bass note.
function srpCapChord(tok){ return srpNormChordToken(tok).replace(/^([a-g])/, c => c.toUpperCase()).replace(/\/([a-g])/, (m, c) => "/" + c.toUpperCase()); }
// Tokens that may sit on a chord row without being chords: bar lines, repeat marks, dashes, "x2".
function isSrpChordRowFiller(tok){
  const t = String(tok || "").trim().replace(/\u00A0/g, "");
  if(!t) return true;
  if(/^[|:\/\\\-–—.%~*>]+$/.test(t)) return true;
  if(/^\(?(?:x\s*\d+|\d+\s*x)\)?$/i.test(t)) return true;
  if(/^\(?(?:repeat|rep|rpt|riff|fine|d\.?s\.?|d\.?c\.?|al coda|to coda)\)?$/i.test(t)) return true;
  return false;
}
// Is this line a chord row? Chords and fillers only, allowing one short label like "Intro:" when it
// has at least two chords ("Intro: G D Em C").
function isSrpChordRow(line){
  const raw = String(line || "").replace(/\u00A0/g, " ").trim();
  if(!raw) return false;
  const toks = raw.split(/[\s|,]+/).filter(Boolean);
  let chords = 0, other = 0, label = 0;
  toks.forEach((tok, i) => {
    if(isSrpChordRowFiller(tok)) return;
    if(isSrpChordToken(tok) || /^[1-8]/.test(tok) && isSrpChordToken(tok.slice(1))) { chords++; return; }
    if(/:$/.test(tok) && tok.length <= 16 || i === 0 && importHeadingTitleFromLine(tok)) { label++; return; }
    other++;
  });
  if(!chords || label > 1){
    // All lowercase chords ("am g f c"): a row when every word is a chord and there are at least two.
    const low = toks.filter(t => !isSrpChordRowFiller(t));
    return low.length >= 2 && (low.some(t => t.length >= 2) || /\S {2,}\S/.test(raw)) && low.every(t => /^[a-g]/.test(t) || isSrpChordToken(t)) && low.every(t => isSrpChordToken(srpCapChord(t)));
  }
  if(other === 0) return label === 0 || chords >= 2;
  if(other === 1 && label === 0 && chords >= 3) return true;
  const low = toks.filter(t => !isSrpChordRowFiller(t));
  return low.length >= 2 && (low.some(t => t.length >= 2) || /\S {2,}\S/.test(raw)) && low.every(t => isSrpChordToken(srpCapChord(t)));
}
// Chord tokens of a chord row with their columns: [{chord, col}].
function srpChordRowTokens(line){
  const out = [];
  const s = String(line || "").replace(/\u00A0/g, " ").replace(/\t/g, "    ");
  const re = /\S+/g; let m;
  while((m = re.exec(s))){
    if(isSrpChordToken(m[0])) out.push({ chord: srpNormChordToken(m[0]), col: m.index });
    else if(isSrpChordToken(srpCapChord(m[0]))) out.push({ chord: srpCapChord(m[0]), col: m.index });
  }
  return out;
}
// A line with [G]inline chords → { chordLine, lyricLine } with each chord over the character it was
// in front of. Non-chord brackets such as [x2] stay in the lyric. Returns null when the line has none.
function srpInlineToChordOverLyric(line){
  const src = String(line || "");
  const re = /\[([^\]\n]{1,24})\]/g;
  let lyric = "", last = 0, m;
  const chords = [];
  while((m = re.exec(src))){
    lyric += src.slice(last, m.index);
    last = m.index + m[0].length;
    if(isSrpChordToken(m[1])) chords.push({ chord: srpNormChordToken(m[1]), at: lyric.length });
    else lyric += m[0];
  }
  if(!chords.length) return null;
  lyric += src.slice(last);
  // Lay the chords out; when one would touch the previous chord, open a gap in the lyric if the
  // chord starts a word (so it still sits on its word), otherwise move it just right.
  let chordLine = "", shift = 0;
  for(const c of chords){
    let at = c.at + shift;
    const minCol = chordLine.length ? chordLine.length + 1 : 0;
    if(at < minCol){
      const need = minCol - at;
      const startsWord = at >= lyric.length || at === 0 || lyric[at - 1] === " " || lyric[at] === " ";
      if(startsWord){ lyric = lyric.slice(0, at) + " ".repeat(need) + lyric.slice(at); shift += need; at = minCol; }
      else at = minCol;
    }
    chordLine = chordLine.padEnd(at, " ") + c.chord;
  }
  return { chordLine, lyricLine: lyric.replace(/\s+$/, "") };
}

// Song-part headings in pasted / uploaded sheets: "Verse 1", "[Chorus]", "Chorus:", "Pre-Chorus 2",
// "Bridge 2", "Hook", "Refrain", "Chorus x2", "Repeat Chorus", "[Verse 1: Artist]", "Verse One" …
// Everyday words that can also be a lyric line ("Solo", "Break", "Drop", "Rap" …) only count with
// brackets, a colon or in capitals. Returns the heading as written (without brackets), or null.
const SRP_STRONG_PARTS = "verse|chorus|pre[- ]?chorus|post[- ]?chorus|bridge|pre[- ]?bridge|hook|pre[- ]?hook|refrain|intro|introduction|outro|interlude|instrumental|tag|coda|prechorus";
const SRP_WEAK_PARTS = "solo|guitar solo|piano solo|break|breakdown|drop|build|build[- ]?up|rap|spoken|spoken word|ending|end|vamp|turnaround|turn ?around|channel|link|middle ?8|middle eight|ad[- ]?lib|ad[- ]?libs|riff";
function importHeadingTitleFromLine(line){
  let raw = String(line || "").replace(/\u00A0/g, " ").trim();
  if(!raw || raw.length > 48) return null;
  const bracketed = /^[\[{(].*[\]})]$/.test(raw);
  raw = raw.replace(/^[\[\(\{]+\s*/,"").replace(/\s*[\]\)\}]+$/,"").trim();
  raw = raw.replace(/(?:\b[A-Za-z]\s){2,}[A-Za-z]\b/g, (m)=>m.replace(/\s+/g,""));
  const colon = /:\s*$/.test(raw);
  raw = raw.replace(/\s*:\s*$/,"").replace(/\s+/g," ").trim();
  if(!raw) return null;
  const num = String.raw`(?:\s*(?:\d{1,2}[a-z]?|[ivx]{1,4}|one|two|three|four|five|six|seven|eight|nine|ten|[a-d]))?`;
  const rep = String.raw`(?:\s*(?:\(?\s*(?:x\s*\d+|\d+\s*x|repeat|rpt)\s*\)?))?`;
  const who = bracketed ? String.raw`(?:\s*[:\-–]\s*[^\]\[]{1,40})?` : "";
  const head = (words) => new RegExp(String.raw`^(?:repeat\s+|(?:last|final)\s+)?(?:${words})${num}${rep}${who}$`, "i");
  if(head(SRP_STRONG_PARTS).test(raw)) return raw;
  if((bracketed || colon || raw === raw.toUpperCase()) && head(SRP_WEAK_PARTS).test(raw)) return raw;
  return null;
}

// Parse fullText -> { sections: { "VERSE 1":[{lyrics,chords?}...], ... } }
// ✅ chord-aware:
//   - supports "chords line above lyric line" blocks
//   - supports inline chords like: [G]Amazing [D]Grace  OR  (G)Amazing (D)Grace
//   - supports simple chord-only lines like: G   D/F#   Em7
function parseFullTextToSectionCards(fullText){
  const text = normalizeLineBreaks(fullText);
  const lines = text.split("\n");

  // Decide mode:
  // - If we see break lines, we parse by breaks -> PAGE 1..10 (+extras)
  // - Otherwise, we parse by headings (INTRO/VERSE/CHORUS/BRIDGE/OUTRO/INTERLUDE/etc.) into pages sequentially
  const hasBreaks = lines.some(l => !!_parseBreakLine(l));


  const buckets = {};
  const titles = {};
  const explicitSections = new Set();

  // Ensure base buckets exist
  FULL_EDIT_SECTIONS.forEach(s => buckets[s] = []);

  function ensureBucket(sec){
    if(!sec) return;
    if(!buckets[sec]) buckets[sec] = [];
  }

  // One chord-name check for the whole app (see isSrpChordToken).
  function isChordToken(tok){ return isSrpChordToken(tok) || isSrpChordToken(srpCapChord(tok)); }

  // ✅ Positional chord tokens:
  // A leading digit 1-8 sets the target chord box, e.g. "1Am 5Dm" -> slot0=Am, slot4=Dm
  // IMPORTANT: chord-internal numbers like "E7" are NOT positions (no leading digit).
  function parsePositionalChordToken(tok){
    let t = String(tok || "").trim();
    if(!t) return null;

    t = srpNormChordToken(t).replace(/\s+/g,"");

    const m = t.match(/^([1-8])(.+)$/);
    if(!m) return null;
    const slot = clamp(parseInt(m[1],10) - 1, 0, 7);
    const chord = String(m[2] || "").trim();

    // chord part must be a valid chord token
    if(!isChordToken(chord)) return null;
    return { slot, chord };
  }

  function isChordishToken(tok){
    return isChordToken(tok) || !!parsePositionalChordToken(tok);
  }

  // [G]inline chords: the chords and where they sit in the cleaned lyric. Non-chord brackets such
  // as (oh) or [x2] stay in the lyric, and a chord inside a word ("to[C]night") does not split it.
  function extractInlineChords(line){
    const chords = [], at = [];
    let cleaned = "", last = 0, m;
    const src = String(line || "");
    const re = /[\[\(\{]\s*([^\]\)\}]+?)\s*[\]\)\}]/g;
    while((m = re.exec(src))){
      cleaned += src.slice(last, m.index);
      last = m.index + m[0].length;
      const tok = srpNormChordToken(String(m[1] || "").replace(/[|]+/g,"")).replace(/\s+/g,"");
      if(isSrpChordToken(tok)){ chords.push(tok); at.push(cleaned.length); }
      else cleaned += m[0];
    }
    cleaned += src.slice(last);
    const lead = cleaned.length - cleaned.replace(/^\s+/,"").length;
    const len = Math.max(1, cleaned.replace(/\s+/g, " ").trim().length);
    cleaned = cleaned.replace(/\s+/g, " ").trim();
    return { cleaned, chords, slots: at.map(x => clamp(Math.round(Math.max(0, x - lead) / Math.max(1, len - 1) * 7), 0, 7)) };
  }

  function lineIsMostlyChords(line){ return isSrpChordRow(line); }

    
  function buildSlotsFromAlignedChordLine(chordLineRaw, lyricLineRaw){
    const chordLine = String(chordLineRaw || "").replace(/\u00A0/g," ").replace(/\t/g," ");
    const lyricLine = String(lyricLineRaw || "");
    const slots = Array(8).fill("");

    const toks = [];
    let i = 0;
    while(i < chordLine.length){
      while(i < chordLine.length && chordLine[i] === " ") i++;
      if(i >= chordLine.length) break;
      const start = i;
      while(i < chordLine.length && chordLine[i] !== " ") i++;
      let tok = srpNormChordToken(chordLine.slice(start, i).replace(/[|]+/g,"")).replace(/\s+/g,"");
      const pos = parsePositionalChordToken(tok);
      if(pos){
        const s = pos.slot;
        const chord = pos.chord;
        if(!slots[s]) slots[s] = chord;
        else slots[s] = (slots[s] + " " + chord).trim();
      }else if(isChordToken(tok)){
        toks.push({ tok: isSrpChordToken(tok) ? tok : srpCapChord(tok), col: start });
      }
    }
    if(!toks.length) return slots;

    let looksCollapsed = !/  +/.test(chordLine) && toks.length >= 2;

    // Chord positions are read against the lyric under them (a chord over the lyric's last word goes in
    // the last boxes, one past the lyric's end in box 8).
    const lyricLen = String(lyricLine || "").replace(/\s+$/,"").length;
    const denom = Math.max(1, (lyricLen || chordLine.length) - 1);
    const n = toks.length;

    let wordStarts = [];
    if(looksCollapsed){
      const reWord = /\S+/g;
      let m;
      while((m = reWord.exec(String(lyricLine || "")))){
        wordStarts.push(m.index);
      }
      if(!wordStarts.length) looksCollapsed = false;
    }

    toks.forEach((item, idx) => {
      let slot;
      if(looksCollapsed){
        const wIdx = (n === 1) ? 0 : Math.round(idx * (wordStarts.length - 1) / (n - 1));
        const col = wordStarts[clamp(wIdx, 0, wordStarts.length - 1)] || 0;
        const denomL = Math.max(1, lyricLine.length - 1);
        slot = clamp(Math.round((col / denomL) * 7), 0, 7);
      }else{
        slot = n > 8
          ? clamp(Math.floor(idx * 8 / n), 0, 7)
          : clamp(Math.round((item.col / denom) * 7), 0, 7);
      }
      if(!slots[slot]) slots[slot] = item.tok;
      else slots[slot] = (slots[slot] + " " + item.tok).trim();
    });

    return slots;
  }

  // Browser/PDF copies can wrap one visual chord row onto 2+ text lines, e.g.
  //   C/E        F6
  //   C
  //   Who else would rocks cry out to worship
  // Treat those consecutive chord-only fragments as ONE row and spread the
  // combined chords across the 8 SRP slots instead of creating blank chord cards.
  function buildSlotsFromPendingChordLines(chordLinesRaw, lyricLineRaw){
    const raw = normalizeLineBreaks(String(chordLinesRaw || ""));
    const fragments = raw.split("\n").map(x=>String(x||"").trim()).filter(Boolean);
    if(fragments.length <= 1) return buildSlotsFromAlignedChordLine(raw, lyricLineRaw);

    const tokens = [];
    const explicit = Array(8).fill("");
    for(const frag of fragments){
      const parts = String(frag||"").split(/[\s|,]+/).map(x=>x.trim()).filter(Boolean);
      for(let tok of parts){
        tok = srpNormChordToken(tok).replace(/\s+/g,"");
        if(!tok) continue;
        const pos = parsePositionalChordToken(tok);
        if(pos){ explicit[pos.slot] = explicit[pos.slot] ? `${explicit[pos.slot]} ${pos.chord}` : pos.chord; continue; }
        if(isChordToken(tok)) tokens.push(isSrpChordToken(tok) ? tok : srpCapChord(tok));
      }
    }

    const slots = explicit.slice();
    if(tokens.length === 1){
      if(!slots[0]) slots[0]=tokens[0];
      else if(!slots[7]) slots[7]=tokens[0];
      return slots;
    }
    tokens.forEach((tok, i) => {
      const slot = clamp(Math.round((i / Math.max(1, tokens.length - 1)) * 7), 0, 7);
      if(!slots[slot]) slots[slot]=tok;
      else slots[slot]=`${slots[slot]} ${tok}`.trim();
    });
    return slots;
  }

  // src: the exact chord row and lyric line this card came from, so the Full view and the export can
  // keep every chord on its character until that card's chords or lyric are edited.
  function pushCard(sec, lyricsRaw, slots, src=null){
    const lyrics = String(lyricsRaw || "").replace(/\s+/g," ").trim();
    if(!lyrics && (!slots || !slots.some(x=>String(x||"").trim()))) return;

    const chords = Array.isArray(slots) ? slots.slice(0,8) : Array(8).fill("");
    while(chords.length < 8) chords.push("");

    ensureBucket(sec);
    const card = { lyrics, chords };
    if(src && (src.chord || src.lyric)) card.src = { chord: String(src.chord || "").replace(/\s+$/,""), lyric: String(src.lyric || "").replace(/\s+$/,""), notes: chords.slice() };
    buckets[sec].push(card);
  }
  const singleChordRow = (pending) => pending && !String(pending).includes("\n") ? String(pending).replace(/\u00A0/g," ").replace(/\t/g,"    ") : "";

  // Recognize common headings in pasted/uploaded text
  function headingTitleFromLine(line){
    return importHeadingTitleFromLine(line);
  }

  // Allocate a section in order (PAGE 1..PAGE 10 then extras)
  // opts.enable:
  //   - true  => make the created EXTRA visible immediately (enabledSections)
  //   - false => create the EXTRA but keep it hidden until it has content or user adds via +
  let nextPageIdx = 0;
  function allocateNextSection(optionalTitle, opts={}){
    ensurePageMeta();

    // base first
    const base = FULL_EDIT_SECTIONS;
    if(nextPageIdx < base.length){
      const sec = base[nextPageIdx++];
      if(optionalTitle) titles[sec] = String(optionalTitle || "").trim();
      return sec;
    }

    // extras
    // If we have a title (e.g., OUTRO / VERSE 4) we assume the user intended this page.
    // Otherwise (no title) keep it hidden unless explicitly requested.
    const enable = (typeof opts.enable === "boolean") ? opts.enable : !!String(optionalTitle||"").trim();
    const sec = createExtraSection({ enable });
    if(optionalTitle && sec){
      titles[sec] = String(optionalTitle || "").trim();
    }
    return sec || base[base.length - 1];
  }

  // Mode state
  let cur = hasBreaks ? FULL_EDIT_SECTIONS[0] : allocateNextSection(null);
  ensureBucket(cur);

  let pendingChordLine = null;

  function maybeConsumeTitleLine(i){
    // Editor-generated breaks have a blank spacer beneath the title pill.
    // An empty inline title stays empty; the next lyric is never a title.
    // Retain legacy titles placed directly on the line after a break.
    if(i < lines.length && String(lines[i] || "").trim() === "") return { nextIndex:i, title:"" };
    // After a break line, the very next non-empty line can be treated as the page title
    let k = i;
    while(k < lines.length && String(lines[k] || "").trim() === "") k++;
    if(k >= lines.length) return { nextIndex: k, title: "" };

    const cand = String(lines[k] || "").trim();
    if(!cand) return { nextIndex: k, title: "" };
    if(_parseBreakLine(cand)) return { nextIndex: k, title: "" };
    if(lineIsMostlyChords(cand)) return { nextIndex: k, title: "" };

    // If it looks like a heading, we still allow it to be a title line (this is what the user wants)
    return { nextIndex: k + 1, title: cand };
  }

  if(hasBreaks){
    // Walk through break sections in order
    let pageIdx = -1;

    for(let i=0; i<lines.length; i++){
      const line = String(lines[i] ?? "");

      const _br = _parseBreakLine(line);
      if(_br){
        // flush any dangling chord line
        if(pendingChordLine && lineIsMostlyChords(pendingChordLine)){
          pushCard(cur, "", buildSlotsFromPendingChordLines(pendingChordLine, ""), { chord: singleChordRow(pendingChordLine), lyric: "" });
        }
        pendingChordLine = null;

         pageIdx++;
         // A break line is an explicit "new page" action.
         cur = (pageIdx < FULL_EDIT_SECTIONS.length)
           ? FULL_EDIT_SECTIONS[pageIdx]
           : allocateNextSection(null, { enable:true });
        ensureBucket(cur);
        explicitSections.add(cur);

        // ✅ Title can be inline on the same break line: ________Verse 1
        if(_br && _br.title){
          titles[cur] = _br.title;
          continue;
        }
        // Back-compat: title on the NEXT non-empty line
        const info = maybeConsumeTitleLine(i+1);
        if(info.title) titles[cur] = info.title;
        i = info.nextIndex - 1;
        continue;
      }

      if(line.trim() === ""){
        // allow chord-line + lyric-line pairing across blanks
        if(pendingChordLine && lineIsMostlyChords(pendingChordLine)){
          let k = i + 1;
          while(k < lines.length && String(lines[k] || "").trim() === "") k++;
          const nxt = k < lines.length ? String(lines[k] || "") : "";
          if(nxt && !_parseBreakLine(nxt)){
            // Keep the pending row alive across clipboard/PDF blank lines. The next
            // non-empty line may be another wrapped chord fragment or its lyric line.
            continue;
          }
        }

        if(pendingChordLine && lineIsMostlyChords(pendingChordLine)){
          pushCard(cur, "", buildSlotsFromPendingChordLines(pendingChordLine, ""), { chord: singleChordRow(pendingChordLine), lyric: "" });
        }
        pendingChordLine = null;
        continue;
      }

      if(lineIsMostlyChords(line)){
        if(pendingChordLine && lineIsMostlyChords(pendingChordLine)){
          // Wrapped chord row: keep collecting until the following lyric line.
          pendingChordLine = `${pendingChordLine}
${line}`;
        }else{
          pendingChordLine = line;
        }
        continue;
      }

      const { cleaned, chords: inlineChords, slots: inlineSlots } = extractInlineChords(line);

      let slots = Array(8).fill("");
      let src = null;
      if(pendingChordLine){
        slots = buildSlotsFromPendingChordLines(pendingChordLine, line);
        const row = singleChordRow(pendingChordLine);
        if(row && !inlineChords.length) src = { chord: row, lyric: line.replace(/\u00A0/g," ").replace(/\t/g,"    ") };
        pendingChordLine = null;
      }else if(inlineChords.length){
        inlineChords.forEach((ch, k) => {
          const slot = inlineSlots[k] ?? 0;
          if(!slots[slot]) slots[slot] = ch;
          else slots[slot] = (slots[slot] + " " + ch).trim();
        });
      }else{
        src = { chord: "", lyric: line.replace(/\u00A0/g," ").replace(/\t/g,"    ") };
      }

      pushCard(cur, cleaned, slots, src);
    }

    if(pendingChordLine && lineIsMostlyChords(pendingChordLine)){
      pushCard(cur, "", buildSlotsFromPendingChordLines(pendingChordLine, ""), { chord: singleChordRow(pendingChordLine), lyric: "" });
    }
  }else{
    // Heading-driven parsing
    // NOTE: "cur" is already initialized above for no-break mode.
    // Do NOT allocate again, or we'll consume an extra page and can accidentally
    // create a trailing blank page later.
    ensureBucket(cur);

    for(let i=0; i<lines.length; i++){
      const line = String(lines[i] ?? "");

      const heading = headingTitleFromLine(line);
      if(heading){
        // flush any dangling chord line
        if(pendingChordLine && lineIsMostlyChords(pendingChordLine)){
          pushCard(cur, "", buildSlotsFromPendingChordLines(pendingChordLine, ""), { chord: singleChordRow(pendingChordLine), lyric: "" });
        }
        pendingChordLine = null;

        // If the song starts with a heading, PAGE 1 is that section. The old parser
        // pre-allocated PAGE 1 and then advanced again here, leaving PAGE 1 blank.
        const curHasContent = !!(buckets[cur] && buckets[cur].length);
        if(!curHasContent && explicitSections.size===0 && !String(titles[cur]||'').trim()){
          titles[cur]=String(heading||'').trim();
        }else{
          cur = allocateNextSection(heading, { enable:true });
          ensureBucket(cur);
        }
        explicitSections.add(cur);
        continue;
      }

      if(line.trim() === ""){
        if(pendingChordLine && lineIsMostlyChords(pendingChordLine)){
          let k = i + 1;
          while(k < lines.length && String(lines[k] || "").trim() === "") k++;
          const nxt = k < lines.length ? String(lines[k] || "") : "";
          const nxtHeading = headingTitleFromLine(nxt);
          if(nxt && !nxtHeading){
            continue;
          }
        }

        if(pendingChordLine && lineIsMostlyChords(pendingChordLine)){
          pushCard(cur, "", buildSlotsFromPendingChordLines(pendingChordLine, ""), { chord: singleChordRow(pendingChordLine), lyric: "" });
        }
        pendingChordLine = null;
        continue;
      }

      if(lineIsMostlyChords(line)){
        if(pendingChordLine && lineIsMostlyChords(pendingChordLine)){
          // Wrapped chord row: keep collecting until the following lyric line.
          pendingChordLine = `${pendingChordLine}
${line}`;
        }else{
          pendingChordLine = line;
        }
        continue;
      }

      const { cleaned, chords: inlineChords, slots: inlineSlots } = extractInlineChords(line);

      let slots = Array(8).fill("");
      let src = null;
      if(pendingChordLine){
        slots = buildSlotsFromPendingChordLines(pendingChordLine, line);
        const row = singleChordRow(pendingChordLine);
        if(row && !inlineChords.length) src = { chord: row, lyric: line.replace(/\u00A0/g," ").replace(/\t/g,"    ") };
        pendingChordLine = null;
      }else if(inlineChords.length){
        inlineChords.forEach((ch, k) => {
          const slot = inlineSlots[k] ?? 0;
          if(!slots[slot]) slots[slot] = ch;
          else slots[slot] = (slots[slot] + " " + ch).trim();
        });
      }else{
        src = { chord: "", lyric: line.replace(/\u00A0/g," ").replace(/\t/g,"    ") };
      }

      pushCard(cur, cleaned, slots, src);
    }

    if(pendingChordLine && lineIsMostlyChords(pendingChordLine)){
      pushCard(cur, "", buildSlotsFromPendingChordLines(pendingChordLine, ""), { chord: singleChordRow(pendingChordLine), lyric: "" });
    }
  }

  buckets.__titles = titles;
  buckets.__explicitSections = Array.from(explicitSections);
  return buckets;
}
function reconcileDeletedBaseSections(){
  if(!state.project) return;
  ensurePageMeta();
  const del = state.project.deletedBaseSections || [];
  if(!del.length) return;
  state.project.deletedBaseSections = del.filter(sec => !sectionHasAnyContent(sec));
}

// Back-compat alias: older code calls cleanupDeletedBaseSections()
function cleanupDeletedBaseSections(){
  try{ reconcileDeletedBaseSections(); }
  catch(err){ console.error("Could not tidy deleted pages", err); }
}

function applyFullTextToProjectSections(fullText){
  if(!state.project || !state.project.sections) return;

  const parsed = parseFullTextToSectionCards(fullText);

  // pull @@TITLE metadata (optional)
  if(parsed && parsed.__titles){
    if(!state.project.sectionTitles || typeof state.project.sectionTitles !== "object") state.project.sectionTitles = {};
    for(const k of Object.keys(parsed.__titles || {})){
      state.project.sectionTitles[k] = String(parsed.__titles[k] || "").trim();
    }
  }

  const explicitSections = new Set(Array.isArray(parsed.__explicitSections) ? parsed.__explicitSections : []);

  const secsToApply = [...FULL_EDIT_SECTIONS, ...((state.project.extraSections)||[])];
  secsToApply.forEach(sec => {
    const want = parsed[sec] || [];
    const have = Array.isArray(state.project.sections[sec]) ? state.project.sections[sec] : [];
    const fullExplicitlyOwnsThisSection = explicitSections.has(sec);

    const next = [];

    for(let i=0; i<want.length; i++){
      const base = have[i] && typeof have[i] === "object" ? have[i] : newLine();

      const w = want[i] || {};
      base.lyrics = String(w.lyrics || "");

      // ✅ Full view is the source of truth when editing there.
      // Always replace the card chord row from parsed Full text so removed/moved
      // chords do not linger on cards and appear as duplicates/autofill.
      if(!Array.isArray(base.notes)) base.notes = Array(8).fill("");
      for(let k=0;k<8;k++){
        base.notes[k] = "";
      }
      if(Array.isArray(w.chords) && w.chords.length){
        for(let k=0;k<8;k++){
          const c = String(w.chords[k] || "").trim();
          base.notes[k] = c || "";
        }
      }
      // The exact lines this card came from (see cardSourceLines).
      if(w.src) base.src = w.src; else delete base.src;

      if(state.autoSplit){
        base.beats = autosplitBeatsFromLyrics(base.lyrics);
      }

      next.push(base);
    }

    // If this section is explicitly represented by a Full Song View block,
    // Full is the source of truth for that section. Do NOT carry old card lyrics
    // forward when the Full block is blank or shorter; that was causing newly
    // inserted sections to steal/duplicate lyrics from the section that used to
    // occupy the same page slot. Only preserve trailing card content for pages
    // that are not present in the current Full text at all.
    if(!fullExplicitlyOwnsThisSection){
      for(let i=want.length; i<have.length; i++){
        const L = have[i];
        if(lineHasContent(L)){
          next.push(L);
        }
      }
    }

    if(next.length < MIN_LINES_PER_SECTION) next.push(newLine());
    while(next.length > 1 && !lineHasContent(next[next.length - 1])) next.pop();

    state.project.sections[sec] = next;
  });
  reconcileDeletedBaseSections();
}

/***********************
Project storage (MAIN)
***********************/
function newLine(){
  return {
    id: uuid(),
    notes: Array(8).fill(""),
    lyrics: "",
    beats: Array(4).fill("")
  };
}
  const LS_KEY = "songrider_v25_projects";
const LS_CUR = "songrider_v25_currentProjectId";
const LS_SORT = "songrider_v25_projectSort";
const LS_ARCHIVE_SORT = "songrider_v25_archiveSort";
const LS_NOTES_BACKUP_PREFIX = "songrider_v25_notes_backup::";

function getAuthUserId(){
  return String(cloud?.user?.id || "").trim();
}

function getStorageScope(){
  return getAuthUserId() || "guest";
}

function scopedStorageKey(base, scope){
  return `${String(base || "") }::${String(scope || getStorageScope())}`;
}

function getProjectsStorageKey(scope){
  return scopedStorageKey(LS_KEY, scope);
}

function getCurrentProjectStorageKey(scope){
  return scopedStorageKey(LS_CUR, scope);
}

function getSortStorageKey(scope){
  return scopedStorageKey(LS_SORT, scope);
}

function getSavedProjectSort(scope){
  try{
    const v = String(localStorage.getItem(getSortStorageKey(scope)) || "").trim().toLowerCase();
    return (v === "recent") ? "recent" : "az";
  }catch{
    return "az";
  }
}

function saveProjectSort(v, scope){
  try{
    localStorage.setItem(getSortStorageKey(scope), (String(v || "").trim().toLowerCase() === "recent") ? "recent" : "az");
  }catch{}
}

function getArchiveSortStorageKey(scope){
  return scopedStorageKey(LS_ARCHIVE_SORT, scope);
}

function getSavedArchiveSort(scope){
  try{
    const v = String(localStorage.getItem(getArchiveSortStorageKey(scope)) || "").trim().toLowerCase();
    return (v === "recent") ? "recent" : "az";
  }catch{
    return "recent";
  }
}

function saveArchiveSort(v, scope){
  try{
    localStorage.setItem(getArchiveSortStorageKey(scope), (String(v || "").trim().toLowerCase() === "az") ? "az" : "recent");
  }catch{}
}

function notesBackupKey(projectId, scope){
  return `${LS_NOTES_BACKUP_PREFIX}${String(scope || getStorageScope())}::${projectId || ""}`;
}

function legacyNotesBackupKey(projectId){
  return `${LS_NOTES_BACKUP_PREFIX}${projectId || ""}`;
}

function parseNotesBackupRaw(raw){
  try{
    if(!raw) return null;
    const parsed = JSON.parse(raw);
    if(!parsed || typeof parsed !== "object") return null;
    const notesUpdatedAt = Number(parsed.notesUpdatedAt ?? parsed.updatedAt) || 0;
    const notesClearedAt = Number(parsed.notesClearedAt) || 0;
    return {
      notesDoc: (typeof parsed.notesDoc === "string") ? parsed.notesDoc : "",
      notesColor: (typeof parsed.notesColor === "string") ? parsed.notesColor : "",
      notesUpdatedAt,
      notesClearedAt,
      updatedAt: notesUpdatedAt
    };
  }catch{
    return null;
  }
}

// Notes HTML comes from storage and other devices, so it is untrusted. It is only ever parsed
// into an inert document (DOMParser: no scripts run, no images load) and reduced to an
// allowlist of tags and attributes before it reaches the live page.
function parseInertHtml(html){
  return new DOMParser().parseFromString(`<!doctype html><body>${String(html || "")}</body>`, "text/html").body;
}

// Notes are user-critical data. Treat an unexpected blank note document as
// dangerous unless there is no older non-empty copy anywhere. This protects
// notes across app updates, cloud merges, reloads, and delayed sync races.
function notesPlainTextFromHtml(html){
  const body = parseInertHtml(html);
  body.querySelectorAll("script,style,template").forEach(n => n.remove());
  return String(body.textContent || "").replace(/\u00a0/g, " ").trim();
}

function notesDocHasMeaningfulContent(html){
  const raw = String(html || "");
  if(!raw.trim()) return false;
  if(notesPlainTextFromHtml(raw)) return true;
  // Photos/checklists can be valid notes even with little visible text.
  return /<(img|input|video|audio|canvas)\b/i.test(raw) || /notesImageBlock|notesTodoLine/i.test(raw);
}

function mergeNotesSafely(primary, ...fallbacks){
  const candidates = [primary, ...fallbacks].filter(Boolean);
  // pickBestNotesBackup ignores unmarked accidental blanks, but treats an
  // explicit user-cleared blank as a real timestamped state.
  return pickBestNotesBackup(candidates) || primary || null;
}

function pickBestNotesBackup(items){
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if(!list.length) return null;

  // A blank note is only authoritative when it was explicitly cleared by the user.
  // Ordinary blank payloads are still treated as possible load/render failures.
  const validStates = list.filter((item) => {
    const doc = String(item?.notesDoc || "");
    return notesDocHasMeaningfulContent(doc) || (Number(item?.notesClearedAt) || 0) > 0;
  });
  const pool = validStates.length ? validStates : list;

  let best = null;
  let bestTime = -Infinity;
  for(const item of pool){
    const t = Math.max(
      Number(item?.notesUpdatedAt) || 0,
      Number(item?.updatedAt) || 0,
      Number(item?.notesClearedAt) || 0
    );
    if(t > bestTime){
      best = item;
      bestTime = t;
    }
  }
  return best;
}

function deleteNotesBackup(projectId){
  try{
    if(!projectId) return;
    const scopes = [getStorageScope(), "guest", getAuthUserId()].filter(Boolean);
    const seen = new Set();
    for(const scope of scopes){
      const key = notesBackupKey(projectId, scope);
      if(seen.has(key)) continue;
      seen.add(key);
      localStorage.removeItem(key);
    }
    localStorage.removeItem(legacyNotesBackupKey(projectId));
  }catch{}
}


/***********************
CLOUD SYNC (Cloudflare / Song Rider Suite)
- Local-first: songs live in the library below; the cloud is a backup that follows the
  user across devices. See docs/SYNC.md for the server contract.
- Every song remembers the server revision it was last synced at. Only songs with real
  local changes are pushed, always with that revision as baseRev, so a stale device can
  never silently overwrite newer work: the server answers 409 and we keep both copies.
- Pulls happen at startup, when the tab becomes visible or focused, when the device comes
  back online and on Sync Now.
- Media (recordings, note photos) lives in R2 and is listed in per-song manifests.
***********************/
const CLOUD_SRP_PROJECTS_API = "/api/srp/projects";
const CLOUD_SRP_MEDIA_API = "/api/srp/media";
const CLOUD_PUSH_DELAY_MS = 1500;
const CLOUD_FOCUS_PULL_GAP_MS = 2000;

const cloud = {
  ready: false,
  syncing: false,
  syncQueued: false,
  mediaQueued: false,
  queueTimer: null,
  lastPullAt: 0,
  status: "local",
  lastError: "",
  listenersWired: false,
  user: null,
  authBusy: false,
  authInitialized: false,
  authChangeSeq: 0,
  appMounted: false
};

function cloudSignedIn(){
  return !!(cloud.ready && cloud.user && getAuthUserId());
}

async function suiteCloudApi(path, options={}){
  const opts = { credentials:"same-origin", cache:"no-store", ...options };
  const headers = new Headers(opts.headers || {});
  if(opts.body && !(opts.body instanceof Blob) && !(opts.body instanceof ArrayBuffer) && !headers.has("Content-Type")){
    headers.set("Content-Type", "application/json");
  }
  opts.headers = headers;
  const res = await fetch(path, opts);
  const type = String(res.headers.get("Content-Type") || "").toLowerCase();
  let payload = null;
  if(type.includes("application/json")){
    try{ payload = await res.json(); }catch(err){ console.warn("Cloud response was not valid JSON", path, err); }
  }
  if(!res.ok || payload?.ok === false){
    const err = new Error(payload?.error || `Cloud request failed (${res.status})`);
    err.status = res.status;
    err.payload = payload;
    throw err;
  }
  return payload || { ok:true };
}

function cloudMediaProjectId(path, fallback=""){
  const parts = String(path || "").replace(/^\/+/, "").split("/").filter(Boolean);
  return String(fallback || parts[1] || "").trim();
}

function cloudMediaUrl(path, projectId=""){
  const p = String(path || "").trim();
  const pid = cloudMediaProjectId(p, projectId);
  if(!p || !pid) return "";
  return `${CLOUD_SRP_MEDIA_API}?projectId=${encodeURIComponent(pid)}&path=${encodeURIComponent(p)}`;
}

// err: the error itself, for the home-screen widget (a dropped connection is not a failed save).
// uploading: it came while sending work up rather than while checking for other devices' changes.
function setCloudStatus(kind, extra="", err=null, uploading=false){
  cloud.status = kind || "local";
  cloud.lastError = (kind === "error") ? (extra || cloud.lastError || "") : "";
  cloud.lastErrorObj = (kind === "error") ? (err || cloud.lastErrorObj || { message: cloud.lastError }) : null;
  cloud.lastErrorUploading = kind === "error" && !!uploading;
  window.SRSWidgetLink?.changed?.();

  const btn = document.getElementById("cloudSyncBtn");
  if(!btn) return;

  if(kind === "syncing"){
    btn.textContent = "☁︎";
    btn.title = cloud.user ? `Cloud syncing for ${cloud.user.email || "account"}` : "Cloud syncing…";
    btn.style.opacity = "1";
    return;
  }
  if(kind === "ok"){
    btn.textContent = "☁︎";
    btn.title = cloud.user ? `Signed in: ${cloud.user.email || cloud.user.id}` : "Cloud ready";
    btn.style.opacity = "1";
    return;
  }
  if(kind === "error"){
    btn.textContent = "☁︎!";
    btn.title = "Cloud error" + (extra ? ": " + extra : "");
    btn.style.opacity = "1";
    return;
  }

  btn.textContent = "☁︎";
  btn.title = cloud.user ? `Signed in: ${cloud.user.email || cloud.user.id}` : "Sign in for private cloud sync";
  btn.style.opacity = cloud.user ? "1" : ".72";
}

function serializeProjectForCloud(project){
  const normalized = normalizeProject(deepClone(project));
  return {
    project_id: normalized.id,
    name: String(normalized.name || "Untitled"),
    data: normalized,
    updated_at: Number(normalized.updatedAt) || now()
  };
}

function projectFromCloudRow(row){
  if(!row || typeof row !== "object") return null;
  let source = row.data;
  if(typeof source === "string"){
    try{ source = JSON.parse(source); }catch{ source = {}; }
  }
  const data = (source && typeof source === "object") ? deepClone(source) : {};
  data.id = String(data.id || row.project_id || "");
  if(!data.id) return null;
  delete data.deleted;
  if(typeof row.name === "string" && row.name.trim()) data.name = row.name.trim();
  if(Number.isFinite(Number(row.updated_at))){
    data.updatedAt = Number(row.updated_at);
  }
  return normalizeProject(data);
}

async function fetchCloudProjects(){
  if(!cloudSignedIn()) return [];
  const result = await suiteCloudApi(CLOUD_SRP_PROJECTS_API);
  return Array.isArray(result?.projects) ? result.projects : [];
}

// Manifests (recordings, note photos) are merged entry by entry: the newest change to an
// entry wins, and deletes are kept as tombstones so they travel to the other devices.
function mergeMediaManifests(a, b){
  const map = new Map();
  for(const entry of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]){
    if(!entry || !entry.id) continue;
    const prev = map.get(String(entry.id));
    if(!prev || (Number(entry.updatedAt) || 0) > (Number(prev.updatedAt) || 0)) map.set(String(entry.id), { ...entry });
  }
  return Array.from(map.values()).sort((x, y) => (Number(y.updatedAt) || 0) - (Number(x.updatedAt) || 0));
}

// Apply what a media sync pass changed (before -> after) onto the project's current
// manifest, without undoing anything that changed meanwhile (e.g. a delete during an upload).
function applyManifestUpdate(liveList, beforeList, afterList){
  const key = (e) => JSON.stringify(e || null);
  const live = new Map((liveList || []).map(e => [String(e.id), e]));
  const before = new Map((beforeList || []).map(e => [String(e.id), e]));
  for(const [id, entry] of before){
    if(!(afterList || []).some(e => String(e.id) === id) && key(live.get(id)) === key(entry)) live.delete(id);
  }
  for(const entry of (afterList || [])){
    const id = String(entry.id), cur = live.get(id);
    if(!cur || key(cur) === key(before.get(id)) || (Number(entry.updatedAt) || 0) >= (Number(cur.updatedAt) || 0)) live.set(id, entry);
  }
  return Array.from(live.values());
}

// Stable comparison of song content: key order, bookkeeping fields and card ids are ignored
// (normalizing gives blank pages fresh random card ids on every device).
function stableContentKey(p){
  const walk = (v, top) => {
    if(Array.isArray(v)) return v.map(x => walk(x, false));
    if(v && typeof v === "object"){
      const out = {};
      for(const k of Object.keys(v).sort()){
        if(top ? NON_CONTENT_FIELDS.has(k) : k === "id") continue;
        out[k] = walk(v[k], false);
      }
      return out;
    }
    return v;
  };
  const n = normalizeProject(deepClone(p));
  // Blank-line differences in the Full text are formatting, not content.
  n.fullText = String(n.fullText || "").trim() ? fullTextBlocksToText(splitFullTextBlocks(n.fullText)) : "";
  return JSON.stringify(walk(n, true));
}

function conflictStamp(){
  try{
    return new Date().toLocaleString(undefined, { month:"short", day:"numeric", hour:"numeric", minute:"2-digit" });
  }catch{
    return new Date().toISOString().slice(0, 16).replace("T", " ");
  }
}

// Keep the local version of a song as a separate project (new id) so nothing is lost.
function keepLocalAsConflictCopy(local){
  const copy = normalizeProject(deepClone(local));
  copy.id = uuid();
  copy.name = `${String(local.name || "Untitled").trim() || "Untitled"} (conflict copy ${conflictStamp()})`;
  copy.createdAt = now();
  copy.archived = false;
  // Recordings stay with the original song; a copied manifest would re-download deleted takes.
  copy.cloudAudioManifest = [];
  copy.linkedCrpProjectId = "";
  copy.linkedOctave = 0;
  copy.linkedTranspose = false;
  addProjectToLibrary(copy);
  markProjectsDirty([copy.id]);
  return copy;
}

// Replace a local song with the server copy, keeping media manifest entries and notes
// the server does not have yet. Returns true when the result still differs from the server.
function adoptServerCopy(remote, rev, local){
  let differs = false;
  if(local){
    const mergedAudio = mergeMediaManifests(local.cloudAudioManifest, remote.cloudAudioManifest);
    const mergedImages = mergeMediaManifests(local.notesImages, remote.notesImages);
    if(JSON.stringify(mergedAudio) !== JSON.stringify(mergeMediaManifests(remote.cloudAudioManifest, []))) differs = true;
    if(JSON.stringify(mergedImages) !== JSON.stringify(mergeMediaManifests(remote.notesImages, []))) differs = true;
    setProjectCloudAudioManifest(remote, mergedAudio);
    setProjectNotesImages(remote, mergedImages);
    const best = mergeNotesSafely(
      { notesDoc: remote.notesDoc, notesColor: remote.notesColor, notesUpdatedAt: Number(remote.notesUpdatedAt) || 0, notesClearedAt: Number(remote.notesClearedAt) || 0 },
      { notesDoc: local.notesDoc, notesColor: local.notesColor, notesUpdatedAt: Number(local.notesUpdatedAt) || 0, notesClearedAt: Number(local.notesClearedAt) || 0 }
    );
    if(best && String(best.notesDoc || "") !== String(remote.notesDoc || "")){
      remote.notesDoc = String(best.notesDoc || "");
      remote.notesUpdatedAt = Number(best.notesUpdatedAt) || remote.notesUpdatedAt;
      remote.notesClearedAt = Number(best.notesClearedAt) || 0;
      differs = true;
    }
    // Local link bookkeeping belongs to this device's CRP pairing.
    for(const k of ["linkedCrpProjectId", "linkedOctave", "linkedTranspose", "crpRowsSig", "crpChordLayout"]){
      if(local[k] !== undefined && remote[k] === undefined) remote[k] = local[k];
    }
  }
  replaceProjectFromCloud(remote);
  updateSyncMeta(m => {
    m.rev[remote.id] = rev;
    if(differs) m.dirty[remote.id] = dirtyStamp();
    else delete m.dirty[remote.id];
  });
  return differs;
}

// Reconcile server rows with the local library. full: rows is the whole account (a pull), so
// local songs missing from it have never reached the server. Returns {changed, currentChanged, notices}.
function applyCloudRows(rows, { full = false } = {}){
  const lib = ensureLibrary();
  const meta = readSyncMeta();
  const result = { changed:false, currentChanged:false, notices:[] };
  const currentId = String(state.project?.id || "");
  const seen = new Set();
  const touch = (id) => { result.changed = true; if(String(id) === currentId) result.currentChanged = true; };

  for(const row of rows){
    const id = String(row?.project_id || "");
    if(!id) continue;
    seen.add(id);
    const rev = Number(row.rev) || 0;
    const known = Object.prototype.hasOwnProperty.call(meta.rev, id) ? Number(meta.rev[id]) : null;
    const local = libraryProject(id);
    const dirty = !!meta.dirty[id] || lib.pending.has(id);

    if(row.deleted){
      if(meta.deleted[id]){
        updateSyncMeta(m => { delete m.deleted[id]; delete m.rev[id]; delete m.dirty[id]; });
        continue;
      }
      if(!local){
        if(known !== null) updateSyncMeta(m => { delete m.rev[id]; });
        continue;
      }
      const deletedAt = Date.parse(row.deleted_at || "") || Number(row.updated_at) || 0;
      if(dirty && (Number(local.updatedAt) || 0) > deletedAt){
        const copy = keepLocalAsConflictCopy(local);
        result.notices.push(`“${local.name || "Untitled"}” was deleted on another device after you edited it here. Your version was kept as “${copy.name}”.`);
      }else{
        result.notices.push(`“${local.name || "Untitled"}” was deleted on another device.`);
      }
      removeProjectFromLibrary(id);
      updateSyncMeta(m => { delete m.rev[id]; delete m.dirty[id]; });
      touch(id);
      continue;
    }

    if(meta.deleted[id]) continue; // deleted here; the DELETE is still on its way
    const remote = projectFromCloudRow(row);
    if(!remote) continue;

    if(!local){
      adoptServerCopy(remote, rev, null);
      touch(id);
      continue;
    }
    if(known === rev) continue; // nothing new on the server

    const sameContent = stableContentKey(local) === stableContentKey(remote);
    if(!sameContent && (known === null ? (Number(local.updatedAt) || 0) > (Number(row.updated_at) || 0) : dirty)){
      // Both sides changed (or an older build left local edits we cannot place): keep both.
      const copy = keepLocalAsConflictCopy(local);
      result.notices.push(`“${local.name || "Untitled"}” was changed on another device while you were editing it here. The other device's version is now in “${remote.name || "Untitled"}”, and your version was saved as “${copy.name}”.`);
    }
    adoptServerCopy(remote, rev, local);
    touch(id);
  }

  // Songs the server has never seen (or lost) are pushed as new.
  const missing = full ? lib.list.filter(p => !seen.has(String(p.id)) && !meta.dirty[p.id]).map(p => p.id) : [];
  if(missing.length){
    updateSyncMeta(m => { for(const id of missing){ delete m.rev[id]; m.dirty[id] = dirtyStamp(); } });
  }
  return result;
}

// Server answered 409 for a save or delete: resolve it the same way a pull would.
function resolveCloudConflict(id, err, outcome){
  const row = err?.payload?.project;
  if(!row) return;
  const r = applyCloudRows([{ ...row, project_id: String(row.project_id || id) }]);
  outcome.notices.push(...r.notices);
  outcome.changed = outcome.changed || r.changed;
  outcome.currentChanged = outcome.currentChanged || r.currentChanged;
}

async function pushDirtyProjects(outcome, scope){
  const meta = readSyncMeta();
  for(const id of Object.keys(meta.dirty)){
    assertSyncScope(scope);
    if(meta.deleted[id]){ updateSyncMeta(m => { delete m.dirty[id]; }); continue; }
    const project = libraryProject(id);
    if(!project){ updateSyncMeta(m => { delete m.dirty[id]; }); continue; }
    const stamp = meta.dirty[id];
    const baseRev = Number(meta.rev[id]) || 0;
    try{
      const res = await suiteCloudApi(CLOUD_SRP_PROJECTS_API, {
        method:"POST",
        body:JSON.stringify({ project: serializeProjectForCloud(project), baseRev })
      });
      updateSyncMeta(m => {
        m.rev[id] = Number(res.rev) || baseRev;
        if(m.dirty[id] === stamp) delete m.dirty[id];
      });
    }catch(err){
      if(err.status !== 409) throw err;
      resolveCloudConflict(id, err, outcome);
    }
  }
}

async function pushPendingDeletes(outcome, scope){
  const meta = readSyncMeta();
  for(const [id, tomb] of Object.entries(meta.deleted)){
    assertSyncScope(scope);
    try{
      await suiteCloudApi(`${CLOUD_SRP_PROJECTS_API}/${encodeURIComponent(id)}?baseRev=${encodeURIComponent(Number(tomb?.rev) || 0)}`, { method:"DELETE" });
      updateSyncMeta(m => { delete m.deleted[id]; delete m.rev[id]; delete m.dirty[id]; });
    }catch(err){
      if(err.status !== 409 || !err.payload?.project) throw err;
      // Edited on another device since this device last saw it: bring it back instead of deleting.
      updateSyncMeta(m => { delete m.deleted[id]; delete m.rev[id]; });
      const name = err.payload.project?.name || "A song";
      outcome.notices.push(`“${name}” was changed on another device, so it was not deleted. Delete it again if you still want it gone.`);
      resolveCloudConflict(id, err, outcome);
    }
  }
}

// The account can change while a sync is waiting on the network; never apply its results
// to another account's songs.
function assertSyncScope(scope){
  if(getStorageScope() !== scope){
    const err = new Error("Account changed during sync");
    err.scopeChanged = true;
    throw err;
  }
}

function withCloudSyncLock(fn){
  // One sync at a time across tabs, so two tabs never push the same song with the same baseRev.
  if(navigator.locks?.request) return navigator.locks.request(`srp-cloud-sync:${getStorageScope()}`, fn);
  return fn();
}

async function syncWithCloud(reason="", opts={}){
  if(!cloudSignedIn()) return;
  if(cloud.syncing){
    cloud.syncQueued = true;
    if(opts.media) cloud.mediaQueued = true;
    return;
  }
  clearTimeout(cloud.queueTimer);
  cloud.queueTimer = null;
  cloud.syncing = true;
  cloud.syncQueued = false;
  setCloudStatus("syncing");
  const scope = getStorageScope();
  const outcome = { notices:[], changed:false, currentChanged:false };
  let uploading = false;
  try{
    await withCloudSyncLock(async () => {
      flushLibrary({ quiet:true });
      const rows = await fetchCloudProjects();
      assertSyncScope(scope);
      const pulled = applyCloudRows(rows, { full:true });
      cloud.lastPullAt = Date.now();
      outcome.notices.push(...pulled.notices);
      flushLibrary({ quiet:true });
      if(pulled.changed) refreshAfterLibraryChange(pulled);
      uploading = true;
      await pushDirtyProjects(outcome, scope);
      if(opts.media || cloud.mediaQueued || pulled.changed){
        cloud.mediaQueued = false;
        await syncCloudAudioForAllProjects(reason);
        assertSyncScope(scope);
        await syncCloudNoteImagesForAllProjects(reason);
        assertSyncScope(scope);
        flushLibrary({ quiet:true });
        await pushDirtyProjects(outcome, scope);
      }
      await pushPendingDeletes(outcome, scope);
      flushLibrary({ quiet:true });
      if(outcome.changed) refreshAfterLibraryChange(outcome);
    });
    setCloudStatus("ok");
  }catch(err){
    if(err?.scopeChanged) return;
    console.error("Cloud sync failed", reason, err);
    setCloudStatus("error", err?.message || String(err || "Unknown error"), err, uploading);
    throw err;
  }finally{
    cloud.syncing = false;
    if(outcome.notices.length) showSyncNotice(outcome.notices);
    if(cloud.syncQueued && cloudSignedIn()){
      cloud.syncQueued = false;
      queueCloudSync("queued-followup", 200);
    }
  }
}

// Called after local saves: push soon, but not on every keystroke.
function queueCloudSync(reason="", delay=CLOUD_PUSH_DELAY_MS){
  if(!cloudSignedIn()) return;
  if(cloud.syncing){ cloud.syncQueued = true; return; }
  clearTimeout(cloud.queueTimer);
  cloud.queueTimer = setTimeout(() => {
    cloud.queueTimer = null;
    syncWithCloud(reason).catch(() => {});
  }, delay);
}

// Recording / note-photo changes: sync media now.
function triggerImmediateCloudSync(reason=""){
  if(!cloudSignedIn()) return;
  if(cloud.syncing){ cloud.syncQueued = true; cloud.mediaQueued = true; return; }
  clearTimeout(cloud.queueTimer);
  cloud.queueTimer = setTimeout(() => {
    cloud.queueTimer = null;
    syncWithCloud(reason, { media:true }).catch(() => {});
  }, 120);
}

function pullFromCloudSoon(reason){
  if(!cloudSignedIn() || !cloud.appMounted) return;
  if(Date.now() - cloud.lastPullAt < CLOUD_FOCUS_PULL_GAP_MS) return;
  cloud.lastPullAt = Date.now();
  syncWithCloud(reason).catch(() => {});
}

// Plain-language notices for sync conflicts (kept on screen until dismissed).
function showSyncNotice(messages){
  const list = (Array.isArray(messages) ? messages : [messages]).filter(Boolean);
  if(!list.length) return;
  let box = document.getElementById("srpNotice");
  if(!box){
    box = document.createElement("div");
    box.id = "srpNotice";
    box.className = "srpNotice";
    box.setAttribute("role", "status");
    box.setAttribute("aria-live", "polite");
    const text = document.createElement("div");
    text.className = "srpNoticeText";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "srpNoticeClose";
    close.textContent = "OK";
    close.addEventListener("click", () => { box.hidden = true; text.textContent = ""; });
    box.append(text, close);
    document.body.appendChild(box);
  }
  const text = box.querySelector(".srpNoticeText");
  for(const msg of list){
    const p = document.createElement("p");
    p.textContent = msg;
    text.appendChild(p);
  }
  box.hidden = false;
}

function updateAuthModalUI(message=""){
  const modal = document.getElementById("authModal");
  if(!modal) return;
  const signedIn = !!cloud.user;
  modal.classList.toggle("signed-in", signedIn);
  modal.classList.toggle("signed-out", !signedIn);

  const status = document.getElementById("authStatus");
  const userEmail = document.getElementById("authUserEmail");
  if(status){
    if(message) status.textContent = message;
    else if(cloud.user) status.textContent = "Projects sync privately to your signed-in account.";
    else status.textContent = "Sign in so your projects follow you across devices.";
  }
  if(userEmail) userEmail.textContent = cloud.user ? (cloud.user.email || cloud.user.id || "Signed in") : "";

  ["authSyncNowBtn", "authSignOutBtn", "authSignInBtn", "authSignUpBtn", "authEmailInput", "authPasswordInput"].forEach(id => {
    const node = document.getElementById(id);
    if(node) node.disabled = !!cloud.authBusy;
  });
}


function openAuthModal(message=""){
  const modal = document.getElementById("authModal");
  if(!modal) return;
  updateAuthModalUI(message);
  modal.classList.add("show");
}

function closeAuthModal(){
  const modal = document.getElementById("authModal");
  if(!modal) return;
  modal.classList.remove("show");
}

function setAuthBusy(v, message=""){
  cloud.authBusy = !!v;
  updateAuthModalUI(message);
}

// Tell the CRP link bridge the open song changed (switch, new, delete, reload).
function notifyLinkedProjectChanged(){
  try{ window.CRP_SRP_onSrpProjectChanged?.(); }
  catch(err){ console.error("Could not refresh the CRP link for this song", err); }
}

async function reloadProjectForCurrentScope(){
  state.project = getCurrentProject();
  state.currentSection = "Full";
  resetProjectHistory();
  applyProjectSettingsToUI();
  renderProjectsDropdown();
  renderArchiveModal();
  renderTabs();
  renderSheet();
  renderRecordings();
  renderInstrumentUI();
  renderDrumUI();
  updateKeyFromAllNotes();
  setRecordUI();
  refreshRhymesFromActive();
  refreshDisplayedNoteCells();
  updateAudioButtonsUI();
  notifyLinkedProjectChanged();
}

async function handleAuthSessionChange(user, reason=""){
  const seq = ++cloud.authChangeSeq;
  const prevScope = getStorageScope();
  if(cloud.appMounted) flushLibrary();

  cloud.user = user || null;
  cloud.ready = !!cloud.user;

  if(cloud.user){
    setCloudStatus("syncing");
    try{
      // Returning users already have a local copy: render it first and reconcile with the
      // cloud right after the app mounts. A new device with nothing cached restores from
      // the cloud before rendering, so it never creates and pushes a stray blank song.
      const cached = readStoredProjects(getAuthUserId()).list;
      if(!(reason === "init" && cached.length)){
        const rows = await fetchCloudProjects();
        if(seq !== cloud.authChangeSeq) return;
        // Only adopt this device's signed-out songs when the account has none yet.
        if(!rows.length) maybeSeedSignedInScopeFromGuest();
        const pulled = applyCloudRows(rows, { full:true });
        if(pulled.notices.length) showSyncNotice(pulled.notices);
        flushLibrary();
        setCloudStatus("ok");
        queueCloudSync(reason || "auth", 200);
      }
      updateAuthModalUI();
    }catch(err){
      if(seq !== cloud.authChangeSeq) return;
      console.error("Cloud auth sync failed", err);
      setCloudStatus("error", err?.message || String(err || "Unknown error"), err);
      updateAuthModalUI(err?.message || "Cloud sync failed.");
    }
  }else{
    setCloudStatus("local");
    updateAuthModalUI();
  }

  if(cloud.appMounted && prevScope !== getStorageScope()){
    await reloadProjectForCurrentScope();
  }
}

function wireLibraryAndCloudEvents(){
  if(cloud.listenersWired) return;
  cloud.listenersWired = true;
  // Another tab saved songs: take its changes so neither tab overwrites the other.
  window.addEventListener("storage", (e) => {
    if(!library.scope) return;
    if(e.key === getCurrentProjectStorageKey(library.scope)){
      currentProjectIdCache = { scope:null, id:null };
      return;
    }
    if(e.key !== getProjectsStorageKey(library.scope) || e.newValue === null || e.newValue === library.lastRaw) return;
    if(library.pending.size || library.removed.size){
      flushLibrary();
      return;
    }
    const merged = mergeStoredLibrary(e.newValue, new Set(library.ownSinceWrite), new Set());
    library.lastRaw = e.newValue;
    if(merged.changed) refreshAfterLibraryChange(merged);
  });
  window.addEventListener("pagehide", () => flushLibrary());
  document.addEventListener("visibilitychange", () => {
    if(document.visibilityState === "hidden") flushLibrary();
    else pullFromCloudSoon("visible");
  });
  window.addEventListener("focus", () => pullFromCloudSoon("focus"));
  window.addEventListener("online", () => { syncWithCloud("online", { media:true }).catch(() => {}); });
}

async function initCloudSync(){
  if(cloud.authInitialized) return;
  cloud.authInitialized = true;
  wireLibraryAndCloudEvents();
  try{
    const result = await suiteCloudApi("/api/auth/me");
    await handleAuthSessionChange(result?.user || null, "init");
  }catch(err){
    console.error("Cloud init failed", err);
    cloud.ready = false;
    setCloudStatus("error", err?.message || String(err || "Unknown error"), err);
  }
}

async function submitAuthSignIn(){
  if(!cloud.authInitialized) await initCloudSync();
  const email = String(document.getElementById("authEmailInput")?.value || "").trim();
  const password = String(document.getElementById("authPasswordInput")?.value || "");
  if(!email || !password){
    updateAuthModalUI("Enter your email and password.");
    return;
  }
  try{
    setAuthBusy(true, "Signing in…");
    const result = await suiteCloudApi("/api/auth/login", {
      method:"POST",
      body:JSON.stringify({ email, password })
    });
    await handleAuthSessionChange(result?.user || null, "SIGNED_IN");
    updateAuthModalUI("Signed in.");
    closeAuthModal();
  }catch(err){
    updateAuthModalUI(err?.message || "Sign-in failed.");
  }finally{
    setAuthBusy(false);
  }
}

async function submitAuthSignUp(){
  if(!cloud.authInitialized) await initCloudSync();
  const email = String(document.getElementById("authEmailInput")?.value || "").trim();
  const password = String(document.getElementById("authPasswordInput")?.value || "");
  if(!email || !password){
    updateAuthModalUI("Enter your email and password.");
    return;
  }
  if(password.length < 8){
    updateAuthModalUI("Use a password with at least 8 characters.");
    return;
  }

  const displayName = window.prompt("Display name (optional):", "") ?? "";
  const inviteCode = window.prompt("Invite code:", "");
  if(inviteCode === null) return;

  try{
    setAuthBusy(true, "Creating account…");
    const result = await suiteCloudApi("/api/auth/register", {
      method:"POST",
      body:JSON.stringify({ email, password, displayName, inviteCode })
    });
    await handleAuthSessionChange(result?.user || null, "SIGNED_UP");
    updateAuthModalUI("Account created and signed in.");
    closeAuthModal();
  }catch(err){
    updateAuthModalUI(err?.message || "Could not create account.");
  }finally{
    setAuthBusy(false);
  }
}

async function submitAuthSignOut(){
  if(!cloud.user) return;
  try{
    setAuthBusy(true, "Signing out…");
    await syncWithCloud("sign-out").catch(err => console.warn("Final sync before sign-out failed", err));
    await suiteCloudApi("/api/auth/logout", { method:"POST", body:"{}" });
    await handleAuthSessionChange(null, "SIGNED_OUT");
    closeAuthModal();
  }catch(err){
    updateAuthModalUI(err?.message || "Sign-out failed.");
  }finally{
    setAuthBusy(false);
  }
}

function wireAuthModal(){
  const modal = document.getElementById("authModal");
  if(!modal || modal.dataset.wired === "1") return;
  modal.dataset.wired = "1";

  document.getElementById("authCloseBtn")?.addEventListener("click", closeAuthModal);
  modal.addEventListener("click", (e) => {
    if(e.target === modal) closeAuthModal();
  });
  document.getElementById("authSignInBtn")?.addEventListener("click", submitAuthSignIn);
  document.getElementById("authSignUpBtn")?.addEventListener("click", submitAuthSignUp);
  document.getElementById("authSignOutBtn")?.addEventListener("click", submitAuthSignOut);
  document.getElementById("authSyncNowBtn")?.addEventListener("click", async () => {
    try{
      updateAuthModalUI("Syncing now…");
      await syncWithCloud("manual", { media:true });
      updateAuthModalUI(cloud.status === "error" ? `Sync failed: ${cloud.lastError}` : "Synced.");
    }catch(err){
      updateAuthModalUI(err?.message || "Sync failed.");
    }
  });

  ["authEmailInput", "authPasswordInput"].forEach(id => {
    document.getElementById(id)?.addEventListener("keydown", (e) => {
      if(e.key === "Enter") submitAuthSignIn();
    });
  });

  updateAuthModalUI();
}

function lineHasContent(line){
  if(!line || typeof line !== "object") return false;

  const lyr = String(line.lyrics || "").trim();
  if(lyr) return true;

  const notes = Array.isArray(line.notes) ? line.notes : [];
  for(const n of notes){
    if(String(n || "").trim()) return true;
  }

  const beats = Array.isArray(line.beats) ? line.beats : [];
  for(const b of beats){
    if(String(b || "").trim()) return true;
  }

  return false;
}


function pruneLegacyTrailingBlankFullBlocks(fullText){
  const txt = normalizeLineBreaks(fullText || "");
  if(!txt.trim()) return txt;

  const lines = txt.split("\n");
  const blocks = [];
  let cur = null;

  const flush = () => {
    if(!cur) return;
    blocks.push(cur);
    cur = null;
  };

  for(const raw of lines){
    const br = _parseBreakLine(raw);
    if(br){
      flush();
      cur = { title: String(br.title || "").trim(), body: [] };
      continue;
    }
    if(!cur) continue;
    cur.body.push(String(raw ?? ""));
  }
  flush();

  if(!blocks.length) return txt;

  const legacyTitles = new Set([
    "INTRO","VERSE 1","CHORUS 1","VERSE 2","CHORUS 2","VERSE 3","BRIDGE","CHORUS 3","OUTRO"
  ]);

  const hasMeaningfulBody = (blk) => {
    const body = Array.isArray(blk?.body) ? blk.body : [];
    return body.some(line => String(line || "").trim() !== "");
  };

  let lastKeep = blocks.length - 1;
  while(lastKeep >= 0){
    const blk = blocks[lastKeep];
    const title = String(blk?.title || "").trim().toUpperCase().replace(/\s+/g, " ");
    if(!hasMeaningfulBody(blk) && legacyTitles.has(title)){
      lastKeep -= 1;
      continue;
    }
    break;
  }
  // Nothing to prune: return the text unchanged so normalizing is idempotent
  // (rebuilding it here used to add a blank line on every pass).
  if(lastKeep === blocks.length - 1) return txt;

  const kept = blocks.slice(0, Math.max(1, lastKeep + 1));
  const out = [];
  for(const blk of kept){
    const title = String(blk.title || "").trim();
    out.push(BREAK_LINE + (title ? title : ""));
    out.push("");
    for(const ln of (blk.body || [])) out.push(String(ln ?? ""));
    out.push("");
    out.push("");
  }
  while(out.length && out[out.length - 1] === "") out.pop();
  return out.join("\n") + "\n";
}

function defaultProject(name="New Song"){
  const sections = {};
  const stamp = now();
  SECTIONS.filter(s=>s!=="Full").forEach(sec => {
    sections[sec] = [ newLine() ]; // ✅ start with ONE card
  });
 return {
  id: uuid(),
  name,
  createdAt: stamp,
  updatedAt: stamp,
  notesUpdatedAt: stamp,
  notesClearedAt: 0,
   transposeMode: "capo",
steps: 0,
  bpm: 95,
  capo: 0,
  fullText: "",
  fullSeeded: false,   // ✅ NEW
  sections,
  enabledSections: ["PAGE 1"],
  sectionTitles: {},
  extraSections: [],
  deletedBaseSections: [],
  notesDoc: "",
  notesColor: "#151515",
  notesImages: [],
  archived: false
};
}

/***********************
Project library (local-first store)
- One in-memory list of projects per storage scope ("guest" or the signed-in user id).
  state.project and the editors hold live references into this list.
- Saves are debounced and flushed on pagehide / when the tab is hidden, so typing does
  not re-serialize the whole library on every keystroke.
- localStorage keeps the same key and JSON array format older builds use. Before writing,
  changes another tab made to other songs are merged in (no lost multi-tab edits).
- A small per-scope sync record remembers each song's server revision, which songs have
  unsynced changes and which deletes still have to reach the server.
- If storage is full the songs stay in memory (and are still pushed to the cloud) and a
  banner tells the user.
***********************/
const LS_SYNC = "songrider_v25_sync";
const LIBRARY_SAVE_DELAY_MS = 300;
// Bookkeeping fields: changing them must not move a song's "last changed" time.
const NON_CONTENT_FIELDS = new Set(["updatedAt", "cloudAudioManifest", "notesImages", "linkedCrpProjectId", "linkedOctave", "linkedTranspose", "crpChordRows", "crpBeatsPerChord", "crpKey", "crpRowsSig", "crpChordLayout"]);

const library = {
  scope: null,
  list: [],
  written: new Map(),     // id -> JSON last written to (or read from) storage
  content: new Map(),     // id -> content signature at that point
  pending: new Set(),     // ids changed in memory since the last write
  bump: new Set(),        // pending ids whose change may count as a content edit
  removed: new Set(),     // ids deleted in memory since the last write
  ownSinceWrite: new Set(), // ids whose in-memory copy wins over another tab's write until we write
  lastRaw: null,          // the exact string we last read/wrote, to spot other tabs' writes
  writeFailed: false,
  legacyNoteKeys: [],     // old notes backup keys to drop after the next good write
  saveTimer: 0,
  forceWrite: false,      // rewrite even without pending edits (server copies adopted)
  syncMetaFallback: null  // sync record kept in memory while storage is full
};
let currentProjectIdCache = { scope:null, id:null };

function contentSignature(p){
  return JSON.stringify(p, function(k, v){ return (this === p && NON_CONTENT_FIELDS.has(k)) ? undefined : v; });
}

function readStoredProjects(scope){
  try{
    const raw = localStorage.getItem(getProjectsStorageKey(scope));
    const arr = raw ? JSON.parse(raw) : [];
    return { raw, list: (Array.isArray(arr) ? arr : []).filter(p => p && typeof p === "object" && p.id) };
  }catch(err){
    console.error("Could not read saved songs", err);
    return { raw:null, list:[] };
  }
}

// Older builds kept up to three extra copies of each song's notes in separate keys.
// They are read once here, merged into the song if they hold better notes, and removed
// after the library has been written successfully.
function adoptLegacyNotesBackups(project, scope){
  const candidates = [];
  for(const key of [notesBackupKey(project.id, scope), legacyNotesBackupKey(project.id)]){
    let raw = null;
    try{ raw = localStorage.getItem(key); }catch{}
    if(raw === null) continue;
    library.legacyNoteKeys.push(key);
    const parsed = parseNotesBackupRaw(raw);
    if(parsed) candidates.push(parsed);
  }
  if(!candidates.length) return false;
  const own = { notesDoc: String(project.notesDoc || ""), notesColor: String(project.notesColor || ""), notesUpdatedAt: Number(project.notesUpdatedAt) || 0, notesClearedAt: Number(project.notesClearedAt) || 0 };
  const best = pickBestNotesBackup([own, ...candidates]);
  if(!best || best === own || String(best.notesDoc || "") === own.notesDoc) return false;
  project.notesDoc = String(best.notesDoc || "");
  project.notesUpdatedAt = Number(best.notesUpdatedAt) || own.notesUpdatedAt;
  project.notesClearedAt = Number(best.notesClearedAt) || 0;
  if(String(best.notesColor || "").trim()) project.notesColor = String(best.notesColor);
  return true;
}

function rememberWritten(p){
  library.written.set(p.id, JSON.stringify(p));
  library.content.set(p.id, contentSignature(p));
}

function ensureLibrary(){
  const scope = getStorageScope();
  if(library.scope === scope) return library;
  if(library.scope) flushLibrary();
  library.scope = scope;
  library.list = [];
  library.written.clear();
  library.content.clear();
  library.pending.clear();
  library.bump.clear();
  library.removed.clear();
  library.ownSinceWrite.clear();
  library.legacyNoteKeys = [];
  library.writeFailed = false;
  library.syncMetaFallback = null;
  const stored = readStoredProjects(scope);
  library.lastRaw = stored.raw;
  for(const raw of stored.list){
    const notesRecovered = adoptLegacyNotesBackups(raw, scope);
    const p = normalizeProject(raw);
    if(library.list.some(x => x.id === p.id)) continue;
    library.list.push(p);
    rememberWritten(p);
    if(notesRecovered){
      library.written.delete(p.id);
      library.pending.add(p.id);
    }
  }
  if(library.pending.size || library.legacyNoteKeys.length) scheduleLibrarySave();
  return library;
}

function libraryProject(id){
  const sid = String(id || "");
  if(!sid) return null;
  // The open song is the one the editors write to; keep the library pointing at it.
  if(state.project && String(state.project.id || "") === sid){
    const lib = ensureLibrary();
    const i = lib.list.findIndex(p => String(p.id) === sid);
    if(i >= 0 && lib.list[i] !== state.project) lib.list[i] = state.project;
    if(i >= 0) return state.project;
  }
  return ensureLibrary().list.find(p => String(p.id) === sid) || null;
}

function scheduleLibrarySave(){
  clearTimeout(library.saveTimer);
  library.saveTimer = setTimeout(flushLibrary, LIBRARY_SAVE_DELAY_MS);
}

function addProjectToLibrary(p){
  const lib = ensureLibrary();
  if(!lib.list.some(x => x.id === p.id)) lib.list.unshift(p);
  lib.removed.delete(p.id);
  lib.pending.add(p.id);
  scheduleLibrarySave();
}

function removeProjectFromLibrary(id){
  const lib = ensureLibrary();
  const sid = String(id);
  lib.list = lib.list.filter(p => String(p.id) !== sid);
  lib.pending.delete(sid);
  lib.bump.delete(sid);
  lib.written.delete(sid);
  lib.content.delete(sid);
  lib.removed.add(sid);
  scheduleLibrarySave();
}

// A server copy replaces the local one. This is not a local edit: it is written but not
// marked for upload.
function replaceProjectFromCloud(remote){
  const lib = ensureLibrary();
  const i = lib.list.findIndex(p => String(p.id) === String(remote.id));
  if(i >= 0) lib.list[i] = remote; else lib.list.push(remote);
  if(state.project && String(state.project.id) === String(remote.id)) state.project = remote;
  lib.pending.delete(remote.id);
  lib.bump.delete(remote.id);
  lib.removed.delete(remote.id);
  lib.ownSinceWrite.add(remote.id);
  library.forceWrite = true;
  rememberWritten(remote);
  scheduleLibrarySave();
}

function dirtyStamp(){
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getSyncMetaKey(scope){
  return scopedStorageKey(LS_SYNC, scope);
}

function readSyncMeta(scope){
  const s = scope || ensureLibrary().scope;
  let m = (s === library.scope) ? library.syncMetaFallback : null;
  if(!m){
    try{ m = JSON.parse(localStorage.getItem(getSyncMetaKey(s)) || "null"); }
    catch(err){ console.warn("Sync record unreadable; starting fresh", err); m = null; }
  }
  m = (m && typeof m === "object") ? m : {};
  return {
    v: 1,
    rev: (m.rev && typeof m.rev === "object") ? m.rev : {},
    dirty: (m.dirty && typeof m.dirty === "object") ? m.dirty : {},
    deleted: (m.deleted && typeof m.deleted === "object") ? m.deleted : {}
  };
}

function updateSyncMeta(fn){
  const scope = ensureLibrary().scope;
  const m = readSyncMeta(scope);
  fn(m);
  try{
    localStorage.setItem(getSyncMetaKey(scope), JSON.stringify(m));
    library.syncMetaFallback = null;
  }catch(err){
    library.syncMetaFallback = m;
    reportStorageError(err);
  }
  return m;
}

function markProjectsDirty(ids){
  if(!ids.length || library.scope === "guest") return;
  updateSyncMeta(m => { for(const id of ids) m.dirty[id] = dirtyStamp(); });
}

// Merge another tab's write into memory. Songs this tab changed (or deleted) keep this
// tab's version; everything else takes the stored version.
function mergeStoredLibrary(raw, keepIds, droppedIds){
  let stored = [];
  try{ stored = JSON.parse(raw || "[]"); }catch(err){ console.warn("Another tab wrote unreadable songs; ignoring", err); return { currentChanged:false, changed:false }; }
  if(!Array.isArray(stored)) return { currentChanged:false, changed:false };
  const lib = library;
  const meta = readSyncMeta(lib.scope);
  const currentId = String(state.project?.id || "");
  const storedIds = new Set();
  let changed = false, currentChanged = false;
  for(const s of stored){
    if(!s || !s.id) continue;
    const id = String(s.id);
    storedIds.add(id);
    if(keepIds.has(id) || droppedIds.has(id) || meta.deleted[id]) continue;
    const json = JSON.stringify(s);
    if(json === lib.written.get(id)) continue;
    const p = normalizeProject(s);
    const i = lib.list.findIndex(x => String(x.id) === id);
    if(i >= 0) lib.list[i] = p; else lib.list.push(p);
    lib.written.set(id, json);
    lib.content.set(id, contentSignature(p));
    if(id === currentId) currentChanged = true;
    changed = true;
  }
  const before = lib.list.length;
  lib.list = lib.list.filter(p => storedIds.has(String(p.id)) || keepIds.has(String(p.id)));
  if(lib.list.length !== before){
    changed = true;
    if(currentId && !lib.list.some(p => String(p.id) === currentId)) currentChanged = true;
  }
  return { changed, currentChanged };
}

// Write pending changes now. quiet: called from inside a cloud sync, which pushes them itself.
function flushLibrary(opts={}){
  clearTimeout(library.saveTimer);
  library.saveTimer = 0;
  const lib = library;
  if(!lib.scope) return true;
  if(!lib.pending.size && !lib.removed.size && !lib.writeFailed && !lib.forceWrite && !lib.legacyNoteKeys.length) return true;

  const changedIds = [];
  for(const id of lib.pending){
    const p = lib.list.find(x => x.id === id);
    if(!p) continue;
    let json = JSON.stringify(p);
    if(json === lib.written.get(id)) continue; // nothing actually changed (echo / repeated save)
    const sig = contentSignature(p);
    if(lib.bump.has(id) && lib.content.has(id) && sig !== lib.content.get(id)){
      p.updatedAt = now(); // a real content edit
      json = JSON.stringify(p);
    }
    lib.written.set(id, json);
    lib.content.set(id, contentSignature(p));
    changedIds.push(id);
    lib.ownSinceWrite.add(id);
  }
  const keep = new Set(lib.ownSinceWrite);
  const dropped = new Set([...lib.removed]);
  lib.pending.clear();
  lib.bump.clear();
  lib.removed.clear();
  lib.forceWrite = false;

  const key = getProjectsStorageKey(lib.scope);
  let merged = { changed:false, currentChanged:false };
  try{
    const raw = localStorage.getItem(key);
    if(raw !== null && raw !== lib.lastRaw) merged = mergeStoredLibrary(raw, keep, dropped);
  }catch(err){ console.warn("Could not check for other tabs' changes", err); }

  const text = "[" + lib.list.map(p => lib.written.get(p.id) || JSON.stringify(p)).join(",") + "]";
  let ok = true;
  try{
    localStorage.setItem(key, text);
    lib.lastRaw = text;
    lib.writeFailed = false;
    lib.ownSinceWrite.clear();
    reportStorageError(null);
    if(lib.legacyNoteKeys.length){
      for(const k of lib.legacyNoteKeys){ try{ localStorage.removeItem(k); }catch{} }
      lib.legacyNoteKeys = [];
    }
  }catch(err){
    ok = false;
    lib.writeFailed = true;
    reportStorageError(err);
  }
  markProjectsDirty(changedIds);
  if((changedIds.length || dropped.size) && !opts.quiet) queueCloudSync("local-save");
  if(merged.changed && cloud.appMounted) refreshAfterLibraryChange(merged);
  window.SRSWidgetLink?.changed?.();
  return ok;
}

// Persistent, visible warning when the browser refuses to store songs.
function reportStorageError(err){
  let bar = document.getElementById("srpStorageBanner");
  if(!err){
    if(bar) bar.hidden = true;
    return;
  }
  if(!bar || bar.hidden) console.error("Saving songs on this device failed", err);
  if(!bar){
    bar = document.createElement("div");
    bar.id = "srpStorageBanner";
    bar.className = "srpStorageBanner";
    bar.setAttribute("role", "alert");
    document.body.prepend(bar);
  }
  const quota = /quota|exceeded|full/i.test(String(err?.name || "") + " " + String(err?.message || ""));
  bar.textContent = (quota ? "This device's storage is full, so your latest changes could not be saved on this device. " : "Your latest changes could not be saved on this device. ")
    + (cloudSignedIn() ? "They are still being backed up to your cloud account. " : "Sign in to back them up to the cloud, ")
    + "Keep this tab open, then free up space (delete old songs or recordings, or clear other site data).";
  bar.hidden = false;
}

// Re-render after songs changed underneath the editors (cloud pull, another tab).
function refreshAfterLibraryChange({ currentChanged } = {}){
  if(!cloud.appMounted) return;
  if(currentChanged || !state.project || !library.list.includes(state.project)){
    const focus = captureEditorFocus();
    const keepSection = state.currentSection;
    state.project = getCurrentProject();
    state.currentSection = (keepSection === "Full" || isSectionVisible(keepSection)) ? keepSection : "Full";
    applyProjectSettingsToUI();
    renderAll();
    renderRecordings();
    restoreEditorFocus(focus);
    notifyLinkedProjectChanged();
  }
  renderProjectsDropdown();
  renderArchiveModal();
}

function captureEditorFocus(){
  const a = document.activeElement;
  if(!a || !a.matches?.("textarea.fullSectionText, textarea.lyrics")) return null;
  const sel = a.matches("textarea.fullSectionText") ? "textarea.fullSectionText" : "textarea.lyrics";
  return { sel, index: Array.from(document.querySelectorAll(sel)).indexOf(a), start: a.selectionStart, end: a.selectionEnd };
}

function restoreEditorFocus(f){
  if(!f || f.index < 0) return;
  const ta = document.querySelectorAll(f.sel)[f.index];
  if(!ta) return;
  try{
    ta.focus({ preventScroll:true });
    const max = ta.value.length;
    ta.setSelectionRange(Math.min(f.start, max), Math.min(f.end, max));
  }catch{}
}

function getCurrentProjectIdForScope(scope){
  if(currentProjectIdCache.scope === scope) return currentProjectIdCache.id || "";
  let id = "";
  try{ id = localStorage.getItem(getCurrentProjectStorageKey(scope)) || ""; }catch{}
  currentProjectIdCache = { scope, id };
  return id;
}

function setCurrentProjectIdForScope(scope, id){
  const sid = String(id || "");
  window.SRSWidgetLink?.changed?.();
  if(currentProjectIdCache.scope === scope && currentProjectIdCache.id === sid) return;
  currentProjectIdCache = { scope, id:sid };
  try{ localStorage.setItem(getCurrentProjectStorageKey(scope), sid); }catch(err){ console.warn("Could not remember the open song", err); }
}

function clearCurrentProjectIdForScope(scope){
  currentProjectIdCache = { scope, id:"" };
  try{ localStorage.removeItem(getCurrentProjectStorageKey(scope)); }catch{}
}

// A brand-new account adopts the songs this device made while signed out.
function maybeSeedSignedInScopeFromGuest(){
  const lib = ensureLibrary();
  if(lib.scope === "guest" || lib.list.length) return;
  const guest = readStoredProjects("guest").list;
  if(!guest.length) return;
  for(const raw of guest) addProjectToLibrary(normalizeProject(deepClone(raw)));
  const guestCur = getCurrentProjectIdForScope("guest");
  if(guestCur) setCurrentProjectIdForScope(lib.scope, guestCur);
  flushLibrary();
}

// Snapshot copies (callers may modify them freely and save them with upsertProject).
function loadAllProjects(){
  return ensureLibrary().list.map(p => deepClone(p));
}

// Save a project. Options:
//   bump:false   - bookkeeping / echo: never moves the song's "last changed" time
//   select:false - do not make it the song that opens next time
function upsertProject(p, opts={}){
  if(!p || !p.id) return;
  const lib = ensureLibrary();
  const i = lib.list.findIndex(x => x.id === p.id);
  if(i >= 0) lib.list[i] = p; else lib.list.unshift(p);
  lib.removed.delete(p.id);
  lib.pending.add(p.id);
  if(opts.bump !== false) lib.bump.add(p.id);
  if(opts.select === true || (opts.select !== false && (!state.project || state.project === p))) setCurrentProjectIdForScope(lib.scope, p.id);
  scheduleLibrarySave();
}

function saveCurrentProject(){
  if(state && state.project) upsertProject(state.project);
}

function deleteProjectById(id){
  const lib = ensureLibrary();
  const sid = String(id || "");
  if(!sid) return;
  removeProjectFromLibrary(sid);
  deleteNotesBackup(sid);
  clearCurrentProjectIdForScope(lib.scope);
  if(lib.scope !== "guest"){
    // Keep a local tombstone until the server confirms, so a pull cannot bring it back.
    updateSyncMeta(m => {
      m.deleted[sid] = { at: now(), rev: Number(m.rev[sid]) || 0 };
      delete m.dirty[sid];
    });
  }
  flushLibrary();
}

async function dbGet(id){
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

function getCloudAudioManifest(project){
  return Array.isArray(project?.cloudAudioManifest) ? project.cloudAudioManifest.map(x => ({ ...(x || {}) })) : [];
}

function setProjectCloudAudioManifest(project, manifest){
  if(!project || typeof project !== "object") return project;
  project.cloudAudioManifest = Array.isArray(manifest)
    ? manifest
        .filter(Boolean)
        .map(entry => ({
          id: String(entry.id || ""),
          projectId: String(entry.projectId || project.id || ""),
          title: String(entry.title || ""),
          kind: String(entry.kind || "upload"),
          createdAt: Number(entry.createdAt) || now(),
          updatedAt: Number(entry.updatedAt) || Number(entry.createdAt) || now(),
          offsetSec: Number(entry.offsetSec) || 0,
          path: String(entry.path || ""),
          contentType: String(entry.contentType || "audio/mpeg"),
          size: Number(entry.size) || 0,
          deleted: !!entry.deleted
        }))
        .filter(entry => entry.id)
        .sort((a,b) => (Number(b.updatedAt)||0) - (Number(a.updatedAt)||0))
    : [];
  return project;
}

function getCloudAudioPath(projectId, recId, blobOrType){
  const userId = String(getAuthUserId() || "").trim();
  const pid = String(projectId || "").trim();
  const rid = String(recId || "").trim();
  const type = String(blobOrType?.type || blobOrType || "").toLowerCase();
  let ext = ".mp3";
  if(type.includes("wav")) ext = ".wav";
  else if(type.includes("ogg")) ext = ".ogg";
  else if(type.includes("webm")) ext = ".webm";
  else if(type.includes("m4a") || type.includes("mp4")) ext = ".m4a";
  return `${userId}/${pid}/${rid}${ext}`;
}

function recordingToManifestEntry(rec){
  if(!rec || !rec.id) return null;
  const path = String(rec.cloudPath || getCloudAudioPath(rec.projectId, rec.id, rec.blob || rec.contentType || "audio/mpeg"));
  return {
    id: String(rec.id),
    projectId: String(rec.projectId || ""),
    title: String(rec.title || ""),
    kind: String(rec.kind || "upload"),
    createdAt: Number(rec.createdAt) || now(),
    updatedAt: Number(rec.updatedAt) || Number(rec.createdAt) || now(),
    offsetSec: Number(rec.offsetSec) || 0,
    path,
    contentType: String(rec.blob?.type || rec.contentType || "audio/mpeg"),
    size: Number(rec.blob?.size || rec.size || 0),
    deleted: false
  };
}

async function uploadRecordingToCloud(rec){
  if(!cloudSignedIn() || !rec || !rec.id || !rec.blob) return null;
  const entry = recordingToManifestEntry(rec);
  const path = entry.path;
  const url = cloudMediaUrl(path, rec.projectId || entry.projectId);
  if(!url) throw new Error("Cloud audio path is invalid.");
  const res = await fetch(url, {
    method:"PUT",
    credentials:"same-origin",
    headers:{ "Content-Type": entry.contentType || rec.blob.type || "application/octet-stream" },
    body:rec.blob
  });
  let payload = null;
  try{ payload = await res.json(); }catch{}
  if(!res.ok || payload?.ok === false) throw new Error(payload?.error || `Cloud audio upload failed (${res.status})`);
  rec.cloudPath = path;
  rec.contentType = entry.contentType;
  rec.size = entry.size;
  return { ...entry, path };
}

async function downloadRecordingFromCloud(entry){
  if(!cloudSignedIn() || !entry?.path) return null;
  const url = cloudMediaUrl(entry.path, entry.projectId);
  if(!url) return null;
  const res = await fetch(url, { credentials:"same-origin", cache:"no-store" });
  if(res.status === 404) return null;
  if(!res.ok){
    let msg = `Cloud audio download failed (${res.status})`;
    try{ const d = await res.json(); if(d?.error) msg = d.error; }catch{}
    throw new Error(msg);
  }
  const blob = await res.blob();
  return {
    id: String(entry.id),
    projectId: String(entry.projectId || ""),
    kind: String(entry.kind || "upload"),
    createdAt: Number(entry.createdAt) || now(),
    updatedAt: Number(entry.updatedAt) || Number(entry.createdAt) || now(),
    title: String(entry.title || ""),
    blob,
    offsetSec: Number(entry.offsetSec) || 0,
    cloudPath: String(entry.path || ""),
    contentType: String(entry.contentType || blob.type || "audio/mpeg"),
    size: Number(entry.size) || Number(blob.size) || 0
  };
}

async function removeRecordingFromCloud(entry){
  if(!cloudSignedIn() || !entry?.path) return;
  try{
    const url = cloudMediaUrl(entry.path, entry.projectId);
    if(!url) return;
    const res = await fetch(url, { method:"DELETE", credentials:"same-origin" });
    if(!res.ok && res.status !== 404){
      let msg = `Cloud audio delete failed (${res.status})`;
      try{ const d = await res.json(); if(d?.error) msg = d.error; }catch{}
      throw new Error(msg);
    }
  }catch(err){
    console.warn("Cloud audio remove failed", err);
  }
}

// Apply a manifest change to the song as it is now (the open song keeps its identity, so the
// editors' references stay valid and nothing typed meanwhile is reverted).
function saveProjectAudioManifest(projectId, beforeManifest, nextManifest){
  const live = libraryProject(projectId);
  if(!live) return;
  setProjectCloudAudioManifest(live, applyManifestUpdate(getCloudAudioManifest(live), beforeManifest, nextManifest));
  upsertProject(live, { bump:false, select:false });
}

function tombstoneRecordingInProject(projectId, rec){
  const live = libraryProject(projectId);
  if(!live || !rec) return;
  const path = String(rec.cloudPath || getCloudAudioPath(projectId, rec.id, rec.blob || rec.contentType || "audio/mpeg"));
  const tomb = {
    id: String(rec.id),
    projectId: String(projectId),
    title: String(rec.title || ""),
    kind: String(rec.kind || "upload"),
    createdAt: Number(rec.createdAt) || now(),
    updatedAt: now(),
    offsetSec: Number(rec.offsetSec) || 0,
    path,
    contentType: String(rec.blob?.type || rec.contentType || "audio/mpeg"),
    size: Number(rec.blob?.size || rec.size || 0),
    deleted: true
  };
  const manifest = getCloudAudioManifest(live).filter(e => String(e.id || "") !== tomb.id);
  manifest.push(tomb);
  setProjectCloudAudioManifest(live, manifest);
  upsertProject(live, { bump:false, select:false });
  triggerImmediateCloudSync("recording-delete");
}

async function syncCloudAudioForAllProjects(reason=""){
  if(!cloudSignedIn()) return;

  const allProjects = ensureLibrary().list.slice();
  const allRecs = await dbGetAll().catch(err => { console.error("Could not read recordings", err); return []; });
  const recMap = new Map((Array.isArray(allRecs) ? allRecs : []).map(r => [String(r.id || ""), r]));
  let currentProjectTouched = false;
  let firstError = null;

  for(const project of allProjects){
    const projectId = String(project.id || "");
    if(!projectId) continue;

    const before = getCloudAudioManifest(project);
    const manifestMap = new Map(before.map(e => [String(e.id || ""), { ...(e || {}) }]));
    const localProjectRecs = (Array.isArray(allRecs) ? allRecs : []).filter(r => String(r.projectId || "") === projectId);
    let projectTouched = false;

    try{
      for(const rec of localProjectRecs){
        if(!rec || !rec.id || !rec.blob) continue;
        const localUpdated = Number(rec.updatedAt) || Number(rec.createdAt) || now();
        const remoteEntry = manifestMap.get(String(rec.id));
        const remoteUpdated = Number(remoteEntry?.updatedAt) || 0;

        if(!remoteEntry || remoteEntry.deleted || localUpdated > remoteUpdated){
          if(remoteEntry?.deleted && remoteUpdated >= localUpdated) continue; // deleted after this copy was made
          const uploadedEntry = await uploadRecordingToCloud(rec);
          uploadedEntry.updatedAt = localUpdated;
          uploadedEntry.createdAt = Number(rec.createdAt) || uploadedEntry.createdAt;
          uploadedEntry.offsetSec = Number(rec.offsetSec) || 0;
          uploadedEntry.title = String(rec.title || "");
          manifestMap.set(String(rec.id), uploadedEntry);
        }else if(remoteUpdated > localUpdated){
          const remoteRec = await downloadRecordingFromCloud(remoteEntry);
          if(!remoteRec){
            manifestMap.delete(String(rec.id));
            continue;
          }
          await dbPut(remoteRec);
          recMap.set(String(remoteRec.id), remoteRec);
          projectTouched = true;
        }
      }

      for(const [recId, entry] of manifestMap.entries()){
        const localRec = recMap.get(String(recId));
        const localUpdated = Number(localRec?.updatedAt) || Number(localRec?.createdAt) || 0;
        const remoteUpdated = Number(entry?.updatedAt) || 0;

        if(entry?.deleted){
          if(localRec && remoteUpdated >= localUpdated){
            await dbDelete(recId);
            recMap.delete(recId);
            projectTouched = true;
          }
          await removeRecordingFromCloud(entry);
          continue;
        }

        if(!localRec){
          const remoteRec = await downloadRecordingFromCloud(entry);
          if(!remoteRec){
            manifestMap.delete(String(recId));
            continue;
          }
          await dbPut(remoteRec);
          recMap.set(String(remoteRec.id), remoteRec);
          projectTouched = true;
        }
      }
    }catch(err){
      // Keep going with the other songs; report the failure at the end.
      console.error("Recording sync failed for", projectId, err);
      firstError = firstError || err;
    }

    const nextManifest = Array.from(manifestMap.values()).filter(Boolean);
    if(JSON.stringify(mergeMediaManifests(before, [])) !== JSON.stringify(mergeMediaManifests(nextManifest, []))){
      saveProjectAudioManifest(projectId, before, nextManifest);
    }
    if(projectTouched && state.project && String(state.project.id || "") === projectId) currentProjectTouched = true;
  }

  if(currentProjectTouched) await renderRecordings();
  if(firstError) throw firstError;
}

async function deleteRecordingWithSync(rec){
  if(!rec || !rec.id) return;
  const projectId = String(rec.projectId || "");
  if(cloudSignedIn() && projectId){
    tombstoneRecordingInProject(projectId, rec);
  }
  await dbDelete(rec.id);
  if(state.audioSyncRecId === rec.id) stopAudioSync();
}

function normalizeProject(p){
  if(!p || typeof p !== "object") return null;

  if(typeof p.archived !== "boolean") p.archived = false;
  if(typeof p.fullText !== "string") p.fullText = "";
  p.fullText = pruneLegacyTrailingBlankFullBlocks(p.fullText);
  if(typeof p.notesDoc !== "string") p.notesDoc = "";
  p.notesUpdatedAt = Number(p.notesUpdatedAt) || 0;
  p.notesClearedAt = Number(p.notesClearedAt) || 0;
  if(typeof p.notesColor !== "string" || !p.notesColor) p.notesColor = "#151515";
  if(!Array.isArray(p.notesImages)) p.notesImages = [];
  p.notesImages = p.notesImages.filter(Boolean).map((entry) => ({
    id: String(entry.id || ""),
    projectId: String(entry.projectId || p.id || ""),
    title: String(entry.title || ""),
    createdAt: Number(entry.createdAt) || now(),
    updatedAt: Number(entry.updatedAt) || Number(entry.createdAt) || now(),
    path: String(entry.path || ""),
    contentType: String(entry.contentType || "image/jpeg"),
    size: Number(entry.size) || 0,
    deleted: !!entry.deleted
  })).filter((entry) => entry.id);

  if(typeof p.fullSeeded !== "boolean") p.fullSeeded = false; // ✅ NEW
  if(!p.sections || typeof p.sections !== "object") p.sections = {};
  // ✅ Pages-only model: enabledSections must be a subset of BASE_PAGES
  if(!Array.isArray(p.enabledSections)) p.enabledSections = [];
  if(!p.sectionTitles || typeof p.sectionTitles !== "object") p.sectionTitles = {};
  if(!Array.isArray(p.deletedBaseSections)) p.deletedBaseSections = [];
  if(!Array.isArray(p.extraSections)) p.extraSections = [];

  // --- Migration from old titled-sections (INTRO/VERSE/CHORUS/...) to PAGE 1..10
  // Any section keys that are not base pages get copied into the next available page
  // and the old section name becomes the page title.
  try{
    const used = new Set(Object.keys(p.sections||{}));
    const avail = [
      ...BASE_PAGES.filter(pg => !used.has(pg))
    ];
    const keys = Object.keys(p.sections||{}).filter(k => k && k !== "Full" && !BASE_PAGES.includes(k));
    for(const oldKey of keys){
      const pg = avail.shift() || null;
      if(!pg) break;
      // move cards
      p.sections[pg] = Array.isArray(p.sections[oldKey]) ? p.sections[oldKey] : [];
      delete p.sections[oldKey];
      // keep a readable title
      if(!p.sectionTitles[pg]) p.sectionTitles[pg] = String(oldKey);
    }

    // migrate enabledSections too
    const migratedEnabled = [];
    for(const s of (Array.isArray(p.enabledSections) ? p.enabledSections : [])){
      if(BASE_PAGES.includes(s)) migratedEnabled.push(s);
      else{
        // try to find a page whose title matches the old section
        const match = BASE_PAGES.find(pg => String(p.sectionTitles?.[pg]||"") === String(s));
        if(match) migratedEnabled.push(match);
      }
    }
    p.enabledSections = migratedEnabled;
  }catch(err){ console.error("Could not migrate old section names for", p.id, err); }

  // sanitize enabledSections to valid pages (base + extras)
  {
    const allowed = new Set([...(BASE_PAGES||[]), ...((Array.isArray(p.extraSections)?p.extraSections:[]))]);
    p.enabledSections = (Array.isArray(p.enabledSections) ? p.enabledSections : []).filter(s => allowed.has(s));
  }

  // Always have at least PAGE 1 enabled
  if(p.enabledSections.length === 0) p.enabledSections = [BASE_PAGES[0]];
  if(!Number.isFinite(p.bpm)) p.bpm = 95;
  if(!Number.isFinite(p.capo)) p.capo = 0;
  if(p.transposeMode !== "capo" && p.transposeMode !== "step") p.transposeMode = "capo";
  if(!Number.isFinite(p.steps)) p.steps = 0;

  SECTIONS.filter(s=>s!=="Full").forEach(sec => {
    if(!Array.isArray(p.sections[sec])) p.sections[sec] = [];

    p.sections[sec] = p.sections[sec].map(line => {
      const L = (line && typeof line === "object") ? line : {};
      if(typeof L.id !== "string") L.id = uuid();
      if(!Array.isArray(L.notes)) L.notes = Array(8).fill("");
      if(typeof L.lyrics !== "string") L.lyrics = "";
      if(!Array.isArray(L.beats)) L.beats = Array(4).fill("");

      L.notes = Array.from({length:8}, (_,i)=> String(L.notes[i] ?? "").trim());
      L.beats = Array.from({length:4}, (_,i)=> String(L.beats[i] ?? "").trim());
      return L;
    });

    // ✅ trim trailing blank cards, but keep at least 1
    while(p.sections[sec].length > 1 && !lineHasContent(p.sections[sec][p.sections[sec].length - 1])){
      p.sections[sec].pop();
    }

    // ✅ ensure minimum 1 card
    if(p.sections[sec].length < MIN_LINES_PER_SECTION){
      p.sections[sec].push(newLine());
    }
  });

  return p;
}

// The song to show: the remembered one, else the first active song, else a new blank one.
// Returns the live library object (editors write straight into it).
function getCurrentProject(){
  const lib = ensureLibrary();
  const active = lib.list.filter(p => !p.archived);
  if(active.length === 0){
    const p = defaultProject("New Song");
    upsertProject(p, { bump:false, select:true });
    return p;
  }
  const curId = getCurrentProjectIdForScope(lib.scope);
  return (curId && active.find(p => p.id === curId)) || active[0];
}

/***********************
IndexedDB (Recordings) MAIN
***********************/
const DB_NAME = "songrider_db_v25";
const DB_VER = 2;
const STORE = "recordings";
const NOTE_IMAGE_STORE = "note_images";

function openDB(){
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if(!db.objectStoreNames.contains(STORE)){
        db.createObjectStore(STORE, { keyPath: "id" });
      }
      if(!db.objectStoreNames.contains(NOTE_IMAGE_STORE)){
        db.createObjectStore(NOTE_IMAGE_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbPut(rec){
  if(rec && typeof rec === "object"){
    if(!Number.isFinite(Number(rec.createdAt))) rec.createdAt = now();
    if(!Number.isFinite(Number(rec.updatedAt))) rec.updatedAt = Number(rec.createdAt) || now();
  }
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(rec);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

async function dbDelete(id){
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

async function dbGetAll(){
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function dbPutNoteImage(rec){
  if(rec && typeof rec === "object"){
    if(!Number.isFinite(Number(rec.createdAt))) rec.createdAt = now();
    if(!Number.isFinite(Number(rec.updatedAt))) rec.updatedAt = Number(rec.createdAt) || now();
  }
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(NOTE_IMAGE_STORE, "readwrite");
    tx.objectStore(NOTE_IMAGE_STORE).put(rec);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

async function dbDeleteNoteImage(id){
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(NOTE_IMAGE_STORE, "readwrite");
    tx.objectStore(NOTE_IMAGE_STORE).delete(id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

async function dbGetNoteImage(id){
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(NOTE_IMAGE_STORE, "readonly");
    const req = tx.objectStore(NOTE_IMAGE_STORE).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function dbGetAllNoteImages(){
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(NOTE_IMAGE_STORE, "readonly");
    const req = tx.objectStore(NOTE_IMAGE_STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

/***********************
State
***********************/
const state = {
  project: null,
  currentSection: "Full",
  bpm: 95,
  capo: 0,
  autoSplit: true,
  transposeMode: "capo", // "capo" | "step"
  steps: 0,              // semitone transpose when in STEP mode

  instrument: "piano",
  instrumentOn: false,
lastChordRaw: "",

  // modes:
  //   "half"  = DEFAULT (4/8ths OR next note OR end-of-bar)
  //   "eighth"= fixed 1/8 ( ... )
  //   "bar"   = tie-to-next across cards ( _ )
  noteLenMode: "half",

  drumStyle: "rock",
  drumsOn: false,

  autoScrollOn: false,
  autoScrollPaused: false,
  autoScrollPausedUiTick8: 0,
  autoScrollPausedAt: 0,
  autoScrollPausedViewTop: 0,
  fullPerfQueuedLine: null,
  autoScrollArmTimer: 0,
  autoScrollArmed: false,
  playCardIndex: null,

  // ✅ Full Song View (BSP-style) AutoScroll state
  fullPerfMode: false,          // when true, Full view renders performance layout
  fullPerfItems: [],            // [{rowEl, boxes:[el0..el3]}]
  fullPerfLineIndex: 0,
  fullPerfLastBeat4: -1,
  fullPerfLastEls: [],
  fullPerfProgramScrollUntil: 0,
  fullPerfProgramScrollTarget: null,
  fullPerfUserScrollUntil: 0,
  fullPerfInitPending: false,
  fullPerfClockStartMs: 0,
  fullPerfBeatMs: 0,
  fullPerfPausedElapsedMs: 0,
  fullPerfFirstBeat: false,
  
lastAutoBar: -1,

  ctx: null,
  masterGain: null,
  masterComp: null,
  masterLimiter: null,
  masterPost: null,

  recDest: null,
  recWired: false,

  drumTimer: null,

  isRecording: false,
  rec: null,
  recChunks: [],

  recMicStream: null,
  recMicSource: null,

  beatTimer: null,
  tick8: 0,
  eighthMs: 315,
  beatClockStartedAtMs: 0,
  drumQuantizeTimer: null,



  // AutoScroll can re-base the *visual* beat without restarting playback
  autoScrollTickOffset: 0,
  // NEW: kills pending strum timeouts instantly when toggling instruments
  audioToken: 0,

    // ✅ AUDIO SYNC (MP3 master clock)
  audioSyncOn: false,
  audioSyncRaf: null,
  audioSyncAudio: null,
  audioSyncUrl: null,
  audioSyncRecId: null,
  audioSyncOffsetSec: 0,   // where Beat 1 starts in the audio
  audioSyncPaused: false,
  audioSeekDragging: false,
  audioSeekPreviewSec: null,
  lastAudioTick8: -1,
  tapTimes: [],
   audioSyncSource: null,   // ✅ WebAudio node for the MP3
  audioSyncGain: null,     // ✅ optional gain for MP3 level
  notesOpen: false,
  notesEditorProjectId: "",
  notesLastRange: null,
  notesHistory: [],
  notesHistoryIndex: -1,
  notesApplyingHistory: false,
  notesDefaultColor: "#151515",
  notesSelectedImageId: "",
  notesImageResize: null,
  notesImageDrag: null,
  notesCrop: null,
  recMix: null,
  recMixWired: false,
  recKeepAlive: null,
};
function roundToHalf(n){
  n = Number(n);
  if(!Number.isFinite(n)) return 0;
  return Math.round(n * 2) / 2;
}

function getTransposeSemis(){
  // ✅ In "step" mode, 1.0 = 1 WHOLE STEP = 2 semitones (like a guitarist thinking in steps),
  // so .5 = 1 semitone. In "capo" mode, the number is already semitones.
  if(state.transposeMode === "step") return Math.round(roundToHalf(state.steps) * 2);
  return Math.round(Number(state.capo) || 0);
}
function commitCapoStepFromInput(fromToggle=false){
  if(!el.capoInput || !state.project) return;

  // normalize decimal comma just in case
  const rawStr = String(el.capoInput.value ?? "").trim().replace(",", ".");
  const rawNum = Number(rawStr);

  if(state.transposeMode === "step"){
    const steps = clamp(roundToHalf(rawNum), -24, 24);

    editProject("steps", () => {
      state.steps = steps;
      state.project.steps = steps;
    });

    // keep UI stable (no “snap to int then back”)
    el.capoInput.step = "0.5";
    el.capoInput.inputMode = "decimal";
    el.capoInput.value = String(steps);
  }else{
    const capo = clamp(Math.round(Number.isFinite(rawNum) ? rawNum : 0), 0, 12);

    editProject("capo", () => {
      state.capo = capo;
      state.project.capo = capo;
    });

    el.capoInput.step = "1";
    el.capoInput.inputMode = "numeric";
    el.capoInput.value = String(capo);
  }

  // update displays
  refreshDisplayedNoteCells();
  updateKeyFromAllNotes();
  if(state.currentSection === "Full"){
    try{ renderSheet(); }catch{}
  }
}

// Helper: split into integer semis (for chord-name math) + fractional semis (for detune)
function splitTranspose(semisFloat){
  const s = Number(semisFloat) || 0;
  const intSemis = Math.trunc(s);          // toward 0
  const fracSemis = s - intSemis;          // -0.5..+0.5 possible
  return { intSemis, fracSemis };
} 

/***********************
UNDO / REDO (Project History)
- Tracks meaningful edits to the current project
- Ctrl/Cmd+Z = undo
- Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z = redo
***********************/
const history = {
  past: [],
  future: [],
  lastSig: "",
  lock: false,
  max: 80
};

function deepClone(o){
  try{ return structuredClone(o); }catch{
    return JSON.parse(JSON.stringify(o));
  }
}

function projectSignature(p){
  // small + stable: prevents pushing duplicates constantly
  try{
    return JSON.stringify({
      id: p?.id || "",
      name: p?.name || "",
      bpm: p?.bpm || 0,
      capo: p?.capo || 0,
            transposeMode: p?.transposeMode || "capo",
      steps: p?.steps || 0,

      fullText: p?.fullText || "",
      sections: p?.sections || {}
    });
  }catch{
    return String(Math.random());
  }
}

function pushHistory(reason=""){
  if(history.lock) return;
  if(!state.project) return;

  const sig = projectSignature(state.project);
  if(sig === history.lastSig) return;

  history.past.push(deepClone(state.project));
  if(history.past.length > history.max) history.past.shift();

  history.future = [];
  history.lastSig = sig;

  updateUndoRedoUI();
}

function applySnapshot(snapshot){
  if(!snapshot) return;

  history.lock = true;
  try{
    state.project = normalizeProject(deepClone(snapshot));
    upsertProject(state.project);

    // keep UI in sync
    applyProjectSettingsToUI();
    renderAll();
  }finally{
    history.lock = false;
  }

  history.lastSig = projectSignature(state.project);
  updateUndoRedoUI();
}

function undo(){
  if(history.lock) return;
  if(history.past.length === 0) return;

  history.future.push(deepClone(state.project));
  const prev = history.past.pop();
  applySnapshot(prev);
}

function redo(){
  if(history.lock) return;
  if(history.future.length === 0) return;

  history.past.push(deepClone(state.project));
  const next = history.future.pop();
  applySnapshot(next);
}

function updateUndoRedoUI(){
  if(el.undoBtn) el.undoBtn.disabled = history.past.length === 0;
  if(el.redoBtn) el.redoBtn.disabled = history.future.length === 0;
}

function resetProjectHistory(){
  history.past = [];
  history.future = [];
  history.lock = false;
  history.lastSig = projectSignature(state.project);
  updateUndoRedoUI();
}
/***********************
✅ HISTORY COMMIT HELPERS (correct “before” snapshots)
- editProject(reason, fn) snapshots BEFORE fn runs
- commits snapshot only if project actually changed
***********************/
function historyCommitBeforeSnapshot(beforeSnap){
  if(history.lock) return;
  if(!beforeSnap) return;

  history.past.push(deepClone(beforeSnap));
  if(history.past.length > history.max) history.past.shift();

  history.future = [];
  history.lastSig = projectSignature(state.project);
  updateUndoRedoUI();
}

// Use this whenever you want Undo/Redo to work reliably
function editProject(reason, mutatorFn){
  if(!state.project) return;
  if(history.lock){
    // while applying undo/redo snapshots, do not create history
    mutatorFn();
    return;
  }

  const before = deepClone(state.project);
  const beforeSig = projectSignature(before);

  mutatorFn();

  const afterSig = projectSignature(state.project);
  if(afterSig !== beforeSig){
    historyCommitBeforeSnapshot(before);
  }

  upsertProject(state.project);
}
/***********************
HORSE RUNNER (BPM-synced)
- Runs across screen once per BAR (every 8 eighth-notes)
- Alternates direction each bar
- Triggers for: drums, instrument, MP3 sync
***********************/
state.horseDir = 1;        // 1 = right, -1 = left
state.lastHorseBar = -1;   // prevents double-fires

function stopHorse(){
  if(!el.horseRight || !el.horseLeft) return;
  [el.horseRight, el.horseLeft].forEach(img => {
    try{
      img.style.display = "none";
      img.classList.remove("horseRunRight","horseRunLeft");
      img.style.animationDuration = "";
      img.style.animation = "none";
      // force reset
      void img.offsetHeight;
      img.style.animation = "";
    }catch{}
  });
  const parked = document.getElementById("horseParked");
if(parked) parked.style.visibility = "visible";
}

function horseShouldRun(){
  // Run horse when ANY time-based playback is happening:
  // drums, instrument, mp3 sync, OR autoscroll-only
  return !!(state.autoScrollOn || state.drumsOn || state.instrumentOn || state.audioSyncOn);
}

function triggerHorseRun(){
  if(!horseShouldRun()) return;

  const parked = document.getElementById("horseParked");
  if(parked) parked.style.visibility = "hidden";

  if(!el.horseRight || !el.horseLeft) return;

  const bpm = clamp(state.bpm || 95, 40, 240);
  const barMs = Math.round((240000 / bpm)); // 4 beats per bar

  // alternate direction each bar
  state.horseDir = (state.horseDir === 1) ? -1 : 1;

  const img = (state.horseDir === 1) ? el.horseRight : el.horseLeft;
  const cls = (state.horseDir === 1) ? "horseRunRight" : "horseRunLeft";

  // hide the other one
  const other = (img === el.horseRight) ? el.horseLeft : el.horseRight;
  try{
    other.style.display = "none";
    other.classList.remove("horseRunRight","horseRunLeft");
    other.style.animationDuration = "";
  }catch{}

  // restart animation cleanly
  try{
    img.style.display = "block";
    img.classList.remove("horseRunRight","horseRunLeft");
    img.style.animationDuration = "0ms";
    img.style.animation = "none";
    void img.offsetHeight; // reflow
    img.style.animation = "";
    img.style.animationDuration = barMs + "ms";
    img.classList.add(cls);

    img.onanimationend = () => {
      try{
        img.style.display = "none";
        img.classList.remove("horseRunRight","horseRunLeft");
        img.style.animationDuration = "";
      }catch{}
    };
  }catch{}
}

/***********************
Tick UI (stable + can tick all visible cards)
***********************/
function clearTick(){
  (state.lastTickEls || []).forEach(elm => {
    try{
      elm.classList.remove("tick");
      elm.classList.remove("tickFlash");
    }catch{}
  });
  state.lastTickEls = [];
  if(state._tickFlashTimers){
    state._tickFlashTimers.forEach(t => { try{ clearTimeout(t); }catch{} });
  }
  state._tickFlashTimers = [];
}

// During MP3 sync: only show tick when AutoScroll is ON
function shouldTickRun(){
  if(state.autoScrollPaused) return false;
  if(state.audioSyncOn) return true; // ✅ show tick during MP3 sync too
  return !!(state.drumsOn || state.instrumentOn || state.autoScrollOn);
}


function uiTick8(){
  if(state.autoScrollPaused){
    return Number(state.autoScrollPausedUiTick8) || 0;
  }

  // When AutoScroll is turned ON mid-playback, we want the UI to start at beat 1
  // without touching the underlying playback clock.
  if(state.autoScrollOn){
    const off = Number(state.autoScrollTickOffset) || 0;
    return state.tick8 - off;
  }
  return state.tick8;
}

function applyTick(){
  if(!el.sheetBody) return;
  if(!shouldTickRun()) return;

  // ✅ Full Song View BSP-style highlight
  if(state.currentSection === "Full"){
    try{ applyFullPerfTick(); }catch(e){ console.error(e); }
    return;
  }

  const t8 = uiTick8();
  const nIdx = ((t8 % 8) + 8) % 8;
  const bIdx = Math.floor(nIdx / 2);

  const touched = [];

  // ✅ Always guarantee at least 1 card to tick
  let cards = [];
  if(state.autoScrollOn){
    const one = getPlaybackCard() || getCardAtPlayLine() || getNearestVisibleCard();
    if(one) cards = [one];
  }
  if(!cards.length){
    cards = getVisibleCards();
  }
  if(!cards.length){
    const all = getCards();
    if(all.length) cards = [all[0]];
  }

  // Flash helper (Beat Sheet Pro style: yellow pop inside the box)
  function pulse(elm){
    try{
      // re-trigger the CSS animation every tick
      elm.classList.remove("tickFlash");
      // force reflow so the animation restarts
      void elm.offsetWidth;
      elm.classList.add("tickFlash");

      const timers = state._tickFlashTimers || (state._tickFlashTimers = []);
      timers.push(setTimeout(() => {
        try{ elm.classList.remove("tickFlash"); }catch{}
      }, 140));
    }catch{}
  }

  for(const card of cards){
    const notes = card.querySelectorAll(".noteCell");
    const beats = card.querySelectorAll(".beatCell");

    if(notes && notes[nIdx]){
      notes[nIdx].classList.add("tick");
      pulse(notes[nIdx]);
      touched.push(notes[nIdx]);
    }
    if(beats && beats[bIdx]){
      beats[bIdx].classList.add("tick");
      pulse(beats[bIdx]);
      touched.push(beats[bIdx]);
    }
  }

  state.lastTickEls = touched;
}

// ===============================
// Full Song View (BSP-style) AutoScroll + highlight
// - Renders 4 quadrant boxes per lyric line (manual “/” overrides AutoSplit)
// - Highlights & flashes the active quadrant on each beat
// - Advances to next line every 4 beats and scrolls it into view
// ===============================
function clearFullPerfTick(){
  (state.fullPerfLastEls || []).forEach(elm => {
    try{ elm.classList.remove("tick","tickFlash","fullPerfActive"); }catch{}
  });
  state.fullPerfLastEls = [];
}

// Dedicated animation-frame driver for Full Song View performance mode.
// Guarantees highlight + autoscroll even when the main beat clock isn't running
// (e.g. MP3 sync loaded/paused, or silent practice with AutoScroll only).
function startFullPerfDriver(){
  try{
    if(state._fullPerfRaf) return;
    const step = () => {
      state._fullPerfRaf = requestAnimationFrame(step);
      if(!state.autoScrollOn || !state.fullPerfMode) return;
      try{ applyFullPerfTick(); }catch(e){ console.error(e); }
    };
    state._fullPerfRaf = requestAnimationFrame(step);
  }catch{}
}

function stopFullPerfDriver(){
  try{
    if(state._fullPerfRaf){
      cancelAnimationFrame(state._fullPerfRaf);
      state._fullPerfRaf = null;
    }
  }catch{}
}

function getFullPerfScrollHost(){
  // CRP integrated mode uses the browser page itself as the ONLY vertical scroller.
  if(document.documentElement.classList.contains('crp-integrated')) return document.scrollingElement || document.documentElement;
  return el?.sheetBody || document.getElementById("sheetBody") || document.scrollingElement || document.documentElement;
}

// Bottom edge (viewport px) of the pinned Full Song View header; lines under it are not "in view".
function fullStickyHeaderBottom(){
  const h = document.querySelector(".sheetHeader.srpStickyFull");
  if(!h) return 0;
  const r = h.getBoundingClientRect();
  return r.height ? Math.max(0, Math.min(window.innerHeight, Math.round(r.bottom))) : 0;
}

// Full Song View editor: the first lyric line (as the AutoScroll rows count them) whose top is at or
// below the pinned header, from the anchors the syllable overlay places on every such line.
function editorStartLineFromViewport(){
  const anchors = Array.from(document.querySelectorAll(".fullLineAnchor"));
  if(!anchors.length) return null;
  const topEdge = fullStickyHeaderBottom() + 4;
  let ord = anchors.findIndex(a => a.getBoundingClientRect().top >= topEdge);
  if(ord < 0) ord = anchors.length - 1;
  return { ord, total: anchors.length };
}

// Page scroll position at which the Full Song View header reaches the top of the screen and stays pinned
// there (its resting place is the top of #sheetBody, which it leads). 0 when there is no pinned header.
function fullHeaderPinScrollY(){
  const h = document.querySelector(".sheetHeader.srpStickyFull");
  const parent = h?.parentElement;
  if(!h || !parent) return 0;
  const pcs = getComputedStyle(parent), hcs = getComputedStyle(h);
  const y = parent.getBoundingClientRect().top + (window.scrollY || document.documentElement.scrollTop || 0)
    + (parseFloat(pcs.paddingTop) || 0) + (parseFloat(pcs.borderTopWidth) || 0) + (parseFloat(hcs.marginTop) || 0);
  return Math.max(0, Math.round(y));
}

// Put an AutoScroll row just below the header, with the header pinned at the top of the screen
// (no animation: this is where AutoScroll starts).
function placeFullPerfRowAtTop(rowEl){
  if(!rowEl) return;
  const host = getFullPerfScrollHost();
  const integrated = document.documentElement.classList.contains("crp-integrated");
  const gap = 10;
  if(integrated){
    const headerH = Math.round(document.querySelector(".sheetHeader.srpStickyFull")?.getBoundingClientRect().height || 0);
    const rowDocTop = (window.scrollY || document.documentElement.scrollTop || 0) + rowEl.getBoundingClientRect().top;
    window.scrollTo(0, Math.max(fullHeaderPinScrollY(), Math.round(rowDocTop - headerH - gap)));
  }else if(host){
    const top = host.scrollTop + rowEl.getBoundingClientRect().top - (host.getBoundingClientRect().top + gap);
    host.scrollTop = Math.max(0, Math.round(top));
  }
}

function findFirstVisibleFullPerfLineIndex(){
  const host = getFullPerfScrollHost();
  const items = Array.isArray(state.fullPerfItems) ? state.fullPerfItems : [];
  if(!host || !items.length) return 0;

  // We want the line that is actually at the TOP of what the user can read.
  // If the very top row is partially clipped, start on the NEXT row (BSP feel).
  const integrated = document.documentElement.classList.contains('crp-integrated');
  const hostRect = integrated
    ? {top:0,bottom:window.innerHeight,left:0,right:window.innerWidth,height:window.innerHeight,width:window.innerWidth}
    : host.getBoundingClientRect();
  const pageTop = integrated ? (window.scrollY || document.documentElement.scrollTop || 0) : host.scrollTop;
  const viewBottomScroll = pageTop + (integrated ? window.innerHeight : (host.clientHeight || (hostRect.bottom - hostRect.top) || 0));
  // Lines under the pinned Full Song View header are not in view.
  const viewTopScroll = pageTop + (integrated ? fullStickyHeaderBottom() : 0);

  const pad = 6; // small tolerance so we don't pick a barely-visible previous line

  const rowTopInHost = (rowEl) => {
    const r = rowEl.getBoundingClientRect();
    return (r.top - hostRect.top) + viewTopScroll;
  };

  for(let i=0;i<items.length;i++){
    const row = items[i]?.rowEl;
    if(!row) continue;

    const top = rowTopInHost(row);
    const h = row.offsetHeight || row.getBoundingClientRect().height || 0;
    const bottom = top + h;

    // completely above viewport
    if(bottom <= viewTopScroll + pad) continue;
    // completely below viewport
    if(top >= viewBottomScroll - pad) return i;

    // Row intersects the top edge (partially clipped) — start on the next row.
    if(top < viewTopScroll + pad && bottom > viewTopScroll + pad){
      return Math.min(i + 1, items.length - 1);
    }

    // First fully-visible (or nearly fully-visible) row.
    if(top >= viewTopScroll + pad){
      return i;
    }

    // Fallback: if we got here, it’s visible and not clipped.
    return i;
  }

  

  return 0;
}

function findStartFullPerfLineIndexFromViewport(){
  const host = getFullPerfScrollHost();
  const items = Array.isArray(state.fullPerfItems) ? state.fullPerfItems : [];
  if(!host || !items.length) return 0;

  // Use elementFromPoint inside the scroll host to pick the row the user is ACTUALLY seeing at the top.
  // This avoids "starting one line above" caused by tiny visible slivers / smooth-scroll jitter.
  const hr = host.getBoundingClientRect();

  // Pick a point a bit below the top of the visible area (and away from edges).
  // NOTE: host is below fixed headers; hr.top is already viewport-correct.
  const x = clamp(Math.round(hr.left + Math.min(40, (hr.width||1)/4)), 0, window.innerWidth - 1);
  // (integrated: the page scrolls, so sample just below the pinned header instead)
  const integratedView = document.documentElement.classList.contains("crp-integrated");
  const y = clamp(Math.round((integratedView ? fullStickyHeaderBottom() : hr.top) + 14), 0, window.innerHeight - 1);

  let el = document.elementFromPoint(x, y);
  if(el){
    // walk up to row
    while(el && el !== document.body){
      if(el.classList && el.classList.contains("fullPerfRow")) break;
      el = el.parentElement;
    }
    if(el && el.classList && el.classList.contains("fullPerfRow")){
      const idx = items.findIndex(it => it && it.rowEl === el);
      if(idx >= 0) return idx;
    }
  }

  // Fallback to rect-based scan
  return findFirstVisibleFullPerfLineIndex();
}

function scrollFullPerfRowIntoView(rowEl){
  const host = getFullPerfScrollHost();
  if(!host || !rowEl) return;

  try{
    const integrated = document.documentElement.classList.contains("crp-integrated");
    const hr = integrated
      ? {top:0,bottom:window.innerHeight,left:0,right:window.innerWidth,height:window.innerHeight,width:window.innerWidth}
      : host.getBoundingClientRect();
    const r  = rowEl.getBoundingClientRect();

    // Keep a safe margin so the highlighted text is never clipped
    // (especially in landscape).
    const marginTop = integrated ? Math.max(72, getHeaderBottomY()+12, fullStickyHeaderBottom()+12) : 80;
    const marginBot = 120;

    let delta = 0;
    if(r.top < hr.top + marginTop){
      delta = (r.top - (hr.top + marginTop));
    }else if(r.bottom > hr.bottom - marginBot){
      delta = (r.bottom - (hr.bottom - marginBot));
    }

    if(Math.abs(delta) > 2){
      state.fullPerfProgramScrollUntil = Date.now() + 700;
      if(integrated){
        // Never above the point where the Full Song View header is pinned: it stays at the top during AutoScroll.
        const top=Math.max(fullHeaderPinScrollY(),(window.scrollY||document.documentElement.scrollTop||0)+delta);
        const se=document.scrollingElement||document.documentElement;
        state.fullPerfProgramScrollTarget={top:Math.min(top,Math.max(0,(se.scrollHeight||0)-window.innerHeight)),until:state.fullPerfProgramScrollUntil};
        window.scrollTo({top,behavior:"smooth"});
      }else{
        const top=Math.max(0, host.scrollTop + delta);
        state.fullPerfProgramScrollTarget={top:Math.min(top,Math.max(0,(host.scrollHeight||0)-(host.clientHeight||0))),until:state.fullPerfProgramScrollUntil};
        host.scrollTo({ top, behavior: "smooth" });
      }
    }
  }catch{
    try{ rowEl.scrollIntoView({ block:"center", behavior:"smooth" }); }catch{}
  }
}

function clearFullPerfQueuedLine(){
  state.fullPerfQueuedLine = null;
  document.querySelectorAll(".fullPerfRow.fullPerfQueued").forEach(r => r.classList.remove("fullPerfQueued"));
}

// Tap a line while AutoScroll is on to carry on from it: paused -> it is where Resume starts; running with
// music -> it starts on the next bar (marked until then); running silently -> it starts now, on beat 1.
function chooseFullPerfLine(i){
  if(!state.autoScrollOn || !state.fullPerfMode || state.fullPerfInitPending) return;
  const items = Array.isArray(state.fullPerfItems) ? state.fullPerfItems : [];
  const item = items[i];
  if(!item) return;
  clearFullPerfQueuedLine();
  if(state.autoScrollPaused){
    state.fullPerfLineIndex = i;
    clearFullPerfTick();
    const box = item.boxes?.[0];
    item.rowEl?.classList.add("fullPerfActive");
    box?.classList.add("tick");
    state.fullPerfLastEls = [box, item.rowEl].filter(Boolean);
    state.autoScrollPausedViewTop = fullPerfViewTop();
    return;
  }
  let linkedPlaying = false;
  try{ linkedPlaying = !!(window.__SRP_LINKED_PLAYING || getLinkedPlaybackTiming()?.playing); }catch{}
  if(linkedPlaying || state.instrumentOn || state.drumsOn || state.audioSyncOn){
    if(i === state.fullPerfLineIndex) return;
    state.fullPerfQueuedLine = i;
    item.rowEl?.classList.add("fullPerfQueued");
    return;
  }
  state.fullPerfLineIndex = i;
  clearFullPerfTick();
  state.fullPerfClockStartMs = performance.now();
  state.fullPerfLastBeat4 = -1;
  try{ applyFullPerfTick(); }catch{}
}

function advanceFullPerfLine(){
  const items = Array.isArray(state.fullPerfItems) ? state.fullPerfItems : [];
  if(!items.length){ state.fullPerfLineIndex = 0; return; }
  state.fullPerfLineIndex = (Number(state.fullPerfLineIndex)||0) + 1;
  if(state.fullPerfLineIndex >= items.length) state.fullPerfLineIndex = 0;
}

function applyFullPerfTick(){
  if(!state.autoScrollOn) return;
  if(state.autoScrollPaused) return;
  if(!state.fullPerfMode) return;
  if(state.fullPerfInitPending) return;

  const items = Array.isArray(state.fullPerfItems) ? state.fullPerfItems : [];
  if(!items.length) return;

  // ✅ BSP-style: use a dedicated time-based quarter-note clock in Full Perf mode.
  // This prevents quadrant skips if the UI tick timer lags/drops frames, and guarantees
  // AutoScroll always starts at beat 1 (quadrant 1) of the starting line.
  const bpm = clamp(Number(state.bpm)||95, 40, 260);
  const beatMs = Math.round((60 / bpm) * 1000);

  if(!state.fullPerfClockStartMs || state.fullPerfBeatMs !== beatMs){
    state.fullPerfClockStartMs = performance.now();
    state.fullPerfBeatMs = beatMs;
    state.fullPerfLastBeat4 = -1;
  }

  const elapsed = Math.max(0, performance.now() - state.fullPerfClockStartMs);
  const beat4 = Math.floor(elapsed / beatMs) % 4;

  const prevBeat4 = state.fullPerfLastBeat4;
  if(beat4 === prevBeat4) return;
  state.fullPerfLastBeat4 = beat4;

  // Initialize line index from current scroll position when turning on
  if(!Number.isFinite(state.fullPerfLineIndex) || state.fullPerfLineIndex < 0 || state.fullPerfLineIndex >= items.length){
    state.fullPerfLineIndex = findFirstVisibleFullPerfLineIndex();
  }

  // New line every 4 beats (when beat cycles back to 0)
  if(beat4 === 0 && prevBeat4 !== -1){
    if(Number.isInteger(state.fullPerfQueuedLine) && items[state.fullPerfQueuedLine]){
      // A line tapped while music plays starts on the next bar.
      state.fullPerfLineIndex = state.fullPerfQueuedLine;
      clearFullPerfQueuedLine();
    }else if(state.fullPerfLastEls && state.fullPerfLastEls.length){
      // Only advance if we already highlighted something previously
      // (prevents skipping first line on engage)
      advanceFullPerfLine();
    }
  }

  const item = items[state.fullPerfLineIndex];
  if(!item || !item.boxes || item.boxes.length < 4) return;

  // Clear previous tick visuals
  clearFullPerfTick();

  const row = item.rowEl;
  const box = item.boxes[beat4];
  if(row) row.classList.add("fullPerfActive");
  if(box){
    box.classList.add("tick");

    // ✅ 16th-note style flash (4 pulses per beat)
    // We only have an 8th-note clock, so we simulate 16ths with a CSS animation
    // whose duration matches ONE quarter note.
    const beatSec = 60 / bpm;
    try{ box.style.setProperty("--beatSec", beatSec + "s"); }catch{}

    // restart flash
    box.classList.remove("tickFlash", "tickFlash16");
    void box.offsetWidth;
    box.classList.add("tickFlash16");

    try{
      clearTimeout(state._fullPerfFlashTimer);
      state._fullPerfFlashTimer = setTimeout(()=>{
        try{ box.classList.remove("tickFlash16"); }catch{}
      }, Math.round(beatSec*1000));
    }catch{}

    state.fullPerfLastEls = [box, row].filter(Boolean);
  }

  // Keep the active line visible
  if(beat4 === 0) scrollFullPerfRowIntoView(row);

  // After we render the very first visual beat, return to normal clock-driven beats.
  if(state.fullPerfFirstBeat) state.fullPerfFirstBeat = false;
}

/***********************
Audio (routed through master bus)
***********************/
function liveMonitorStressActive(){
  return !!(state.isRecording || (state.drumsOn && state.instrumentOn) || state.audioSyncOn);
}

function thinChordFreqsForLive(freqs, maxVoices=4){
  const arr = Array.isArray(freqs) ? freqs.slice() : [];
  if(arr.length <= maxVoices) return arr;
  const out = [];
  const picks = [0, 1, arr.length - 2, arr.length - 1];
  for(const idx of picks){
    const f = arr[idx];
    if(Number.isFinite(f) && !out.includes(f)) out.push(f);
    if(out.length >= maxVoices) break;
  }
  if(out.length < maxVoices){
    for(const f of arr){
      if(Number.isFinite(f) && !out.includes(f)) out.push(f);
      if(out.length >= maxVoices) break;
    }
  }
  return out;
}

function ensureCtx(){
  if(!state.ctx){
    state.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint:"playback" }); // larger buffers: no crackling on Android

    // safer master levels (prevents harsh “screech” perception on phones)
    state.masterGain = state.ctx.createGain();
    state.masterGain.gain.value = 0.58;

    state.masterComp = state.ctx.createDynamicsCompressor();
    state.masterComp.threshold.value = -26;
    state.masterComp.knee.value = 18;
    state.masterComp.ratio.value = 4.2;
    state.masterComp.attack.value = 0.004;
    state.masterComp.release.value = 0.12;

    // safety limiter (hard stop)
    state.masterLimiter = state.ctx.createDynamicsCompressor();
    state.masterLimiter.threshold.value = -14;
    state.masterLimiter.knee.value = 0;
    state.masterLimiter.ratio.value = 20;
    state.masterLimiter.attack.value = 0.002;
    state.masterLimiter.release.value = 0.09;

    state.masterPost = state.ctx.createGain();
    state.masterPost.gain.value = 1.0;

    state.masterGain.connect(state.masterComp);
    state.masterComp.connect(state.masterLimiter);
    state.masterLimiter.connect(state.masterPost);
    state.masterPost.connect(state.ctx.destination);
  }

  if(state.ctx.state === "suspended"){
    state.ctx.resume().catch(()=>{});
  }
  return state.ctx;
}

function getOutNode(){
  ensureCtx();
  return state.masterGain || state.ctx.destination;
}

function safeDisconnect(node){
  try{ node.disconnect(); }catch{}
}

function scheduleCleanup(nodes, ms){
  setTimeout(() => {
    (nodes || []).forEach(n => safeDisconnect(n));
  }, Math.max(60, ms|0));
}

/***********************
REALISTIC DRUM SYNTH (NO SAMPLES)
- richer synthesized kit
- kick / snare / rim / hats / open hats / shaker / toms
- subtle humanization + more natural motion
***********************/

function makeNoiseBuffer(ctx, lenSec=0.08){
  const frames = Math.max(256, Math.floor(ctx.sampleRate * Math.max(0.01, lenSec)));
  const buf = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for(let i=0;i<frames;i++) data[i] = (Math.random()*2 - 1);
  return buf;
}

function drumBus(){
  const ctx = ensureCtx();
  if(state._drumBus) return state._drumBus;

  const input = ctx.createGain();
  input.gain.value = 0.72;

  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 26;

  const lowShelf = ctx.createBiquadFilter();
  lowShelf.type = "lowshelf";
  lowShelf.frequency.value = 95;
  lowShelf.gain.value = 2.6;

  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 3200;
  presence.Q.value = 0.8;
  presence.gain.value = 1.6;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.knee.value = 16;
  comp.ratio.value = 3.8;
  comp.attack.value = 0.003;
  comp.release.value = 0.12;

  const out = ctx.createGain();
  out.gain.value = 0.72;

  input.connect(hp);
  hp.connect(lowShelf);
  lowShelf.connect(presence);
  presence.connect(comp);
  comp.connect(out);
  out.connect(getOutNode());

  state._drumBus = { in: input, nodes:[input,hp,lowShelf,presence,comp,out] };
  return state._drumBus;
}

function drumKick(vel=1){
  const ctx = ensureCtx();
  const t0 = ctx.currentTime;
  const v = clamp(vel, 0.15, 1.0);

  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.exponentialRampToValueAtTime(0.98 * v, t0 + 0.003);
  out.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);

  const sub = ctx.createOscillator();
  sub.type = "sine";
  sub.frequency.setValueAtTime(150, t0);
  sub.frequency.exponentialRampToValueAtTime(54, t0 + 0.06);
  sub.frequency.exponentialRampToValueAtTime(43, t0 + 0.20);

  const punch = ctx.createOscillator();
  punch.type = "triangle";
  punch.frequency.setValueAtTime(110, t0);
  punch.frequency.exponentialRampToValueAtTime(68, t0 + 0.05);

  const punchG = ctx.createGain();
  punchG.gain.setValueAtTime(0.0001, t0);
  punchG.gain.exponentialRampToValueAtTime(0.22 * v, t0 + 0.002);
  punchG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);

  const clickSrc = ctx.createBufferSource();
  clickSrc.buffer = makeNoiseBuffer(ctx, 0.012);

  const clickHP = ctx.createBiquadFilter();
  clickHP.type = "highpass";
  clickHP.frequency.value = 1900;

  const clickLP = ctx.createBiquadFilter();
  clickLP.type = "lowpass";
  clickLP.frequency.value = 7500;

  const clickG = ctx.createGain();
  clickG.gain.setValueAtTime(0.0001, t0);
  clickG.gain.exponentialRampToValueAtTime(0.18 * v, t0 + 0.0012);
  clickG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.016);

  const body = ctx.createBiquadFilter();
  body.type = "peaking";
  body.frequency.value = 82;
  body.Q.value = 0.85;
  body.gain.value = 3.8;

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 1200;
  lp.Q.value = 0.7;

  sub.connect(out);
  punch.connect(punchG);
  punchG.connect(out);
  clickSrc.connect(clickHP);
  clickHP.connect(clickLP);
  clickLP.connect(clickG);
  clickG.connect(out);
  out.connect(body);
  body.connect(lp);
  lp.connect(drumBus().in);

  sub.start(t0); sub.stop(t0 + 0.28);
  punch.start(t0); punch.stop(t0 + 0.10);
  clickSrc.start(t0); clickSrc.stop(t0 + 0.02);

  scheduleCleanup([out,sub,punch,punchG,clickSrc,clickHP,clickLP,clickG,body,lp], 420);
}

function drumSnare(vel=1){
  const ctx = ensureCtx();
  const t0 = ctx.currentTime;
  const v = clamp(vel, 0.15, 1.0);

  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.exponentialRampToValueAtTime(0.62 * v, t0 + 0.002);
  out.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);

  const noise = ctx.createBufferSource();
  noise.buffer = makeNoiseBuffer(ctx, 0.13);

  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 950;

  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 2150;
  bp.Q.value = 0.95;

  const noiseG = ctx.createGain();
  noiseG.gain.setValueAtTime(0.0001, t0);
  noiseG.gain.exponentialRampToValueAtTime(0.72 * v, t0 + 0.002);
  noiseG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);

  const body = ctx.createOscillator();
  body.type = "triangle";
  body.frequency.setValueAtTime(205, t0);
  body.frequency.exponentialRampToValueAtTime(168, t0 + 0.07);

  const bodyG = ctx.createGain();
  bodyG.gain.setValueAtTime(0.0001, t0);
  bodyG.gain.exponentialRampToValueAtTime(0.20 * v, t0 + 0.002);
  bodyG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);

  const snap = ctx.createOscillator();
  snap.type = "sine";
  snap.frequency.setValueAtTime(320, t0);
  snap.frequency.exponentialRampToValueAtTime(220, t0 + 0.04);

  const snapG = ctx.createGain();
  snapG.gain.setValueAtTime(0.0001, t0);
  snapG.gain.exponentialRampToValueAtTime(0.08 * v, t0 + 0.001);
  snapG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);

  const bright = ctx.createBiquadFilter();
  bright.type = "peaking";
  bright.frequency.value = 3600;
  bright.Q.value = 0.9;
  bright.gain.value = 3.0;

  noise.connect(hp);
  hp.connect(bp);
  bp.connect(noiseG);
  noiseG.connect(out);

  body.connect(bodyG);
  bodyG.connect(out);

  snap.connect(snapG);
  snapG.connect(out);

  out.connect(bright);
  bright.connect(drumBus().in);

  noise.start(t0); noise.stop(t0 + 0.15);
  body.start(t0); body.stop(t0 + 0.13);
  snap.start(t0); snap.stop(t0 + 0.055);

  scheduleCleanup([out,noise,hp,bp,noiseG,body,bodyG,snap,snapG,bright], 520);
}

function drumRim(vel=1){
  const ctx = ensureCtx();
  const t0 = ctx.currentTime;
  const v = clamp(vel, 0.12, 1.0);

  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.exponentialRampToValueAtTime(0.28 * v, t0 + 0.001);
  out.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);

  const osc1 = ctx.createOscillator();
  osc1.type = "square";
  osc1.frequency.setValueAtTime(1720, t0);

  const osc2 = ctx.createOscillator();
  osc2.type = "triangle";
  osc2.frequency.setValueAtTime(1240, t0);

  const g2 = ctx.createGain();
  g2.gain.value = 0.45;

  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 850;

  osc1.connect(out);
  osc2.connect(g2);
  g2.connect(out);
  out.connect(hp);
  hp.connect(drumBus().in);

  osc1.start(t0); osc1.stop(t0 + 0.06);
  osc2.start(t0); osc2.stop(t0 + 0.05);

  scheduleCleanup([out,osc1,osc2,g2,hp], 160);
}

function drumHatClosed(vel=1){
  const ctx = ensureCtx();
  const t0 = ctx.currentTime;
  const v = clamp(vel, 0.10, 1.0);

  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.exponentialRampToValueAtTime(0.20 * v, t0 + 0.0015);
  out.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);

  const noise = ctx.createBufferSource();
  noise.buffer = makeNoiseBuffer(ctx, 0.05);

  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 6200;

  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 8600;
  bp.Q.value = 1.0;

  const metalMix = ctx.createGain();
  metalMix.gain.value = 0.035 * v;
  const freqs = [4300, 7100, 9600];
  const oscs = [];
  for(const f of freqs){
    const o = ctx.createOscillator();
    o.type = "square";
    o.frequency.setValueAtTime(f * (1 + (Math.random()*2-1)*0.004), t0);
    o.connect(metalMix);
    o.start(t0);
    o.stop(t0 + 0.052);
    oscs.push(o);
  }

  const noiseG = ctx.createGain();
  noiseG.gain.setValueAtTime(0.0001, t0);
  noiseG.gain.exponentialRampToValueAtTime(0.18 * v, t0 + 0.0015);
  noiseG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);

  noise.connect(hp);
  hp.connect(bp);
  bp.connect(noiseG);
  noiseG.connect(out);
  metalMix.connect(out);
  out.connect(drumBus().in);

  noise.start(t0);
  noise.stop(t0 + 0.055);

  scheduleCleanup([out,noise,hp,bp,noiseG,metalMix,...oscs], 180);
}

function drumHatOpen(vel=1){
  const ctx = ensureCtx();
  const t0 = ctx.currentTime;
  const v = clamp(vel, 0.10, 1.0);

  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.exponentialRampToValueAtTime(0.18 * v, t0 + 0.002);
  out.gain.exponentialRampToValueAtTime(0.09 * v, t0 + 0.05);
  out.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);

  const noise = ctx.createBufferSource();
  noise.buffer = makeNoiseBuffer(ctx, 0.28);

  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 5200;

  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 7600;
  bp.Q.value = 0.8;

  const shimmer = ctx.createBiquadFilter();
  shimmer.type = "peaking";
  shimmer.frequency.value = 9800;
  shimmer.Q.value = 0.9;
  shimmer.gain.value = 2.0;

  const metalMix = ctx.createGain();
  metalMix.gain.value = 0.03 * v;
  const freqs = [3950, 6800, 9600];
  const oscs = [];
  for(const f of freqs){
    const o = ctx.createOscillator();
    o.type = "square";
    o.frequency.setValueAtTime(f * (1 + (Math.random()*2-1)*0.004), t0);
    o.connect(metalMix);
    o.start(t0);
    o.stop(t0 + 0.22);
    oscs.push(o);
  }

  noise.connect(hp);
  hp.connect(bp);
  bp.connect(out);
  metalMix.connect(out);
  out.connect(shimmer);
  shimmer.connect(drumBus().in);

  noise.start(t0);
  noise.stop(t0 + 0.28);

  scheduleCleanup([out,noise,hp,bp,shimmer,metalMix,...oscs], 420);
}

function drumShaker(vel=1){
  const ctx = ensureCtx();
  const t0 = ctx.currentTime;
  const v = clamp(vel, 0.08, 1.0);

  const src = ctx.createBufferSource();
  src.buffer = makeNoiseBuffer(ctx, 0.065);

  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 4500;

  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 7200;
  bp.Q.value = 0.8;

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.12 * v, t0 + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);

  src.connect(hp);
  hp.connect(bp);
  bp.connect(g);
  g.connect(drumBus().in);

  src.start(t0);
  src.stop(t0 + 0.07);

  scheduleCleanup([src,hp,bp,g], 140);
}

function drumTom(freq=140, vel=1, decay=0.22){
  const ctx = ensureCtx();
  const t0 = ctx.currentTime;
  const v = clamp(vel, 0.12, 1.0);

  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.exponentialRampToValueAtTime(0.42 * v, t0 + 0.002);
  out.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);

  const body = ctx.createOscillator();
  body.type = "sine";
  body.frequency.setValueAtTime(freq * 1.35, t0);
  body.frequency.exponentialRampToValueAtTime(freq, t0 + 0.06);

  const knock = ctx.createBufferSource();
  knock.buffer = makeNoiseBuffer(ctx, 0.018);

  const knockLP = ctx.createBiquadFilter();
  knockLP.type = "lowpass";
  knockLP.frequency.value = 1700;

  const knockG = ctx.createGain();
  knockG.gain.setValueAtTime(0.0001, t0);
  knockG.gain.exponentialRampToValueAtTime(0.10 * v, t0 + 0.001);
  knockG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.018);

  const tone = ctx.createBiquadFilter();
  tone.type = "peaking";
  tone.frequency.value = Math.max(90, freq);
  tone.Q.value = 0.85;
  tone.gain.value = 2.2;

  body.connect(out);
  knock.connect(knockLP);
  knockLP.connect(knockG);
  knockG.connect(out);
  out.connect(tone);
  tone.connect(drumBus().in);

  body.start(t0); body.stop(t0 + decay + 0.02);
  knock.start(t0); knock.stop(t0 + 0.02);

  scheduleCleanup([out,body,knock,knockLP,knockG,tone], 340);
}

function drumHit(kind, vel=1){
  const v = clamp(vel * (0.90 + Math.random()*0.20), 0.08, 1.0);

  if(kind === "kick") return drumKick(v);
  if(kind === "snare") return drumSnare(v);
  if(kind === "rim") return drumRim(v);
  if(kind === "hat") return drumHatClosed(v);
  if(kind === "openhat") return drumHatOpen(v);
  if(kind === "shaker") return drumShaker(v);
  if(kind === "tomlow") return drumTom(118, v, 0.28);
  if(kind === "tommid") return drumTom(148, v, 0.24);
  if(kind === "tomhi") return drumTom(188, v, 0.20);
}


/***********************
NOTE / CHORD PARSERS/***********************
NOTE / CHORD PARSERS
***********************/
function parseNoteToken(v){
  const s0 = String(v||"").trim();
  if(!s0) return null;

  const s = s0
    .replace(/♯/g, "#")
    .replace(/♭/g, "b")
    .trim();

  const m = s.match(/^([A-Ga-g])\s*([#b])?/);
  if(!m) return null;

  const letter = m[1].toUpperCase();
  const acc = (m[2] || "").toLowerCase();

  const key =
    acc === "#"
      ? (letter + "#")
      : acc === "b"
        ? (letter + "B")
        : letter;

  return { key, letter, acc };
}

const NOTE_TO_PC = {
  "C":0,"C#":1,"DB":1,
  "D":2,"D#":3,"EB":3,
  "E":4,
  "F":5,"F#":6,"GB":6,
  "G":7,"G#":8,"AB":8,
  "A":9,"A#":10,"BB":10,
  "B":11
};
const PC_TO_NAME = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];

function noteToPC(n){
  const p = parseNoteToken(n);
  if(!p) return null;
  return NOTE_TO_PC[p.key] ?? null;
}

/* =========================
   CHORD -> PITCH CLASSES (for key detection)
   - We used to detect key from chord ROOTS only, which biases toward Major
     (e.g. Am,Am,Am => A Maj).
   - This adds chord tones (3rd/5th/7th/etc) so minor keys resolve correctly.
========================= */
function cleanChordToken(tok){
  return String(tok||"")
    .trim()
    .replace(/^[\[\(\{]+/,"").replace(/[\]\)\}]+$/,"")
    .replace(/♯/g,"#").replace(/♭/g,"b")
    .replace(/[\.,;:]+$/,"")
    .replace(/\s+/g,"");
}

function chordQuality(main){
  // main = "Am7", "Cmaj7", "F#m7b5", "E7#9", "Gsus4", "A", etc.
  const s = String(main||"");
  const lower = s.toLowerCase();

  // priority: explicit maj/min words
  if(lower.includes("maj") || /(^|[^a-z])m7a?j/.test(lower)) return "maj";
  if(lower.includes("min")) return "min";

  // diminished / half-diminished
  if(lower.includes("dim") || lower.includes("o") || lower.includes("m7b5") || lower.includes("hdim")) return "dim";

  // augmented
  if(lower.includes("aug") || /(^|[^a-z])\+/.test(lower)) return "aug";

  // suspended
  if(lower.includes("sus2")) return "sus2";
  if(lower.includes("sus4") || lower.includes("sus")) return "sus4";

  // shorthand: "m" after root means minor, but avoid catching "maj" / "M"
  // Examples: Am, F#m7, Bm7b5
  if(/^[A-Ga-g](?:#|b)?m(?!a)/.test(s)) return "min";

  return "maj";
}

function chordTokenToPCs(tok){
  // returns array of {pc, w}
  const t = cleanChordToken(tok);
  if(!t) return [];

  // ignore N.C.
  if(/^n\.?c\.?$/i.test(t)) return [];

  const parts = t.split("/");
  const main = parts[0] || "";
  const bass = parts[1] || "";

  const rootPC = noteToPC(main);
  if(rootPC === null) return [];

  const q = chordQuality(main);

  // default triad intervals
  let third = 4; // maj 3rd
  let fifth = 7; // perfect 5th
  if(q === "min"){ third = 3; fifth = 7; }
  else if(q === "dim"){ third = 3; fifth = 6; }
  else if(q === "aug"){ third = 4; fifth = 8; }
  else if(q === "sus2"){ third = 2; fifth = 7; }
  else if(q === "sus4"){ third = 5; fifth = 7; }

  const out = [];
  const add = (pc, w)=> out.push({ pc: ((pc%12)+12)%12, w });

  // weights (root strongest, then 3rd, etc.)
  add(rootPC, 2.0);
  add(rootPC + third, 1.5);
  add(rootPC + fifth, 1.0);

  const lower = main.toLowerCase();

  // 6ths
  if(/(^|[^0-9])6([^0-9]|$)/.test(lower) && !lower.includes("16")){
    add(rootPC + 9, 0.8);
  }

  // 7ths
  if(lower.includes("maj7") || lower.includes("mmaj7") || lower.includes("m7maj") || lower.includes("m7+")){
    add(rootPC + 11, 1.0);
  }else if(/7/.test(lower)){
    add(rootPC + 10, 1.0);
  }

  // extensions (very light)
  if(/(^|[^0-9])9([^0-9]|$)/.test(lower)) add(rootPC + 14, 0.5);
  if(/11/.test(lower)) add(rootPC + 17, 0.4);
  if(/13/.test(lower)) add(rootPC + 21, 0.35);

  // alterations (override/add)
  if(lower.includes("b9")) add(rootPC + 13, 0.45);
  if(lower.includes("#9")) add(rootPC + 15, 0.45);
  if(lower.includes("b5")) add(rootPC + 6, 0.35);
  if(lower.includes("#5")) add(rootPC + 8, 0.35);
  if(lower.includes("b13")) add(rootPC + 20, 0.25);
  if(lower.includes("#11")) add(rootPC + 18, 0.25);

  // slash bass
  const bassPC = bass ? noteToPC(bass) : null;
  if(bassPC !== null) add(bassPC, 1.2);

  return out;
}

function transposeNoteName(note, semitones){
  const pc = noteToPC(note);
  if(pc === null) return String(note||"").trim();
  const t = ((pc + (semitones|0)) % 12 + 12) % 12;
  return PC_TO_NAME[t];
}

// Transpose a chord's root and, for a slash chord, its bass note (D/F# up 2 = E/G#); the suffix is kept.
function transposeChordName(chord, semis){
  const s0 = String(chord||"").trim();
  if(!s0) return "";
  const s = s0.replace(/♯/g,"#").replace(/♭/g,"b").trim();
  const m = s.match(/^([A-Ga-g])\s*([#b])?(.*)$/);
  if(!m) return s0;
  const root = (m[1].toUpperCase() + (m[2]||""));
  const rest = String(m[3]||"");
  const tRoot = transposeNoteName(root, semis);
  const slash = rest.match(/^(.*)\/\s*([A-Ga-g])\s*([#b])?\s*$/);
  if(slash) return (tRoot + slash[1] + "/" + transposeNoteName(slash[2].toUpperCase() + (slash[3]||""), semis)).trim();
  return (tRoot + rest).trim();
}

// Backwards-compat alias (older code calls transposeChordLabel)
function transposeChordLabel(label, semis){
  return transposeChordName(label, semis);
}

function transposeMaybePositionalChordToken(token, semis){
  const raw = String(token || "");
  if(!raw || !semis) return raw;

  const m = raw.match(/^(\s*[\[\(\{]?)([1-8]?)([A-Ga-g][#b]?[^\s\]\)\}\|,;:]*)([\]\)\}]?\s*)$/);
  if(!m) return raw;

  const lead = m[1] || "";
  const pos = m[2] || "";
  const chord = m[3] || "";
  const trail = m[4] || "";

  if(!parseChordToken(chord)) return raw;
  return `${lead}${pos}${transposeChordName(chord, semis)}${trail}`;
}

function lineLooksMostlyLikeChordsGlobal(line){
  // The shared chord-row check: "Amazing Grace" or "Be still" are lyrics, so capo/transpose and the
  // export leave them alone.
  return isSrpChordRow(line);
}

function transposeChordsInDisplayLine(line, semis){
  const raw = String(line || "");
  if(!raw || !semis) return raw;

  let out = raw.replace(/[\[\(]([^\]\)]+)[\]\)]/g, (m, inner) => {
    const innerText = String(inner || "").trim();
    if(!innerText) return m;

    const posMatch = innerText.match(/^([1-8])(.+)$/);
    const bare = posMatch ? String(posMatch[2] || "") : innerText;
    if(!parseChordToken(bare)) return m;

    const next = posMatch ? `${posMatch[1]}${transposeChordName(bare, semis)}` : transposeChordName(bare, semis);
    return `${m[0]}${next}${m[m.length - 1]}`;
  });

  if(!lineLooksMostlyLikeChordsGlobal(raw)) return out;

  return out.replace(/(^|\s)([^\s|]+)(?=\s|\||$)/g, (m, lead, tok) => {
    const t = transposeMaybePositionalChordToken(tok, semis);
    return `${lead}${t}`;
  });
}

function transposeFullSectionBodyForDisplay(text, semis){
  const s = String(text || "");
  if(!s || !semis) return s;
  return s.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n")
    .map(line => transposeChordsInDisplayLine(line, semis))
    .join("\n");
}



/***********************
CHORD → INTERVALS → MIDIs
Supports: maj, m, dim, aug, sus2/sus4, 6, 6/9, 7, maj7, m7, add9, 9, maj9, m9, 11, m11, 13, maj13, m13,
b5/#5/b9/#9/#11/b13 alterations and alt
Also supports slash bass: D/F#
***********************/
function parseChordToken(raw){
  const s0 = String(raw||"").trim();
  if(!s0) return null;

  const s = s0
    .replace(/♯/g,"#")
    .replace(/♭/g,"b")
    .replace(/\s+/g,"")
    .trim();

  // "C6/9" and "Cm6/9" are one chord, not C6 over a bass note; "C6/9/E" still has E in the bass.
  const parts = s.replace(/6\/9/g, "69").split("/");
  const main = parts[0] || "";
  const bassTok = parts[1] || "";

  const m = main.match(/^([A-Ga-g])([#b]?)(.*)$/);
  if(!m) return null;

  const rootName = (m[1].toUpperCase() + (m[2]||""));
  const rootPC = noteToPC(rootName);
  if(rootPC === null) return null;

  let qual = String(m[3] || "");
  qual = qual
    .replace(/^maj/i,"maj")
    .replace(/^min/i,"m")
    .replace(/^-/,"m")
    .replace(/^M(?=\d)/,"maj")
    .replace(/^Ma(?=\d)/,"maj")
    .replace(/Δ7?/i,"maj7")
    .replace(/ø7?/i,"m7b5")
    .replace(/^alt$/,"7alt");

  const q = qual.toLowerCase();
  const bassPC = bassTok ? noteToPC(bassTok) : null;

  let triad = "maj";
  if(/sus2/i.test(qual)) triad = "sus2";
  else if(/sus4|sus/i.test(qual)) triad = "sus4";
  else if(/m7b5|hdim|ø/i.test(qual)) triad = "dim";
  else if(/dim|°|^o/i.test(qual)) triad = "dim";
  else if(/aug|\+/i.test(qual)) triad = "aug";
  else if(/^m(?!aj)/i.test(qual)) triad = "min";

  let intervals = [];
  if(triad === "maj") intervals = [0,4,7];
  if(triad === "min") intervals = [0,3,7];
  if(triad === "dim") intervals = [0,3,6];
  if(triad === "aug") intervals = [0,4,8];
  if(triad === "sus2") intervals = [0,2,7];
  if(triad === "sus4") intervals = [0,5,7];

  const addIv = (iv) => { if(!intervals.includes(iv)) intervals.push(iv); };
  const removeIv = (ivs) => { intervals = intervals.filter(iv => !ivs.includes(iv)); };

  // 9, 11 and 13 chords carry the 7th too (C13 = C E G Bb D A, Cmaj9 = C E G B D); "add" and 6/9 chords do not.
  const qNoAdd = q.replace(/add\d+|69/g, "");
  const hasExt = /(^|[^#b0-9])(9|11|13)/.test(qNoAdd);
  const hasMaj7 = /maj(7|9|11|13)/.test(q) || /mmaj7/.test(q) || /minmaj7/.test(q);
  const hasDim7 = /dim7|o7|°7/.test(q);
  const hasHalfDim7 = /m7b5|hdim|ø/.test(q);
  const hasAny7 = /7/.test(q) || hasExt;
  const has6 = /(^|[^0-9])6([^0-9]|$)/.test(q) || /69/.test(q);

  if(hasDim7) addIv(9);
  else if(hasMaj7) addIv(11);
  else if(hasHalfDim7 || hasAny7) addIv(10);

  if(has6) addIv(9);

  if(/add2/.test(q)) addIv(2);
  if(/add4/.test(q)) addIv(5);
  if(/add9/.test(q)) addIv(14);
  if(/add11/.test(q)) addIv(17);
  if(/add13/.test(q)) addIv(21);

  if(/(^|[^a-z#])9([^0-9]|$)|maj9|m9|69/.test(q) || (/(^|[^#b0-9])(11|13)/.test(qNoAdd) && !/[#b]9/.test(q))) addIv(14);
  if(/(^|[^#b0-9])11([^0-9]|$)/.test(qNoAdd)) addIv(17);
  if(/(^|[^#b0-9])13([^0-9]|$)/.test(qNoAdd)) addIv(21);
  if(/alt/.test(q)){ removeIv([7]); addIv(13); addIv(15); addIv(20); }

  if(/b9/.test(q)) addIv(13);
  if(/#9/.test(q)) addIv(15);
  if(/b5/.test(q) && triad !== "dim"){
    removeIv([7]);
    addIv(6);
  }
  if(/#5/.test(q) && triad !== "aug"){
    removeIv([7]);
    addIv(8);
  }
  if(/#11/.test(q)) addIv(18);
  if(/b13/.test(q)) addIv(20);

  if(/no3/.test(q)) removeIv([2,3,4,5]);
  if(/no5/.test(q)) removeIv([6,7,8]);

  intervals = Array.from(new Set(intervals)).sort((a,b)=>a-b);

  return {
    raw: s0,
    rootName,
    rootPC,
    bassPC,
    triad,
    intervals
  };
}

function midiToFreq(m){
  return 440 * Math.pow(2, (m - 69)/12);
}

function nearestMidiForPC(pc, targetMidi){
  const want = ((Number(pc) % 12) + 12) % 12;
  const t = Math.round(Number(targetMidi) || 60);

  // Search by pitch class across octaves.
  // The old version only searched +/-4 semitones, which could miss the target
  // pitch class entirely and fall back to the wrong note. Example:
  // target 38 with pc=7 (G) returned 38 (D) instead of 43/31 (G).
  const base = ((t % 12) + 12) % 12;
  const up = (want - base + 12) % 12;
  const down = up - 12;

  const lower = t + down;
  const upper = t + up;

  return (Math.abs(lower - t) <= Math.abs(upper - t)) ? lower : upper;
}

/***********************
Voicing builders
***********************/
function buildPianoVoicing(ch){
  const root = ch.rootPC;
  const ints = Array.isArray(ch?.intervals) ? Array.from(new Set(ch.intervals)).sort((a,b)=>a-b) : [0,4,7];
  const bassPC = (ch.bassPC !== null && ch.bassPC !== undefined) ? ch.bassPC : root;

  const chooseFirst = (choices) => {
    for(const iv of choices){ if(ints.includes(iv)) return iv; }
    return null;
  };

  const bass = nearestMidiForPC(bassPC, 38);
  const thirdLike = chooseFirst([4,3,5,2]);
  const fifthLike = chooseFirst([7,6,8]);
  const seventhLike = chooseFirst([10,11,9]);

  const colors = ints.filter(iv => ![0,2,3,4,5,6,7,8,9,10,11].includes(iv));
  const add2or4 = ints.filter(iv => [2,5].includes(iv));
  const stack = [0];
  if(thirdLike !== null) stack.push(thirdLike);
  if(fifthLike !== null) stack.push(fifthLike);
  if(seventhLike !== null) stack.push(seventhLike);
  for(const iv of add2or4) if(!stack.includes(iv)) stack.push(iv);
  for(const iv of colors) if(!stack.includes(iv)) stack.push(iv);
  stack.push(12);

  if(thirdLike !== null && !stack.includes(thirdLike + 12) && stack.length < 7) stack.push(thirdLike + 12);
  if(colors.length && stack.length < 8){
    const iv = colors[0];
    if(!stack.includes(iv + 12)) stack.push(iv + 12);
  }

  const mids = [];
  let target = 50;
  for(const iv of stack){
    const normIv = ((iv % 12) + 12) % 12;
    const octBoost = Math.floor(iv / 12) * 12;
    let m = nearestMidiForPC((root + normIv) % 12, target + octBoost);

    while(m <= bass + 4) m += 12;
    if(mids.length){
      while(m <= mids[mids.length - 1] + 1) m += 12;
    }
    while(m > 79) m -= 12;
    while(m <= bass + 4) m += 12;
    if(mids.length){
      while(m <= mids[mids.length - 1] + 1) m += 12;
    }

    mids.push(m);
    target = m + 3;
    if(mids.length >= 7) break;
  }

  return Array.from(new Set([bass, ...mids])).sort((a,b)=>a-b);
}

function buildGuitarStrumVoicing(ch){
  const root = ch.rootPC;
  const ints = Array.isArray(ch?.intervals) ? Array.from(new Set(ch.intervals)).sort((a,b)=>a-b) : [0,4,7];
  const bassPC = (ch.bassPC !== null && ch.bassPC !== undefined) ? ch.bassPC : root;

  const chooseFirst = (choices) => {
    for(const iv of choices){ if(ints.includes(iv)) return iv; }
    return null;
  };

  const thirdLike = chooseFirst([4,3,5,2]);
  const fifthLike = chooseFirst([7,6,8]);
  const seventhLike = chooseFirst([10,11,9]);
  const colors = ints.filter(iv => ![0,2,3,4,5,6,7,8,9,10,11].includes(iv));

  const upperIntervals = [];
  if(fifthLike !== null) upperIntervals.push(fifthLike);
  upperIntervals.push(0);
  if(thirdLike !== null) upperIntervals.push(thirdLike);
  if(seventhLike !== null) upperIntervals.push(seventhLike);
  if(colors[0] !== undefined) upperIntervals.push(colors[0]);
  if(fifthLike !== null) upperIntervals.push(fifthLike);
  upperIntervals.push(12);

  const bass = nearestMidiForPC(bassPC, bassPC === root ? 41 : 43);
  const targets = [50, 55, 59, 62, 67, 71];

  const mids = [];
  for(let i=0;i<targets.length && i<upperIntervals.length;i++){
    const iv = upperIntervals[i];
    const pc = (root + (((iv % 12) + 12) % 12)) % 12;
    let m = nearestMidiForPC(pc, targets[i] + (Math.floor(iv / 12) * 12));

    while(m <= bass + 4) m += 12;
    if(mids.length){
      while(m <= mids[mids.length - 1] + 1) m += 12;
    }
    while(m > 79) m -= 12;
    while(mids.length && m <= mids[mids.length - 1] + 1) m += 12;

    mids.push(m);
  }

  return Array.from(new Set([bass, ...mids])).sort((a,b)=>a-b);
}

/***********************
FX helpers
***********************/
function makeSoftRoom(ctx){
  const inG = ctx.createGain();
  const d = ctx.createDelay(0.25);
  d.delayTime.value = 0.085;

  const fb = ctx.createGain();
  fb.gain.value = 0.18;

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 3000;
  lp.Q.value = 0.25;

  inG.connect(d);
  d.connect(lp);
  lp.connect(fb);
  fb.connect(d);

  const wet = ctx.createGain();
  wet.gain.value = 0.28;
  lp.connect(wet);

  return { in: inG, wet, nodes:[inG,d,fb,lp,wet] };
}

function makeCabinet(ctx){
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 105;
  hp.Q.value = 0.7;

  const mid = ctx.createBiquadFilter();
  mid.type = "peaking";
  mid.frequency.value = 1450;
  mid.Q.value = 0.9;
  mid.gain.value = 2.0;

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 4200;
  lp.Q.value = 0.8;

  hp.connect(mid);
  mid.connect(lp);

  return { in: hp, out: lp, nodes:[hp,mid,lp] };
}

function makeWaveshaper(ctx, drive=1.0){
  const sh = ctx.createWaveShaper();
  const n = 2048;
  const curve = new Float32Array(n);
  const k = clamp(drive, 0.2, 6.0);
  for(let i=0;i<n;i++){
    const x = (i/(n-1))*2 - 1;
    curve[i] = Math.tanh(k * x);
  }
  sh.curve = curve;
  sh.oversample = "4x";
  return sh;
}

/***********************
NEW ACOUSTIC STRING (SAFE)
Noise-excited resonator (no feedback), filtered + warm body
***********************/
/***********************
ACOUSTIC STRING (MOBILE-PROOF)
Karplus–Strong pluck: noise burst -> delay+feedback loop -> damping -> body EQ
This is extremely reliable on phones (no “silent acoustic”).
***********************/
/***********************
ACOUSTIC (NO-FEEDBACK, MOBILE-SAFE)
Noise-burst pluck + light pitched tone, shaped by body EQ.
No delay feedback loops anywhere (prevents squeal/whine).
***********************/
function acousticPluckSafe(ctx, freq, durMs, vel=0.9){
  const t0 = ctx.currentTime;
  const dur = Math.max(0.10, durMs / 1000);
  const f = clamp(freq, 70, 1400);
  const v = clamp(vel, 0.15, 1.0);

  // Main envelope
  const env = ctx.createGain();
  const peak = 0.38 * v;

  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
  env.gain.setValueAtTime(peak * 0.78, t0 + 0.045);
  // release
  const rel = clamp(0.22 + dur * 0.50, 0.45, 2.20);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + rel);

  // --- Noise burst (pluck)
  const nLen = 0.012; // 12ms
  const bs = Math.max(256, Math.floor(ctx.sampleRate * nLen));
  const buf = ctx.createBuffer(1, bs, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for(let i=0;i<data.length;i++){
    const fade = 1 - (i / data.length);
    data[i] = (Math.random()*2 - 1) * fade;
  }
  const ns = ctx.createBufferSource();
  ns.buffer = buf;

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.0001, t0);
  nGain.gain.exponentialRampToValueAtTime(0.65 * v, t0 + 0.002);
  nGain.gain.exponentialRampToValueAtTime(0.0001, t0 + nLen);

  // “String” bandpass (focuses the noise into a pitched pluck)
  const bp1 = ctx.createBiquadFilter();
  bp1.type = "bandpass";
  bp1.frequency.setValueAtTime(f, t0);
  bp1.Q.value = 10;

  // A little brightness from a higher band (still safe)
  const bp2 = ctx.createBiquadFilter();
  bp2.type = "bandpass";
  bp2.frequency.setValueAtTime(clamp(f * 2.0, 180, 4200), t0);
  bp2.Q.value = 6;

  const noiseMix = ctx.createGain();
  noiseMix.gain.value = 0.55;

  ns.connect(nGain);
  nGain.connect(bp1);
  nGain.connect(bp2);
  bp1.connect(noiseMix);
  bp2.connect(noiseMix);

  // --- Tiny pitched tone (adds definition, decays fast)
  const o = ctx.createOscillator();
  o.type = "triangle";
  o.frequency.setValueAtTime(f, t0);
  o.detune.value = 0;

  const oGain = ctx.createGain();
  oGain.gain.setValueAtTime(0.0001, t0);
  oGain.gain.exponentialRampToValueAtTime(0.10 * v, t0 + 0.006);
  oGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);

  o.connect(oGain);

  // --- Body shaping (warmth + tame top)
// --- Body shaping (PHONE SPEAKER FRIENDLY)
const hp = ctx.createBiquadFilter();
hp.type = "highpass";
// push up the highpass so tiny speakers don't waste energy on sub lows
hp.frequency.value = 150;
hp.Q.value = 0.7;

// reduce the boomy body bump a bit
const body = ctx.createBiquadFilter();
body.type = "peaking";
body.frequency.value = 260;
body.Q.value = 0.9;
body.gain.value = 0.8; // ✅ less mid boost (helps match electric)

// add presence so it cuts on phone speaker
const presence = ctx.createBiquadFilter();
presence.type = "peaking";
presence.frequency.value = 2400;
presence.Q.value = 0.9;
presence.gain.value = 5.0;

// tame any harshness
const notch = ctx.createBiquadFilter();
notch.type = "notch";
notch.frequency.value = 3200;
notch.Q.value = 2.0;

// let a bit more top through
const lp = ctx.createBiquadFilter();
lp.type = "lowpass";
lp.frequency.value = 6800;
lp.Q.value = 0.7;


  // route: (noiseMix + oGain) -> env -> EQ chain -> lp (returned out)
  const sum = ctx.createGain();
  sum.gain.value = 1.0;

  noiseMix.connect(sum);
  oGain.connect(sum);

  sum.connect(env);
 env.connect(hp);
hp.connect(body);
body.connect(presence);
presence.connect(notch);
notch.connect(lp);
// makeup gain so phone speakers can actually hear it
const makeup = ctx.createGain();
makeup.gain.value = 1.7;
lp.connect(makeup);


  // start/stop
  ns.start(t0);
  ns.stop(t0 + nLen + 0.02);

  o.start(t0);
  o.stop(t0 + dur + rel + 0.10);

 scheduleCleanup([ns,nGain,bp1,bp2,noiseMix,o,oGain,sum,env,hp,body,presence,notch,lp,makeup], (durMs + rel*1000 + 1200));
return { out: makeup, nodes:[ns,nGain,bp1,bp2,noiseMix,o,oGain,sum,env,hp,body,presence,notch,lp,makeup] };

}



/***********************
PIANO NOTE (make "_" ties hold LONGER)
***********************/
function pianoNote(ctx, freq, durMs, vel=0.9){
  // Smooth electric piano with safe/stable pitch for rap/R&B vibe.
  // Built from the proven working app base to avoid freezing.
  const t0 = ctx.currentTime;
  const dur = Math.max(0.12, durMs/1000);
  const f0 = clamp(freq, 40, 2500);
  const v = clamp(vel, 0.2, 1.0);

  // Main tone
  const o1 = ctx.createOscillator();
  o1.type = "sine";
  o1.frequency.value = f0;

  // Tine/body harmonic
  const o2 = ctx.createOscillator();
  o2.type = "triangle";
  o2.frequency.value = f0 * 2;

  const g1 = ctx.createGain();
  const g2 = ctx.createGain();
  g1.gain.value = 0.80;
  g2.gain.value = 0.20;

  const mix = ctx.createGain();

  // Envelope
  const env = ctx.createGain();
  const peak = 0.048 * v;

  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, t0 + 0.010);
  env.gain.setValueAtTime(peak * 0.82, t0 + 0.080);

  const endTime = t0 + dur;
  env.gain.setValueAtTime(peak * 0.70, endTime);

  // keep "_" ties and "..." holds feeling smooth/long
  const tail = clamp(1.20 + dur * 0.75, 1.20, 5.00);
  env.gain.exponentialRampToValueAtTime(0.0001, endTime + tail);

  // Soft key attack
  const nLen = 0.010;
  const bufferSize = Math.max(256, Math.floor(ctx.sampleRate * nLen));
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for(let i=0;i<data.length;i++){
    data[i] = (Math.random()*2 - 1) * (1 - i/data.length) * 0.22;
  }
  const ns = ctx.createBufferSource();
  ns.buffer = buffer;

  const nf = ctx.createBiquadFilter();
  nf.type = "bandpass";
  nf.frequency.value = Math.min(1800, f0 * 3.0);
  nf.Q.value = 0.8;

  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.0001, t0);
  ng.gain.exponentialRampToValueAtTime(0.010 * v, t0 + 0.002);
  ng.gain.exponentialRampToValueAtTime(0.0001, t0 + nLen);

  // Warm shaping
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 75;

  const body = ctx.createBiquadFilter();
  body.type = "peaking";
  body.frequency.value = 420;
  body.Q.value = 0.9;
  body.gain.value = 1.2;

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 3200;
  lp.Q.value = 0.7;

  // Gentle tremolo/chorus vibe without pitch drift
  const trem = ctx.createGain();
  trem.gain.value = 1.0;

  const lfo = ctx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 4.0;

  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.06; // very subtle amplitude movement

  lfo.connect(lfoGain);
  lfoGain.connect(trem.gain);

  o1.connect(g1); g1.connect(mix);
  o2.connect(g2); g2.connect(mix);

  ns.connect(nf); nf.connect(ng); ng.connect(mix);

  mix.connect(hp);
  hp.connect(body);
  body.connect(lp);
  lp.connect(env);
  env.connect(trem);

  // Final output trim so the R&B piano is clearly louder without altering timing or pitch.
  const outTrim = ctx.createGain();
  outTrim.gain.value = 1.40; // +40%
  trem.connect(outTrim);

  o1.start(t0);
  o2.start(t0);
  ns.start(t0);
  lfo.start(t0);

  const stopAt = endTime + tail + 0.12;
  o1.stop(stopAt);
  o2.stop(stopAt);
  ns.stop(t0 + nLen + 0.01);
  lfo.stop(stopAt);

  scheduleCleanup([o1,o2,g1,g2,mix,ns,nf,ng,hp,body,lp,env,trem,outTrim,lfo,lfoGain], (durMs + tail*1000 + 1200));
  return { out: outTrim, nodes:[o1,o2,g1,g2,mix,ns,nf,ng,hp,body,lp,env,trem,outTrim,lfo,lfoGain] };
}
/***********************
MODERN POP KEYS NOTE (for Acoustic instrument)
Distinct from "Piano" instrument: cleaner, brighter, more polished pop keyboard tone.
***********************/
function grandPianoNote(ctx, freq, durMs, vel=0.9){
  // Modern pop keyboard tone for the first instrument:
  // brighter, punchier, and more synth-key-like than the smooth R&B piano.
  const t0 = ctx.currentTime;
  const dur = Math.max(0.10, durMs/1000);
  const f0 = clamp(freq, 55, 2500);
  const v  = clamp(vel, 0.2, 1.0);

  // Layer stack: pulse-ish body + octave glass + a little sub for weight
  const o1 = ctx.createOscillator();
  o1.type = "square";
  o1.frequency.value = f0;

  const o2 = ctx.createOscillator();
  o2.type = "triangle";
  o2.frequency.value = f0 * 2;

  const o3 = ctx.createOscillator();
  o3.type = "sine";
  o3.frequency.value = Math.max(40, f0 * 0.5);

  const g1 = ctx.createGain(); g1.gain.value = 0.42;
  const g2 = ctx.createGain(); g2.gain.value = 0.24;
  const g3 = ctx.createGain(); g3.gain.value = 0.26;
  const mix = ctx.createGain();

  // Punchier envelope than the smooth piano, but still supports ... and _
  const env = ctx.createGain();
  const peak = 0.074 * v;
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, t0 + 0.005);
  env.gain.setValueAtTime(peak * 0.86, t0 + 0.045);

  const endTime = t0 + dur;
  env.gain.setValueAtTime(peak * 0.70, endTime);
  const tail = clamp(0.72 + dur * 0.46, 0.82, 3.10);
  env.gain.exponentialRampToValueAtTime(0.0001, endTime + tail);

  // Brighter synth-key attack for pop definition
  const nLen = 0.007;
  const bs = Math.max(256, Math.floor(ctx.sampleRate * nLen));
  const buf = ctx.createBuffer(1, bs, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for(let i=0;i<data.length;i++){
    data[i] = (Math.random()*2 - 1) * (1 - i/data.length) * 0.20;
  }
  const ns = ctx.createBufferSource();
  ns.buffer = buf;

  const clickBP = ctx.createBiquadFilter();
  clickBP.type = "bandpass";
  clickBP.frequency.value = Math.min(2600, f0 * 4.2);
  clickBP.Q.value = 1.0;

  const clickG = ctx.createGain();
  clickG.gain.setValueAtTime(0.0001, t0);
  clickG.gain.exponentialRampToValueAtTime(0.012 * v, t0 + 0.002);
  clickG.gain.exponentialRampToValueAtTime(0.0001, t0 + nLen);

  // Pop-key EQ / polish
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 105;

  const body = ctx.createBiquadFilter();
  body.type = "peaking";
  body.frequency.value = 320;
  body.Q.value = 0.9;
  body.gain.value = 1.7;

  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 2350;
  presence.Q.value = 0.8;
  presence.gain.value = 2.2;

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 6200;
  lp.Q.value = 0.7;

  // Width without making it sound like the R&B piano
  const chorus = ctx.createDelay();
  chorus.delayTime.value = 0.009;

  const chorusMix = ctx.createGain();
  chorusMix.gain.value = 0.22;

  const dry = ctx.createGain();
  dry.gain.value = 0.78;

  const lfo = ctx.createOscillator();
  lfo.type = "triangle";
  lfo.frequency.value = 1.15;

  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.0012;
  lfo.connect(lfoGain);
  lfoGain.connect(chorus.delayTime);

  const outTrim = ctx.createGain();
  outTrim.gain.value = 0.54;

  o1.connect(g1); g1.connect(mix);
  o2.connect(g2); g2.connect(mix);
  o3.connect(g3); g3.connect(mix);
  ns.connect(clickBP); clickBP.connect(clickG); clickG.connect(mix);

  mix.connect(hp);
  hp.connect(body);
  body.connect(env);
  env.connect(presence);

  presence.connect(dry);
  presence.connect(chorus);
  chorus.connect(chorusMix);

  dry.connect(lp);
  chorusMix.connect(lp);
  lp.connect(outTrim);

  o1.start(t0);
  o2.start(t0);
  o3.start(t0);
  ns.start(t0);
  lfo.start(t0);

  const stopAt = endTime + tail + 0.12;
  o1.stop(stopAt);
  o2.stop(stopAt);
  o3.stop(stopAt);
  ns.stop(t0 + nLen + 0.01);
  lfo.stop(stopAt);

  scheduleCleanup([o1,o2,o3,g1,g2,g3,mix,ns,clickBP,clickG,hp,body,env,presence,chorus,chorusMix,dry,lp,outTrim,lfo,lfoGain], (durMs + tail*1000 + 1200));
  return { out: outTrim, nodes:[o1,o2,o3,g1,g2,g3,mix,ns,clickBP,clickG,hp,body,env,presence,chorus,chorusMix,dry,lp,outTrim,lfo,lfoGain] };
}

/***********************
SYNTH KEYS NOTE
Stable-pitch keyboard synth for block chords.
***********************/
function synthKeysNote(ctx, freq, durMs, vel=0.88){
  const t0 = ctx.currentTime;
  const dur = Math.max(0.10, durMs/1000);
  const f0 = clamp(freq, 45, 2600);
  const v = clamp(vel, 0.2, 1.0);

  const o1 = ctx.createOscillator();
  o1.type = "sawtooth";
  o1.frequency.value = f0;

  const o2 = ctx.createOscillator();
  o2.type = "square";
  o2.frequency.value = f0 * 2;

  const o3 = ctx.createOscillator();
  o3.type = "triangle";
  o3.frequency.value = f0 * 0.5;

  const g1 = ctx.createGain(); g1.gain.value = 0.48;
  const g2 = ctx.createGain(); g2.gain.value = 0.16;
  const g3 = ctx.createGain(); g3.gain.value = 0.22;
  const mix = ctx.createGain();

  const env = ctx.createGain();
  const peak = 0.060 * v;
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
  env.gain.setValueAtTime(peak * 0.82, t0 + 0.040);
  const endTime = t0 + dur;
  env.gain.setValueAtTime(peak * 0.68, endTime);
  const tail = clamp(0.55 + dur * 0.45, 0.75, 3.00);
  env.gain.exponentialRampToValueAtTime(0.0001, endTime + tail);

  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 90;

  const body = ctx.createBiquadFilter();
  body.type = "peaking";
  body.frequency.value = 420;
  body.Q.value = 0.9;
  body.gain.value = 1.8;

  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 2100;
  presence.Q.value = 0.8;
  presence.gain.value = 1.8;

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 5200;
  lp.Q.value = 0.7;

  const room = makeSoftRoom(ctx);
  const dry = ctx.createGain(); dry.gain.value = 0.82;
  const wet = ctx.createGain(); wet.gain.value = 0.12;
  const outTrim = ctx.createGain(); outTrim.gain.value = 0.58;

  o1.connect(g1); g1.connect(mix);
  o2.connect(g2); g2.connect(mix);
  o3.connect(g3); g3.connect(mix);
  mix.connect(hp); hp.connect(body); body.connect(presence); presence.connect(lp); lp.connect(env);
  env.connect(dry); dry.connect(outTrim);
  env.connect(room.in); room.wet.connect(wet); wet.connect(outTrim);

  o1.start(t0); o2.start(t0); o3.start(t0);
  const stopAt = endTime + tail + 0.12;
  o1.stop(stopAt); o2.stop(stopAt); o3.stop(stopAt);

  scheduleCleanup([o1,o2,o3,g1,g2,g3,mix,hp,body,presence,lp,env,dry,wet,outTrim, ...room.nodes], (durMs + tail*1000 + 1200));
  return { out: outTrim, nodes:[o1,o2,o3,g1,g2,g3,mix,hp,body,presence,lp,env,dry,wet,outTrim, ...room.nodes] };
}

/***********************
NEW ELECTRIC (SAFE)
Triangle+saw blend -> lowpass -> light drive -> cabinet -> notch -> envelope
No harsh “constant squeal” peaks.
***********************/

/***********************
WARM UPRIGHT NOTE
Woodier, shorter, more intimate than the grand.
***********************/
function uprightPianoNote(ctx, freq, durMs, vel=0.88){
  const t0 = ctx.currentTime;
  const dur = Math.max(0.10, durMs/1000);
  const f0 = clamp(freq, 50, 2300);
  const v = clamp(vel, 0.18, 1.0);

  const o1 = ctx.createOscillator(); o1.type = "triangle"; o1.frequency.value = f0;
  const o2 = ctx.createOscillator(); o2.type = "sine";     o2.frequency.value = f0 * 2;
  const o3 = ctx.createOscillator(); o3.type = "sine";     o3.frequency.value = Math.max(40, f0 * 0.5);

  const g1 = ctx.createGain(); g1.gain.value = 0.62;
  const g2 = ctx.createGain(); g2.gain.value = 0.12;
  const g3 = ctx.createGain(); g3.gain.value = 0.18;
  const mix = ctx.createGain();

  const env = ctx.createGain();
  const peak = 0.060 * v;
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
  env.gain.setValueAtTime(peak * 0.76, t0 + 0.055);
  const endTime = t0 + dur;
  env.gain.setValueAtTime(peak * 0.56, endTime);
  const tail = clamp(0.72 + dur * 0.48, 0.85, 3.80);
  env.gain.exponentialRampToValueAtTime(0.0001, endTime + tail);

  const nLen = 0.008;
  const bs = Math.max(256, Math.floor(ctx.sampleRate * nLen));
  const buf = ctx.createBuffer(1, bs, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for(let i=0;i<data.length;i++){
    data[i] = (Math.random()*2 - 1) * (1 - i/data.length) * 0.16;
  }
  const ns = ctx.createBufferSource();
  ns.buffer = buf;

  const atkBP = ctx.createBiquadFilter();
  atkBP.type = "bandpass";
  atkBP.frequency.value = Math.min(1450, f0 * 2.4);
  atkBP.Q.value = 0.95;

  const atkG = ctx.createGain();
  atkG.gain.setValueAtTime(0.0001, t0);
  atkG.gain.exponentialRampToValueAtTime(0.010 * v, t0 + 0.002);
  atkG.gain.exponentialRampToValueAtTime(0.0001, t0 + nLen);

  const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 85;
  const wood = ctx.createBiquadFilter(); wood.type = "peaking"; wood.frequency.value = 240; wood.Q.value = 1.0; wood.gain.value = 2.2;
  const bark = ctx.createBiquadFilter(); bark.type = "peaking"; bark.frequency.value = 1100; bark.Q.value = 0.9; bark.gain.value = 1.2;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3600; lp.Q.value = 0.7;

  const outTrim = ctx.createGain(); outTrim.gain.value = 0.62;

  o1.connect(g1); g1.connect(mix);
  o2.connect(g2); g2.connect(mix);
  o3.connect(g3); g3.connect(mix);
  ns.connect(atkBP); atkBP.connect(atkG); atkG.connect(mix);
  mix.connect(hp); hp.connect(wood); wood.connect(bark); bark.connect(lp); lp.connect(env); env.connect(outTrim);

  o1.start(t0); o2.start(t0); o3.start(t0); ns.start(t0);
  const stopAt = endTime + tail + 0.12;
  o1.stop(stopAt); o2.stop(stopAt); o3.stop(stopAt); ns.stop(t0 + nLen + 0.01);

  scheduleCleanup([o1,o2,o3,g1,g2,g3,mix,ns,atkBP,atkG,hp,wood,bark,lp,env,outTrim], (durMs + tail*1000 + 1200));
  return { out: outTrim, nodes:[o1,o2,o3,g1,g2,g3,mix,ns,atkBP,atkG,hp,wood,bark,lp,env,outTrim] };
}

/***********************
FM BELL KEYS NOTE
Glossy digital keyboard with chime attack.
***********************/
function fmBellKeysNote(ctx, freq, durMs, vel=0.84){
  const t0 = ctx.currentTime;
  const dur = Math.max(0.10, durMs/1000);
  const f0 = clamp(freq, 70, 2600);
  const v = clamp(vel, 0.16, 1.0);

  const car = ctx.createOscillator(); car.type = "sine"; car.frequency.value = f0;
  const mod = ctx.createOscillator(); mod.type = "sine"; mod.frequency.value = f0 * 2.8;
  const sub = ctx.createOscillator(); sub.type = "triangle"; sub.frequency.value = Math.max(40, f0 * 0.5);

  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(f0 * 1.9, t0);
  modGain.gain.exponentialRampToValueAtTime(f0 * 0.20, t0 + 0.14);

  mod.connect(modGain);
  modGain.connect(car.frequency);

  const carG = ctx.createGain(); carG.gain.value = 0.52;
  const subG = ctx.createGain(); subG.gain.value = 0.16;
  const mix = ctx.createGain();

  const env = ctx.createGain();
  const peak = 0.054 * v;
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, t0 + 0.004);
  env.gain.setValueAtTime(peak * 0.74, t0 + 0.08);
  const endTime = t0 + dur;
  env.gain.setValueAtTime(peak * 0.58, endTime);
  const tail = clamp(0.95 + dur * 0.52, 1.10, 4.20);
  env.gain.exponentialRampToValueAtTime(0.0001, endTime + tail);

  const shimmer = ctx.createBiquadFilter(); shimmer.type = "peaking"; shimmer.frequency.value = 3000; shimmer.Q.value = 0.8; shimmer.gain.value = 2.8;
  const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 110;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 6800; lp.Q.value = 0.7;

  const room = makeSoftRoom(ctx);
  const dry = ctx.createGain(); dry.gain.value = 0.78;
  const wet = ctx.createGain(); wet.gain.value = 0.15;
  const outTrim = ctx.createGain(); outTrim.gain.value = 0.56;

  car.connect(carG); carG.connect(mix);
  sub.connect(subG); subG.connect(mix);
  mix.connect(hp); hp.connect(shimmer); shimmer.connect(lp); lp.connect(env);
  env.connect(dry); dry.connect(outTrim);
  env.connect(room.in); room.wet.connect(wet); wet.connect(outTrim);

  car.start(t0); mod.start(t0); sub.start(t0);
  const stopAt = endTime + tail + 0.12;
  car.stop(stopAt); mod.stop(stopAt); sub.stop(stopAt);

  scheduleCleanup([car,mod,sub,modGain,carG,subG,mix,env,shimmer,hp,lp,dry,wet,outTrim, ...room.nodes], (durMs + tail*1000 + 1500));
  return { out: outTrim, nodes:[car,mod,sub,modGain,carG,subG,mix,env,shimmer,hp,lp,dry,wet,outTrim, ...room.nodes] };
}

/***********************
ANALOG POLY KEYS NOTE
Warm wide polysynth keyboard with soft motion.
***********************/
function analogPolyKeysNote(ctx, freq, durMs, vel=0.86){
  const t0 = ctx.currentTime;
  const dur = Math.max(0.12, durMs/1000);
  const f0 = clamp(freq, 45, 2200);
  const v = clamp(vel, 0.18, 1.0);

  const o1 = ctx.createOscillator(); o1.type = "sawtooth"; o1.frequency.value = f0;
  const o2 = ctx.createOscillator(); o2.type = "sawtooth"; o2.frequency.value = f0 * 1.003;
  const o3 = ctx.createOscillator(); o3.type = "triangle"; o3.frequency.value = f0 * 0.5;

  const g1 = ctx.createGain(); g1.gain.value = 0.34;
  const g2 = ctx.createGain(); g2.gain.value = 0.30;
  const g3 = ctx.createGain(); g3.gain.value = 0.18;
  const mix = ctx.createGain();

  const env = ctx.createGain();
  const peak = 0.056 * v;
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, t0 + 0.010);
  env.gain.setValueAtTime(peak * 0.84, t0 + 0.09);
  const endTime = t0 + dur;
  env.gain.setValueAtTime(peak * 0.70, endTime);
  const tail = clamp(1.05 + dur * 0.60, 1.25, 4.80);
  env.gain.exponentialRampToValueAtTime(0.0001, endTime + tail);

  const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 95;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(3200, t0); lp.Q.value = 0.9;
  const body = ctx.createBiquadFilter(); body.type = "peaking"; body.frequency.value = 620; body.Q.value = 0.85; body.gain.value = 1.3;

  const lfo = ctx.createOscillator(); lfo.type = "triangle"; lfo.frequency.value = 0.85;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 220;
  lfo.connect(lfoGain); lfoGain.connect(lp.frequency);

  const chorus = ctx.createDelay(); chorus.delayTime.value = 0.012;
  const chorusMix = ctx.createGain(); chorusMix.gain.value = 0.24;
  const dry = ctx.createGain(); dry.gain.value = 0.76;
  const room = makeSoftRoom(ctx);
  const wet = ctx.createGain(); wet.gain.value = 0.12;
  const outTrim = ctx.createGain(); outTrim.gain.value = 0.52;

  o1.connect(g1); g1.connect(mix);
  o2.connect(g2); g2.connect(mix);
  o3.connect(g3); g3.connect(mix);

  mix.connect(hp); hp.connect(lp); lp.connect(body); body.connect(env);
  env.connect(dry); dry.connect(outTrim);
  env.connect(chorus); chorus.connect(chorusMix); chorusMix.connect(outTrim);
  env.connect(room.in); room.wet.connect(wet); wet.connect(outTrim);

  o1.start(t0); o2.start(t0); o3.start(t0); lfo.start(t0);
  const stopAt = endTime + tail + 0.12;
  o1.stop(stopAt); o2.stop(stopAt); o3.stop(stopAt); lfo.stop(stopAt);

  scheduleCleanup([o1,o2,o3,g1,g2,g3,mix,env,hp,lp,body,lfo,lfoGain,chorus,chorusMix,dry,wet,outTrim, ...room.nodes], (durMs + tail*1000 + 1500));
  return { out: outTrim, nodes:[o1,o2,o3,g1,g2,g3,mix,env,hp,lp,body,lfo,lfoGain,chorus,chorusMix,dry,wet,outTrim, ...room.nodes] };
}


function electricGuitarSafe(ctx, freq, durMs, vel=0.85){
  const t0 = ctx.currentTime;
  const dur = Math.max(0.08, durMs/1000);

  const pre = ctx.createGain();
  pre.gain.value = 1.0;

  const o1 = ctx.createOscillator();
  o1.type = "sawtooth";
  o1.frequency.value = clamp(freq, 70, 1600);
  o1.detune.value = 0;

  const o2 = ctx.createOscillator();
  o2.type = "triangle";
  o2.frequency.value = clamp(freq, 70, 1600);
  o2.detune.value = 0;

  const g1 = ctx.createGain(); g1.gain.value = 0.60;
  const g2 = ctx.createGain(); g2.gain.value = 0.40;

  // pick click (short noise)
  const pickLen = 0.010;
  const bs = Math.max(256, Math.floor(ctx.sampleRate * pickLen));
  const b = ctx.createBuffer(1, bs, ctx.sampleRate);
  const d = b.getChannelData(0);
  for(let i=0;i<d.length;i++){
    d[i] = (Math.random()*2-1) * (1 - i/d.length);
  }
  const pick = ctx.createBufferSource();
  pick.buffer = b;

  const pickBP = ctx.createBiquadFilter();
  pickBP.type = "bandpass";
  pickBP.frequency.value = 1800;
  pickBP.Q.value = 1.2;

  const pickG = ctx.createGain();
  pickG.gain.setValueAtTime(0.0001, t0);
  pickG.gain.exponentialRampToValueAtTime(0.04 * clamp(vel,0.2,1.0), t0 + 0.002);
  pickG.gain.exponentialRampToValueAtTime(0.0001, t0 + pickLen);

  // fizz control
  const lp1 = ctx.createBiquadFilter();
  lp1.type = "lowpass";
  lp1.frequency.value = 3600;
  lp1.Q.value = 0.8;

  const sh = makeWaveshaper(ctx, 1.9);

  const cab = makeCabinet(ctx);

  // anti-squeal notch
  const notch = ctx.createBiquadFilter();
  notch.type = "notch";
  notch.frequency.value = 3200;
  notch.Q.value = 2.0;

  // envelope at the end
  const env = ctx.createGain();
  const peak = 0.08 * clamp(vel, 0.2, 1.0);

  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
  env.gain.setValueAtTime(peak * 0.86, t0 + 0.06);

  const rel = clamp(0.12 + dur*0.18, 0.22, 1.0);
  env.gain.setValueAtTime(peak * 0.78, t0 + Math.max(0.05, dur - rel));
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  // route
  o1.connect(g1); g1.connect(pre);
  o2.connect(g2); g2.connect(pre);

  pick.connect(pickBP);
  pickBP.connect(pickG);
  pickG.connect(pre);

  pre.connect(lp1);
  lp1.connect(sh);
  sh.connect(cab.in);
  cab.out.connect(notch);
notch.connect(env);

// ✅ FINAL VOLUME TRIM (guaranteed)
const outTrim = ctx.createGain();
outTrim.gain.value = 0.275;   // +25% vs prior 0.22
env.connect(outTrim);

  o1.start(t0);
  o2.start(t0);

  pick.start(t0);
  pick.stop(t0 + pickLen + 0.01);

  const stopAt = t0 + dur + 0.10;
  o1.stop(stopAt);
  o2.stop(stopAt);

  scheduleCleanup([pre,o1,o2,g1,g2,pick,pickBP,pickG,lp1,sh,notch,env,outTrim, ...cab.nodes], durMs + 1200);
return { out: outTrim, nodes:[pre,o1,o2,g1,g2,pick,pickBP,pickG,lp1,sh,notch,env,outTrim, ...cab.nodes] };
}

function makeVariantKeyNote(baseMaker, cfg={}){
  return function(ctx, freq, durMs, vel=0.86){
    const base = baseMaker(ctx, freq, durMs, vel);

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = Number(cfg.hp ?? 65);
    hp.Q.value = 0.7;

    const body = ctx.createBiquadFilter();
    body.type = "peaking";
    body.frequency.value = Number(cfg.bodyFreq ?? 420);
    body.Q.value = Number(cfg.bodyQ ?? 0.9);
    body.gain.value = Number(cfg.bodyGain ?? 0);

    const presence = ctx.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = Number(cfg.presenceFreq ?? 2200);
    presence.Q.value = Number(cfg.presenceQ ?? 0.85);
    presence.gain.value = Number(cfg.presenceGain ?? 0);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = Number(cfg.lp ?? 5600);
    lp.Q.value = 0.75;

    const dry = ctx.createGain();
    dry.gain.value = Number(cfg.dryGain ?? 0.82);

    const mix = ctx.createGain();
    mix.gain.value = Number(cfg.outGain ?? 1.0);

    const nodes = [hp, body, presence, lp, dry, mix];

    base.out.connect(hp);
    hp.connect(body);
    body.connect(presence);
    presence.connect(lp);
    lp.connect(dry);
    dry.connect(mix);

    if(cfg.chorusMs){
      const chorus = ctx.createDelay(0.05);
      chorus.delayTime.value = Number(cfg.chorusMs) / 1000;
      const chorusGain = ctx.createGain();
      chorusGain.gain.value = Number(cfg.chorusMix ?? 0.16);
      lp.connect(chorus);
      chorus.connect(chorusGain);
      chorusGain.connect(mix);
      nodes.push(chorus, chorusGain);
    }

    if(cfg.roomMix){
      const room = makeSoftRoom(ctx);
      const wet = ctx.createGain();
      wet.gain.value = Number(cfg.roomMix ?? 0.10);
      lp.connect(room.in);
      room.wet.connect(wet);
      wet.connect(mix);
      nodes.push(wet, ...room.nodes);
    }

    return { out: mix, nodes:[...(base.nodes || []), ...nodes] };
  };
}

const studioOakGrandNote = makeVariantKeyNote(grandPianoNote, {
  hp: 40, bodyFreq: 240, bodyGain: 2.6, presenceFreq: 2200, presenceGain: 0.6, lp: 5600, roomMix: 0.13, outGain: 1.02
});
const skylineKeysNote = makeVariantKeyNote(synthKeysNote, {
  hp: 120, bodyFreq: 620, bodyGain: 0.2, presenceFreq: 3000, presenceGain: 2.0, lp: 6200, chorusMs: 11, chorusMix: 0.18, outGain: 0.86
});
const tapeGlowKeysNote = makeVariantKeyNote(synthKeysNote, {
  hp: 86, bodyFreq: 380, bodyGain: 1.8, presenceFreq: 2100, presenceGain: 0.8, lp: 4400, chorusMs: 15, chorusMix: 0.20, outGain: 0.90
});
const prismPopStageNote = makeVariantKeyNote(synthKeysNote, {
  hp: 135, bodyFreq: 760, bodyGain: 0.9, presenceFreq: 2850, presenceGain: 2.1, lp: 6100, chorusMs: 18, chorusMix: 0.26, roomMix: 0.06, outGain: 0.88
});
const reedGardenComboNote = makeVariantKeyNote(uprightPianoNote, {
  hp: 72, bodyFreq: 430, bodyGain: 3.4, presenceFreq: 1260, presenceGain: -0.2, lp: 2550, chorusMs: 6, chorusMix: 0.05, outGain: 1.04
});
const dreamstatePadNote = makeVariantKeyNote(analogPolyKeysNote, {
  hp: 62, bodyFreq: 760, bodyGain: 1.7, presenceFreq: 1500, presenceGain: -0.1, lp: 3200, chorusMs: 22, chorusMix: 0.28, roomMix: 0.18, outGain: 0.77
});
const novaSweepNote = makeVariantKeyNote(synthKeysNote, {
  hp: 130, bodyFreq: 540, bodyGain: 0.3, presenceFreq: 3600, presenceGain: 3.4, lp: 7600, chorusMs: 10, chorusMix: 0.12, outGain: 0.82
});
const midnightGlassPadNote = makeVariantKeyNote(analogPolyKeysNote, {
  hp: 150, bodyFreq: 980, bodyGain: 0.2, presenceFreq: 4100, presenceGain: 1.6, lp: 5200, chorusMs: 20, chorusMix: 0.22, roomMix: 0.18, outGain: 0.78
});
const velvetBarkEpNote = makeVariantKeyNote(pianoNote, {
  hp: 105, bodyFreq: 540, bodyGain: 2.8, presenceFreq: 2050, presenceGain: 0.3, lp: 3550, outGain: 0.96
});
const suitcaseSparkNote = makeVariantKeyNote(pianoNote, {
  hp: 88, bodyFreq: 340, bodyGain: 2.1, presenceFreq: 1850, presenceGain: 0.8, lp: 4100, chorusMs: 11, chorusMix: 0.17, outGain: 0.92
});
const sunsetDynoNote = makeVariantKeyNote(pianoNote, {
  hp: 118, bodyFreq: 470, bodyGain: 0.7, presenceFreq: 3000, presenceGain: 2.2, lp: 5600, chorusMs: 16, chorusMix: 0.22, roomMix: 0.05, outGain: 0.86
});
const tineBloomEpNote = makeVariantKeyNote(fmBellKeysNote, {
  hp: 96, bodyFreq: 620, bodyGain: 1.3, presenceFreq: 3500, presenceGain: 2.0, lp: 7100, chorusMs: 8, chorusMix: 0.11, roomMix: 0.08, outGain: 0.84
});

/***********************
CHORD PLAYERS
***********************/
function getHumanizedMs(baseMs, spreadMs=6){
  const base = Number(baseMs) || 0;
  const spread = Math.max(0, Number(spreadMs) || 0);
  return Math.max(0, base + ((Math.random() * 2 - 1) * spread));
}

function getStrumOrder(len){
  const n = Math.max(0, len|0);
  const down = Array.from({length:n}, (_,i) => i);
  const up = Array.from({length:n}, (_,i) => n - 1 - i);
  const eighth = state.tick8 % 8;
  return (eighth % 2 === 0) ? down : up;
}

function playSingleNoteForInstrument(rawChord, durMs){
  const ch0 = parseChordToken(rawChord);
  if(!ch0) return;

  const tr = splitTranspose(getTransposeSemis());
  const capoInt = ((tr.intSemis % 12) + 12) % 12;

  const ch = {
    ...ch0,
    rootPC: (ch0.rootPC + capoInt + 12) % 12,
    bassPC: (ch0.bassPC === null) ? null : ((ch0.bassPC + capoInt + 12) % 12)
  };

  const fracMul = Math.pow(2, (tr.fracSemis / 12));
  const ctx = ensureCtx();
  const singlePc = (ch.bassPC !== null && ch.bassPC !== undefined) ? ch.bassPC : ch.rootPC;
  const singleMidi = nearestMidiForPC(singlePc, 57);
  const f = midiToFreq(singleMidi) * fracMul;

  if(state.instrument === "acoustic"){
    const n = grandPianoNote(ctx, f, durMs, 0.94);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 5200);
  }else if(state.instrument === "upright"){
    const n = uprightPianoNote(ctx, f, durMs, 0.90);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 5600);
  }else if(state.instrument === "oakgrand"){
    const n = studioOakGrandNote(ctx, f, durMs, 0.92);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 7600);
  }else if(state.instrument === "fmbell"){
    const n = fmBellKeysNote(ctx, f, durMs, 0.82);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 6200);
  }else if(state.instrument === "skyline"){
    const n = skylineKeysNote(ctx, f, durMs, 0.86);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 7000);
  }else if(state.instrument === "tapeglow"){
    const n = tapeGlowKeysNote(ctx, f, durMs, 0.88);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 7600);
  }else if(state.instrument === "prismkeys"){
    const n = prismPopStageNote(ctx, f, durMs, 0.86);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 7600);
  }else if(state.instrument === "reedgarden"){
    const n = reedGardenComboNote(ctx, f, durMs, 0.90);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 7600);
  }else if(state.instrument === "analog"){
    const n = analogPolyKeysNote(ctx, f, durMs, 0.84);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 6800);
  }else if(state.instrument === "dreamstate"){
    const n = dreamstatePadNote(ctx, f, durMs, 0.82);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 9000);
  }else if(state.instrument === "novasweep"){
    const n = novaSweepNote(ctx, f, durMs, 0.84);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 7000);
  }else if(state.instrument === "midglass"){
    const n = midnightGlassPadNote(ctx, f, durMs, 0.80);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 8200);
  }else if(state.instrument === "electric"){
    const n = velvetBarkEpNote(ctx, f, durMs, 0.86);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 7600);
  }else if(state.instrument === "suitcase"){
    const n = suitcaseSparkNote(ctx, f, durMs, 0.84);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 8200);
  }else if(state.instrument === "sunsetdyno"){
    const n = sunsetDynoNote(ctx, f, durMs, 0.84);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 8400);
  }else if(state.instrument === "tinebloom"){
    const n = tineBloomEpNote(ctx, f, durMs, 0.82);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 8600);
  }else{
    const n = synthKeysNote(ctx, f, durMs, 0.86);
    n.out.connect(getOutNode());
    scheduleCleanup([n.out], durMs + 4200);
  }
}

function playKeyboardBlockChord(ch, durMs, noteMaker, opts={}){
  const ctx = ensureCtx();
  const stressed = liveMonitorStressActive();
  const room = makeSoftRoom(ctx);
  const dryBus = ctx.createGain();
  const dryBase = Number.isFinite(opts.dryGain) ? opts.dryGain : 0.34;
  dryBus.gain.value = stressed ? (dryBase * 0.78) : dryBase;
  const wet = ctx.createGain();
  const wetBase = Number.isFinite(opts.wetGain) ? opts.wetGain : 0.08;
  wet.gain.value = stressed ? Math.min(wetBase * 0.45, 0.045) : wetBase;

  dryBus.connect(getOutNode());
  dryBus.connect(room.in);
  room.wet.connect(wet);
  wet.connect(getOutNode());

  const midi = buildPianoVoicing(ch);
  const baseFreqs = midi.map(midiToFreq);
  const freqs = stressed ? thinChordFreqsForLive(baseFreqs, 4) : baseFreqs;
  const cleanupMs = stressed ? Math.min(Number(opts.cleanupMs) || 7000, 3200) : (Number(opts.cleanupMs) || 7000);

  freqs.forEach((f, i) => {
    const centerIndex = (freqs.length - 1) / 2;
    const dist = Math.abs(i - centerIndex);
    const velBase = Number.isFinite(opts.baseVel) ? opts.baseVel : 0.84;
    const vel = clamp((stressed ? velBase * 0.88 : velBase) - dist * 0.045 + ((Math.random()*2-1)*0.012), 0.48, 0.94);
    const n = noteMaker(ctx, f, durMs, vel);
    n.out.connect(dryBus);
    scheduleCleanup([n.out], durMs + cleanupMs);
  });

  scheduleCleanup([dryBus, wet, ...room.nodes], durMs + cleanupMs + 800);
}

function playAcousticChord(ch, durMs, fracMul=1){
  playKeyboardBlockChord(ch, durMs, (ctx,f,d,v)=>grandPianoNote(ctx, f * (fracMul || 1), d, v), {
    dryGain: 0.36,
    wetGain: 0.075,
    baseVel: 0.90,
    cleanupMs: 8200
  });
}

function playElectricChord(ch, durMs, fracMul=1){
  playKeyboardBlockChord(ch, durMs, (ctx,f,d,v)=>pianoNote(ctx, f * (fracMul || 1), d, v), {
    dryGain: 0.30,
    wetGain: 0.060,
    baseVel: 0.82,
    cleanupMs: 9200
  });
}

function playUprightChord(ch, durMs, fracMul=1){
  playKeyboardBlockChord(ch, durMs, (ctx,f,d,v)=>uprightPianoNote(ctx, f * (fracMul || 1), d, v), {
    dryGain: 0.33,
    wetGain: 0.055,
    baseVel: 0.88,
    cleanupMs: 7600
  });
}

function playFmBellChord(ch, durMs, fracMul=1){
  playKeyboardBlockChord(ch, durMs, (ctx,f,d,v)=>fmBellKeysNote(ctx, f * (fracMul || 1), d, v), {
    dryGain: 0.30,
    wetGain: 0.11,
    baseVel: 0.82,
    cleanupMs: 7200
  });
}

function playAnalogChord(ch, durMs, fracMul=1){
  playKeyboardBlockChord(ch, durMs, (ctx,f,d,v)=>analogPolyKeysNote(ctx, f * (fracMul || 1), d, v), {
    dryGain: 0.32,
    wetGain: 0.12,
    baseVel: 0.84,
    cleanupMs: 8600
  });
}

function playPianoChord(ch, durMs, fracMul=1){
  playKeyboardBlockChord(ch, durMs, (ctx,f,d,v)=>synthKeysNote(ctx, f * (fracMul || 1), d, v), {
    dryGain: 0.34,
    wetGain: 0.10,
    baseVel: 0.86,
    cleanupMs: 6200
  });
}

function playCustomVoiceChord(ch, durMs, fracMul=1, maker=synthKeysNote, opts={}){
  playKeyboardBlockChord(ch, durMs, (ctx,f,d,v)=>maker(ctx, f * (fracMul || 1), d, v), {
    dryGain: Number.isFinite(opts.dryGain) ? opts.dryGain : 0.33,
    wetGain: Number.isFinite(opts.wetGain) ? opts.wetGain : 0.09,
    baseVel: Number.isFinite(opts.baseVel) ? opts.baseVel : 0.86,
    cleanupMs: Number.isFinite(opts.cleanupMs) ? opts.cleanupMs : 7200
  });
}

function playChordForInstrument(rawChord, durMs){
  const ch0 = parseChordToken(rawChord);
  if(!ch0) return;

  const tr = splitTranspose(getTransposeSemis());
  const capoInt = ((tr.intSemis % 12) + 12) % 12;

  const ch = {
    ...ch0,
    rootPC: (ch0.rootPC + capoInt + 12) % 12,
    bassPC: (ch0.bassPC === null) ? null : ((ch0.bassPC + capoInt + 12) % 12)
  };

  const fracMul = Math.pow(2, (tr.fracSemis / 12));

  if(state.instrument === "acoustic") playAcousticChord(ch, durMs, fracMul);
  else if(state.instrument === "upright") playUprightChord(ch, durMs, fracMul);
  else if(state.instrument === "oakgrand") playCustomVoiceChord(ch, durMs, fracMul, studioOakGrandNote, { dryGain:0.36, wetGain:0.08, baseVel:0.90, cleanupMs:7600 });
  else if(state.instrument === "fmbell") playFmBellChord(ch, durMs, fracMul);
  else if(state.instrument === "skyline") playCustomVoiceChord(ch, durMs, fracMul, skylineKeysNote, { dryGain:0.33, wetGain:0.07, baseVel:0.86, cleanupMs:7000 });
  else if(state.instrument === "tapeglow") playCustomVoiceChord(ch, durMs, fracMul, tapeGlowKeysNote, { dryGain:0.34, wetGain:0.06, baseVel:0.88, cleanupMs:7600 });
  else if(state.instrument === "prismkeys") playCustomVoiceChord(ch, durMs, fracMul, prismPopStageNote, { dryGain:0.34, wetGain:0.09, baseVel:0.86, cleanupMs:7600 });
  else if(state.instrument === "reedgarden") playCustomVoiceChord(ch, durMs, fracMul, reedGardenComboNote, { dryGain:0.36, wetGain:0.05, baseVel:0.90, cleanupMs:7600 });
  else if(state.instrument === "analog") playAnalogChord(ch, durMs, fracMul);
  else if(state.instrument === "dreamstate") playCustomVoiceChord(ch, durMs, fracMul, dreamstatePadNote, { dryGain:0.32, wetGain:0.14, baseVel:0.82, cleanupMs:9000 });
  else if(state.instrument === "novasweep") playCustomVoiceChord(ch, durMs, fracMul, novaSweepNote, { dryGain:0.33, wetGain:0.10, baseVel:0.84, cleanupMs:7000 });
  else if(state.instrument === "midglass") playCustomVoiceChord(ch, durMs, fracMul, midnightGlassPadNote, { dryGain:0.30, wetGain:0.16, baseVel:0.80, cleanupMs:8600 });
  else if(state.instrument === "electric") playCustomVoiceChord(ch, durMs, fracMul, velvetBarkEpNote, { dryGain:0.34, wetGain:0.05, baseVel:0.86, cleanupMs:7800 });
  else if(state.instrument === "suitcase") playCustomVoiceChord(ch, durMs, fracMul, suitcaseSparkNote, { dryGain:0.34, wetGain:0.07, baseVel:0.84, cleanupMs:8200 });
  else if(state.instrument === "sunsetdyno") playCustomVoiceChord(ch, durMs, fracMul, sunsetDynoNote, { dryGain:0.30, wetGain:0.12, baseVel:0.84, cleanupMs:8400 });
  else if(state.instrument === "tinebloom") playCustomVoiceChord(ch, durMs, fracMul, tineBloomEpNote, { dryGain:0.31, wetGain:0.10, baseVel:0.82, cleanupMs:8600 });
  else playPianoChord(ch, durMs, fracMul);
};


/***********************
Transpose display (now chord-aware)
***********************/
function refreshDisplayedNoteCells(){
  // chord-name transpose must be integer semis (round for display)
  const semis = Math.round(getTransposeSemis()) % 12;

  document.querySelectorAll(".noteCell").forEach(inp => {
    const raw = inp.dataset.raw || "";
    inp.value = (semis ? transposeChordName(raw, semis) : raw);
  });
}

/***********************
ACTIVE CARD selection (scroll-container aware)
***********************/
// ✅ Scroll container support (sheetBody scrolls, not window)
function getScrollContainer(){
  if(document.documentElement.classList.contains('crp-integrated')) return document.scrollingElement || document.documentElement;
  return el.sheetBody || document.scrollingElement || document.documentElement;
}

// “play line” = top of the scrollable sheet area (not the sticky header)
function getPlayLineY(){
  const sb = el.sheetBody;
  if(!sb) return getHeaderBottomY();
  const r = sb.getBoundingClientRect();
  return r.top + 12; // a little padding inside the sheet
}

function scrollToTopOfSheet(){
  if(document.documentElement.classList.contains('crp-integrated')){
    try{ window.scrollTo({ top:0, behavior:"auto" }); }catch{ window.scrollTo(0,0); }
    return;
  }
  const sb = el.sheetBody;
  if(sb){ sb.scrollTop = 0; return; }
  try{ window.scrollTo({ top:0, behavior:"auto" }); }
  catch{ window.scrollTo(0,0); }
}
/***********************
Playback card helper (used by AutoScroll + tick + instrument)
***********************/
function getPlaybackCard(){
  const cards = getCards();
  if(!cards.length) return null;

  if(state.playCardIndex === null || state.playCardIndex === undefined) return null;

  const i = clamp(state.playCardIndex|0, 0, cards.length - 1);
  return cards[i] || null;
}

// Returns the scrolling viewport element for cards (your #sheetBody)
function getScrollViewport(){
  if(document.documentElement.classList.contains('crp-integrated')) return null;
  // #sheetBody is now the scroll container (overflow:auto)
  if(el.sheetBody){
    try{
      const cs = getComputedStyle(el.sheetBody);
      if(cs && cs.overflowY && cs.overflowY !== "visible") return el.sheetBody;
    }catch{}
    // even if computedStyle fails, still use it
    return el.sheetBody;
  }
  return null;
}

// Where the "play line" should be (top of the card viewport)
function getHeaderBottomY(){
  const vp = getScrollViewport();
  if(vp){
    const r = vp.getBoundingClientRect();
    // play line = just inside the card scroller (not the sticky header)
    return Math.round(r.top + 10);
  }

  // fallback: old behavior (window scroll)
  const hdr = document.querySelector("header");
  if(!hdr) return 86;
  const r = hdr.getBoundingClientRect();
  return Math.max(0, Math.min(window.innerHeight, r.bottom)) + 8;
}

function getCards(){
  const root = el.sheetInner || el.sheetBody;
  return root ? Array.from(root.querySelectorAll(".card")) : [];
}

function getVisibleCards(){
  const cards = getCards();
  if(cards.length === 0) return [];

  const vp = getScrollViewport();
  if(!vp){
    // fallback: window-based visibility
    const topLine = getHeaderBottomY() - 18;
    const bottomLine = window.innerHeight + 18;

    const vis = [];
    for(const c of cards){
      const r = c.getBoundingClientRect();
      if(r.bottom < topLine) continue;
      if(r.top > bottomLine) continue;
      vis.push(c);
    }
    return vis.length ? vis : [cards[0]];
  }

  // container-based visibility
  const vpr = vp.getBoundingClientRect();
  const topLine = vpr.top - 6;
  const bottomLine = vpr.bottom + 6;

  const vis = [];
  for(const c of cards){
    const r = c.getBoundingClientRect();
    if(r.bottom < topLine) continue;
    if(r.top > bottomLine) continue;
    vis.push(c);
  }
  return vis.length ? vis : [cards[0]];
}

function getNearestVisibleCard(){
  const cards = getCards();
  if(cards.length === 0) return null;

  const yLine = getPlayLineY();
  const sb = el.sheetBody;
  const sbRect = sb ? sb.getBoundingClientRect() : null;

  let best = null;
  let bestDist = Infinity;

  for(const c of cards){
    const r = c.getBoundingClientRect();

    // only consider cards visible inside the sheetBody viewport
    if(sbRect){
      if(r.bottom < sbRect.top) continue;
      if(r.top > sbRect.bottom) continue;
    }else{
      if(r.bottom < yLine || r.top > window.innerHeight) continue;
    }

    const dist = Math.abs(r.top - yLine);
    if(dist < bestDist){
      bestDist = dist;
      best = c;
    }
  }
  return best || cards[0];
}

function getTopVisibleCard(){
  const cards = getCards();
  if(cards.length === 0) return null;

  const sb = el.sheetBody;
  const sbRect = sb ? sb.getBoundingClientRect() : null;
  const stickyHeader = sb ? sb.querySelector('.sheetHeader') : null;
  const stickyH = stickyHeader ? stickyHeader.getBoundingClientRect().height : 0;
  const topLine = sbRect ? (sbRect.top + stickyH + 6) : getHeaderBottomY();
  const bottomLine = sbRect ? (sbRect.bottom - 6) : window.innerHeight;

  let best = null;
  let bestTop = Infinity;

  for(const c of cards){
    const r = c.getBoundingClientRect();

    if(r.bottom <= topLine) continue;
    if(r.top >= bottomLine) continue;

    if(r.top < bestTop){
      bestTop = r.top;
      best = c;
    }
  }

  return best || getCardAtPlayLine() || getNearestVisibleCard() || cards[0];
}


/**
 * Choose the card the play-line is actually on.
 */
function getCardAtPlayLine(){
  const cards = getCards();
  if(cards.length === 0) return null;

  const yLine = getPlayLineY();
  const tol = 24;

  for(const c of cards){
    const r = c.getBoundingClientRect();
    if(r.top <= (yLine + tol) && r.bottom > (yLine - tol)) return c;
  }

  return getNearestVisibleCard() || cards[0];
}

function scrollCardIntoView(card){
  if(!card) return;

  const integrated = document.documentElement.classList.contains("crp-integrated");
  const sb = el.sheetBody;

  // In CRP integrated mode #sheetBody intentionally has overflow:visible, so it
  // cannot consume scrollTop changes. Follow playback on the actual page scroller.
  if(integrated){
    const yLine = getHeaderBottomY();
    const r = card.getBoundingClientRect();
    const targetY = Math.max(0, Math.round(r.top + window.scrollY - yLine - 12));
    try{ window.scrollTo({ top: targetY, behavior:"smooth" }); }
    catch{ window.scrollTo(0, targetY); }
    return;
  }

  // If sheetBody is the scroller, scroll inside it (NOT window)
  if(sb){
    const sbRect = sb.getBoundingClientRect();
    const r = card.getBoundingClientRect();

    // ✅ IMPORTANT: account for the sticky header inside sheetBody
    const stickyHeader = sb.querySelector(".sheetHeader");
    const stickyH = stickyHeader ? stickyHeader.getBoundingClientRect().height : 0;

    // how far the card is from the top of the scroll viewport
    const delta = (r.top - sbRect.top);

    // ✅ pad = sticky header height + a little breathing room
    const pad = Math.round(stickyH + 16);

    // target = current scrollTop + delta - pad
    const target = Math.max(0, Math.round(sb.scrollTop + delta - pad));

    const maxScroll = Math.max(0, sb.scrollHeight - sb.clientHeight);
    sb.scrollTop = Math.min(maxScroll, target);
    return;
  }

  // fallback (window scrolling)
  const yLine = getHeaderBottomY();
  const r2 = card.getBoundingClientRect();
  const cardTopDoc = r2.top + window.scrollY;
  const targetY = Math.max(0, Math.round(cardTopDoc - yLine));
  try{ window.scrollTo({ top: targetY, behavior:"auto" }); }
  catch{ window.scrollTo(0, targetY); }
}

/***********************
Tie utilities (across cards)
***********************/
function getNoteRawFromCell(cell){
  if(!cell) return "";
  return String(cell.dataset?.raw || cell.value || "").trim();
}
function isDotsToken(s){
  const t = String(s || "").trim();
  return (t === "..." || t === "…");
}
function isRepeatToken(s){
  const t = String(s || "").trim();
  return (t === "_");
}
function isTieToken(s){
  return isDotsToken(s) || isRepeatToken(s);
}

function findNextNoteForwardFrom(cardEl, startCellIndexPlus1){
  const cards = getCards();
  if(cards.length === 0) return null;
  const startCardIdx = cards.indexOf(cardEl);
  if(startCardIdx < 0) return null;

  const MAX_BARS_SCAN = 6;
  for(let barOffset = 0; barOffset <= MAX_BARS_SCAN; barOffset++){
    const card = cards[startCardIdx + barOffset];
    if(!card) break;
    const cells = card.querySelectorAll(".noteCell");
    const startIdx = (barOffset === 0) ? startCellIndexPlus1 : 0;
    for(let j = startIdx; j < 8; j++){
      const raw = getNoteRawFromCell(cells[j]);
      if(raw) return { barsAhead: barOffset, cellIndex: j, raw };
    }
  }
  return null;
}

/***********************
NOTE DURATION (your rules)
"eighth": 1/8
"half"  : 4/8 (half-bar) OR next note OR end-of-bar
"bar"   : tie-to-next across cards, else end-of-bar
***********************/
function computeNoteDurEighths(cardEl, cells, nIdx){
  const mode = state.noteLenMode;

  if(mode === "eighth") return 1;

  // Find next NON-empty note cell in SAME bar
  let next = -1;
  for(let j=nIdx+1;j<8;j++){
  const raw = getNoteRawFromCell(cells[j]);
  if(!raw) continue;
  if(isTieToken(raw)) continue;        // skip "_" and "..."
  if(!parseChordToken(raw)) continue;  // skip random text
  next = j;
  break;
}


  if(mode === "half"){
    const blockEnd = (nIdx < 4) ? 4 : 8;
    if(next !== -1 && next < blockEnd){
      return Math.max(1, next - nIdx);
    }
    return Math.max(1, blockEnd - nIdx);
  }

  // mode === "bar"
  if(next !== -1){
    return Math.max(1, next - nIdx);
  }

  const forward = findNextNoteForwardFrom(cardEl, nIdx + 1);
  if(forward){
    const toEndThisBar = 8 - nIdx;
    const fullBarsBetween = Math.max(0, forward.barsAhead - 1) * 8;
    const intoThatBar = (forward.barsAhead >= 1) ? forward.cellIndex : 0;
    const dur = toEndThisBar + fullBarsBetween + intoThatBar;
    return Math.max(1, dur);
  }

  return Math.max(1, 8 - nIdx);
}

/***********************
Instrument playback (CHORD-AWARE)
***********************/
function _normalizeFullPerfPlaySlots(chords){
  const out = Array.from({length:8}, (_,i) => String(Array.isArray(chords) ? (chords[i] || "") : "").trim());
  while(out.length < 8) out.push("");
  return out.slice(0,8);
}

function _computeFullPerfDurEighths(items, itemIndex, nIdx){
  const mode = String(state.noteLenMode || "half");
  if(mode === "eighth") return 1;

  const rows = Array.isArray(items) ? items : [];
  const item = rows[itemIndex] || null;
  const slots = Array.isArray(item?.playSlots) ? item.playSlots : Array(8).fill("");

  let next = -1;
  for(let j = nIdx + 1; j < 8; j++){
    const raw = String(slots[j] || "").trim();
    if(!raw) continue;
    if(isTieToken(raw)) continue;
    if(!parseChordToken(raw)) continue;
    next = j;
    break;
  }

  if(mode === "half"){
    const blockEnd = (nIdx < 4) ? 4 : 8;
    if(next !== -1 && next < blockEnd) return Math.max(1, next - nIdx);
    return Math.max(1, blockEnd - nIdx);
  }

  if(next !== -1) return Math.max(1, next - nIdx);

  const MAX_ROWS_SCAN = 6;
  for(let rowOffset = 1; rowOffset <= MAX_ROWS_SCAN; rowOffset++){
    const ahead = rows[itemIndex + rowOffset];
    if(!ahead) break;
    const aheadSlots = Array.isArray(ahead.playSlots) ? ahead.playSlots : Array(8).fill("");
    for(let j = 0; j < 8; j++){
      const raw = String(aheadSlots[j] || "").trim();
      if(!raw) continue;
      if(isTieToken(raw)) continue;
      if(!parseChordToken(raw)) continue;
      return Math.max(1, (8 - nIdx) + ((rowOffset - 1) * 8) + j);
    }
  }

  return Math.max(1, 8 - nIdx);
}

function _getFullPerfPlaybackRow(){
  const items = Array.isArray(state.fullPerfItems) ? state.fullPerfItems : [];
  if(!items.length) return null;

  let idx = Number(state.fullPerfLineIndex);
  if(!Number.isFinite(idx) || idx < 0 || idx >= items.length){
    idx = clamp(findFirstVisibleFullPerfLineIndex(), 0, Math.max(0, items.length - 1));
  }
  return { items, idx, item: items[idx] || null };
}

function playInstrumentStep(){
  if(!state.instrumentOn) return;

  const eighthMs = Math.max(80, (state.eighthMs || 300));
  const nIdx = state.tick8 % 8;

  if(state.currentSection === "Full"){
    const perf = _getFullPerfPlaybackRow();
    if(!perf || !perf.item) return;

    const slots = Array.isArray(perf.item.playSlots) ? perf.item.playSlots : Array(8).fill("");
    const raw = String(slots[nIdx] || "").trim();
    if(!raw) return;

    if(isDotsToken(raw)){
      if(state.lastChordRaw && parseChordToken(state.lastChordRaw)){
        playSingleNoteForInstrument(state.lastChordRaw, eighthMs);
      }
      return;
    }

    if(isRepeatToken(raw)){
      if(state.lastChordRaw && parseChordToken(state.lastChordRaw)){
        playChordForInstrument(state.lastChordRaw, eighthMs);
      }
      return;
    }

    if(!parseChordToken(raw)) return;

    state.lastChordRaw = raw;
    const durEighths = _computeFullPerfDurEighths(perf.items, perf.idx, nIdx);
    const durMs = Math.max(80, durEighths * (state.eighthMs || 300));
    playChordForInstrument(raw, durMs);
    return;
  }

  // ✅ AutoScroll ON: follow playCardIndex
  // ✅ AutoScroll OFF: play the card currently in view (play-line / nearest visible)
  const card = state.autoScrollOn
    ? (getPlaybackCard() || getCardAtPlayLine() || getNearestVisibleCard())
    : (getCardAtPlayLine() || getNearestVisibleCard());

  if(!card) return;

  const cells = card.querySelectorAll(".noteCell");
  if(!cells[nIdx]) return;

  const raw = cells[nIdx]?.dataset?.raw || getNoteRawFromCell(cells[nIdx]);

  // "..." = single pluck note using LAST chord
  if(isDotsToken(raw)){
    if(state.lastChordRaw && parseChordToken(state.lastChordRaw)){
      playSingleNoteForInstrument(state.lastChordRaw, eighthMs);
    }
    return;
  }

  // "_" = repeat strum using LAST chord
  if(isRepeatToken(raw)){
    if(state.lastChordRaw && parseChordToken(state.lastChordRaw)){
      playChordForInstrument(state.lastChordRaw, eighthMs);
    }
    return;
  }

  // default chord cell = normal strum
  if(!parseChordToken(raw)) return;

  state.lastChordRaw = raw; // remember it for "_" and "..."

  const durEighths = computeNoteDurEighths(card, cells, nIdx);
  const durMs = Math.max(80, durEighths * (state.eighthMs || 300));

  playChordForInstrument(raw, durMs);
}



/***********************
AutoScroll
***********************/
  // ---------- AutoScroll: skip blanks + page (section) advance ----------

const AUTO_SECTIONS = SECTIONS.filter(s => s !== "Full");

function nextAutoSectionName(cur){
  const i = AUTO_SECTIONS.indexOf(cur);
  if(i === -1) return "VERSE 1";
  return AUTO_SECTIONS[(i + 1) % AUTO_SECTIONS.length];
}

// A "blank card" = NO lyrics AND ALL note cells empty
function cardIsBlank(card){
  if(!card) return true;

  const lyr = card.querySelector("textarea.lyrics");
  const hasLyrics = !!(lyr && String(lyr.value || "").trim());

  const noteCells = card.querySelectorAll("input.noteCell");
  let hasNotes = false;
  noteCells.forEach(inp => {
    const raw = String(inp?.dataset?.raw ?? inp?.value ?? "").trim();
    if(raw) hasNotes = true;
  });

  return !(hasLyrics || hasNotes);
}

function firstNonBlankCardIndexInDOM(){
  const cards = getCards();
  for(let i=0;i<cards.length;i++){
    if(!cardIsBlank(cards[i])) return i;
  }
  return null;
}

function nextNonBlankCardIndexAfter(currentIdx){
  const cards = getCards();
  for(let i=(currentIdx+1); i<cards.length; i++){
    if(!cardIsBlank(cards[i])) return i;
  }
  return null; // none after in this section
}

// Check project DATA (not DOM) so we can decide next section without rendering
function lineHasContentData(line){
  if(!line || typeof line !== "object") return false;

  const lyr = String(line.lyrics || "").trim();
  if(lyr) return true;

  const notes = Array.isArray(line.notes) ? line.notes : [];
  for(const n of notes){
    if(String(n || "").trim()) return true;
  }

  const beats = Array.isArray(line.beats) ? line.beats : [];
  for(const b of beats){
    if(String(b || "").trim()) return true;
  }

  return false;
}

function firstContentLineIndexInSection(sec){
  const arr = (state.project && state.project.sections && state.project.sections[sec]) ? state.project.sections[sec] : [];
  for(let i=0;i<arr.length;i++){
    if(lineHasContentData(arr[i])) return i;
  }
  return null;
}

function switchToSectionForAuto(sec){
  // switch tab + rerender, but do NOT kill clock
  state.currentSection = sec;
  state.playCardIndex = null;

  renderTabs();
  renderSheet();
  clearTick();
  applyTick();

  lastActiveCardEl = null;
  lastLyricsTextarea = null;
  refreshRhymesFromActive();
  refreshDisplayedNoteCells();
}


function autoAdvanceOnBar(){
  if(!state.autoScrollOn) return;
  if(state.autoScrollPaused) return;
  if(state.currentSection === "Full") return;

  // only on bar boundary (every 8 eighth-notes) — use visual tick so AutoScroll can re-base
  const t8 = uiTick8();
  if(t8 === 0) return;
  if(t8 % 8 !== 0) return;

  const bar = Math.floor(t8 / 8);
  if(state.lastAutoBar === bar) return;
  state.lastAutoBar = bar;

  // --- 1) Try next non-blank card in CURRENT section (DOM)
  let cards = getCards();
  if(cards.length === 0) return;

  // Ensure playCardIndex is sane
  if(state.playCardIndex === null || state.playCardIndex < 0 || state.playCardIndex >= cards.length){
    const cur = getCardAtPlayLine() || getNearestVisibleCard() || cards[0];
    state.playCardIndex = Math.max(0, cards.indexOf(cur));
  }

  // If current card is blank, jump to first non-blank in this section
  if(cards[state.playCardIndex] && cardIsBlank(cards[state.playCardIndex])){
    const firstIdx = firstNonBlankCardIndexInDOM();
    if(firstIdx !== null){
      state.playCardIndex = firstIdx;
      const next = cards[state.playCardIndex];
      lastActiveCardEl = next;
      scrollCardIntoView(next);
      return;
    }
    // no content in this section at all -> go to next section with content
  }else{
    const nextIdx = nextNonBlankCardIndexAfter(state.playCardIndex);
    if(nextIdx !== null){
      state.playCardIndex = nextIdx;
      const next = cards[state.playCardIndex];
      lastActiveCardEl = next;
      scrollCardIntoView(next);
      return;
    }
    // else: we've reached the end of content in this section -> advance section
  }

  // --- 2) Advance to next SECTION ("page to the right"), loop back to VERSE 1
  // Find next section (cyclic) that has any content
  let sec = nextAutoSectionName(state.currentSection);
  const startSec = sec;

  let foundSec = null;
  let foundIdx = null;

  while(true){
    const idx = firstContentLineIndexInSection(sec);
    if(idx !== null){
      foundSec = sec;
      foundIdx = idx;
      break;
    }
    sec = nextAutoSectionName(sec);
    if(sec === startSec) break; // scanned all
  }

  if(foundSec === null){
    // nothing anywhere — stay put
    return;
  }

  // Switch section + render, then scroll to first content card
  switchToSectionForAuto(foundSec);

  // after render, select the correct card index
  cards = getCards();
  state.playCardIndex = clamp(foundIdx, 0, Math.max(0, cards.length - 1));

  // if for some reason that target card became blank in DOM (rare), fallback to first non-blank
  if(cards[state.playCardIndex] && cardIsBlank(cards[state.playCardIndex])){
    const firstIdx = firstNonBlankCardIndexInDOM();
    if(firstIdx !== null) state.playCardIndex = firstIdx;
  }

  const next = cards[state.playCardIndex];
  if(next && !cardIsBlank(next)){
    lastActiveCardEl = next;
    scrollCardIntoView(next);
  }
}



/***********************
DRUMS + CLOCK (decoupled)
***********************/
function stopBeatClock(){
  if(state.beatTimer){
    clearTimeout(state.beatTimer);
    state.beatTimer = null;
  }
  state.beatClockStartedAtMs = 0;
if(!state.audioSyncOn) stopHorse();


  if(!state.audioSyncOn) clearTick();
}


function shouldClockRun(){
  return !!(state.drumsOn || state.instrumentOn || state.autoScrollOn);
}

/***********************
AUDIO SYNC CLOCK (MP3 is master)
- Beat position comes from audio.currentTime
- tick8 = floor( ( (t - offsetSec) * BPM / 60 ) * 2 )
***********************/
function formatAudioTime(sec){
  const n = Math.max(0, Number(sec) || 0);
  const whole = Math.floor(n);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${String(secs).padStart(2,"0")}`;
}

function parkAudioNativeHost(){
  if(!el.audioNativeHost) return;
  try{
    const homeParent = el.nowPlaying?.parentElement || el.recordingsList?.parentElement;
    if(!homeParent) return;
    if(el.audioNativeHost.parentElement !== homeParent){
      if(el.nowPlaying && el.nowPlaying.parentElement === homeParent){
        el.nowPlaying.insertAdjacentElement("afterend", el.audioNativeHost);
      }else if(el.recordingsList && el.recordingsList.parentElement === homeParent){
        homeParent.insertBefore(el.audioNativeHost, el.recordingsList);
      }else{
        homeParent.appendChild(el.audioNativeHost);
      }
    }
  }catch{}
}

function placeActiveAudioPlayerNearRecording(){
  if(!el.audioNativeHost) return;
  const recId = String(state.audioSyncRecId || "");
  if(!recId){
    parkAudioNativeHost();
    return;
  }

  try{
    const rows = el.recordingsList?.querySelectorAll('[data-recording-rec-id]') || [];
    let slot = null;
    for(const row of rows){
      if(String(row.dataset.recordingRecId || "") === recId){
        slot = row.querySelector('.recordingAudioSlot');
        break;
      }
    }
    if(slot){
      if(el.audioNativeHost.parentElement !== slot) slot.appendChild(el.audioNativeHost);
    }else{
      parkAudioNativeHost();
    }
  }catch{
    parkAudioNativeHost();
  }
}

function updateAudioProgressUI(){
  const a = state.audioSyncAudio;
  const active = !!(a && state.audioSyncRecId);

  // Keep the native progress/seek controls directly above the recording that is playing.
  placeActiveAudioPlayerNearRecording();

  // Native browser media controls are now the single seek UI.
  // They operate directly on the exact HTMLAudioElement that is playing.
  if(el.audioNativeHost){
    el.audioNativeHost.style.display = active ? "block" : "none";
  }
  if(el.audioProgressWrap){
    el.audioProgressWrap.style.display = "none";
  }

  if(!active){
    if(el.audioCurrentTime) el.audioCurrentTime.textContent = "0:00";
    if(el.audioDuration) el.audioDuration.textContent = "0:00";
    return;
  }

  const duration = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0;
  const current = Math.max(0, Math.min(Number(a.currentTime) || 0, duration || Infinity));
  if(el.audioCurrentTime) el.audioCurrentTime.textContent = formatAudioTime(current);
  if(el.audioDuration) el.audioDuration.textContent = formatAudioTime(duration);
}

function updateRecordingPlayButtons(){
  try{
    document.querySelectorAll('[data-audio-play-rec-id]').forEach(btn => {
      const same = String(btn.dataset.audioPlayRecId || "") === String(state.audioSyncRecId || "");
      const paused = !!state.audioSyncPaused || !!state.audioSyncAudio?.paused;
      btn.textContent = (same && state.audioSyncOn && !paused) ? "⏸" : "▶";
      btn.title = (same && state.audioSyncOn && !paused) ? "Pause" : (same && state.audioSyncOn ? "Resume" : "Play");
      btn.setAttribute("aria-label", btn.title);
    });
  }catch{}
}

function setIntegratedBrandRiding(on){
  if(!document.documentElement.classList.contains("crp-integrated")) return;
  ["srpBrandLeft","srpBrandRight"].forEach(id => {
    const img = document.getElementById(id);
    if(!img) return;
    const next = on ? img.dataset.animated : img.dataset.still;
    if(next && img.getAttribute("src") !== next) img.setAttribute("src", next);
  });
}

function refreshIntegratedBrandRiding(){
  const autoRunning = !!state.autoScrollOn && !state.autoScrollPaused;
  const audio = state.audioSyncAudio;
  const audioRunning = !!(state.audioSyncOn && audio && !audio.paused && !audio.ended);
  setIntegratedBrandRiding(autoRunning || audioRunning);
}

function refreshAudioPlaybackUI(){
  updateAudioProgressUI();
  updateRecordingPlayButtons();
  refreshIntegratedBrandRiding();
}

async function toggleAudioSyncFromRec(rec){
  if(!rec || !rec.blob) return;
  const same = state.audioSyncOn && state.audioSyncAudio && String(state.audioSyncRecId || "") === String(rec.id || "");

  if(same){
    const a = state.audioSyncAudio;
    if(!a.paused && !state.audioSyncPaused){
      try{ a.pause(); }catch{}
      state.audioSyncPaused = true;
      if(state.audioSyncRaf){
        cancelAnimationFrame(state.audioSyncRaf);
        state.audioSyncRaf = null;
      }
      stopHorse();
      refreshAudioPlaybackUI();
      return;
    }

    try{
      const ctx = ensureCtx();
      if(ctx && ctx.state === "suspended") await ctx.resume();
    }catch{}
    try{
      await a.play();
      state.audioSyncPaused = false;
      state.lastAudioTick8 = -1;
      state.lastHorseBar = -1;
      if(state.audioSyncRaf) cancelAnimationFrame(state.audioSyncRaf);
      state.audioSyncRaf = requestAnimationFrame(audioSyncFrame);
      refreshAudioPlaybackUI();
    }catch(e){
      alert("Couldn't resume audio. Tap Play again to allow audio.");
    }
    return;
  }

  await startAudioSyncFromRec(rec);
}

function seekActiveAudioTo(sec, opts={}){
  const a = state.audioSyncAudio;
  if(!state.audioSyncOn || !a) return false;

  const duration = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0;
  let target = Number(sec) || 0;
  if(duration > 0) target = clamp(target, 0, duration);
  else target = Math.max(0, target);

  state.audioSeekPreviewSec = target;

  let wrote = false;
  try{
    a.currentTime = target;
    wrote = true;
  }catch(err){
    try{
      if(typeof a.fastSeek === "function"){
        a.fastSeek(target);
        wrote = true;
      }
    }catch{}
  }

  state.lastAudioTick8 = -1;
  state.lastHorseBar = -1;
  const tick8 = audioTickFromTimeSec(target);
  state.tick8 = Math.max(0, tick8);
  clearTick();
  try{ if(shouldTickRun()) applyTick(); }catch{}

  if(el.audioCurrentTime) el.audioCurrentTime.textContent = formatAudioTime(target);
  if(!opts.scrubbing) refreshAudioPlaybackUI();
  return wrote;
}

function waitForAudioSeek(a, target, timeoutMs=700){
  return new Promise((resolve) => {
    if(!a){ resolve(false); return; }

    let done = false;
    const finish = (ok) => {
      if(done) return;
      done = true;
      try{ a.removeEventListener("seeked", onSeeked); }catch{}
      try{ a.removeEventListener("timeupdate", onTimeUpdate); }catch{}
      clearTimeout(timer);
      resolve(ok);
    };
    const closeEnough = () => Math.abs((Number(a.currentTime)||0) - target) < 0.35;
    const onSeeked = () => finish(closeEnough() || true);
    const onTimeUpdate = () => { if(closeEnough()) finish(true); };

    try{ a.addEventListener("seeked", onSeeked, { once:true }); }catch{}
    try{ a.addEventListener("timeupdate", onTimeUpdate); }catch{}

    const timer = setTimeout(() => finish(closeEnough()), timeoutMs);
    if(closeEnough()) finish(true);
  });
}

async function commitActiveAudioSeek(target, shouldResume){
  const a = state.audioSyncAudio;
  if(!state.audioSyncOn || !a) return;

  const duration = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0;
  target = duration > 0 ? clamp(Number(target)||0, 0, duration) : Math.max(0, Number(target)||0);

  // Android is much more reliable when a scripted seek is committed while paused.
  try{ if(!a.paused) a.pause(); }catch{}
  state.audioSyncPaused = true;

  if(state.audioSyncRaf){
    cancelAnimationFrame(state.audioSyncRaf);
    state.audioSyncRaf = null;
  }

  seekActiveAudioTo(target, { scrubbing:true });
  await waitForAudioSeek(a, target);

  // Some Android media stacks report "seeked" before currentTime settles.
  // Re-assert the target once after the seek event as a safety net.
  try{
    if(Math.abs((Number(a.currentTime)||0) - target) > 0.35){
      a.currentTime = target;
      await waitForAudioSeek(a, target, 350);
    }
  }catch{}

  state.audioSeekDragging = false;
  state.audioSeekPreviewSec = null;
  state.lastAudioTick8 = -1;
  state.lastHorseBar = -1;

  if(shouldResume && state.audioSyncOn && state.audioSyncAudio === a){
    try{
      const ctx = ensureCtx();
      if(ctx && ctx.state === "suspended") await ctx.resume();
    }catch{}
    try{
      await a.play();
      state.audioSyncPaused = false;
      state.audioSyncRaf = requestAnimationFrame(audioSyncFrame);
    }catch{
      state.audioSyncPaused = true;
    }
  }else{
    state.audioSyncPaused = true;
  }

  refreshAudioPlaybackUI();
}

function audioSyncStopInternal(){
  state.audioSyncOn = false;
  state.audioSyncPaused = false;
  state.audioSeekDragging = false;
  state.audioSeekPreviewSec = null;
  stopHorse();

  // ✅ disconnect MP3-from-WebAudio routing
  try{
    if(state.audioSyncSource) state.audioSyncSource.disconnect();
  }catch{}
  try{
    if(state.audioSyncGain) state.audioSyncGain.disconnect();
  }catch{}
  state.audioSyncSource = null;
  state.audioSyncGain = null;

  if(state.audioSyncRaf){
    cancelAnimationFrame(state.audioSyncRaf);
    state.audioSyncRaf = null;
  }

  try{
    if(state.audioSyncAudio){
      state.audioSyncAudio.pause();
      state.audioSyncAudio.currentTime = 0;
    }
  }catch{}

  if(state.audioSyncUrl){
    try{ URL.revokeObjectURL(state.audioSyncUrl); }catch{}
  }

  state.audioSyncAudio = null;
  state.audioSyncUrl = null;
  state.audioSyncRecId = null;
  state.lastAudioTick8 = -1;

  if(el.audioNativeHost){
    parkAudioNativeHost();
    try{ el.audioNativeHost.replaceChildren(); }catch{ el.audioNativeHost.innerHTML = ""; }
    el.audioNativeHost.style.display = "none";
  }

  clearTick();
  if(el.nowPlaying) el.nowPlaying.textContent = "—";
  refreshAudioPlaybackUI();
updateAudioButtonsUI();

  // if nothing else running, stop internal clock too
  updateClock();
}

function audioTickFromTimeSec(tSec){
  const bpm = clamp(state.bpm || 95, 40, 240);
  const rel = (tSec - (state.audioSyncOffsetSec || 0));
  if(rel < 0) return -1;
  const beatPos = (rel * bpm) / 60; // quarter-note beats
  const tick8 = Math.floor(beatPos * 2); // 8th notes
  return tick8;
}

function audioSyncFrame(){
  if(!state.audioSyncOn || !state.audioSyncAudio) return;

  const a = state.audioSyncAudio;
  if(a.paused || state.audioSyncPaused){
    state.audioSyncRaf = null;
    refreshAudioPlaybackUI();
    return;
  }
  const t = a.currentTime || 0;

  const tick8 = audioTickFromTimeSec(t);

  if(tick8 !== state.lastAudioTick8){
    state.lastAudioTick8 = tick8;
    state.tick8 = Math.max(0, tick8);
// Horse runs once per BAR during MP3 sync
if(state.tick8 % 8 === 0){
  const bar = Math.floor(state.tick8 / 8);
  if(bar !== state.lastHorseBar){
    state.lastHorseBar = bar;
    triggerHorseRun();
  }
}

    // ✅ same UI pipeline as your internal clock
    try{
      autoAdvanceOnBar();

      // only update tick highlight when allowed
      if(shouldTickRun()){
        clearTick();
        applyTick();
      }

      // We do NOT force drums/instrument on here.
      // If you want them to follow MP3 later, we can add that.
    }catch(err){
      console.error("Audio sync frame error:", err);
    }
  }

  updateAudioProgressUI();
  state.audioSyncRaf = requestAnimationFrame(audioSyncFrame);

}


function stopAudioSync(){
  audioSyncStopInternal();
}

/***********************
Tap BPM (sets project BPM from taps)
***********************/
function tapBpm(){
  const t = performance.now();
  state.tapTimes = (state.tapTimes || []).filter(x => (t - x) < 2500);
  state.tapTimes.push(t);

  if(state.tapTimes.length >= 4){
    const first = state.tapTimes[0];
    const last = state.tapTimes[state.tapTimes.length - 1];
    const beats = state.tapTimes.length - 1;
    const sec = (last - first) / 1000;
    if(sec > 0.2){
      const bpm = clamp(Math.round((beats * 60) / sec), 40, 240);
      state.bpm = bpm;
      if(el.bpmInput) el.bpmInput.value = String(bpm);
      if(state.project){
        state.project.bpm = bpm;
        upsertProject(state.project);
      }
    }
    // keep last tap as new start (feels better)
    state.tapTimes = [state.tapTimes[state.tapTimes.length - 1]];
  }
}

/***********************
Mark Beat 1 at current playback time (offset)
- While audio playing, hit this exactly on beat 1.
- Stores offsetSec into the rec in IndexedDB.
***********************/
async function markBeat1Now(){
  if(!state.audioSyncOn || !state.audioSyncAudio || !state.audioSyncRecId) return;
  const t = state.audioSyncAudio.currentTime || 0;
  state.audioSyncOffsetSec = t;
// ✅ Force immediate re-sync visual + tick baseline
state.tick8 = 0;
state.lastAudioTick8 = -1;
state.lastHorseBar = -1; // ✅ reset horse bar lock
clearTick();
applyTick();

  // save into the rec
  try{
    const all = await dbGetAll();
    const rec = all.find(r => r.id === state.audioSyncRecId);
    if(rec){
      rec.offsetSec = t;
      rec.updatedAt = now();
      await dbPut(rec);
      triggerImmediateCloudSync("recording-offset");
      renderRecordings();
    }
  }catch{}
}

function startBeatClock(){

  if(state.audioSyncOn) return;
  stopBeatClock();
  const bpm = clamp(state.bpm || 95, 40, 240);
  const eighthMs = Math.round((60000 / bpm) / 2);
  state.eighthMs = eighthMs;

  state.tick8 = 0;
  state.lastAutoBar = -1;
  state.lastHorseBar = -1; // ✅ reset so horse runs again
  clearTick();

  const runBeatTick = () => {
    try{
      // move scroll FIRST at bar boundary so audio+screen match
      autoAdvanceOnBar();

      if(shouldTickRun()){
        clearTick();
        applyTick();
      }

      // Horse runs once per BAR
      if(state.tick8 % 8 === 0){
        const bar = Math.floor(state.tick8 / 8);
        if(bar !== state.lastHorseBar){
          state.lastHorseBar = bar;
          triggerHorseRun();
        }
      }

      playInstrumentStep();
      state.tick8++;
    }catch(err){
      console.error("Beat clock error:", err);
      // keep clock alive even if audio fails
      state.tick8++;
    }
  };

  // fire immediately so the first note lands on tap, not one 8th-note late
  runBeatTick();

  const startedAt = performance.now();
  state.beatClockStartedAtMs = startedAt;
  let beatCount = 1;
  const scheduleNext = () => {
    if(state.audioSyncOn) return;
    if(!shouldClockRun()) return;
    const target = startedAt + (beatCount * eighthMs);
    const delay = Math.max(0, target - performance.now());
    state.beatTimer = setTimeout(() => {
      runBeatTick();
      beatCount++;
      scheduleNext();
    }, delay);
  };
  scheduleNext();
}

function updateClock(){
  if(state.audioSyncOn){
  stopBeatClock();
  return;
}
  if(shouldClockRun()){
    if(!state.beatTimer) startBeatClock();
  }else{
    stopBeatClock();
  }
}

function stopPendingDrumQuantize(){
  if(state.drumQuantizeTimer){
    clearTimeout(state.drumQuantizeTimer);
    state.drumQuantizeTimer = null;
  }
}

function getMsUntilNextBarBoundary(){
  const bpm = clamp(state.bpm || 95, 40, 240);
  const eighthMs = Math.round((60000 / bpm) / 2);
  const barMs = eighthMs * 8;

  if(state.audioSyncOn && state.audioSyncAudio){
    const tSec = Number(state.audioSyncAudio.currentTime) || 0;
    const rel = Math.max(0, tSec - (Number(state.audioSyncOffsetSec) || 0));
    const elapsedMs = rel * 1000;
    const intoBar = ((elapsedMs % barMs) + barMs) % barMs;
    const remaining = barMs - intoBar;
    return Math.max(0, Math.round(remaining <= 1 ? barMs : remaining));
  }

  if(state.beatTimer && state.beatClockStartedAtMs){
    const elapsedMs = Math.max(0, performance.now() - Number(state.beatClockStartedAtMs));
    const intoBar = ((elapsedMs % barMs) + barMs) % barMs;
    const remaining = barMs - intoBar;
    return Math.max(0, Math.round(remaining <= 1 ? barMs : remaining));
  }

  return 0;
}


function resetAutoScrollToFirstCardOfActivePage(){
  if(!state.autoScrollOn) return;
  if(state.currentSection === "Full") return;

  const cards = getCards();
  if(!cards.length) return;

  // ✅ Start on the TOP-MOST card that is currently visible in the card viewport.
  // If nothing visible can be resolved, fall back safely.
  const visibleCard = getTopVisibleCard() || getCardAtPlayLine() || getNearestVisibleCard() || cards[0];
  const idx = Math.max(0, cards.indexOf(visibleCard));

  state.playCardIndex = idx;
  state.lastAutoBar = -1; // restart bar-advance guard

  // ✅ Re-base AutoScroll's *visual* beat at the current playback tick (do NOT restart playback)
  state.autoScrollTickOffset = state.tick8;

  const tgt = cards[idx] || cards[0];
  if(tgt) scrollCardIntoView(tgt);

  clearTick();
  applyTick();
}
function stopDrums(){
  stopPendingDrumQuantize();
  if(state.drumTimer){
    clearTimeout(state.drumTimer);
    state.drumTimer = null;
  }
  state.drumsOn = false;
 updateClock();
}

function startDrums(){
  const hadRunningClock = !!(state.audioSyncOn || state.beatTimer);

  stopDrums();
  state.drumsOn = true;
  updateClock();

  resetAutoScrollToFirstCardOfActivePage();

  const bpm = clamp(state.bpm || 95, 40, 240);
  const stepMs = Math.round((60000 / bpm) / 4);
  let step = 0;

  const runDrumStep = () => {
    if(!state.drumsOn) return;
    const s = step % 16;

    if(state.drumStyle === "rock"){
      // 1 Rock - Rustbelt Charge
      if(s === 0 || s === 2 || s === 7 || s === 8 || s === 10 || s === 14) drumHit("kick", (s === 0 || s === 8) ? 1.0 : 0.82);
      if(s === 4 || s === 12) drumHit("snare", 1.0);
      if(s % 2 === 0) drumHit("hat", s === 14 ? 0.82 : 0.74);
      if(s === 15) drumHit("openhat", 0.42);
      if(s === 13) drumHit("tommid", 0.24);
    } else if(state.drumStyle === "hardrock"){
      // 2 Rock - Granite Drive
      if(s === 0 || s === 3 || s === 6 || s === 8 || s === 10 || s === 11 || s === 14) drumHit("kick", (s === 0 || s === 8) ? 1.0 : 0.86);
      if(s === 4 || s === 12) drumHit("snare", 1.04);
      if(s % 2 === 0) drumHit("hat", 0.80);
      if(s === 13) drumHit("tomhi", 0.22);
      if(s === 14) drumHit("tommid", 0.24);
      if(s === 15) drumHit("openhat", 0.48);
    } else if(state.drumStyle === "arena"){
      // 3 Rock - Stadium Riot
      if(s === 0 || s === 5 || s === 8 || s === 10 || s === 11 || s === 14) drumHit("kick", (s === 0 || s === 8) ? 1.0 : 0.84);
      if(s === 4 || s === 12) drumHit("snare", 1.02);
      if(s % 2 === 0) drumHit("hat", 0.72);
      if(s === 7) drumHit("openhat", 0.22);
      if(s === 13) drumHit("tomhi", 0.18);
      if(s === 15) { drumHit("openhat", 0.46); drumHit("tommid", 0.18); }
    } else if(state.drumStyle === "southernrock"){
      // 4 Rock - Diesel Anthem
      if(s === 0 || s === 4 || s === 8 || s === 10 || s === 12 || s === 14) drumHit("kick", (s === 0 || s === 8) ? 0.98 : 0.78);
      if(s === 4 || s === 12) drumHit("snare", 1.0);
      if(s % 2 === 0) drumHit("hat", 0.70);
      if(s === 6) drumHit("openhat", 0.18);
      if(s === 13) drumHit("tommid", 0.20);
      if(s === 15) drumHit("openhat", 0.40);
    } else if(state.drumStyle === "pop"){
      // 5 Pop - Neon Heartbeat
      if(s === 0 || s === 6 || s === 8 || s === 11 || s === 14) drumHit("kick", (s === 0 || s === 8) ? 0.98 : 0.76);
      if(s === 4 || s === 12) drumHit("snare", 0.98);
      if(s % 2 === 0) drumHit("hat", s === 14 ? 0.84 : 0.66);
      if(s % 2 === 1) drumHit("shaker", 0.24);
      if(s === 15) drumHit("openhat", 0.28);
    } else if(state.drumStyle === "popbounce"){
      // 6 Pop - Glitter Runway
      if(s === 0 || s === 5 || s === 8 || s === 13) drumHit("kick", (s === 0 || s === 8) ? 0.96 : 0.74);
      if(s === 4 || s === 12) drumHit("snare", 0.96);
      if(s % 2 === 0 || s === 11 || s === 15) drumHit("hat", 0.72);
      if(s % 2 === 1) drumHit("shaker", 0.28);
      if(s === 13) drumHit("tomhi", 0.20);
      if(s === 15) drumHit("openhat", 0.30);
    } else if(state.drumStyle === "electropop"){
      // 7 Pop - Sunset Circuit
      if(s === 0 || s === 4 || s === 7 || s === 8 || s === 11 || s === 15) drumHit("kick", (s === 0 || s === 8) ? 0.96 : 0.72);
      if(s === 4 || s === 12) drumHit("snare", 0.94);
      if(s === 0 || s === 2 || s === 3 || s === 6 || s === 8 || s === 10 || s === 11 || s === 14) drumHit("hat", 0.60);
      if(s % 2 === 1) drumHit("shaker", 0.22);
      if(s === 15) drumHit("openhat", 0.24);
    } else if(state.drumStyle === "powerpop"){
      // 8 Pop - Sugar Satellite
      if(s === 0 || s === 3 || s === 8 || s === 10 || s === 14) drumHit("kick", (s === 0 || s === 8) ? 0.98 : 0.74);
      if(s === 4 || s === 12) drumHit("snare", 0.96);
      if(s % 2 === 0) drumHit("hat", 0.76);
      if(s % 2 === 1) drumHit("shaker", 0.20);
      if(s === 13) drumHit("tomhi", 0.16);
      if(s === 15) drumHit("openhat", 0.34);
    } else if(state.drumStyle === "rnbsmooth"){
      // 9 R&B - Velvet Tide
      if(s === 0 || s === 7 || s === 8 || s === 10 || s === 14) drumHit("kick", (s === 0 || s === 8) ? 0.98 : 0.72);
      if(s === 4 || s === 12) drumHit("snare", 0.92);
      if(s === 0 || s === 2 || s === 6 || s === 8 || s === 10 || s === 14) drumHit("hat", 0.56);
      if(s % 2 === 1) drumHit("shaker", 0.22);
      if(s === 13) drumHit("tomhi", 0.14);
      if(s === 15) drumHit("openhat", 0.20);
    } else if(state.drumStyle === "rnblate"){
      // 10 R&B - Midnight Silk
      if(s === 0 || s === 3 || s === 8 || s === 11 || s === 14) drumHit("kick", (s === 0 || s === 8) ? 0.96 : 0.70);
      if(s === 4 || s === 12) drumHit("snare", 0.90);
      if(s === 2 || s === 6 || s === 10 || s === 14) drumHit("hat", 0.50);
      if(s === 1 || s === 5 || s === 7 || s === 9 || s === 13 || s === 15) drumHit("shaker", 0.20);
      if(s === 15) drumHit("openhat", 0.18);
    } else if(state.drumStyle === "rap"){
      // 11 Trap - 808 Revenant
      if(s === 0 || s === 3 || s === 8 || s === 10 || s === 14) drumHit("kick", s === 0 || s === 8 ? 1.0 : 0.78);
      if(s === 4 || s === 12) drumHit("snare", 0.98);
      if(s === 1 || s === 2 || s === 3 || s === 5 || s === 6 || s === 7 || s === 9 || s === 10 || s === 11 || s === 13 || s === 14 || s === 15){
        drumHit("hat", (s % 2 === 0) ? 0.48 : 0.36);
      }
      if(s === 13) drumHit("tommid", 0.20);
      if(s === 15) drumHit("openhat", 0.24);
    } else if(state.drumStyle === "trapphantom"){
      // 12 Trap - Phantom Flex
      if(s === 0 || s === 6 || s === 7 || s === 8 || s === 11 || s === 14) drumHit("kick", s === 0 || s === 8 ? 1.0 : 0.76);
      if(s === 4 || s === 12) drumHit("snare", 0.98);
      if(s !== 4 && s !== 12) drumHit("hat", (s % 2 === 0) ? 0.42 : 0.32);
      if(s === 7 || s === 15) drumHit("openhat", 0.22);
    } else if(state.drumStyle === "trapnight"){
      // 13 Trap - Night Snare
      if(s === 0 || s === 2 || s === 8 || s === 9 || s === 11 || s === 14) drumHit("kick", s === 0 || s === 8 ? 0.98 : 0.76);
      if(s === 4 || s === 12) drumHit("snare", 0.98);
      if(s === 1 || s === 2 || s === 3 || s === 5 || s === 6 || s === 7 || s === 9 || s === 10 || s === 11 || s === 13 || s === 14 || s === 15){
        drumHit("hat", (s === 2 || s === 6 || s === 10 || s === 14) ? 0.48 : 0.34);
      }
      if(s === 13) drumHit("tomhi", 0.18);
      if(s === 15) drumHit("openhat", 0.24);
    } else if(state.drumStyle === "trapglide"){
      // 14 Trap - Ghost Drip
      if(s === 0 || s === 5 || s === 8 || s === 10 || s === 13) drumHit("kick", s === 0 || s === 8 ? 0.98 : 0.72);
      if(s === 4 || s === 12) drumHit("snare", 0.96);
      if(s !== 4 && s !== 12) drumHit("hat", (s % 2 === 0) ? 0.38 : 0.30);
      if(s === 11) drumHit("openhat", 0.20);
      if(s === 15) { drumHit("openhat", 0.18); drumHit("tommid", 0.16); }
    } else if(state.drumStyle === "trapriot"){
      // 15 Trap - Southside Hex
      if(s === 0 || s === 3 || s === 6 || s === 8 || s === 10 || s === 14 || s === 15) drumHit("kick", s === 0 || s === 8 ? 1.0 : 0.78);
      if(s === 4 || s === 12) drumHit("snare", 1.0);
      if(s !== 4 && s !== 12) drumHit("hat", (s % 2 === 0) ? 0.44 : 0.32);
      if(s === 13) drumHit("tomhi", 0.16);
      if(s === 15) drumHit("openhat", 0.24);
    } else if(state.drumStyle === "trapstorm"){
      // 16 Trap - Blackout Cartel
      if(s === 0 || s === 2 || s === 8 || s === 10 || s === 11 || s === 14) drumHit("kick", s === 0 || s === 8 ? 1.0 : 0.80);
      if(s === 4 || s === 12) drumHit("snare", 0.98);
      if(s === 1 || s === 2 || s === 3 || s === 5 || s === 6 || s === 7 || s === 9 || s === 10 || s === 11 || s === 13 || s === 14 || s === 15){
        drumHit("hat", (s % 2 === 0) ? 0.46 : 0.34);
      }
      if(s === 13) drumHit("tommid", 0.18);
      if(s === 15) drumHit("openhat", 0.26);
    } else {
      if(s === 0 || s === 2 || s === 8 || s === 10) drumHit("kick", 0.98);
      if(s === 4 || s === 12) drumHit("snare", 0.98);
      if(s % 2 === 0) drumHit("hat", 0.72);
      if(s === 15) drumHit("openhat", 0.24);
    }

    step++;
  };

  const beginDrumLoop = () => {
    if(!state.drumsOn) return;
    stopPendingDrumQuantize();

    runDrumStep();

    const startedAt = performance.now();
    let stepCount = 1;
    const scheduleNext = () => {
      if(!state.drumsOn) return;
      const target = startedAt + (stepCount * stepMs);
      const delay = Math.max(0, target - performance.now());
      state.drumTimer = setTimeout(() => {
        runDrumStep();
        stepCount++;
        scheduleNext();
      }, delay);
    };
    scheduleNext();
  };

  if(hadRunningClock){
    const quantizeDelay = getMsUntilNextBarBoundary();
    if(quantizeDelay > 1){
      state.drumQuantizeTimer = setTimeout(() => {
        state.drumQuantizeTimer = null;
        beginDrumLoop();
      }, quantizeDelay);
      return;
    }
  }

  beginDrumLoop();
}

function stopInstrument(){
  state.instrumentOn = false;
  state.audioToken++; // cancels pending strum timeouts
  updateClock();
}

function startInstrument(){
  state.instrumentOn = true;
  ensureCtx();
  state.audioToken++; // new generation
  updateClock();

  resetAutoScrollToFirstCardOfActivePage();
}
function stopAllMusic(){
  // stops drum sequencer + instrument clocked playback
  stopDrums();
  stopInstrument();

  // stop MP3 sync (horse/tick)
  stopAudioSync();

  // ✅ reset drum pills (remove green)
  if(el.drumSelect) el.drumSelect.value = "off";
  if(el.mDrumSelect) el.mDrumSelect.value = "off";

  // ✅ reset instrument selectors
  if(el.instrumentSelect) el.instrumentSelect.value = "off";
  if(el.mInstrumentSelect) el.mInstrumentSelect.value = "off";

  // clear running modes in state
  state.drumMode = null;
  state.instrumentMode = null;
}
/***********************
UI helpers
***********************/
function setActive(ids, activeId){
  ids.forEach(id => {
    const b = $(id);
    if(!b) return;
    b.classList.toggle("active", id === activeId);
  });
}
function ensureCapoStepToggle(){
  if(!el.capoInput) return;

  // Wrap input + pill together (side-by-side)
  let wrap = document.getElementById("capoStepWrap");
  if(!wrap){
    wrap = document.createElement("span");
    wrap.id = "capoStepWrap";
    wrap.style.display = "inline-flex";
    wrap.style.alignItems = "center";
    wrap.style.gap = "6px";

    const parent = el.capoInput.parentNode;
    parent.insertBefore(wrap, el.capoInput);
    wrap.appendChild(el.capoInput);
  }else{
    if(el.capoInput.parentNode !== wrap) wrap.appendChild(el.capoInput);
  }

  // Create the single pill button if missing
  let btn = document.getElementById("capoStepToggle");
  if(!btn){
    btn = document.createElement("button");
    btn.id = "capoStepToggle";
    btn.type = "button";
    btn.className = "miniIconBtn";
    wrap.appendChild(btn);
  }else{
    if(btn.parentNode !== wrap) wrap.appendChild(btn);
  }


  // Paint pill + input based on mode
  function repaint(){
    const mode = (state.transposeMode === "step") ? "step" : "capo";
    btn.textContent = (mode === "step") ? "STEP" : "CAPO";
    btn.setAttribute("aria-label", btn.textContent);

    // visual
    btn.classList.toggle("on", mode === "step");

    // input behavior
    if(mode === "capo"){
      el.capoInput.step = "1";
      el.capoInput.inputMode = "numeric";
      el.capoInput.value = String(Number.isFinite(state.capo) ? state.capo : 0);
    }else{
      el.capoInput.step = "1";
      el.capoInput.inputMode = "numeric";
      el.capoInput.value = String(Number.isFinite(state.steps) ? state.steps : 0);
    }
  }

  // Always wire once (even if button already existed)
  if(!btn.dataset.wired){
    btn.dataset.wired = "1";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();

      editProject("transposeMode", () => {
        state.transposeMode = (state.transposeMode === "capo") ? "step" : "capo";
        if(state.project) state.project.transposeMode = state.transposeMode;
      });

      repaint();
      refreshDisplayedNoteCells();
      updateKeyFromAllNotes();
      if(state.project) upsertProject(state.project);
      window.CRP_SRP_syncMetaToCrp?.();
    });
  }

  repaint();
}
function renderNoteLenUI(){
  const mode = String(state.noteLenMode || "half");
  if(el.noteLenSelect) el.noteLenSelect.value = mode;
  if(el.mNoteLenSelect) el.mNoteLenSelect.value = mode;
}

function renderInstrumentUI(){
  const value = state.instrumentOn ? String(state.instrument || "piano") : "off";
  if(el.instrumentSelect) el.instrumentSelect.value = value;
  if(el.mInstrumentSelect) el.mInstrumentSelect.value = value;
  renderNoteLenUI();
}

function renderDrumUI(){
  const value = state.drumsOn ? String(state.drumStyle || "rap") : "off";
  if(el.drumSelect) el.drumSelect.value = value;
  if(el.mDrumSelect) el.mDrumSelect.value = value;
}

function getLinkedPlaybackTiming(){
  try{
    if(typeof window.CRP_SRP_getLinkedPlaybackTiming === "function"){
      const t=window.CRP_SRP_getLinkedPlaybackTiming();
      if(t && t.playing) return t;
    }
  }catch{}
  return null;
}

function clearAutoScrollArm(){
  if(state.autoScrollArmTimer){ clearTimeout(state.autoScrollArmTimer); state.autoScrollArmTimer=0; }
  state.autoScrollArmed=false;
}

function runAutoScrollOnNextLinkedBeat(action){
  clearAutoScrollArm();
  const first=getLinkedPlaybackTiming();
  if(!first || !first.playing){ action(); return; }

  // A linked Play press is asynchronous: samples/takes may still be loading for a
  // moment before CRP/BD publishes its exact WebAudio beat clock. Stay armed until
  // that clock is ready; never mistake "clock not ready" for a zero-delay beat.
  state.autoScrollArmed=true;
  updateAutoScrollButtons();

  const armStarted=performance.now();
  const waitForClockAndBeat=()=>{
    if(!state.autoScrollArmed) return;
    const t=getLinkedPlaybackTiming();
    if(!t || !t.playing){
      state.autoScrollArmTimer=0;
      state.autoScrollArmed=false;
      updateAutoScrollButtons();
      action();
      return;
    }
    if(t.ready!==true || !Number.isFinite(Number(t.msUntilNextBeat))){
      // Keep polling while playback is preparing. The timeout is only a safety net;
      // normal startup should publish the clock within a fraction of a second.
      if(performance.now()-armStarted>5000){
        state.autoScrollArmTimer=0;
        state.autoScrollArmed=false;
        updateAutoScrollButtons();
        action();
        return;
      }
      state.autoScrollArmTimer=setTimeout(waitForClockAndBeat,20);
      return;
    }

    const beatMs=Math.max(1,Number(t.beatMs)||1000);
    // Strictly future next beat. Clamp only against bogus values, not to zero.
    let delay=Number(t.msUntilNextBeat);
    if(!Number.isFinite(delay) || delay<=0) delay=beatMs;
    delay=Math.min(beatMs,Math.max(15,delay));
    state.autoScrollArmTimer=setTimeout(()=>{
      state.autoScrollArmTimer=0;
      if(!state.autoScrollArmed) return;
      state.autoScrollArmed=false;
      action();
    },delay);
  };
  waitForClockAndBeat();
}

function updateAutoScrollButtons(){
  const isOn = !!state.autoScrollOn;
  const isPaused = !!state.autoScrollPaused;
  const isArmed = !!state.autoScrollArmed;

  // Idle keeps the original SRP up/down AutoScroll icon.
  // Running becomes Pause, and Paused becomes Resume.
  const mainLabel = isArmed ? "…" : (!isOn ? "⇅" : (isPaused ? "▶" : "❚❚"));
  const mainTitle = isArmed ? "AutoScroll armed for next beat" : (!isOn
    ? "Start AutoScroll"
    : (isPaused ? "Resume AutoScroll" : "Pause AutoScroll"));

  [el.autoPlayBtn, el.mScrollBtn].forEach(btn => {
    if(!btn) return;
    btn.textContent = mainLabel;
    btn.title = mainTitle;
    btn.setAttribute("aria-label", mainTitle);
    btn.classList.toggle("on", isOn || isArmed);
  });

  [el.autoStopBtn, el.mAutoStopBtn].forEach(btn => {
    if(!btn) return;
    btn.style.display = isOn ? "inline-flex" : "none";
    btn.disabled = !isOn;
    btn.title = "Stop AutoScroll";
    btn.setAttribute("aria-label", "Stop AutoScroll");
  });

  // Floating Pause/Resume + Stop: in reach while AutoScroll is on, wherever the page has scrolled.
  if(el.srpAutoFloat){
    const show = isOn || isArmed;
    const label = isArmed ? "…" : (isPaused ? "▶" : "Ⅱ");
    const title = isArmed ? "AutoScroll starts on the next beat (tap to cancel)" : (isPaused ? "Resume AutoScroll" : "Pause AutoScroll");
    const changed = el.srpAutoFloat.hidden === show;
    el.srpAutoFloat.hidden = !show;
    if(el.srpFloatAutoBtn){
      el.srpFloatAutoBtn.textContent = label;
      el.srpFloatAutoBtn.title = title;
      el.srpFloatAutoBtn.setAttribute("aria-label", title);
    }
    if(el.srpFloatAutoStop) el.srpFloatAutoStop.hidden = !isOn;
    if(changed){ try{ scheduleKeyboardDockLayout(); }catch{} }
  }

  updateAudioButtonsUI();
  setRecordUI();
  refreshIntegratedBrandRiding();
}

// Where the Full Song View is scrolled to (page in the suite, the sheet body on its own).
function fullPerfViewTop(){
  if(document.documentElement.classList.contains("crp-integrated")) return window.scrollY || document.documentElement.scrollTop || 0;
  return Number(getFullPerfScrollHost()?.scrollTop) || 0;
}

function pauseAutoScroll(){
  if(!state.autoScrollOn || state.autoScrollPaused) return;

  state.autoScrollPaused = true;
  state.autoScrollPausedUiTick8 = uiTick8();
  state.autoScrollPausedAt = performance.now();
  state.autoScrollPausedViewTop = fullPerfViewTop();
  // If AutoScroll was still gliding to a line, count from where that glide ends, so the glide does not
  // count as "scrolled to another line" on Resume, but scrolling somewhere else straight after pausing does.
  const settleMs = (Number(state.fullPerfProgramScrollUntil) || 0) - Date.now();
  const glide = state.fullPerfProgramScrollTarget, glideTarget = Number(glide?.top);
  if(settleMs > 0 && glide?.until === state.fullPerfProgramScrollUntil && Number.isFinite(glideTarget)){
    state.autoScrollPausedViewTop = glideTarget;
    // Where the glide really settled (the page end can stop it short), unless the view went elsewhere.
    setTimeout(() => {
      const top = fullPerfViewTop();
      if(state.autoScrollPaused && Math.abs(top - glideTarget) <= 40) state.autoScrollPausedViewTop = top;
    }, settleMs + 50);
  }
  if(Number.isInteger(state.fullPerfQueuedLine)){ const q = state.fullPerfQueuedLine; clearFullPerfQueuedLine(); chooseFullPerfLine(q); }

  if(state.currentSection === "Full" && state.fullPerfMode){
    if(state.fullPerfClockStartMs){
      state.fullPerfPausedElapsedMs = Math.max(0, performance.now() - state.fullPerfClockStartMs);
    }
  }

  updateAutoScrollButtons();
}

function resumeAutoScrollNow(){
  if(!state.autoScrollOn || !state.autoScrollPaused) return;

  const frozenUiTick8 = Number(state.autoScrollPausedUiTick8) || 0;

  if(state.currentSection === "Full" && state.fullPerfMode){
    // Rejoin on an exact beat boundary. Preserve the visual line, but restart that
    // line's beat phase from the shared transport beat so scrolling cannot drift.
    state.fullPerfClockStartMs = performance.now();
    state.fullPerfBeatMs = Math.round((60 / clamp(Number(state.bpm)||95, 40, 260)) * 1000);
    state.fullPerfLastBeat4 = -1;
    state.fullPerfPausedElapsedMs = 0;
    // Scrolled to another line while paused: carry on from the line now at the top (beat 1).
    if(Math.abs(fullPerfViewTop() - (Number(state.autoScrollPausedViewTop) || 0)) > 40){
      state.fullPerfLineIndex = findStartFullPerfLineIndexFromViewport();
      clearFullPerfTick();
    }
  }else{
    state.autoScrollTickOffset = state.tick8 - frozenUiTick8;
    state.lastAutoBar = Math.floor(Math.max(0, frozenUiTick8) / 8);
  }

  state.autoScrollPaused = false;
  state.autoScrollPausedAt = 0;
  updateAutoScrollButtons();

  if(state.currentSection !== "Full"){
    clearTick();
    applyTick();
  }
}

function resumeAutoScroll(){
  if(!state.autoScrollOn || !state.autoScrollPaused || state.autoScrollArmed) return;
  runAutoScrollOnNextLinkedBeat(resumeAutoScrollNow);
}

function handleAutoScrollPrimaryAction(){
  if(state.autoScrollArmed){
    clearAutoScrollArm();
    updateAutoScrollButtons();
    return;
  }
  if(!state.autoScrollOn){
    runAutoScrollOnNextLinkedBeat(()=>setAutoScroll(true));
    return;
  }
  if(state.autoScrollPaused){
    resumeAutoScroll();
    return;
  }
  pauseAutoScroll();
}

function setAutoScroll(on){
  if(!on) clearAutoScrollArm();
  state.fullPerfQueuedLine = null;
  state.autoScrollOn = !!on;
  state.autoScrollPaused = false;
  state.autoScrollPausedUiTick8 = 0;
  state.autoScrollPausedAt = 0;

  if(state.autoScrollOn){
    // ✅ If user is on Full, stay on Full (BSP-style Full Song View autoscroll)
    if(state.currentSection === "Full"){
      // ✅ Preserve current scroll position so enabling AutoScroll doesn't jump to the top
      const prevScrollHost =
        getFullPerfScrollHost();
      const prevScrollTop = document.documentElement.classList.contains('crp-integrated')
        ? (window.scrollY || document.documentElement.scrollTop || 0)
        : (Number(prevScrollHost?.scrollTop) || 0);
      // The beat rows are laid out differently from the editor, so note which lyric line is at the top
      // of the screen (below the pinned header) now, and start AutoScroll on that line.
      const editorStart = state.fullPerfMode ? null : editorStartLineFromViewport();

      state.fullPerfMode = true;
      state.fullPerfInitPending = true;
      state.fullPerfLineIndex = NaN; // initialize from visible line AFTER render
      state.fullPerfLastBeat4 = -1;
      state.fullPerfClockStartMs = 0;
      state.fullPerfBeatMs = 0;
      state.fullPerfPausedElapsedMs = 0;
      clearFullPerfTick();

      // Re-render to performance layout so we can highlight boxes
      try{ renderSheet(); }catch{}

      // After DOM updates, restore scrollTop and lock start line to TOP-most visible row
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const host = getFullPerfScrollHost();
          if(document.documentElement.classList.contains('crp-integrated')){
            window.scrollTo(0, prevScrollTop);
          }else if(host){
            host.scrollTop = prevScrollTop;
          }
          // Lock the start line strictly to what is visible at the top of the host right now.
          state.fullPerfUserScrollUntil = 0;
          state.fullPerfLockLineUntil = Date.now() + 650; // prevent scroll handler from overriding during engage
          state.fullPerfProgramScrollUntil = Date.now() + 900; // ignore restore/render scroll events
          const perfItems = Array.isArray(state.fullPerfItems) ? state.fullPerfItems : [];
          if(editorStart && editorStart.total === perfItems.length && perfItems[editorStart.ord]){
            state.fullPerfLineIndex = editorStart.ord;
          }else{
            state.fullPerfLineIndex = findStartFullPerfLineIndexFromViewport();
          }
          // The header goes to the top of the screen and stays there for the whole of AutoScroll, with the
          // start line right under it.
          placeFullPerfRowAtTop(perfItems[state.fullPerfLineIndex]?.rowEl);
          state.fullPerfInitPending = false;
          clearFullPerfTick();

          // ✅ Always start at beat 1 (quadrant 1) of the starting line on engage.
          // This matches BSP: the first highlight on engage is the first quadrant,
          // not wherever the global clock happens to be.
          // ✅ Start Full-perf clock at Beat 1 / Quadrant 1 right now.
          state.fullPerfClockStartMs = performance.now();
          state.fullPerfBeatMs = Math.round((60 / clamp(Number(state.bpm)||95, 40, 260)) * 1000);
          state.fullPerfLastBeat4 = -1;
          state.fullPerfFirstBeat = false;
          // ✅ Ensure Full-view highlight + scroll runs even if the main beat clock is stopped
          // (e.g., MP3 sync is loaded/paused).
          startFullPerfDriver();
          try{ applyFullPerfTick(); }catch{}
        });
      });
    }else{
      state.fullPerfMode = false;
      stopFullPerfDriver();
    }

    // ✅ Do NOT restart playback. We only re-base the *visual* beat + scroll position.
    state.lastAutoBar = -1;
    state.playCardIndex = 0;

    // Re-base visual beat at the CURRENT playback position so UI starts at Beat 1 now
    state.autoScrollTickOffset = state.tick8;

    if(state.currentSection !== "Full") resetAutoScrollToFirstCardOfActivePage();

  }else{
    state.playCardIndex = null;
    state.autoScrollTickOffset = 0;

    // always stop Full perf driver when AutoScroll is OFF
    stopFullPerfDriver();

    // ✅ leaving Full performance mode
    if(state.currentSection === "Full"){
      state.fullPerfMode = false;
      state.fullPerfItems = [];
      state.fullPerfLineIndex = 0;
      state.fullPerfLastBeat4 = -1;
      state.fullPerfClockStartMs = 0;
      state.fullPerfBeatMs = 0;
      state.fullPerfPausedElapsedMs = 0;
      clearFullPerfTick();
      stopFullPerfDriver();
      try{ renderSheet(); }catch{}
    }

    // If MP3 sync is playing, stop the highlight immediately when AutoScroll OFF
    if(state.audioSyncOn){
      clearTick();
    }
  }

  updateAutoScrollButtons();

  // ✅ start/stop the beat clock based on AutoScroll
  updateClock();
}



const SRP_PANEL_HIDDEN_KEY = "srp-setup-controls-hidden-v1";
function setPanelHidden(hidden){
  if(!el.panelBody || !el.togglePanelBtn || !el.miniBar) return;
  el.panelBody.classList.toggle("hidden", hidden);
  el.togglePanelBtn.textContent = hidden ? "Show" : "Hide";
  el.togglePanelBtn.setAttribute("aria-expanded", String(!hidden));
  el.miniBar.classList.toggle("show", hidden);
  try{ localStorage.setItem(SRP_PANEL_HIDDEN_KEY, hidden ? "1" : "0"); }catch{}

  updateAudioButtonsUI();
  setRecordUI();
}
function restorePanelHiddenState(){
  if(!el.panelBody || !el.togglePanelBtn || !el.miniBar) return;
  let hidden=false;
  try{ hidden=localStorage.getItem(SRP_PANEL_HIDDEN_KEY)==="1"; }catch{}
  setPanelHidden(hidden);
}

// Re-apply the saved preference when SRP is restored from browser navigation/BFCache.
window.addEventListener("pageshow", () => {
  try{ restorePanelHiddenState(); }catch{}
});

function setRecordUI(){
  if(el.mRecordBtn){
    el.mRecordBtn.classList.add("iconCircle","recCircle");
    el.mRecordBtn.classList.remove("btn","rec");
    el.mRecordBtn.classList.toggle("recording", state.isRecording);
    el.mRecordBtn.textContent = "";
    el.mRecordBtn.style.width = "";
    el.mRecordBtn.style.minWidth = "";
    el.mRecordBtn.style.height = "";
    el.mRecordBtn.style.padding = "";
    el.mRecordBtn.style.fontSize = "0";
    el.mRecordBtn.style.flex = "0 0 auto";
    el.mRecordBtn.title = state.isRecording ? "Stop Recording" : "Record";
    el.mRecordBtn.setAttribute("aria-label", el.mRecordBtn.title);
  }

  // Big record button is ICON-ONLY (CSS draws dot/square)
  if(el.recordBtn){
    el.recordBtn.classList.toggle("recording", state.isRecording);
    el.recordBtn.textContent = ""; // ✅ never overwrite icon
    el.recordBtn.title = state.isRecording ? "Stop Recording" : "Record";
    el.recordBtn.setAttribute("aria-label", el.recordBtn.title);
  }
}


/***********************
Tabs + editor
***********************/
function ensureSectionArray(sec){
  if(sec === "Full") return [];
  if(!state.project.sections[sec]) state.project.sections[sec] = [];

  // ✅ keep at least 1 card
  while(state.project.sections[sec].length < MIN_LINES_PER_SECTION){
    state.project.sections[sec].push(newLine());
  }
  return state.project.sections[sec];
}

function renderTabs(){
  // ✅ Tabs are removed (Beat Sheet Pro style)
  if(el.tabs){
    el.tabs.innerHTML = "";
    el.tabs.classList.add("hidden");
  }
}

function countSyllablesInline(text){
  const s = String(text||"").toLowerCase().replace(/[^a-z\s']/g," ").trim();
  if(!s) return 0;
  const words = s.split(/\s+/).filter(Boolean);
  let total = 0;
  for(const w0 of words){
    let w = w0.replace(/'s$/,"").replace(/'$/,"");
    if(!w) continue;
    w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/,"");
    w = w.replace(/^y/,"");
    const m = w.match(/[aeiouy]{1,2}/g);
    total += m ? m.length : 1;
  }
  return total;
}
/***********************
MANUAL SPLIT OVERRIDE ("/")
- If the lyrics contains "/", that line uses manual split into 4 beat boxes.
- AutoSplit stays active, but manual overrides that one line.
Examples:
  "I was / made for / more than / this"
  "/ intro / hook /"  (leading/trailing slashes OK)
***********************/
function manualBeatsFromSlashes(lyrics){
  const s = String(lyrics || "");
  if(!s.includes("/")) return null;

  // split by "/" and trim; keep meaningful parts
  let parts = s.split("/").map(x => String(x || "").trim());

  // If user does "a / b / c / d" you get 4 parts.
  // If they do "a/b/c/d" also fine.
  // Remove empty chunks at ends (from leading/trailing slashes)
  while(parts.length && !parts[0]) parts.shift();
  while(parts.length && !parts[parts.length-1]) parts.pop();

  // If nothing meaningful, treat as "no manual"
  if(!parts.length) return null;

  // Force exactly 4 boxes
  if(parts.length > 4){
    // join extras into box 4
    const head = parts.slice(0, 3);
    const tail = parts.slice(3).join(" ").trim();
    parts = [...head, tail];
  }else if(parts.length < 4){
    while(parts.length < 4) parts.push("");
  }

  return parts.map(x => String(x || "").trim());
}

// Syllable colours per genre. Counts are per lyric line (one card line).
// green = the sweet spot, yellow = workable but a little short or long, red = outside yellow.
// Rap keeps the original rules (green 8–13, yellow 6–7 and 14–15, red 1–5 and 16+).
const SYLL_GENRE_KEY = "srp-syllable-genre-v1";
const SYLL_GENRES = [
  { id:"rap",     short:"RAP",   label:"Hip-hop / Rap",          green:[8,13], yellow:[6,15], why:"Fast, packed flows: 8–13 syllables a bar." },
  { id:"pop",     short:"POP",   label:"Pop",                    green:[6,10], yellow:[4,12], why:"Short, catchy, singable lines." },
  { id:"rock",    short:"ROCK",  label:"Rock",                   green:[5,9],  yellow:[4,11], why:"Punchy lines with room to belt." },
  { id:"country", short:"CNTRY", label:"Country",                green:[7,11], yellow:[5,13], why:"Storytelling lines carry more words." },
  { id:"rnb",     short:"R&B",   label:"R&B / Soul",             green:[5,9],  yellow:[3,11], why:"Fewer words, room for runs and melisma." },
  { id:"worship", short:"WRSHP", label:"Worship / Gospel",       green:[6,9],  yellow:[4,11], why:"Easy for a congregation to sing together (hymn lines run 6–8)." },
  { id:"ballad",  short:"BALLD", label:"Ballad",                 green:[4,8],  yellow:[3,10], why:"Slow, held notes: fewer syllables per line." },
  { id:"folk",    short:"FOLK",  label:"Folk / Singer-songwriter", green:[7,12], yellow:[5,14], why:"Conversational, word-rich verses." },
  { id:"edm",     short:"EDM",   label:"EDM / Dance",            green:[3,7],  yellow:[2,9],  why:"Short hooks and chants that repeat." }
];
const SYLL_GENRE_DEFAULT = "rap";
function syllGenreById(id){
  return SYLL_GENRES.find(g => g.id === id) || null;
}
function deviceSyllGenre(){
  try{
    const v = localStorage.getItem(SYLL_GENRE_KEY);
    if(syllGenreById(v)) return v;
  }catch{}
  return SYLL_GENRE_DEFAULT;
}
// The song's own genre wins; a song that never picked one uses the last genre picked on this device.
function activeSyllGenre(){
  const own = syllGenreById(state?.project?.syllGenre);
  return own || syllGenreById(deviceSyllGenre()) || SYLL_GENRES[0];
}
function syllRangeText(g){
  const [gl, gh] = g.green, [yl, yh] = g.yellow;
  const parts = [];
  if(yl < gl) parts.push(yl === gl - 1 ? `${yl}` : `${yl}–${gl - 1}`);
  if(yh > gh) parts.push(gh + 1 === yh ? `${yh}` : `${gh + 1}–${yh}`);
  return `green ${gl}–${gh}, yellow ${parts.join(" and ")}, red ${yl > 1 ? (yl === 2 ? "1" : `1–${yl - 1}`) + " and " : ""}${yh + 1}+`;
}
function syllToneClassFor(n, g){
  n = n|0;
  if(n <= 0) return "sylGreen"; // empty line: no warning
  if(n >= g.green[0] && n <= g.green[1]) return "sylGreen";
  if(n >= g.yellow[0] && n <= g.yellow[1]) return "sylYellow";
  return "sylRed";
}
function syllToneClass(n){
  return syllToneClassFor(n, activeSyllGenre());
}
// Recolour every count already on screen (cards, Full view, performance view) without a re-render.
function recolorSyllableCounts(){
  const g = activeSyllGenre();
  document.querySelectorAll(".syllPill, .fullLineSyllable, .fullPerfSyllable").forEach(node => {
    const m = String(node.textContent || "").match(/\d+/);
    if(!m) return;
    node.classList.remove("sylRed","sylYellow","sylGreen");
    node.classList.add(syllToneClassFor(parseInt(m[0], 10), g));
  });
}
function syncSyllGenrePicker(){
  const g = activeSyllGenre();
  const sel = document.getElementById("syllGenreSelect");
  if(sel && sel.value !== g.id) sel.value = g.id;
  const short = document.getElementById("syllGenreShort");
  if(short) short.textContent = g.short;
  const wrap = document.getElementById("syllGenrePick");
  if(wrap){
    wrap.title = `Syllable colours: ${g.label} (${syllRangeText(g)} syllables per line)`;
    wrap.dataset.genre = g.id;
  }
}
function setSyllGenre(id){
  const g = syllGenreById(id);
  if(!g) return;
  try{ localStorage.setItem(SYLL_GENRE_KEY, g.id); }catch{}
  if(state.project && state.project.syllGenre !== g.id){
    state.project.syllGenre = g.id;
    upsertProject(state.project);
  }
  syncSyllGenrePicker();
  recolorSyllableCounts();
  try{ srpGenreToast(`${g.label}: ${syllRangeText(g)} syllables per line. ${g.why}`); }catch{}
}
function srpGenreToast(text){
  let t = document.getElementById("syllGenreToast");
  if(!t){
    t = document.createElement("div");
    t.id = "syllGenreToast";
    t.className = "syllGenreToast";
    t.setAttribute("role", "status");
    t.setAttribute("aria-live", "polite");
    document.body.appendChild(t);
  }
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(srpGenreToast._timer);
  srpGenreToast._timer = setTimeout(() => t.classList.remove("show"), 4200);
}
function wireSyllGenrePicker(){
  const sel = document.getElementById("syllGenreSelect");
  if(!sel || sel.dataset.wired) return;
  sel.dataset.wired = "1";
  sel.textContent = "";
  for(const g of SYLL_GENRES){
    const opt = document.createElement("option");
    opt.value = g.id;
    opt.textContent = `${g.label} (green ${g.green[0]}–${g.green[1]})`;
    sel.appendChild(opt);
  }
  sel.addEventListener("change", () => setSyllGenre(sel.value));
  syncSyllGenrePicker();
}

// Full Song View syllable counts + beat-boundary dividers.
// Reuses the exact card-view syllable counter / beat splitter and an invisible
// mirror so positions follow the browser's real wrapping on phones.
function _fullBeatBoundaryCharIndexes(rawLine){
  const raw = String(rawLine || "");
  const lyric = raw.trim();
  if(!lyric || _fullPerf_isHeadingLine(lyric) || _fullPerf_isChordLine(lyric)) return [];

  // Manual slash splits are already the card-view override. The slash itself
  // is the exact between-beat boundary in Full view.
  if(lyric.includes("/")){
    const out = [];
    for(let i=0;i<raw.length;i++){
      if(raw[i] === "/") out.push(i);
      if(out.length >= 3) break;
    }
    return out;
  }

  const beats = autosplitBeatsFromLyrics(lyric);
  const beatWordCounts = beats.map(b => tokenizeWords(b).length);
  const wantedWordEnds = [];
  let cumulative = 0;
  for(let i=0;i<3;i++){
    cumulative += Number(beatWordCounts[i] || 0);
    if(cumulative > 0) wantedWordEnds.push(cumulative);
  }
  if(!wantedWordEnds.length) return [];

  // Locate each word's end in the original line so punctuation/spacing still
  // measures exactly like the textarea text.
  const wordEnds = [];
  const re = /\S+/g;
  let m;
  while((m = re.exec(raw))){
    wordEnds.push(m.index + m[0].length);
  }

  return wantedWordEnds
    .map(wordCount => wordEnds[wordCount - 1])
    .filter((idx, i, arr) => Number.isFinite(idx) && idx > 0 && idx < raw.length && arr.indexOf(idx) === i)
    .slice(0,3);
}

// The overlay (line numbers, beat lines, syllable counts, AutoScroll anchors) is measured at the textarea's
// width. When that width changes (phone rotated, window resized, side panel) or fonts finish loading, the
// lyrics wrap differently, so re-measure; otherwise everything lines up with the old wrapping.
let fullOverlayResizeObs = null, fullOverlayRaf = 0;
const fullOverlayPending = new Set();
function refreshFullTextareaLayout(ta){
  if(!ta || !ta.isConnected) return;
  autosizeTextarea(ta);
  refreshFullSectionSyllableOverlay(ta, ta.parentElement?.querySelector(".fullSectionSyllableOverlay"));
}
function scheduleFullOverlayRefresh(ta){
  if(ta) fullOverlayPending.add(ta);
  if(fullOverlayRaf) return;
  fullOverlayRaf = requestAnimationFrame(() => {
    fullOverlayRaf = 0;
    const list = fullOverlayPending.size ? Array.from(fullOverlayPending) : Array.from(document.querySelectorAll("textarea.fullSectionText"));
    fullOverlayPending.clear();
    list.forEach(refreshFullTextareaLayout);
  });
}
function watchFullTextareaWidth(ta){
  if(!ta || typeof ResizeObserver !== "function") return;
  if(!fullOverlayResizeObs){
    fullOverlayResizeObs = new ResizeObserver((entries) => {
      for(const entry of entries){
        const t = entry.target;
        if(!t.isConnected){ fullOverlayResizeObs.unobserve(t); continue; }
        // Only a width other than the one the overlay was measured at changes the wrapping
        // (height changes from autosize are ignored).
        const ov = t.parentElement?.querySelector(".fullSectionSyllableOverlay");
        if(ov && Number(ov.dataset.measuredWidth) !== Math.round(t.getBoundingClientRect().width)) scheduleFullOverlayRefresh(t);
      }
    });
  }
  fullOverlayResizeObs.observe(ta);
}
try{
  document.fonts?.ready?.then(() => scheduleFullOverlayRefresh());
  document.fonts?.addEventListener?.("loadingdone", () => scheduleFullOverlayRefresh());
}catch{}
window.addEventListener("orientationchange", () => setTimeout(() => scheduleFullOverlayRefresh(), 250));

function refreshFullSectionSyllableOverlay(ta, overlay){
  if(!ta || !overlay) return;
  const text = String(ta.value || "").replace(/\r\n/g,"\n").replace(/\r/g,"\n");
  const lines = text.split("\n");
  overlay.innerHTML = "";

  let cs;
  try{ cs = getComputedStyle(ta); }catch{ cs = null; }
  if(!cs) return;

  overlay.dataset.measuredWidth = String(Math.round(ta.getBoundingClientRect().width));

  // Build an invisible textarea-width mirror so browser wrapping—not a
  // character-width estimate—decides where lyric text, beat boundaries, and
  // syllable counts actually land.
  const mirror = document.createElement("div");
  mirror.setAttribute("aria-hidden", "true");
  mirror.style.position = "absolute";
  mirror.style.left = "0";
  mirror.style.top = "0";
  mirror.style.visibility = "hidden";
  mirror.style.pointerEvents = "none";
  mirror.style.boxSizing = cs.boxSizing || "border-box";
  mirror.style.width = `${ta.getBoundingClientRect().width || ta.clientWidth || 0}px`;
  mirror.style.paddingTop = cs.paddingTop;
  mirror.style.paddingRight = cs.paddingRight;
  mirror.style.paddingBottom = cs.paddingBottom;
  mirror.style.paddingLeft = cs.paddingLeft;
  mirror.style.borderTopWidth = cs.borderTopWidth;
  mirror.style.borderRightWidth = cs.borderRightWidth;
  mirror.style.borderBottomWidth = cs.borderBottomWidth;
  mirror.style.borderLeftWidth = cs.borderLeftWidth;
  mirror.style.borderStyle = "solid";
  mirror.style.fontFamily = cs.fontFamily;
  mirror.style.fontSize = cs.fontSize;
  mirror.style.fontWeight = cs.fontWeight;
  mirror.style.fontStyle = cs.fontStyle;
  mirror.style.letterSpacing = cs.letterSpacing;
  mirror.style.lineHeight = cs.lineHeight;
  mirror.style.textTransform = cs.textTransform;
  mirror.style.textIndent = cs.textIndent;
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.overflowWrap = "break-word";
  mirror.style.wordBreak = "break-word";

  const markers = [];

  lines.forEach((raw) => {
    const row = document.createElement("div");
    row.style.display = "block";
    row.style.minHeight = cs.lineHeight;
    row.style.whiteSpace = "pre-wrap";
    row.style.overflowWrap = "break-word";
    row.style.wordBreak = "break-word";

    const visibleText = String(raw || "").replace(/\s+$/g, "");
    const boundaryIndexes = _fullBeatBoundaryCharIndexes(visibleText);
    const boundaryMarkers = [];
    let cursor = 0;

    boundaryIndexes.forEach((charIndex) => {
      const safeIndex = clamp(Number(charIndex) || 0, cursor, visibleText.length);
      if(safeIndex > cursor) row.appendChild(document.createTextNode(visibleText.slice(cursor, safeIndex)));

      const bm = document.createElement("span");
      bm.style.display = "inline-block";
      bm.style.width = "0";
      bm.style.height = "1em";
      bm.style.padding = "0";
      bm.style.margin = "0";
      row.appendChild(bm);
      boundaryMarkers.push(bm);

      cursor = safeIndex;
    });
    if(cursor < visibleText.length) row.appendChild(document.createTextNode(visibleText.slice(cursor)));

    const marker = document.createElement("span");
    marker.style.display = "inline-block";
    marker.style.width = "0";
    marker.style.height = "1em";
    marker.style.padding = "0";
    marker.style.margin = "0";
    row.appendChild(marker);
    mirror.appendChild(row);

    markers.push({ raw, row, marker, boundaryMarkers });
  });

  overlay.appendChild(mirror);
  const overlayRect = overlay.getBoundingClientRect();
  // Bar/line numbers sit in the textarea's left padding: lyric lines only (blank lines, chord rows and
  // headings are not counted), starting again at 1 after a heading inside the section.
  const padLeft = parseFloat(cs.paddingLeft) || 0;
  const borderLeft = parseFloat(cs.borderLeftWidth) || 0;
  let lineNo = 0;

  markers.forEach(({raw, row, marker, boundaryMarkers}) => {
    const lyric = String(raw || "").trim();
    if(!lyric) return;
    if(_fullPerf_isHeadingLine(lyric)){ lineNo = 0; return; }
    if(_fullPerf_isChordLine(lyric)) return;

    lineNo++;
    const rr = row.getBoundingClientRect();
    // Invisible anchor on every line AutoScroll turns into a beat row, so AutoScroll can start on the
    // line that is at the top of the screen (see editorStartLineFromViewport).
    const anchor = document.createElement("span");
    anchor.className = "fullLineAnchor";
    anchor.setAttribute("aria-hidden", "true");
    anchor.style.cssText = `position:absolute;left:0;width:0;height:0;overflow:hidden;pointer-events:none;top:${Math.round(rr.top - overlayRect.top)}px;`;
    overlay.appendChild(anchor);
    if(padLeft >= 7){
      const num = document.createElement("span");
      num.className = "fullLineNo";
      num.textContent = String(lineNo);
      num.setAttribute("aria-hidden", "true");
      num.style.left = `${Math.max(0, Math.round(borderLeft) - 1)}px`;
      num.style.width = `${Math.max(6, Math.round(padLeft - 2))}px`;
      num.style.top = `${Math.round(rr.top - overlayRect.top)}px`;
      num.style.height = cs.lineHeight;
      num.style.lineHeight = cs.lineHeight;
      overlay.appendChild(num);
    }

    // Three subtle dividers = the same four beat groupings used on the cards.
    boundaryMarkers.forEach((bm) => {
      const br = bm.getBoundingClientRect();
      const divider = document.createElement("span");
      divider.className = "fullBeatDivider";
      divider.setAttribute("aria-hidden", "true");
      divider.style.left = `${Math.round(br.left - overlayRect.left + 3)}px`;
      divider.style.top = `${Math.round(br.top - overlayRect.top + 2)}px`;
      overlay.appendChild(divider);
    });

    const n = countSyllablesInline(lyric);
    if(!n) return;

    const mr = marker.getBoundingClientRect();
    const badge = document.createElement("span");
    badge.className = `fullLineSyllable ${syllToneClass(n)}`;
    badge.textContent = String(n);
    badge.setAttribute("aria-label", `${n} syllables`);
    badge.style.left = `${Math.round(mr.left - overlayRect.left + 6)}px`;
    badge.style.top = `${Math.round(mr.top - overlayRect.top)}px`;
    overlay.appendChild(badge);
  });

  mirror.remove();
}

function appendFullPerfSyllableCount(boxes, lyric){
  if(!Array.isArray(boxes) || !boxes.length) return;
  const n = countSyllablesInline(lyric || "");
  if(!n) return;
  let target = null;
  for(let i=boxes.length-1;i>=0;i--){
    if(String(boxes[i]?.textContent || "").trim()){ target = boxes[i]; break; }
  }
  target = target || boxes[boxes.length-1];
  if(!target) return;
  const badge = document.createElement("span");
  badge.className = `fullPerfSyllable ${syllToneClass(n)}`;
  badge.textContent = String(n);
  target.appendChild(badge);
}


const chordRowClipboard = { notes: Array(8).fill("") };

function getLineNotes8(line){
  const src = (line && Array.isArray(line.notes)) ? line.notes : [];
  return Array.from({length:8}, (_,i)=> String(src[i] ?? "").trim());
}

function setLineNotes8(line, notes){
  if(!line) return;
  line.notes = Array.from({length:8}, (_,i)=> String((notes && notes[i]) ?? "").trim());
}

function copyChordRowFromLine(line){
  chordRowClipboard.notes = getLineNotes8(line);
}

function hasChordClipboard(){
  return getLineNotes8({notes: chordRowClipboard.notes}).some(Boolean);
}

function pasteChordRowToLine(line){
  if(!line || !hasChordClipboard()) return false;
  setLineNotes8(line, chordRowClipboard.notes);
  return true;
}

function repeatPreviousChordRow(arr, idx, line){
  if(!Array.isArray(arr) || !line) return false;
  const prev = arr[idx - 1];
  if(!prev) return false;
  const prevNotes = getLineNotes8(prev);
  if(!prevNotes.some(Boolean)) return false;
  setLineNotes8(line, prevNotes);
  return true;
}

function parseInlineChordMapFromLyricsText(text){
  const raw = String(text || "");
  if(!raw.trim()) return null;

  const CHORD_TOKEN_RE = /^([A-G](?:#|b)?)(?:(?:maj|min|m|dim|aug|\+|sus|add)?(?:2|4|5|6|7|9|11|13)?(?:maj7|M7|m7|m9|m11|m13|sus2|sus4|add9|add11|add13|dim7|hdim7|m7b5)?(?:b5|#5|b9|#9|b11|#11|b13|#13)?)?(?:\/[A-G](?:#|b)?)?$|^N\.?C\.?$/i;
  const normalizeTok = (tok) => String(tok || "")
    .trim()
    .replace(/^[\[\(\{]+/, "")
    .replace(/[\]\)\}]+$/, "")
    .replace(/♯/g, "#")
    .replace(/♭/g, "b")
    .replace(/[\.,;:]+$/g, "")
    .replace(/\s+/g, "");
  const isChordLike = (tok) => CHORD_TOKEN_RE.test(normalizeTok(tok));
  const parsePositional = (tok) => {
    const s = normalizeTok(tok);
    const m = s.match(/^([1-8])(.+)$/);
    if(!m) return null;
    const chord = normalizeTok(m[2] || "");
    if(!isChordLike(chord)) return null;
    return { slot: clamp(parseInt(m[1], 10) - 1, 0, 7), chord };
  };

  const slots = Array(8).fill("");
  let found = false;
  let cleaned = raw;

  cleaned = cleaned.replace(/[\[\(\{]\s*([^\]\)\}]+?)\s*[\]\)\}]/g, (m, inner) => {
    const tok = normalizeTok(inner);
    if(!tok) return " ";
    if(isChordLike(tok)){
      found = true;
      const firstEmpty = slots.findIndex(v => !v);
      if(firstEmpty >= 0) slots[firstEmpty] = tok;
    }
    return " ";
  });

  cleaned = cleaned.replace(/(^|\s)([1-8])([A-Ga-g](?:#|b)?[^\s]*)/g, (m, lead, pos, body) => {
    const parsed = parsePositional(String(pos || "") + String(body || ""));
    if(parsed){
      found = true;
      slots[parsed.slot] = parsed.chord;
      return lead || " ";
    }
    return m;
  });

  cleaned = cleaned.replace(/\s{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return found ? { cleaned, slots } : null;
}

function applyChordRowUiRefresh(card, line, noteInputs){
  try{
    const inputs = Array.isArray(noteInputs) && noteInputs.length
      ? noteInputs
      : Array.from((card || document).querySelectorAll?.('.noteCell') || []);
    const notes = getLineNotes8(line);
    for(let i=0;i<8;i++){
      const inp = inputs[i];
      if(!inp) continue;
      inp.dataset.raw = notes[i] || '';
      inp.value = (state.capo ? transposeChordName(notes[i] || '', state.capo) : (notes[i] || ''));
    }
  }catch{}
  updateKeyFromAllNotes();
  refreshDisplayedNoteCells();
}

function updateSyllPill(pillEl, lyrics){
  if(!pillEl) return;
  const n = countSyllablesInline(lyrics || "");
  pillEl.textContent = "Syllables: " + n;

  pillEl.classList.remove("sylRed","sylYellow","sylGreen");
  pillEl.classList.add(syllToneClass(n));
}

function applyBeatsFromLyrics(lineObj){
  if(!lineObj) return;
  if(!state.autoSplit) return;

  const lyric = String(lineObj.lyrics || "");
  const manual = manualBeatsFromSlashes(lyric);

  // Manual override if "/" is present, otherwise normal autosplit
  lineObj.beats = manual ? manual : autosplitBeatsFromLyrics(lyric);
}

/***********************
AutoSplit
***********************/
function tokenizeWords(text){
  return String(text||"")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}
function estimateSyllablesWord(w){
  return Math.max(1, countSyllablesInline(w));
}

function autosplitBeatsFromLyrics(lyrics){
  const words = tokenizeWords(lyrics);
  if(words.length === 0) return ["","","",""];

  const sylCounts = words.map(estimateSyllablesWord);
  const totalSyl = sylCounts.reduce((a,b)=>a+b,0);
  const target = Math.max(1, Math.ceil(totalSyl / 4));

  const boxes = [[],[],[],[]];
  let bi = 0;
  let acc = 0;

  for(let i=0;i<words.length;i++){
    const w = words[i];
    const s = sylCounts[i];

    const remainingWords = words.length - i;
    const remainingBoxes = 4 - bi;

    if(bi < 3 && remainingWords === remainingBoxes && boxes[bi].length > 0){
      bi++;
      acc = 0;
    }

    if(bi < 3 && acc >= target && boxes[bi].length > 0){
      bi++;
      acc = 0;
    }

    boxes[bi].push(w);
    acc += s;
  }

  return boxes.map(arr => arr.join(" ").trim());
}

// ===============================
// Full Song View (BSP-match) helpers
// - In Full Song View performance mode we MUST behave like BSP:
//   • Treat paragraph blocks (separated by blank lines) as ONE "bar"
//   • From each bar, pick ONE lyric line (skip headings/chord-only)
//   • Prefer FIRST eligible line that contains "/" (manual split)
//   • Split into 4 beat boxes without splitting words (BSP algorithm)
// ===============================
function _fullPerf_isHeadingLine(line){
  return !!importHeadingTitleFromLine(line);
}

function _fullPerf_isChordLine(line){
  const t = String(line||"").trim();
  if(!t) return true;
  if(/^[-_]{3,}$/.test(t)) return true;
  return isSrpChordRow(t);
}

function _fullPerf_pickLyricLineFromBar(barText){
  const lines = String(barText||"").replace(/\r/g, "").split("\n");
  let lastEligible = "";
  let firstEligibleWithSlash = "";

  for(let i=0;i<lines.length;i++){
    const t = String(lines[i]||"").trim();
    if(!t) continue;
    if(_fullPerf_isHeadingLine(t)) continue;
    if(_fullPerf_isChordLine(t)) continue;

    lastEligible = t;
    if(!firstEligibleWithSlash && t.includes("/")) firstEligibleWithSlash = t;
  }

  if(firstEligibleWithSlash) return firstEligibleWithSlash;
  if(lastEligible) return lastEligible;
  for(const raw of lines){
    const t = String(raw||"").trim();
    if(t) return t;
  }
  return "";
}

function _fullPerf_buildTargets(total){
  const base = Math.floor(total / 4);
  const rem = total % 4;
  return [0,1,2,3].map(i => base + (i < rem ? 1 : 0));
}

function _fullPerf_autoSplitSyllablesClean(text){
  const clean = String(text||"").replace(/[\/]/g, " ").trim();
  if(!clean) return ["","","",""];

  const words = clean.split(/\s+/).filter(Boolean);
  const sylls = words.map(w => Math.max(1, countSyllablesInline(w)));
  const total = sylls.reduce((a,b)=>a+b,0);
  if(!total) return ["","","",""];

  const targets = _fullPerf_buildTargets(total);
  const beats = [[],[],[],[]];
  const beatSyll = [0,0,0,0];
  let b = 0;

  for(let i=0;i<words.length;i++){
    const w = words[i];
    const s = sylls[i];

    while(b < 3 && beatSyll[b] >= targets[b]) b++;

    const wouldOvershoot = (beatSyll[b] + s) > targets[b];
    if(wouldOvershoot && beats[b].length > 0 && b < 3){
      b++;
    }

    beats[b].push(w);
    beatSyll[b] += s;
  }

  return beats.map(arr => arr.join(" ").trim());
}

function _fullPerf_computeBeats(text){
  const manual = manualBeatsFromSlashes(text);
  return manual ? manual : _fullPerf_autoSplitSyllablesClean(text);
}

/***********************
Key display (uses chord roots)
***********************/
const MAJOR_PROFILE = [6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
const MINOR_PROFILE = [6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
function dot(a,b){ let s=0; for(let i=0;i<12;i++) s += (a[i]||0) * (b[i]||0); return s; }
function norm(v){ return Math.sqrt(v.reduce((a,x)=>a+(x*x),0)) || 1; }
function rotate(arr, t){
  const out = Array(12).fill(0);
  for(let i=0;i<12;i++) out[(i+t)%12] = arr[i];
  return out;
}
function keyFromHistogram(hist){
  const hn = norm(hist);
  let best = { score:-1e9, pc:0, mode:"maj" };
  for(let t=0;t<12;t++){
    const maj = rotate(MAJOR_PROFILE, t);
    const min = rotate(MINOR_PROFILE, t);
    const sMaj = dot(hist, maj)/hn/norm(maj);
    const sMin = dot(hist, min)/hn/norm(min);
    if(sMaj > best.score) best = { score:sMaj, pc:t, mode:"maj" };
    if(sMin > best.score) best = { score:sMin, pc:t, mode:"min" };
  }
  return best;
}

function updateKeyFromAllNotes(){
  if(state.project?.linkedCrpProjectId && String(state.project.crpKey||'').trim()){
    if(el.keyOutput) el.keyOutput.value=String(state.project.crpKey||'').trim();
    return;
  }
  if(!state.project || !state.project.sections){
    if(el.keyOutput) el.keyOutput.value = "—";
    return;
  }

  const hist = Array(12).fill(0);
  let majVotes = 0;
  let minVotes = 0;

  SECTIONS.filter(s => s !== "Full").forEach(sec => {
    (state.project.sections[sec] || []).forEach(line => {
      (Array.isArray(line.notes) ? line.notes : []).forEach(tok => {
        const pcs = chordTokenToPCs(tok);
        if(!pcs.length) return;

        // vote quality (helps when progression is sparse, e.g. Am Am Am)
        const t = cleanChordToken(tok);
        const main = (t.split("/")[0] || "");
        const q = chordQuality(main);
        if(q === "min" || q === "dim") minVotes++;
        else if(q === "maj" || q === "aug" || q === "sus2" || q === "sus4") majVotes++;

        pcs.forEach(({pc,w}) => { hist[pc] += (w || 1); });
      });
    });
  });

  const total = hist.reduce((a,b)=>a+b,0);
  if(!total){
    if(el.keyOutput) el.keyOutput.value = "—";
    return;
  }

  // profile match (Krumhansl-style) using chord TONES (not just roots)
  const k = keyFromHistogram(hist);

  // If user mostly typed minor chords, prefer minor mode when the profile pick is close / ambiguous.
  // (Example: Am,Am,Am used to show A Maj.)
  let mode = k.mode;
  if(minVotes >= (majVotes + 2)) mode = "min";

  const semisInt = Math.round(getTransposeSemis()) % 12;   // ✅ key name must be integer semis
  const transposedPC = ((k.pc + semisInt) % 12 + 12) % 12; // ✅ always 0..11

  const modeLabel = (mode === "min") ? "min" : "Maj";
  el.keyOutput.value = `${PC_TO_NAME[transposedPC]} ${modeLabel}`;
}


/***********************
Full preview helpers (chord-aware transpose)
***********************/
function safeTok(s){
  const t = String(s ?? "").trim();
  return t ? t : "-";
}
function beatTok(s){
  return String(s ?? "").trim();
}


// ✅ left-pad helper used by export alignment
function padTo(str, width){
  const s = String(str ?? "");
  const w = Math.max(0, Number(width) || 0);
  if(s.length >= w) return s;
  return s + " ".repeat(w - s.length);
}


function buildAlignedLine(line, semis=0){
  const notes = Array.isArray(line?.notes) ? line.notes : Array(8).fill("");
  const lyric = String(line?.lyrics ?? "").trim();

  // Use stored beats if present; otherwise auto-split from lyric
  let segs = Array.isArray(line?.beats) ? line.beats.slice(0,4) : [];
  if(!segs.some(s => String(s||"").trim())){
    segs = autosplitBeatsFromLyrics(lyric);
  }
  while(segs.length < 4) segs.push("");

  const n = Array.from({length:8}, (_,i)=>{
    const raw = String(notes[i] ?? "").trim();
    if(!raw) return "";
    // Keep chord spelling consistent with existing transpose functions
    return semis ? (typeof transposeChordName === "function" ? transposeChordName(raw, semis) : raw) : raw;
  });

  const chordGroups = [
    [n[0], n[1]].filter(Boolean).join(" "),
    [n[2], n[3]].filter(Boolean).join(" "),
    [n[4], n[5]].filter(Boolean).join(" "),
    [n[6], n[7]].filter(Boolean).join(" "),
  ];

  const widths = Array(4).fill(0).map((_,i)=>{
    return Math.max(String(segs[i] ?? "").length, String(chordGroups[i] ?? "").length, 1);
  });

  const notesLine  = chordGroups.map((g,i)=> padTo(g || "-", widths[i])).join(" | ");
  const lyricsLine = segs.map((s,i)=> padTo(String(s ?? ""), widths[i])).join(" | ");

  return { notesLine, lyricsLine, beatsLine: lyricsLine };
}

// Chord line placed over a lyric line: each chord goes to its slot's column, but never on top
// of (or glued to) the previous chord, even when the lyric is short. Two spaces between chords
// keep the line readable as an aligned chord row when the Full text is parsed back into cards.
// The exact chord row + lyric line a card came from, while its chords and lyric are still the same
// (null once either was edited on the card; then the Full view lays the chords out from the boxes).
function cardSourceLines(line){
  const src = line && line.src;
  if(!src || typeof src !== "object") return null;
  const norm = (v) => String(v || "").replace(/\s+/g, " ").trim();
  if(norm(src.lyric) !== norm(line.lyrics)) return null;
  const now = Array.from({length:8}, (_, i) => String((line.notes || [])[i] || "").trim());
  const then = Array.from({length:8}, (_, i) => String((src.notes || [])[i] || "").trim());
  const lyric = String(src.lyric || "");
  if(now.join("\u0001") === then.join("\u0001") && (norm(src.chord) || !now.some(Boolean))) return { chord: String(src.chord || ""), lyric };
  // The chords were edited but the lyric was not: each box keeps the column its chord had (a changed
  // chord name stays on its syllable); a box that had no chord is placed by its position.
  const toks = srpChordRowTokens(src.chord);
  const slotCol = Array(8).fill(null);
  let t = 0;
  then.forEach((v, i) => { if(!v) return; if(t < toks.length) slotCol[i] = toks[t].col; t += v.split(/\s+/).filter(Boolean).length; });
  const len = Math.max(1, lyric.replace(/\s+$/, "").length);
  let row = "";
  now.forEach((v, i) => {
    if(!v) return;
    const want = slotCol[i] != null ? slotCol[i] : Math.round(i * (len - 1) / 7);
    const col = row.length ? Math.max(want, row.length + 1) : want;
    row = row.padEnd(col, " ") + v;
  });
  return { chord: row, lyric };
}

function buildChordSheetLines(noteRows, lyric){
  const L = String(lyric || "");
  const slots = Array.isArray(noteRows) ? noteRows.slice(0,8) : [];
  if(!L.trim() || !slots.some(x => String(x||"").trim())) return { chordLine: "", lyricLine: L };
  const len = Math.max(1, L.length);
  let line = "";
  for(let i=0;i<8;i++){
    const ch = String(slots[i]||"").trim();
    if(!ch) continue;
    const want = Math.max(0, Math.min(len-1, Math.round(i * (len-1) / 7)));
    const col = line.length ? Math.max(want, line.length + 2) : want;
    line = line.padEnd(col, " ") + ch;
  }
  return { chordLine: line.padEnd(len, " "), lyricLine: L };
}


function getExportFullTextSource(){
  // ✅ First choice: export from the currently rendered Full Song editor blocks.
  // This preserves the exact in-app Full view chord placement the user sees.
  try{
    const editor = document.querySelector('.fullSectionEditor');
    if(editor){
      const cards = Array.from(editor.querySelectorAll('.fullSectionCard'));
      if(cards.length){
        const semis = getTransposeSemis() || 0;
        const out = [];
        cards.forEach(card => {
          const pill = card.querySelector('input.crpSectionTitleInput, input.songPartPill');
          const ta = card.querySelector('textarea.fullSectionText');
          const ttl = String(pill?.value || '').trim();
          let bodyText = String(ta?.value || '');

          // Textareas show display-transposed text. Convert back to raw song text here,
          // then the export path can apply transpose exactly once in a consistent place.
          if(semis){
            bodyText = transposeFullSectionBodyForDisplay(bodyText, -semis);
          }

          bodyText = normalizeLineBreaks(bodyText);
          out.push(BREAK_LINE + (ttl ? ttl : ''));
          out.push('');
          if(bodyText){
            out.push(...bodyText.split("\n"));
          }
          out.push('');
          out.push('');
        });
        while(out.length && out[out.length - 1] === '') out.pop();
        const domText = out.join("\n") + "\n";
        if(domText.trim()) return domText;
      }
    }
  }catch{}

  let txt = String(state?.project?.fullText || "");
  txt = normalizeLineBreaks(txt);
  if(txt.trim()) return txt;

  // Fallback only when fullText is empty.
  const out = [];
  getVisibleSectionPages().filter(s => s !== "Full").forEach(sec => {
    const ttl = (state.project.sectionTitles && state.project.sectionTitles[sec])
      ? String(state.project.sectionTitles[sec] || "").trim()
      : "";
    out.push(BREAK_LINE + (ttl ? ttl : ""));
    out.push("");

    const arr = Array.isArray(state.project.sections?.[sec]) ? state.project.sections[sec] : [];
    for(const line of arr){
      const lyrRaw = String(line?.lyrics || "");
      const notesRaw = Array.isArray(line?.notes) ? line.notes.map(n => String(n || "").trim()) : [];
      const hasNotes = notesRaw.some(Boolean);
      const hasLyrics = !!lyrRaw.trim();
      if(!hasNotes && !hasLyrics) continue;

      if(hasLyrics){
        const built = buildChordSheetLines(notesRaw, lyrRaw);
        if(String(built.chordLine || "").trim()) out.push(built.chordLine);
        out.push(String(built.lyricLine || "").trimRight());
      }else if(hasNotes){
        out.push(notesRaw.filter(Boolean).join(" "));
      }
      out.push("");
    }
    out.push("");
  });
  while(out.length && out[out.length - 1] === "") out.pop();
  return out.join("\n");
}

function transposeFullExportText(text, semis){
  const s = normalizeLineBreaks(text || "");
  if(!s.trim() || !semis) return s;
  return s.split("\n").map(line => {
    const br = _parseBreakLine(line);
    if(br) return line;
    return transposeChordsInDisplayLine(line, semis);
  }).join("\n");
}

function exportHtmlPreserveSpacing(line){
  const raw = String(line ?? "");
  const esc = escapeHtml(raw);
  return esc.replace(/ +/g, (run, offset) => {
    const atStart = offset === 0;
    const atEnd = offset + run.length >= esc.length;
    if(run.length === 1 && !atStart && !atEnd) return " ";
    if(atStart || atEnd) return "&nbsp;".repeat(run.length);
    return "&nbsp;".repeat(Math.max(0, run.length - 1)) + " ";
  });
}

// v3.3.60: Google Docs does not reliably preserve class-based monospace
// spacing from imported HTML. Build the printable sheet from old-school,
// borderless tables with explicit widths + inline styles instead. Docs keeps
// table geometry much more faithfully than runs of spaces, so chord positions
// stay over the same lyric columns after "Open with Google Docs".
const SRP_EXPORT_GRID_COLS = 72;
const SRP_EXPORT_MONO = "font-family:'Courier New',Courier,monospace;font-size:16px;line-height:1.38;";

function exportGridPct(chars){
  const n = Math.max(0, Number(chars) || 0);
  return Math.max(0, Math.min(100, (n / SRP_EXPORT_GRID_COLS) * 100));
}

function exportChordLineTable(line){
  const raw = String(line ?? "").replace(/\t/g, "    ");
  const runs = [];
  const re = /\S+/g;
  let m;
  while((m = re.exec(raw))){
    runs.push({ text:m[0], start:m.index });
  }
  if(!runs.length) return `<div style="height:.72em;line-height:.72em;">&nbsp;</div>`;

  let cursor = 0;
  const cells = [];
  for(const run of runs){
    const start = Math.max(cursor, Math.min(SRP_EXPORT_GRID_COLS - 1, run.start));
    const gap = Math.max(0, start - cursor);
    if(gap > 0){
      cells.push(`<td width="${exportGridPct(gap).toFixed(3)}%" style="padding:0;border:0;">&nbsp;</td>`);
    }
    const tokenCols = Math.max(2, Math.min(SRP_EXPORT_GRID_COLS - start, String(run.text).length + 1));
    cells.push(`<td width="${exportGridPct(tokenCols).toFixed(3)}%" nowrap style="padding:0;border:0;vertical-align:top;white-space:nowrap;${SRP_EXPORT_MONO}font-weight:900;color:#c00000;">${escapeHtml(run.text)}</td>`);
    cursor = start + tokenCols;
  }
  if(cursor < SRP_EXPORT_GRID_COLS){
    cells.push(`<td width="${exportGridPct(SRP_EXPORT_GRID_COLS - cursor).toFixed(3)}%" style="padding:0;border:0;">&nbsp;</td>`);
  }

  return `<table role="presentation" border="0" cellspacing="0" cellpadding="0" width="100%" style="width:100%;table-layout:fixed;border-collapse:collapse;border-spacing:0;margin:0;padding:0;"><tbody><tr>${cells.join("")}</tr></tbody></table>`;
}

function exportLyricLineTable(line){
  const raw = String(line ?? "").replace(/\t/g, "    ");
  const lead = (raw.match(/^ +/) || [""])[0].length;
  const text = raw.slice(lead);
  const leftCols = Math.max(0, Math.min(SRP_EXPORT_GRID_COLS - 1, lead));
  const leftPct = exportGridPct(leftCols);
  const rightPct = 100 - leftPct;
  return `<table role="presentation" border="0" cellspacing="0" cellpadding="0" width="100%" style="width:100%;table-layout:fixed;border-collapse:collapse;border-spacing:0;margin:0;padding:0;"><tbody><tr>` +
    (leftCols ? `<td width="${leftPct.toFixed(3)}%" style="padding:0;border:0;">&nbsp;</td>` : ``) +
    `<td width="${rightPct.toFixed(3)}%" style="padding:0;border:0;vertical-align:top;${SRP_EXPORT_MONO}font-weight:700;color:#111;">${escapeHtml(text) || "&nbsp;"}</td>` +
  `</tr></tbody></table>`;
}

// Spaces that survive in browsers, print and Google Docs (which drops plain runs of spaces).
function exportNbsp(text){ return escapeHtml(String(text ?? "")).replace(/ /g, "&nbsp;"); }

// ---- Export options (asked each time ⬇️ is tapped; the last choice is remembered on this device) ----
const SRP_EXPORT_OPTS_KEY = "srp-export-options-v1";
const SRP_EXPORT_DEFAULTS = { chords:true, beats:false, bars:false, syllables:false };
function getExportOptions(){
  const out = { ...SRP_EXPORT_DEFAULTS };
  try{
    const v = JSON.parse(localStorage.getItem(SRP_EXPORT_OPTS_KEY) || "null");
    if(v && typeof v === "object") for(const k of Object.keys(out)) if(typeof v[k] === "boolean") out[k] = v[k];
  }catch{}
  return out;
}
function saveExportOptions(o){
  try{ localStorage.setItem(SRP_EXPORT_OPTS_KEY, JSON.stringify(o)); }catch{}
}
let srpExportOpts = { ...SRP_EXPORT_DEFAULTS };
const SRP_EXPORT_SYL_COLORS = { sylGreen:"#15803d", sylYellow:"#b45309", sylRed:"#dc2626" };
const SRP_EXPORT_CHORD_STYLE = `${SRP_EXPORT_MONO}font-weight:900;color:#c00000;`;
const SRP_EXPORT_LYRIC_STYLE = `${SRP_EXPORT_MONO}font-weight:700;color:#111;`;

function exportNormLine(line){ return String(line ?? "").replace(/\t/g, "    ").replace(/ /g, " "); }

// Lyric characters from..to (columns of the line). A beat boundary is drawn as a thin line through the
// space between beats (or in place of a "/" split) without changing the width, so chords keep their place.
// The line is a border, not a background, so it prints.
const SRP_EXPORT_BEAT_MARK = `<span class="srp-beat" style="display:inline-block;width:0;height:1.1em;border-left:1.5px solid #9aa0a8;margin-left:-.5ch;margin-right:calc(.5ch - 1.5px);vertical-align:-.25em;"></span>`;
function exportLyricRun(raw, from, to, beatSet, keepSpaces){
  let html = "";
  for(let i = from; i < to; i++){
    const ch = i < raw.length ? raw[i] : " ";
    if(beatSet && beatSet.has(i)){ html += (keepSpaces ? "&nbsp;" : " ") + SRP_EXPORT_BEAT_MARK; continue; }
    html += ch === " " ? (keepSpaces ? "&nbsp;" : " ") : escapeHtml(ch);
  }
  return html;
}

// What the options add to one lyric line: bar number, syllable count (coloured by the song's genre) and
// beat boundaries. Chord rows and headings get none of these.
function exportLineExtras(lyric, barNo){
  const o = srpExportOpts, x = { barNo:null, syl:null, beats:null };
  const t = String(lyric || "").trim();
  if(!t) return x;
  if(o.bars && barNo) x.barNo = barNo;
  if(o.syllables){
    const n = countSyllablesInline(t);
    if(n) x.syl = { n, color: SRP_EXPORT_SYL_COLORS[syllToneClassFor(n, activeSyllGenre())] || "#111" };
  }
  if(o.beats){
    const idx = _fullBeatBoundaryCharIndexes(String(lyric).replace(/\s+$/, ""));
    if(idx.length) x.beats = new Set(idx);
  }
  return x;
}
function exportBarNoHtml(n){
  return `<span class="srp-barno" style="display:inline-block;min-width:18px;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:700;color:#8a9099;text-align:right;">${n}</span>`;
}
function exportSylHtml(syl){
  return `<span class="srp-syl" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:900;color:${syl.color};vertical-align:.3em;">${syl.n}</span>`;
}

// A lyric line with its chord row (either may be empty) as a one-row table. Each cell is one word, or the
// gap before a chord past the lyric, with its chords on top and its letters below, so every chord stays
// over its letter. A chord inside a word stays in that word's cell. Chords never touch: a crowded chord
// opens a gap in the lyric under it. In a browser and in print the cells wrap like words, so long lines
// fit a phone; Google Docs ignores the page style and keeps it a one-row table.
function exportLineTable(chordLine, lyricLine, extras = {}){
  const chordRow = exportNormLine(chordLine);
  const lyric = exportNormLine(lyricLine).replace(/\s+$/, "");
  const chords = [];
  const re = /\S+/g; let m;
  while((m = re.exec(chordRow))) chords.push({ text:m[0], col:m.index });
  const hasChords = chords.length > 0, hasLyric = !!lyric.trim();
  const end = Math.max(lyric.length, ...chords.map(c => c.col + c.text.length));
  const isSpace = (i) => i >= lyric.length || lyric[i] === " ";
  const cutSet = new Set([0]);
  for(let i = 1; i < end; i++) if(!isSpace(i) && isSpace(i - 1)) cutSet.add(i);
  chords.forEach(c => { if(isSpace(c.col)) cutSet.add(c.col); });
  const cuts = [...cutSet].filter(c => c < end).sort((p, q) => p - q);
  const tdStyle = "padding:0;border:0;vertical-align:bottom;white-space:nowrap;";
  const cells = [];
  if(extras.barNo){
    cells.push(`<td class="srp-barno-cell" nowrap style="${tdStyle}padding-right:6px;">` +
      (hasChords ? `<span style="${SRP_EXPORT_CHORD_STYLE}">&nbsp;</span><br>` : "") + exportBarNoHtml(extras.barNo) + `</td>`);
  }
  cuts.forEach((start, ci) => {
    const stop = ci + 1 < cuts.length ? cuts[ci + 1] : end;
    const last = ci + 1 === cuts.length;
    let chordText = "", lyrHtml = "", lyrPos = start, shift = 0;
    for(const c of chords.filter(c => c.col >= start && c.col < stop)){
      let target = c.col - start + shift;
      const minCol = chordText.length ? chordText.length + 1 : 0;
      if(target < minCol){
        const pad = minCol - target;
        lyrHtml += exportLyricRun(lyric, lyrPos, c.col, extras.beats, true) + "&nbsp;".repeat(pad);
        lyrPos = c.col; shift += pad; target += pad;
      }
      chordText += " ".repeat(target - chordText.length) + c.text;
    }
    lyrHtml += exportLyricRun(lyric, lyrPos, stop, extras.beats, true);
    let lyrLen = (stop - start) + shift;
    // Keep one space between this cell's last chord and the next chord.
    const nextChord = last ? null : chords.find(c => c.col >= stop);
    if(nextChord && chordText){
      const pad = chordText.length + 1 - (lyrLen + (nextChord.col - stop));
      if(pad > 0){ lyrHtml += "&nbsp;".repeat(pad); lyrLen += pad; }
    }
    if(!hasLyric) chordText = chordText.padEnd(last ? chordText.length : lyrLen, " ");
    if(last && extras.syl) lyrHtml = lyrHtml.replace(/(&nbsp;)+$/, "") + "&nbsp;" + exportSylHtml(extras.syl);
    const top = hasChords ? `<span style="${SRP_EXPORT_CHORD_STYLE}">${chordText ? exportNbsp(chordText) : "&nbsp;"}</span>` : "";
    const bottom = hasLyric ? `<span style="${SRP_EXPORT_LYRIC_STYLE}">${lyrHtml || "&nbsp;"}</span>` : "";
    cells.push(`<td nowrap style="${tdStyle}">${top}${top && bottom ? "<br>" : ""}${bottom}</td>`);
  });
  const cls = `srp-line${extras.barNo ? " has-bar" : ""}`;
  return `<table class="${cls}" role="presentation" border="0" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border-spacing:0;margin:0;padding:0${extras.barNo ? " 0 0 24px" : ""};"><tbody><tr>${cells.join("")}</tr></tbody></table>`;
}
// A lyric line with no chord row: plain wrapping text (with the options' extras).
function exportLyricOnlyLine(line, extras = {}){
  const raw = exportNormLine(line).replace(/\s+$/, "");
  const lead = (raw.match(/^ */) || [""])[0].length;
  const body = extras.beats ? exportLyricRun(raw, 0, raw.length, extras.beats, false) : escapeHtml(raw);
  const text = (lead && !extras.beats ? "&nbsp;".repeat(lead) + escapeHtml(raw.slice(lead)) : body) || "&nbsp;";
  return `<div class="srp-lyric-line${extras.barNo ? " has-bar" : ""}" style="${SRP_EXPORT_LYRIC_STYLE}white-space:pre-wrap;">` +
    (extras.barNo ? exportBarNoHtml(extras.barNo) + `<span style="display:inline-block;width:6px;"></span>` : "") +
    text + (extras.syl ? "&nbsp;" + exportSylHtml(extras.syl) : "") + `</div>`;
}

function exportTextToHtmlBlocks(fullText){
  const lines = normalizeLineBreaks(fullText || "").split("\n");
  const sections = [];
  let current = { title:"", lines:[] };
  let sawBreak = false;

  function flushSection(){
    const hasBody = current.lines.some(line => String(line || "").trim());
    if(current.title || hasBody || (!sawBreak && current.lines.length)) sections.push(current);
    current = { title:"", lines:[] };
  }

  for(const raw of lines){
    const line = String(raw ?? "");
    const br = _parseBreakLine(line);
    if(br){
      flushSection();
      sawBreak = true;
      current = { title:String(br.title || "").trim(), lines:[] };
      continue;
    }
    if(!current.title && !current.lines.some(x => String(x || "").trim()) && _fullPerf_isHeadingLine(line)){
      current.title = String(line || "").trim();
      continue;
    }
    current.lines.push(line);
  }
  flushSection();

  return sections.map(section => {
    // [G]inline chord lines print like a chord row over its lyric.
    const src = [];
    for(const rawLine of section.lines){
      const line = String(rawLine ?? "");
      const inline = /\[[^\]]+\]/.test(line) && !importHeadingTitleFromLine(line.trim()) ? srpInlineToChordOverLyric(line) : null;
      if(inline){ src.push(inline.chordLine); src.push(inline.lyricLine.trim() ? inline.lyricLine : ""); }
      else src.push(line);
    }
    const out = [];
    const showChords = srpExportOpts.chords !== false;
    // Bar numbers count lyric lines like the Full Song View: per section, again from 1 after a heading.
    let barNo = 0;
    const lyricLine = (chordRow, lyric) => {
      const t = String(lyric || "").trim();
      if(_fullPerf_isHeadingLine(t)){ barNo = 0; return exportLyricOnlyLine(lyric); }
      const extras = exportLineExtras(lyric, ++barNo);
      return chordRow && showChords ? exportLineTable(chordRow, lyric, extras) : exportLyricOnlyLine(lyric, extras);
    };
    for(let i = 0; i < src.length; i++){
      const line = src[i];
      if(!line.trim()){ out.push(`<div style="height:.72em;line-height:.72em;">&nbsp;</div>`); continue; }
      if(isSrpChordRow(line)){
        // Its lyric is the next line with words (blank lines between them come from web copies).
        let k = i + 1;
        while(k < src.length && !src[k].trim()) k++;
        const next = k < src.length ? src[k] : "";
        if(next.trim() && !isSrpChordRow(next) && !_parseBreakLine(next) && !importHeadingTitleFromLine(next.trim())){
          out.push(lyricLine(line, next));
          i = k;
        }else if(showChords) out.push(exportLineTable(line, ""));
        continue;
      }
      out.push(lyricLine("", line));
    }
    const bodyLines = out.join("\n");

    const titleHtml = section.title
      ? `<div style="font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:1.2;font-weight:900;text-decoration:underline;margin:18px 0 8px 0;">${escapeHtml(section.title)}</div>`
      : ``;

    // Outer one-cell table keeps the section together when Docs can fit it on
    // the next page. Inner line tables lock chord/lyric geometry.
    return `<table role="presentation" border="0" cellspacing="0" cellpadding="0" width="100%" style="width:100%;border:0;border-collapse:collapse;border-spacing:0;margin:0 0 18px 0;page-break-inside:avoid;"><tbody><tr><td style="border:0;padding:0;vertical-align:top;">${titleHtml}${bodyLines}</td></tr></tbody></table>`;
  }).filter(Boolean);
}

function buildFullPreviewText(){
  const semis = getTransposeSemis() || 0;
  const src = getExportFullTextSource();
  const body = transposeFullExportText(src, semis).trim();
  return body || "(No lyrics/notes yet - start typing in a section)";
}

function buildFullPreviewHtmlDoc(title, opts){
  srpExportOpts = { ...SRP_EXPORT_DEFAULTS, ...(opts || {}) };
  const projectName = String(state.project?.name || "Song Rider Pro").trim() || "Song Rider Pro";
  const bpmVal  = clamp(parseInt(state.bpm ?? el?.bpmInput?.value ?? 0, 10) || 0, 40, 240);
  const capoRaw = parseInt(state.capo ?? el?.capoInput?.value ?? 0, 10);
  const capoVal = isNaN(capoRaw) ? 0 : capoRaw;
  const keyVal  = String(el?.keyOutput?.value || "").trim();

  const metaParts = [];
  if(bpmVal) metaParts.push(`BPM: ${bpmVal}`);
  if(capoVal >= 1) metaParts.push(`Capo: ${capoVal}`);
  if(keyVal) metaParts.push(`Key: ${keyVal}`);
  const metaLine = metaParts.join(`   `);

  const semis = getTransposeSemis() || 0;
  const src = getExportFullTextSource();
  const exportText = transposeFullExportText(src, semis);
  const lineBlocks = exportTextToHtmlBlocks(exportText);

  const blocks = [];
  blocks.push(
    `<div class="srp-export-header">` +
      `<div class="srp-export-title">${escapeHtml(projectName)}</div>` +
      (metaLine ? `<div class="srp-export-meta">${escapeHtml(metaLine)}</div>` : ``) +
    `</div>`
  );

  if(lineBlocks.length) blocks.push(...lineBlocks);
  else blocks.push(`<div style="font-family:Arial,Helvetica,sans-serif;">(No lyrics/notes yet - start typing in a section)</div>`);

  const safeTitle = escapeHtml(title || "Song Rider Pro - Full Preview");
  const bodyHtml = blocks.join("\n");

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeTitle}</title>
<style>
  @page{margin:.55in;}
  *{box-sizing:border-box;}
  body{margin:24px;color:#111;background:#fff;}
  .srp-export-header{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin:0 0 18px 0;break-after:avoid-page;page-break-after:avoid;}
  .srp-export-title{font-family:Arial,Helvetica,sans-serif;font-weight:900;font-size:34px;line-height:1.1;}
  .srp-export-meta{font-family:'Courier New',Courier,monospace;font-weight:700;font-size:16px;line-height:1.2;white-space:pre-wrap;}
  .srp-export-section{width:100%;border:0;border-collapse:collapse;border-spacing:0;margin:0 0 18px 0;break-inside:avoid-page;page-break-inside:avoid;}
  .srp-export-section td{border:0;padding:0;vertical-align:top;}
  .srp-export-section-title{font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:1.2;font-weight:900;text-decoration:underline;text-underline-offset:3px;margin:18px 0 8px;break-after:avoid-page;page-break-after:avoid;}
  .srp-export-section-body{break-inside:avoid-page;page-break-inside:avoid;}
  .srp-export-line{font-family:'Courier New',Courier,monospace;font-size:16px;line-height:1.38;white-space:normal;overflow-wrap:normal;}
  .srp-export-chord{color:#c00000;font-weight:900;}
  .srp-export-lyric{color:#111;font-weight:700;}
  .srp-export-blank{height:.72em;line-height:.72em;}
  /* A line's word cells wrap like words on a narrow screen and in print. */
  table.srp-line,table.srp-line>tbody,table.srp-line>tbody>tr{display:block;}
  table.srp-line>tbody>tr>td{display:inline-block;vertical-align:bottom;}
  table.srp-line.has-bar .srp-barno-cell{margin-left:-24px;}
  .srp-lyric-line.has-bar{padding-left:24px;text-indent:-24px;}
  .srp-barno{font-size:10px;}
  @media print{
    body{margin:0;}
    .srp-export-section,.srp-export-section tr,.srp-export-section td{break-inside:avoid-page!important;page-break-inside:avoid!important;}
    .srp-export-section-title{break-after:avoid-page!important;page-break-after:avoid!important;}
  }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

/***********************
EXPORT
***********************/
// ⬇️ asks what to print, then downloads. Choices are remembered on this device.
function openExportOptions(){
  document.getElementById("exportOptionsModal")?.remove();
  const o = getExportOptions();
  const g = activeSyllGenre();
  const wrap = document.createElement("div");
  wrap.id = "exportOptionsModal";
  wrap.className = "srpExportModal";
  wrap.innerHTML = `<div class="srpExportCard" role="dialog" aria-modal="true" aria-labelledby="exportOptionsTitle">
      <div class="srpExportTitle" id="exportOptionsTitle">Download a printable page</div>
      <div class="srpExportSub">Include:</div>
      <label class="srpExportOpt"><input type="checkbox" id="exportOptChords"> <span><b>Chords</b><small>Red chords over the lyrics</small></span></label>
      <label class="srpExportOpt"><input type="checkbox" id="exportOptBeats"> <span><b>Beat lines</b><small>Thin lines between the beats (syllable breaks)</small></span></label>
      <label class="srpExportOpt"><input type="checkbox" id="exportOptBars"> <span><b>Bar numbers</b><small>1, 2, 3… before each line of a section</small></span></label>
      <label class="srpExportOpt"><input type="checkbox" id="exportOptSyllables"> <span><b>Syllable counts</b><small>After each line, coloured for ${escapeHtml(g.label)}</small></span></label>
      <div class="srpExportBtns"><button type="button" id="exportCancelBtn" class="srpExportCancel">Cancel</button><button type="button" id="exportGoBtn" class="srpExportGo">Download</button></div>
    </div>`;
  document.body.appendChild(wrap);
  const box = { chords:"#exportOptChords", beats:"#exportOptBeats", bars:"#exportOptBars", syllables:"#exportOptSyllables" };
  for(const [k, sel] of Object.entries(box)) wrap.querySelector(sel).checked = !!o[k];
  const trigger = document.activeElement;
  const close = () => {
    wrap.remove();
    document.removeEventListener("keydown", onKey, true);
    try{ trigger?.focus?.(); }catch{}
  };
  const onKey = (e) => { if(e.key === "Escape"){ e.preventDefault(); e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true);
  wrap.addEventListener("click", (e) => { if(e.target === wrap) close(); });
  wrap.querySelector("#exportCancelBtn").addEventListener("click", close);
  wrap.querySelector("#exportGoBtn").addEventListener("click", () => {
    const picked = {};
    for(const [k, sel] of Object.entries(box)) picked[k] = !!wrap.querySelector(sel).checked;
    saveExportOptions(picked);
    close();
    exportFullPreview(picked);
  });
  wrap.querySelector("#exportGoBtn").focus();
}

async function exportFullPreview(opts){
  let lastErr = null;
  try{
    const plain = buildFullPreviewText();
    if(!plain || !String(plain).trim()){
      alert("Nothing to export yet.");
      return;
    }

    const safeName = String(state.project?.name || "Song Rider Pro")
      .replace(/[/:*?"<>|]+/g, "")
      .trim() || "Song Rider Pro";

    const htmlName = `${safeName} - Full Preview (Print).html`;
    const htmlDoc = buildFullPreviewHtmlDoc(`${safeName} - Full Preview`, opts || getExportOptions());
    const htmlBlob = new Blob([htmlDoc], { type:"text/html;charset=utf-8" });

       // ✅ Most compatible on Android/PWA: download via <a download>
    try{
      const downloadBlob = (blob, filename) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      };

      // 2) HTML (printable with red notes)
      downloadBlob(htmlBlob, htmlName);

      return;
    }catch(e){ lastErr = e; }

    // ✅ Next: File System Access API (desktop Chromes + some Android builds)
    try{
      if(window.showSaveFilePicker){
        const handle = await window.showSaveFilePicker({
          suggestedName: htmlName,
          types: [{ description: "HTML", accept: { "text/html": [".html"] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(htmlBlob);
        await writable.close();
        return;
      }
    }catch(e){ lastErr = e; /* user cancel or unsupported */ }

    // ✅ Last resort: open in a new tab so user can use Chrome menu → Download / Share
    try{
      const url = URL.createObjectURL(htmlBlob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      alert("Export opened in a new tab. Use Chrome menu → Download / Share to save it.");
      return;
    }catch(e){ lastErr = e; }

    throw lastErr || new Error("Unknown export failure.");
  }catch(e){
    const msg = (e && (e.message || String(e))) || "Unknown export failure.";
    alert("Export failed.\n\n" + msg);
  }
}

/***********************
Sheet rendering
***********************/
function renderSheetActions(){
  // ✅ We moved the page (+ / ✕) controls into the title bar (renderSheetTitleBar).
  // This area used to show duplicate buttons under the title. Keep it empty.
  if(el.sheetActions) el.sheetActions.innerHTML = "";
  return;
}

function buildFullTemplate(){
  // (Kept for legacy comparisons; we no longer seed this template automatically)
  return `${BREAK_LINE}

${BREAK_LINE}

${BREAK_LINE}

${BREAK_LINE}

${BREAK_LINE}

${BREAK_LINE}

${BREAK_LINE}

${BREAK_LINE}

${BREAK_LINE}

${BREAK_LINE}
`;
}

function buildFullScaffold(){
  // ✅ Start with ONE section by default.
  // Additional sections are created by the user tapping the + button inside Full.
  return `${BREAK_LINE}

`;
}
// Adds any missing headings back in (does NOT reorder your content)
function ensureFullBreaksPresent(fullText){
  const text = normalizeLineBreaks(fullText || "");
  const lines = text.split("\n");

  // ✅ treat ANY valid break (raw BREAK_LINE, "_" or "____Title") as a present break.
  // This prevents a stray blank "Song Part" from being injected at the top when we
  // emit inline-title breaks like:  ________Verse 1
  const hasAnyBreak = lines.some(l => !!_parseBreakLine(l));
  if(hasAnyBreak) return text;

  // If user pasted lyrics with no breaks, insert a single break at the top.
  const prefix = `${BREAK_LINE}\n\n`;
  return prefix + text.replace(/^\s+/, "");
}


// legacy name (older code paths)
function ensureFullHeadingsPresent(fullText){
  return ensureFullBreaksPresent(fullText);
}


// Full editor block helpers used by both the Full header + button and the per-section + buttons.
// They keep fullText and card-page order tied together when inserting a new song part
// in the middle or at the beginning of Full Song View.
function splitFullTextBlocks(fullText){
  const lines = String(fullText || "").replace(/\r\n/g,"\n").replace(/\r/g,"\n").split("\n");
  const blocks = [];
  let cur = null;
  const flush = () => {
    if(!cur) return;
    while(cur.body.length && String(cur.body[0]||"").trim() === "") cur.body.shift();
    while(cur.body.length && String(cur.body[cur.body.length-1]||"").trim() === "") cur.body.pop();
    blocks.push(cur);
    cur = null;
  };
  for(const raw of lines){
    const br = _parseBreakLine(raw);
    if(br){
      flush();
      cur = { title: String(br.title||"").trim(), body: [] };
      continue;
    }
    if(!cur) continue;
    cur.body.push(String(raw ?? ""));
  }
  flush();
  if(!blocks.length) blocks.push({ title:"", body:[] });
  return blocks;
}

function fullTextBlocksToText(blocks){
  const out = [];
  for(const b of (Array.isArray(blocks) ? blocks : [])){
    const t = String(b?.title||"").trim();
    out.push(BREAK_LINE + (t ? t : ""));
    out.push("");
    const body = Array.isArray(b?.body) ? b.body : [];
    for(const ln of body) out.push(String(ln ?? ""));
    out.push("");
    out.push("");
  }
  while(out.length && out[out.length-1] === "") out.pop();
  return out.join("\n") + "\n";
}

function ensureSectionForFullBlockIndex(blockIndex, shouldEnable=true){
  if(!state.project) return null;
  ensurePageMeta();
  let order = getAllSectionOrder().filter(s => s !== "Full");
  const wantIndex = Math.max(0, Number(blockIndex) || 0);
  while(order.length <= wantIndex){
    createExtraSection({ enable:false });
    order = getAllSectionOrder().filter(s => s !== "Full");
  }
  const sec = order[wantIndex] || null;
  if(sec && shouldEnable) enableSection(sec);
  return sec;
}

function insertFullTextBlockAt(blockIndex){
  if(!state.project) return { index:0, section:null };
  const blocks = splitFullTextBlocks(pruneLegacyTrailingBlankFullBlocks(state.project.fullText || ""));
  const index = clamp(Number(blockIndex) || 0, 0, blocks.length);
  blocks.splice(index, 0, { title:"", body:[] });
  const section = ensureSectionForFullBlockIndex(index, true);
  state.project.fullText = fullTextBlocksToText(blocks);
  applyFullTextToProjectSections(state.project.fullText || "");
  cleanupDeletedBaseSections();
  return { index, section };
}
  /***********************
Cards -> FullText sync
- Rebuild fullText from current section card lyrics
- Used when cards are added/deleted/split so Full stays accurate
***********************/
let _fullSyncLock = false;

function syncFullTextFromSections(){
  if(_fullSyncLock) return;
  if(!state.project) return;

  _fullSyncLock = true;
  try{
    const out = [];

    // Build break-line sections
    // IMPORTANT: Only emit sections that are visible (enabled or have content).
    // Using getAllSectionOrder() here caused Full view to suddenly sprout many
    // empty pages when the user tapped + on a card page.
    getVisibleSectionPages().filter(s => s !== "Full").forEach(sec => {
      const ttl = (state.project.sectionTitles && state.project.sectionTitles[sec])
        ? String(state.project.sectionTitles[sec] || "").trim()
        : "";
      // ✅ Title appears to the RIGHT of the break line:  ________Verse 1
      out.push(BREAK_LINE + (ttl ? ttl : ""));

      // ✅ Always keep at least one blank line under the pill so it never blocks lyrics
      out.push("");

      const arr = (state.project.sections && state.project.sections[sec]) ? state.project.sections[sec] : [];

      let wroteAny = false;

      for(const line of arr){
        const lyrRaw = String(line?.lyrics || "");
        const lyr = lyrRaw.trim();

        const notesRaw = Array.isArray(line?.notes) ? line.notes : [];
        const hasNotes = notesRaw.some(n => String(n || "").trim());

        // A card that still has the chords and lyric it was imported / typed with keeps its exact
        // chord row and lyric line, so editing one card never moves the chords of the others.
        const exact = cardSourceLines(line);
        if(exact){
          wroteAny = true;
          if(exact.chord.trim()) out.push(exact.chord);
          if(exact.lyric.trim()) out.push(exact.lyric);
          out.push("");
          continue;
        }

        // If the card has chords but no lyrics, still show chords in Full view (copy/paste use case)
        if(!lyr && hasNotes){
          const notesLine = notesRaw.filter(Boolean).join(" ").trim();
          if(notesLine){
            wroteAny = true;
            out.push(notesLine);
            out.push(""); // blank line = next card
          }
          continue;
        }

        if(!lyr) continue;

        const notesLine = notesRaw.map(n => String(n || "").trim());

        const { chordLine, lyricLine } = buildChordSheetLines(notesLine, lyrRaw);

        wroteAny = true;
        if(String(chordLine || "").trim()) out.push(chordLine);
        out.push(String(lyricLine || "").trimRight());
        out.push(""); // A full blank line separates bars in Full Song view.
      }

      if(!wroteAny) out.push("");

      // spacing between pages
      out.push("");
    });

    while(out.length && out[out.length - 1] === "") out.pop();

    let text = out.join("\n") + "\n";
    text = ensureFullBreaksPresent(text);

    state.project.fullText = text;
  }finally{
    _fullSyncLock = false;
  }
}


function renderSheetTitleBar(){
  if(!el.sheetTitle) return;
  ensurePageMeta();

  const sheetHeader = el.sheetTitle.closest?.(".sheetHeader") || null;
  if(sheetHeader){
    sheetHeader.style.overflow = "visible";
    sheetHeader.style.alignItems = "stretch";
    sheetHeader.style.paddingTop = "12px";
    sheetHeader.style.paddingBottom = "12px";
    sheetHeader.style.minHeight = (state.currentSection === "Full") ? "46px" : "58px";
    // Full Song View: pinned while the lyrics scroll (see .srpStickyFull in index.html).
    sheetHeader.classList.toggle("srpStickyFull", state.currentSection === "Full");
  }

  // clear
  el.sheetTitle.innerHTML = "";
  el.sheetTitle.style.display = "flex";
  el.sheetTitle.style.width = "100%";
  el.sheetTitle.style.boxSizing = "border-box";
  el.sheetTitle.style.alignItems = "center";
  el.sheetTitle.style.alignSelf = "stretch";
  el.sheetTitle.style.justifyContent = "space-between";
  el.sheetTitle.style.flexWrap = "nowrap";
  el.sheetTitle.style.gap = "10px";
  el.sheetTitle.style.minHeight = (state.currentSection === "Full") ? "22px" : "34px";
  el.sheetTitle.style.lineHeight = "normal";
  el.sheetTitle.style.overflow = "visible";

  const left = document.createElement("div");
  left.style.display = "flex";
  left.style.alignItems = "center";
  left.style.gap = "10px";
  left.style.flex = "1 1 auto";
  left.style.minWidth = "0";

  // ✅ Keep the Full-page header hint on the LEFT, in the same header row.
  // (We don't rely on #sheetHint, since it's outside the title bar.)
  const leftHint = document.createElement("div");
  leftHint.style.fontSize = "12px";
  leftHint.style.fontWeight = "900";
  leftHint.style.color = "#666";
  leftHint.style.whiteSpace = "nowrap";
  leftHint.style.overflow = "hidden";
  leftHint.style.textOverflow = "ellipsis";
  leftHint.style.lineHeight = "1";

  // Is this an EXTRA page? (internal section key like "EXTRA 1", "EXTRA 2", etc.)
  const isExtraPage = (state.project && Array.isArray(state.project.extraSections) && state.project.extraSections.includes(state.currentSection))
    || /^EXTRA\b/i.test(String(state.currentSection||""));

  const name = document.createElement("div");
  name.style.display = "none"; // no more preset page titles
  left.appendChild(name);

  // Title input for EVERY non-Full page
  let titleInput = null;
  if(state.currentSection !== "Full"){

    titleInput = document.createElement("input");
    titleInput.type = "text";
    titleInput.placeholder = "Section title";
    titleInput.className = "songPartPill headingPill";
    titleInput.style.setProperty("background", "#efc85d", "important");
    titleInput.style.setProperty("background-image", "linear-gradient(180deg,#f7d774 0%,#efc85d 58%,#dda93a 100%)", "important");
    titleInput.style.setProperty("color", "#111", "important");
    titleInput.style.setProperty("-webkit-text-fill-color", "#111", "important");
    titleInput.style.setProperty("border", "1px solid #d6aa3f", "important");
    titleInput.style.setProperty("font-weight", "1000", "important");
    titleInput.style.setProperty("text-shadow", "none", "important");
    titleInput.value = (state.project.sectionTitles && state.project.sectionTitles[state.currentSection]) ? String(state.project.sectionTitles[state.currentSection] || "") : "";
    titleInput.style.flex = "1 1 0";
    titleInput.style.minWidth = "90px";
    titleInput.style.maxWidth = "420px";
    titleInput.style.borderRadius = "12px";
    titleInput.style.border = "1px solid rgba(0,0,0,.18)";
    titleInput.style.padding = "6px 10px";
    titleInput.style.background = "var(--hiYellow)";
    titleInput.style.border = "1px solid rgba(0,0,0,.22)";
    titleInput.style.fontWeight = "900";
    titleInput.style.height = "34px";
    titleInput.style.lineHeight = "34px";
    // Keep the editable card-page section title unmistakably gold.
    titleInput.style.setProperty("background", "linear-gradient(180deg,#f7d774 0%,#efc85d 58%,#dda93a 100%)", "important");
    titleInput.style.setProperty("background-color", "#efc85d", "important");
    titleInput.style.setProperty("color", "#111", "important");
    titleInput.style.setProperty("-webkit-text-fill-color", "#111", "important");
    titleInput.style.setProperty("border", "1px solid #d6aa3f", "important");
    titleInput.style.setProperty("border-radius", "999px", "important");
    titleInput.addEventListener("keydown", (e) => {
      if(e.key === "Enter"){ e.preventDefault(); titleInput.blur(); }
    });

    let tmr = null;
    titleInput.addEventListener("input", () => {
      if(tmr) clearTimeout(tmr);
      tmr = setTimeout(() => {
        const val = String(titleInput.value || "").trim();
        editProject("sectionTitle", () => {
          ensurePageMeta();
          if(val) state.project.sectionTitles[state.currentSection] = val;
          else { try{ delete state.project.sectionTitles[state.currentSection]; }catch{} }
          syncFullTextFromSections();
        });
      }, 220);
    });

    left.appendChild(titleInput);
  }else{
    // ✅ Single-line hint on Full, left-aligned
    leftHint.textContent = "Full Song View";
    left.appendChild(leftHint);
  }

  const right = document.createElement("div");
  right.style.display = "flex";
  right.style.alignItems = "center";
  right.style.gap = "8px";
  right.style.flex = "0 0 auto";

  const headerAuto=document.createElement('button');
  headerAuto.id='srpHeaderAutoScroll';headerAuto.type='button';
  headerAuto.textContent=state.autoScrollArmed?'…':(state.autoScrollOn?(state.autoScrollPaused?'▶':'Ⅱ'):'↕');
  headerAuto.title=state.autoScrollArmed?'AutoScroll armed for next beat':(state.autoScrollOn?(state.autoScrollPaused?'Resume AutoScroll':'Pause AutoScroll'):'Start AutoScroll');
  headerAuto.classList.toggle('on',!!state.autoScrollArmed||(!!state.autoScrollOn&&!state.autoScrollPaused));
  headerAuto.addEventListener('click',(e)=>{e.preventDefault();e.stopPropagation();handleAutoScrollPrimaryAction();setTimeout(()=>{try{renderSheetTitleBar();}catch{}},0);});
  right.appendChild(headerAuto);

  if(state.autoScrollOn){
    const autoStop=document.createElement('button'); autoStop.id='srpHeaderAutoStop'; autoStop.type='button'; autoStop.textContent='■'; autoStop.title='Stop AutoScroll';
    autoStop.addEventListener('click',(e)=>{e.preventDefault();e.stopPropagation();setAutoScroll(false);setTimeout(()=>{try{renderSheetTitleBar();}catch{}},0);});
    right.appendChild(autoStop);
  }

  // Context-aware SRP Play:
  // - exact linked pair -> play that CRP/Baby DAW arrangement
  // - unlinked SRP project -> play the chords currently loaded in SRP itself
  {
    const linkedNow = (typeof window.CRP_SRP_isCurrentProjectLinked === 'function')
      ? !!window.CRP_SRP_isCurrentProjectLinked()
      : false;
    const ext = linkedNow ? !!window.__SRP_LINKED_PLAYING : !!state.instrumentOn;
    const playBtn=document.createElement('button'); playBtn.id='srpLinkedPlayBtn'; playBtn.type='button';
    playBtn.textContent=ext?'Ⅱ':'▶';
    playBtn.title=ext ? (linkedNow?'Pause linked song':'Pause SRP chords') : (linkedNow?'Play linked song':'Play SRP chords');
    playBtn.addEventListener('click',(e)=>{
      e.preventDefault();e.stopPropagation();
      const isLinked = (typeof window.CRP_SRP_isCurrentProjectLinked === 'function')
        ? !!window.CRP_SRP_isCurrentProjectLinked()
        : false;

      if(isLinked){
        const isPlaying=!!window.__SRP_LINKED_PLAYING;
        if(window.parent && window.parent!==window){
          window.parent.postMessage({type:'srp-playback-command',command:isPlaying?'pause':'play'},location.origin);
          window.__SRP_LINKED_PLAYING=!isPlaying;
        }else if(typeof window.CRP_SRP_linkedPlaybackCommand==='function'){
          const ok=window.CRP_SRP_linkedPlaybackCommand(isPlaying?'pause':'play');
          window.__SRP_LINKED_PLAYING=ok ? !isPlaying : false;
        }
      }else{
        // This project is independent of CRP/BD. Play the parsed SRP chord grid.
        window.__SRP_LINKED_PLAYING=false;
        if(state.instrumentOn) stopInstrument();
        else startInstrument();
      }
      renderInstrumentUI();
      renderSheetTitleBar();
    });
    right.appendChild(playBtn);
    if(ext){
      const stopBtn=document.createElement('button');stopBtn.id='srpLinkedStopBtn';stopBtn.type='button';stopBtn.textContent='■';stopBtn.title=linkedNow?'Stop linked song':'Stop SRP chords';
      stopBtn.addEventListener('click',(e)=>{
        e.preventDefault();e.stopPropagation();
        const isLinked = (typeof window.CRP_SRP_isCurrentProjectLinked === 'function')
          ? !!window.CRP_SRP_isCurrentProjectLinked()
          : false;
        if(isLinked){
          if(window.parent&&window.parent!==window)window.parent.postMessage({type:'srp-playback-command',command:'stop'},location.origin);
          else if(typeof window.CRP_SRP_linkedPlaybackCommand==='function')window.CRP_SRP_linkedPlaybackCommand('stop');
          window.__SRP_LINKED_PLAYING=false;
        }else{
          stopInstrument();
          state.lastChordRaw='';
        }
        renderInstrumentUI();
        renderSheetTitleBar();
      });
      right.appendChild(stopBtn);
    }
  }

  if(state.currentSection === "Full"){
    // ✅ Full page gets + / ✕ to add/remove pages without leaving Full view
    const addBtn = document.createElement("button");
    addBtn.className = "btn secondary sheetAddBtn";
    addBtn.textContent = "+";
    addBtn.title = "Add next page";
    addBtn.style.width = "38px";
    addBtn.style.height = "34px";
    addBtn.style.borderRadius = "999px";
    addBtn.style.fontWeight = "1100";
    addBtn.addEventListener("click", () => {
      if(sheetHeaderBtnLock) return;
      sheetHeaderBtnLock = true; setTimeout(()=>{sheetHeaderBtnLock=false;}, 220);
      // Full header + inserts a new song part at the BEGINNING of Full Song View.
      // Existing Full blocks shift down, and card pages are immediately rebuilt in that same order.
      let result = null;
      editProject("addPageFullBeginning", () => {
        result = insertFullTextBlockAt(0);
      });

      if(!result || !result.section){
        alert("Could not create a new song part.");
        return;
      }
      pendingFullBlockScroll = { index: 0, focusTextarea: true, forceAlignTop: true };
      renderSheet();
      renderTabs();
      renderSheetTitleBar();
      refreshDisplayedNoteCells();
      updateKeyFromAllNotes();
    });

    const delBtn = document.createElement("button");
    delBtn.className = "btn secondary sheetDeleteBtn";
    delBtn.textContent = "✕";
    delBtn.title = "Delete last page";
    delBtn.style.width = "38px";
    delBtn.style.height = "34px";
    delBtn.style.borderRadius = "999px";
    delBtn.style.fontWeight = "1100";

    delBtn.addEventListener("click", () => {
      if(sheetHeaderBtnLock) return;
      sheetHeaderBtnLock = true; setTimeout(()=>{sheetHeaderBtnLock=false;}, 220);
      const pages = getVisibleSectionPages().filter(s => s !== "Full");
      // don't allow deleting the first Verse 1 base page
      const candidates = pages.filter(s => !BASE_PAGES.includes(s));
      const sec = candidates.length ? candidates[candidates.length-1] : null;
      if(!sec){
        alert("Nothing to delete (base pages remain; only extra pages can be removed).");
        return;
      }
      if(!confirm(`Delete page "${sec}"? This clears its cards and hides the page.`)) return;

      editProject("deletePageFull", () => {
        deleteSectionPage(sec);
        syncFullTextFromSections();
      });

      render();
    });

    right.appendChild(addBtn);
    right.appendChild(delBtn);
  }else{
    const addBtn = document.createElement("button");
    addBtn.className = "btn secondary sheetAddBtn";
    addBtn.textContent = "+";
    addBtn.title = "Add next page";
    addBtn.style.width = "38px";
    addBtn.style.height = "34px";
    addBtn.style.borderRadius = "999px";
    addBtn.style.fontWeight = "1100";
   addBtn.addEventListener("click", () => {
  if(sheetHeaderBtnLock) return;
  sheetHeaderBtnLock = true; setTimeout(()=>{sheetHeaderBtnLock=false;}, 220);
  const next = findNextSectionToEnable(state.currentSection);

  let target = null;

  editProject("addPage", () => {
    if(next === "__CREATE_EXTRA__"){
      target = createExtraSection();     // ✅ makes EXTRA 1 / EXTRA 2 / ...
    }else{
      enableSection(next);               // ✅ base page enable
      target = next;
    }

    // keep Full page synced
    syncFullTextFromSections();
  });

  if(!target){
    alert("Could not create an extra page.");
    return;
  }

  goToSection(target);
});

    const delBtn = document.createElement("button");
    delBtn.className = "btn secondary sheetDeleteBtn";
    delBtn.textContent = "✕";
    delBtn.title = "Delete this page";
    delBtn.style.width = "38px";
    delBtn.style.height = "34px";
    delBtn.style.borderRadius = "999px";
    delBtn.style.fontWeight = "1100";
    delBtn.addEventListener("click", () => {
      if(sheetHeaderBtnLock) return;
      sheetHeaderBtnLock = true; setTimeout(()=>{sheetHeaderBtnLock=false;}, 220);
      const sec = state.currentSection;
      if(!confirm(`Delete page "${sec}"? This clears its cards and hides the page.`)) return;

      editProject("deletePage", () => {
        deleteSectionPage(sec);
        syncFullTextFromSections();
      });

      // move somewhere safe
      const pages = getVisibleSectionPages();
      const idx = pages.indexOf(sec);
      const fallback = pages[(idx+1) % pages.length] || "Full";
      goToSection(fallback === sec ? "Full" : fallback);
    });

    right.appendChild(addBtn);
    right.appendChild(delBtn);
  }


  el.sheetTitle.appendChild(left);
  el.sheetTitle.appendChild(right);
}


// Lyric dictation (Full view). One session at a time, tied to one song and one section.
// - Audio is cut into phrases at pauses and transcribed in order; text is inserted strictly in
//   that order, so a failed phrase holds back the ones after it until it is retried.
// - Leaving the page or locking the screen *stops* the session: the phrase being spoken is
//   still sent and in-flight results are still inserted (nothing is thrown away). While the
//   microphone is still starting, hiding the page does not end the session (some Android
//   phones show the permission prompt as its own screen); it is checked once the mic is open.
// - The session follows the song by id, not one copy of it: a cloud pull, another tab or Undo
//   can swap in a new copy of the open song and re-render the Full view, and the session then
//   carries on in the section's new textarea. Opening a different song stops it; text that
//   cannot be placed any more is shown in a notice instead of being dropped.
const DICTATION_STYLE_KEY = "srp-dictation-style-v1";
const DICTATION_STYLES = [
  ["hiphop", "Hip-hop/Rap"],
  ["worship", "Worship/Gospel"],
  ["country", "Country"],
  ["pop", "Pop/Rock"],
  ["rnb", "R&B"],
  ["general", "General"]
];
let fullLyricsDictation = null;

function getDictationStyle(){
  try{
    const v = localStorage.getItem(DICTATION_STYLE_KEY);
    if(DICTATION_STYLES.some(([id]) => id === v)) return v;
  }catch{}
  return "hiphop";
}
function setDictationStyle(v){
  if(!DICTATION_STYLES.some(([id]) => id === v)) return;
  try{ localStorage.setItem(DICTATION_STYLE_KEY, v); }catch(err){ console.warn("Could not remember the dictation style", err); }
  document.querySelectorAll("select.fullLyricsStyle").forEach(s => { if(s.value !== v) s.value = v; });
}
function transcribeLyricsAudio(blob){
  return suiteCloudApi("/api/lyrics-dictation", {
    method:"POST",
    body:blob,
    headers:{ "Content-Type":"audio/wav", "X-Dictation-Style":getDictationStyle() }
  });
}
// Finish the session: keep listening no longer, but transcribe and insert what was captured.
function stopFullLyricsDictation(){
  fullLyricsDictation?.stop();
}
function spokenLyricsToText(text){
  return String(text || "").replace(/\b(?:new|next)[\s,.-]+bar\b[.,!?;:]?/gi, "\n\n")
    .replace(/[^\S\n]*\n[^\S\n]*/g, "\n").replace(/^[^\S\n]+|[^\S\n]+$/g, "");
}
function lyricsPcmWav(parts, rate){
  const count = parts.reduce((n,p)=>n+p.length,0);
  const pcm = new Float32Array(count); let pos=0;
  parts.forEach(p=>{pcm.set(p,pos);pos+=p.length;});
  const size=Math.floor(count*16000/rate);
  const buffer=new ArrayBuffer(44+size*2), v=new DataView(buffer);
  const tag=(at,text)=>{for(let i=0;i<text.length;i++)v.setUint8(at+i,text.charCodeAt(i));};
  tag(0,'RIFF');v.setUint32(4,36+size*2,true);tag(8,'WAVE');tag(12,'fmt ');
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
  tag(36,'data');v.setUint32(40,size*2,true);
  for(let i=0;i<size;i++){
    const first=Math.floor(i*rate/16000), last=Math.min(count,Math.floor((i+1)*rate/16000));
    let sum=0;for(let j=first;j<last;j++)sum+=pcm[j];
    const sample=Math.max(-1,Math.min(1,sum/Math.max(1,last-first)));
    v.setInt16(44+i*2,sample<0?sample*32768:sample*32767,true);
  }
  return new Blob([buffer],{type:'audio/wav'});
}
function makeDictationStyleSelect(){
  const select = document.createElement("select");
  select.className = "fullLyricsStyle";
  select.title = "Dictation style (helps spell lyrics for this genre)";
  select.setAttribute("aria-label", "Dictation style");
  for(const [id, label] of DICTATION_STYLES){
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = label;
    select.appendChild(opt);
  }
  select.value = getDictationStyle();
  select.addEventListener("change", () => setDictationStyle(select.value));
  select.addEventListener("pointerdown", (e) => e.stopPropagation());
  return select;
}
function waitUntilVisible(ms){
  return new Promise(resolve => {
    if(!document.hidden){ resolve(true); return; }
    const done = (v) => { clearTimeout(timer); document.removeEventListener("visibilitychange", onChange); resolve(v); };
    const onChange = () => { if(!document.hidden) done(true); };
    const timer = setTimeout(() => done(!document.hidden), ms);
    document.addEventListener("visibilitychange", onChange);
  });
}
// The context made in the tap can still be suspended once the microphone is open (Android can
// interrupt audio for the permission prompt). Resume it; if it will not run, use a fresh one
// (the tap still counts as user activation). A context that never runs is caught by the
// session's no-audio check.
async function runningDictationContext(ctx){
  const resume = (c) => Promise.race([Promise.resolve(c.resume?.()).catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
  if(ctx && ctx.state !== "closed"){
    if(ctx.state !== "running") await resume(ctx);
    if(ctx.state === "running") return ctx;
    ctx.close?.().catch?.(() => {});
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const fresh = new Ctx();
  if(fresh.state !== "running") await resume(fresh);
  return fresh;
}
function attachFullLyricsMic(ta, card, actions, sectionIndex){
  const mic=document.createElement('button');mic.type='button';mic.className='pillBtn fullLyricsMic';
  mic.textContent='🎤';mic.title='Speak lyrics into this section';mic.setAttribute('aria-label',mic.title);mic.setAttribute('aria-pressed','false');
  const info=document.createElement('div');info.className='fullLyricsVoiceInfo';info.setAttribute('role','status');info.setAttribute('aria-live','polite');info.hidden=true;
  // The mic stays next to + / × with the style picker after it, so on a phone the floating
  // R button (bottom right) cannot cover it.
  card.appendChild(info);actions.appendChild(mic);actions.appendChild(makeDictationStyleSelect());
  mic.addEventListener('click',e=>{
    e.preventDefault();e.stopPropagation();
    const cur=fullLyricsDictation;
    if(cur?.mic===mic&&!cur.isStopped()){cur.stop();return;}
    stopFullLyricsDictation();
    // This button's status line is the one in its own card (re-renders can replace elements).
    const ownInfo=info.isConnected?info:(card.querySelector('.fullLyricsVoiceInfo')||info);
    // A session that is still finishing (or waiting for Retry) keeps its own status line.
    let status=cur?.info||ownInfo;
    if(cur&&!cur.isFinished()&&status.isConnected&&card.contains(status)){
      status=document.createElement('div');status.className='fullLyricsVoiceInfo';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
      cur.info.after(status);
    }else status=ownInfo;
    // iOS Safari only lets audio start inside the tap itself: create/resume before any await.
    let context=null;
    try{const Ctx=window.AudioContext||window.webkitAudioContext;context=new Ctx();context.resume?.().catch(()=>{});}
    catch(err){status.hidden=false;status.textContent='Microphone recording is unavailable in this browser.';return;}
    startFullLyricsDictation({ta,mic,info:status,sectionIndex,context});
  });
  // The Full view was re-rendered (this song, possibly a newer copy of it): continue in the new editor.
  const s=fullLyricsDictation;
  if(s&&s.projectId===String(state.project?.id||'')&&s.sectionIndex===sectionIndex)s.rebind(ta,mic,info);
}
// A tiny live level meter so you can see the microphone is hearing you.
function micLevelBars(level){
  const n=Math.max(0,Math.min(5,Math.round(Math.sqrt(Math.max(0,level))*5)));
  return '▮'.repeat(n)+'▯'.repeat(5-n);
}
// Plain-language reasons the microphone could not start, with what to do.
function micErrorMessage(err){
  const name=String(err?.name||''),msg=String(err?.message||err||'');
  if(name==='NotAllowedError'||name==='SecurityError'||/permission|denied|not allowed/i.test(msg))
    return 'The microphone is blocked for this site. Tap the icon left of the web address → Permissions (or Site settings) → Microphone → Allow, then tap 🎤 again.';
  if(name==='NotFoundError'||name==='OverconstrainedError')return 'No microphone was found on this device.';
  if(name==='NotReadableError'||name==='AbortError')return 'The microphone is busy (another app or tab may be using it). Close that, then tap 🎤 again.';
  return 'Could not start voice to text: '+msg;
}
let dictationServiceCheckedAt=0;
function startFullLyricsDictation({ta,mic,info,sectionIndex,context}){
  const tip='Say “new bar” (or “next bar”) to leave a blank line between bars. Tap the mic to stop. Text appears after a pause.';
  const projectId=String(state.project?.id||'');
  const songName=String(state.project?.name||'').trim()||'this song';
  let boundProject=state.project; // the copy of the song the textarea was rendered from
  let stopped=false,finished=false,starting=true,stream=null,source=null,processor=null,gain=null;
  let parts=[],samples=0,hasSpeech=false,quiet=0,frames=0,waiting=false,watchdog=0,noiseFloor=1;
  // The voice meter is on screen from the tap: "Getting the microphone ready" with empty bars, then
  // "Listening" with live bars as soon as sound flows, so it is clear when to start talking.
  let level=0,phase='starting',phrasesSent=0,partsRms=[];
  let cursor=ta.selectionStart??ta.value.length,end=ta.selectionEnd??cursor;
  let pendingCommand='',failure=null,pumping=false,held='';
  const segments=[]; // phrases waiting to be transcribed / inserted, oldest first
  const session={projectId,sectionIndex,mic,info,stop,rebind,onHidden,isStopped:()=>stopped,isFinished:()=>finished};
  fullLyricsDictation=session;
  info.hidden=false;
  const sameSong=()=>String(state.project?.id||'')===projectId;
  // Write only into the editor that shows the song's current copy; otherwise hold the text
  // until the Full view is rendered again (rebind) or the session ends (notice).
  const canWrite=()=>sameSong()&&state.project===boundProject&&ta.isConnected;
  const setStatus=(text)=>{info.hidden=false;info.textContent=text;};
  function showMeter(){
    if(failure||finished||stopped)return;
    const bars=micLevelBars(level);
    if(phase==='starting')setStatus(`Getting the microphone ready ${bars} one moment… ${tip}`);
    else if(phase==='waiting')setStatus(`Waiting for sound from the microphone ${bars} ${tip}`);
    else if(phase==='sending')setStatus(`Listening ${bars} (transcribing your last phrase…) ${tip}`);
    else setStatus(`Listening ${bars} go ahead. ${tip}`);
  }
  const paintMic=()=>{
    const active=fullLyricsDictation===session;
    if(!active&&fullLyricsDictation?.mic===session.mic)return; // a newer session owns this button
    session.mic.textContent=!active||failure?'🎤':(stopped?'…':'⏹');
    session.mic.setAttribute('aria-pressed',active&&!stopped?'true':'false');
  };
  const manual=e=>{if(e.isTrusted){cursor=ta.selectionStart??ta.value.length;end=ta.selectionEnd??cursor;}};
  ta.addEventListener('input',manual);
  function rebind(newTa,newMic,newInfo){
    if(finished)return;
    ta.removeEventListener('input',manual);
    // Adopt the new view's status line (moving any Retry/Download controls into it). Swapping our
    // old element into the page instead left the new mic button pointing at a detached status
    // line, so every later session ran invisibly.
    if(newInfo&&newInfo!==info){newInfo.hidden=info.hidden;newInfo.replaceChildren(...info.childNodes);info.remove();info=newInfo;session.info=newInfo;}
    const oldValue=ta.value;
    ta=newTa;session.mic=newMic;boundProject=state.project;
    if(ta.value===oldValue){cursor=Math.min(cursor,ta.value.length);end=Math.min(end,ta.value.length);}
    else{
      // A newer copy of the song arrived: keep inserting in front of the same text if it is still there.
      const tail=oldValue.slice(end);
      cursor=end=(tail&&ta.value.endsWith(tail))?ta.value.length-tail.length:ta.value.length;
    }
    ta.addEventListener('input',manual);
    paintMic();
    if(held&&canWrite()){const t=held;held='';insertText(t);}
  }
  function insertText(text){
    if(!canWrite()){held+=(held&&!/\s$/.test(held)&&!/^\s/.test(text)?' ':'')+text;return;}
    let words=text;
    const before=ta.value.slice(0,cursor),after=ta.value.slice(end);
    if(before&&!/\s$/.test(before)&&!/^\s/.test(words))words=' '+words;
    const suffix=after&&!/^\s/.test(after)&&!/\s$/.test(words)?' ':'';
    ta.value=before+words+suffix+after;cursor=before.length+words.length;end=cursor;
    ta.setSelectionRange(cursor,cursor);lastLyricsTextarea=ta;ta.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function insert(text,final=false){
    // Keep a trailing command word until the next phrase, so a phrase boundary between
    // “new” and “bar” cannot turn the command into lyric text.
    text=pendingCommand+text;pendingCommand='';
    if(!final&&/\b(?:new|next)\s*[.,!?]?$/i.test(text)){
      const m=text.match(/\b(?:new|next)\s*[.,!?]?$/i);pendingCommand=m[0].replace(/[.,!?]/g,'').trim()+' ';text=text.slice(0,m.index);
    }
    const words=spokenLyricsToText(text);
    if(words)insertText(words);
  }
  function cleanupCapture(){
    clearTimeout(watchdog);
    if(processor){processor.onaudioprocess=null;processor.disconnect();}
    source?.disconnect();gain?.disconnect();stream?.getTracks().forEach(t=>t.stop());
    if(context){context.close().catch(()=>{});context=null;}
  }
  function finish(){
    if(finished)return;
    finished=true;
    ta.removeEventListener('input',manual);
    if(fullLyricsDictation===session)fullLyricsDictation=null;
    paintMic();
    if(held.trim())showSyncNotice([`Dictated text could not be placed in “${songName}” because the song or its Full view was closed. Here it is so you can paste it: “${held.trim()}”`]);
    held='';
    if(!failure){info.hidden=true;info.textContent='';}
  }
  function showFailure(seg,err){
    failure=seg;
    setStatus('Transcription failed: '+(err?.message||'unknown error')+' Your audio is kept. ');
    const url=URL.createObjectURL(seg.blob),link=document.createElement('a');
    link.href=url;link.download='lyrics-dictation.wav';link.textContent='Download recording';
    const retry=document.createElement('button');retry.type='button';retry.textContent='Retry transcription';
    retry.addEventListener('click',()=>{
      retry.disabled=true;failure=null;seg.state='queued';
      setStatus('Retrying… '+tip);
      pump();
    });
    info.append(link,' ',retry);
  }
  async function pump(){
    if(pumping)return;
    pumping=true;
    try{
      while(segments.length){
        const seg=segments[0];
        if(seg.state==='failed')return; // waits for Retry; later phrases stay behind it
        if(seg.state==='queued'){
          seg.state='sending';
          if(stopped)setStatus('Finishing transcription… '+tip);else{phase='sending';showMeter();}
          try{seg.text=String((await transcribeLyricsAudio(seg.blob))?.text||'');seg.state='done';}
          catch(err){
            seg.state='failed';
            // Stop listening, keep every captured phrase in order until this one succeeds.
            if(!stopped){stopped=true;flush();cleanupCapture();}
            showFailure(seg,err);
            paintMic();
            return;
          }
        }
        segments.shift();
        try{insert(seg.text);}
        catch(err){console.error('Could not insert dictated text',err);held+=(held?' ':'')+String(seg.text||'');}
        if(!stopped&&!segments.length){phase='listening';showMeter();}
      }
    }finally{
      pumping=false;
      if(stopped&&!segments.length&&!finished){
        if(pendingCommand){const word=pendingCommand;pendingCommand='';insert(word,true);}
        finish();
      }
    }
  }
  function flush(){
    const audioParts=parts,rate=context?.sampleRate,speech=hasSpeech;
    parts=[];partsRms=[];samples=0;hasSpeech=false;quiet=0;
    if(!speech||!audioParts.length||!rate)return;
    phrasesSent++;
    segments.push({blob:lyricsPcmWav(audioParts,rate),state:'queued',text:''});
    pump();
  }
  function stop(){
    if(stopped)return;
    // Stopped before anything was sent: someone who talked from the first moment and never paused set the
    // noise floor with their own voice, so nothing counted as speech. Send what was heard if it holds
    // clear sound (Whisper's voice detection ignores a recording that is only background noise).
    if(!hasSpeech&&!phrasesSent&&partsRms.length){
      const peak=Math.max(...partsRms),low=Math.min(...partsRms);
      if(peak>0.03||peak>low*3)hasSpeech=true;
    }
    stopped=true;flush();cleanupCapture();paintMic();
    if(!segments.length)pump();
  }
  // Screen lock / app switch. While the microphone is starting this is usually the permission
  // prompt, so the decision waits until the microphone is open.
  function onHidden(){
    if(!starting)stop();
  }
  function fail(message){
    failure=failure||{};
    setStatus(message);
    stop();
  }
  // No audio frames at all means the context or the microphone is not running.
  function onAudio(e){
        if(stopped)return;
        frames++;
        if(waiting){waiting=false;clearTimeout(watchdog);}
        if(phase==='starting'||phase==='waiting')phase='listening';
        const data=new Float32Array(e.inputBuffer.getChannelData(0));
        let power=0;for(const x of data)power+=x*x;
        const rms=Math.sqrt(power/data.length);
        // Phones boost background noise (auto gain), so a fixed threshold can hear "speech" all
        // the time and never find the pause that sends a phrase. Track the room's noise floor
        // (a slowly rising minimum) and count as speech only what is clearly above it.
        noiseFloor=Math.min(noiseFloor*1.015,Math.max(rms,1e-5));
        const speech=rms>Math.max(0.008,noiseFloor*2.8);
        level=rms/Math.max(0.02,noiseFloor*6);
        if(frames%2===0||frames===1)showMeter();
        // Keep a lead-in before detected speech, then submit only nonoverlapping phrases.
        parts.push(data);partsRms.push(rms);samples+=data.length;
        if(speech){hasSpeech=true;quiet=0;}else quiet+=data.length;
        if(!hasSpeech&&!phrasesSent){
          // Opening words that set the first noise-floor reading only count as speech once the floor has
          // dropped (at the first pause): look back through the kept audio with the new floor.
          const thr=Math.max(0.008,noiseFloor*2.8);
          let last=-1;for(let i=partsRms.length-1;i>=0;i--)if(partsRms[i]>thr){last=i;break;}
          if(last>=0){hasSpeech=true;quiet=0;for(let i=last+1;i<parts.length;i++)quiet+=parts[i].length;}
        }
        const rate=e.inputBuffer.sampleRate||context.sampleRate;
        // A phrase is sent after a short pause, or after 12 s of continuous sound at the latest.
        if(hasSpeech&&((quiet/rate>0.9&&samples/rate>1.5)||samples/rate>12))flush();
        else if(!hasSpeech){
          // Until the first phrase is sent, keep everything since the microphone opened (up to 8 s): someone
          // who starts talking at once sets the first noise-floor reading with their own voice, so speech is
          // only recognised at their first pause, and the opening words must still be there. Later phrases
          // keep a 0.6 s lead-in so a soft first syllable is not clipped.
          const keep=(phrasesSent?0.6:8)*rate;
          while(parts.length>1&&samples-parts[0].length>=keep){samples-=parts[0].length;parts.shift();partsRms.shift();}
        }
        if(segments.length>8){setStatus('Transcription is falling behind. Finishing captured audio…');stop();}
  }
  function buildCapture(){
    try{processor&&(processor.onaudioprocess=null);processor?.disconnect();source?.disconnect();gain?.disconnect();}catch{}
    source=context.createMediaStreamSource(stream);processor=context.createScriptProcessor(4096,1,1);gain=context.createGain();gain.gain.value=0;
    source.connect(processor);processor.connect(gain);gain.connect(context.destination);
    processor.onaudioprocess=onAudio;
  }
  // No sound yet: rebuild the capture once in a brand-new audio engine before giving up.
  let rebuilt=false;
  async function rebuildCapture(){
    rebuilt=true;
    try{
      const old=context;
      const fresh=new (window.AudioContext||window.webkitAudioContext)();
      if(fresh.state!=='running')await Promise.race([Promise.resolve(fresh.resume?.()).catch(()=>{}),new Promise(r=>setTimeout(r,1200))]);
      if(stopped||frames){fresh.close?.().catch?.(()=>{});return;}
      context=fresh;buildCapture();old?.close?.().catch?.(()=>{});
    }catch(err){console.warn('Could not rebuild the dictation capture',err);}
  }
  function checkAudio(){
    if(stopped||frames)return;
    waiting=true;
    if(context&&context.state!=='running')context.resume?.().catch(()=>{});
    phase='waiting';showMeter();
    if(!rebuilt)rebuildCapture();
    watchdog=setTimeout(()=>{
      if(!stopped&&!frames)fail('No sound is reaching voice to text from the microphone. Make sure no other app is using it, then tap 🎤 to try again.');
    },4000);
  }
  paintMic();
  showMeter();
  (async()=>{
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error('Microphone recording is unavailable in this browser.');
      // Check sign-in and the transcription service while the microphone opens (not before it), so
      // listening starts sooner; a check that passed in the last 10 minutes is not repeated.
      const check=Date.now()-dictationServiceCheckedAt<600000?Promise.resolve():suiteCloudApi('/api/lyrics-dictation',{method:'GET'}).then(()=>{dictationServiceCheckedAt=Date.now();});
      check.catch(()=>{});
      stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
      if(stopped){cleanupCapture();return;}
      await check;
      if(stopped){cleanupCapture();return;}
      if(!(await waitUntilVisible(1500))){
        starting=false;
        fail('Voice to text stopped because the screen was locked or another app opened. Tap 🎤 to start again.');
        return;
      }
      // Build the capture in an audio engine created AFTER the microphone opened (as the
      // original build did). On Android, opening the mic switches audio modes and an engine made
      // earlier (in the tap) can stay "running" while delivering no sound at all. The engine made
      // in the tap is kept as the fallback iOS needs (it only allows audio started in a tap).
      const tapContext=context;
      let fresh=null;
      try{fresh=new (window.AudioContext||window.webkitAudioContext)();}catch{}
      if(fresh&&fresh.state!=='running')await Promise.race([Promise.resolve(fresh.resume?.()).catch(()=>{}),new Promise(r=>setTimeout(r,1200))]);
      if(fresh&&fresh.state==='running'){context=fresh;if(tapContext&&tapContext!==fresh)tapContext.close?.().catch?.(()=>{});}
      else{fresh?.close?.().catch?.(()=>{});context=await runningDictationContext(tapContext);}
      starting=false;
      if(stopped){cleanupCapture();return;}
      buildCapture();
      stream.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(!stopped){setStatus('Microphone disconnected. Finishing captured audio…');stop();}}));
      watchdog=setTimeout(checkAudio,2500);
      showMeter();
    }catch(err){
      starting=false;
      failure=failure||{};
      setStatus(micErrorMessage(err));
      stopped=true;cleanupCapture();finish();
    }
  })();
}
// Screen lock, app switch or navigation: finish, never discard.
window.addEventListener("pagehide", stopFullLyricsDictation);
document.addEventListener("visibilitychange", () => {
  if(document.hidden) fullLyricsDictation?.onHidden();
});
function renderSheet(){
  // A Full-view re-render of the same song hands a running dictation the new textarea; any
  // other view or another song ends it (what was captured is still transcribed).
  const dictation = fullLyricsDictation;
  if(dictation && (state.currentSection !== "Full" || state.fullPerfMode || dictation.projectId !== String(state.project?.id || ""))) stopFullLyricsDictation();
  cancelChordDragCopy();
  renderSheetTitleBar();
  renderSheetActions();

  state.playCardIndex = null;

if(state.currentSection === "Full"){
  // ✅ BSP-style Full Song View performance layout (used when AutoScroll is ON)
  if(state.fullPerfMode){
    if(el.sheetHint) el.sheetHint.textContent = "";
    (el.sheetInner || el.sheetBody).innerHTML = "";

    const fullText = String(state.project?.fullText || "");

    // Parse blocks using the same break-line rules
    const lines = fullText.replace(/\r\n/g,"\n").replace(/\r/g,"\n").split("\n");
    const blocks = [];
    let cur = null;
    const flush = () => {
      if(!cur) return;
      // trim leading/trailing empties
      while(cur.body.length && String(cur.body[0]||"").trim() === "") cur.body.shift();
      while(cur.body.length && String(cur.body[cur.body.length-1]||"").trim() === "") cur.body.pop();
      blocks.push(cur);
      cur = null;
    };
    for(const raw of lines){
      const br = _parseBreakLine(raw);
      if(br){
        flush();
        cur = { title: String(br.title||"").trim(), body: [] };
        continue;
      }
      if(!cur) continue;
      cur.body.push(String(raw ?? ""));
    }
    flush();
    if(!blocks.length) blocks.push({ title:"", body:[] });

    const host = document.createElement("div");
    host.className = "fullPerf";

    const scroll = document.createElement("div");
    scroll.id = "fullPerfScroll";
    scroll.className = "fullPerfScroll";

    // Build line items for ticking + playback
    const items = [];
    const parsedForPerf = parseFullTextToSectionCards(fullText || "");
    const pageOrderForPerf = getAllSectionOrder().filter(s => s !== "Full");
    const perfSectionLineCursor = Object.create(null);

    blocks.forEach((b, blockIndex) => {
      const perfSecKey = pageOrderForPerf[blockIndex] || pageOrderForPerf[pageOrderForPerf.length - 1] || "PAGE 1";
      if(!Number.isFinite(perfSectionLineCursor[perfSecKey])) perfSectionLineCursor[perfSecKey] = 0;
      const sec = document.createElement("div");
      sec.className = "fullPerfSection";

      const head = document.createElement("div");
      head.className = "fullPerfHead";

      const l1 = document.createElement("div");
      l1.className = "fullPerfLine";
      const pill = document.createElement("div");
      pill.className = "fullPerfPill";
      // v2.2.5: this is the ACTUAL title pill visible in Full Song View.
      // Style it at creation time so no inherited/mobile theme can turn it dark.
      pill.style.setProperty("background", "#efc85d", "important");
      pill.style.setProperty("background-image", "linear-gradient(180deg,#f7d774 0%,#efc85d 58%,#dda93a 100%)", "important");
      pill.style.setProperty("color", "#111", "important");
      pill.style.setProperty("-webkit-text-fill-color", "#111", "important");
      pill.style.setProperty("border", "1px solid #d6aa3f", "important");
      pill.style.setProperty("font-weight", "1000", "important");
      pill.style.setProperty("text-shadow", "none", "important");
      pill.style.setProperty("box-shadow", "inset 0 1px 0 rgba(255,255,255,.45),0 4px 10px rgba(0,0,0,.25)", "important");
      pill.textContent = String(b.title || "Song Part").trim() || "Song Part";
      const l2 = document.createElement("div");
      l2.className = "fullPerfLine";
      head.appendChild(l1);
      head.appendChild(pill);
      head.appendChild(l2);
      sec.appendChild(head);

      // ✅ BSP-style Full Song View (SRP):
      // Render EVERY eligible lyric line as its own 4-beat row (no missing first lines).
      // - Skips headings + chord-only lines
      // - Manual “/” split overrides AutoSplit
      const body = Array.isArray(b.body) ? b.body : [];

      for(const rawLine of body){
        const t = String(rawLine ?? "").replace(/\s+$/g,"").trim();
        if(!t) continue;
        if(_fullPerf_isHeadingLine(t)) continue;
        if(_fullPerf_isChordLine(t)) continue;

        const beats = _fullPerf_computeBeats(t);
        const row = document.createElement("div");
        row.className = "fullPerfRow";
        const rowIndex = items.length;
        row.title = "Tap to carry on AutoScroll from this line";
        row.addEventListener("click", () => chooseFullPerfLine(rowIndex));

        const boxes = [];
        for(let i=0;i<4;i++){
          const bx = document.createElement("div");
          bx.className = "fullPerfBox";
          bx.textContent = String(beats[i] || "");
          row.appendChild(bx);
          boxes.push(bx);
        }
        appendFullPerfSyllableCount(boxes, t);
        sec.appendChild(row);

        const perfRows = Array.isArray(parsedForPerf?.[perfSecKey]) ? parsedForPerf[perfSecKey] : [];
        const perfLineIdx = perfSectionLineCursor[perfSecKey] || 0;
        const perfLine = perfRows[perfLineIdx] || null;
        perfSectionLineCursor[perfSecKey] = perfLineIdx + 1;

        items.push({
          rowEl: row,
          boxes,
          sectionKey: perfSecKey,
          lineIndex: perfLineIdx,
          lyrics: String(t || ""),
          playSlots: _normalizeFullPerfPlaySlots(perfLine?.chords)
        });
      }

      scroll.appendChild(sec);
    });

    host.appendChild(scroll);
    (el.sheetInner || el.sheetBody).appendChild(host);

    // Save items for ticking
    state.fullPerfItems = items;
    // When rendering while AutoScroll is ON, start near the current scroll position
    state.fullPerfLineIndex = clamp(Number(state.fullPerfLineIndex)||0, 0, Math.max(0, items.length - 1));

    // Keep nearest line selection updated ONLY on user manual scroll (prevents "bouncing")
    const hostScroll = getFullPerfScrollHost();
    const markUserScroll = () => { state.fullPerfUserScrollUntil = Date.now() + 900; };
    (hostScroll || scroll).addEventListener("touchstart", markUserScroll, {passive:true});
    (hostScroll || scroll).addEventListener("touchmove", markUserScroll, {passive:true});
    (hostScroll || scroll).addEventListener("wheel", markUserScroll, {passive:true});

    (hostScroll || scroll).addEventListener("scroll", () => {
      if(!state.autoScrollOn) return;
      const now = Date.now();
      // Ignore programmatic smooth-scroll updates
      if(now < (state.fullPerfProgramScrollUntil||0)) return;
      // Only update while user is actively scrolling
      if(now > (state.fullPerfUserScrollUntil||0)) return;
      // During AutoScroll engage, ignore scroll events so we don't snap to a line above.
      if(now < (state.fullPerfLockLineUntil||0)) return;
      state.fullPerfLineIndex = findFirstVisibleFullPerfLineIndex();
    }, { passive:true });

    return;
  }

  // ✅ Full page editor is now SECTION BLOCKS (no overlay), so:
  // - No black break lines are visible
  // - Yellow pill + buttons never overlap lyrics
  if(el.sheetHint) el.sheetHint.textContent = "";
  (el.sheetInner || el.sheetBody).innerHTML = "";

  const splitBlocks = splitFullTextBlocks;
  const blocksToFullText = fullTextBlocksToText;

  // Show the text in canonical block form. This is formatting only: it is saved with the
  // next real edit, not on its own (a render must never count as a change to sync).
  let blocks = splitBlocks(pruneLegacyTrailingBlankFullBlocks(state.project.fullText || ""));
  state.project.fullText = blocksToFullText(blocks);

  // Ensure we have enough section names for block mapping
  const pageOrder = getAllSectionOrder().filter(s => s !== "Full");
  while(pageOrder.length < blocks.length){
    editProject("ensureExtras", () => {
      createExtraSection({ enable:false });
    });
    pageOrder.splice(0, pageOrder.length, ...getAllSectionOrder().filter(s => s !== "Full"));
  }

  const fullWrap = document.createElement("div");
  fullWrap.className = "fullSectionEditor";

  let commitTimer = null;
  function commitNow(){
    const newText = blocksToFullText(blocks);
    // The visible text edit is already recorded by quickSaveFullText(). Updating
    // derived card/section state here must NOT create a second history entry;
    // otherwise the first Undo appears to do nothing.
    const wasLocked = history.lock;
    history.lock = true;
    try{
      state.project.fullText = newText;
      applyFullTextToProjectSections(state.project.fullText || "");
      cleanupDeletedBaseSections();
    }finally{
      history.lock = wasLocked;
    }
    history.lastSig = projectSignature(state.project);
    updateUndoRedoUI();
    renderTabs();
    renderSheetTitleBar();
    refreshDisplayedNoteCells();
    updateKeyFromAllNotes();
    saveCurrentProject();
  }
  function commitDebounced(){
    if(commitTimer) clearTimeout(commitTimer);
    commitTimer = setTimeout(() => {
      commitNow();
      refreshRhymesFromActive();
    }, 160);
  }

  // ✅ Make + / × feel instant on mobile: update UI immediately, then do heavy sync in the debounce.
  // Also guard against accidental double-taps.
  let pillActionLock = false;
  function withPillActionLock(fn){
    if(pillActionLock) return;
    pillActionLock = true;
    try{ fn(); }finally{ setTimeout(()=>{ pillActionLock = false; }, 320); }
  }

  // ✅ Avoid mobile "double fire" (pointerup + click). Use ONE tap event.
  function bindTap(elm, handler){
    if(!elm) return;
    const hasPointer = typeof window !== "undefined" && !!window.PointerEvent;
    if(hasPointer){
      // On some mobile browsers, a synthetic click can still fire after pointerup.
      // We handle pointerup and explicitly swallow click to prevent double-add/delete.
      elm.addEventListener("pointerup", (e)=>{ e.preventDefault(); e.stopPropagation(); handler(e); }, {passive:false});
      elm.addEventListener("click", (e)=>{ e.preventDefault(); e.stopPropagation(); }, {capture:true});
    }else{
      elm.addEventListener("click", (e)=>{ e.preventDefault(); e.stopPropagation(); handler(e); });
    }
  }

  function quickSaveFullText(){
    // Persist immediately so refresh never loses newly added/removed blocks.
    try{
      const newText = blocksToFullText(blocks);
      editProject("quickFullSave", () => { state.project.fullText = newText; });
      saveCurrentProject();
    }catch(err){ console.error(err); }
  }

  blocks.forEach((b, idx) => {
    const sec = pageOrder[idx] || null;

    const card = document.createElement("div");
    card.className = "fullSectionCard";

    const head = document.createElement("div");
    head.className = "fullSectionHead";
    const leftLine = document.createElement("div");
    leftLine.className = "fullBreakLine";
    const rightLine = document.createElement("div");
    rightLine.className = "fullBreakLine";

    // v3.3.20: Full Song section titles edit directly inside the gold pill,
    // matching the card-page title control. No browser prompt/pop-up.
    const pill = document.createElement("input");
    pill.type = "text";
    pill.className = "crpSectionTitlePill crpSectionTitleInput";
    pill.placeholder = "Section title";
    pill.value = String(b.title || "").trim();
    pill.setAttribute("aria-label", "Section title");
    pill.addEventListener("pointerdown", (e) => e.stopPropagation());
    pill.addEventListener("click", (e) => e.stopPropagation());
    pill.addEventListener("keydown", (e) => {
      if(e.key === "Enter"){ e.preventDefault(); pill.blur(); }
    });
    let pillTitleTimer = null;
    const saveInlinePillTitle = () => {
      b.title = String(pill.value || "").trim();
      editProject("pillTitle", () => {
        ensurePageMeta();
        if(!state.project.sectionTitles) state.project.sectionTitles = {};
        if(sec){
          const v = String(b.title || "").trim();
          if(v) state.project.sectionTitles[sec] = v;
          else { try{ delete state.project.sectionTitles[sec]; }catch{} }
        }
      });
      quickSaveFullText();
      commitDebounced();
    };
    pill.addEventListener("input", () => {
      b.title = String(pill.value || "");
      clearTimeout(pillTitleTimer);
      pillTitleTimer = setTimeout(saveInlinePillTitle, 180);
    });
    pill.addEventListener("blur", () => {
      clearTimeout(pillTitleTimer);
      saveInlinePillTitle();
      renderTabs();
      renderSheetTitleBar();
    });

    head.appendChild(leftLine);
    head.appendChild(pill);
    head.appendChild(rightLine);

    const textWrap = document.createElement("div");
    textWrap.className = "fullSectionTextWrap";

    const ta = document.createElement("textarea");
    ta.className = "fullSectionText";
    _attachCaretRemember(ta);
    ta.placeholder = "Lyrics / chords...";
    const displaySemis = getTransposeSemis() || 0;
    ta.value = transposeFullSectionBodyForDisplay(
      Array.isArray(b.body) ? b.body.join("\n") : "",
      displaySemis
    );
    autosizeTextarea(ta);
    const syllOverlay = document.createElement("div");
    syllOverlay.className = "fullSectionSyllableOverlay";
    textWrap.appendChild(ta);
    textWrap.appendChild(syllOverlay);
    refreshFullSectionSyllableOverlay(ta, syllOverlay);
    watchFullTextareaWidth(ta);
    ta.addEventListener("focus", () => {
      lastLyricsTextarea = ta;
      refreshRhymesFromActive();
    });
    ta.addEventListener("click", () => {
      lastLyricsTextarea = ta;
      refreshRhymesFromActive();
    });
    ta.addEventListener("input", () => {
      const scroller = _getSheetScroller();
      const snap = {
        scrollTop: Number(scroller?.scrollTop) || 0,
        top: ta.getBoundingClientRect().top,
        bottom: ta.getBoundingClientRect().bottom,
      };
      autosizeTextarea(ta);
      refreshFullSectionSyllableOverlay(ta, syllOverlay);
      requestAnimationFrame(() => {
        if(document.documentElement.classList.contains('crp-integrated')){
          ensureFullCaretVisible(ta);
        }else{
          keepFullTextareaSteady(ta, snap);
        }
        refreshFullSectionSyllableOverlay(ta, syllOverlay);
      });
      if(document.documentElement.classList.contains('crp-integrated')){
        setTimeout(() => ensureFullCaretVisible(ta), 0);
        setTimeout(() => ensureFullCaretVisible(ta), 80);
      }
      const displaySemis = getTransposeSemis() || 0;
      const rawBodyText = transposeFullSectionBodyForDisplay(
        String(ta.value || ""),
        -displaySemis
      );
      b.body = rawBodyText.replace(/\r\n/g,"\n").replace(/\r/g,"\n").split("\n");
      // ✅ persist immediately so a fast refresh never loses edits
      quickSaveFullText();
      commitDebounced();
    });
    ta.addEventListener("paste", () => {
      setTimeout(() => {
        autosizeTextarea(ta);
        refreshFullSectionSyllableOverlay(ta, syllOverlay);
      }, 0);
    });

    const actions = document.createElement("div");
    actions.className = "fullSectionActions";
    const addBtn = document.createElement("button");
    addBtn.className = "pillBtn fullAddBtn";
    addBtn.textContent = "+";
    addBtn.title = "Add song part";
    addBtn.type = "button";
    bindTap(addBtn, () => {
      withPillActionLock(() => {
        const newIndex = idx + 1;
        editProject("insertFullBlockAfter", () => {
          insertFullTextBlockAt(newIndex);
        });
        blocks = splitBlocks(state.project.fullText || "");
        pendingFullBlockScroll = { index: newIndex, focusTextarea: true, forceAlignTop: false };
        saveCurrentProject();
        renderSheet();
        renderTabs();
        renderSheetTitleBar();
        refreshDisplayedNoteCells();
        updateKeyFromAllNotes();
        refreshRhymesFromActive();
      });
    });

    const delBtn = document.createElement("button");
    delBtn.className = "pillBtn fullDeleteBtn";
    delBtn.textContent = "×";
    delBtn.title = "Delete this song part";
    delBtn.type = "button";
    const doDelete = () => {
      if(!confirm("Delete this song part section?")) return;
      if(blocks.length <= 1){
        blocks = [{ title:"", body:[] }];
      }else{
        blocks.splice(idx, 1);
      }
      // Remove the corresponding page/card immediately (if it exists)
      if(sec){
        try{ deleteSectionPage(sec); }
        catch(err){ console.error("Could not remove the page for this song part", err); }
      }
      state.project.fullText = blocksToFullText(blocks);
      quickSaveFullText();
      renderSheet();
      commitDebounced();
    };
    bindTap(delBtn, () => {
      withPillActionLock(doDelete);
    });
    actions.appendChild(addBtn);
    actions.appendChild(delBtn);
    attachFullLyricsMic(ta, card, actions, idx);

    card.appendChild(head);
    card.appendChild(textWrap);
    card.appendChild(actions);
    fullWrap.appendChild(card);
  });

  (el.sheetInner || el.sheetBody).appendChild(fullWrap);
  requestAnimationFrame(() => {
    try{
      fullWrap.querySelectorAll("textarea.fullSectionText").forEach((oneTa) => {
        autosizeTextarea(oneTa);
        const oneOverlay = oneTa.parentElement?.querySelector(".fullSectionSyllableOverlay");
        refreshFullSectionSyllableOverlay(oneTa, oneOverlay);
      });
    }catch{}
    try{
      if(pendingFullBlockScroll && Number.isFinite(Number(pendingFullBlockScroll.index))){
        const cards = Array.from(fullWrap.querySelectorAll('.fullSectionCard'));
        const targetCard = cards[clamp(Number(pendingFullBlockScroll.index) || 0, 0, Math.max(0, cards.length - 1))];
        if(targetCard){
          scrollFullSectionCardIntoView(targetCard, pendingFullBlockScroll || {});
        }
      }
    }catch(err){ console.error(err); }
    pendingFullBlockScroll = null;
  });
  return;
}

  el.sheetHint.textContent = "";
  const cardsWrap = document.createElement("div");
  cardsWrap.className = "cards";

  const arr = ensureSectionArray(state.currentSection);

  arr.forEach((line, idx) => {
    if(!Array.isArray(line.notes)) line.notes = Array(8).fill("");
    if(!Array.isArray(line.beats)) line.beats = Array(4).fill("");
    line.notes = Array.from({length:8}, (_,i)=> String(line.notes[i] ?? "").trim());
    line.beats = Array.from({length:4}, (_,i)=> String(line.beats[i] ?? "").trim());

const card = document.createElement("div");
card.className = "card";

/* ✅ Card top bar: number + syllables on the SAME top line, with + / × on the right */
const top = document.createElement("div");
top.className = "cardTop";

const topLeft = document.createElement("div");
topLeft.className = "cardTopLeft";

const topRight = document.createElement("div");
topRight.className = "cardTopRight";

/* Card number */
const num = document.createElement("div");
num.className = "cardNum";
num.textContent = String(idx + 1);

/* Syllable pill */
const syll = document.createElement("div");
syll.className = "syllPill";
updateSyllPill(syll, line.lyrics || "");

/* ✅ Add button (right side) */
const addBtn = document.createElement("button");
addBtn.className = "cardAdd";
addBtn.type = "button";
addBtn.textContent = "+";
addBtn.title = "Add a new card below";

addBtn.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();

  const insertAt = idx + 1;
  const nl = newLine();
  editProject("addCard", () => {
    arr.splice(insertAt, 0, nl);
    // ✅ keep Full in sync
    syncFullTextFromSections();
  });
  renderSheet();
  updateKeyFromAllNotes();
  clearTick(); applyTick();
  refreshDisplayedNoteCells();
  refreshRhymesFromActive();

  // ✅ after re-render, scroll to the new card
  setTimeout(() => {
    const cards = getCards();
    const target = cards[insertAt] || cards[cards.length - 1];
    if(target) scrollCardIntoView(target);
  }, 0);
});

/* ✅ Delete button (right side) */
const delBtn = document.createElement("button");
delBtn.className = "cardDel";
delBtn.type = "button";
delBtn.textContent = "×";
delBtn.title = "Delete this card";

delBtn.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();

  if(arr.length <= 1){
    if(!confirm("Clear this card?")) return;
    arr[0] = newLine();
  }else{
    if(!confirm(`Delete card ${idx+1} from ${state.currentSection}?`)) return;
    arr.splice(idx, 1);
  }

  editProject("deleteCard", () => {
    syncFullTextFromSections();
  });
  renderSheet();
  updateKeyFromAllNotes();
  clearTick(); applyTick();
  refreshDisplayedNoteCells();
  refreshRhymesFromActive();
});

const noteInputs = [];

function makeCardUtilBtn(label, title, onClick){
  const btn = document.createElement("button");
  btn.className = "cardUtilBtn";
  btn.type = "button";
  btn.textContent = label;
  btn.title = title;
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick?.(btn);
  });
  return btn;
}

const copyBtn = makeCardUtilBtn("⧉", "Copy chord row", () => {
  copyChordRowFromLine(line);
});

const pasteBtn = makeCardUtilBtn("📋", "Paste chord row", () => {
  if(!hasChordClipboard()) return;
  editProject("pasteChordRow", () => {
    pasteChordRowToLine(line);
    syncFullTextFromSections();
  });
  applyChordRowUiRefresh(card, line, noteInputs);
});

const repeatBtn = makeCardUtilBtn("↻", "Repeat previous card chords", () => {
  if(idx <= 0) return;
  editProject("repeatChordRow", () => {
    repeatPreviousChordRow(arr, idx, line);
    syncFullTextFromSections();
  });
  applyChordRowUiRefresh(card, line, noteInputs);
});

topLeft.appendChild(num);
topLeft.appendChild(syll);
topRight.appendChild(copyBtn);
topRight.appendChild(pasteBtn);
topRight.appendChild(repeatBtn);
topRight.appendChild(addBtn);
topRight.appendChild(delBtn);

top.appendChild(topLeft);
top.appendChild(topRight);
card.appendChild(top);

    const notesRow = document.createElement("div");
    notesRow.className = "notesRow";

    for(let i=0;i<8;i++){
      const inp = document.createElement("input");
      inp.type = "text";
      inp.className = "noteCell";

      const raw = String(line.notes[i] || "").trim();
      inp.dataset.raw = raw;

      inp.value = (state.capo ? transposeChordName(raw, state.capo) : raw);

      inp.autocomplete = "off";
      inp.autocapitalize = "characters";
      inp.spellcheck = false;

      inp.addEventListener("pointerdown", (e) => {
        e.stopPropagation();

        if(chordDragCopy.active){
          e.preventDefault();
          commitChordDragCopyToLine(line, card);
          return;
        }

        if((e.pointerType === "mouse" && e.button !== 0) || inp.readOnly || inp.disabled) return;

        // ✅ Tap should open the keyboard normally.
        // ✅ Hold should switch into chord drag/copy mode and collapse the keyboard.
        inp.dataset.pendingTapFocus = "1";
        scheduleChordDragCopyHold(inp, line, card, e);
      });

      inp.addEventListener("pointermove", (e) => {
        maybeCancelChordCopyHoldFromMove(e);
      });

      inp.addEventListener("pointerup", () => {
        clearChordCopyTimer();
        delete inp.dataset.pendingTapFocus;
      });

      inp.addEventListener("pointercancel", () => {
        clearChordCopyTimer();
        delete inp.dataset.pendingTapFocus;
      });

      inp.addEventListener("focus", () => {
        lastActiveCardEl = card;
        inp.value = inp.dataset.raw || "";
      });

      inp.addEventListener("input", () => {
        const rawNow = String(inp.value || "").trim();

        const multiTokens = rawNow.split(/[\s,|]+/).map(s => String(s || "").trim()).filter(Boolean);
        if(multiTokens.length > 1){
          editProject("pasteChordTokens", () => {
            for(let j=0; j<multiTokens.length && (i + j) < 8; j++){
              line.notes[i + j] = multiTokens[j];
            }
            syncFullTextFromSections();
          });
          applyChordRowUiRefresh(card, line, noteInputs);
          return;
        }

        inp.dataset.raw = rawNow;
        line.notes[i] = rawNow;

        upsertProject(state.project);
        updateKeyFromAllNotes();
      });

      inp.addEventListener("blur", () => {
        const rawNow = String(inp.value || "").trim();
        inp.dataset.raw = rawNow;
        editProject("note", () => {
          line.notes[i] = rawNow;
          syncFullTextFromSections();
        });
        updateKeyFromAllNotes();

        inp.value = (state.capo ? transposeChordName(rawNow, state.capo) : rawNow);
      });

      notesRow.appendChild(inp);
      noteInputs.push(inp);
    }

    const lyr = document.createElement("textarea");
    lyr.className = "lyrics";
    lyr.placeholder = "Type lyrics (AutoSplit on)…";
    lyr.value = line.lyrics || "";

    lyr.addEventListener("focus", () => {
      lastLyricsTextarea = lyr;
      lastActiveCardEl = card;
      refreshRhymesFromActive();
    });

    const beatsRow = document.createElement("div");
    beatsRow.className = "beatsRow";

    const beatInputs = [];
    for(let i=0;i<4;i++){
      const inp = document.createElement("textarea");
      inp.className = "beatCell";
      inp.value = String(line.beats[i] || "");
      inp.spellcheck = false;

      inp.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
      });

      inp.addEventListener("focus", () => {
        lastActiveCardEl = card;
      });

      inp.addEventListener("input", () => {
        const nextBeat = String(inp.value || "").trim();
        editProject("beat", () => {
          line.beats[i] = nextBeat;
        });
      });

      beatInputs.push(inp);
      beatsRow.appendChild(inp);
    }

   lyr.addEventListener("input", () => {
  let didInlineChordMap = false;
  editProject("lyrics", () => {
    // 1) set lyrics
    line.lyrics = lyr.value;

    const inlineMap = parseInlineChordMapFromLyricsText(line.lyrics);
    if(inlineMap){
      didInlineChordMap = true;
      line.lyrics = inlineMap.cleaned;
      setLineNotes8(line, inlineMap.slots);
      lyr.value = line.lyrics;
    }

    // 2) autosplit beats / manual slash override
    if(state.autoSplit){
      applyBeatsFromLyrics(line);
    }

    // 3) If user pasted multiple lines, split into new card(s)
    if(state.autoSplit && String(line.lyrics || "").includes("\n")){
      const parts = String(line.lyrics || "").split("\n");
      const first = parts.shift() || "";
      line.lyrics = first;

      // update beats for trimmed first line
      if(state.autoSplit) applyBeatsFromLyrics(line);

      const rest = parts.join("\n").trim();
      if(rest){
        const nl = newLine();
        nl.lyrics = rest;
        if(state.autoSplit) applyBeatsFromLyrics(nl);
        arr.splice(idx+1, 0, nl);
      }
    }

    // ✅ THE FIX: keep Full view text accurate for every card edit
    syncFullTextFromSections();
  });

  // UI updates (no saving needed here; editProject already saves)
  updateSyllPill(syll, line.lyrics || "");

  if(didInlineChordMap){
    applyChordRowUiRefresh(card, line, noteInputs);
  }

  // refresh beat boxes from model (in case autosplit/manual changed)
  if(state.autoSplit){
    for(let k=0;k<4;k++){
      beatInputs[k].value = line.beats[k] || "";
    }
  }

  refreshRhymesFromActive();

  // If we split into new cards, rerender so you see them immediately
  if(String(lyr.value || "").includes("\n")){
    renderSheet();
    updateKeyFromAllNotes();
    clearTick(); applyTick();
    refreshDisplayedNoteCells();
    refreshRhymesFromActive();
  }
});

    card.appendChild(top);
    card.appendChild(notesRow);
    card.appendChild(lyr);
    card.appendChild(beatsRow);
    cardsWrap.appendChild(card);
  });

(el.sheetInner || el.sheetBody).innerHTML = "";
(el.sheetInner || el.sheetBody).appendChild(cardsWrap);

  lastActiveCardEl = getNearestVisibleCard();
  clearTick(); applyTick();

  refreshDisplayedNoteCells();
}
async function uploadAudioFile(){
  // ✅ One button supports:
  // - Audio files (mp3/wav/m4a): same behavior as before (adds to recordings + can sync)
  // - PDF files: extracts text -> drops it into Full -> populates cards + chords
  // - Text files: reads text -> drops it into Full -> populates cards + chords
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = "audio/*,application/pdf,text/plain,.pdf,.txt";
  inp.click();

  inp.onchange = async () => {
    const file = inp.files && inp.files[0];
    if(!file) return;

    const type = String(file.type || "").toLowerCase();
    const name = String(file.name || "").toLowerCase();

    const isPdf = type === "application/pdf" || name.endsWith(".pdf");
    const isText = type.startsWith("text/") || name.endsWith(".txt");
    const isAudio = type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg)$/i.test(name);

    if(isPdf){
      await importPdfToFull(file);
      return;
    }
    if(isText){
      const txt = await file.text();
      await importTextToFull(txt);
      return;
    }
    if(isAudio){
      const item = {
        id: uuid(),
        projectId: state.project?.id || "",
        kind: "upload",
        createdAt: now(),
        updatedAt: now(),
        title: file.name || "Audio",
        blob: file,
        offsetSec: 0
      };

      await dbPut(item);
      triggerImmediateCloudSync("recording-upload");
      await renderRecordings();
      return;
    }

    alert("Unsupported file. Upload an audio file (.mp3/.wav/.m4a), a .pdf, or a .txt");
  };
}

// ----------------------
// ✅ IMPORT: Text -> Full -> Cards (with chord parsing)
// ----------------------
function songHasContent(p){
  if(!p) return false;
  if(String(p.fullText || "").split("\n").some(line => line.trim() && !_parseBreakLine(line))) return true;
  return Object.values(p.sections || {}).some(cards => Array.isArray(cards) && cards.some(lineHasContent));
}

// Replaces the open song's lyrics with imported text (paste outside an editor, PDF, .txt).
// Asks first when the song already has lyrics; the import is one Undo step.
// ChordPro ({title: …}, {start_of_chorus}, {c: Bridge}, [G]inline chords) and [G]inline chord lines
// become plain chords-over-lyrics text with part headings: the form the rest of the import reads, the
// Full view shows and the export prints with every chord over its syllable.
const SRP_HEADING_MARK = "\u0002";
function srpPrepareImportText(text){
  const lines = normalizeLineBreaks(String(text || "")).split("\n");
  const chordPro = lines.some(l => /^\s*\{\s*(?:title|t|subtitle|st|artist|key|start_of_\w+|so[cvbt]|eo[cvbt]|end_of_\w+|comment|c|ci|cb|chorus)\s*(?::[^}]*)?\}\s*$/i.test(l));
  const out = [];
  let title = "";
  for(const raw of lines){
    const t = raw.trim();
    const d = chordPro ? t.match(/^\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}$/i) : null;
    if(d){
      const name = d[1].toLowerCase(), val = String(d[2] || "").trim();
      if(name === "title" || name === "t"){ if(!title) title = val; continue; }
      const parts = { sov:"Verse", soc:"Chorus", sob:"Bridge", sot:"Tab" };
      const part = parts[name] || (name.startsWith("start_of_") ? name.slice(9).replace(/_/g, " ").replace(/^./, c => c.toUpperCase()) : "");
      if(part){ out.push("", SRP_HEADING_MARK + (val || part)); continue; }
      if(name === "chorus"){ out.push("", SRP_HEADING_MARK + (val || "Chorus")); continue; }
      if(/^(?:comment|c|ci|cb|comment_italic|comment_box|highlight)$/.test(name)){
        if(val) out.push(importHeadingTitleFromLine(val) ? SRP_HEADING_MARK + val : val);
        continue;
      }
      continue; // end_of_…, key, capo, tempo, artist … are not song text
    }
    const inline = (/\[[^\]]+\]/.test(raw) && !importHeadingTitleFromLine(t)) ? srpInlineToChordOverLyric(raw) : null;
    if(inline){
      out.push(inline.chordLine);
      if(inline.lyricLine.trim()) out.push(inline.lyricLine);
      continue;
    }
    out.push(raw);
  }
  return { text: out.join("\n"), title };
}

async function importTextToFull(text){
  if(!state.project) return false;

  // Normalize and lightly clean import text
  const prepared = srpPrepareImportText(text);
  let cleaned = normalizeLineBreaks(prepared.text);
  cleaned = fixPdfLetterSpacing(cleaned);
  cleaned = cleaned.trim();
  if(!cleaned){
    alert("No text found to import.");
    return false;
  }
  if(songHasContent(state.project) && !confirm(`Replace the lyrics of “${state.project.name || "this song"}” with the imported text?\n\nYou can undo this with the ↶ button.`)) return false;

  // ✅ Full Song View uses the break-line block editor.
  // If the import has no break-lines, it may still parse into cards,
  // but Full View would look empty. So we:
  //  - convert heading lines (INTRO / VERSE 1 / CHORUS 1 / BRIDGE / OUTRO, etc.) into break blocks
  //  - otherwise, just prefix a break-line at the top.
  function ensureBreakBlocksForFull(raw){
    const s = String(raw || "");
    const lines = s.split("\n");

    // If it already has break-lines, keep it as-is.
    for(const ln of lines){
      const t = String(ln||"").trim();
      if(_parseBreakLine(t)) return s.split(SRP_HEADING_MARK).join("");
    }

    // Try: treat section heading lines as block starts.
    const blocks = [];
    let cur = null;

    const pushCur = () => {
      if(!cur) return;
      // trim leading/trailing blanks
      while(cur.body.length && String(cur.body[0]||"").trim()==="") cur.body.shift();
      while(cur.body.length && String(cur.body[cur.body.length-1]||"").trim()==="") cur.body.pop();
      blocks.push(cur);
      cur = null;
    };

    for(const ln of lines){
      const rawLn = String(ln ?? "");
      const t = rawLn.trim();
      const sec = rawLn.startsWith(SRP_HEADING_MARK) ? (rawLn.slice(1).trim() || "Part") : (importHeadingTitleFromLine(t) || isSectionHeadingLine(t));
      if(sec){
        pushCur();
        // Keep the readable heading text as the Song Part title.
        cur = { title: String(sec || t).trim(), body: [] };
        continue;
      }
      if(!cur) cur = { title: "", body: [] };
      cur.body.push(rawLn);
    }
    pushCur();

    // If we never found a heading, just wrap everything into one block.
    if(!blocks.length){
      return BREAK_LINE + "\n\n" + s + "\n";
    }

    // Build canonical fullText with break-lines for the block editor.
    const out = [];
    for(const b of blocks){
      const title = String(b.title || "").trim();
      out.push(BREAK_LINE + (title ? title : ""));
      out.push("");
      for(const ln of (b.body || [])) out.push(String(ln ?? ""));
      out.push("");
      out.push("");
    }
    while(out.length && out[out.length-1] === "") out.pop();
    return out.join("\n") + "\n";
  }

  cleaned = ensureBreakBlocksForFull(cleaned);

  editProject("importText", () => {
    // A ChordPro {title:} names a song that has no name yet.
    if(prepared.title && (!String(state.project.name || "").trim() || /^new song$/i.test(String(state.project.name || "").trim()))) state.project.name = prepared.title;
    state.project.fullText = cleaned;
    applyFullTextToProjectSections(state.project.fullText || "");
    cleanupDeletedBaseSections();
  });

  updateKeyFromAllNotes();
  renderAll();
  goToSection("Full");
  return true;
}

// ----------------------
// ✅ IMPORT: PDF -> extract text -> Full -> Cards (with chord parsing)
// PDF.js is loaded on demand (loadPdfJs)
// ----------------------
async function importPdfToFull(file){
  try{
    const text = await extractTextFromPdfFile(file);
    if(!String(text||"").trim()){
      alert("PDF imported, but no selectable text was found.\n\nThis usually means the PDF is a scanned image (picture-only). Export a text-based PDF (not scanned), or save as .txt and import that.");
      return;
    }
    // After a PDF import, jump straight to the first parsed song-part cards.
    if(await importTextToFull(text)) goToSection("PAGE 1");
}catch(err){
    console.error(err);
    const online = (typeof navigator !== "undefined" && "onLine" in navigator) ? navigator.onLine : "unknown";
    const details = [
      `name: ${err?.name || "?"}`,
      `message: ${err?.message || String(err || "?")}`,
      (err && "code" in err) ? `code: ${err.code}` : null
    ].filter(Boolean).join("\n");

    alert(
      "PDF import failed.\n\n" +
      `Online: ${online}\n\n` +
      "This is NOT a Wi‑Fi issue most of the time.\n" +
      "Common causes:\n" +
      "• PDF.js script blocked by network/caching\n" +
      "• PDF is password-protected\n" +
      "• PDF has no selectable text (scanned image)\n\n" +
      "Error details:\n" + details
    );
  }
}


function fixPdfLetterSpacing(text){
  // Fix common PDF extraction artifact: letters separated by spaces, e.g. "T u r n" -> "Turn".
  // IMPORTANT: do NOT collapse runs of spaces. Those columns are how PDF/website chord rows
  // preserve their horizontal relationship to the lyric line below them.
  return String(text || "").split("\n").map(line => {
    let s = String(line || "").replace(/\t/g, "    ");
    if(!isSrpChordRow(s)) s = s.replace(/(?:\b[A-Za-z]\s){2,}[A-Za-z]\b/g, (m)=>m.replace(/\s+/g,""));
    return s.replace(/[ \t]+$/g,"");
  }).join("\n");
}

// Large vendored libraries (pdf.js ~800 KB, lame ~150 KB) load on first use only.
// The promise is cached; a failed load is retried next time.
const lazyLibraries = { pdf:null, lame:null };
function loadPdfJs(){
  if(!lazyLibraries.pdf){
    lazyLibraries.pdf = import(new URL("pdf.mjs?v=20", document.baseURI).href).then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.mjs?v=20", document.baseURI).href;
      return lib;
    }).catch((err) => {
      lazyLibraries.pdf = null;
      throw err;
    });
  }
  return lazyLibraries.pdf;
}
function loadLame(){
  if(!lazyLibraries.lame){
    lazyLibraries.lame = new Promise((resolve, reject) => {
      if(window.lamejs?.Mp3Encoder){ resolve(window.lamejs); return; }
      const script = document.createElement("script");
      script.src = new URL("lame.min.js?v=63", document.baseURI).href;
      script.onload = () => window.lamejs?.Mp3Encoder ? resolve(window.lamejs) : reject(new Error("The MP3 encoder did not initialise."));
      script.onerror = () => reject(new Error("Could not load the MP3 encoder."));
      document.head.appendChild(script);
    }).catch((err) => {
      lazyLibraries.lame = null;
      throw err;
    });
  }
  return lazyLibraries.lame;
}

async function extractTextFromPdfFile(file){
  const pdfjsLib = await loadPdfJs();
  const ab = await file.arrayBuffer();

  // Support password-protected PDFs
  const loadPdf = (password) => pdfjsLib.getDocument({ data: ab.slice(0), password }).promise;

  let pdf;
  try{
    pdf = await loadPdf(undefined);
  }catch(err){
    // Password protected
    if(err?.name === "PasswordException"){
      const pw = prompt("This PDF is password-protected. Enter password to import:");
      if(pw == null) throw err; // user cancelled
      pdf = await loadPdf(pw);
    }else{
      throw err;
    }
  }

  // Rebuild the song from where each piece of text sits on the page (pdf.js gives text runs with their
  // x/y, width and font). Lines are grouped by height; spaces come from the gaps between runs. A chord
  // row is matched to the lyric line under it by position: every chord goes over the lyric letter it
  // sits above, whatever the font (monospace text charts or proportional, typeset charts). Two-column
  // charts are read column by column, and copyright / CCLI / page-number lines are left out.
  const measureCanvas = document.createElement("canvas").getContext("2d");
  const widthCache = new Map();
  const charWidths = (str, size, fam) => {
    const key = `${fam}|${str}`;
    let w = widthCache.get(key);
    if(!w){
      measureCanvas.font = `100px ${/serif|sans|mono|courier|times|arial|helvetica/i.test(fam) ? fam : "sans-serif"}`;
      w = Array.from(str, ch => measureCanvas.measureText(ch).width / 100);
      if(widthCache.size > 4000) widthCache.clear();
      widthCache.set(key, w);
    }
    return w.map(x => x * size);
  };
  const median = (arr) => {
    if(!arr.length) return 0;
    const a = arr.slice().sort((x,y)=>x-y), mid = Math.floor(a.length/2);
    return (a.length % 2) ? a[mid] : (a[mid-1] + a[mid]) / 2;
  };
  const FOOTER_RE = /\bCCLI\b|SongSelect|©|\bcopyright\b|all rights reserved|for use solely|^page\s*\d+(\s*(of|\/)\s*\d+)?$|^\d+\s*(of|\/)\s*\d+$|https?:\/\/|www\./i;

  // One text line → its characters with their x positions.
  const buildLine = (lineItems) => {
    const li = lineItems.slice().sort((a,b)=>a.x-b.x);
    const chars = [], xs = [], ws = [];
    let prevEnd = null;
    for(const it of li){
      const ws0 = charWidths(it.str, it.size, it.fam);
      const sum = ws0.reduce((t,v)=>t+v, 0) || 1;
      const scale = it.w > 0 ? it.w / sum : 1;
      const spaceW = (charWidths(" ", it.size, it.fam)[0] || it.size * 0.28) * (it.w > 0 ? scale : 1);
      if(prevEnd != null){
        const gap = it.x - prevEnd;
        const lastCh = chars[chars.length - 1];
        if(gap > spaceW * 0.45 && lastCh !== " " && it.str[0] !== " "){
          const n = Math.max(1, Math.round(gap / Math.max(0.5, spaceW)));
          for(let k=0;k<n;k++){ chars.push(" "); xs.push(prevEnd + k * gap / n); ws.push(gap / n); }
        }
      }
      let x = it.x;
      Array.from(it.str).forEach((ch, k) => { chars.push(ch); xs.push(x); ws.push(ws0[k] * scale); x += ws0[k] * scale; });
      prevEnd = Math.max(prevEnd ?? -Infinity, it.x + (it.w > 0 ? it.w : sum));
    }
    return { text: chars.join(""), chars, xs, ws, y: li[0]?.y ?? 0, size: median(li.map(it=>it.size)) || 10, x0: li[0]?.x ?? 0 };
  };
  // A lyric line with single spaces, keeping each character's x.
  const tidyLyric = (L) => {
    const chars = [], xs = [], ws = [];
    L.chars.forEach((ch, i) => {
      if(ch === " " && (!chars.length || chars[chars.length - 1] === " ")) return;
      chars.push(ch === " " ? " " : ch); xs.push(L.xs[i]); ws.push(L.ws[i]);
    });
    while(chars.length && chars[chars.length - 1] === " "){ chars.pop(); xs.pop(); ws.pop(); }
    return { text: chars.join(""), xs, ws };
  };
  const chordRuns = (L) => {
    const runs = [];
    let cur = null;
    L.chars.forEach((ch, i) => {
      if(ch === " " || ch === " "){ cur = null; return; }
      if(!cur){ cur = { text: "", x: L.xs[i] }; runs.push(cur); }
      cur.text += ch;
    });
    return runs;
  };
  // Chord row + lyric line → [chord row, lyric] with every chord over the letter below it.
  const pairLines = (C, Ly) => {
    const lyr = tidyLyric(Ly);
    const n = lyr.text.length;
    const left = lyr.xs[0] ?? Ly.x0;
    const right = n ? lyr.xs[n - 1] + lyr.ws[n - 1] : left;
    const avgW = n ? Math.max(1, (right - left) / n) : C.size * 0.5;
    const cols = chordRuns(C).map(r => {
      const x = r.x + avgW * 0.2;
      let col;
      if(x < left) col = -Math.max(1, Math.round((left - x) / avgW));
      else if(x >= right) col = n + Math.round((x - right) / avgW);
      else{
        // A letter runs to where the next one starts (PDFs often give spaces too wide a box).
        col = lyr.xs.findIndex((cx, i) => x >= cx && x < (i + 1 < n && lyr.xs[i + 1] > cx ? lyr.xs[i + 1] : cx + lyr.ws[i]));
        if(col < 0) col = Math.round((x - left) / avgW);
      }
      return { text: r.text, col };
    }).sort((a,b) => a.col - b.col);
    const shift = cols.length ? Math.max(0, -cols[0].col) : 0;
    let row = "";
    for(const c of cols){
      const want = c.col + shift;
      row = row.padEnd(row.length ? Math.max(want, row.length + 1) : want, " ") + c.text;
    }
    return [row, " ".repeat(shift) + lyr.text];
  };
  const chordOnly = (C, colLeft) => {
    const unit = C.size * 0.55;
    let row = "";
    for(const r of chordRuns(C)){
      const want = Math.max(0, Math.round((r.x - colLeft) / unit));
      row = row.padEnd(row.length ? Math.max(want, row.length + 2) : want, " ") + r.text;
    }
    return row;
  };
  // A clear gutter down the middle of the page means two columns. A few lines may cross it (the title,
  // a copyright footer): they are read before (above the columns) or after the two columns.
  const splitColumns = (items) => {
    const body = items.filter(it => it.str.trim());
    if(body.length < 24) return [items];
    const x0 = Math.min(...body.map(it => it.x)), x1 = Math.max(...body.map(it => it.x + Math.max(it.w, 1)));
    const W = x1 - x0;
    if(!(W > 0)) return [items];
    const B = 240, cover = new Array(B).fill(0);
    for(const it of body){
      const a = Math.floor((it.x - x0) / W * B), b = Math.ceil((it.x + Math.max(it.w, 1) - x0) / W * B);
      for(let k = Math.max(0, a); k < Math.min(B, b); k++) cover[k]++;
    }
    const size = median(body.map(it => it.size)) || 10;
    const minRun = Math.max(2, Math.round(size * 1.2 / W * B));
    const allowed = Math.max(1, Math.floor(body.length * 0.03));
    let best = null;
    for(let k = Math.floor(B * 0.28); k < B * 0.72;){
      if(cover[k] > allowed){ k++; continue; }
      let j = k;
      while(j < B && cover[j] <= allowed) j++;
      if(j - k >= minRun && (!best || j - k > best[1] - best[0])) best = [k, j];
      k = j;
    }
    if(!best) return [items];
    const cut = x0 + (best[0] + best[1]) / 2 / B * W;
    const crosses = it => it.x < cut && it.x + it.w > cut;
    const L = items.filter(it => !crosses(it) && it.x < cut), R = items.filter(it => !crosses(it) && it.x >= cut);
    const share = (arr) => arr.filter(it => it.str.trim()).length / body.length;
    if(share(L) < 0.2 || share(R) < 0.2) return [items];
    const top = Math.max(...[...L, ...R].map(it => it.y));
    const across = items.filter(crosses);
    return [across.filter(it => it.y > top), L, R, across.filter(it => it.y <= top)].filter(a => a.length);
  };

  let out = [];
  for(let p=1; p<=pdf.numPages; p++){
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const items = (content.items || []).filter(it => typeof it.str === "string" && it.str.length).map(it => {
      const tr = it.transform || [1,0,0,1,0,0];
      const size = Math.hypot(tr[2] || 0, tr[3] || 0) || it.height || 10;
      return { str: it.str.replace(/ /g, " "), x: tr[4] || 0, y: tr[5] || 0, w: Number(it.width) || 0, size, fam: String(content.styles?.[it.fontName]?.fontFamily || "sans-serif") };
    });
    for(const colItems of splitColumns(items)){
      const sorted = colItems.slice().sort((a,b) => (b.y - a.y) || (a.x - b.x));
      const groups = [];
      for(const it of sorted){
        const g = groups[groups.length - 1];
        if(g && Math.abs(g.y - it.y) <= Math.max(1.2, Math.min(g.size, it.size) * 0.35)) g.items.push(it);
        else groups.push({ y: it.y, size: it.size, items: [it] });
      }
      const lines = groups.map(g => buildLine(g.items)).filter(L => L.text.trim() && !FOOTER_RE.test(L.text.trim()));
      if(!lines.length) continue;
      const colLeft = Math.min(...lines.map(L => L.x0));
      const step = median(lines.slice(1).map((L, i) => lines[i].y - L.y).filter(d => d > 0)) || lines[0].size * 1.2;
      let lastY = null;
      for(let i=0; i<lines.length; i++){
        const L = lines[i];
        if(lastY != null && lastY - L.y > step * 1.75 && out.length && out[out.length - 1] !== "") out.push("");
        const isChord = isSrpChordRow(L.text);
        const N = lines[i + 1];
        if(isChord && N && !isSrpChordRow(N.text) && !importHeadingTitleFromLine(N.text.trim()) && (L.y - N.y) < Math.max(L.size, N.size) * 2.6){
          out.push(...pairLines(L, N));
          lastY = N.y; i++;
          continue;
        }
        out.push(isChord ? chordOnly(L, colLeft) : tidyLyric(L).text);
        lastY = L.y;
      }
      out.push("");
    }
  }

  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}


// ----------------------
// ✅ CLIPBOARD IMPORT
// - paste a PDF anywhere (Ctrl+V / iOS paste) -> imports
// - normal text paste continues to work (we do NOT preventDefault)
// ----------------------
function installClipboardImport(){
  document.addEventListener("paste", async (e) => {
    try{
      const items = e.clipboardData && e.clipboardData.items ? Array.from(e.clipboardData.items) : [];

      // Prefer PDF file if present.
      for(const it of items){
        const file = it.getAsFile && it.getAsFile();
        if(!file) continue;

        const type = String(file.type || "").toLowerCase();
        const name = String(file.name || "").toLowerCase();
        const isPdf = type === "application/pdf" || name.endsWith(".pdf");
        if(isPdf){
          e.preventDefault();
          await importPdfToFull(file);
          return;
        }
      }

      // If the user pastes copied chord/lyric text while focus is NOT already in an editor,
      // treat it as a song import (importTextToFull asks before replacing existing lyrics).
      // Pasting inside an SRP textarea/contenteditable stays normal; its own input handler
      // will parse the updated Full Song text automatically.
      const target = e.target;
      const editable = !!(target && (
        target.tagName === "TEXTAREA" || target.tagName === "INPUT" || target.isContentEditable ||
        target.closest?.('[contenteditable="true"]')
      ));
      if(!editable){
        const txt = String(e.clipboardData?.getData?.("text/plain") || "");
        if(txt.trim()){
          e.preventDefault();
          await importTextToFull(txt);
        }
      }
    }catch(err){
      console.error(err);
    }
  });
}

/***********************
Recordings UI
***********************/
function fmtDate(ms){
  try{ return new Date(ms).toLocaleString(); }catch{ return String(ms); }
}

async function renderRecordings(){
  let all = [];
  try{
    all = await dbGetAll();
  }catch(e){
    console.warn('Recordings unavailable (IndexedDB blocked or failed):', e);
    if(el.recordingsList){
      el.recordingsList.innerHTML = "";
      const d = document.createElement('div');
      d.style.color = '#666';
      d.style.fontWeight = '900';
      d.textContent = 'Recordings unavailable in this browser session.';
      el.recordingsList.appendChild(d);
    }
    return;
  }
  const pid = state.project?.id || "";
  const mine = all
    .filter(r => String(r.projectId || "") === pid)   // ✅ ONLY this project
    .sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));

  // The live <audio> element may currently sit inside the active recording row.
  // Park it before rebuilding the list so playback is never destroyed by innerHTML.
  parkAudioNativeHost();
  el.recordingsList.innerHTML = "";

  if(mine.length === 0){
    const d = document.createElement("div");
    d.style.color="#666";
    d.style.fontWeight="900";
    if(document.documentElement.classList.contains("crp-integrated")){ el.recordingsList.innerHTML=""; return; }
    d.textContent = "No recordings yet.";
    el.recordingsList.appendChild(d);
    return;
  }

  mine.forEach(rec => {
    const item = document.createElement("div");
    item.dataset.recordingRecId = String(rec.id || "");
    item.style.display = "flex";
    item.style.flexDirection = "column";
    item.style.gap = "6px";
    item.style.minWidth = "0";

    // The active native player is moved into this slot so its progress bar
    // appears immediately above the recording that is actually playing.
    const audioSlot = document.createElement("div");
    audioSlot.className = "recordingAudioSlot";
    audioSlot.style.width = "100%";
    audioSlot.style.minWidth = "0";

    const row = document.createElement("div");
    row.style.display="flex";
    row.style.gap="8px";
    row.style.alignItems="center";
    row.style.flexWrap="nowrap";
    row.style.overflow="hidden";
    row.style.whiteSpace="nowrap";
    row.style.border="1px solid rgba(0,0,0,.10)";
    row.style.borderRadius="14px";
    row.style.padding="10px";

    const title = document.createElement("div");
    title.style.flex="1 1 0";
    title.style.minWidth="0";
    title.style.overflow="hidden";
    title.style.textOverflow="ellipsis";
    title.style.whiteSpace="nowrap";
    title.style.fontWeight="1100";
    title.textContent = (rec.title && rec.title.trim() ? rec.title.trim() + " - " : "") + fmtDate(rec.createdAt || now());

    const edit = document.createElement("button");
    edit.className="btn secondary";
    edit.textContent="✏️";
    edit.title="Rename recording";
    edit.addEventListener("click", async () => {
      const name = prompt("Recording title:", rec.title || "");
      if(name === null) return;
      rec.title = (name.trim() || "");
      rec.updatedAt = now();
      await dbPut(rec);
      triggerImmediateCloudSync("recording-rename");
      renderRecordings();
    });

    const play = document.createElement("button");
    play.className="btn secondary";
    play.textContent="▶";
    play.title="Play";
    play.dataset.audioPlayRecId = String(rec.id || "");
    const stop = document.createElement("button");
stop.className="btn secondary";
stop.textContent="⏹";
stop.title="Stop (and stop sync)";
stop.addEventListener("click", () => {
  stopAudioSync();
});

  play.addEventListener("click", async () => {
    if(!rec.blob) return;
    await toggleAudioSyncFromRec(rec);
  });



    const download = document.createElement("button");
    download.className="btn secondary";
    download.textContent="↓";
    download.title="Download";
    download.addEventListener("click", () => {
  if(!rec.blob) return;

  const blob = rec.blob;
  const type = String(blob.type || "").toLowerCase();

  // try extension from uploaded File name first
  let ext = "";
  if(blob instanceof File && blob.name){
    const m = blob.name.match(/\.([a-z0-9]+)$/i);
    if(m) ext = "." + m[1].toLowerCase();
  }

  // fallback by mime type
  if(!ext){
    if(type.includes("mpeg")) ext = ".mp3";
    else if(type.includes("mp3")) ext = ".mp3";
    else if(type.includes("wav")) ext = ".wav";
    else if(type.includes("mp4") || type.includes("m4a")) ext = ".m4a";
    else if(type.includes("ogg")) ext = ".ogg";
    else if(type.includes("webm")) ext = ".webm";
    else ext = ".audio";
  }

  const safeBase = (rec.title && rec.title.trim() ? rec.title.trim() : "recording")
    .replace(/[\\/:*?"<>|]+/g,"")
    .trim() || "recording";

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = safeBase + ext;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 800);
});


    const del = document.createElement("button");
    del.className="btn secondary";
    del.textContent="🗑️";
    del.title="Delete recording";
    del.addEventListener("click", async () => {
      if(!confirm("Delete this recording?")) return;
      await deleteRecordingWithSync(rec);
      renderRecordings();
    });

  row.appendChild(title);
row.appendChild(edit);
row.appendChild(play);
row.appendChild(stop);
row.appendChild(download);
row.appendChild(del);

    item.appendChild(audioSlot);
    item.appendChild(row);
    el.recordingsList.appendChild(item);
  });
  placeActiveAudioPlayerNearRecording();
  refreshAudioPlaybackUI();
}

/***********************
Recording bus (taps masterPost)
***********************/
function ensureRecordingBus(){
  const ctx = ensureCtx();

  if(!state.recDest){
    state.recDest = ctx.createMediaStreamDestination();
  }

  if(!state.recMix){
    state.recMix = ctx.createGain();
    state.recMix.gain.value = 1.0;
    state.recMix.connect(state.recDest);
  }

  if(!state.recWired && state.masterPost){
    try{
      state.masterPost.connect(state.recMix);
      state.recWired = true;
    }catch{}
  }

  if(state.audioSyncOn && state.audioSyncGain){
    try{
      state.audioSyncGain.connect(state.recMix);
    }catch{}
  }
}

async function startAudioSyncFromRec(rec){
  if(!rec || !rec.blob) return;

  // stop internal beat clock (mp3 becomes the clock)
  stopBeatClock();

  // stop drums/instrument to prevent “double audio chaos”
  if(state.drumsOn) stopDrums();
  if(state.instrumentOn) stopInstrument();

  // stop any current audio sync FIRST
  audioSyncStopInternal();

  // now enable sync
  state.audioSyncOn = true;
  state.audioSyncPaused = false;
  state.audioSyncRecId = rec.id;
  state.audioSyncOffsetSec = Number(rec.offsetSec || 0) || 0;
  updateAudioButtonsUI();

  const url = URL.createObjectURL(rec.blob);
  state.audioSyncUrl = url;

  const audio = new Audio(url);
  audio.preload = "auto";
  audio.playsInline = true;
  audio.muted = false;
  audio.volume = 1;

  // Use THIS exact playback element as the visible native Android/Chrome player.
  // Native media controls perform seeking internally, avoiding custom touch-event issues.
  audio.controls = true;
  audio.setAttribute("controls", "");
  audio.setAttribute("playsinline", "");
  audio.className = "srpNativeAudioPlayer";
  if(el.audioNativeHost){
    try{ el.audioNativeHost.replaceChildren(audio); }catch{
      el.audioNativeHost.innerHTML = "";
      el.audioNativeHost.appendChild(audio);
    }
    el.audioNativeHost.style.display = "block";
  }

  state.audioSyncAudio = audio;
  placeActiveAudioPlayerNearRecording();


  const ctx = ensureCtx();

  // ALWAYS route MP3 through WebAudio so it can be recorded (and so levels are consistent)
  try{ if(state.audioSyncSource) state.audioSyncSource.disconnect(); }catch{}
  try{ if(state.audioSyncGain) state.audioSyncGain.disconnect(); }catch{}
  state.audioSyncSource = null;
  state.audioSyncGain = null;

  try{
    state.audioSyncSource = ctx.createMediaElementSource(audio);
    state.audioSyncGain = ctx.createGain();
    state.audioSyncGain.gain.value = 1.0;

    // To speakers via your master chain
    state.audioSyncSource.connect(state.audioSyncGain);
    state.audioSyncGain.connect(getOutNode());

    // If recorder bus exists (or once created), also feed into recorder mix
    if(state.recDest || state.recMix){
      ensureRecordingBus();
      try{ state.audioSyncGain.connect(state.recMix); }catch{}
    }
  }catch(e){
    console.warn("MP3->WebAudio routing failed:", e);
    // Fallback: let audio element play normally (still hear it, may not record it)
  }

  if(el.nowPlaying){
    const label = (rec.title && rec.title.trim()) ? rec.title.trim() : "Audio";
    el.nowPlaying.textContent = "Now playing: " + label;
  }

  audio.onloadedmetadata = () => refreshAudioPlaybackUI();
  audio.ondurationchange = () => refreshAudioPlaybackUI();
  audio.ontimeupdate = () => {
    if(state.audioSyncAudio === audio) refreshAudioPlaybackUI();
  };
  audio.onseeking = () => {
    if(state.audioSyncAudio !== audio) return;
    state.lastAudioTick8 = -1;
    state.lastHorseBar = -1;
  };
  audio.onseeked = () => {
    if(state.audioSyncAudio !== audio) return;
    const t = Number(audio.currentTime) || 0;
    state.tick8 = Math.max(0, audioTickFromTimeSec(t));
    state.lastAudioTick8 = -1;
    state.lastHorseBar = -1;
    clearTick();
    try{ if(shouldTickRun()) applyTick(); }catch{}
    refreshAudioPlaybackUI();
  };
  audio.onplay = () => {
    state.audioSyncPaused = false;
    if(state.audioSyncRaf) cancelAnimationFrame(state.audioSyncRaf);
    state.audioSyncRaf = requestAnimationFrame(audioSyncFrame);
    refreshAudioPlaybackUI();
  };
  audio.onpause = () => {
    if(state.audioSyncOn && !audio.ended){
      state.audioSyncPaused = true;
      if(state.audioSyncRaf){
        cancelAnimationFrame(state.audioSyncRaf);
        state.audioSyncRaf = null;
      }
      refreshAudioPlaybackUI();
    }
  };
  audio.onended = () => {
    audioSyncStopInternal();
  };

  try{
    await audio.play();
  }catch(e){
    alert("Couldn't play audio. (Browser blocked playback.) Tap a button again to allow audio.");
    state.audioSyncOn = false;
    updateAudioButtonsUI();
    return;
  }

  state.lastAudioTick8 = -1;
  state.lastHorseBar = -1; // ✅ reset for MP3 sync too
  refreshAudioPlaybackUI();
  state.audioSyncRaf = requestAnimationFrame(audioSyncFrame);

} // ✅ CLOSE startAudioSyncFromRec
/***********************
MP3 AUTO-CONVERT (WebM/Opus -> MP3 using lamejs)
- converts immediately after recording stops
- stores MP3 blob into IndexedDB so in-app playback + download are MP3
***********************/
function blobToArrayBuffer(blob){
  if(blob.arrayBuffer) return blob.arrayBuffer();
  return new Response(blob).arrayBuffer();
}

// Decode audio blob (webm/ogg/wav/etc) -> { sampleRate, channels:[Float32Array,...] }
async function decodeToPCM(blob){
  const ctx = ensureCtx();
  const ab = await blobToArrayBuffer(blob);

  // Some browsers need a copy for decodeAudioData
  const abCopy = ab.slice(0);

  const audioBuf = await new Promise((resolve, reject) => {
    try{
      ctx.decodeAudioData(
        abCopy,
        (buf)=>resolve(buf),
        (err)=>reject(err || new Error("decodeAudioData failed"))
      );
    }catch(e){
      reject(e);
    }
  });

  const ch = audioBuf.numberOfChannels || 1;
  const channels = [];
  for(let i=0;i<ch;i++){
    channels.push(audioBuf.getChannelData(i));
  }
  return { sampleRate: audioBuf.sampleRate, channels };
}

function floatTo16BitPCM(float32){
  const out = new Int16Array(float32.length);
  for(let i=0;i<float32.length;i++){
    let s = float32[i];
    s = Math.max(-1, Math.min(1, s));
    out[i] = (s < 0) ? (s * 0x8000) : (s * 0x7FFF);
  }
  return out;
}

// Encode PCM -> MP3 Blob
async function encodeMp3FromBlob(inputBlob, opts={}){
  const kbps = opts.kbps || 128; // good default
  const { sampleRate, channels } = await decodeToPCM(inputBlob);

  const numCh = Math.min(2, channels.length || 1);
  const left = channels[0];
  const right = (numCh > 1) ? channels[1] : null;

  // If sampleRate is weird, lamejs still works fine
  const enc = new window.lamejs.Mp3Encoder(numCh, sampleRate, kbps);

  const mp3Chunks = [];
  const blockSize = 1152;

  let i = 0;
  while(i < left.length){
    const l = floatTo16BitPCM(left.subarray(i, i + blockSize));
    let mp3buf;

    if(numCh === 2 && right){
      const r = floatTo16BitPCM(right.subarray(i, i + blockSize));
      mp3buf = enc.encodeBuffer(l, r);
    }else{
      mp3buf = enc.encodeBuffer(l);
    }

    if(mp3buf && mp3buf.length){
      mp3Chunks.push(new Uint8Array(mp3buf));
    }
    i += blockSize;
  }

  const end = enc.flush();
  if(end && end.length){
    mp3Chunks.push(new Uint8Array(end));
  }

  return new Blob(mp3Chunks, { type: "audio/mpeg" });
}

// High-level: try convert -> if fails, return original blob
async function convertRecordingBlobToMp3(blob){
  try{
    await loadLame();
  }catch(err){
    console.warn("MP3 encoder unavailable, keeping the original recording:", err);
    return blob;
  }

  try{
    const mp3 = await encodeMp3FromBlob(blob, { kbps: 192 });
    // sanity check (tiny files can happen if decode fails)
    if(mp3 && mp3.size > 800) return mp3;
    return blob;
  }catch(e){
    console.warn("MP3 convert failed, keeping original:", e);
    return blob;
  }
}

function pickBestMimeType(){
  const types = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/ogg"
  ];
  for(const t of types){
    try{
      if(window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
    }catch{}
  }
  return "";
}
/***********************
MIC "MUSIC MODE" (Android fix)
- disables phone-call processing (AEC/NS/AGC)
***********************/
const MUSIC_MODE_CONSTRAINTS = {
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,

    // optional but helpful requests:
    channelCount: 2,
    sampleRate: 48000,
    sampleSize: 16,

    // legacy Chrome/Android flags (still often honored)
    googEchoCancellation: false,
    googNoiseSuppression: false,
    googAutoGainControl: false,
    googHighpassFilter: false,
    googTypingNoiseDetection: false
  }
};

// Keep 1 mic stream at a time (prevents Android getting "stuck" in call mode)
async function getMicStreamMusicMode(){
  try{
    if(state.recMicStream){
      state.recMicStream.getTracks().forEach(t => t.stop());
    }
  }catch{}
  state.recMicStream = null;

  const s = await navigator.mediaDevices.getUserMedia(MUSIC_MODE_CONSTRAINTS);
  state.recMicStream = s;
  return s;
}

async function startRecording(){
  ensureCtx();
  ensureRecordingBus();

  // Get mic (✅ MUSIC MODE: avoids phone-call processing on Android)
  const micStream = await getMicStreamMusicMode();

  state.recChunks = [];

  const ctx = ensureCtx();

  // Mic -> recorder mix (NOT directly to recDest)
  const micSource = ctx.createMediaStreamSource(micStream);
  state.recMicSource = micSource;

  const micGain = ctx.createGain();
  micGain.gain.value = 0.55;
const micCompressor = ctx.createDynamicsCompressor();
micCompressor.threshold.value = -24;  // start compressing earlier
micCompressor.knee.value = 30;
micCompressor.ratio.value = 5.5;
micCompressor.attack.value = 0.01;
micCompressor.release.value = 0.3;

 micSource.connect(micGain);
micGain.connect(micCompressor);
micCompressor.connect(state.recMix);


  const options = {};
  const mt = pickBestMimeType();
  if(mt) options.mimeType = mt;

  const rec = new MediaRecorder(state.recDest.stream, options);
  state.rec = rec;

  rec.ondataavailable = (e) => {
    if(e.data && e.data.size) state.recChunks.push(e.data);
  };

  rec.onstop = async () => {
    // cleanup mic nodes
    try{ micSource.disconnect(); }catch{}
    try{ micGain.disconnect(); }catch{}

    try{
      if(state.recMicStream){
        state.recMicStream.getTracks().forEach(t => t.stop());
      }
    }catch{}

  const mime = (mt && mt.includes("ogg")) ? "audio/ogg" : "audio/webm";
const rawBlob = new Blob(state.recChunks, { type: mime });

// ✅ auto convert to MP3 immediately (and store/play MP3)
const finalBlob = await convertRecordingBlobToMp3(rawBlob);

// Optional: make it obvious if conversion failed
const convertedOk = (finalBlob && String(finalBlob.type).includes("mpeg"));

const item = {
  id: uuid(),
  projectId: state.project?.id || "",
  kind: "mix",
  createdAt: now(),
  updatedAt: now(),
  title: convertedOk ? "" : "(webm)",
  blob: finalBlob,
  offsetSec: 0
};

await dbPut(item);
triggerImmediateCloudSync("recording-new");
await renderRecordings();


    state.rec = null;
    state.recChunks = [];
    state.recMicStream = null;
    state.recMicSource = null;
  };

  rec.start(250); // small timeslice helps some Android devices
  state.isRecording = true;
  setRecordUI();
}
async function stopRecording(){
  // ✅ PANIC STOP: kill drums + instrument + mp3-sync immediately
  stopAllMusic();

  if(!state.rec) return;
  try{ state.rec.stop(); }catch{}
  state.isRecording = false;
  setRecordUI();
}
async function toggleRecording(){
  try{
    if(state.isRecording) await stopRecording();
    else await startRecording();
  }catch(e){
    state.isRecording = false;
    setRecordUI();
    alert("Recording failed. Make sure mic permission is allowed for this site.");
  }
}


/***********************
Projects dropdown
***********************/
function compareProjectsBySort(a, b, sort){
  if(sort === "az") return (a.name||"").localeCompare(b.name||"");
  return (Number(b.updatedAt)||0) - (Number(a.updatedAt)||0);
}

// Read-only views of the library for lists and pickers (do not modify the results).
function getVisibleProjects(){
  return ensureLibrary().list.filter(p => p && !p.archived);
}

function getArchivedProjects(){
  return ensureLibrary().list.filter(p => p && p.archived);
}

function renderProjectsDropdown(){
  const sort = getSavedProjectSort();
  if(el.sortSelect && el.sortSelect.value !== sort) el.sortSelect.value = sort;
  if(el.projectSortSelect && el.projectSortSelect.value !== sort) el.projectSortSelect.value = sort;

  const list = getVisibleProjects().sort((a,b) => compareProjectsBySort(a,b,sort));

  if(el.projectSelect){
    el.projectSelect.innerHTML = "";
    if(state.project && state.project.archived){
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "";
      placeholder.selected = true;
      el.projectSelect.appendChild(placeholder);
      el.projectSelect.value = "";
    }else{
      list.forEach(p => {
        const opt = document.createElement("option");
        opt.value = p.id;
        opt.textContent = p.name || "Untitled";
        if(state.project && !state.project.archived && p.id === state.project.id) opt.selected = true;
        el.projectSelect.appendChild(opt);
      });
    }
  }

  if(!list.length){
    const p = defaultProject("New Song");
    upsertProject(p, { bump:false, select:true });
    state.project = p;
    return renderProjectsDropdown();
  }

  if(el.projectPickerLabel){
    // The open song's name, also when it was opened from the Completed Projects Archive.
    const name = state.project ? (state.project.name || "Untitled") : "";
    el.projectPickerLabel.textContent = name || "Projects";
    el.projectPickerLabel.title = !name ? "Projects" : (state.project.archived ? `${name} (from the Completed Projects Archive)` : name);
  }

  if(el.projectSelect && state.project && !state.project.archived){
    el.projectSelect.value = state.project.id || "";
  }

  renderProjectModal();
}

function openProjectModal(){
  if(el.projectModal && !el.projectModal.classList.contains("show")) lockBodyScroll();
  if(el.projectModal) el.projectModal.classList.add("show");
  if(el.projectSortSelect) el.projectSortSelect.value = getSavedProjectSort();
  renderProjectModal();
}

function closeProjectModal(){
  if(el.projectModal && el.projectModal.classList.contains("show")) unlockBodyScroll();
  if(el.projectModal) el.projectModal.classList.remove("show");
}

function renderProjectModal(){
  if(!el.projectList) return;
  const sort = (el.projectSortSelect && el.projectSortSelect.value) ? el.projectSortSelect.value : getSavedProjectSort();
  if(el.projectSortSelect && el.projectSortSelect.value !== sort) el.projectSortSelect.value = sort;
  if(el.sortSelect && el.sortSelect.value !== sort) el.sortSelect.value = sort;

  const list = getVisibleProjects().sort((a,b) => compareProjectsBySort(a,b,sort));
  el.projectList.innerHTML = "";

  if(!list.length){
    const empty = document.createElement("div");
    empty.className = "archiveEmpty";
    empty.textContent = "No projects yet.";
    el.projectList.appendChild(empty);
    return;
  }

  list.forEach(project => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "archiveRow";
    row.innerHTML = `<span class="archiveRowName">${escapeHtml(project.name || "Untitled")}</span><span class="archiveRowMeta">${sort === "recent" ? "Recent" : "A–Z"}</span>`;
    row.addEventListener("click", () => {
      loadProjectById(project.id);
      closeProjectModal();
    });
    el.projectList.appendChild(row);
  });
}

const archiveUi = {
  addOpen: false,
  moveProjectId: "",
  longPressTimer: null,
  longPressProjectId: ""
};

function clearArchiveLongPress(){
  if(archiveUi.longPressTimer){
    clearTimeout(archiveUi.longPressTimer);
    archiveUi.longPressTimer = null;
  }
  archiveUi.longPressProjectId = "";
}

function closeArchiveMoveModal(){
  archiveUi.moveProjectId = "";
  if(el.archiveMoveModal && el.archiveMoveModal.classList.contains("show")) unlockBodyScroll();
  if(el.archiveMoveModal) el.archiveMoveModal.classList.remove("show");
}

function openArchiveMoveModal(projectId){
  const project = loadAllProjects().map(normalizeProject).filter(Boolean).find(p => p.id === projectId);
  if(!project || !project.archived) return;
  archiveUi.moveProjectId = project.id;
  if(el.archiveMoveText) el.archiveMoveText.textContent = `Move "${project.name || "Untitled"}" to Projects?`;
  if(el.archiveMoveModal && !el.archiveMoveModal.classList.contains("show")) lockBodyScroll();
  if(el.archiveMoveModal) el.archiveMoveModal.classList.add("show");
}

function setArchiveAddPanel(open){
  archiveUi.addOpen = !!open;
  if(el.archiveAddPanel) el.archiveAddPanel.classList.toggle("show", archiveUi.addOpen);
  if(archiveUi.addOpen) renderArchiveAddList();
}

function openArchiveModal(){
  if(el.archiveModal && !el.archiveModal.classList.contains("show")) lockBodyScroll();
  if(el.archiveModal) el.archiveModal.classList.add("show");
  if(el.archiveSortSelect) el.archiveSortSelect.value = getSavedArchiveSort();
  renderArchiveModal();
}

function closeArchiveModal(){
  if(el.archiveModal && el.archiveModal.classList.contains("show")) unlockBodyScroll();
  if(el.archiveModal) el.archiveModal.classList.remove("show");
  setArchiveAddPanel(false);
  closeArchiveMoveModal();
  clearArchiveLongPress();
}

function moveProjectToArchive(projectId){
  const all = loadAllProjects().map(normalizeProject).filter(Boolean);
  const project = all.find(p => p.id === projectId);
  if(!project || project.archived) return;
  project.archived = true;
  project.updatedAt = now();
  upsertProject(project);
  if(state.project && state.project.id === projectId){
    state.project = getCurrentProject();
    state.currentSection = "Full";
    resetProjectHistory();
    applyProjectSettingsToUI();
    renderAll();
    notifyLinkedProjectChanged();
  }else{
    renderProjectsDropdown();
  }
  renderArchiveModal();
}

function moveProjectToProjects(projectId){
  const all = loadAllProjects().map(normalizeProject).filter(Boolean);
  const project = all.find(p => p.id === projectId);
  if(!project || !project.archived) return;
  project.archived = false;
  project.updatedAt = now();
  upsertProject(project);
  renderProjectsDropdown();
  renderArchiveModal();
  closeArchiveMoveModal();
}

function renderArchiveAddList(){
  if(!el.archiveAddList) return;
  const sort = (el.archiveSortSelect && el.archiveSortSelect.value) ? el.archiveSortSelect.value : getSavedArchiveSort();
  const active = getVisibleProjects().sort((a,b) => compareProjectsBySort(a,b,sort));
  el.archiveAddList.innerHTML = "";

  if(!active.length){
    const empty = document.createElement("div");
    empty.className = "archiveEmpty";
    empty.textContent = "No projects available to archive.";
    el.archiveAddList.appendChild(empty);
    return;
  }

  active.forEach(project => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "archiveRow archiveAddRow";
    row.innerHTML = `<span class="archiveRowName">${escapeHtml(project.name || "Untitled")}</span><span class="archiveRowAction">Add</span>`;
    row.addEventListener("click", () => moveProjectToArchive(project.id));
    el.archiveAddList.appendChild(row);
  });
}

function renderArchiveModal(){
  if(!el.archiveList) return;
  const sort = (el.archiveSortSelect && el.archiveSortSelect.value) ? el.archiveSortSelect.value : getSavedArchiveSort();
  if(el.archiveSortSelect && el.archiveSortSelect.value !== sort) el.archiveSortSelect.value = sort;

  const archived = getArchivedProjects().sort((a,b) => compareProjectsBySort(a,b,sort));
  el.archiveList.innerHTML = "";

  if(!archived.length){
    const empty = document.createElement("div");
    empty.className = "archiveEmpty";
    empty.textContent = "No completed projects archived yet.";
    el.archiveList.appendChild(empty);
  }else{
    archived.forEach(project => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "archiveRow";
      row.innerHTML = `<span class="archiveRowName">${escapeHtml(project.name || "Untitled")}</span><span class="archiveRowMeta">${sort === "recent" ? "Recent" : "A–Z"}</span>`;
      row.addEventListener("click", () => {
        loadProjectById(project.id);
        closeArchiveModal();
      });

      const startHold = (ev) => {
        clearArchiveLongPress();
        archiveUi.longPressProjectId = project.id;
        archiveUi.longPressTimer = setTimeout(() => {
          archiveUi.longPressTimer = null;
          openArchiveMoveModal(project.id);
        }, 520);
      };
      row.addEventListener("pointerdown", startHold);
      row.addEventListener("pointerup", clearArchiveLongPress);
      row.addEventListener("pointerleave", clearArchiveLongPress);
      row.addEventListener("pointercancel", clearArchiveLongPress);
      row.addEventListener("pointermove", clearArchiveLongPress);
      row.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        openArchiveMoveModal(project.id);
      });
      el.archiveList.appendChild(row);
    });
  }

  renderArchiveAddList();
}

function applyProjectSettingsToUI(){
  if(!state.project) return;

  state.bpm = clamp(parseInt(state.project.bpm,10) || 95, 40, 240);
  state.capo = clamp(parseInt(state.project.capo,10) || 0, 0, 12);
  state.transposeMode = state.project.transposeMode || "capo";
state.steps = clamp(Math.round(parseFloat(state.project.steps) || 0), -2, 3);


  if(el.bpmInput) el.bpmInput.value = String(state.bpm);
if(el.bpmInput) el.bpmInput.value = String(state.bpm);

if(el.capoInput){
  el.capoInput.value = String(
    state.transposeMode === "capo"
      ? state.capo
      : state.steps
  );
}

ensureCapoStepToggle();
  syncSyllGenrePicker();

  updateKeyFromAllNotes();
  refreshDisplayedNoteCells();
}

function loadProjectById(id){
   persistActiveProjectState();
   closeNotesModal?.();
   // ✅ prevent “wrong project audio” weirdness
  if(state.audioSyncOn) stopAudioSync();
  const p = libraryProject(id);
  if(!p) return;
  // Stop the OLD project's linked CRP/BD playback before state.project changes,
  // otherwise the exact-pair guard correctly refuses to stop it after the switch.
  if(window.__SRP_LINKED_PLAYING){
    try{ window.CRP_SRP_linkedPlaybackCommand?.('stop'); }catch{}
  }
  state.project = p;
  setCurrentProjectIdForScope(getStorageScope(), p.id);
  resetProjectHistory();

  applyProjectSettingsToUI();
  renderAll();
  // v3.2.9: the CRP↔SRP link is project-scoped. Switching SRP projects must
  // immediately activate ONLY this project's saved pair (or no pair at all),
  // instead of leaving the previous project's global link-session/UI behind.
  notifyLinkedProjectChanged();
}

/***********************
RHYMES
***********************/
function normalizeWord(w){
  return String(w||"").toLowerCase().replace(/[^a-z']/g,"").trim();
}

function getLastWord(text){
  const words = String(text||"").match(/[A-Za-z']+/g) || [];
  return words.length ? words[words.length - 1] : "";
}

function notesHtmlToText(src){
  try{
    const root = (src && src.nodeType) ? src.cloneNode(true) : parseInertHtml(src);
    const out = [];
    const BLOCK = new Set(["DIV","P","LI","UL","OL","BLOCKQUOTE","PRE","H1","H2","H3","H4","H5","H6"]);

    function pushNewline(){
      if(out.length && out[out.length - 1] !== "\n") out.push("\n");
    }

    function walk(node){
      if(!node) return;
      if(node.nodeType === 3){
        out.push(String(node.nodeValue || "").replace(/\u00A0/g, " "));
        return;
      }
      if(node.nodeType !== 1) return;
      const tag = node.tagName;
      if(tag === "BR"){
        out.push("\n");
        return;
      }
      const isBlock = BLOCK.has(tag);
      if(isBlock && out.length && out[out.length - 1] !== "\n") out.push("\n");
      for(const child of Array.from(node.childNodes || [])) walk(child);
      if(isBlock) pushNewline();
    }

    walk(root);
    return normalizeLineBreaks(out.join("")).replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
  }catch{
    return normalizeLineBreaks(String(src?.innerText || src?.textContent || "")).replace(/\u00A0/g, " ");
  }
}

function getNotesEditorText(ed){
  if(!ed) return "";
  return notesHtmlToText(ed);
}

function getCaretCharOffsetFromRange(ed, range){
  try{
    if(!ed || !range) return null;
    if(!ed.contains(range.endContainer)) return null;
    const pre = range.cloneRange();
    pre.selectNodeContents(ed);
    pre.setEnd(range.endContainer, range.endOffset);
    const wrap = document.createElement("div");
    wrap.appendChild(pre.cloneContents());
    return notesHtmlToText(wrap).length;
  }catch{
    return null;
  }
}

function getCaretCharOffsetInEditor(ed){
  try{
    const fullLen = getNotesEditorText(ed).length;

    const sel = window.getSelection?.();
    if(sel && sel.rangeCount){
      const liveRange = sel.getRangeAt(0);
      const livePos = getCaretCharOffsetFromRange(ed, liveRange);
      if(typeof livePos === "number") return livePos;
    }

    if(state?.notesLastRange){
      const cachedPos = getCaretCharOffsetFromRange(ed, state.notesLastRange);
      if(typeof cachedPos === "number") return cachedPos;
    }

    return fullLen;
  }catch{
    return getNotesEditorText(ed).length;
  }
}

function getSeedFromNotesEditor(ed){
  if(!ed) return "";
  const full = getNotesEditorText(ed);
  const pos = clamp(getCaretCharOffsetInEditor(ed), 0, full.length);
  const before = full.slice(0, pos);
  const lines = normalizeLineBreaks(before).split("\n");
  const curIdx = lines.length - 1;

  for(let i = curIdx - 1; i >= 0; i--){
    const t = String(lines[i] || "").trim();
    if(!t) continue;
    const w = getLastWord(t);
    if(w) return w;
  }
  return getLastWord(before) || "";
}

function getSeedFromTextarea(ta){
  if(!ta) return "";

  if(ta === el.notesEditor || (ta.getAttribute && ta.getAttribute("contenteditable") === "true") || ta.classList?.contains("notesEditor")){
    return getSeedFromNotesEditor(ta);
  }

  // Helper: skip chord-only / chord-input lines in Full view
  function looksLikeChordInputLine(line){
    const s = String(line || "").replace(/\u00A0/g," ").trim();
    if(!s) return false;

    // your break markers / separators
    if(s === BREAK_LINE || s === "_") return true;

    // explicit position-chord format: "1Am 5Dm" / "1E7 5Am"
    if(/^[1-8]\s*[A-Ga-g]/.test(s)) return true;

    const CH = /^[A-G](?:#|b)?(?:maj|min|m|dim|aug|\+|sus|add)?(?:2|4|5|6|7|9|11|13)?(?:maj7|M7|m7|m9|m11|m13|sus2|sus4|add9|add11|add13|dim7|hdim7|m7b5)?(?:b5|#5|b9|#9|b11|#11|b13|#13)?(?:\/[A-G](?:#|b)?)?$/i;

    const toks = s.split(/[\s|,]+/).map(t=>t.trim()).filter(Boolean);
    if(!toks.length) return false;

    let chordish = 0, other = 0;
    for(let t of toks){
      t = t.replace(/^[\[\(\{]+/,"").replace(/[\]\)\}]+$/,"");
      t = t.replace(/♯/g,"#").replace(/♭/g,"b");
      t = t.replace(/[\.,;:]+$/,"");
      t = t.replace(/^\d+/,""); // remove leading position digits (1..8)
      t = t.trim();
      if(!t) continue;

      if(CH.test(t) || /^N\.?C\.?$/i.test(t)) chordish++;
      else other++;
    }

    const total = chordish + other;
    if(chordish === 0) return false;

    // Strongly chord-ish line
    if(other === 0 && chordish >= 1) return true;
    if(chordish >= 2 && (chordish / Math.max(1,total)) >= 0.75 && other <= 1) return true;

    return false;
  }

  // ✅ FULL view: use the previous BAR's last lyric word (skip chord lines)
  // A "bar" in Full view is separated by blank lines. This matches BSP behavior:
  // rhyme target comes from the last lyric line of the previous bar, not the previous line.
  if(ta.classList && (ta.classList.contains("fullBox") || ta.classList.contains("fullSectionText"))){
    let pos;
    // ✅ Use caret captured right before opening the rhyme dock (prevents mobile blur moving caret to end)
    if(typeof ta.__rhymeSelStart === "number" && typeof ta.__rhymeSelTs === "number" && (Date.now() - ta.__rhymeSelTs) < 4000){
      pos = ta.__rhymeSelStart;
    }else{
      // On mobile, opening the rhyme dock can blur the textarea, which makes selectionStart jump to the end.
      // We persist the last known caret position on the textarea itself.
      if(document.activeElement === ta && typeof ta.selectionStart === "number"){
        pos = ta.selectionStart;
        try{ ta.__lastSelStart = pos; }catch{}
      }else if(typeof ta.__lastSelStart === "number"){
        pos = ta.__lastSelStart;
      }else{
        pos = (ta.value || "").length;
      }
    }
    const before = String(ta.value || "").slice(0, pos);
    const lines = normalizeLineBreaks(before).split("\n");
    const curIdx = lines.length - 1;

    // 1) Find the blank-line separator above the current cursor line (start of current bar)
    let sep = -1;
    for(let i = curIdx; i >= 0; i--){
      const t = String(lines[i] || "").replace(/\u00A0/g," ").trim();
      if(t === "") { sep = i; break; }
    }

    // 2) Previous bar ends just above that separator (skip any extra blanks)
    let prevEnd = (sep >= 0) ? sep - 1 : curIdx - 1;
    while(prevEnd >= 0 && String(lines[prevEnd]||"").trim() === "") prevEnd--;

    // 3) Walk upward within the previous bar and pick the LAST eligible lyric line
    //    (closest to the end of the bar), skipping headings/breaks/chord-only lines.
    for(let i = prevEnd; i >= 0; i--){
      const raw = String(lines[i] || "");
      const t = raw.trim();
      if(!t){
        // stop at bar boundary
        break;
      }

      if(isSectionHeadingLine(t)) continue;
      if(t === BREAK_LINE || t === "_") continue;
      if(looksLikeChordInputLine(t)) continue;

      const w = getLastWord(t);
      if(w) return w;
    }

    // 4) Fallback: previous eligible lyric line anywhere above (older behavior)
    for(let i = curIdx - 1; i >= 0; i--){
      const raw = String(lines[i] || "");
      const t = raw.trim();
      if(!t) continue;
      if(isSectionHeadingLine(t)) continue;
      if(t === BREAK_LINE || t === "_") continue;
      if(looksLikeChordInputLine(t)) continue;
      const w = getLastWord(t);
      if(w) return w;
    }

    // final fallback: last word before cursor
    return getLastWord(before) || "";
  }

  // CARD view: prefer previous card's last word, else current last word
  const card = ta.closest(".card");
  if(card){
    const root = el.sheetInner || el.sheetBody;
    const allCards = root ? Array.from(root.querySelectorAll(".card")) : [];
    const idx = allCards.indexOf(card);
    const prev = allCards[idx - 1];
    if(prev){
      const prevTa = prev.querySelector("textarea.lyrics");
      const prevLast = getLastWord(prevTa ? prevTa.value : "");
      if(prevLast) return prevLast;
    }
  }

  const currentLast = getLastWord(String(ta.value||""));
  return currentLast || "";
}

const LYRIC_FRIENDLY_WORDS = new Set([
  "again","air","alive","alone","always","angel","back","band","believe","best","blue","body","broken",
  "burn","call","can","change","close","come","cry","dark","day","desire","dream","drive","dust","end","eyes","face",
  "faith","fall","far","feel","fire","flame","fly","forever","free","friend","game","glory","go","gold","gone",
  "good","grace","ground","hand","hard","heart","heaven","high","higher","hold","home","hope","hurt","inside",
  "kiss","know","land","late","leave","life","light","lights","live","lonely","long","love","lover","low",
  "man","mercy","mind","moon","more","morning","move","name","near","need","never","night","now","pain","peace",
  "plan","pray","praise","rain","ran","real","red","rest","rise","road","run","save","say","sand","shadow",
  "shine","sky","slow","small","snow","somebody","song","soul","sound","space","spirit","stand","stay","still",
  "stone","storm","strong","sun","sweet","take","tell","than","thing","time","tonight","touch","true","understand",
  "turn","wait","wake","walk","want","warm","water","way","when","whole","wild","wind","wish","world","worth",
  "you","your"
]);
const COMMON_SONGWORDS = new Set([
  "again","band","can","fan","friend","hand","land","man","plan","ran","sand","stand","than","understand","van","when"
]);
const OBSCURE_RHYME_PATTERNS = [
  /phobia$/i, /logy$/i, /graphy$/i, /nomy$/i, /esque$/i, /oid$/i,
  /aceous$/i, /arium$/i, /orium$/i, /ette$/i, /ling$/i, /pan$/i,
  /fan$/i, /plan$/i
];
const OBSCURE_RHYME_WORDS = new Set([
  "abye","anigh","briar","brier","clime","deadpan","direful","fen","glade","japan","lisle","mire","nigh","oer","panne","pyre","quire","sere","shan","thee","thine","thy","trepan","turbofan","twyer","ware","whilom","yon","yore"
]);
const DISCOURAGED_RHYME_WORDS = new Set([
  "began","deadpan","japan","lifespan","panne","shan","trepan","turbofan","underplan","overplan","counterplan"
]);

function normalizeDatamuseWord(raw){
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/gi, "");
}


function parseDatamuseFrequency(row){
  const tags = Array.isArray(row && row.tags) ? row.tags : [];
  for(const tag of tags){
    const m = /^f:([0-9]+(?:\.[0-9]+)?)$/i.exec(String(tag || "").trim());
    if(m) return Number(m[1]) || 0;
  }
  return 0;
}

function buildDatamuseWordEntry(row, kind){
  const word = normalizeDatamuseWord(row && row.word);
  if(!word) return null;
  return {
    word,
    kind,
    score: Number(row && row.score) || 0,
    numSyllables: Number(row && row.numSyllables) || 0,
    tags: Array.isArray(row && row.tags) ? row.tags.slice() : [],
    freq: parseDatamuseFrequency(row)
  };
}

async function fetchDatamuseRhymes(word, max = 64){
  const w = normalizeWord(word);
  if(!w) return [];
  const url = `https://api.datamuse.com/words?rel_rhy=${encodeURIComponent(w)}&md=fs&max=${max}`;
  try{
    const res = await fetch(url, { cache: "no-store" });
    if(!res.ok) return [];
    const data = await res.json();
    return (data || []).map(x => buildDatamuseWordEntry(x, "perfect")).filter(Boolean).slice(0, max);
  }catch{
    return [];
  }
}

async function fetchDatamuseNearRhymes(word, max = 64){
  const w = normalizeWord(word);
  if(!w) return [];
  const url = `https://api.datamuse.com/words?rel_nry=${encodeURIComponent(w)}&md=fs&max=${max}`;
  try{
    const res = await fetch(url, { cache: "no-store" });
    if(!res.ok) return [];
    const data = await res.json();
    return (data || []).map(x => buildDatamuseWordEntry(x, "near")).filter(Boolean).slice(0, max);
  }catch{
    return [];
  }
}

function scoreLyricFriendliness(candidate, seedWord){
  const word = normalizeDatamuseWord(candidate && candidate.word);
  const seed = normalizeWord(seedWord);
  if(!word || !seed || word === seed) return -999;

  let score = 0;
  const len = word.length;
  const syll = Number(candidate && candidate.numSyllables) || 0;
  const rawScore = Number(candidate && candidate.score) || 0;
  const freq = Number(candidate && candidate.freq) || 0;
  const seedSyll = estimateSyllables(seed);

  if(candidate && candidate.kind === "perfect") score += 220;
  else if(candidate && candidate.kind === "near") score += 120;

  // Keep Datamuse relevance, but don't let dictionary rarity dominate lyric usefulness.
  score += Math.min(24, rawScore / 55);

  // Word frequency matters a lot for lyric usefulness.
  if(freq >= 20) score += 150;
  else if(freq >= 10) score += 115;
  else if(freq >= 5) score += 80;
  else if(freq >= 2) score += 45;
  else if(freq > 0) score += 12;
  else score -= 95;

  if(LYRIC_FRIENDLY_WORDS.has(word)) score += 120;
  if(COMMON_SONGWORDS.has(word)) score += 180;
  if(/^(love|heart|night|light|fire|rain|home|alone|time|grace|faith|higher|desire|pain|dream|stay|gone|strong|song|soul|man|can|ran|hand|land|plan|stand|band|sand|than|fan|van)$/i.test(word)) score += 90;

  if(len >= 3 && len <= 6) score += 42;
  else if(len <= 8) score += 18;
  else if(len <= 10) score += 6;
  else score -= 28;

  if(syll === 1) score += 38;
  else if(syll === 2) score += 28;
  else if(syll === 3) score += 8;
  else if(syll >= 4) score -= 18;

  if(Math.abs(syll - seedSyll) <= 1) score += 22;
  if(/^[a-z]+(?:'[a-z]+)?$/i.test(word)) score += 14;
  if(/^(?:[bcdfghjklmnpqrstvwxyz]{1,2})?[aeiou][a-z]{1,5}$/i.test(word)) score += 10;
  if(/ing$|ed$|er$|in'$|in$/i.test(word)) score += 6;
  if(/^(?:un|re|pre|post|anti|auto|counter|hyper|micro|multi|neuro|over|psycho|retro|super|tele|trans|turbo|ultra|under)/i.test(word) && !COMMON_SONGWORDS.has(word)) score -= 65;

  // Strongly favor familiar, everyday one-word lyric rhymes.
  if(syll === 1 && len >= 3 && len <= 5) score += 34;
  if(syll >= 3 && !LYRIC_FRIENDLY_WORDS.has(word) && !COMMON_SONGWORDS.has(word)) score -= 42;

  if(/^[A-Z]/.test(String(candidate && candidate.word || ""))) score -= 35;
  if(/[0-9]/.test(word)) score -= 120;
  if(/[\s_-]/.test(word)) score -= 40;
  if(word.length <= 2) score -= 60;
  if(/[^a-z']/i.test(word)) score -= 90;
  if(OBSCURE_RHYME_WORDS.has(word)) score -= 240;
  if(DISCOURAGED_RHYME_WORDS.has(word)) score -= 340;
  if(OBSCURE_RHYME_PATTERNS.some(rx => rx.test(word)) && !COMMON_SONGWORDS.has(word)) score -= 95;
  if(/(?:tion|sion|ment|tude|ness|less|ship|gram|graph|scope|crat|zyme|tron)$/i.test(word)) score -= 26;
  if(/^[qxz]/i.test(word) && !LYRIC_FRIENDLY_WORDS.has(word)) score -= 18;

  // Hard demotion for words that feel technical/academic or overly dictionary-ish.
  if(/(?:electro|gram|graph|metric|nomic|ology|scope|tron|zyme)$/i.test(word) && !COMMON_SONGWORDS.has(word)) score -= 55;

  // Special boost for the most singable/common rhyme family members for short seed words like "man".
  if(seed.length <= 4 && /^(can|ran|hand|land|band|sand|stand|plan|than|fan|van)$/.test(word)) score += 120;

  if(candidate && candidate.kind === "near"){
    if(Math.abs((Number(candidate.numSyllables)||0) - seedSyll) <= 1) score += 22;
    if(word.slice(-2) === seed.slice(-2)) score += 12;
  }

  return score;
}

function estimateSyllables(word){
  const w = String(word || "").toLowerCase().replace(/[^a-z]/g, "");
  if(!w) return 0;
  const parts = w.match(/[aeiouy]+/g);
  const count = parts ? parts.length : 1;
  return Math.max(1, count - (/e$/.test(w) && !/(le|ye)$/.test(w) ? 1 : 0));
}

function rankRhymeCandidates(seedWord, perfectList, nearList){
  const merged = new Map();
  const push = (entry) => {
    if(!entry || !entry.word) return;
    const existing = merged.get(entry.word);
    if(!existing){
      merged.set(entry.word, entry);
      return;
    }
    if(existing.kind !== "perfect" && entry.kind === "perfect"){
      merged.set(entry.word, { ...existing, ...entry, kind: "perfect" });
      return;
    }
    merged.set(entry.word, {
      ...existing,
      score: Math.max(existing.score || 0, entry.score || 0),
      numSyllables: existing.numSyllables || entry.numSyllables || 0,
      tags: [...new Set([...(existing.tags || []), ...(entry.tags || [])])]
    });
  };

  (perfectList || []).forEach(push);
  (nearList || []).forEach(push);

  const all = Array.from(merged.values()).map(entry => ({
    ...entry,
    rankScore: scoreLyricFriendliness(entry, seedWord)
  })).filter(entry => entry.rankScore > -260);

  const perfect = all
    .filter(entry => entry.kind === "perfect")
    .sort((a,b) => (b.rankScore - a.rankScore) || (b.score - a.score) || a.word.localeCompare(b.word))
    .slice(0, 22);

  const used = new Set(perfect.map(x => x.word));
  const near = all
    .filter(entry => !used.has(entry.word))
    .sort((a,b) => (b.rankScore - a.rankScore) || (b.score - a.score) || a.word.localeCompare(b.word))
    .slice(0, 22);

  return { perfect, near };
}

function insertWordIntoNotes(word){
  if(!state.notesOpen || !el.notesEditor) return false;
  const insertWord = String(word || "").trim();
  if(!insertWord) return false;

  try{ restoreNotesSelection(); }catch{}

  let sel = null;
  let range = null;
  try{
    sel = window.getSelection?.();
    if(sel && sel.rangeCount) range = sel.getRangeAt(0);
    if(range && !el.notesEditor.contains(range.commonAncestorContainer)) range = null;
  }catch{}

  if(!range && state.notesLastRange){
    try{
      range = state.notesLastRange.cloneRange ? state.notesLastRange.cloneRange() : state.notesLastRange;
      if(!el.notesEditor.contains(range.commonAncestorContainer)) range = null;
    }catch{ range = null; }
  }

  if(!range){
    placeCaretAtEnd(el.notesEditor);
    try{
      sel = window.getSelection?.();
      if(sel && sel.rangeCount) range = sel.getRangeAt(0);
    }catch{}
  }
  if(!range) return false;

  let beforeChar = "";
  let afterChar = "";
  try{
    const probeBefore = range.cloneRange();
    probeBefore.collapse(true);
    if(probeBefore.startContainer.nodeType === Node.TEXT_NODE){
      const t = probeBefore.startContainer.nodeValue || "";
      const o = probeBefore.startOffset;
      beforeChar = t.slice(Math.max(0, o - 1), o);
      afterChar = t.slice(o, o + 1);
    }
  }catch{}

  const insertText = `${beforeChar && !/\s/.test(beforeChar) ? " " : ""}${insertWord}${(!afterChar || !/\s/.test(afterChar)) ? " " : ""}`;

  try{
    range.deleteContents();
    const node = document.createTextNode(insertText);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    sel = window.getSelection?.();
    if(sel){
      sel.removeAllRanges();
      sel.addRange(range);
    }
    state.notesLastRange = range.cloneRange ? range.cloneRange() : range;
    applyNotesEditorDefaults();
    saveNotesDoc();
    pushNotesHistorySnapshot();
    el.notesEditor.focus({ preventScroll:true });
    return true;
  }catch{
    try{
      restoreNotesSelection();
      if(document.queryCommandSupported && document.queryCommandSupported('insertText')){
        document.execCommand('insertText', false, insertText);
        cacheNotesSelection();
        applyNotesEditorDefaults();
        saveNotesDoc({ allowBlank:true });
        pushNotesHistorySnapshot();
        return true;
      }
    }catch{}
    return false;
  }
}

function insertWordIntoLyrics(word){
  const active = document.activeElement;

  // When Notes is open, rhyme chip taps should always target Notes.
  // If we lost the live selection, insertWordIntoNotes() will restore the
  // stored range or fall back to the end of the Notes editor.
  const useNotesEditor = !!(el.notesEditor && state.notesOpen);
  if(useNotesEditor){
    insertWordIntoNotes(word);
    return;
  }

  // ✅ Use the currently active textarea if it’s lyrics or fullBox
  if(active && active.tagName === "TEXTAREA" && (active.classList.contains("lyrics") || active.classList.contains("fullBox") || active.classList.contains("fullSectionText"))){
    lastLyricsTextarea = active;
  }

  if(!lastLyricsTextarea){
const root = el.sheetInner || el.sheetBody;
const first = root ? (root.querySelector("textarea.lyrics") || root.querySelector("textarea.fullBox")) : null; 
    if(first) lastLyricsTextarea = first;
  }
  if(!lastLyricsTextarea) return;

  const ta = lastLyricsTextarea;
  ta.focus();

  const start = ta.selectionStart ?? ta.value.length;
  const end = ta.selectionEnd ?? ta.value.length;

  const before = ta.value.slice(0, start);
  const after = ta.value.slice(end);

  const needsSpaceBefore = before.length && !/\s$/.test(before);
  const needsSpaceAfter = after.length && !/^\s/.test(after);

  const insert = (needsSpaceBefore ? " " : "") + word + (needsSpaceAfter ? " " : "");
  ta.value = before + insert + after;

  const newPos = (before + insert).length;
  try{ ta.selectionStart = ta.selectionEnd = newPos; }catch{}

  // ✅ Trigger normal input pipeline (cards OR full view)
  ta.dispatchEvent(new Event("input", { bubbles:true }));
}

function buildRhymeChip(word, kindLabel){
  const b = document.createElement("div");
  b.className = "rWord";
  b.style.flex = "0 0 auto";
  b.style.whiteSpace = "nowrap";
  b.textContent = word;
  b.dataset.kind = kindLabel || "";
  if(kindLabel === "near"){
    b.style.background = "#ffd666";
  }

  const MOVE_PX = 12;
  const markStart = (x, y) => {
    b.__dragStartX = Number.isFinite(x) ? x : 0;
    b.__dragStartY = Number.isFinite(y) ? y : 0;
    b.__dragMoved = false;
    b.__pressTs = Date.now();
    if(state.notesOpen && el.notesEditor){
      cacheNotesSelection();
    }
  };
  const markMove = (x, y) => {
    if(!Number.isFinite(x) || !Number.isFinite(y)) return;
    if(!Number.isFinite(b.__dragStartX) || !Number.isFinite(b.__dragStartY)) return;
    if(Math.abs(x - b.__dragStartX) > MOVE_PX || Math.abs(y - b.__dragStartY) > MOVE_PX){
      b.__dragMoved = true;
    }
  };
  const shouldInsertFromTap = () => {
    if(b.__dragMoved) return false;
    const age = Date.now() - (b.__pressTs || 0);
    if(age > 1200) return false;
    const nowTs = Date.now();
    if(b.__lastInsertTs && (nowTs - b.__lastInsertTs) < 500) return false;
    b.__lastInsertTs = nowTs;
    return true;
  };
  const insertFromChip = (e) => {
    if(e){
      e.preventDefault();
      e.stopPropagation();
    }
    if(!shouldInsertFromTap()) return;
    insertWordIntoLyrics(word);
  };

  b.addEventListener("pointerdown", (e) => {
    markStart(e.clientX, e.clientY);
  });
  b.addEventListener("pointermove", (e) => {
    markMove(e.clientX, e.clientY);
  });
  b.addEventListener("pointerup", insertFromChip, {passive:false});
  b.addEventListener("pointercancel", () => {
    b.__dragMoved = true;
  });
  b.addEventListener("mousedown", (e) => {
    markStart(e.clientX, e.clientY);
  });
  b.addEventListener("touchstart", (e) => {
    const t = e.touches && e.touches[0];
    markStart(t ? t.clientX : NaN, t ? t.clientY : NaN);
  }, {passive:true});
  b.addEventListener("touchmove", (e) => {
    const t = e.touches && e.touches[0];
    markMove(t ? t.clientX : NaN, t ? t.clientY : NaN);
  }, {passive:true});
  b.addEventListener("touchend", (e) => {
    const t = e.changedTouches && e.changedTouches[0];
    markMove(t ? t.clientX : NaN, t ? t.clientY : NaN);
    insertFromChip(e);
  }, {passive:false});
  b.addEventListener("touchcancel", () => {
    b.__dragMoved = true;
  });
  b.addEventListener("click", (e) => {
    const sinceInsert = Date.now() - (b.__lastInsertTs || 0);
    if(sinceInsert < 700 || b.__dragMoved){
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    insertFromChip(e);
  });
  return b;
}

function appendRhymeGroup(parent, title, items, kindLabel){
  if(!parent || !items || !items.length) return;
  const group = document.createElement("div");
  group.style.display = "flex";
  group.style.flexWrap = "wrap";
  group.style.alignItems = "center";
  group.style.gap = "10px";
  group.style.width = "100%";

  const label = document.createElement("div");
  label.textContent = title;
  label.style.flex = "0 0 100%";
  label.style.fontWeight = "1000";
  label.style.fontSize = "12px";
  label.style.letterSpacing = ".06em";
  label.style.textTransform = "uppercase";
  label.style.color = "#666";
  label.style.marginTop = "2px";
  group.appendChild(label);

  items.forEach(item => {
    group.appendChild(buildRhymeChip(item.word, kindLabel));
  });

  parent.appendChild(group);
}

async function renderRhymes(seed){
  const word = normalizeWord(seed);

  try{
    el.rhymeWords.style.display = "flex";
    el.rhymeWords.style.flexWrap = "wrap";
    el.rhymeWords.style.alignContent = "flex-start";
    el.rhymeWords.style.gap = "10px";
    el.rhymeWords.style.overflowX = "hidden";
    el.rhymeWords.style.overflowY = "auto";
    el.rhymeWords.style.webkitOverflowScrolling = "touch";
    el.rhymeWords.style.scrollBehavior = "smooth";
    el.rhymeWords.style.paddingBottom = "6px";
    el.rhymeWords.style.touchAction = "pan-y";
    el.rhymeWords.style.height = "132px";
    el.rhymeWords.style.maxHeight = "132px";
  }catch{}

  el.rhymeWords.innerHTML = "";
  el.rhymeTitle.textContent = word ? `Rhymes: ${word}` : "Rhymes";

  const status = document.createElement("div");
  status.style.color = "#666";
  status.style.fontWeight = "900";
  status.textContent = word ? "Loading…" : "Tap a lyrics box and type a line.";
  el.rhymeWords.appendChild(status);

  if(!word) return;

  const [perfectRaw, nearRaw] = await Promise.all([
    fetchDatamuseRhymes(word, 64),
    fetchDatamuseNearRhymes(word, 64)
  ]);
  const ranked = rankRhymeCandidates(word, perfectRaw, nearRaw);

  el.rhymeWords.innerHTML = "";

  if((ranked.perfect.length + ranked.near.length) === 0){
    status.textContent = "No good rhymes found (try another word).";
    el.rhymeWords.appendChild(status);
    return;
  }

  appendRhymeGroup(el.rhymeWords, "Perfect Rhymes", ranked.perfect, "perfect");
  appendRhymeGroup(el.rhymeWords, "Near Rhymes", ranked.near, "near");
}

function getBestRhymeTextarea(){
  // Prefer the actually-focused textarea or notes editor (mobile can keep focus while dock is open)
  const a = document.activeElement;
  if(a && a.tagName === "TEXTAREA" && (a.classList.contains("lyrics") || a.classList.contains("fullBox") || a.classList.contains("fullSectionText"))){
    return a;
  }
  if(a && a === el.notesEditor) return a;

  if(state.notesOpen && el.notesEditor) return el.notesEditor;

  // If Full view textarea exists and is on screen, prefer it
  const full = document.querySelector("textarea.fullBox");
  if(full){
    const r = full.getBoundingClientRect();
    const visible = r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < (window.innerHeight || document.documentElement.clientHeight);
    if(visible) return full;
  }

  // Fallback to last tracked textarea (card or full)
  if(lastLyricsTextarea && document.contains(lastLyricsTextarea)) return lastLyricsTextarea;

  return full || null;
}

function refreshRhymesFromActive(){
  if(el.rhymeDock.style.display !== "block") return;
  const ta = getBestRhymeTextarea();
  const seed = getSeedFromTextarea(ta);
  renderRhymes(seed);
}

function toggleRhymeDock(show){
  el.rhymeDock.style.display = show ? "block" : "none";
  if(show) refreshRhymesFromActive();
  scheduleKeyboardDockLayout();
}

/***********************
Render all
***********************/
function updateAudioButtonsUI(){
  // Keep Beat 1 hidden so no extra phantom button appears beside Upload.
  if(el.beat1Btn){
    el.beat1Btn.style.display = "none";
  }

  // Keep Upload visible in the main header row even while AutoScroll is active.
  // The control was moved to its own row, so it no longer needs to hide.
  // In Hide mode, keep Upload out of the mini bar entirely (same as current layout).
  if(el.uploadAudioBtn){
    const panelHidden = !!el.panelBody?.classList.contains("hidden");
    el.uploadAudioBtn.style.display = panelHidden ? "none" : "inline-flex";
    el.uploadAudioBtn.textContent = "⬆️";
    el.uploadAudioBtn.title = "Upload audio or PDF";
    el.uploadAudioBtn.setAttribute("aria-label", "Upload audio or PDF");
  }
}
function wireAudioProgressControl(){
  // Intentionally unused now. Android/Chrome's native <audio controls>
  // is the seek surface, attached to the exact playing media element.
  return;
}

  function renderAll(){
  renderProjectsDropdown();
  renderTabs();
  renderSheet();
  renderRecordings();
  renderInstrumentUI();
  renderDrumUI();
  updateKeyFromAllNotes();
  setRecordUI();
  
  clearTick();
  applyTick();
  refreshRhymesFromActive();
  refreshDisplayedNoteCells();
  
  updateAudioButtonsUI();
  wireAudioProgressControl();
  refreshAudioPlaybackUI();
  if(state.notesOpen) renderNotesFromProject();
    ensureCapoStepToggle();
    injectHeaderControlTightStyle();
  wireSyllGenrePicker();
  syncSyllGenrePicker();
}



function getProjectNotesImages(project){
  return Array.isArray(project?.notesImages) ? project.notesImages.map(x => ({ ...(x || {}) })) : [];
}

function setProjectNotesImages(project, manifest){
  if(!project || typeof project !== "object") return project;
  project.notesImages = Array.isArray(manifest)
    ? manifest.filter(Boolean).map((entry) => ({
        id: String(entry.id || ""),
        projectId: String(entry.projectId || project.id || ""),
        title: String(entry.title || ""),
        createdAt: Number(entry.createdAt) || now(),
        updatedAt: Number(entry.updatedAt) || Number(entry.createdAt) || now(),
        path: String(entry.path || ""),
        contentType: String(entry.contentType || "image/jpeg"),
        size: Number(entry.size) || 0,
        deleted: !!entry.deleted
      })).filter((entry) => entry.id).sort((a,b) => (Number(b.updatedAt)||0) - (Number(a.updatedAt)||0))
    : [];
  return project;
}

function getCloudNoteImagePath(projectId, imageId, blobOrType){
  const userId = String(getAuthUserId() || "").trim();
  const pid = String(projectId || "").trim();
  const iid = String(imageId || "").trim();
  const type = String(blobOrType?.type || blobOrType || "").toLowerCase();
  let ext = ".jpg";
  if(type.includes("png")) ext = ".png";
  else if(type.includes("webp")) ext = ".webp";
  else if(type.includes("gif")) ext = ".gif";
  else if(type.includes("heic")) ext = ".heic";
  return `${userId}/${pid}/notes/${iid}${ext}`;
}

function noteImageToManifestEntry(rec){
  if(!rec || !rec.id) return null;
  const path = String(rec.cloudPath || getCloudNoteImagePath(rec.projectId, rec.id, rec.blob || rec.contentType || "image/jpeg"));
  return {
    id: String(rec.id),
    projectId: String(rec.projectId || ""),
    title: String(rec.title || ""),
    createdAt: Number(rec.createdAt) || now(),
    updatedAt: Number(rec.updatedAt) || Number(rec.createdAt) || now(),
    path,
    contentType: String(rec.blob?.type || rec.contentType || "image/jpeg"),
    size: Number(rec.blob?.size || rec.size || 0),
    deleted: false
  };
}

async function uploadNoteImageToCloud(rec){
  if(!cloudSignedIn() || !rec || !rec.id || !rec.blob) return null;
  const entry = noteImageToManifestEntry(rec);
  const url = cloudMediaUrl(entry.path, rec.projectId || entry.projectId);
  if(!url) throw new Error("Cloud note-image path is invalid.");
  const res = await fetch(url, {
    method:"PUT",
    credentials:"same-origin",
    headers:{ "Content-Type": entry.contentType || rec.blob.type || "application/octet-stream" },
    body:rec.blob
  });
  let payload = null;
  try{ payload = await res.json(); }catch{}
  if(!res.ok || payload?.ok === false) throw new Error(payload?.error || `Cloud note-image upload failed (${res.status})`);
  rec.cloudPath = entry.path;
  rec.contentType = entry.contentType;
  rec.size = entry.size;
  return { ...entry };
}

async function downloadNoteImageFromCloud(entry){
  if(!cloudSignedIn() || !entry?.path) return null;
  const url = cloudMediaUrl(entry.path, entry.projectId);
  if(!url) return null;
  const res = await fetch(url, { credentials:"same-origin", cache:"no-store" });
  if(res.status === 404) return null;
  if(!res.ok){
    let msg = `Cloud note-image download failed (${res.status})`;
    try{ const d = await res.json(); if(d?.error) msg = d.error; }catch{}
    throw new Error(msg);
  }
  const blob = await res.blob();
  return {
    id: String(entry.id),
    projectId: String(entry.projectId || ""),
    title: String(entry.title || ""),
    createdAt: Number(entry.createdAt) || now(),
    updatedAt: Number(entry.updatedAt) || Number(entry.createdAt) || now(),
    blob,
    cloudPath: String(entry.path || ""),
    contentType: String(entry.contentType || blob.type || "image/jpeg"),
    size: Number(entry.size) || Number(blob.size) || 0
  };
}

async function removeNoteImageFromCloud(entry){
  if(!cloudSignedIn() || !entry?.path) return;
  try{
    const url = cloudMediaUrl(entry.path, entry.projectId);
    if(!url) return;
    const res = await fetch(url, { method:"DELETE", credentials:"same-origin" });
    if(!res.ok && res.status !== 404){
      let msg = `Cloud note-image delete failed (${res.status})`;
      try{ const d = await res.json(); if(d?.error) msg = d.error; }catch{}
      throw new Error(msg);
    }
  }catch(err){
    console.warn("Cloud note image remove failed", err);
  }
}

// Record where a just-uploaded note photo lives. Bookkeeping on the photo's own song (which may
// no longer be the open one after the upload): no undo step, no "last changed" bump.
function setNoteImageManifestEntry(projectId, entry){
  const live = libraryProject(projectId);
  if(!live || !entry) return;
  const manifest = getProjectNotesImages(live).filter((item) => String(item.id || '') !== String(entry.id || ''));
  manifest.unshift(entry);
  setProjectNotesImages(live, manifest);
  upsertProject(live, { bump:false, select:false });
}

// Same contract as saveProjectAudioManifest: change the song in place, never swap it out.
function saveProjectNotesImageManifest(projectId, beforeManifest, nextManifest){
  const live = libraryProject(projectId);
  if(!live) return;
  setProjectNotesImages(live, applyManifestUpdate(getProjectNotesImages(live), beforeManifest, nextManifest));
  upsertProject(live, { bump:false, select:false });
}

async function syncCloudNoteImagesForAllProjects(reason=""){
  if(!cloudSignedIn()) return;
  const allProjects = ensureLibrary().list.slice();
  const allImages = await dbGetAllNoteImages().catch(err => { console.error("Could not read note photos", err); return []; });
  const imageMap = new Map((Array.isArray(allImages) ? allImages : []).map(r => [String(r.id || ""), r]));
  let currentProjectTouched = false;
  let firstError = null;

  for(const project of allProjects){
    const projectId = String(project.id || "");
    if(!projectId) continue;
    const before = getProjectNotesImages(project);
    const manifestMap = new Map(before.map(e => [String(e.id || ""), { ...(e || {}) }]));
    const localProjectImages = (Array.isArray(allImages) ? allImages : []).filter(r => String(r.projectId || "") === projectId);
    let projectTouched = false;

    try{
      for(const rec of localProjectImages){
        if(!rec || !rec.id || !rec.blob) continue;
        const localUpdated = Number(rec.updatedAt) || Number(rec.createdAt) || now();
        const remoteEntry = manifestMap.get(String(rec.id));
        const remoteUpdated = Number(remoteEntry?.updatedAt) || 0;
        if(!remoteEntry || remoteEntry.deleted || localUpdated > remoteUpdated){
          if(remoteEntry?.deleted && remoteUpdated >= localUpdated) continue; // deleted after this copy was made
          const uploadedEntry = await uploadNoteImageToCloud(rec);
          uploadedEntry.updatedAt = localUpdated;
          uploadedEntry.createdAt = Number(rec.createdAt) || uploadedEntry.createdAt;
          uploadedEntry.title = String(rec.title || "");
          manifestMap.set(String(rec.id), uploadedEntry);
        }else if(remoteUpdated > localUpdated){
          const remoteRec = await downloadNoteImageFromCloud(remoteEntry);
          if(!remoteRec){
            manifestMap.delete(String(rec.id));
            continue;
          }
          await dbPutNoteImage(remoteRec);
          imageMap.set(String(remoteRec.id), remoteRec);
          projectTouched = true;
        }
      }

      for(const [imageId, entry] of manifestMap.entries()){
        const localRec = imageMap.get(String(imageId));
        const localUpdated = Number(localRec?.updatedAt) || Number(localRec?.createdAt) || 0;
        const remoteUpdated = Number(entry?.updatedAt) || 0;
        if(entry?.deleted){
          if(localRec && remoteUpdated >= localUpdated){
            await dbDeleteNoteImage(imageId);
            imageMap.delete(imageId);
            projectTouched = true;
          }
          await removeNoteImageFromCloud(entry);
          continue;
        }
        if(!localRec){
          const remoteRec = await downloadNoteImageFromCloud(entry);
          if(!remoteRec){
            manifestMap.delete(String(imageId));
            continue;
          }
          await dbPutNoteImage(remoteRec);
          imageMap.set(String(remoteRec.id), remoteRec);
          projectTouched = true;
        }
      }
    }catch(err){
      console.error("Note photo sync failed for", projectId, err);
      firstError = firstError || err;
    }

    const nextManifest = Array.from(manifestMap.values()).filter(Boolean);
    if(JSON.stringify(mergeMediaManifests(before, [])) !== JSON.stringify(mergeMediaManifests(nextManifest, []))){
      saveProjectNotesImageManifest(projectId, before, nextManifest);
    }
    if(projectTouched && state.project && String(state.project.id || "") === projectId) currentProjectTouched = true;
  }

  if(currentProjectTouched && state.notesOpen) resolveNotesImageElementSources();
  if(firstError) throw firstError;
}

/***********************
PROJECT NOTES
***********************/

function normalizeNotesHtml(html){
  const s = String(html || "").replace(/&nbsp;/g, " ").trim();
  return s === "<br>" ? "" : s;
}

const NOTES_RHYME_MARKER_ATTR = "data-notes-rhyme-marker";


const NOTES_TODO_CLASS = "notesTodoLine";
const NOTES_TODO_TEXT_CLASS = "notesTodoText";
const NOTES_TODO_BOX_CLASS = "notesTodoBox";
const NOTES_TODO_BOX_ATTR = "data-notes-checkbox";

function isNotesTodoLine(node){
  return !!(node && node.nodeType === 1 && node.classList && node.classList.contains(NOTES_TODO_CLASS));
}

function findNotesTodoLine(node){
  let cur = node;
  while(cur && cur !== el?.notesEditor){
    if(isNotesTodoLine(cur)) return cur;
    cur = cur.parentNode;
  }
  return null;
}

function findNotesTopLevelBlock(node){
  let cur = node;
  while(cur && cur !== el?.notesEditor){
    if(cur.parentNode === el.notesEditor && cur.nodeType === 1) return cur;
    cur = cur.parentNode;
  }
  return null;
}

function ensureNotesTodoText(line){
  if(!line) return null;
  let text = line.querySelector(`.${NOTES_TODO_TEXT_CLASS}`);
  if(text) return text;

  text = document.createElement("span");
  text.className = NOTES_TODO_TEXT_CLASS;

  const kids = Array.from(line.childNodes || []);
  kids.forEach((child) => {
    const isBox = child.nodeType === 1 && child.classList && child.classList.contains(NOTES_TODO_BOX_CLASS);
    if(!isBox) text.appendChild(child);
  });
  line.appendChild(text);
  return text;
}

function createNotesTodoLine(html="", checked=false){
  const line = document.createElement("div");
  line.className = NOTES_TODO_CLASS;
  if(checked) line.classList.add("is-checked");

  const box = document.createElement("span");
  box.className = NOTES_TODO_BOX_CLASS;
  box.setAttribute(NOTES_TODO_BOX_ATTR, "1");
  box.setAttribute("contenteditable", "false");
  box.setAttribute("aria-hidden", "true");

  const text = document.createElement("span");
  text.className = NOTES_TODO_TEXT_CLASS;
  text.innerHTML = html && String(html).trim() ? html : "<br>";

  line.appendChild(box);
  line.appendChild(text);
  return line;
}

function createNotesPlainLine(html="<br>"){
  const line = document.createElement("div");
  line.innerHTML = html && String(html).trim() ? html : "<br>";
  return line;
}

function notesTodoTextHtml(line){
  const text = ensureNotesTodoText(line);
  return text ? text.innerHTML : "<br>";
}

function notesTodoTextValue(line){
  const text = ensureNotesTodoText(line);
  return normalizeLineBreaks(String(text?.innerText || text?.textContent || "").replace(/\u00A0/g, " ")).trim();
}

function setCaretAtStartOfNode(node){
  try{
    if(!node) return;
    const sel = window.getSelection?.();
    if(!sel) return;
    const range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    cacheNotesSelection();
  }catch{}
}

function setCaretAtEndOfNode(node){
  try{
    if(!node) return;
    const sel = window.getSelection?.();
    if(!sel) return;
    const range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
    cacheNotesSelection();
  }catch{}
}

function isSelectionAtStartOfNode(node){
  try{
    if(!node) return false;
    const sel = window.getSelection?.();
    if(!sel || !sel.rangeCount) return false;
    const range = sel.getRangeAt(0);
    if(!range.collapsed) return false;
    if(!node.contains(range.startContainer) && range.startContainer !== node) return false;

    const probe = document.createRange();
    probe.selectNodeContents(node);
    probe.collapse(true);
    return range.compareBoundaryPoints(Range.START_TO_START, probe) === 0;
  }catch{
    return false;
  }
}

function toggleNotesTodoLine(line, forceChecked=null){
  if(!line) return;
  const checked = (forceChecked == null) ? !line.classList.contains("is-checked") : !!forceChecked;
  line.classList.toggle("is-checked", checked);
  cacheNotesSelection();
  saveNotesDoc({ allowBlank:true });
  pushNotesHistorySnapshot();
}

function convertNotesTodoLineToPlain(line){
  if(!line || !line.parentNode) return null;
  const plain = createNotesPlainLine(notesTodoTextHtml(line));
  line.parentNode.replaceChild(plain, line);
  return plain;
}

function insertNotesTodoLineAfter(line, html="<br>"){
  if(!el.notesEditor) return null;
  const todo = createNotesTodoLine(html, false);
  if(line && line.parentNode === el.notesEditor){
    line.parentNode.insertBefore(todo, line.nextSibling);
  }else{
    el.notesEditor.appendChild(todo);
  }
  return todo;
}

function insertChecklistIntoNotes(){
  if(!el.notesEditor) return false;
  restoreNotesSelection();

  let range = null;
  try{
    const sel = window.getSelection?.();
    if(sel && sel.rangeCount) range = sel.getRangeAt(0);
  }catch{}

  const todo = (() => {
    const todoLine = findNotesTodoLine(range?.commonAncestorContainer);
    if(todoLine) return todoLine;

    const block = findNotesTopLevelBlock(range?.commonAncestorContainer);
    if(block && block !== el.notesEditor){
      const html = block.innerHTML;
      const todoLine = createNotesTodoLine(html, false);
      block.parentNode.replaceChild(todoLine, block);
      return todoLine;
    }

    const newTodo = createNotesTodoLine("<br>", false);
    if(el.notesEditor.childNodes.length){
      el.notesEditor.appendChild(newTodo);
    }else{
      el.notesEditor.appendChild(newTodo);
    }
    return newTodo;
  })();

  const text = ensureNotesTodoText(todo);
  setCaretAtStartOfNode(text);
  saveNotesDoc({ allowBlank:true });
  pushNotesHistorySnapshot(true);
  if(cloudSignedIn()) triggerImmediateCloudSync('notes-image-move');
  return true;
}

function normalizeNotesTodoStructure(root = el?.notesEditor){
  if(!root) return;
  const todos = root.querySelectorAll(`.${NOTES_TODO_CLASS}`);
  todos.forEach((line) => {
    line.classList.add(NOTES_TODO_CLASS);
    const box = line.querySelector(`.${NOTES_TODO_BOX_CLASS}`) || line.querySelector(`[${NOTES_TODO_BOX_ATTR}]`);
    if(box){
      box.classList.add(NOTES_TODO_BOX_CLASS);
      box.setAttribute(NOTES_TODO_BOX_ATTR, "1");
      box.setAttribute("contenteditable", "false");
      box.setAttribute("aria-hidden", "true");
    }else{
      const newBox = document.createElement("span");
      newBox.className = NOTES_TODO_BOX_CLASS;
      newBox.setAttribute(NOTES_TODO_BOX_ATTR, "1");
      newBox.setAttribute("contenteditable", "false");
      newBox.setAttribute("aria-hidden", "true");
      line.insertBefore(newBox, line.firstChild);
    }
    const text = ensureNotesTodoText(line);
    if(!String(text.innerHTML || "").trim()) text.innerHTML = "<br>";
  });
}

function stripNotesRhymeMarkers(html){
  let s = String(html || "");
  s = s.replace(new RegExp(`<span[^>]*${NOTES_RHYME_MARKER_ATTR}=["']1["'][^>]*>\u200B?<\/span>`, "gi"), "");
  s = s.replace(new RegExp(`<span[^>]*${NOTES_RHYME_MARKER_ATTR}=["']1["'][^>]*><\/span>`, "gi"), "");
  s = s.replace(/​/g, "");
  return s;
}

function clearNotesRhymeMarker(){
  // marker-based caret tracking caused mobile keyboard/selection issues in Notes.
  // Keep this as a no-op for backward compatibility.
}

function placeNotesRhymeMarker(){
  // Use stored Range tracking instead of injecting marker spans.
  cacheNotesSelection();
  return !!state.notesLastRange;
}

function serializeNotesEditorHtml(){
  if(!el?.notesEditor) return "";
  const clone = el.notesEditor.cloneNode(true);
  clone.querySelectorAll('.notesImageBlock').forEach((node) => {
    node.classList.remove('is-selected','is-loading');
  });
  clone.querySelectorAll('.notesImageResizeHandle,.notesImageDeleteBtn,.notesImageCropBtn,.notesImageMoveUpBtn,.notesImageMoveDownBtn').forEach((node) => node.remove());
  clone.querySelectorAll('img[data-notes-image-id]').forEach((img) => {
    img.removeAttribute('src');
    img.removeAttribute('srcset');
    img.removeAttribute('data-notes-image-loaded');
    img.removeAttribute('data-object-url');
  });
  return clone.innerHTML || "";
}

function currentNotesHtml(){
  return normalizeNotesHtml(stripNotesRhymeMarkers(serializeNotesEditorHtml()));
}

function getUsedNotesImageIds(root = el?.notesEditor){
  const out = new Set();
  try{
    root?.querySelectorAll?.('[data-notes-image-id]').forEach((node) => {
      const id = String(node.getAttribute('data-notes-image-id') || "").trim();
      if(id) out.add(id);
    });
  }catch{}
  return out;
}

function clearNotesImageSelection(){
  state.notesSelectedImageId = "";
  try{
    el?.notesEditor?.querySelectorAll?.('.notesImageBlock.is-selected')?.forEach((node) => node.classList.remove('is-selected'));
  }catch{}
}

function selectNotesImageBlockById(imageId){
  clearNotesImageSelection();
  const id = String(imageId || "").trim();
  if(!id || !el?.notesEditor) return;
  const block = el.notesEditor.querySelector(`.notesImageBlock[data-notes-image-id="${id}"]`);
  if(block){
    block.classList.add('is-selected');
    state.notesSelectedImageId = id;
  }
}

async function moveNotesImageBlockBy(id, direction){
  const imageId = String(id || '').trim();
  if(!imageId || !el?.notesEditor) return false;
  const block = el.notesEditor.querySelector(`.notesImageBlock[data-notes-image-id="${imageId}"]`);
  if(!block || !block.parentNode) return false;

  const isSpacer = (node) => !!(node && node.nodeType === 1 && String(node.innerHTML || '').trim().toLowerCase() === '<br>');
  const prevElem = (node) => {
    let cur = node?.previousSibling || null;
    while(cur && cur.nodeType !== 1) cur = cur.previousSibling;
    return cur || null;
  };
  const nextElem = (node) => {
    let cur = node?.nextSibling || null;
    while(cur && cur.nodeType !== 1) cur = cur.nextSibling;
    return cur || null;
  };

  let spacerAfter = nextElem(block);
  if(!isSpacer(spacerAfter)) spacerAfter = null;

  if(direction < 0){
    let target = prevElem(block);
    if(isSpacer(target)) target = prevElem(target);
    if(!target) return false;
    block.parentNode.insertBefore(block, target);
    if(spacerAfter) block.parentNode.insertBefore(spacerAfter, block.nextSibling);
  }else{
    let after = nextElem(block);
    if(isSpacer(after)) after = nextElem(after);
    if(!after) return false;
    const insertBefore = nextElem(after);
    if(insertBefore) block.parentNode.insertBefore(block, insertBefore);
    else block.parentNode.appendChild(block);
    if(spacerAfter) block.parentNode.insertBefore(spacerAfter, block.nextSibling);
  }

  selectNotesImageBlockById(imageId);
  saveNotesDoc({ allowBlank:true });
  pushNotesHistorySnapshot(true);
  if(cloudSignedIn()) triggerImmediateCloudSync('notes-image-delete');
  return true;
}

function startNotesImageResize(block, startEvent){
  if(!block) return;
  const rect = block.getBoundingClientRect();
  state.notesImageResize = {
    block,
    startX: Number(startEvent?.clientX || 0),
    startWidth: Math.max(140, Math.round(rect.width || block.offsetWidth || 420))
  };
  try{ block.setPointerCapture?.(startEvent.pointerId); }catch{}
}

function moveNotesImageResize(ev){
  const rz = state.notesImageResize;
  if(!rz?.block) return;
  const dx = Number(ev?.clientX || 0) - Number(rz.startX || 0);
  const hostW = Math.max(160, Math.round(el?.notesEditor?.clientWidth || window.innerWidth || 420) - 8);
  const nextW = clamp(Math.round((rz.startWidth || 420) + dx), 140, hostW);
  rz.block.style.width = `min(100%, ${nextW}px)`;
}

function stopNotesImageResize(commit=false){
  const rz = state.notesImageResize;
  if(!rz?.block){ state.notesImageResize = null; return; }
  const block = rz.block;
  try{ block.releasePointerCapture?.(rz.pointerId); }catch{}
  state.notesImageResize = null;
  if(commit){
    saveNotesDoc();
    pushNotesHistorySnapshot(true);
    if(cloudSignedIn()) triggerImmediateCloudSync('notes-image-resize');
  }
}

function startNotesImageDrag(block, startEvent){
  if(!block) return;
  const id = String(block.getAttribute('data-notes-image-id') || '').trim();
  if(!id) return;
  try{ clearTimeout(state.notesImageDrag?.holdTimer); }catch{}

  try{
    const active = document.activeElement;
    if(active && typeof active.blur === 'function') active.blur();
    el?.notesEditor?.blur?.();
  }catch{}

  const baseX = Number(block.dataset.freeX || 0) || 0;
  const baseY = Number(block.dataset.freeY || 0) || 0;

  state.notesImageDrag = {
    id,
    block,
    pointerId: Number.isFinite(startEvent?.pointerId) ? startEvent.pointerId : null,
    startX: Number(startEvent?.clientX || 0),
    startY: Number(startEvent?.clientY || 0),
    lastX: Number(startEvent?.clientX || 0),
    lastY: Number(startEvent?.clientY || 0),
    active: false,
    holdTimer: null,
    baseX,
    baseY,
    freeX: baseX,
    freeY: baseY,
    moved: false,
    docMove: null,
    docUp: null
  };

  const drag = state.notesImageDrag;
  drag.docMove = (ev) => { moveNotesImageDrag(ev); };
  drag.docUp = () => { if(state.notesImageDrag?.block) stopNotesImageDrag(); };

  document.addEventListener('pointermove', drag.docMove, { passive:false });
  document.addEventListener('pointerup', drag.docUp, true);
  document.addEventListener('pointercancel', drag.docUp, true);

  try{ block.setPointerCapture?.(startEvent.pointerId); }catch{}

  drag.holdTimer = setTimeout(() => {
    const live = state.notesImageDrag;
    if(!live || live.id !== id || live.block !== block) return;
    live.active = true;
    selectNotesImageBlockById(id);
    block.classList.add('is-selected');
    block.style.opacity = '0.92';
    block.style.zIndex = '30';
    block.style.transition = 'none';
    try{ document.body.style.userSelect = 'none'; }catch{}
    try{
      const active = document.activeElement;
      if(active && typeof active.blur === 'function') active.blur();
      el?.notesEditor?.blur?.();
    }catch{}
  }, 380);
}

function moveNotesImageDrag(ev){
  const drag = state.notesImageDrag;
  if(!drag?.block) return;
  if(drag.pointerId != null && Number.isFinite(ev?.pointerId) && ev.pointerId !== drag.pointerId) return;

  const x = Number(ev?.clientX || 0);
  const y = Number(ev?.clientY || 0);
  drag.lastX = x;
  drag.lastY = y;

  const dxFromStart = x - Number(drag.startX || 0);
  const dyFromStart = y - Number(drag.startY || 0);

  if(!drag.active){
    if(Math.abs(dxFromStart) > 18 || Math.abs(dyFromStart) > 18){
      try{ clearTimeout(drag.holdTimer); }catch{}
      drag.holdTimer = null;
    }
    return;
  }

  try{ ev.preventDefault(); ev.stopPropagation(); }catch{}

  drag.moved = true;
  drag.freeX = Math.round(Number(drag.baseX || 0) + dxFromStart);
  drag.freeY = Math.round(Number(drag.baseY || 0) + dyFromStart);

  drag.block.dataset.freeX = String(drag.freeX);
  drag.block.dataset.freeY = String(drag.freeY);
  drag.block.style.transform = `translate(${drag.freeX}px, ${drag.freeY}px)`;
}

function stopNotesImageDrag(){
  const drag = state.notesImageDrag;
  if(drag?.holdTimer){
    try{ clearTimeout(drag.holdTimer); }catch{}
  }
  if(drag?.docMove) document.removeEventListener('pointermove', drag.docMove, { passive:false });
  if(drag?.docUp){
    document.removeEventListener('pointerup', drag.docUp, true);
    document.removeEventListener('pointercancel', drag.docUp, true);
  }
  if(drag?.block){
    try{ drag.block.releasePointerCapture?.(drag.pointerId); }catch{}
    drag.block.style.opacity = '';
    drag.block.style.zIndex = '';
    drag.block.style.transition = '';
    if(drag.active){
      const freeX = Number(drag.freeX || 0) || 0;
      const freeY = Number(drag.freeY || 0) || 0;
      drag.block.dataset.freeX = String(freeX);
      drag.block.dataset.freeY = String(freeY);
      drag.block.style.transform = `translate(${freeX}px, ${freeY}px)`;
    }
  }
  try{ document.body.style.userSelect = ''; }catch{}

  if(drag?.active){
    saveNotesDoc();
    pushNotesHistorySnapshot(true);
    if(cloudSignedIn()) triggerImmediateCloudSync('notes-image-move');
  }
  state.notesImageDrag = null;
}

function removeSelectedNotesImageBlock(){
  const id = String(state.notesSelectedImageId || "").trim();
  if(!id || !el?.notesEditor) return false;
  const block = el.notesEditor.querySelector(`.notesImageBlock[data-notes-image-id="${id}"]`);
  if(!block) return false;
  const next = document.createElement('div');
  next.innerHTML = '<br>';
  block.parentNode?.insertBefore(next, block.nextSibling);
  block.remove();
  clearNotesImageSelection();
  setCaretAtStartOfNode(next);
  saveNotesDoc({ allowBlank:true });
  pushNotesHistorySnapshot(true);
  if(cloudSignedIn()) triggerImmediateCloudSync('notes-image-delete');
  return true;
}

function ensureNotesImageBlockChrome(block){
  if(!block) return;
  block.classList.add('is-loading');

  const makeBtn = (cls, label, title) => {
    let btn = block.querySelector('.' + cls);
    if(btn) return btn;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = cls;
    btn.setAttribute('contenteditable','false');
    btn.setAttribute('tabindex','-1');
    btn.setAttribute('title', title);
    btn.textContent = label;
    block.appendChild(btn);
    return btn;
  };

  const deleteBtn = makeBtn('notesImageDeleteBtn', '×', 'Delete photo');
  const cropBtn = makeBtn('notesImageCropBtn', '✄', 'Crop photo');

  if(deleteBtn && cropBtn && cropBtn.nextSibling !== deleteBtn){
    block.insertBefore(cropBtn, deleteBtn);
  }

  if(!block.querySelector('.notesImageResizeHandle')){
    const h = document.createElement('span');
    h.className = 'notesImageResizeHandle';
    h.setAttribute('contenteditable','false');
    h.setAttribute('aria-hidden','true');
    block.appendChild(h);
  }
}

async function getSignedOrPublicNoteImageUrl(path){
  try{
    return cloudMediaUrl(path);
  }catch{
    return "";
  }
}

function getPublicNoteImageUrl(path){
  try{
    return cloudMediaUrl(path);
  }catch{
    return "";
  }
}

async function resolveNotesImageElementSources(){
  if(!el?.notesEditor) return;
  const imgs = Array.from(el.notesEditor.querySelectorAll('img[data-notes-image-id]'));
  const manifest = getProjectNotesImages(state.project);
  const manifestMap = new Map(manifest.map((entry) => [String(entry.id || ''), entry]));
  for(const img of imgs){
    const id = String(img.getAttribute('data-notes-image-id') || '').trim();
    if(!id) continue;
    const block = img.closest('.notesImageBlock');
    ensureNotesImageBlockChrome(block);

    if(block){
      const fx = Number(block.dataset.freeX || 0) || 0;
      const fy = Number(block.dataset.freeY || 0) || 0;
      block.style.transform = `translate(${fx}px, ${fy}px)`;
    }

    const entry = manifestMap.get(id);
    // Never resolve an image merely because the blob exists in IndexedDB. The
    // image must belong to this project's manifest; otherwise a stale foreign
    // image id could display inside the wrong project's Notes page.
    if(!entry || entry.deleted || String(entry.projectId || state.project?.id || "") !== String(state.project?.id || "")){
      block?.remove();
      continue;
    }

    try{
      const rec = await dbGetNoteImage(id);
      if(rec?.blob && String(rec.projectId || "") === String(state.project?.id || "")){
        try{ if(img.dataset.objectUrl) URL.revokeObjectURL(img.dataset.objectUrl); }catch{}
        const url = URL.createObjectURL(rec.blob);
        img.onload = () => { block?.classList.remove('is-loading'); };
        img.onerror = () => { block?.classList.remove('is-loading'); };
        img.src = url;
        img.dataset.objectUrl = url;
        img.setAttribute('data-notes-image-loaded', '1');
        if(img.complete) block?.classList.remove('is-loading');
        continue;
      }
    }catch(err){
      console.warn('Notes image resolve failed', err);
    }

    if(!entry?.path){
      block?.classList.remove('is-loading');
      continue;
    }

    const publicUrl = getPublicNoteImageUrl(entry.path);
    if(publicUrl){
      img.onload = () => { block?.classList.remove('is-loading'); };
      img.onerror = async () => {
        try{
          if(entry?.path && cloud?.client && cloud?.user){
            const remoteRec = await downloadNoteImageFromCloud(entry);
            if(remoteRec?.blob){
              await dbPutNoteImage(remoteRec);
              try{ if(img.dataset.objectUrl) URL.revokeObjectURL(img.dataset.objectUrl); }catch{}
              const url = URL.createObjectURL(remoteRec.blob);
              img.src = url;
              img.dataset.objectUrl = url;
              block?.classList.remove('is-loading');
            }else{
              block?.classList.remove('is-loading');
            }
          }else{
            block?.classList.remove('is-loading');
          }
        }catch(err){
          console.warn('Notes image fallback load failed', err);
          block?.classList.remove('is-loading');
        }
      };
      img.src = publicUrl;
      img.setAttribute('data-notes-image-loaded', '1');
      if(img.complete) block?.classList.remove('is-loading');
    }else{
      block?.classList.remove('is-loading');
    }
  }
}


function injectNotesCropStyles(){
  const old = document.getElementById('notesCropStyles');
  if(old) return;
  const style = document.createElement('style');
  style.id = 'notesCropStyles';
  style.textContent = `
    .notesImageCropBtn,
    .notesImageDeleteBtn{
      color:transparent !important;
      font-size:0 !important;
      text-shadow:none !important;
    }
    .notesImageCropBtn{
      position:absolute;
      top:8px;
      right:42px;
      width:26px;
      height:26px;
      border:none;
      border-radius:999px;
      background:rgba(17,17,17,.78);
      line-height:1;
      display:flex;
      align-items:center;
      justify-content:center;
      z-index:3;
      box-shadow:0 2px 8px rgba(0,0,0,.22);
    }
    .notesImageCropBtn::before{
      content:"✂";
      color:#fff;
      font-size:13px;
      font-weight:1000;
      line-height:1;
      font-family: Arial, Helvetica, sans-serif;
    }
    .notesImageDeleteBtn::before{
      content:"×";
      color:#fff;
      font-size:15px;
      font-weight:1000;
      line-height:1;
      font-family: Arial, Helvetica, sans-serif;
    }
    .notesCropModal{
      position:fixed;
      inset:0;
      z-index:380;
      display:none;
      align-items:center;
      justify-content:center;
      padding:14px;
      background:rgba(0,0,0,.68);
      backdrop-filter:blur(2px);
    }
    .notesCropModal.show{ display:flex; }
    .notesCropCard{
      width:min(760px, calc(100vw - 18px));
      max-height:calc(100vh - 18px);
      background:#fff;
      border-radius:18px;
      box-shadow:0 22px 48px rgba(0,0,0,.30);
      display:flex;
      flex-direction:column;
      overflow:hidden;
    }
    .notesCropTop{
      display:flex;
      align-items:center;
      justify-content:space-between;
      gap:10px;
      padding:12px 14px;
      border-bottom:1px solid rgba(0,0,0,.08);
      font-weight:1100;
      background:linear-gradient(#fafafa,#f1f1f2);
    }
    .notesCropBtns{
      display:flex;
      gap:8px;
      align-items:center;
      flex-wrap:nowrap;
    }
    .notesCropBtn{
      height:36px;
      border-radius:12px;
      border:1px solid rgba(0,0,0,.14);
      background:#fff;
      color:#111;
      padding:0 12px;
      font-weight:1000;
      cursor:pointer;
    }
    .notesCropBtn.primary{
      background:#111;
      color:#fff;
      border-color:#111;
    }
    .notesCropBody{
      padding:14px;
      overflow:auto;
      -webkit-overflow-scrolling:touch;
      display:flex;
      justify-content:center;
      align-items:center;
      min-height:260px;
      background:#f5f5f6;
    }
    .notesCropStage{
      position:relative;
      display:inline-block;
      max-width:100%;
      touch-action:none;
      user-select:none;
      -webkit-user-select:none;
    }
    .notesCropStage img{
      display:block;
      max-width:min(100%, 92vw);
      max-height:min(68vh, 560px);
      width:auto;
      height:auto;
      border-radius:14px;
      box-shadow:0 10px 26px rgba(0,0,0,.16);
      background:#fff;
      user-select:none;
      -webkit-user-drag:none;
      pointer-events:none;
    }
    .notesCropSelection{
      position:absolute;
      border:2px solid #fff;
      box-shadow:0 0 0 9999px rgba(0,0,0,.42);
      border-radius:12px;
      touch-action:none;
      cursor:move;
    }
    .notesCropHandle{
      position:absolute;
      width:18px;
      height:18px;
      border-radius:999px;
      background:#fff;
      border:2px solid #111;
      box-shadow:0 2px 8px rgba(0,0,0,.22);
    }
    .notesCropHandle.nw{ left:-9px; top:-9px; cursor:nwse-resize; }
    .notesCropHandle.ne{ right:-9px; top:-9px; cursor:nesw-resize; }
    .notesCropHandle.sw{ left:-9px; bottom:-9px; cursor:nesw-resize; }
    .notesCropHandle.se{ right:-9px; bottom:-9px; cursor:nwse-resize; }
    .notesCropHint{
      padding:0 14px 14px;
      font-size:12px;
      font-weight:900;
      color:#666;
      background:#f5f5f6;
    }
  `;
  appendAppStyle(style);
}

function ensureNotesCropModal(){
  injectNotesCropStyles();
  let modal = document.getElementById('notesCropModal');
  if(!modal){
    modal = document.createElement('div');
    modal.id = 'notesCropModal';
    modal.className = 'notesCropModal';
    modal.innerHTML = `
      <div class="notesCropCard">
        <div class="notesCropTop">
          <div>Crop photo</div>
          <div class="notesCropBtns">
            <button type="button" class="notesCropBtn" id="notesCropResetBtn">Reset</button>
            <button type="button" class="notesCropBtn" id="notesCropCancelBtn">Cancel</button>
            <button type="button" class="notesCropBtn primary" id="notesCropApplyBtn">Apply</button>
          </div>
        </div>
        <div class="notesCropBody">
          <div class="notesCropStage" id="notesCropStage">
            <img id="notesCropImage" alt="Crop preview" />
            <div class="notesCropSelection" id="notesCropSelection">
              <span class="notesCropHandle nw" data-handle="nw"></span>
              <span class="notesCropHandle ne" data-handle="ne"></span>
              <span class="notesCropHandle sw" data-handle="sw"></span>
              <span class="notesCropHandle se" data-handle="se"></span>
            </div>
          </div>
        </div>
        <div class="notesCropHint">Drag the box to move it. Drag the corner circles to resize.</div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if(e.target === modal) closeNotesCropModal();
    });
    modal.querySelector('#notesCropCancelBtn')?.addEventListener('click', closeNotesCropModal);
    modal.querySelector('#notesCropResetBtn')?.addEventListener('click', resetNotesCropSelection);
    modal.querySelector('#notesCropApplyBtn')?.addEventListener('click', () => { applyNotesCrop().catch(err => console.error(err)); });

    const selection = modal.querySelector('#notesCropSelection');
    selection?.addEventListener('pointerdown', startNotesCropPointer);
    window.addEventListener('resize', () => {
      if(state.notesCrop?.open) requestAnimationFrame(resetNotesCropSelection);
    }, { passive:true });
  }
  return {
    modal,
    stage: modal.querySelector('#notesCropStage'),
    img: modal.querySelector('#notesCropImage'),
    selection: modal.querySelector('#notesCropSelection'),
    applyBtn: modal.querySelector('#notesCropApplyBtn')
  };
}

function getNotesCropBounds(){
  const ui = ensureNotesCropModal();
  const w = Math.max(1, Math.round(ui.stage?.clientWidth || ui.img?.clientWidth || 1));
  const h = Math.max(1, Math.round(ui.stage?.clientHeight || ui.img?.clientHeight || 1));
  return { w, h };
}

function renderNotesCropSelection(){
  const ui = ensureNotesCropModal();
  const sel = state.notesCrop?.sel;
  if(!sel || !ui.selection) return;
  ui.selection.style.left = `${Math.round(sel.x)}px`;
  ui.selection.style.top = `${Math.round(sel.y)}px`;
  ui.selection.style.width = `${Math.round(sel.w)}px`;
  ui.selection.style.height = `${Math.round(sel.h)}px`;
}

function resetNotesCropSelection(){
  const crop = state.notesCrop;
  if(!crop?.open) return;
  const { w, h } = getNotesCropBounds();
  const insetX = Math.max(12, Math.round(w * 0.10));
  const insetY = Math.max(12, Math.round(h * 0.10));
  crop.sel = {
    x: insetX,
    y: insetY,
    w: Math.max(40, w - insetX * 2),
    h: Math.max(40, h - insetY * 2)
  };
  renderNotesCropSelection();
}

function closeNotesCropModal(){
  const ui = ensureNotesCropModal();
  ui.modal.classList.remove('show');
  if(state.notesCrop?.objectUrl){
    try{ URL.revokeObjectURL(state.notesCrop.objectUrl); }catch{}
  }
  state.notesCrop = null;
}

async function getNoteImageRecordForCrop(imageId){
  const id = String(imageId || '').trim();
  if(!id || !state.project) return null;
  let rec = null;
  try{ rec = await dbGetNoteImage(id); }
  catch(err){ console.warn("Could not read the note photo to crop", err); }
  if(rec?.blob) return rec;

  const manifestEntry = getProjectNotesImages(state.project).find((entry) => String(entry.id || '') === id && !entry.deleted);
  if(manifestEntry?.path && cloud?.client && cloud?.user){
    try{
      rec = await downloadNoteImageFromCloud(manifestEntry);
      if(rec?.blob){
        await dbPutNoteImage(rec);
        return rec;
      }
    }catch(err){
      console.warn('Crop image cloud download failed', err);
    }
  }

  const img = el?.notesEditor?.querySelector?.(`img[data-notes-image-id="${id}"]`);
  const src = String(img?.currentSrc || img?.src || '').trim();
  if(src){
    try{
      const resp = await fetch(src);
      const blob = await resp.blob();
      rec = {
        id,
        projectId: String(state.project.id || ''),
        title: String(manifestEntry?.title || img?.alt || 'Photo'),
        createdAt: Number(manifestEntry?.createdAt) || now(),
        updatedAt: Number(manifestEntry?.updatedAt) || now(),
        blob,
        contentType: String(blob.type || manifestEntry?.contentType || 'image/jpeg'),
        size: Number(blob.size) || 0,
        cloudPath: String(manifestEntry?.path || '')
      };
      await dbPutNoteImage(rec);
      return rec;
    }catch(err){
      console.warn('Crop image fetch fallback failed', err);
    }
  }
  return null;
}

async function openNotesCropForImage(imageId){
  const id = String(imageId || '').trim();
  if(!id) return false;
  const rec = await getNoteImageRecordForCrop(id);
  if(!rec?.blob) return false;

  const ui = ensureNotesCropModal();
  try{
    const active = document.activeElement;
    if(active && typeof active.blur === 'function') active.blur();
    el?.notesEditor?.blur?.();
  }catch{}

  if(state.notesCrop?.objectUrl){
    try{ URL.revokeObjectURL(state.notesCrop.objectUrl); }catch{}
  }

  const url = URL.createObjectURL(rec.blob);
  state.notesCrop = {
    open: true,
    imageId: id,
    rec,
    objectUrl: url,
    sel: null,
    drag: null
  };

  ui.modal.classList.add('show');
  ui.img.onload = () => {
    requestAnimationFrame(() => {
      resetNotesCropSelection();
    });
  };
  ui.img.src = url;
  if(ui.img.complete) requestAnimationFrame(() => resetNotesCropSelection());
  return true;
}

function startNotesCropPointer(ev){
  const crop = state.notesCrop;
  const ui = ensureNotesCropModal();
  if(!crop?.open || !ui.selection) return;
  ev.preventDefault();
  ev.stopPropagation();

  const rect = ui.selection.getBoundingClientRect();
  const stageRect = ui.stage.getBoundingClientRect();
  const handle = ev.target?.dataset?.handle || '';
  crop.drag = {
    pointerId: Number.isFinite(ev.pointerId) ? ev.pointerId : null,
    mode: handle ? `resize-${handle}` : 'move',
    startX: Number(ev.clientX || 0),
    startY: Number(ev.clientY || 0),
    startSel: { ...(crop.sel || { x:0, y:0, w:rect.width, h:rect.height }) },
    bounds: { w: Math.round(stageRect.width || 1), h: Math.round(stageRect.height || 1) }
  };
  try{ ui.selection.setPointerCapture?.(ev.pointerId); }catch{}

  const move = (e2) => { moveNotesCropPointer(e2); };
  const up = (e2) => { stopNotesCropPointer(e2); };
  crop.drag.docMove = move;
  crop.drag.docUp = up;
  document.addEventListener('pointermove', move, { passive:false });
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
}

function moveNotesCropPointer(ev){
  const crop = state.notesCrop;
  const drag = crop?.drag;
  if(!drag) return;
  if(drag.pointerId != null && Number.isFinite(ev.pointerId) && ev.pointerId !== drag.pointerId) return;
  ev.preventDefault();
  const minSize = 40;
  const dx = Number(ev.clientX || 0) - Number(drag.startX || 0);
  const dy = Number(ev.clientY || 0) - Number(drag.startY || 0);
  const b = drag.bounds || { w:1, h:1 };
  let { x, y, w, h } = drag.startSel || crop.sel;

  if(drag.mode === 'move'){
    x = clamp(Math.round(drag.startSel.x + dx), 0, Math.max(0, b.w - drag.startSel.w));
    y = clamp(Math.round(drag.startSel.y + dy), 0, Math.max(0, b.h - drag.startSel.h));
    w = drag.startSel.w;
    h = drag.startSel.h;
  }else{
    let left = drag.startSel.x;
    let top = drag.startSel.y;
    let right = drag.startSel.x + drag.startSel.w;
    let bottom = drag.startSel.y + drag.startSel.h;
    const handle = String(drag.mode || '').replace('resize-','');
    if(handle.includes('n')) top = clamp(Math.round(drag.startSel.y + dy), 0, bottom - minSize);
    if(handle.includes('s')) bottom = clamp(Math.round(drag.startSel.y + drag.startSel.h + dy), top + minSize, b.h);
    if(handle.includes('w')) left = clamp(Math.round(drag.startSel.x + dx), 0, right - minSize);
    if(handle.includes('e')) right = clamp(Math.round(drag.startSel.x + drag.startSel.w + dx), left + minSize, b.w);
    x = left; y = top; w = right - left; h = bottom - top;
  }

  crop.sel = { x, y, w, h };
  renderNotesCropSelection();
}

function stopNotesCropPointer(ev){
  const crop = state.notesCrop;
  const drag = crop?.drag;
  if(!drag) return;
  if(drag.docMove) document.removeEventListener('pointermove', drag.docMove, { passive:false });
  if(drag.docUp){
    document.removeEventListener('pointerup', drag.docUp, true);
    document.removeEventListener('pointercancel', drag.docUp, true);
  }
  try{ ensureNotesCropModal().selection.releasePointerCapture?.(drag.pointerId); }catch{}
  crop.drag = null;
}

async function refreshNotesImageElementFromBlob(imageId, blob){
  const id = String(imageId || '').trim();
  if(!id || !blob) return;
  const img = el?.notesEditor?.querySelector?.(`img[data-notes-image-id="${id}"]`);
  const block = img?.closest?.('.notesImageBlock');
  if(img){
    try{ if(img.dataset.objectUrl) URL.revokeObjectURL(img.dataset.objectUrl); }catch{}
    const url = URL.createObjectURL(blob);
    img.src = url;
    img.dataset.objectUrl = url;
    img.setAttribute('data-notes-image-loaded', '1');
  }
  block?.classList.remove('is-loading');
}

async function trimNotesImageBottomWhitespace(blob, fallbackType='image/jpeg'){
  try{
    if(!blob || typeof blob.size !== 'number') return blob;

    const srcUrl = URL.createObjectURL(blob);
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('Image load failed'));
      im.src = srcUrl;
    });

    const w = Math.max(1, Number(img.naturalWidth) || 0);
    const h = Math.max(1, Number(img.naturalHeight) || 0);
    if(!w || !h){
      try{ URL.revokeObjectURL(srcUrl); }catch{}
      return blob;
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha:true });
    if(!ctx){
      try{ URL.revokeObjectURL(srcUrl); }catch{}
      return blob;
    }
    ctx.drawImage(img, 0, 0, w, h);
    try{ URL.revokeObjectURL(srcUrl); }catch{}

    const rowStep = Math.max(1, Math.floor(w / 180));
    const colStep = 1;
    let trimBottom = 0;

    for(let y = h - 1; y >= 0; y -= colStep){
      const row = ctx.getImageData(0, y, w, 1).data;
      let rowLooksBlank = true;
      for(let x = 0; x < w; x += rowStep){
        const i = x * 4;
        const a = row[i + 3] || 0;
        const r = row[i] || 0;
        const g = row[i + 1] || 0;
        const b = row[i + 2] || 0;
        const bright = (r + g + b) / 3;
        const nearWhite = bright >= 247;
        const transparentish = a <= 10;
        if(!(transparentish || (a >= 240 && nearWhite))){
          rowLooksBlank = false;
          break;
        }
      }
      if(rowLooksBlank) trimBottom += 1;
      else break;
    }

    if(trimBottom < 8 || trimBottom >= h - 8){
      return blob;
    }

    const outH = Math.max(1, h - trimBottom);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d', { alpha:true });
    if(!outCtx) return blob;
    outCtx.drawImage(canvas, 0, 0, w, outH, 0, 0, w, outH);

    const outType = String(blob.type || fallbackType || 'image/jpeg').toLowerCase();
    const safeType = (outType.includes('png') || outType.includes('webp')) ? outType : 'image/jpeg';
    const trimmed = await new Promise((resolve, reject) => {
      outCanvas.toBlob((b) => b ? resolve(b) : reject(new Error('Trim failed')), safeType, 0.92);
    });
    return trimmed || blob;
  }catch(err){
    console.warn('Notes image trim failed', err);
    return blob;
  }
}

async function applyNotesCrop(){
  const crop = state.notesCrop;
  if(!crop?.open || !crop.rec?.blob || !state.project) return false;
  const ui = ensureNotesCropModal();
  const sel = crop.sel;
  if(!sel || !ui.img?.naturalWidth || !ui.img?.naturalHeight) return false;

  ui.applyBtn.disabled = true;
  ui.applyBtn.textContent = 'Applying…';
  try{
    const renderW = Math.max(1, ui.stage.clientWidth || ui.img.clientWidth || 1);
    const renderH = Math.max(1, ui.stage.clientHeight || ui.img.clientHeight || 1);
    const scaleX = ui.img.naturalWidth / renderW;
    const scaleY = ui.img.naturalHeight / renderH;

    const sx = Math.max(0, Math.round(sel.x * scaleX));
    const sy = Math.max(0, Math.round(sel.y * scaleY));
    const sw = Math.max(1, Math.round(sel.w * scaleX));
    const sh = Math.max(1, Math.round(sel.h * scaleY));

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d', { alpha:true });
    ctx.drawImage(ui.img, sx, sy, sw, sh, 0, 0, sw, sh);

    const origType = String(crop.rec.blob.type || crop.rec.contentType || 'image/jpeg').toLowerCase();
    const outType = (origType.includes('png') || origType.includes('webp')) ? origType : 'image/jpeg';

    const croppedBlob = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Crop failed')), outType, 0.92);
    });
    const newBlob = await trimNotesImageBottomWhitespace(croppedBlob, outType);

    const oldEntry = getProjectNotesImages(state.project).find((entry) => String(entry.id || '') === String(crop.imageId || ''));
    const updatedRec = {
      ...(crop.rec || {}),
      id: String(crop.imageId || ''),
      projectId: String(state.project.id || ''),
      title: String(crop.rec.title || oldEntry?.title || 'Photo'),
      createdAt: Number(crop.rec.createdAt) || Number(oldEntry?.createdAt) || now(),
      updatedAt: now(),
      blob: newBlob,
      contentType: String(newBlob.type || outType || 'image/jpeg'),
      size: Number(newBlob.size) || 0,
      cloudPath: ''
    };

    await dbPutNoteImage(updatedRec);

    editProject('notesImageCrop', () => {
      const manifest = getProjectNotesImages(state.project).filter((item) => String(item.id || '') !== String(updatedRec.id || ''));
      manifest.unshift(noteImageToManifestEntry(updatedRec));
      setProjectNotesImages(state.project, manifest);
    });

    if(cloudSignedIn()){
      try{
        const uploaded = await uploadNoteImageToCloud(updatedRec);
        if(uploaded){
          setNoteImageManifestEntry(updatedRec.projectId, uploaded);
          const oldPath = String(oldEntry?.path || '').trim();
          const newPath = String(uploaded?.path || '').trim();
          if(oldPath && newPath && oldPath !== newPath){
            removeNoteImageFromCloud({ path: oldPath }).catch(()=>{});
          }
        }
      }catch(err){
        console.warn('Notes image crop upload failed', err);
      }
    }

    await refreshNotesImageElementFromBlob(updatedRec.id, newBlob);
    saveNotesDoc();
    pushNotesHistorySnapshot(true);
    if(cloudSignedIn()) triggerImmediateCloudSync('notes-image-crop');
    closeNotesCropModal();
    selectNotesImageBlockById(updatedRec.id);
    return true;
  }catch(err){
    console.error(err);
    return false;
  }finally{
    ui.applyBtn.disabled = false;
    ui.applyBtn.textContent = 'Apply';
  }
}


function syncProjectNotesImagesFromEditor(){
  if(!state.project || !el?.notesEditor) return;
  const used = getUsedNotesImageIds(el.notesEditor);
  const manifest = getProjectNotesImages(state.project);
  let changed = false;
  const next = manifest.map((entry) => {
    const id = String(entry.id || '');
    if(!id) return entry;
    if(!used.has(id) && !entry.deleted){
      changed = true;
      dbDeleteNoteImage(id).catch(()=>{});
      return { ...entry, deleted:true, updatedAt: now() };
    }
    return entry;
  });
  if(changed) setProjectNotesImages(state.project, next);
}

async function insertNotesImageFromFile(file){
  if(!file || !state.project || !el?.notesEditor) return false;
  const imageId = uuid();
  const cleanedBlob = await trimNotesImageBottomWhitespace(file, String(file.type || 'image/jpeg'));
  const rec = {
    id: imageId,
    projectId: String(state.project.id || ''),
    title: String(file.name || 'Photo'),
    createdAt: now(),
    updatedAt: now(),
    blob: cleanedBlob,
    contentType: String(cleanedBlob.type || file.type || 'image/jpeg'),
    size: Number(cleanedBlob.size || file.size) || 0
  };
  await dbPutNoteImage(rec);
  const entry = noteImageToManifestEntry(rec);
  editProject('notesImageAdd', () => {
    const manifest = getProjectNotesImages(state.project).filter((item) => String(item.id || '') !== imageId);
    manifest.unshift(entry);
    setProjectNotesImages(state.project, manifest);
  });

  if(cloudSignedIn()){
    try{
      const uploaded = await uploadNoteImageToCloud(rec);
      if(uploaded){
        setNoteImageManifestEntry(rec.projectId, uploaded);
      }
    }catch(err){
      console.warn('Immediate notes image upload failed', err);
    }
  }

  restoreNotesSelection();
  const html = `<div class="notesImageBlock" contenteditable="false" data-notes-image-id="${imageId}" style="width:min(100%, 420px); transform:translate(0px, 0px);"><img class="notesImage" data-notes-image-id="${imageId}" alt="${escapeHtml(file.name || 'Photo')}" loading="lazy" decoding="async"></div><div><br></div>`;
  try{
    document.execCommand('insertHTML', false, html);
  }catch{
    const sel = window.getSelection?.();
    const range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    if(range){
      const wrap = document.createElement('div');
      wrap.innerHTML = html;
      const frag = document.createDocumentFragment();
      while(wrap.firstChild) frag.appendChild(wrap.firstChild);
      range.deleteContents();
      range.insertNode(frag);
    }else{
      el.notesEditor.insertAdjacentHTML('beforeend', html);
    }
  }
  clearNotesImageSelection();
  await resolveNotesImageElementSources();
  saveNotesDoc({ allowBlank:true });
  pushNotesHistorySnapshot(true);
  if(cloudSignedIn()) triggerImmediateCloudSync('notes-image-add');
  return true;
}

function resetNotesHistory(html=""){
  const snap = normalizeNotesHtml(html);
  state.notesHistory = [snap];
  state.notesHistoryIndex = 0;
}

function pushNotesHistorySnapshot(force=false){
  if(!el.notesEditor || state.notesApplyingHistory) return;
  const snap = currentNotesHtml();
  const cur = state.notesHistory[state.notesHistoryIndex] ?? "";
  if(!force && snap === cur) return;
  if(state.notesHistoryIndex < state.notesHistory.length - 1){
    state.notesHistory = state.notesHistory.slice(0, state.notesHistoryIndex + 1);
  }
  state.notesHistory.push(snap);
  if(state.notesHistory.length > 100) state.notesHistory.shift();
  state.notesHistoryIndex = state.notesHistory.length - 1;
}

function applyNotesHistoryAt(index){
  if(!el.notesEditor) return;
  const snap = normalizeNotesHtml(state.notesHistory[index] ?? "");
  state.notesApplyingHistory = true;
  el.notesEditor.innerHTML = sanitizeNotesHtml(snap);
  resolveNotesImageElementSources();
  applyNotesEditorDefaults();
  state.notesApplyingHistory = false;
  state.notesHistoryIndex = index;
  placeCaretAtEnd(el.notesEditor);
  saveNotesDoc({ allowBlank:true });
}

function notesUndo(){
  if(state.notesHistoryIndex <= 0) return;
  applyNotesHistoryAt(state.notesHistoryIndex - 1);
}

function notesRedo(){
  if(state.notesHistoryIndex >= state.notesHistory.length - 1) return;
  applyNotesHistoryAt(state.notesHistoryIndex + 1);
}

function hasExplicitNotesColor(node){
  try{
    let cur = node;
    while(cur && cur !== el.notesEditor){
      if(cur.nodeType === 1){
        const inline = (cur.style?.color || "").trim();
        const attr = (cur.getAttribute?.("color") || "").trim();
        if(inline || attr) return true;
      }
      cur = cur.parentNode;
    }
  }catch{}
  return false;
}

function normalizeNotesExplicitColors(fallbackColor){
  if(!el.notesEditor) return;
  const color = fallbackColor || state?.project?.notesColor || state.notesDefaultColor || "#151515";
  const walker = document.createTreeWalker(el.notesEditor, NodeFilter.SHOW_TEXT, null);
  const targets = [];
  let node;
  while((node = walker.nextNode())){
    const value = String(node.nodeValue || "");
    if(!value.trim()) continue;
    if(hasExplicitNotesColor(node.parentNode)) continue;
    targets.push(node);
  }
  targets.forEach((textNode) => {
    try{
      const span = document.createElement('span');
      span.style.color = color;
      span.textContent = textNode.nodeValue;
      textNode.parentNode.insertBefore(span, textNode);
      textNode.parentNode.removeChild(textNode);
    }catch{}
  });
}

function applyNotesEditorDefaults(){
  if(!el.notesEditor || !state.project) return;

  const color = state.project.notesColor || state.notesDefaultColor || "#151515";

  if(el.notesTextColor){
    el.notesTextColor.value = color;
  }

  try{
    document.execCommand('styleWithCSS', false, true);
    document.execCommand('foreColor', false, color);
  }catch{}
}

const NOTES_ALLOWED_TAGS = new Set(["DIV","P","BR","SPAN","B","STRONG","I","EM","U","S","STRIKE","FONT","SMALL","BIG","MARK","SUB","SUP","UL","OL","LI","H1","H2","H3","H4","H5","H6","BLOCKQUOTE","PRE","CODE","HR","IMG","A","INPUT"]);
const NOTES_DROPPED_TAGS = new Set(["SCRIPT","STYLE","TEMPLATE","IFRAME","FRAME","FRAMESET","OBJECT","EMBED","APPLET","SVG","MATH","NOSCRIPT","TEXTAREA","SELECT","OPTION","BUTTON","FORM","LINK","META","BASE","TITLE","HEAD","VIDEO","AUDIO","SOURCE","TRACK","CANVAS","PORTAL"]);
const NOTES_ALLOWED_ATTRS = new Set(["class","style","contenteditable","aria-hidden","alt","title","loading","decoding","width","height","color","size","face","type","checked","href","src",
  "data-notes-image-id","data-notes-checkbox","data-notes-rhyme-marker","data-free-x","data-free-y"]);
const NOTES_SAFE_URL = /^(?:https?:|mailto:|blob:|data:image\/(?:png|jpe?g|gif|webp);|\/|\.{0,2}\/|#|[^:]*$)/i;
const NOTES_UNSAFE_STYLE = /url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|-moz-binding/i;

// Allowlist sanitizer for notes HTML (see parseInertHtml).
function sanitizeNotesHtml(html){
  const s = stripNotesRhymeMarkers(String(html || ""));
  if(!s.trim()) return "";
  const body = parseInertHtml(s);
  const clean = (node) => {
    for(const child of Array.from(node.childNodes)){
      if(child.nodeType === Node.COMMENT_NODE){ child.remove(); continue; }
      if(child.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = child.tagName.toUpperCase();
      if(NOTES_DROPPED_TAGS.has(tag) || (tag === "INPUT" && String(child.getAttribute("type") || "").toLowerCase() !== "checkbox")){
        child.remove();
        continue;
      }
      if(!NOTES_ALLOWED_TAGS.has(tag)){
        clean(child);
        child.replaceWith(...Array.from(child.childNodes)); // unknown wrapper: keep its text
        continue;
      }
      for(const attr of Array.from(child.attributes)){
        const name = attr.name.toLowerCase();
        const value = String(attr.value || "").trim();
        const ok = NOTES_ALLOWED_ATTRS.has(name)
          && !(name === "style" && NOTES_UNSAFE_STYLE.test(value))
          && !(name === "href" && (tag !== "A" || !NOTES_SAFE_URL.test(value)));
        if(!ok) child.removeAttribute(attr.name);
      }
      // Note photos get their src at runtime from local storage; keep only harmless sources.
      if(tag === "IMG" && child.hasAttribute("src") && !NOTES_SAFE_URL.test(String(child.getAttribute("src")).trim())) child.removeAttribute("src");
      clean(child);
    }
  };
  clean(body);
  return body.innerHTML;
}

function getNotesDoc(){
  return normalizeNotesHtml(sanitizeNotesHtml(state?.project?.notesDoc || ""));
}

function saveNotesDoc(opts={}){
  if(!state.project || !el.notesEditor) return false;

  const currentProjectId = String(state.project.id || "");
  const boundProjectId = String(state.notesEditorProjectId || "");

  // Hard project boundary: never allow stale hidden Notes DOM from one project
  // to be written into another project. This is the main cross-project leak fix.
  if(!boundProjectId || boundProjectId !== currentProjectId) return false;

  normalizeNotesExplicitColors(state.project.notesColor || state.notesDefaultColor || "#151515");
  syncProjectNotesImagesFromEditor();

  let newDoc = normalizeNotesHtml(sanitizeNotesHtml(serializeNotesEditorHtml()));
  const newHasNotes = notesDocHasMeaningfulContent(newDoc);
  const allowBlank = !!opts.allowBlank;
  const prevDoc = String(state.project.notesDoc || "");

  // Preserve real notes for non-user/background blank saves. A deliberate
  // editor mutation is allowed to clear the document completely.
  if(!allowBlank && !newHasNotes && notesDocHasMeaningfulContent(prevDoc)) return false;

  // Canonical empty state: don't keep harmless browser scaffolding such as
  // <div><br></div> after the user has deleted everything.
  if(!newHasNotes) newDoc = "";
  if(newDoc === prevDoc && state.project.notesColor) return false;

  const stamp = now();
  state.project.notesDoc = newDoc;
  state.project.notesUpdatedAt = stamp;
  state.project.notesClearedAt = newHasNotes ? 0 : stamp;
  if(!state.project.notesColor) state.project.notesColor = state.notesDefaultColor || "#151515";

  upsertProject(state.project);
  return true;
}

function persistActiveProjectState(opts={}){
  if(!state.project) return;

  const requestedSave = (opts && typeof opts.saveNotes === "boolean")
    ? opts.saveNotes
    : true;
  const editorOwnsCurrentProject = !!(
    state.notesOpen &&
    el.notesEditor &&
    String(state.notesEditorProjectId || "") === String(state.project.id || "")
  );

  if(requestedSave && editorOwnsCurrentProject) saveNotesDoc({ allowBlank:true });
  upsertProject(state.project);
}

function placeCaretAtEnd(node){
  try{
    const sel = window.getSelection?.();
    if(!sel || !node) return;
    const range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
    state.notesLastRange = range.cloneRange();
  }catch{}
}

function cacheNotesSelection(){
  try{
    if(!el.notesEditor) return;
    const sel = window.getSelection?.();
    if(!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    if(el.notesEditor.contains(range.commonAncestorContainer)){
      state.notesLastRange = range.cloneRange();
    }
  }catch{}
}

function syncNotesCaretMarker(){
  try{
    if(!state.notesOpen || !el.notesEditor) return;
    cacheNotesSelection();
  }catch{}
}

function refreshNotesRhymesFromCaret(){
  try{
    if(!state.notesOpen || !el.notesEditor) return;
    syncNotesCaretMarker();
    if(el.rhymeDock && el.rhymeDock.style.display === "block"){
      refreshRhymesFromActive();
    }
  }catch{}
}

function restoreNotesSelection(){
  try{
    if(!el.notesEditor) return false;
    el.notesEditor.focus({ preventScroll:true });
    const sel = window.getSelection?.();
    if(!sel) return false;
    if(state.notesLastRange){
      sel.removeAllRanges();
      sel.addRange(state.notesLastRange.cloneRange ? state.notesLastRange.cloneRange() : state.notesLastRange);
      return true;
    }
    placeCaretAtEnd(el.notesEditor);
    return true;
  }catch{
    return false;
  }
}

function normalizeExecCommandMarkup(){
  if(!el.notesEditor) return;
  const fonts = el.notesEditor.querySelectorAll('font[size]');
  const map = { '1':'10px', '2':'13px', '3':'16px', '4':'18px', '5':'24px', '6':'32px', '7':'48px' };
  fonts.forEach((font) => {
    const span = document.createElement('span');
    span.style.fontSize = map[font.getAttribute('size')] || '18px';
    span.innerHTML = font.innerHTML;
    font.replaceWith(span);
  });
}

function applyNotesFontSize(px){
  if(!el.notesEditor) return;
  restoreNotesSelection();
  const sel = window.getSelection?.();
  if(!sel || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);

  if(range.collapsed){
    document.execCommand('styleWithCSS', false, true);
    document.execCommand('fontSize', false, '4');
    normalizeExecCommandMarkup();
    const spans = el.notesEditor.querySelectorAll('span');
    const last = spans[spans.length - 1];
    if(last) last.style.fontSize = `${px}px`;
  }else{
    const span = document.createElement('span');
    span.style.fontSize = `${px}px`;
    try{
      range.surroundContents(span);
    }catch{
      const frag = range.extractContents();
      span.appendChild(frag);
      range.insertNode(span);
    }
    placeCaretAtEnd(span);
  }

  cacheNotesSelection();
  saveNotesDoc({ allowBlank:true });
  pushNotesHistorySnapshot();
}

function applyNotesColor(color){
  if(!el.notesEditor || !state.project) return;
  const use = color || "#151515";
  state.project.notesColor = use;
  state.notesDefaultColor = use;

  restoreNotesSelection();
  document.execCommand('styleWithCSS', false, true);
  document.execCommand('foreColor', false, use);

  // Keep picker/default in sync, but do not recolor the whole editor container.
  applyNotesEditorDefaults();
  cacheNotesSelection();
  saveNotesDoc({ allowBlank:true });
  pushNotesHistorySnapshot();
}

function execNotesCommand(cmd){
  restoreNotesSelection();
  document.execCommand(cmd, false, null);
  normalizeExecCommandMarkup();
  applyNotesEditorDefaults();
  cacheNotesSelection();
  saveNotesDoc({ allowBlank:true });
  pushNotesHistorySnapshot();
}

function renderNotesFromProject(){
  if(!el.notesEditor || !state.project) return;
  state.notesEditorProjectId = String(state.project.id || "");
  el.notesEditor.innerHTML = getNotesDoc();
  normalizeNotesTodoStructure();
  normalizeNotesExplicitColors(state?.project?.notesColor || state.notesDefaultColor || "#151515");
  clearNotesImageSelection();
  resolveNotesImageElementSources();
  applyNotesEditorDefaults();
}

function openNotesModal(){
  if(!el.notesModal || !el.notesEditor) return;
  state.notesOpen = true;
  renderNotesFromProject();
  resetNotesHistory(getNotesDoc());
  el.notesModal.classList.add('show');
  el.notesModal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  try{ toggleRhymeDock?.(false); }catch{}
  setTimeout(() => {
    applyNotesEditorDefaults();
    el.notesEditor.focus({ preventScroll:true });
    if(!getNotesDoc()) placeCaretAtEnd(el.notesEditor);
  }, 30);
}

function closeNotesModal(){
  if(!el.notesModal) return;
  clearNotesRhymeMarker();

  const ownsCurrentProject = !!(
    state.notesOpen &&
    el.notesEditor &&
    state.project &&
    String(state.notesEditorProjectId || "") === String(state.project.id || "")
  );
  if(ownsCurrentProject) saveNotesDoc({ allowBlank:true });

  state.notesOpen = false;
  el.notesModal.classList.remove('show');
  el.notesModal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  try{ toggleRhymeDock(false); }catch{}

  // Do not leave another project's Notes HTML sitting invisibly in the DOM.
  if(el.notesEditor) el.notesEditor.innerHTML = "";
  state.notesEditorProjectId = "";
  state.notesLastRange = null;
  clearNotesImageSelection();
}

/***********************
Modal scroll lock helpers
***********************/
let modalScrollLocks = 0;
let modalScrollTop = 0;
function lockBodyScroll(){
  modalScrollLocks += 1;
  if(modalScrollLocks < 1) modalScrollLocks = 1;
  if(modalScrollLocks !== 1) return;
  try{
    modalScrollTop = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${modalScrollTop}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
  }catch{}
}
function unlockBodyScroll(){
  modalScrollLocks = Math.max(0, modalScrollLocks - 1);
  if(modalScrollLocks !== 0) return;
  try{
    const top = parseInt(document.body.style.top || '0', 10) || 0;
    document.body.style.overflow = '';
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    document.body.style.width = '';
    const y = Math.abs(top) || modalScrollTop || 0;
    window.scrollTo(0, y);
  }catch{}
}
function forceBodyScrollUnlock(){
  modalScrollLocks = 0;
  try{
    const top = parseInt(document.body.style.top || '0', 10) || 0;
    document.body.style.overflow = '';
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    document.body.style.width = '';
    const y = Math.abs(top) || modalScrollTop || 0;
    window.scrollTo(0, y);
  }catch{}
}

function wireModalInnerScroller(root, scroller){
  if(!root || !scroller || scroller.dataset.modalScrollWired === '1') return;
  scroller.dataset.modalScrollWired = '1';

  const stopIfOutsideScroller = (e) => {
    if(e.target && e.target.closest && e.target.closest('.archiveList, .archiveAddList, .projectList, .archiveCard, .archiveMoveBox')) return;
    e.preventDefault();
  };

  if(root && root.dataset.modalRootScrollWired !== '1'){
    root.dataset.modalRootScrollWired = '1';
    root.addEventListener('touchmove', stopIfOutsideScroller, { passive:false });
  }

  let startY = 0;
  scroller.addEventListener('touchstart', (e) => {
    startY = Number(e.touches && e.touches[0] ? e.touches[0].clientY : 0);
  }, { passive:true });

  scroller.addEventListener('touchmove', (e) => {
    const touch = e.touches && e.touches[0];
    if(!touch) return;
    const dy = Number(touch.clientY || 0) - startY;
    const atTop = scroller.scrollTop <= 0;
    const maxTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const atBottom = scroller.scrollTop >= maxTop - 1;
    const canScroll = maxTop > 0;

    if(!canScroll || (atTop && dy > 0) || (atBottom && dy < 0)) e.preventDefault();
    e.stopPropagation();
  }, { passive:false });
}

/***********************
SECTION paging (swipe left/right)
+ Dynamic EXTRA pages
***********************/
const BASE_SECTION_ORDER = SECTIONS.slice(); // stable base, includes "Full" first

function ensurePageMeta(){
  if(!state.project) return;
  if(!Array.isArray(state.project.enabledSections)) state.project.enabledSections = [];
  if(!state.project.sectionTitles || typeof state.project.sectionTitles !== "object") state.project.sectionTitles = {};
  if(!Array.isArray(state.project.extraSections)) state.project.extraSections = []; // ✅ NEW
  if(!Array.isArray(state.project.deletedBaseSections)) state.project.deletedBaseSections = []; // ✅ NEW
}

// ✅ Full order = base order + extras appended (extras are project-specific)
function getAllSectionOrder(){
  ensurePageMeta();
  const extras = (state.project.extraSections || []).filter(Boolean);
  // Keep "Full" first, then base sections, then extras
  return [...BASE_SECTION_ORDER, ...extras.filter(x => x !== "Full" && !BASE_SECTION_ORDER.includes(x))];
}

function nextExtraSectionName(){
  ensurePageMeta();
  const used = new Set([...(state.project.extraSections || [])]);
  let n = 1;
  while(used.has(`EXTRA ${n}`)) n++;
  return `EXTRA ${n}`;
}

function _normTitleKey(t){
  return String(t||"").trim().toUpperCase().replace(/\s+/g," ");
}

// Create or reuse an EXTRA page for a heading title like "OUTRO" or "VERSE 4"
function getOrCreateExtraSectionForTitle(title){
  if(!state.project) return null;
  ensurePageMeta();

  const want = _normTitleKey(title);
  if(!want) return null;

  // 1) reuse existing extra with same stored title
  try{
    const titles = state.project.sectionTitles || {};
    for(const sec of (state.project.extraSections || [])){
      const v = titles[sec];
      if(v && _normTitleKey(v) === want) return sec;
    }
  }catch{}

  // 2) create a new extra
  const sec = nextExtraSectionName();
  if(!state.project.sections) state.project.sections = {};
  if(!Array.isArray(state.project.sections[sec])) state.project.sections[sec] = [newLine()];
  if(!state.project.extraSections.includes(sec)) state.project.extraSections.push(sec);
  if(!state.project.sectionTitles) state.project.sectionTitles = {};
  state.project.sectionTitles[sec] = String(title||"").trim();

  // show it (even if currently blank) - but it will have content soon
  if(!state.project.enabledSections.includes(sec)) state.project.enabledSections.push(sec);

  return sec;
}



function createExtraSection(opts={}){
  if(!state.project) return null;
  ensurePageMeta();

  // default behavior: if the user adds a page via +, it should appear immediately.
  // But when extras are created implicitly during parsing, we can keep them hidden
  // unless they end up with content.
  const shouldEnable = (typeof opts.enable === "boolean") ? opts.enable : true;

  const sec = nextExtraSectionName();

  if(!state.project.sections) state.project.sections = {};
  if(!Array.isArray(state.project.sections[sec])) state.project.sections[sec] = [newLine()];

  // Visible even if blank (because user added it)
  if(shouldEnable && !state.project.enabledSections.includes(sec)) state.project.enabledSections.push(sec);

  // Persist the page in the project’s dynamic list
  if(!state.project.extraSections.includes(sec)) state.project.extraSections.push(sec);

  return sec;
}

function lineHasAnyContent(line){
  if(!line) return false;
  const lyr = String(line.lyrics || "").trim();
  const notes = Array.isArray(line.notes) ? line.notes.join("").trim() : "";
  const beats = Array.isArray(line.beats) ? line.beats.join("").trim() : "";
  return !!(lyr || notes || beats);
}

function sectionHasAnyContent(sec){
  if(!state.project) return false;
  const arr = (state.project.sections && state.project.sections[sec]) ? state.project.sections[sec] : [];
  for(const line of arr){
    if(lineHasAnyContent(line)) return true;
  }
  return false;
}

function isSectionVisible(sec){
  if(sec === "Full") return true;
  ensurePageMeta();
  if(sectionHasAnyContent(sec)) return true;              // appears when content exists
  return state.project.enabledSections.includes(sec);     // or when user added via +
}

function getVisibleSectionPages(){
  ensurePageMeta();
  const pages = ["Full"];
  for(const sec of getAllSectionOrder()){
    if(sec === "Full") continue;
    if(isSectionVisible(sec)) pages.push(sec);
  }
  return pages.length ? pages : ["Full"];
}

function findNextSectionToEnable(fromSec){
  // ✅ Sequential add (NO wrap):
  // - Adds the NEXT hidden base page AFTER fromSec (in base order)
  // - If that next base page was manually deleted (and still has no content),
  //   create an EXTRA page instead.
  // - If there is no remaining hidden base page ahead, create an EXTRA page.

  const base = BASE_SECTION_ORDER.filter(s => s !== "Full");
  const curIdx = Math.max(0, base.indexOf(fromSec));

  for(let i = curIdx + 1; i < base.length; i++){
    const sec = base[i];

    // already visible? keep looking forward
    if(isSectionVisible(sec)) continue;

    const deleted = (state.project?.deletedBaseSections || []).includes(sec);
    if(deleted && !sectionHasAnyContent(sec)){
      return "__CREATE_EXTRA__";
    }
    return sec;
  }

  return "__CREATE_EXTRA__";
}


function enableSection(sec){
  if(!state.project) return;
  ensurePageMeta();
  if(!sec || sec === "Full") return;

  // allow base pages and extras
  const isBase = BASE_SECTION_ORDER.includes(sec);
  const isExtra = (state.project.extraSections || []).includes(sec);

  if(!isBase && !isExtra) return;

  // ✅ Don't resurrect a manually-deleted BASE page via "+" unless it has content.
  if(isBase){
    const deleted = (state.project.deletedBaseSections || []).includes(sec);
    if(deleted && !sectionHasAnyContent(sec)) return;
  }

  if(!state.project.sections) state.project.sections = {};
  if(!Array.isArray(state.project.sections[sec])) state.project.sections[sec] = [newLine()];
  if(!state.project.enabledSections.includes(sec)) state.project.enabledSections.push(sec);
}
function deleteSectionPage(sec){
  if(!state.project) return;
  ensurePageMeta();
  if(!sec || sec === "Full") return;

  const isBase = BASE_SECTION_ORDER.includes(sec);

  // clear its cards
  if(!state.project.sections) state.project.sections = {};
  state.project.sections[sec] = [newLine()];

  // remove title
  try{ delete state.project.sectionTitles[sec]; }catch{}

  if(isBase){
  // Mark base page as deleted so it doesn't regenerate
  if(!state.project.deletedBaseSections.includes(sec)){
    state.project.deletedBaseSections.push(sec);
  }

  // Remove from visible pages
  state.project.enabledSections =
    state.project.enabledSections.filter(s => s !== sec);

} else if(isExtra){

  // Remove extra page completely
  state.project.extraSections =
    state.project.extraSections.filter(s => s !== sec);

  state.project.enabledSections =
    state.project.enabledSections.filter(s => s !== sec);
  }

  // EXTRA pages: remove the page itself
  state.project.enabledSections = (state.project.enabledSections || []).filter(x => x !== sec);
  state.project.extraSections = (state.project.extraSections || []).filter(x => x !== sec);
}




function isEditableEl(target){
  if(!target) return false;
  const tag = (target.tagName || "").toUpperCase();
  if(tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON") return true;
  if(target.isContentEditable) return true;
  return false;
}

function goToSection(sec){
  if(!sec || sec === state.currentSection) return;
  // ✅ close rhyme dock when changing pages
  try{ if(typeof toggleRhymeDock==='function') toggleRhymeDock(false); }catch{}
  // prevent landing on a hidden/unused page
  if(sec !== "Full" && !isSectionVisible(sec)) sec = "Full";

  state.currentSection = sec;
  state.playCardIndex = null;
  state.lastAutoBar = -1;

  renderTabs();
  renderSheet();
  clearTick();
  applyTick();

  lastActiveCardEl = null;
  lastLyricsTextarea = null;
  refreshRhymesFromActive();
  refreshDisplayedNoteCells();

scrollToTopOfSheet();
}

function nextSection(){
  const pages = getVisibleSectionPages();
  const i = pages.indexOf(state.currentSection);
  const next = pages[(i + 1) % pages.length];
  goToSection(next);
}

function prevSection(){
  const pages = getVisibleSectionPages();
  const i = pages.indexOf(state.currentSection);
  const prev = pages[(i - 1 + pages.length) % pages.length];
  goToSection(prev);
}

/***********************
Swipe detection (horizontal)
***********************/
function installSectionSwipe(){
  let sx=0, sy=0, t0=0, tracking=false, locked=false;
  let lastFire = 0;
  let startedOnEditable = false;

  const MIN_X = 60;
  const MAX_MS = 800;
  const DOMINANCE = 1.35;

  function onStart(e){
    // ✅ Allow page-swipe even when rhyme dock is open.
    // If the swipe starts on the rhyme chips scroller, let it scroll instead of page-switching.
    if(el.rhymeDock && el.rhymeDock.style.display === "block"){
      const target0 = e.target;
      if(target0 && target0.closest && (target0.closest("#rhymeWords") || target0.closest(".rhymeWords"))){
        return;
      }
    }

    const pt = (e.touches && e.touches[0]) ? e.touches[0] : e;
    const target = e.target;

    // don’t page-switch when starting inside the panel
    if(target && target.closest && target.closest("#panelBody")) return;

    // ✅ Allow starting a swipe on textboxes (lyrics/beat/note inputs).
    // We only "take over" if the gesture is clearly horizontal.
    startedOnEditable = !!isEditableEl(target);

    sx = pt.clientX; sy = pt.clientY; t0 = performance.now();
    tracking = true;
    locked = false;
  }

  function onMove(e){
    if(!tracking) return;
    const pt = (e.touches && e.touches[0]) ? e.touches[0] : e;

    const dx = pt.clientX - sx;
    const dy = pt.clientY - sy;

    if(!locked){
      if(Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * DOMINANCE){
        locked = true;
      }else if(Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)){
        tracking = false;
        return;
      }
    }

    // If the user started on a textarea/input and the gesture is locked horizontal,
    // prevent the element from capturing the touch (so the page swipe works everywhere).
    if(locked && startedOnEditable){
      try{ e.preventDefault(); }catch{}
    }
  }

  function onEnd(e){
    if(!tracking) return;
    tracking = false;

    const pt = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0] : e;
    const dx = pt.clientX - sx;
    const dy = pt.clientY - sy;
    const dt = performance.now() - t0;

    if(dt > MAX_MS) return;
    if(Math.abs(dx) < MIN_X) return;
    if(Math.abs(dx) < Math.abs(dy) * DOMINANCE) return;

    const nowMs = performance.now();
    if(nowMs - lastFire < 250) return;
    lastFire = nowMs;

    if(dx < 0) nextSection();
    else prevSection();
  }

  // ✅ Bind swipe to the LOWER panel so it feels consistent.
  // (Fallback to document if the element isn't present.)
  const root = el.sheetBody || document;

  root.addEventListener("touchstart", onStart, { passive:true });
  // passive:false so we can preventDefault when a horizontal swipe starts on textboxes
  root.addEventListener("touchmove", onMove, { passive:false });
  root.addEventListener("touchend", onEnd, { passive:true });

  root.addEventListener("pointerdown", onStart, { passive:true });
  root.addEventListener("pointermove", onMove, { passive:true });
  root.addEventListener("pointerup", onEnd, { passive:true });

  // Desktop arrow keys (when not typing)
  document.addEventListener("keydown", (e)=>{
    if(isEditableEl(document.activeElement)) return;
    if(e.key === "ArrowLeft") prevSection();
    if(e.key === "ArrowRight") nextSection();
  });
}

/***********************
Wiring
***********************/
function wire(){
  // Guard: if any required element is missing in index.html, don't hard-crash the whole app.
  if(el.togglePanelBtn && el.panelBody){
    restorePanelHiddenState();
    el.togglePanelBtn.addEventListener("click", () => {
      const hidden = !el.panelBody.classList.contains("hidden");
      setPanelHidden(hidden);
    });
  }

  // ✅ AutoSplit is always ON (manual "/" overrides per-line)
  // If the old button still exists in HTML, hide it.
  const oldAuto = $("autoSplitBtn");
  if(oldAuto) oldAuto.style.display = "none";

  if(el.undoBtn) el.undoBtn.addEventListener("click", () => undo());
  if(el.redoBtn) el.redoBtn.addEventListener("click", () => redo());

  if(el.saveBtn) el.saveBtn.addEventListener("click", () => {
    if(!state.project) return;
    // Save now (not after the usual short delay); a storage failure shows the banner.
    persistActiveProjectState({ saveNotes:true });
    flushLibrary();
    updateUndoRedoUI();

    try{
      el.saveBtn.classList.add("savedFlash");
      setTimeout(()=> el.saveBtn && el.saveBtn.classList.remove("savedFlash"), 220);
    }catch{}
  });
  // ✅ create the CAPO/STEP pill + force inline wrap
  ensureCapoStepToggle();
  if(el.keyOutput && !el.keyOutput.dataset.linkKeyWired){
    el.keyOutput.dataset.linkKeyWired='1';
    el.keyOutput.addEventListener('change',()=>{if(!state.project?.linkedCrpProjectId)return;const v=String(el.keyOutput.value||'').trim();state.project.crpKey=v;upsertProject(state.project);window.CRP_SRP_syncMetaToCrp?.();});
    el.keyOutput.addEventListener('keydown',(e)=>{if(e.key==='Enter'){e.preventDefault();el.keyOutput.blur();}});
  }
  injectHeaderControlTightStyle();
  // ✅ CAPTURE commit: prevents any other blur/change handlers from snapping .5 to int
if(el.capoInput){
  // v2.5.4: CAPO/STEP is one authoritative editor. Older SRP builds accumulated several
  // legacy input/change/blur handlers; some of those always treated this field as CAPO,
  // so STEP edits could be converted to an integer capo or overwritten before the CRP sync ran.
  // Capture-phase handlers below own this control and stop those legacy handlers completely.
  const previewCapoStep_CAPTURE = (e) => {
    e.stopImmediatePropagation();
    const mode = (state.transposeMode === "step") ? "step" : "capo";
    const raw = parseFloat(el.capoInput.value);
    if(!Number.isFinite(raw)) return; // allow an empty/intermediate mobile editing buffer
    if(mode === "capo"){
      state.capo = clamp(raw, 0, 12);
      if(state.project) state.project.capo = state.capo;
    }else{
      // CRP/BD octave range is -2..+3, so SRP STEP must represent that exact same value.
      state.steps = clamp(raw, -2, 3);
      if(state.project){ state.project.steps = state.steps; state.project.linkedOctave = state.steps; }
    }
    refreshDisplayedNoteCells();
    updateKeyFromAllNotes();
    if(state.currentSection === "Full"){ try{ renderSheet(); }catch{} }
  };

  const commitCapoStep_CAPTURE = (e) => {
    e.stopImmediatePropagation();
    const mode = (state.transposeMode === "step") ? "step" : "capo";
    let v = parseFloat(el.capoInput.value);
    if(!Number.isFinite(v)) v = 0;

    if(mode === "capo"){
      v = clamp(Math.round(v), 0, 12);
      state.capo = v;
      if(state.project) state.project.capo = v;
      el.capoInput.value = String(v);
    }else{
      // One CRP octave step == one SRP STEP. Keep the same integer range as CRP/BD.
      v = clamp(Math.round(v), -2, 3);
      state.steps = v;
      if(state.project){ state.project.steps = v; state.project.linkedOctave = v; }
      el.capoInput.value = String(v);
    }

    if(state.project){
      state.project.transposeMode = mode;
      upsertProject(state.project);
    }

    ensureCapoStepToggle();
    refreshDisplayedNoteCells();
    updateKeyFromAllNotes();
    if(state.currentSection === "Full"){ try{ renderSheet(); }catch{} }

    // Commit once, after editing is complete, to the same hard sync bus used by CRP + BD.
    window.CRP_SRP_syncMetaToCrp?.();
  };

  el.capoInput.addEventListener("input", previewCapoStep_CAPTURE, true);
  el.capoInput.addEventListener("change", commitCapoStep_CAPTURE, true);
  el.capoInput.addEventListener("blur", commitCapoStep_CAPTURE, true);
}
// ===== CAPO / STEP input (mode-aware, supports .5 in STEP) =====

function commitCapoOrStepFromInput(){
  const mode = state.transposeMode || "capo";
  const raw = parseFloat(el.capoInput.value);
  let v = Number.isFinite(raw) ? raw : 0;

  if(mode === "capo"){
    v = clamp(Math.round(v), 0, 12);
    state.capo = v;
    if(state.project) state.project.capo = v;
    el.capoInput.step = "1";
    el.capoInput.inputMode = "numeric";
    el.capoInput.value = String(v);
  }else{
    v = clamp(roundToHalf(v), -24, 24);
    state.steps = v;
    if(state.project) state.project.steps = v;
    el.capoInput.step = "0.5";
    el.capoInput.inputMode = "decimal";
    el.capoInput.value = String(v);
  }

  if(state.project) upsertProject(state.project);
  refreshDisplayedNoteCells();
  updateKeyFromAllNotes();
  ensureCapoStepToggle(); // ✅ re-paint label CAPO/STEP every commit
  if(state.currentSection === "Full"){
    try{ renderSheet(); }catch{}
  }
}
if(el.capoInput){
  el.capoInput.addEventListener("keydown", (e) => {
    if(e.key === "Enter"){
      e.preventDefault();
      e.stopPropagation();
      el.capoInput.blur();
    }
  });

  el.capoInput.addEventListener("input", () => {
    const mode = state.transposeMode || "capo";
    const raw = parseFloat(el.capoInput.value);
    const v = Number.isFinite(raw) ? raw : 0;

    editProject("transposeAmount", () => {
      if(mode === "capo"){
        state.capo = clamp(v, 0, 12);
        if(state.project) state.project.capo = state.capo;
      }else{
        state.steps = clamp(v, -24, 24);
        if(state.project) state.project.steps = state.steps;
      }
    });

    refreshDisplayedNoteCells();
    updateKeyFromAllNotes();
    if(state.currentSection === "Full"){
      try{ renderSheet(); }catch{}
    }
    // Linked CRP/BD hears about the value once editing is finished (change/blur/Enter).
    if(state.project) upsertProject(state.project);
  });

  el.capoInput.addEventListener("change", () => {
    editProject("capoOrStep", () => commitCapoOrStepFromInput());
  });

  el.capoInput.addEventListener("blur", () => {
    editProject("capoOrStep", () => commitCapoOrStepFromInput());
  });
}
  // Keyboard shortcuts (don’t trigger while typing in inputs/textareas)
  document.addEventListener("keydown", (e) => {
    const a = document.activeElement;
    const tag = (a && a.tagName) ? a.tagName.toUpperCase() : "";
    const typing = (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || (a && a.isContentEditable));
    if(typing) return;

    const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform);
    const mod = isMac ? e.metaKey : e.ctrlKey;

    if(!mod) return;

    const k = (e.key || "").toLowerCase();

    // Undo: Ctrl/Cmd+Z
    if(k === "z" && !e.shiftKey){
      e.preventDefault();
      undo();
      return;
    }

    // Redo: Ctrl/Cmd+Y OR Ctrl/Cmd+Shift+Z
    if(k === "y" || (k === "z" && e.shiftKey)){
      e.preventDefault();
      redo();
      return;
    }
  }, { capture:true });


  if(el.exportBtn){
    el.exportBtn.addEventListener("click", (e)=>{ try{ e.preventDefault(); e.stopPropagation(); }catch{} openExportOptions(); });
  }

  if(el.notesBtn) el.notesBtn.addEventListener("click", () => {
    if(state.notesOpen) closeNotesModal();
    else openNotesModal();
  });

  if(el.notesCloseBtn) el.notesCloseBtn.addEventListener("click", closeNotesModal);

  if(el.notesEditor){
    ["keyup","mouseup","touchend","focus","click","keydown","beforeinput"].forEach(evt => {
      el.notesEditor.addEventListener(evt, () => {
        syncNotesCaretMarker();
      });
    });

    el.notesEditor.addEventListener("click", (e) => {
      const box = e.target?.closest?.(`.${NOTES_TODO_BOX_CLASS}`);
      if(box){
        e.preventDefault();
        e.stopPropagation();
        const line = findNotesTodoLine(box);
        if(line){
          toggleNotesTodoLine(line);
          const text = ensureNotesTodoText(line);
          setCaretAtEndOfNode(text);
        }
        return;
      }
      const imageDeleteBtn = e.target?.closest?.('.notesImageDeleteBtn');
      if(imageDeleteBtn){
        e.preventDefault();
        e.stopPropagation();
        const block = imageDeleteBtn.closest('.notesImageBlock');
        if(block){
          selectNotesImageBlockById(block.getAttribute('data-notes-image-id'));
          removeSelectedNotesImageBlock();
        }
        return;
      }
      const imageCropBtn = e.target?.closest?.('.notesImageCropBtn');
      if(imageCropBtn){
        e.preventDefault();
        e.stopPropagation();
        const block = imageCropBtn.closest('.notesImageBlock');
        if(block){
          const imageId = block.getAttribute('data-notes-image-id');
          selectNotesImageBlockById(imageId);
          openNotesCropForImage(imageId).catch(err => console.error(err));
        }
        return;
      }
      const imageUpBtn = e.target?.closest?.('.notesImageMoveUpBtn');
      if(imageUpBtn){
        e.preventDefault();
        e.stopPropagation();
        const block = imageUpBtn.closest('.notesImageBlock');
        if(block){
          selectNotesImageBlockById(block.getAttribute('data-notes-image-id'));
          moveNotesImageBlockBy(block.getAttribute('data-notes-image-id'), -1);
        }
        return;
      }
      const imageDownBtn = e.target?.closest?.('.notesImageMoveDownBtn');
      if(imageDownBtn){
        e.preventDefault();
        e.stopPropagation();
        const block = imageDownBtn.closest('.notesImageBlock');
        if(block){
          selectNotesImageBlockById(block.getAttribute('data-notes-image-id'));
          moveNotesImageBlockBy(block.getAttribute('data-notes-image-id'), 1);
        }
        return;
      }
      const imageBlock = e.target?.closest?.('.notesImageBlock');
      if(imageBlock){
        e.preventDefault();
        e.stopPropagation();
        selectNotesImageBlockById(imageBlock.getAttribute('data-notes-image-id'));
        cacheNotesSelection();
        return;
      }
      clearNotesImageSelection();
    });

    el.notesEditor.addEventListener('pointerdown', (e) => {
      const resizeHandle = e.target?.closest?.('.notesImageResizeHandle');
      if(resizeHandle){
        const block = resizeHandle.closest('.notesImageBlock');
        if(block){
          e.preventDefault();
          e.stopPropagation();
          selectNotesImageBlockById(block.getAttribute('data-notes-image-id'));
          startNotesImageResize(block, e);
        }
        return;
      }
      const moveBtn = e.target?.closest?.('.notesImageDeleteBtn, .notesImageCropBtn');
      if(moveBtn) return;
      const imageBlock = e.target?.closest?.('.notesImageBlock');
      if(imageBlock){
        e.preventDefault();
        e.stopPropagation();
        try{
          const active = document.activeElement;
          if(active && typeof active.blur === 'function') active.blur();
          el?.notesEditor?.blur?.();
        }catch{}
        selectNotesImageBlockById(imageBlock.getAttribute('data-notes-image-id'));
        startNotesImageDrag(imageBlock, e);
      }
    });

    el.notesEditor.addEventListener('pointermove', (e) => {
      if(state.notesImageResize?.block){
        e.preventDefault();
        moveNotesImageResize(e);
        return;
      }
      if(state.notesImageDrag?.block){
        moveNotesImageDrag(e);
      }
    });

    const stopNotesImagePointerWork = () => {
      if(state.notesImageResize?.block) stopNotesImageResize(true);
      if(state.notesImageDrag?.block) stopNotesImageDrag();
    };
    el.notesEditor.addEventListener('pointerup', stopNotesImagePointerWork);
    el.notesEditor.addEventListener('pointercancel', stopNotesImagePointerWork);
    el.notesEditor.addEventListener('lostpointercapture', stopNotesImagePointerWork);

    el.notesEditor.addEventListener("keydown", async (e) => {
      if((e.key === "Backspace" || e.key === "Delete") && state.notesSelectedImageId){
        e.preventDefault();
        e.stopPropagation();
        await removeSelectedNotesImageBlock();
        return;
      }
      const line = findNotesTodoLine(e.target) || findNotesTodoLine(window.getSelection?.()?.anchorNode);
      if(!line) return;

      if(e.key === "Enter"){
        e.preventDefault();
        e.stopPropagation();
        const text = ensureNotesTodoText(line);
        const value = notesTodoTextValue(line);

        if(value){
          const next = insertNotesTodoLineAfter(line, "<br>");
          const nextText = ensureNotesTodoText(next);
          setCaretAtStartOfNode(nextText);
        }else{
          const plain = convertNotesTodoLineToPlain(line);
          setCaretAtStartOfNode(plain);
        }
        saveNotesDoc({ allowBlank:true });
        pushNotesHistorySnapshot();
        return;
      }

      if(e.key === "Backspace"){
        const text = ensureNotesTodoText(line);
        const value = notesTodoTextValue(line);
        const atStart = isSelectionAtStartOfNode(text);
        if(!value || atStart){
          e.preventDefault();
          e.stopPropagation();
          const plain = convertNotesTodoLineToPlain(line);
          setCaretAtStartOfNode(plain);
          saveNotesDoc({ allowBlank:true });
          pushNotesHistorySnapshot();
          return;
        }
      }
    });

    el.notesEditor.addEventListener("input", () => {
      clearNotesImageSelection();
      normalizeNotesTodoStructure();
      // Keep the picker/default synced without repainting older text.
      applyNotesEditorDefaults();
      refreshNotesRhymesFromCaret();
      saveNotesDoc({ allowBlank:true });
      pushNotesHistorySnapshot();
    });
    el.notesEditor.addEventListener("keyup", refreshNotesRhymesFromCaret);
    el.notesEditor.addEventListener("click", refreshNotesRhymesFromCaret);
    el.notesEditor.addEventListener("touchend", refreshNotesRhymesFromCaret, { passive:true });
    el.notesEditor.addEventListener("blur", () => {
      cacheNotesSelection();
      if(state.notesOpen) saveNotesDoc({ allowBlank:true });
    });
  }

  const flushNotesPersistence = () => {
    if(state.project && state.notesOpen && el.notesEditor && String(state.notesEditorProjectId || "") === String(state.project.id || "")){
      saveNotesDoc({ allowBlank:true });
    }
    flushLibrary();
  };
  window.addEventListener("beforeunload", flushNotesPersistence);
  window.addEventListener("pagehide", flushNotesPersistence);
  document.addEventListener("visibilitychange", () => {
    if(document.visibilityState === "hidden") flushNotesPersistence();
  });

  if(el.notesUndoBtn) el.notesUndoBtn.addEventListener("click", notesUndo);
  if(el.notesRedoBtn) el.notesRedoBtn.addEventListener("click", notesRedo);

  if(el.notesToolbar){
    el.notesToolbar.querySelectorAll("[data-cmd]").forEach(btn => {
      btn.addEventListener("click", () => execNotesCommand(btn.getAttribute("data-cmd")));
    });
  }

  if(el.notesFontSize){
    el.notesFontSize.addEventListener("change", () => applyNotesFontSize(parseInt(el.notesFontSize.value, 10) || 18));
  }

  if(el.notesTextColor){
    el.notesTextColor.addEventListener("input", () => applyNotesColor(el.notesTextColor.value || "#151515"));
  }

  if(el.notesChecklistBtn){
    el.notesChecklistBtn.addEventListener("click", () => insertChecklistIntoNotes());
  }

  if(el.notesAttachBtn){
    el.notesAttachBtn.addEventListener("click", () => {
      restoreNotesSelection();
      el.notesImageInput?.click();
    });
  }

  if(el.notesImageInput){
    el.notesImageInput.addEventListener("change", async () => {
      const files = Array.from(el.notesImageInput.files || []).filter((file) => /^image\//i.test(String(file.type || '')));
      for(const file of files){
        try{ await insertNotesImageFromFile(file); }catch(err){ console.error(err); }
      }
      el.notesImageInput.value = '';
    });
  }

  document.addEventListener("selectionchange", () => {
    if(state.notesOpen) refreshNotesRhymesFromCaret();
  });

  function restartClockIfRunning(){
    if(shouldClockRun()){
      startBeatClock();
    }
  }

  // ===== BPM =====
  function commitBpm(){
    if(!el.bpmInput) return;
    let n = parseInt(el.bpmInput.value, 10);
    if(!Number.isFinite(n)) n = state.bpm || 95;
    n = clamp(n, 40, 240);

    state.bpm = n;
    el.bpmInput.value = String(n);

    if(state.project){
      state.project.bpm = n;
      upsertProject(state.project);
    }

    if(state.drumsOn) startDrums();
    restartClockIfRunning();
    window.CRP_SRP_syncMetaToCrp?.();
  }

  if(el.bpmInput) el.bpmInput.addEventListener("input", () => {
    const raw = el.bpmInput.value;
    if(raw === "") return;

    const n = parseInt(raw, 10);
    if(Number.isFinite(n) && n >= 40 && n <= 240){
      state.bpm = n;
      if(state.project){
        state.project.bpm = n;
        upsertProject(state.project);
      }
      // Keep the live SRP preview responsive, but do NOT publish linked metadata while
      // the user is still typing. The final value is committed on change/blur/Enter.
      if(state.drumsOn) startDrums();
      restartClockIfRunning();
    }
  });

  
  const cloudSyncBtn = document.getElementById("cloudSyncBtn");
  if(cloudSyncBtn){
    cloudSyncBtn.addEventListener("click", async () => {
      await initCloudSync();
      openAuthModal();
    });
  }

if(el.bpmInput){
    el.bpmInput.addEventListener("change", commitBpm);
    el.bpmInput.addEventListener("blur", commitBpm);
  }

  // ===== CAPO / STEP =====
  // One commit path for both modes. The old handler always wrote CAPO, even while STEP was active.
  function commitCapo(){
    if(!el.capoInput) return;
    commitCapoStepFromInput();
    window.CRP_SRP_syncMetaToCrp?.();
  }

 if(el.capoInput) el.capoInput.addEventListener("input", () => {
   
  const mode = state.transposeMode || "capo";
   
 const raw = parseFloat(el.capoInput.value);
const v = Number.isFinite(raw) ? raw : 0; 

  editProject("transposeAmount", () => {
    if(mode === "capo"){
      state.capo = clamp(v, 0, 12);
      if(state.project) state.project.capo = state.capo;
    }else{
      state.steps = clamp(v, -24, 24);
      if(state.project) state.project.steps = state.steps;
    }
  });

  refreshDisplayedNoteCells();
  updateKeyFromAllNotes();
}); 

  if(el.capoInput){
    el.capoInput.addEventListener("change", commitCapo);
    el.capoInput.addEventListener("blur", commitCapo);
  }

  function handleInstrument(which){
    ensureCtx();
    if(state.instrument === which && state.instrumentOn){
      stopInstrument();
    }else{
      state.instrument = which;
      startInstrument();
    }
    renderInstrumentUI();
  }

  function commitInstrumentSelect(value){
    const which = String(value || "off");
    if(which === "off"){
      stopInstrument();
    }else{
      ensureCtx();
      state.instrument = which;
      startInstrument();
    }
    renderInstrumentUI();
  }

  if(el.instrumentSelect) el.instrumentSelect.addEventListener("change", () => commitInstrumentSelect(el.instrumentSelect.value));
  if(el.mInstrumentSelect) el.mInstrumentSelect.addEventListener("change", () => commitInstrumentSelect(el.mInstrumentSelect.value));

  function commitNoteLenSelect(value){
    state.noteLenMode = (["half","eighth","bar"].includes(String(value || ""))) ? String(value) : "half";
    renderNoteLenUI();
  }

  if(el.noteLenSelect) el.noteLenSelect.addEventListener("change", () => commitNoteLenSelect(el.noteLenSelect.value));
  if(el.mNoteLenSelect) el.mNoteLenSelect.addEventListener("change", () => commitNoteLenSelect(el.mNoteLenSelect.value));

  function handleDrums(which){
    ensureCtx();
    if(state.drumStyle === which && state.drumsOn){
      stopDrums();
    }else{
      state.drumStyle = which;
      startDrums();
    }
    renderDrumUI();
  }

  function commitDrumSelect(value){
    const which = String(value || "off");
    if(which === "off"){
      stopDrums();
    }else{
      ensureCtx();
      state.drumStyle = which;
      startDrums();
    }
    renderDrumUI();
  }

  if(el.drumSelect) el.drumSelect.addEventListener("change", () => commitDrumSelect(el.drumSelect.value));
  if(el.mDrumSelect) el.mDrumSelect.addEventListener("change", () => commitDrumSelect(el.mDrumSelect.value));

  if(el.autoPlayBtn) el.autoPlayBtn.addEventListener("click", handleAutoScrollPrimaryAction);
  if(el.autoStopBtn) el.autoStopBtn.addEventListener("click", () => setAutoScroll(false));
  if(el.mScrollBtn) el.mScrollBtn.addEventListener("click", handleAutoScrollPrimaryAction);
  if(el.mAutoStopBtn) el.mAutoStopBtn.addEventListener("click", () => setAutoScroll(false));
  // The header buttons are rebuilt by renderSheetTitleBar(), so refresh them after a floating-button tap.
  const refreshSheetHeader = () => setTimeout(() => { try{ renderSheetTitleBar(); }catch{} }, 0);
  if(el.srpFloatAutoBtn) el.srpFloatAutoBtn.addEventListener("click", (e) => { e.preventDefault(); handleAutoScrollPrimaryAction(); refreshSheetHeader(); });
  if(el.srpFloatAutoStop) el.srpFloatAutoStop.addEventListener("click", (e) => { e.preventDefault(); setAutoScroll(false); refreshSheetHeader(); });
  updateAutoScrollButtons();

  if(el.recordBtn) el.recordBtn.addEventListener("click", toggleRecording);
  if(el.mRecordBtn) el.mRecordBtn.addEventListener("click", toggleRecording);

  if(el.sortSelect) el.sortSelect.addEventListener("change", () => {
    saveProjectSort(el.sortSelect.value);
    renderProjectsDropdown();
  });
  if(el.projectSortSelect) el.projectSortSelect.addEventListener("change", () => {
    saveProjectSort(el.projectSortSelect.value);
    renderProjectsDropdown();
    renderProjectModal();
  });
  if(el.projectPickerBtn) el.projectPickerBtn.addEventListener("click", openProjectModal);
  if(el.projectCloseBtn) el.projectCloseBtn.addEventListener("click", closeProjectModal);
  if(el.projectModal) el.projectModal.addEventListener("click", (e) => {
    if(e.target === el.projectModal) closeProjectModal();
  });
  if(el.projectSelect) el.projectSelect.addEventListener("change", () => loadProjectById(el.projectSelect.value));

  if(el.archiveBtn) el.archiveBtn.addEventListener("click", openArchiveModal);
  if(el.archiveCloseBtn) el.archiveCloseBtn.addEventListener("click", closeArchiveModal);
  if(el.archiveModal) el.archiveModal.addEventListener("click", (e) => {
    if(e.target === el.archiveModal) closeArchiveModal();
  });
  if(el.archiveSortSelect) el.archiveSortSelect.addEventListener("change", () => {
    saveArchiveSort(el.archiveSortSelect.value);
    renderArchiveModal();
  });
  if(el.archiveAddBtn) el.archiveAddBtn.addEventListener("click", () => setArchiveAddPanel(!archiveUi.addOpen));
  if(el.archiveMoveCancelBtn) el.archiveMoveCancelBtn.addEventListener("click", closeArchiveMoveModal);
  if(el.archiveMoveModal) el.archiveMoveModal.addEventListener("click", (e) => {
    if(e.target === el.archiveMoveModal) closeArchiveMoveModal();
  });
  if(el.archiveMoveConfirmBtn) el.archiveMoveConfirmBtn.addEventListener("click", () => {
    if(archiveUi.moveProjectId) moveProjectToProjects(archiveUi.moveProjectId);
  });

  wireModalInnerScroller(el.projectModal, el.projectList);
  wireModalInnerScroller(el.archiveModal, el.archiveList);
  wireModalInnerScroller(el.archiveModal, el.archiveAddList);
  wireModalInnerScroller(el.archiveMoveModal, el.archiveMoveModal?.querySelector('.archiveMoveBox'));

  window.addEventListener('pagehide', forceBodyScrollUnlock);

  if(el.newProjectBtn) el.newProjectBtn.addEventListener("click", () => {
    persistActiveProjectState();
    const name = prompt("New project name:", "New Song");
    if(name === null) return;
    const p = defaultProject(name.trim() || "New Song");
    closeNotesModal?.();
    upsertProject(p, { bump:false, select:true });
    state.project = p;
    state.currentSection = "Full";
    resetProjectHistory();
    applyProjectSettingsToUI();
    renderAll();
    notifyLinkedProjectChanged();
  });

  if(el.renameProjectBtn) el.renameProjectBtn.addEventListener("click", () => {
    persistActiveProjectState();
    if(!state.project) return;
    const name = prompt("Project name:", state.project.name || "");
    if(name === null) return;
    state.project.name = name.trim() || "Untitled";
    upsertProject(state.project);
    renderProjectsDropdown();
    renderArchiveModal();
  });

  if(el.deleteProjectBtn) el.deleteProjectBtn.addEventListener("click", () => {
    if(!state.project) return;
    if(!confirm(`Delete project "${state.project.name}"?`)) return;

    // Close Notes first so its autosave cannot immediately re-create
    // the project we are trying to delete.
    closeNotesModal?.();

    deleteProjectById(state.project.id);
    state.project = getCurrentProject();
    state.currentSection = "Full";
    resetProjectHistory();
    applyProjectSettingsToUI();
    renderAll();
    renderArchiveModal();
    notifyLinkedProjectChanged();
  });
if(el.uploadAudioBtn){
  el.uploadAudioBtn.addEventListener("click", async () => {
    await uploadAudioFile();
  });
}

if(el.beat1Btn){
  el.beat1Btn.addEventListener("click", () => {
    markBeat1Now();
  });
}
  // ✅ Capture caret BEFORE button click steals focus (mobile)
  if(el.rBtn){
    const cap = () => _captureRhymeCaret();
    el.rBtn.addEventListener("pointerdown", cap, {passive:true});
    el.rBtn.addEventListener("touchstart", cap, {passive:true});
    el.rBtn.addEventListener("mousedown", cap, {passive:true});

    el.rBtn.addEventListener("click", () => {
      const showing = (el.rhymeDock && el.rhymeDock.style.display === "block");
      toggleRhymeDock(!showing);
    });
  }

  if(el.hideRhymeBtn) el.hideRhymeBtn.addEventListener("click", () => toggleRhymeDock(false));

  // ✅ When rhyme dock is open, allow swipe/drag inside the rhyme words row without triggering page swipe.
  if(el.rhymeWords){
    const stop = (e) => {
      // only stop when dock is visible
      if(el.rhymeDock && el.rhymeDock.style.display === "block"){
        e.stopPropagation();
      }
    };
    el.rhymeWords.addEventListener('touchstart', stop, {passive:true});
    el.rhymeWords.addEventListener('touchmove', stop, {passive:true});
    el.rhymeWords.addEventListener('pointerdown', stop, {passive:true});
    el.rhymeWords.addEventListener('wheel', stop, {passive:true});
  }
}

/***********************
Init
***********************/
async function init(){
  // Yield once so the browser paints before we do any heavy work (prevents “frozen” feel)
  await nextFrame();

  await initCloudSync();
  state.project = getCurrentProject();

  if(el.sortSelect) el.sortSelect.value = getSavedProjectSort();
  if(el.projectSortSelect) el.projectSortSelect.value = getSavedProjectSort();
  if(el.archiveSortSelect) el.archiveSortSelect.value = getSavedArchiveSort();

  // Style injections are cheap, but do them after first paint
  injectBspCardLook();
  injectHeaderMiniIconBtnStyle();
  injectChordCopyModeStyle();

  applyProjectSettingsToUI();

  // Restore the user's SRP setup Show/Hide preference instead of forcing it open.
  // Forcing false here also overwrote localStorage before wire() could restore it.
  restorePanelHiddenState();
  setAutoScroll(false);

  state.instrumentOn = false;
  state.drumsOn = false;

  renderNoteLenUI();
  setRecordUI();

  // Wiring can be a little heavy (many listeners) — yield between stages
  await nextTick();
  wire();
  wireAuthModal();
  wireChordDragCopyGlobalCancel();
  await nextTick();
  installClipboardImport();

  // Render in chunks to avoid blocking the UI thread on mobile
  await nextTick();
  renderProjectsDropdown();
  await nextTick();
  renderTabs();
  await nextTick();
  renderSheet();
  await nextTick();
  renderRecordings();
  await nextTick();
  renderInstrumentUI();
  await nextTick();
  renderDrumUI();
  await nextTick();
  updateKeyFromAllNotes();
  await nextTick();
  setRecordUI();

  // Tick visuals + misc
  clearTick();
  applyTick();
  refreshRhymesFromActive();
  refreshDisplayedNoteCells();
  updateAudioButtonsUI();

  // These are “nice to have” UI tweaks — keep them at the end
  ensureCapoStepToggle();
  if(el.keyOutput && !el.keyOutput.dataset.linkKeyWired){
    el.keyOutput.dataset.linkKeyWired='1';
    el.keyOutput.addEventListener('change',()=>{if(!state.project?.linkedCrpProjectId)return;const v=String(el.keyOutput.value||'').trim();state.project.crpKey=v;upsertProject(state.project);window.CRP_SRP_syncMetaToCrp?.();});
    el.keyOutput.addEventListener('keydown',(e)=>{if(e.key==='Enter'){e.preventDefault();el.keyOutput.blur();}});
  }
  injectHeaderControlTightStyle();

  resetProjectHistory();
  installSectionSwipe();
  cloud.appMounted = true;
  updateAuthModalUI();
  if(cloud.user){
    // Reconcile with the cloud (including recordings / note photos) right after first paint.
    setTimeout(() => {
      syncWithCloud("startup", { media:true }).then(() => updateAuthModalUI()).catch(err => {
        updateAuthModalUI(err?.message || "Cloud sync failed.");
      });
    }, 60);
  }

  stopBeatClock();
  try{ wireSyllGenrePicker(); }catch(err){ console.warn("Genre picker setup failed", err); }
  // v2.4.8: integration runs before this async init finishes. Signal completion so
  // the linked CRP project can be re-applied after startup/cloud restoration.
  // The Android home-screen widget (../widget-link.js): what it shows for Song Rider Pro, and its buttons.
  try{ registerWidgetLink(); }catch(err){ console.warn("Widget link setup failed", err); }
  try{ window.__SRP_INIT_DONE=true; window.dispatchEvent(new Event('srp-init-done')); }catch{}
}

// The widget's ▶ on a Song Rider song that isn't linked to a Chord Rider song plays the song's newest audio: the
// last take or audio file uploaded to the cloud (recordings list). Signed in, this page tells the server which
// file that is, under the widget's code (POST /api/widget/audio/link; nothing is copied), and notes it in
// srs-widget-audio-v1 so the widget feed marks the song playable (../widget-link.js).
const WIDGET_AUDIO_MAP_KEY = "srs-widget-audio-v1", WIDGET_FEED_TOKEN_KEY = "srs-widget-feed-token";
const WIDGET_SRP_AUDIO_MAX = 300, WIDGET_AUDIO_LINKS_PER_CALL = 20;
const widgetAudioShare = { busy:false, retryAt:0, started:false };

function newestCloudAudio(project){
  let best = null;
  for(const e of getCloudAudioManifest(project)){
    if(!e || !e.id || !e.path || e.deleted) continue;
    if(!best || (Number(e.createdAt) || 0) > (Number(best.createdAt) || 0)) best = e;
  }
  return best;
}

function widgetAudioVersion(e){
  const s = `${e.id}|${e.path}|${Number(e.size) || 0}|${e.contentType || ""}`;
  let a = 0x811c9dc5, b = 0x9747b28c;
  for(let i = 0; i < s.length; i++){
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

async function shareWidgetAudio(){
  if(widgetAudioShare.busy || Date.now() < widgetAudioShare.retryAt || document.hidden) return;
  let token = "";
  try{ token = localStorage.getItem(WIDGET_FEED_TOKEN_KEY) || ""; }catch{}
  if(!/^[A-Za-z0-9_-]{22,128}$/.test(token) || !cloudSignedIn()) return;
  let map = {};
  try{ map = JSON.parse(localStorage.getItem(WIDGET_AUDIO_MAP_KEY) || "{}") || {}; }catch{}
  const cur = String(state.project?.id || "");
  const projects = ensureLibrary().list.filter(p => p && p.id)
    .sort((a,b) => (String(b.id) === cur) - (String(a.id) === cur) || (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  const todo = [], seen = new Set();
  let shared = 0;
  for(const p of projects){
    const key = "srp|" + p.id, e = newestCloudAudio(p);
    seen.add(key);
    if(!e || shared >= WIDGET_SRP_AUDIO_MAX){
      if(map[key]) todo.push({ key, projectId:String(p.id), path:"", v:"" });
      continue;
    }
    shared++;
    const v = widgetAudioVersion(e);
    if(map[key]?.sig !== v) todo.push({ key, projectId:String(p.id), path:String(e.path), v });
  }
  // Songs no longer in this library (deleted): off the widget.
  for(const key of Object.keys(map)) if(key.startsWith("srp|") && !seen.has(key)) todo.push({ key, projectId:key.slice(4), path:"", v:"" });
  if(!todo.length) return;
  widgetAudioShare.busy = true;
  let changed = false;
  try{
    for(let i = 0; i < todo.length; i += WIDGET_AUDIO_LINKS_PER_CALL){
      const batch = todo.slice(i, i + WIDGET_AUDIO_LINKS_PER_CALL);
      const res = await fetch("/api/widget/audio/link", { method:"POST", credentials:"same-origin", cache:"no-store",
        headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ token, links:batch }) });
      const data = await res.json().catch(() => null);
      if(!res.ok || !Array.isArray(data?.results)) throw Object.assign(new Error(data?.error || `Widget audio link failed (${res.status})`), { status:res.status });
      try{ map = JSON.parse(localStorage.getItem(WIDGET_AUDIO_MAP_KEY) || "{}") || {}; }catch{} // Chord Rider may have written meanwhile
      for(const r of data.results){
        const want = batch.find(x => x.key === r.key);
        if(!want) continue;
        if(r.ok && !want.path) delete map[r.key];
        else if(r.ok) map[r.key] = { sig:want.v, v:r.v, at:Date.now(), bytes:Number(r.bytes) || 0 };
        else if(r.status === 403 || r.status === 415 || /Media object/.test(r.error || "")) map[r.key] = { sig:want.v, v:null, at:Date.now() }; // try again when the newest audio changes
        else { widgetAudioShare.retryAt = Date.now() + 2 * 60 * 1000; continue; } // not on the server yet
        changed = true;
      }
      try{ localStorage.setItem(WIDGET_AUDIO_MAP_KEY, JSON.stringify(map)); }catch{}
    }
  }catch(err){
    widgetAudioShare.retryAt = Date.now() + 2 * 60 * 1000;
    if(err?.status && err.status !== 401) console.warn("Widget audio link failed", err); // quiet when offline or signed out
  }finally{
    widgetAudioShare.busy = false;
    if(changed) window.SRSWidgetLink?.changed?.();
  }
}

function startWidgetAudioShare(){
  if(widgetAudioShare.started || !window.SRSWidgetLink || window.SRSWidgetLink.embedded) return;
  widgetAudioShare.started = true;
  const run = () => { shareWidgetAudio().catch(() => {}); };
  const every = Number(window.__srsWidgetAudioShareMs) || 15000; // tests set it shorter
  setTimeout(run, Math.min(2500, every));
  setInterval(run, every);
  document.addEventListener("visibilitychange", () => { if(!document.hidden) setTimeout(run, 1500); });
}

function registerWidgetLink(){
  if(!window.SRSWidgetLink?.register) return;
  try{ startWidgetAudioShare(); }catch(err){ console.warn("Widget audio setup failed", err); }
  const isLinked = () => typeof window.CRP_SRP_isCurrentProjectLinked === "function" && !!window.CRP_SRP_isCurrentProjectLinked();
  const isPlaying = () => isLinked() ? !!window.__SRP_LINKED_PLAYING : !!state.instrumentOn;
  const detail = p => [Number(p?.bpm) > 0 ? `${Math.round(Number(p.bpm))} BPM` : "", String(p?.crpKey || "").trim(), p?.linkedCrpProjectId ? "linked" : ""].filter(Boolean).join(" · ");
  window.SRSWidgetLink.register("srp", {
    ready: () => !!window.__SRP_INIT_DONE,
    app: () => "srp",
    currentName: () => state.project?.name || "Untitled",
    hasCurrent: () => !!state.project,
    part(){
      const rows = (ps, n) => ps.slice().sort((a,b) => (Number(b.updatedAt)||0) - (Number(a.updatedAt)||0)).slice(0, n)
        .map(p => ({ id:String(p.id), name:p.name || "Untitled", detail:detail(p), updatedAt:Number(p.updatedAt) || 0, linked:p.linkedCrpProjectId ? String(p.linkedCrpProjectId) : "" }));
      const signedIn = !!cloudSignedIn();
      let pending = 0;
      if(signedIn){ try{ const m = readSyncMeta(); pending = Object.keys(m.dirty || {}).length + Object.keys(m.deleted || {}).length; }catch{} }
      const error = cloud.status === "error" ? cloud.lastErrorObj : null;
      const key = [document.getElementById("keyOutput")?.value, state.project?.crpKey].map(k => String(k || "").trim()).find(k => /^[A-G]/i.test(k)) || "";
      const cur = state.project ? { id:String(state.project.id), name:state.project.name || "Untitled", linked:state.project.linkedCrpProjectId ? String(state.project.linkedCrpProjectId) : "", detail:[Number(state.project.bpm) > 0 ? `${Math.round(Number(state.project.bpm))} BPM` : "", key].filter(Boolean).join(" · ") } : null;
      return { current:cur, list:rows(getVisibleProjects(), 40), archived:rows(getArchivedProjects(), 30),
        sync:{ signedIn, pending, syncing:cloud.status === "syncing", error, uploading:!!error && !!cloud.lastErrorUploading } };
    },
    openProject(id){
      const p = libraryProject(id);
      if(!p) return false;
      if(String(state.project?.id || "") !== String(p.id)) loadProjectById(p.id);
      return true;
    },
    play(){
      if(isPlaying()) return;
      const btn = document.getElementById("srpLinkedPlayBtn");
      if(btn){ btn.click(); return; }
      if(isLinked()){ const ok = window.CRP_SRP_linkedPlaybackCommand?.("play"); window.__SRP_LINKED_PLAYING = !!ok; }
      else startInstrument();
      renderInstrumentUI(); renderSheetTitleBar();
    },
    stop(){
      if(state.isRecording) stopRecording();
      if(isLinked() && window.__SRP_LINKED_PLAYING){ try{ window.CRP_SRP_linkedPlaybackCommand?.("stop"); }catch{} window.__SRP_LINKED_PLAYING = false; }
      if(state.autoScrollOn) setAutoScroll(false);
      stopAllMusic();
      renderInstrumentUI(); renderSheetTitleBar();
    },
    recordTake(){ if(!state.isRecording) return toggleRecording(); },
    newProject(name){
      persistActiveProjectState();
      const p = defaultProject(String(name || "").trim() || "New Song");
      closeNotesModal?.();
      upsertProject(p, { bump:false, select:true });
      state.project = p;
      state.currentSection = "Full";
      resetProjectHistory();
      applyProjectSettingsToUI();
      renderAll();
      notifyLinkedProjectChanged();
      return true;
    },
  });
}

function showBootError(err){
  console.error("SRP init crash", err);
  try{
    const msg = (err && (err.stack || err.message)) ? (err.stack || err.message) : String(err);
    // Try to show in the UI so you don't get a blank freeze
    const hint = document.getElementById("sheetHint");
    if(hint) hint.textContent = "⚠️ Startup error (see console): " + msg.split("\\n")[0];
    const inner = document.getElementById("sheetInner");
    if(inner && !inner.innerHTML.trim()){
      inner.innerHTML = `
        <div style="padding:16px;">
          <div style="font-weight:1200; margin-bottom:8px;">Song Rider Pro failed to start</div>
          <div style="color:#555; font-weight:900; margin-bottom:10px;">
            Open DevTools → Console and look for <span style="font-family:monospace;">SRP init crash</span>.
          </div>
          <pre style="white-space:pre-wrap; word-break:break-word; background:#f6f6f7; border:1px solid rgba(0,0,0,.12); padding:12px; border-radius:12px; font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace; font-size:12px;">${msg}</pre>
        </div>`;
    }
    // Also a quick alert for mobile where console is hard to reach
    try{ alert("Song Rider Pro failed to start.\n\n" + msg.split("\\n")[0]); }catch{}
  }catch{}
}

// IMPORTANT: async errors won't be caught by try/catch unless we handle the Promise.
init().catch(showBootError);

/***********************
KEEP RHYME UI ABOVE KEYBOARD
- The rhyme dock and the floating R button live directly in <body> so no transformed
  ancestor can trap their fixed position (static styles are in index.html).
- Their vertical position follows the visual viewport, so they sit just above the
  on-screen keyboard. It is recomputed once per frame when something that can move it
  happens: viewport resize/scroll, focus moving in or out of an editor, and the dock or
  Notes opening/closing (see scheduleKeyboardDockLayout callers).
***********************/
const keyboardDockLayout = { raf:0 };
function scheduleKeyboardDockLayout(){
  if(!keyboardDockLayout.raf) keyboardDockLayout.raf = requestAnimationFrame(applyKeyboardDockLayout);
}
function applyKeyboardDockLayout(){
  keyboardDockLayout.raf = 0;
  const dock = el.rhymeDock, rBtn = el.rBtn;
  if(!dock && !rBtn) return;
  const GAP = 8;
  const vv = window.visualViewport;
  const vvBottom = vv ? Math.min(window.innerHeight, vv.offsetTop + vv.height) : window.innerHeight;
  const keyboardInset = vv ? Math.max(0, Math.round(window.innerHeight - (vv.offsetTop + vv.height))) : 0;
  const a = document.activeElement;
  const editing = !!(a && a.closest && a.closest('textarea, input[type="text"], input:not([type]), [contenteditable="true"]')) || !!state.notesOpen;
  const keyboardOpen = editing || !!(vv && (window.innerHeight - vv.height > 120 || vv.offsetTop > 0));
  const notesOpen = !!el.notesModal?.classList.contains('show');
  const dockShown = !!(dock && dock.style.display === 'block');
  const pin = (node, fallbackBottom, height) => {
    if(!keyboardOpen){ node.style.top = 'auto'; node.style.bottom = fallbackBottom + 'px'; return; }
    if(notesOpen){ node.style.top = 'auto'; node.style.bottom = Math.max(fallbackBottom, keyboardInset + GAP) + 'px'; return; }
    node.style.bottom = 'auto';
    node.style.top = Math.max(8, Math.round(vvBottom - height - GAP)) + 'px';
  };
  if(dock){
    pin(dock, 8, Math.max(48, Math.ceil(dock.getBoundingClientRect().height || 0)));
    if(keyboardOpen) dock.style.maxHeight = Math.max(180, Math.round((notesOpen ? vvBottom - keyboardInset : vvBottom) * 0.42)) + 'px';
    else dock.style.removeProperty('max-height');
  }
  // The open rhyme dock covers the bottom of the screen: the song gets that much extra room at its end
  // (and scrolling keeps lines clear of it), so the last lines can always be scrolled up above it.
  const root = document.documentElement;
  if(dockShown){
    const space = Math.max(0, Math.ceil(window.innerHeight - dock.getBoundingClientRect().top)) + GAP;
    root.classList.add('srpRhymeOpen'); root.style.setProperty('--srp-dock-space', space + 'px');
  }else{
    root.classList.remove('srpRhymeOpen'); root.style.removeProperty('--srp-dock-space');
  }
  if(rBtn){
    pin(rBtn, 12, Math.max(52, Math.ceil(rBtn.getBoundingClientRect().height || 52)));
    rBtn.classList.toggle('srpDockOpen', dockShown);
  }
  const autoFloat = el.srpAutoFloat;
  if(autoFloat){
    // Out of the way while typing; above the rhyme dock when that is open.
    // (a computer has no on-screen keyboard, so there it only moves for the dock)
    const touchTyping = keyboardOpen && !!window.matchMedia?.('(pointer: coarse)').matches;
    autoFloat.classList.toggle('srpKbHidden', touchTyping);
    if(dockShown && !touchTyping) autoFloat.style.bottom = (8 + Math.ceil(dock.getBoundingClientRect().height || 0) + GAP) + 'px';
    else autoFloat.style.removeProperty('bottom');
  }
}
{
  for(const node of [el.rhymeDock, el.rBtn, el.srpAutoFloat]){
    if(node && node.parentElement !== document.body) document.body.appendChild(node);
  }
  window.addEventListener('resize', scheduleKeyboardDockLayout);
  window.addEventListener('orientationchange', scheduleKeyboardDockLayout);
  window.visualViewport?.addEventListener('resize', scheduleKeyboardDockLayout);
  window.visualViewport?.addEventListener('scroll', scheduleKeyboardDockLayout);
  document.addEventListener('focusin', scheduleKeyboardDockLayout, true);
  document.addEventListener('focusout', scheduleKeyboardDockLayout, true);
  scheduleKeyboardDockLayout();
}



/* CRP / SRP integration bridge.
   Song Rider Pro runs as its own page next to Chord Rider Pro / Baby DAW (same origin). One SRP
   song can be linked to one CRP project; the pair then shares BPM / capo / step / key, and the CRP
   chord rows go onto the SRP song's lyric lines in order, through every section.

   Shared localStorage keys (root app.js is unchanged and keeps using all of them):
     crp-srp-links-v1                persistent links: CRP id -> {srpProjectId, srpName, linkedAt}
     crp-srp-link-session-v3         the pair that is open right now (CRP only syncs with this pair)
     crp-srp-active-link-id-v1       raw CRP id of that pair
     crp-srp-handoff-v2              CRP's last handoff payload (fallback when crp-projects lacks it)
     song-rider-suite-transport-v6   live BPM / capo / octave / pitch mode of the pair (read first)
     crp-srp-canonical-v1:<crpId>    per-project transport + key / transpose (CRP reads key here)
     crp-srp-meta-v1:<crpId>         per-project shared meta (base record)
   Older generations (crp-srp-live-meta-v3, crp-srp-unified-meta-v1:<id>, crp-srp-hard-sync-v1) are
   still read as fallbacks but no longer written.

   Updates are event driven: storage events and the transport BroadcastChannel, plus one re-read at
   startup, pageshow, focus and when the tab becomes visible. SRP writes carry source:'srp' and a
   rev, and values are compared before applying or publishing, so neither side re-applies, re-saves
   or re-publishes an echo of its own change. */
(function(){
  const q=new URLSearchParams(location.search);
  const integrated=q.get('crpMode')==='1'||document.documentElement.classList.contains('crp-integrated');
  const lyricsOverlay=q.get('lyricsOverlay')==='1';
  if(lyricsOverlay)document.documentElement.classList.add('srp-lyrics-overlay-mode');
  if(!integrated) return;
  const insideFrame=!!(window.parent&&window.parent!==window);

  const HANDOFF_KEY='crp-srp-handoff-v2';
  const LINKS_KEY='crp-srp-links-v1';
  const LINK_SESSION_KEY='crp-srp-link-session-v3';
  const ACTIVE_LINK_KEY='crp-srp-active-link-id-v1';
  const TRANSPORT_KEY='song-rider-suite-transport-v6';
  const CANONICAL_PREFIX='crp-srp-canonical-v1:';
  const SHARED_META_PREFIX='crp-srp-meta-v1:';
  const LEGACY_LIVE_META_KEY='crp-srp-live-meta-v3';
  const LEGACY_UNIFIED_PREFIX='crp-srp-unified-meta-v1:';
  const LEGACY_HARD_SYNC_KEY='crp-srp-hard-sync-v1';
  let transportChannel=null;
  try{transportChannel=new BroadcastChannel(TRANSPORT_KEY);}catch{}

  function readJson(key,fallback){
    try{const raw=localStorage.getItem(key);return raw?(JSON.parse(raw)??fallback):fallback;}
    catch(err){console.warn('Unreadable linked-workspace record',key,err);return fallback;}
  }
  function writeJson(key,value){
    try{localStorage.setItem(key,JSON.stringify(value));return true;}
    catch(err){console.warn('Could not save linked-workspace record',key,err);return false;}
  }
  const handoff=()=>readJson(HANDOFF_KEY,{})||{};
  const links=()=>readJson(LINKS_KEY,{})||{};
  const setLinks=(v)=>writeJson(LINKS_KEY,v||{});
  function readLinkSession(){const x=readJson(LINK_SESSION_KEY,null);return x&&x.linked===true?x:null;}
  function writeLinkSession(crpProjectId,srpProjectId){
    const prev=readJson(LINK_SESSION_KEY,{})||{};
    writeJson(LINK_SESSION_KEY,{linked:true,crpProjectId:String(crpProjectId||''),srpProjectId:String(srpProjectId||''),rev:(Number(prev.rev)||0)+1,updatedAt:Date.now()});
  }
  function clearLinkSession(){try{localStorage.removeItem(LINK_SESSION_KEY);}catch{}}
  function setActiveLinkId(id){try{if(id)localStorage.setItem(ACTIVE_LINK_KEY,String(id));else localStorage.removeItem(ACTIVE_LINK_KEY);}catch{}}

  // The link map is the persistent truth (CRP id -> SRP id); the session is only the pair open now.
  // repair=true fixes stale per-project link fields (bookkeeping, never a content edit).
  function persistentLinkForSrpProject(project=state.project, repair=true){
    const sid=String(project?.id||'');
    if(!sid)return null;
    const all=links();
    const matches=Object.entries(all).filter(([,rec])=>String(rec?.srpProjectId||'')===sid);
    const projectCrpId=String(project?.linkedCrpProjectId||'');
    let chosen=null;
    if(matches.length){
      chosen=matches.find(([crpId])=>String(crpId)===projectCrpId)||
        matches.slice().sort((a,b)=>(Number(b[1]?.linkedAt)||0)-(Number(a[1]?.linkedAt)||0))[0];
      if(repair&&matches.length>1){
        for(const [crpId] of matches){if(String(crpId)!==String(chosen[0]))delete all[crpId];}
        setLinks(all);
      }
    }else if(projectCrpId){
      if(!all[projectCrpId]){
        // Migrate a valid legacy per-project link into the link map once.
        const rec={srpProjectId:sid,srpName:project?.name||'Song Rider project',linkedAt:Date.now()};
        all[projectCrpId]=rec;
        if(repair)setLinks(all);
        chosen=[projectCrpId,rec];
      }else if(repair){
        // That CRP project now belongs to another SRP song; this field is stale.
        project.linkedCrpProjectId='';project.linkedOctave=0;project.linkedTranspose=false;
        upsertProject(project,{bump:false,select:false});
      }
    }
    if(!chosen)return null;
    const crpId=String(chosen[0]),rec=chosen[1]||{};
    if(repair&&String(project.linkedCrpProjectId||'')!==crpId){
      project.linkedCrpProjectId=crpId;
      upsertProject(project,{bump:false,select:false});
    }
    return {crpProjectId:crpId,srpProjectId:sid,srpName:rec.srpName||project?.name||'Song Rider project',linkedAt:Number(rec.linkedAt)||0};
  }
  function activeLinkedCrpId(){
    const rec=persistentLinkForSrpProject(state.project,false);
    if(rec?.crpProjectId)return String(rec.crpProjectId);
    const x=readLinkSession(),sid=String(state.project?.id||'');
    return (x?.crpProjectId&&sid&&String(x.srpProjectId||'')===sid)?String(x.crpProjectId):'';
  }
  function exactLinkForCurrentProject(){
    const rec=persistentLinkForSrpProject(state.project,false),x=readLinkSession();
    return !!(rec&&x&&String(x.crpProjectId||'')===String(rec.crpProjectId||'')&&String(x.srpProjectId||'')===String(rec.srpProjectId||''));
  }
  function isCurrentCrpSrpLinked(){
    return exactLinkForCurrentProject()&&String(readLinkSession()?.srpProjectId||'')===String(state.project?.id||'');
  }
  window.CRP_SRP_isCurrentProjectLinked=isCurrentCrpSrpLinked;

  function activateLinkForCurrentSrpProject(){
    const rec=persistentLinkForSrpProject(state.project,true);
    if(rec){
      const x=readLinkSession();
      if(!x||String(x.crpProjectId||'')!==rec.crpProjectId||String(x.srpProjectId||'')!==rec.srpProjectId)writeLinkSession(rec.crpProjectId,rec.srpProjectId);
      setActiveLinkId(rec.crpProjectId);
    }else{
      if(readLinkSession())clearLinkSession();
      setActiveLinkId('');
    }
    refreshCrpLinkUi();
    renderSheetTitleBar();
    return rec;
  }
  window.CRP_SRP_onSrpProjectChanged=()=>{
    const rec=activateLinkForCurrentSrpProject();
    if(rec)setTimeout(reconcileLinkedWorkspace,0);
    return rec;
  };

  // ---------------------------------------------------------------- transport (BPM / capo / step / key)
  function readLinkedMeta(crpId){
    const id=String(crpId||'');
    if(!id)return null;
    const matching=(m,...fields)=>m&&fields.some(f=>String(m[f]||'')===id)?m:null;
    const legacy=matching(readJson(CANONICAL_PREFIX+id,null),'projectId')||
      matching(readJson(LEGACY_UNIFIED_PREFIX+id,null),'crpProjectId')||
      matching(readJson(LEGACY_LIVE_META_KEY,null),'crpProjectId')||
      matching(readJson(LEGACY_HARD_SYNC_KEY,null),'projectId','crpProjectId');
    const transport=matching(readJson(TRANSPORT_KEY,null),'crpProjectId');
    return transport?{...(legacy||{}),...transport}:legacy;
  }
  function transportFromMeta(m,p){
    return {
      bpm:clamp(Number(m.bpm)||Number(p.bpm)||95,40,240),
      capo:clamp(Number(m.capo)||0,0,12),
      steps:clamp(Number(m.octave)||0,-2,3),
      transposeMode:m.pitchMode==='step'?'step':'capo',
      crpKey:m.key!=null?String(m.key||''):String(p.crpKey||''),
      linkedTranspose:typeof m.transpose==='boolean'?m.transpose:!!p.linkedTranspose
    };
  }
  // CRP's values -> the open SRP song. Settings that came from the other app are saved without
  // counting as an edit of the song, and nothing happens when the values are already the same.
  function applyCrpMetaToSrp(){
    if(!exactLinkForCurrentProject())return false;
    const p=state.project,crpId=activeLinkedCrpId();
    const m=crpId?readLinkedMeta(crpId):null;
    if(!p||!m)return false;
    const active=document.activeElement;
    if(active===el?.bpmInput||active===el?.capoInput)return false; // the user is typing a value
    const next=transportFromMeta(m,p);
    const pitchChanged=next.capo!==Number(p.capo)||next.steps!==Number(p.steps)||next.transposeMode!==p.transposeMode||next.crpKey!==String(p.crpKey||'');
    if(!pitchChanged&&next.bpm===Number(p.bpm)&&next.linkedTranspose===!!p.linkedTranspose)return false;
    Object.assign(p,next,{linkedCrpProjectId:crpId,linkedOctave:next.steps});
    upsertProject(p,{bump:false});
    applyProjectSettingsToUI();
    if(pitchChanged)renderAll();
    else if(shouldClockRun())startBeatClock();
    return true;
  }
  function sameTransport(a,b){
    return !!(a&&b)&&Number(a.bpm)===Number(b.bpm)&&Number(a.capo)===Number(b.capo)&&Number(a.octave)===Number(b.octave)&&
      (a.pitchMode==='step'?'step':'capo')===(b.pitchMode==='step'?'step':'capo')&&String(a.key??'')===String(b.key??'')&&!!a.transpose===!!b.transpose;
  }
  function writeRecord(key,meta,extra){
    const prev=readJson(key,{})||{};
    const next={...prev,...meta,...extra,source:'srp',rev:(Number(prev.rev)||0)+1,updatedAt:Date.now()};
    writeJson(key,next);
    return next;
  }
  // The open SRP song's values -> the linked CRP project (only when they actually changed).
  function publishSrpTransport(){
    if(!exactLinkForCurrentProject())return null;
    const p=state.project,crpId=activeLinkedCrpId();
    if(!p||!crpId)return null;
    const mode=state.transposeMode==='step'?'step':'capo';
    const bpm=clamp(Number(el?.bpmInput?.value)||Number(state.bpm)||95,40,240);
    let capo=clamp(Number(state.capo)||0,0,12),octave=clamp(Number(state.steps)||0,-2,3);
    const raw=Number(el?.capoInput?.value);
    if(Number.isFinite(raw)){if(mode==='capo')capo=clamp(Math.round(raw),0,12);else octave=clamp(raw,-2,3);}
    Object.assign(state,{bpm,capo,steps:octave,transposeMode:mode});
    if(Number(p.bpm)!==bpm||Number(p.capo)!==capo||Number(p.steps)!==octave||p.transposeMode!==mode){
      Object.assign(p,{bpm,capo,steps:octave,linkedOctave:octave,transposeMode:mode});
      upsertProject(p);
    }
    const meta={bpm,capo,octave,pitchMode:mode,key:String(p.crpKey||el?.keyOutput?.value||'').trim(),transpose:!!p.linkedTranspose};
    if(sameTransport(readLinkedMeta(crpId),meta))return null; // already there (e.g. it came from CRP)
    const transport=writeRecord(TRANSPORT_KEY,{bpm,capo,octave,pitchMode:mode},{crpProjectId:crpId});
    try{transportChannel?.postMessage(transport);}catch{}
    writeRecord(CANONICAL_PREFIX+crpId,meta,{projectId:crpId});
    writeRecord(SHARED_META_PREFIX+crpId,meta,{projectId:crpId});
    // Keep CRP's local copy in step for its hidden playback engine. Not a CRP edit: no timestamp bump.
    const projects=readJson('crp-projects',[])||[];
    const i=projects.findIndex(x=>String(x?.id||'')===crpId);
    if(i>=0){
      const cp=projects[i],upd={bpm,capo,octave,transpose:meta.transpose,...(meta.key?{key:meta.key}:{})};
      if(Object.keys(upd).some(k=>cp[k]!==upd[k])){projects[i]={...cp,...upd};writeJson('crp-projects',projects);}
    }
    return transport;
  }
  window.CRP_SRP_syncMetaToCrp=publishSrpTransport;
  // Number fields are editing buffers: publish only when the user finishes (change/blur/Enter).
  [el?.bpmInput,el?.capoInput].filter(Boolean).forEach(node=>{
    ['change','blur'].forEach(type=>node.addEventListener(type,publishSrpTransport,true));
    node.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();publishSrpTransport();node.blur();}},true);
  });

  // ---------------------------------------------------------------- CRP chord rows -> the song's lines
  function crpPayloadFor(preferredCrpId=''){
    const projects=readJson('crp-projects',[])||[];
    const h=handoff(),session=readLinkSession();
    // Linking targets the CRP/Baby DAW project open right now; background sync asks for the
    // song's saved partner (preferredCrpId) so the link never follows another project.
    const activeId=String(preferredCrpId||localStorage.getItem('crp-active-project-id')||h?.payload?.crpProjectId||session?.crpProjectId||'');
    const p=(activeId&&projects.find(x=>String(x?.id||'')===activeId))||
      (!preferredCrpId&&h?.payload?.crpProjectId&&projects.find(x=>String(x?.id||'')===String(h.payload.crpProjectId)))||null;
    if(p?.id){
      const shared=(session&&String(session.crpProjectId||'')===String(p.id))?readLinkedMeta(p.id):null;
      const src={...p,...(shared?{bpm:shared.bpm??p.bpm,capo:shared.capo??p.capo,octave:shared.octave??p.octave,transpose:typeof shared.transpose==='boolean'?shared.transpose:p.transpose,key:String(shared.key??p.key??'')}:{})};
      return {
        crpProjectId:p.id,name:p.name||'Untitled',bpm:Number(src.bpm)||92,beats:Number(p.beats)||4,
        key:String(src.key||''),capo:Number(src.capo)||0,octave:Number(src.octave)||0,transpose:!!src.transpose,pitchMode:shared?.pitchMode==='step'?'step':'capo',
        rows:(Array.isArray(p.rows)?p.rows:[]).map((row,rowIndex)=>({lineId:`crp-line-${rowIndex+1}`,cards:(Array.isArray(row)?row:[]).map(c=>({type:c?.type||'chord',value:c?.value||''}))}))
      };
    }
    if(h?.payload?.crpProjectId&&(!preferredCrpId||String(h.payload.crpProjectId)===String(preferredCrpId)))return h.payload;
    return null;
  }
  function crpRowChords(row){
    return (Array.isArray(row?.cards)?row.cards:[]).filter(c=>(c?.type||'chord')==='chord').map(c=>String(c?.value||'').trim()).filter(Boolean);
  }
  function crpRowsFingerprint(rows){
    const text=JSON.stringify((Array.isArray(rows)?rows:[]).map(crpRowChords));
    let h=2166136261;
    for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}
    return `${(h>>>0).toString(36)}-${text.length}`;
  }
  // Chords for the whole song, in order: CRP line 1 goes on the song's first lyric line, line 2 on
  // the next, and so on through every section in song order (Verse 1, Chorus 1, Verse 2 …). A line
  // with more than 8 chords continues on the next lyric line, and a blank CRP line leaves its lyric
  // line without chords. Lines past the song's last lyric go on the cards after it (new cards when
  // needed; from the top of the first section when nothing has lyrics yet). Lyrics and beats always
  // stay, and lyric lines past CRP's last line keep the chords they have. Chord-only cards left from
  // an earlier import (no lyrics, holding an imported chord row) are cleared, and removed when
  // nothing else is on them.
  const CRP_CHORD_LAYOUT=2; // 1: every CRP line on PAGE 1 (before v3.4.11); 2: across the song
  function crpRowChunks(rows){
    const out=[];
    for(const row of (Array.isArray(rows)?rows:[])){
      const chords=crpRowChords(row);
      for(let start=0;start===0||start<chords.length;start+=8){
        const chunk=chords.slice(start,start+8),slots=Array(8).fill('');
        chunk.forEach((ch,j)=>{slots[Math.floor(j*8/chunk.length)]=ch;});
        out.push(slots);
      }
    }
    return out;
  }
  function songSectionsInOrder(project){
    let secs=[];
    try{if(project===state.project)secs=getVisibleSectionPages().filter(sec=>sec!=='Full');}catch{}
    if(!secs.length)secs=Object.keys(project.sections||{}).filter(sec=>sec!=='Full');
    return secs.length?secs:['PAGE 1'];
  }
  function mergeCrpRowsIntoSong(project,rows,previousRows=null){
    if(!project.sections||typeof project.sections!=='object')project.sections={};
    const chunks=crpRowChunks(rows);
    const rowKey=notes=>JSON.stringify(Array.from({length:8},(_,i)=>String((notes||[])[i]||'').trim()));
    const imported=new Set([...chunks,...crpRowChunks(previousRows)].map(rowKey));
    imported.delete(rowKey([]));
    const hasLyrics=card=>!!String(card?.lyrics||'').trim();
    const secs=songSectionsInOrder(project);
    const targets=[];
    for(const sec of secs)for(const card of (Array.isArray(project.sections[sec])?project.sections[sec]:[]))if(card&&hasLyrics(card))targets.push({sec,card});
    const written=new Set();
    let k=0;
    for(const t of targets){
      if(k>=chunks.length)break;
      t.card.notes=chunks[k++].slice();written.add(t.card);
    }
    let overflowSec=null;
    if(k<chunks.length){
      const last=targets[targets.length-1]||null;
      overflowSec=last?last.sec:secs[0];
      if(!Array.isArray(project.sections[overflowSec]))project.sections[overflowSec]=[];
      const cards=project.sections[overflowSec];
      let at=last?cards.indexOf(last.card)+1:0;
      while(k<chunks.length){
        if(at>=cards.length)cards.push(newLine());
        cards[at].notes=chunks[k++].slice();written.add(cards[at]);at++;
      }
    }
    for(const sec of secs){
      const cards=project.sections[sec];if(!Array.isArray(cards))continue;
      for(let i=cards.length-1;i>=0;i--){
        const card=cards[i];
        if(!card||written.has(card)||hasLyrics(card)||!imported.has(rowKey(card.notes)))continue;
        card.notes=Array(8).fill('');
        const beats=Array.isArray(card.beats)&&card.beats.some(b=>String(b||'').trim());
        if(!beats&&cards.length>MIN_LINES_PER_SECTION)cards.splice(i,1);
      }
    }
    project.enabledSections=Array.from(new Set([...(project.enabledSections||[]),...(overflowSec?[overflowSec]:[])]));
    if(!project.enabledSections.length)project.enabledSections=['PAGE 1'];
  }
  // Link (forceCreate) or refresh the open song from its CRP partner. The chord merge only runs
  // when CRP's rows actually changed, goes through editProject (so Undo works) and rewrites the
  // Full text from the cards so both views agree.
  function importCrpStructure(payload,forceCreate){
    const p=state.project;
    if(!payload?.crpProjectId||!p)return null;
    const crpId=String(payload.crpProjectId);
    persistActiveProjectState();
    if(forceCreate){
      // Keep links one-to-one: detach records pointing either side at another project.
      const linkMap=links();
      for(const [oldCrpId,rec] of Object.entries(linkMap)){
        const oldSrpId=String(rec?.srpProjectId||'');
        if(String(oldCrpId)!==crpId&&oldSrpId!==String(p.id))continue;
        delete linkMap[oldCrpId];
        const oldProj=oldSrpId&&oldSrpId!==String(p.id)?libraryProject(oldSrpId):null;
        if(oldProj&&String(oldProj.linkedCrpProjectId||'')===String(oldCrpId)){
          oldProj.linkedCrpProjectId='';oldProj.linkedOctave=0;oldProj.linkedTranspose=false;
          upsertProject(oldProj,{bump:false,select:false});
        }
      }
      setLinks(linkMap);
    }
    const rows=Array.isArray(payload.rows)?payload.rows:[];
    const sig=crpRowsFingerprint(rows);
    // Songs linked before the chords went across the whole song are laid out again once.
    const merge=forceCreate||p.crpRowsSig!==sig||Number(p.crpChordLayout)!==CRP_CHORD_LAYOUT;
    if(merge){
      editProject('linkCrpChords',()=>{
        mergeCrpRowsIntoSong(p,rows,p.crpChordRows);
        syncFullTextFromSections();
      });
    }
    p.linkedCrpProjectId=crpId;
    p.crpRowsSig=sig;
    p.crpChordLayout=CRP_CHORD_LAYOUT;
    p.crpChordRows=rows;
    p.crpBeatsPerChord=Number(payload.beats)||4;
    if(forceCreate){
      // Linking adopts CRP's transport. SRP keeps its own song name.
      Object.assign(p,transportFromMeta({bpm:payload.bpm,capo:payload.capo,octave:payload.octave,pitchMode:payload.pitchMode,key:payload.key,transpose:payload.transpose},p));
      p.linkedOctave=p.steps;
    }
    upsertProject(p,{bump:false});
    // Nothing visible changed on a background refresh (focus, storage event): do not re-render
    // the editors under the user (it would drop the caret and restart the Full view).
    if(merge){
      applyProjectSettingsToUI();
      renderAll();
    }
    return p;
  }
  window.CRP_SRP_importCrpStructure=importCrpStructure;

  // ---------------------------------------------------------------- link UI
  function crpProjectNameForLink(crpId,payload=null){
    const id=String(crpId||'');
    if(!id)return '';
    if(payload&&String(payload.crpProjectId||'')===id&&String(payload.name||'').trim())return String(payload.name).trim();
    const found=(readJson('crp-projects',[])||[]).find(x=>String(x?.id||'')===id);
    if(String(found?.name||'').trim())return String(found.name).trim();
    const h=handoff();
    if(String(h?.payload?.crpProjectId||'')===id&&String(h?.payload?.name||'').trim())return String(h.payload.name).trim();
    return 'Linked CRP / BD';
  }
  function setCrpLinkButtonContent(button,{linked=false,name='',busy=false}={}){
    if(!button)return;
    button.hidden=false;
    button.replaceChildren();
    const main=document.createElement('span');
    main.className='srp-link-main';
    main.textContent=busy?'Linking…':(linked?'Unlink SRP':'Link SRP');
    button.appendChild(main);
    if(linked&&name){
      const sub=document.createElement('span');
      sub.className='srp-link-project-name';
      sub.textContent=name;
      button.appendChild(sub);
      button.setAttribute('aria-label',`Unlink SRP from ${name}`);
    }else{
      button.setAttribute('aria-label',busy?'Linking Song Rider Pro project':'Link SRP project');
    }
  }
  // The CRP / Baby DAW project open in Chord Rider right now ('' when its editor is empty).
  function openCrpProjectId(){
    let id='';
    try{id=String(localStorage.getItem('crp-active-project-id')||'').trim();}catch{}
    return id&&(readJson('crp-projects',[])||[]).some(x=>String(x?.id??'')===id)?id:'';
  }
  // SRP song (other than the open one) that a CRP project is linked to, or null.
  function otherSongLinkedTo(crpId){
    const rec=links()[String(crpId||'')];
    const sid=String(rec?.srpProjectId||'');
    if(!sid||sid===String(state.project?.id||''))return null;
    const song=libraryProject(sid);
    return {id:sid,name:String(song?.name||rec.srpName||'').trim()||'another song'};
  }
  function refreshCrpLinkUi(){
    const rec=persistentLinkForSrpProject(state.project,false);
    const st=document.getElementById('crpSrpLinkStatus');
    const b=document.getElementById('crpSrpLinkBtn');
    if(!b&&!st)return;
    const crpName=rec?crpProjectNameForLink(rec.crpProjectId,null):'';
    const openId=rec?'':openCrpProjectId();
    if(st)st.textContent=rec?`Linked • ${crpName}`:(openId?'Not linked':'No Chord Rider project is open');
    if(b){
      b.disabled=false;
      setCrpLinkButtonContent(b,{linked:!!rec,name:crpName});
      b.title=rec?`Unlink this song from ${crpName}`:(openId?`Link this song to the Chord Rider / Baby DAW project open now (${crpProjectNameForLink(openId,null)})`:'Choose a Chord Rider / Baby DAW project to link this song to');
      b.classList.toggle('is-linked',!!rec);
    }
  }
  function unlinkCurrentCrpSrp(){
    const currentId=String(state.project?.id||'');
    const rec=persistentLinkForSrpProject(state.project,false);
    const crpId=String(rec?.crpProjectId||'');
    // Stop the linked arrangement before removing the pair so no hidden CRP/BD audio keeps playing.
    if(window.__SRP_LINKED_PLAYING&&exactLinkForCurrentProject())window.CRP_SRP_linkedPlaybackCommand?.('stop');
    window.__SRP_LINKED_PLAYING=false;
    if(crpId){
      const all=links();
      if(String(all[crpId]?.srpProjectId||'')===currentId){delete all[crpId];setLinks(all);}
    }
    if(state.project){
      state.project.linkedCrpProjectId='';state.project.linkedOctave=0;state.project.linkedTranspose=false;
      upsertProject(state.project,{bump:false});
    }
    const x=readLinkSession();
    if(!x||String(x.srpProjectId||'')===currentId)clearLinkSession();
    setActiveLinkId('');
    refreshCrpLinkUi();
    renderSheetTitleBar();
    return crpId?crpProjectNameForLink(crpId,null):'';
  }
  // The user chose a CRP / Baby DAW project: link the song on screen to it (one-to-one; a song
  // previously linked to that project is detached). Its chords are merged into PAGE 1 (undoable)
  // and the pair shares BPM / capo / step / key from now on.
  function linkToCrpProject(crpId){
    const id=String(crpId||'');
    if(!state.project)return {ok:false,error:'Open a song first, then tap Link SRP.'};
    const payload=id?crpPayloadFor(id):null;
    if(!payload?.crpProjectId||String(payload.crpProjectId)!==id)return {ok:false,error:'That Chord Rider project is not on this device any more. Open it in Chord Rider, then tap Link SRP again.'};
    const moved=otherSongLinkedTo(id);
    const wasOpenInCrp=openCrpProjectId();
    const linked=importCrpStructure(payload,true);
    if(!linked)return {ok:false,error:'Linking failed. Tap Link SRP to try again.'};
    const all=links();
    const rec={srpProjectId:linked.id,srpName:linked.name||payload.name||'Song Rider project',linkedAt:Date.now()};
    all[id]=rec;
    setLinks(all);
    writeLinkSession(id,linked.id);
    setActiveLinkId(id);
    writeJson(HANDOFF_KEY,{payload,rec,ts:Date.now()});
    // Chord Rider had nothing open: open the linked project there next time (never over unsaved work).
    if(!wasOpenInCrp){
      let draft=null;
      try{draft=localStorage.getItem('crp-unsaved-draft-v1');}catch{}
      if(!draft){try{localStorage.setItem('crp-active-project-id',id);}catch{}}
    }
    // Seed the shared transport from the just-linked song so both apps start from the same values.
    publishSrpTransport();
    ensureLinkedPlaybackBridge();
    refreshCrpLinkUi();
    renderSheetTitleBar();
    return {ok:true,name:crpProjectNameForLink(id,payload),moved};
  }

  // ---------------------------------------------------------------- link feedback
  // The old status line (#crpSrpLinkStatus) is hidden in the suite layout, so results are shown
  // in a small notice: success fades after a few seconds, problems stay until dismissed.
  let linkNoticeTimer=0;
  function showLinkNotice(message,{sticky=false}={}){
    let box=document.getElementById('srpLinkNotice');
    if(!box){
      box=document.createElement('div');
      box.id='srpLinkNotice';
      box.className='srpNotice';
      box.setAttribute('role','status');
      box.setAttribute('aria-live','polite');
      const text=document.createElement('div');
      text.className='srpNoticeText';
      const ok=document.createElement('button');
      ok.type='button';ok.className='srpNoticeClose';ok.textContent='OK';
      ok.addEventListener('click',()=>{box.hidden=true;});
      box.append(text,ok);
      document.body.appendChild(box);
    }
    box.querySelector('.srpNoticeText').textContent=message;
    box.hidden=false;
    clearTimeout(linkNoticeTimer);
    if(!sticky)linkNoticeTimer=setTimeout(()=>{box.hidden=true;},6000);
  }
  function runLink(crpId){
    const b=document.getElementById('crpSrpLinkBtn');
    if(b){b.disabled=true;setCrpLinkButtonContent(b,{busy:true});}
    let result;
    try{result=linkToCrpProject(crpId);}
    catch(err){console.error('Linking to the Chord Rider project failed',err);result={ok:false,error:'Linking failed ('+(err?.message||err)+'). Tap Link SRP to try again.'};}
    refreshCrpLinkUi();
    const song=String(state.project?.name||'').trim()||'This song';
    if(!result.ok){showLinkNotice(result.error,{sticky:true});return false;}
    showLinkNotice(`“${song}” is linked to the Chord Rider / Baby DAW project “${result.name}”. Its chords are on your lyric lines in order, through every section (Undo removes them), and BPM, capo and key now stay in sync.`+(result.moved?` “${result.moved.name}” is no longer linked to it.`:''));
    return true;
  }

  // ---------------------------------------------------------------- project chooser
  // Shown when Chord Rider has no project open (or the open one belongs to another song).
  let linkChooser=null;
  function chooserKeydown(e){if(e.key==='Escape'){e.preventDefault();closeLinkChooser();}}
  function closeLinkChooser(){
    if(!linkChooser)return;
    linkChooser.remove();
    linkChooser=null;
    document.removeEventListener('keydown',chooserKeydown,true);
    unlockBodyScroll();
  }
  function crpProjectsForLink(){
    const openId=openCrpProjectId(),lastId=String(handoff()?.payload?.crpProjectId||'');
    return (readJson('crp-projects',[])||[])
      .filter(p=>p&&String(p.id??'')&&(!p.archived||String(p.id)===openId))
      .map(p=>{
        const id=String(p.id);
        return {id,name:String(p.name||'').trim()||'Untitled',updatedAt:Number(p.updatedAt)||0,open:id===openId,last:id===lastId,linkedTo:otherSongLinkedTo(id)};
      })
      .sort((a,b)=>(b.open-a.open)||(b.last-a.last)||(b.updatedAt-a.updatedAt)||a.name.localeCompare(b.name));
  }
  function openChordRider(){
    closeLinkChooser();
    location.href=new URL(canonicalSuiteRoot()+'index.html?workspace=chord-rider',location.origin).href;
  }
  function openLinkChooser(){
    closeLinkChooser();
    const song=String(state.project?.name||'').trim()||'this song';
    const items=crpProjectsForLink();
    const modal=document.createElement('div');
    modal.id='srpLinkChooser';
    modal.className='archiveModal show';
    modal.setAttribute('role','dialog');
    modal.setAttribute('aria-modal','true');
    modal.setAttribute('aria-labelledby','srpLinkChooserTitle');
    const card=document.createElement('div');
    card.className='archiveCard';
    // Same look as the app's other pickers; the text colour is set here because the dark skins
    // give modal text a light colour (skins that restyle .archiveCard still win: no !important).
    card.style.cssText='background:#15191f;color:#f4f0e7;border:1px solid rgba(233,196,106,.55);';
    const head=document.createElement('div');
    head.className='archiveHead';
    const title=document.createElement('div');
    title.className='archiveTitle';title.id='srpLinkChooserTitle';
    title.textContent='Link to a Chord Rider / Baby DAW project';
    const close=document.createElement('button');
    close.type='button';close.className='authClose';close.setAttribute('aria-label','Close');close.textContent='×';
    close.addEventListener('click',closeLinkChooser);
    head.append(title,close);
    const intro=document.createElement('div');
    intro.className='archiveControls srpLinkChooserIntro';
    intro.style.cssText='display:block;font-size:14px;font-weight:800;line-height:1.35;';
    const signedIn=typeof cloudSignedIn==='function'&&cloudSignedIn();
    const openItem=items.find(it=>it.open);
    const why=openItem?.linkedTo?`“${openItem.name}”, open in Chord Rider, is linked to “${openItem.linkedTo.name}”; picking it moves the link to this song.`:'Chord Rider has no project open right now.';
    intro.textContent=items.length
      ?`${why} Pick the project to link with “${song}”. Its chords go onto your lyric lines in order, through every section (your lyrics stay; Undo removes them), and BPM, capo and key stay in sync.`
      :`There are no Chord Rider / Baby DAW projects on this device yet. Open Chord Rider, build or open a project and save it, then come back to “${song}” and tap Link SRP.`+(signedIn?' Projects saved in your account download when Chord Rider opens.':'');
    const list=document.createElement('div');
    list.className='archiveList';
    if(items.length){
      for(const it of items){
        const row=document.createElement('button');
        row.type='button';row.className='archiveRow srpLinkChoice';row.dataset.crpProjectId=it.id;
        const name=document.createElement('span');
        name.className='archiveRowName';name.textContent=it.name;
        const meta=document.createElement('span');
        meta.className='archiveRowMeta';
        meta.textContent=[it.open?'Open in Chord Rider':(it.last?'Last opened':''),it.linkedTo?`Linked to “${it.linkedTo.name}”`:''].filter(Boolean).join(' · ');
        row.append(name,meta);
        row.addEventListener('click',()=>{closeLinkChooser();runLink(it.id);});
        list.appendChild(row);
      }
    }else{
      const empty=document.createElement('div');
      empty.className='archiveEmpty';
      empty.textContent='No Chord Rider projects yet';
      list.appendChild(empty);
    }
    const foot=document.createElement('div');
    foot.className='archiveControls srpLinkChooserActions';
    const cancel=document.createElement('button');
    cancel.type='button';cancel.className='authBtn secondary';cancel.textContent='Cancel';
    cancel.addEventListener('click',closeLinkChooser);
    const crp=document.createElement('button');
    crp.type='button';crp.className='authBtn';crp.textContent='Open Chord Rider';
    crp.addEventListener('click',openChordRider);
    foot.append(cancel,crp);
    card.append(head,intro,list,foot);
    modal.appendChild(card);
    modal.addEventListener('click',e=>{if(e.target===modal)closeLinkChooser();});
    document.body.appendChild(modal);
    linkChooser=modal;
    lockBodyScroll();
    wireModalInnerScroller(modal,list);
    document.addEventListener('keydown',chooserKeydown,true);
    try{(list.querySelector('button')||crp).focus({preventScroll:true});}catch{}
  }
  // Link SRP / Unlink SRP button.
  function onLinkButton(){
    if(!state.project){showLinkNotice('Open a song first, then tap Link SRP.',{sticky:true});return;}
    if(persistentLinkForSrpProject(state.project,false)){
      const name=unlinkCurrentCrpSrp();
      showLinkNotice(`“${String(state.project?.name||'').trim()||'This song'}” is no longer linked${name?` to “${name}”`:''}. Its lyrics and chords stay as they are.`);
      return;
    }
    // The project open in Chord Rider / Baby DAW is linked straight away, unless it already
    // belongs to another song: then the user picks (so a link is never moved by surprise).
    const openId=openCrpProjectId();
    if(openId&&!otherSongLinkedTo(openId)){runLink(openId);return;}
    openLinkChooser();
  }
  // Background refresh of the open song from its saved CRP partner (storage event, focus,
  // startup). Linking itself only happens from the button (linkToCrpProject).
  function syncFromHandoff(){
    const savedRec=persistentLinkForSrpProject(state.project,false);
    if(!savedRec||!state.project||String(savedRec.srpProjectId||'')!==String(state.project.id||'')){refreshCrpLinkUi();return null;}
    const payload=crpPayloadFor(savedRec.crpProjectId);
    if(!payload?.crpProjectId)return null;
    const linked=importCrpStructure(payload,false);
    refreshCrpLinkUi();
    return linked;
  }

  // ---------------------------------------------------------------- hidden CRP playback engine
  // SRP is a separate page, so the CRP/BD audio engine is gone after navigation. A tiny hidden
  // same-origin copy of the main workspace is kept as the linked playback engine; calling its
  // CRPParts from the user's tap preserves browser audio permission.
  let linkedPlaybackFrame=null;
  function setLinkedPlaying(on){
    if(!!on===!!window.__SRP_LINKED_PLAYING)return;
    window.__SRP_LINKED_PLAYING=!!on;
    renderSheetTitleBar();
  }
  // Follow the engine's own play/stop (e.g. when it stops by itself) without polling.
  function observeLinkedPlayback(frame){
    const core=frame.contentWindow?.CRPCore;
    if(!core||typeof core.setPlaying!=='function'||core.__srpObserved)return;
    const setPlaying=core.setPlaying;
    core.setPlaying=function(on){const r=setPlaying.apply(this,arguments);setLinkedPlaying(on);return r;};
    core.__srpObserved=true;
  }
  function ensureLinkedPlaybackBridge(){
    if(lyricsOverlay||insideFrame)return null;
    if(linkedPlaybackFrame?.isConnected)return linkedPlaybackFrame;
    const f=document.createElement('iframe');
    f.id='crpLinkedPlaybackBridge';
    f.title='Linked Chord Rider playback engine';
    f.setAttribute('aria-hidden','true');
    f.tabIndex=-1;
    Object.assign(f.style,{position:'fixed',width:'1px',height:'1px',left:'-10000px',top:'-10000px',opacity:'0',pointerEvents:'none',border:'0'});
    f.src='../index.html?playbackBridge=1';
    f.addEventListener('load',()=>{try{observeLinkedPlayback(f);}catch(err){console.warn('Could not observe linked playback',err);}});
    document.body.appendChild(f);
    linkedPlaybackFrame=f;
    return f;
  }
  window.CRP_SRP_getLinkedPlaybackTiming=function(){
    try{return ensureLinkedPlaybackBridge()?.contentWindow?.CRPParts?.getPlaybackTiming?.()||null;}
    catch{return null;}
  };
  window.CRP_SRP_linkedPlaybackCommand=function(command){
    // Only the exact SRP<->CRP pair may use the hidden engine; unlinked songs play SRP's own chords.
    if(!exactLinkForCurrentProject()){setLinkedPlaying(false);return false;}
    const w=ensureLinkedPlaybackBridge()?.contentWindow;
    if(!w)return false;
    try{
      if(command==='play'){
        // Reload the saved CRP project right before Play so parts, BPM, drums and volumes are current.
        const linkedId=String(readLinkSession()?.crpProjectId||'');
        if(linkedId&&typeof w.CRPCore?.loadProjectById==='function')w.CRPCore.loadProjectById(linkedId);
      }
      const parts=w.CRPParts;
      if(!parts){setLinkedPlaying(false);return false;} // engine still starting: stay stopped, don't pretend
      observeLinkedPlayback(linkedPlaybackFrame);
      if(command==='play')parts.startPlayback?.();
      else if(command==='pause'||command==='stop')parts.stopPlayback?.();
      setLinkedPlaying(command==='play');
      return true;
    }catch(err){
      console.error('Linked CRP/BD playback failed',err);
      setLinkedPlaying(false);
      return false;
    }
  };

  // ---------------------------------------------------------------- wiring
  function reconcileLinkedWorkspace(){
    activateLinkForCurrentSrpProject();
    syncFromHandoff();
    applyCrpMetaToSrp();
    if(lyricsOverlay){goToSection('Full');setAutoScroll(false);}
  }
  if(!readLinkSession())setActiveLinkId('');
  document.getElementById('crpSrpLinkBtn')?.addEventListener('click',(e)=>{
    e.preventDefault();
    e.stopPropagation();
    try{onLinkButton();}
    catch(err){
      console.error('Link SRP failed',err);
      refreshCrpLinkUi();
      showLinkNotice('Link SRP failed ('+(err?.message||err)+'). Tap it to try again.',{sticky:true});
    }
  });
  if(transportChannel)transportChannel.onmessage=()=>applyCrpMetaToSrp();
  window.addEventListener('storage',e=>{
    const k=String(e.key||'');
    if(k===TRANSPORT_KEY||k.startsWith(CANONICAL_PREFIX)||k===LEGACY_LIVE_META_KEY||k.startsWith(LEGACY_UNIFIED_PREFIX)||k===LEGACY_HARD_SYNC_KEY||k.startsWith(SHARED_META_PREFIX)){applyCrpMetaToSrp();return;}
    if(k===LINKS_KEY||k===LINK_SESSION_KEY){refreshCrpLinkUi();renderSheetTitleBar();return;}
    if(k==='crp-projects'||k===HANDOFF_KEY)syncFromHandoff(); // CRP rows may have changed
  });
  const onAppReady=()=>{
    reconcileLinkedWorkspace();
    if(isCurrentCrpSrpLinked())ensureLinkedPlaybackBridge();
  };
  if(window.__SRP_INIT_DONE)setTimeout(onAppReady,0);
  else window.addEventListener('srp-init-done',onAppReady,{once:true});
  window.addEventListener('pageshow',e=>{normalizeWorkspaceLinks();if(e.persisted&&window.__SRP_INIT_DONE)reconcileLinkedWorkspace();});
  window.addEventListener('focus',()=>{if(window.__SRP_INIT_DONE)reconcileLinkedWorkspace();});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&window.__SRP_INIT_DONE)reconcileLinkedWorkspace();});
  normalizeWorkspaceLinks();
  // Publish the live number fields and save synchronously before leaving SRP for CRP/BD.
  const flushSrpTransport=()=>{
    if(!state.project)return;
    publishSrpTransport();
    flushLibrary();
  };
  document.querySelectorAll('a.workspace-mode-btn').forEach(a=>{
    if(!String(a.getAttribute('href')||'').includes('/song-rider/'))a.addEventListener('pointerdown',flushSrpTransport,true);
  });
  document.getElementById('srpTrackMasterBtn')?.addEventListener('pointerdown',flushSrpTransport,true);
  window.addEventListener('pagehide',flushSrpTransport);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushSrpTransport();});
  window.addEventListener('message',e=>{
    if(e.origin!==location.origin)return;
    if(e.data?.type==='srp-show-full-song')goToSection('Full');
    if(e.data?.type==='crp-playback-state')setLinkedPlaying(!!e.data.playing);
  });
})();

// v3.0.0: end Song Rider Pro main application IIFE. Transport sync is owned by the bridge above.
})();



