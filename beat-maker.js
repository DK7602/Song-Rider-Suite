(() => {
  'use strict';

  // Older builds kept an unsaved beat here; the core's draft slot now holds it.
  const LEGACY_DRAFT_KEY = 'crp-beat-draft-v1';
  const VERSION = 3;
  const DRUM_OUTPUT_SCALE = .18;
  const SCRIPT_URL = document.currentScript?.src || new URL('beat-maker.js', window.location.href).href;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

  const DRUMS = [
    ['kick1','Kick 1','assets/drums/kick-1.wav'],
    ['kick2','Kick 2','assets/drums/kick-2.wav'],
    ['kick3','Kick 3','assets/drums/kick-3.wav'],
    ['snare1','Snare 1','assets/drums/snare-1.wav'],
    ['snare2','Snare 2','assets/drums/snare-2.wav'],
    ['snare3','Snare 3','assets/drums/snare-3.wav'],
    ['snare4','Snare 4','assets/drums/snare-4.wav'],
    ['snare5','Snare 5','assets/drums/snare-5.wav'],
    ['chh','Closed Hat','assets/drums/closed-hat.wav'],
    ['ohh','Open Hat','assets/drums/open-hat.wav'],
    ['ride','Ride','assets/drums/ride.wav'],
    ['rideBell','Ride Bell','assets/drums/ride-bell.wav'],
    ['crash','Crash','assets/drums/crash.wav'],
    ['tomHi','High Tom','assets/drums/tom-high.wav'],
    ['tomMid','Mid Tom','assets/drums/tom-mid.wav'],
    ['tomLow','Low Tom','assets/drums/tom-low.wav'],
    ['clap','Clap','assets/drums/clap.wav'],
    ['rim','Rim','assets/drums/rim.wav'],
    ['shaker','Shaker','assets/drums/shaker.wav'],
    ['tamb','Tambourine','assets/drums/tambourine.wav'],
    ['cowbell','Cowbell','assets/drums/cowbell.wav'],
    ['conga','Conga','assets/drums/conga.wav']
  ];
  const RES = {8:8,16:4,32:2,64:1}; // canonical grid = 64th notes, 64 per 4/4 bar
  // Feel: the pattern plays at half speed (each bar of the pattern lasts two bars of the song, so the
  // snare on 2 and 4 lands on 3), as written, or at double speed (two pattern bars in one song bar).
  const FEELS = ['half','normal','double'];
  function feelRate(p){ return p?.feel==='half' ? .5 : p?.feel==='double' ? 2 : 1; }
  // The pattern steps (canonical 64ths) that sound during song step `songStep`, each with where it
  // falls inside that step (0–1): half time plays every other song step, double time two per step.
  function patternStepsIn(songStep,rate){
    if(rate===1) return [[songStep,0]];
    const a=songStep*rate,b=(songStep+1)*rate,out=[];
    for(let p=Math.ceil(a-1e-9);p<b-1e-9;p++) out.push([p,p/rate-songStep]);
    return out;
  }
  // Swing: the off-beat 8th is pushed late (light 60%, shuffle a full triplet, so 16ths 1-e-& become
  // triplets) or, with 16th swing, every off-beat 16th. Returns how many canonical steps late the hit
  // at `step` (0–63 in its bar) sounds; the grid and the saved steps stay straight.
  const SWINGS=['straight','light','shuffle','swing16'];
  const SWING_AMT={light:.6,shuffle:2/3,swing16:.58};
  function swingSteps(p,step){
    const s=SWING_AMT[p?.swing];if(!s)return 0;
    const span=p.swing==='swing16'?8:16,x=(((step%span)+span)%span)/span,w=x<=.5?x*2*s:s+(x-.5)*2*(1-s);
    return (w-x)*span;
  }

  let audioCtx = null;
  let buffers = new Map();
  let loading = null;
  let currentBar = 0;
  let copiedBar = null;
  let previewing = false;
  // Preview and the song's drums run on separate timers: previewing a pattern or
  // closing the editor must never stop the drums of a playing song.
  let previewTimer = null;
  let mainTimer = null;
  // Bumped by every transport start and stop, so a start still waiting for the
  // samples is dropped once the song has stopped or started again.
  let mainGen = 0;
  let previewStep = 0;
  let previewNextTime = 0;
  let mainPlaying = false;
  let mainGainScale = 1;
  let mainStep = 0;
  let mainNextTime = 0;
  let mainArrangement = null;
  let mainArrangementRangeStart = 0;
  let mainArrangementRangeEnd = null;
  let mainArrangementCanLoop = true, mainArrangementForceLoop = false;
  let eventEditCommit = null;
  let eventEditClose = null;
  let eventEditPriorBeat = null;
  let beat = freshBeat();
  let beatUpdatedAt=0;

  function freshBeat(){
    const tracks = {};
    DRUMS.forEach(([id]) => tracks[id] = Array.from({length:16}, () => []));
    return {version:VERSION, enabled:true, muted:false, solo:false, bars:1, resolution:16, feel:'normal', swing:'straight', gain:.50, tracks};
  }
  function normalizeBeat(src){
    const b = freshBeat();
    if(!src || typeof src !== 'object') return b;
    b.enabled = src.enabled !== false;
    b.muted = src.muted === true;
    b.solo = src.solo === true;
    b.bars = clamp(+src.bars || 1, 1, 16);
    b.resolution = [8,16,32,64].includes(+src.resolution) ? +src.resolution : 16;
    b.feel = FEELS.includes(src.feel) ? src.feel : 'normal';
    b.swing = SWINGS.includes(src.swing) ? src.swing : 'straight';
    const sourceGain = Number.isFinite(+src.gain) ? +src.gain : .50;
    const sourceVersion = +src.version || 1;
    // v3: the UI still reads 0–100%, but the drum WAVs now run through a
    // fixed output scale so 40–60% is a useful musical range instead of ~7%.
    // Preserve the approximate heard loudness of already-saved v2 beats.
    if(sourceVersion < 2){
      const v2Gain = sourceGain * .65;
      b.gain = Math.max(0, Math.min(1, v2Gain / DRUM_OUTPUT_SCALE));
    }else if(sourceVersion < 3){
      b.gain = Math.max(0, Math.min(1, sourceGain / DRUM_OUTPUT_SCALE));
    }else{
      b.gain = Math.max(0, Math.min(1, sourceGain));
    }
    DRUMS.forEach(([id]) => {
      const bars = src.tracks && Array.isArray(src.tracks[id]) ? src.tracks[id] : [];
      b.tracks[id] = Array.from({length:16}, (_,bar) => {
        const arr = Array.isArray(bars[bar]) ? bars[bar] : [];
        return [...new Set(arr.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < 64))].sort((a,c)=>a-c);
      });
    });
    return b;
  }
  function clamp(n,a,b){ return Math.max(a,Math.min(b,n)); }
  // The beat lives in memory; the core loads it per project id (loadProject) and
  // saves it as part of the project capture (getBeat), so this module never reads
  // or writes crp-projects itself.
  function loadBeatFromProject(p){
    beatUpdatedAt = Number(p?.beatMakerUpdatedAt||p?.updatedAt||0)||0;
    beat = normalizeBeat(p?.beatMaker);
    currentBar = clamp(currentBar,0,beat.bars-1);
    updateMainControls();
    if($('crpBeatModal')?.classList.contains('open')) renderEditor();
  }
  function persistBeatIntoProject(){
    const now=Date.now();
    beatUpdatedAt=now;
    // When Track Master opens the Beat Maker for one drum region, that region owns
    // the edit.  Do not overwrite the project's legacy/global Beat Maker pattern.
    // The callback stores the edited snapshot in the selected drum event instead.
    if(typeof eventEditCommit==='function'){
      try{eventEditCommit(JSON.parse(JSON.stringify(normalizeBeat(beat))));}catch(e){console.warn('Could not commit drum region edit',e);}
      window.CRPCore?.scheduleAutoSave?.();
      return true;
    }
    // Keep Baby DAW Beat Maker and Track Master drum rail in lockstep.
    // Track Master owns region placement; Beat Maker owns the primary region pattern.
    try{window.CRPParts?.syncBeatMakerMaster?.(normalizeBeat(beat));}catch(e){console.warn('Could not sync Beat Maker to Track Master',e);}
    // The core autosave captures getBeat() into the open project (or the unsaved draft).
    window.CRPCore?.scheduleAutoSave?.();
    return true;
  }
  // Volume, mute, solo and Drums on/off are the Drums track's mix, not part of a
  // drum pattern. Changing them changes only these values (and, for the volume,
  // the gain each Track Master region plays at). They never write a pattern, so a
  // copy of the beat that is not the song's real drums (not loaded yet, saved by an
  // older build, blank) can never replace the song's drums.
  function mixOf(b){ return {gain:clamp(Number(b?.gain)||0,0,1), muted:b?.muted===true, solo:b?.solo===true, enabled:b?.enabled!==false}; }
  function applyMix(next){
    const m={};
    if(next && Number.isFinite(Number(next.gain))) m.gain=clamp(Number(next.gain),0,1);
    if(next && 'muted' in next) m.muted=next.muted===true;
    if(next && 'solo' in next) m.solo=next.solo===true;
    if(next && 'enabled' in next) m.enabled=next.enabled!==false;
    Object.assign(beat,m);
    // While a Track Master region is open in the editor, `beat` is that region's
    // copy; the song's beat comes back when the editor closes, with this mix.
    if(eventEditPriorBeat) Object.assign(eventEditPriorBeat,m);
    beatUpdatedAt=Date.now();
    updateMainControls();
    const mix=mixOf(eventEditPriorBeat||beat);
    try{window.CRPParts?.syncDrumMix?.(mix);}catch(e){console.warn('Could not apply the drum mix to Track Master',e);}
    return mix;
  }
  // Big pattern changes are undoable through the core's undo history. While a
  // Track Master drum region is being edited the history belongs to the song, so
  // ask before replacing the region instead.
  function beforeBigChange(question){
    if(typeof eventEditCommit==='function') return window.confirm(question);
    window.CRPCore?.recordUndo?.({beat:true});
    return true;
  }
  function countHits(){
    let n=0; DRUMS.forEach(([id])=>{ for(let b=0;b<beat.bars;b++) n += beat.tracks[id][b].length; }); return n;
  }

  function injectUi(){
    if($('crpBeatBtn')) return;
    const playRow = document.querySelector('.play-row');
    if(!playRow) return;
    const wrap = document.createElement('div');
    wrap.className='crp-beat-controls';
    wrap.innerHTML = `
      <button id="crpBeatBtn" class="crp-beat-btn" type="button">Beat</button>
      <label class="check-label"><input id="crpDrumsToggle" type="checkbox" checked> Drums</label>
      <label class="crp-volume-main">Vol <input id="crpDrumVolume" type="range" min="0" max="100" step="1" value="42"><span id="crpDrumVolumeValue">42%</span></label>`;
    playRow.insertAdjacentElement('afterend', wrap);

    const modal = document.createElement('div');
    modal.id='crpBeatModal'; modal.className='crp-beat-modal';
    modal.innerHTML = `
      <div class="crp-beat-panel" role="dialog" aria-modal="true" aria-label="Beat Maker">
        <div class="crp-beat-head">
          <h2>🥁 Beat Maker</h2>
          <label class="crp-beat-tool">Bars <select id="crpBarsSelect">${Array.from({length:16},(_,i)=>`<option>${i+1}</option>`).join('')}</select></label>
          <label class="crp-beat-tool">Grid <select id="crpResolution"><option value="8">1/8</option><option value="16">1/16</option><option value="32">1/32</option><option value="64">1/64</option></select></label>
          <label class="crp-beat-tool" title="Half time plays the pattern at half speed (one pattern bar lasts two song bars); double time plays it twice as fast">Feel <select id="crpFeel"><option value="half">Half time</option><option value="normal">Normal</option><option value="double">Double time</option></select></label>
          <label class="crp-beat-tool" title="Swing plays the off-beats late: light swing, a triplet shuffle (jazz, blues), or 16th swing (hip hop, funk, house). The grid stays straight.">Swing <select id="crpSwing"><option value="straight">Straight</option><option value="light">Light swing</option><option value="shuffle">Shuffle (triplet)</option><option value="swing16">16th swing</option></select></label>
          <label class="crp-beat-tool crp-volume-tool">Volume <input id="crpBeatVolume" type="range" min="0" max="100" step="1" value="42"><span id="crpBeatVolumeValue">42%</span></label>
          <button id="crpBeatClose" type="button" aria-label="Close Beat Maker">✕</button>
        </div>
        <div class="crp-beat-body">
          <div id="crpBarTabs" class="crp-bar-tabs"></div>
          <div class="crp-grid-wrap"><div id="crpBeatGrid" class="crp-grid"></div></div>
        </div>
        <div class="crp-randomizer">
          <strong>🎲 Beat Generator</strong>
          <label>Genre <select id="crpBeatGenre">${Object.keys(BEAT_STYLES).sort().map(g=>`<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select></label>
          <label>Style <select id="crpBeatStyle"></select></label>
          <label>Complexity <select id="crpBeatComplexity">
            <option value="simple">Simple</option>
            <option value="medium" selected>Medium</option>
            <option value="busy">Busy</option>
          </select></label>
          <button id="crpRandomizeBeat" class="accent" type="button">🎲 Randomize Beat</button>
          <button id="crpFillLastBar" type="button">🥁 Fill Last Bar</button>
        </div>
        <div class="crp-beat-foot">
          <button id="crpPreview" type="button">▶ Preview</button>
          <button id="crpCopyBar" type="button">Copy</button>
          <button id="crpPasteBar" type="button">Paste</button>
          <button id="crpDuplicateBar" type="button">Duplicate</button>
          <button id="crpClearBar" class="crp-danger" type="button">Clear</button>
          <button id="crpBeatUndo" type="button" title="Undo the last beat change" disabled>↶ Undo</button>
          <span id="crpBeatStatus" class="crp-beat-status"></span>
          <span class="spacer"></span>
          <button id="crpBeatSave" class="accent" type="button">OK / Save Beat</button>
        </div>
      </div>`;
    document.body.appendChild(modal);

    $('crpBeatBtn').addEventListener('click', openEditor);
    $('crpBeatClose').addEventListener('click', closeEditor);
    modal.addEventListener('click', e => { if(e.target===modal) closeEditor(); });
    $('crpBeatSave').addEventListener('click', ()=>{ persistBeatIntoProject(); closeEditor(); updateMainControls(); });
    $('crpDrumsToggle').addEventListener('change', e=>{ applyMix({enabled:e.target.checked}); window.CRPCore?.scheduleAutoSave?.(); });
    const setVolume = value => {
      beat.gain = clamp(+value / 100, 0, 1);
      updateVolumeControls();
      applyMix({gain:beat.gain}); window.CRPCore?.scheduleAutoSave?.(); // the mix only: no pattern is written
    };
    $('crpDrumVolume').addEventListener('input', e=>setVolume(e.target.value));
    $('crpBeatVolume').addEventListener('input', e=>setVolume(e.target.value));
    $('crpBarsSelect').addEventListener('change', e=>{ beat.bars=clamp(+e.target.value,1,16); currentBar=clamp(currentBar,0,beat.bars-1); renderEditor(); persistBeatIntoProject(); });
    $('crpResolution').addEventListener('change', e=>{ beat.resolution=+e.target.value; renderGrid(); persistBeatIntoProject(); });
    $('crpFeel').addEventListener('change', e=>{ beat.feel=FEELS.includes(e.target.value)?e.target.value:'normal'; persistBeatIntoProject(); if(previewing){stopPreview();startPreview();} status(beat.feel==='half'?'Half time: each pattern bar lasts two song bars.':beat.feel==='double'?'Double time: the pattern plays twice as fast.':'Normal time.'); });
    $('crpSwing').addEventListener('change', e=>{ beat.swing=SWINGS.includes(e.target.value)?e.target.value:'straight'; persistBeatIntoProject(); if(previewing){stopPreview();startPreview();} status(({straight:'Straight time.',light:'Light swing: the off-beat 8ths lean late.',shuffle:'Shuffle: 8ths and 16ths play as triplets.',swing16:'16th swing: the off-beat 16ths lean late.'})[beat.swing]); });
    $('crpBeatGenre').addEventListener('change', e=>{ fillStyleOptions(e.target.value); rememberStyle(); });
    $('crpBeatStyle').addEventListener('change', rememberStyle);
    applyRememberedStyle();
    $('crpPreview').addEventListener('click', ()=> previewing ? stopPreview() : startPreview());
    $('crpCopyBar').addEventListener('click', copyBar);
    $('crpPasteBar').addEventListener('click', pasteBar);
    $('crpDuplicateBar').addEventListener('click', duplicateBar);
    $('crpClearBar').addEventListener('click', clearBar);
    $('crpRandomizeBeat').addEventListener('click', randomizeBeat);
    $('crpFillLastBar').addEventListener('click', fillLastBar);
    $('crpBeatUndo').addEventListener('click', ()=>window.CRPCore?.undo?.());
    document.addEventListener('keydown', e=>{ if(e.key==='Escape' && modal.classList.contains('open')) closeEditor(); });

    updateMainControls();
  }

  function updateVolumeControls(){
    const pct=Math.round(beat.gain*100);
    const main=$('crpDrumVolume'), editor=$('crpBeatVolume');
    if(main){
      main.value=String(pct);
      main.style.setProperty('--crp-volume-fill',`${pct}%`);
    }
    if($('crpDrumVolumeValue')) $('crpDrumVolumeValue').textContent=`${pct}%`;
    if(editor){
      editor.value=String(pct);
      editor.style.setProperty('--crp-volume-fill',`${pct}%`);
    }
    if($('crpBeatVolumeValue')) $('crpBeatVolumeValue').textContent=`${pct}%`;
  }
  function updateMainControls(){
    if($('crpDrumsToggle')) $('crpDrumsToggle').checked=beat.enabled;
    updateVolumeControls();
    if($('crpBeatBtn')){
      const hits=countHits();
      $('crpBeatBtn').classList.toggle('has-beat', hits>0);
      $('crpBeatBtn').textContent = hits ? `Beat (${beat.bars} bar${beat.bars===1?'':'s'})` : 'Beat';
    }
  }
  function openEditor(){
    // Edit the song's drums: its first Track Master region, which is what plays.
    try{window.CRPParts?.syncDrumMasterToBeatMaker?.();}catch(e){console.warn('Could not load the song\'s drums into Beat Maker',e);}
    applyRememberedStyle(); renderEditor(); $('crpBeatModal').classList.add('open');
    $('crpBeatClose')?.focus();
  }
  function closeEditor(){
    stopPreview(); $('crpBeatModal')?.classList.remove('open');
    if(eventEditCommit){
      try{eventEditCommit(JSON.parse(JSON.stringify(normalizeBeat(beat))));}catch{}
      const close=eventEditClose,prior=eventEditPriorBeat;eventEditCommit=null;eventEditClose=null;eventEditPriorBeat=null;
      if(prior){beat=normalizeBeat(prior);currentBar=clamp(currentBar,0,beat.bars-1);updateMainControls();}
      try{close?.();}catch{}
    }
  }
  function renderEditor(){
    $('crpBarsSelect').value=String(beat.bars); $('crpResolution').value=String(beat.resolution); if($('crpFeel')) $('crpFeel').value=beat.feel||'normal'; if($('crpSwing')) $('crpSwing').value=beat.swing||'straight'; updateVolumeControls();
    renderBarTabs(); renderGrid();
    $('crpBeatStatus').textContent=`${countHits()} hits • BPM ${getBpm()}`;
  }
  function renderBarTabs(){
    const wrap=$('crpBarTabs'); wrap.innerHTML='';
    for(let i=0;i<beat.bars;i++){
      const b=document.createElement('button'); b.type='button'; b.className='crp-bar-tab'+(i===currentBar?' active':''); b.textContent=`Bar ${i+1}`; b.setAttribute('aria-pressed',String(i===currentBar));
      b.onclick=()=>{currentBar=i; renderBarTabs(); renderGrid();}; wrap.appendChild(b);
    }
  }
  function renderGrid(){
    const grid=$('crpBeatGrid'); if(!grid) return; grid.innerHTML='';
    const stride=RES[beat.resolution]||4; const cells=64/stride;
    DRUMS.forEach(([id,label])=>{
      const row=document.createElement('div'); row.className='crp-drum-row';
      const name=document.createElement('div'); name.className='crp-drum-name';
      name.innerHTML=`<button class="crp-audition" type="button" title="Hear ${label}" aria-label="Hear ${label}">▶</button><span>${label}</span>`;
      name.querySelector('button').onclick=()=>audition(id);
      const steps=document.createElement('div'); steps.className='crp-steps'; steps.style.gridTemplateColumns=`repeat(${cells},40px)`;
      const active=new Set(beat.tracks[id][currentBar]);
      for(let c=0;c<cells;c++){
        const canonical=c*stride; const s=document.createElement('button'); s.type='button'; s.className='crp-step';
        const quarter=16; if(canonical%quarter===0) s.classList.add('beat-edge');
        if(active.has(canonical)) s.classList.add('active');
        s.setAttribute('aria-label',`${label}, bar ${currentBar+1}, step ${c+1}`);
        s.setAttribute('aria-pressed',String(active.has(canonical)));
        s.dataset.canonical=String(canonical); s.dataset.drum=id;
        s.onclick=()=>toggleStep(id,canonical,s); steps.appendChild(s);
      }
      row.append(name,steps); grid.appendChild(row);
    });
  }
  function toggleStep(id,step,btn){
    const arr=beat.tracks[id][currentBar]; const i=arr.indexOf(step);
    if(i>=0) arr.splice(i,1); else {arr.push(step);arr.sort((a,b)=>a-b); audition(id,.58);}
    btn.classList.toggle('active',i<0); btn.setAttribute('aria-pressed',String(i<0)); $('crpBeatStatus').textContent=`${countHits()} hits • BPM ${getBpm()}`;
    persistBeatIntoProject();
  }
  function beatActiveBars(trackIds=DRUMS.map(([id])=>id)){
    const ids=new Set(trackIds);const out=[];for(let b=0;b<beat.bars;b++){if(DRUMS.some(([id])=>ids.has(id)&&(beat.tracks[id]?.[b]?.length||0)>0))out.push(b);}return out;
  }
  function beatActiveTracks(bars=Array.from({length:beat.bars},(_,i)=>i)){
    const bs=new Set(bars.map(Number));return DRUMS.map(([id])=>id).filter(id=>[...bs].some(b=>(beat.tracks[id]?.[b]?.length||0)>0));
  }
  function closeBeatBatchDialog(){document.getElementById('crpBeatBatchDialog')?.remove();}
  function openBeatBatchDialog({title,help='',showBars=true,showTracks=true,defaultBars=[],defaultTracks=[],destinationBars=false,defaultDestinationBars=[],confirmText='Apply',onConfirm}){
    closeBeatBatchDialog();const modal=document.createElement('div');modal.id='crpBeatBatchDialog';modal.className='bd-batch-backdrop';
    const bars=Array.from({length:beat.bars},(_,i)=>i),allBars=Array.from({length:16},(_,i)=>i),activeBars=beatActiveBars(),activeTracks=beatActiveTracks();
    const barHtml=bars.map(b=>`<label class="bd-batch-check${activeBars.includes(b)?' is-active':''}"><input type="checkbox" data-beat-bar="${b}" ${defaultBars.includes(b)?'checked':''}><span>Bar ${b+1}</span><small>${activeBars.includes(b)?'active':''}</small></label>`).join('');
    const trackHtml=DRUMS.map(([id,name])=>{const hits=bars.reduce((n,b)=>n+(beat.tracks[id]?.[b]?.length||0),0);return `<label class="bd-batch-check${hits?' is-active':''}"><input type="checkbox" data-beat-track="${id}" ${defaultTracks.includes(id)?'checked':''}><span>${name}</span><small>${hits?`${hits} hit${hits===1?'':'s'}`:''}</small></label>`;}).join('');
    const destSet=new Set(defaultDestinationBars.map(Number));
    const destinationHtml=destinationBars?allBars.map(b=>`<label class="bd-batch-check"><input type="checkbox" data-beat-destination="${b}" ${destSet.has(b)?'checked':''}><span>Bar ${b+1}</span></label>`).join(''):'';
    const barSection=showBars?`<div class="bd-batch-section"><div class="bd-batch-section-head"><strong>Source bars</strong><div class="bd-batch-quick"><button type="button" data-bars-active>Active bars</button><button type="button" data-bars-all>All bars</button><button type="button" data-bars-none>None</button></div></div><div class="bd-batch-grid">${barHtml}</div></div>`:'';
    const trackSection=showTracks?`<div class="bd-batch-section"><div class="bd-batch-section-head"><strong>Drum tracks</strong><div class="bd-batch-quick"><button type="button" data-tracks-active>Active tracks</button><button type="button" data-tracks-all>All tracks</button><button type="button" data-tracks-none>None</button></div></div><div class="bd-batch-grid">${trackHtml}</div></div>`:'';
    const destinationSection=destinationBars?`<div class="bd-batch-section"><div class="bd-batch-section-head"><strong>Destination bars</strong><div class="bd-batch-quick"><button type="button" data-dest-current>Current</button><button type="button" data-dest-all>All 16</button><button type="button" data-dest-none>None</button></div></div><div class="bd-batch-grid">${destinationHtml}</div><p class="subtle tiny">Choose one, several, or all destination bars. When more destination bars are selected than source bars, the copied bar pattern repeats across them.</p></div>`:'';
    modal.innerHTML=`<div class="bd-batch-card" role="dialog" aria-modal="true" aria-label="${title}"><h3>${title}</h3>${help?`<p class="subtle tiny">${help}</p>`:''}${barSection}${trackSection}${destinationSection}<div class="bd-batch-actions"><button type="button" data-cancel>Cancel</button><button type="button" class="accent" data-confirm>${confirmText}</button></div></div>`;
    document.body.appendChild(modal);const barChecks=()=>[...modal.querySelectorAll('[data-beat-bar]')],trackChecks=()=>[...modal.querySelectorAll('[data-beat-track]')],destChecks=()=>[...modal.querySelectorAll('[data-beat-destination]')];
    const setBars=vals=>{const set=new Set(vals.map(Number));barChecks().forEach(c=>c.checked=set.has(Number(c.dataset.beatBar)));};
    const setTracks=vals=>{const set=new Set(vals.map(String));trackChecks().forEach(c=>c.checked=set.has(String(c.dataset.beatTrack)));};
    const setDestinations=vals=>{const set=new Set(vals.map(Number));destChecks().forEach(c=>c.checked=set.has(Number(c.dataset.beatDestination)));};
    modal.querySelector('[data-bars-active]')?.addEventListener('click',()=>setBars(activeBars));modal.querySelector('[data-bars-all]')?.addEventListener('click',()=>barChecks().forEach(c=>c.checked=true));modal.querySelector('[data-bars-none]')?.addEventListener('click',()=>barChecks().forEach(c=>c.checked=false));
    modal.querySelector('[data-tracks-active]')?.addEventListener('click',()=>{const chosen=barChecks().filter(c=>c.checked).map(c=>Number(c.dataset.beatBar));setTracks(beatActiveTracks(chosen.length?chosen:activeBars));});modal.querySelector('[data-tracks-all]')?.addEventListener('click',()=>trackChecks().forEach(c=>c.checked=true));modal.querySelector('[data-tracks-none]')?.addEventListener('click',()=>trackChecks().forEach(c=>c.checked=false));
    modal.querySelector('[data-dest-current]')?.addEventListener('click',()=>setDestinations([currentBar]));modal.querySelector('[data-dest-all]')?.addEventListener('click',()=>destChecks().forEach(c=>c.checked=true));modal.querySelector('[data-dest-none]')?.addEventListener('click',()=>destChecks().forEach(c=>c.checked=false));
    modal.querySelector('[data-cancel]').onclick=closeBeatBatchDialog;modal.addEventListener('click',e=>{if(e.target===modal)closeBeatBatchDialog();});
    modal.querySelector('[data-confirm]').onclick=()=>{const pickedBars=barChecks().filter(c=>c.checked).map(c=>Number(c.dataset.beatBar)),pickedTracks=trackChecks().filter(c=>c.checked).map(c=>String(c.dataset.beatTrack)),pickedDestinations=destChecks().filter(c=>c.checked).map(c=>Number(c.dataset.beatDestination));if(showBars&&!pickedBars.length){status('Choose at least one source bar');return;}if(showTracks&&!pickedTracks.length){status('Choose at least one drum track');return;}if(destinationBars&&!pickedDestinations.length){status('Choose at least one destination bar');return;}closeBeatBatchDialog();onConfirm?.({bars:pickedBars,tracks:pickedTracks,destinationBars:pickedDestinations});};
  }
  function makeBeatClip(bars,tracks){
    let sourceBars=[...new Set(bars.map(Number))].filter(b=>b>=0&&b<16).sort((a,b)=>a-b),trackIds=[...new Set(tracks.map(String))];if(!sourceBars.length||!trackIds.length)return null;
    // If the user picked "All bars" but only a smaller region contains hits, trim
    // empty leading/trailing bars while preserving any intentional gaps inside the phrase.
    const activeSelected=sourceBars.filter(b=>trackIds.some(id=>(beat.tracks[id]?.[b]?.length||0)>0));
    if(activeSelected.length){const first=activeSelected[0],last=activeSelected[activeSelected.length-1];sourceBars=sourceBars.filter(b=>b>=first&&b<=last);}
    const minBar=sourceBars[0],offsets=sourceBars.map(b=>b-minBar),data={};let hits=0;
    for(const id of trackIds){data[id]={};for(const b of sourceBars){const arr=[...(beat.tracks[id]?.[b]||[])];data[id][b-minBar]=arr;hits+=arr.length;}}
    return {version:3,minBar,spanBars:sourceBars[sourceBars.length-1]-minBar+1,sourceBars,offsets,trackIds,data,hits};
  }
  function applyBeatClipToBars(clip,destinationBars){
    if(!clip?.version)return false;const dests=[...new Set((destinationBars||[]).map(Number))].filter(b=>b>=0&&b<16).sort((a,b)=>a-b);if(!dests.length)return false;
    const offsets=(clip.offsets||[]).length?clip.offsets:[0];
    if(!beforeBigChange('Paste over these bars of the drum region?'))return false;
    for(let i=0;i<dests.length;i++){
      const dest=dests[i],off=offsets[i%offsets.length];
      for(const id of clip.trackIds||[]){if(!beat.tracks[id])continue;beat.tracks[id][dest]=[...(clip.data?.[id]?.[off]||[])];}
    }
    beat.bars=Math.max(beat.bars,Math.max(...dests)+1);currentBar=dests[0];renderEditor();persistBeatIntoProject();return true;
  }
  function copyBar(){
    const activeBars=beatActiveBars(),defaultBars=activeBars.includes(currentBar)?[currentBar]:(activeBars.length?activeBars:[currentBar]),defaultTracks=beatActiveTracks(defaultBars);
    openBeatBatchDialog({title:'Copy Beat Maker',help:'Choose the source bars and drum tracks to copy. Empty leading/trailing bars are ignored automatically.',defaultBars,defaultTracks:defaultTracks.length?defaultTracks:beatActiveTracks(activeBars),confirmText:'Copy',onConfirm:({bars,tracks})=>{const clip=makeBeatClip(bars,tracks);if(!clip||!clip.hits){status('No drum hits are inside that selection');return;}copiedBar=clip;status(`Copied ${clip.hits} hit${clip.hits===1?'':'s'} from ${clip.sourceBars.length} source bar${clip.sourceBars.length===1?'':'s'} / ${tracks.length} track${tracks.length===1?'':'s'}`);}});
  }
  function pasteBar(){
    if(!copiedBar?.version){status('Copy Beat Maker bars first');return;}
    openBeatBatchDialog({title:'Paste Beat Maker',help:`Choose exactly where the copied ${copiedBar.sourceBars.length}-bar pattern should go. Pick one bar, several bars, or All 16.`,showBars:false,showTracks:false,destinationBars:true,defaultDestinationBars:[currentBar],confirmText:'Paste',onConfirm:({destinationBars})=>{if(applyBeatClipToBars(copiedBar,destinationBars))status(`Pasted the copied pattern across ${destinationBars.length} destination bar${destinationBars.length===1?'':'s'}`);}});
  }
  function duplicateBar(){
    const activeBars=beatActiveBars(),defaultBars=activeBars.includes(currentBar)?[currentBar]:(activeBars.length?activeBars:[currentBar]),defaultTracks=beatActiveTracks(defaultBars);
    openBeatBatchDialog({title:'Duplicate Beat Maker',help:'Choose the source bars/tracks, then choose one, several, or all destination bars. The source pattern repeats across every checked destination bar.',defaultBars,defaultTracks:defaultTracks.length?defaultTracks:beatActiveTracks(activeBars),destinationBars:true,defaultDestinationBars:[Math.min(15,currentBar+1)],confirmText:'Duplicate',onConfirm:({bars,tracks,destinationBars})=>{const clip=makeBeatClip(bars,tracks);if(!clip||!clip.hits){status('No drum hits are inside that source selection');return;}if(applyBeatClipToBars(clip,destinationBars))status(`Duplicated ${clip.hits} source hit${clip.hits===1?'':'s'} across ${destinationBars.length} destination bar${destinationBars.length===1?'':'s'}`);}});
  }
  function clearBar(){
    const activeBars=beatActiveBars(),defaultBars=activeBars.includes(currentBar)?[currentBar]:(activeBars.length?activeBars:[currentBar]),defaultTracks=beatActiveTracks(defaultBars);
    openBeatBatchDialog({title:'Clear Beat Maker',help:'Only hits on the checked bars and checked drum tracks are removed.',defaultBars,defaultTracks:defaultTracks.length?defaultTracks:beatActiveTracks(activeBars),confirmText:'Clear selected',onConfirm:({bars,tracks})=>{if(!beforeBigChange('Clear these hits from the drum region?'))return;let removed=0;for(const id of tracks){for(const b of bars){removed+=beat.tracks[id]?.[b]?.length||0;if(beat.tracks[id])beat.tracks[id][b]=[];}}renderEditor();persistBeatIntoProject();status(`Cleared ${removed} hit${removed===1?'':'s'} from ${bars.length} bar${bars.length===1?'':'s'} / ${tracks.length} track${tracks.length===1?'':'s'}`);}});
  }
  function status(s){ if($('crpBeatStatus')) $('crpBeatStatus').textContent=s; }


  // --- Genre / Style beat library -------------------------------------------
  // The same genres and styles as Scale Rider. Each style lists drum parts for
  // Simple (s), Medium (m, adds to s) and Busy (b, adds to m); an array is a set
  // of variations to pick from. A part is a pattern string across one bar:
  // 4 chars = quarters, 8 = 8ths, 16 = 16ths, 32 = 32nds. 'x' is a hit, '?' a hit
  // half the time (fresh every bar), '|' starts the next bar's pattern. K and S
  // are the style's kick and snare; '' removes a part. sw is the swing it plays
  // with (shuffle turns 16ths 1-e-& into triplets), fill the kind of fill,
  // crash the complexity from which bar 1 opens with a crash, roll trap hat rolls.
  const E='xxxxxxxx',Q='xxxx',B4='.x.x',B8='..x...x.',B16='....x.......x...',H='xxxxxxxxxxxxxxxx',
    JR='x...x.x.x...x.x.',FT='....x.......x...',TRI='xxx.xxx.xxx.xxx.',OFF8='.x.x.x.x',DEM='...x..x....x..x.',
    GUIRA='x.xxx.xxx.xxx.xx',BELL12='x.x..xx..x..x.x.',CLAVE32='x.....x.....x...|....x...x.......',
    CLAVE23='....x...x.......|x.....x.....x...',BOSSA='x..x..x...x..x..',TUMBAO='....x.......x.x.',
    H16S='x.xxx.xxx.xxx.xx',H16O='xx.xxx.xxx.xxx.x';
  const BEAT_STYLES={
    Classical:{kit:['kick1','snare1'],styles:{
      Baroque:{fill:'timpani',s:{tomLow:'x.x.'},m:{tomLow:'x...x...',tomMid:'..x...x.'},b:{tomLow:'x..xx...x..xx...',tomMid:'..x...x.'}},
      Classical:{fill:'timpani',crash:'b',s:{tomLow:'x.x.'},m:{tomLow:'x.x.',tomMid:'.x.x',tamb:''},b:{tomLow:'x.x.x.xx',tomMid:'.x.x',K:'x...'}},
      Romantic:{fill:'timpani',crash:'m',s:{tomLow:'x...'},m:{tomLow:'x...x...',K:'x...'},b:{tomLow:'x...x...x...xxxx',K:'x.x.',crash:'x...'}}}},
    Country:{kit:['kick1','snare1'],styles:{
      Traditional:{sw:'light',fill:'rock',s:{K:'x.x.',rim:B4,chh:E},m:{S:B4,rim:''},b:{K:'x...x.?.',S:'....x..?....x...',tamb:B4}},
      Modern:{fill:'rock',crash:'m',s:{K:'x.x.',S:B4,chh:E},m:{K:'x.....x.x.......',tamb:B4},b:{K:'x.....x.x.....x.',chh:H16S,ohh:'..............x.'}},
      Outlaw:{sw:'shuffle',fill:'jazz',s:{K:'x.x.',S:B4,chh:E},m:{K:'x...x..x',S:B8},b:{S:'....x.?.....x.?.',ride:E,chh:FT}}}},
    Cultural:{kit:['kick1','snare1'],styles:{
      African:{sw:'shuffle',fill:'perc',s:{cowbell:BELL12,K:'x.x.',shaker:TRI},m:{conga:'..x...x...x.x.x.',rim:'......x.......x.'},b:{conga:'.xx..xx..xx..xx.',tomLow:'x.....x.........',K:'x.....x.x.......'}},
      Arabic:{fill:'perc',s:[{K:'x...x...',rim:'.x.x..x.'}],m:[{K:'x...x...',rim:'.x.x..x.',tamb:E},{K:'xx..x...',rim:'...x..x.',tamb:E},{K:'x..xx...',rim:'.x....x.',tamb:E}],b:{tamb:H,conga:'x...x...',rim:'..x..xx...x.x.x.'}},
      Chinese:{fill:'perc',crash:'m',s:{tomLow:'x...x...',rim:'..x...x.'},m:{tomLow:'x..xx...',rim:'xx.x..x.'},b:{tomLow:'x.x.xx..x.x.x...',rim:'x.xxx.x.x.xxx.x.',tomMid:'.......x'}},
      Indian:{sw:'light',fill:'perc',s:{tomLow:'xx....x.',conga:'x.xxx.xx',rim:'.....x..'},m:{shaker:E},b:{conga:'x.xxx.xxx.xxx.xx',shaker:H,K:'x.......x.......'}},
      Japanese:{fill:'perc',crash:'b',s:{tomLow:'x.x.',rim:B4},m:{tomLow:'x..x..x.',tomMid:'....x.x.',rim:'x.x.x.x.'},b:{tomLow:'x..x..x...x.x.xx',tomMid:'..x...x.xx..x...',tomHi:'....x...',rim:E}},
      Latin:{fill:'latin',s:{rim:CLAVE32,conga:TUMBAO,shaker:E},m:{cowbell:Q,K:'x.........x.....'},b:{shaker:H,tomHi:'..............xx',conga:'..x.x.x...x.x.xx'}}}},
    EDM:{kit:['kick2','snare2'],styles:{
      House:{sw:'swing16',fill:'edm',crash:'m',s:{K:Q,clap:B4,ohh:OFF8},m:{chh:H16O,tamb:B4},b:{rim:'...x..x....x..x.',conga:'......x.....x.x.',shaker:H}},
      Techno:{fill:'edm',crash:'m',s:{K:Q,ohh:OFF8},m:{chh:H,clap:B4},b:{rim:'..x..x..x.....x.',ride:E}},
      Trance:{fill:'edm',crash:'s',s:{K:Q,ohh:OFF8,clap:B4},m:{chh:H},b:{ride:E,S:B4}},
      Dubstep:{kit:['kick3','snare4'],fill:'edm',crash:'m',s:{K:'x.........x.....',S:'........x.......',chh:E},m:{chh:'x.xxx.x.x.xxx.x.',K:'x.........x..x..'},b:{roll:1,K:'x.....x...x..x..',ohh:'..............x.',clap:'........x.......'}},
      'Future Bass':{kit:['kick3','snare2'],fill:'trap',crash:'m',s:{K:'x.....x...x.....',S:'........x.......',chh:E},m:{clap:'........x.......',chh:'x.xxx.xxx.xxx.xx'},b:{roll:1,ohh:'......x.......x.',K:'x.....x...x..x..'}},
      'Drum & Bass':{kit:['kick1','snare2'],fill:'edm',crash:'m',s:{K:'x.........x.....',S:B16,chh:E},m:{S:'....x..?....x...',chh:'x.xxx.x.x.xxx.x.'},b:{K:'x.x.......x.....',S:'....x..x.x..x..?',ride:E,chh:''}},
      Synthwave:{kit:['kick2','snare2'],fill:'rock',crash:'m',s:{K:'x.x.',S:B4,chh:E},m:{K:Q,clap:B4,chh:H},b:{tamb:B4,ohh:'..............x.',tomHi:'..............xx'}}}},
    Metal:{kit:['kick1','snare1'],styles:{
      Heavy:{fill:'metal',crash:'s',s:{K:'x...x...',S:B8,chh:E},m:{K:'x.x.x.x.x.x.x.x.',ride:E,chh:''},b:{K:'x.xxx.xxx.xxx.xx',crash:Q,ride:''}},
      Thrash:{fill:'metal',crash:'s',s:{K:'x.x.x.x.',S:OFF8,chh:E},m:{K:'x.x.x.x.',S:OFF8,crash:'x...',chh:E},b:{K:H,S:B4,crash:Q,chh:''}},
      Doom:{fill:'rock',crash:'s',s:{K:'x...',S:'..x.',ride:Q},m:{K:'x..x....x.......',crash:'x...'},b:{K:'x.x..x..x...x...',tomLow:'..............xx'}},
      Metalcore:{fill:'metal',crash:'s',s:{K:'x.x.x.x.',S:B4,chh:E},m:[{K:H16S,S:B4,crash:Q,chh:''},{K:'xx..x...xx.x....',S:'........x.......',crash:'x...x...',chh:''}],b:{K:H,S:B4,crash:Q,chh:''}},
      Progressive:{fill:'metal',crash:'m',s:{K:'x.....x.x.......',S:B16,ride:E},m:{K:'x..x..x..x..x.x.',rideBell:'x..x..x.',ride:'x.x.x.x.'},b:{K:'x..x..x..x..x.xx',S:'....x..?....x.x.',rideBell:'x..x..x..x..x.x.'}}}},
    Pop:{kit:['kick1','snare2'],styles:{
      Contemporary:{fill:'rock',crash:'m',s:{K:'x...x...',S:B8,chh:E},m:{K:'x.....x.x.......',clap:B16,shaker:OFF8},b:{chh:H16S,ohh:'..............x.',K:'x.....x.x.....x.'}},
      Ballad:{fill:'soft',crash:'b',s:{K:'x...',rim:B4,chh:Q},m:{K:'x.......x.x.....',chh:E},b:{S:B4,rim:'',ohh:'..............x.',tomLow:'..........?.....'}},
      Dance:{kit:['kick2','snare2'],fill:'edm',crash:'s',s:{K:Q,clap:B4,chh:E},m:{ohh:OFF8,chh:H16O,S:B4},b:{tamb:B4,shaker:H}},
      'K-Pop':{kit:['kick2','snare2'],fill:'edm',crash:'s',s:{K:'x.....x.x.......',S:B16,clap:B16,chh:E},m:{K:'x..x..x.x.....x.',chh:H16S,ohh:'......x.......x.'},b:{roll:1,K:'x..x..x.x.x...x.',S:'....x..?....x..x'}},
      'Indie Pop':{fill:'rock',crash:'m',s:{K:'x...x...',S:B8,chh:E},m:{K:'x..x..x.',tamb:B8,shaker:H},b:{tomLow:E,chh:'',ohh:OFF8}},
      'Synth-Pop':{kit:['kick2','snare2'],fill:'rock',crash:'m',s:{K:'x.x.',S:B4,chh:E},m:{K:'x.....x.x.......',clap:B4,chh:H},b:{ohh:OFF8,tamb:B4,chh:H16O}}}},
    Rap:{kit:['kick2','snare3'],styles:{
      'Hip Hop':{sw:'swing16',fill:'hiphop',s:{K:'x.........x.....',S:B16,chh:E},m:[{K:'x......x..x.....',chh:'x.x?x.x?x.x?x.x?',clap:'....?.......?...'},{K:'x.....x...x..x..',chh:'x.x?x.x?x.x?x.x?'}],b:{K:'x.x....x..x..x..',chh:'x?xxx?xxx?xxx?xx',ohh:'......x.......?.',rim:'..........?.....'}},
      'Boom Bap':{kit:['kick1','snare5'],sw:'swing16',fill:'hiphop',s:{K:'x......x..x.....',S:B16,chh:E},m:[{K:'x......x..x.....',rim:'..........?.....'},{K:'x.x.......x..x..'},{K:'x.....x...x...?.'}],b:{chh:'x.x?x.x?x.x?x.x?',ohh:'..............x.',K:'x.x....x.xx...x.'}},
      'G-Funk':{kit:['kick1','snare2'],sw:'swing16',fill:'hiphop',s:{K:'x.........x.....',S:B16,clap:B16,chh:E},m:{K:'x......xx.x.....',chh:H,ohh:'......?.......?.',tamb:B16},b:{K:'x..x...x..x..x..',cowbell:'..x...?...x...?.',conga:'...x...x...x...x'}},
      Trap:{kit:['kick3','snare4'],fill:'trap',s:{K:'x.....x...x.....',S:'........x.......',chh:E},m:[{chh:H,roll:1,K:'x.....x...x..x..',clap:'........?.......',ohh:'..............?.'},{chh:H,roll:1,K:'x..x......x.x...'},{chh:H,roll:1,K:'x.....x.x.....x.'}],b:{roll:2,K:'x..x..x...x..x.x',S:'........x......?'}},
      Drill:{kit:['kick3','snare4'],fill:'trap',s:{K:'x.........x.....',S:'........x.......',chh:'x..x..x.x..x..x.'},m:{K:'x.....x...x.....|x......x..x..x..',S:'........x.......|........x.....x.'},b:{roll:1,ohh:'......?.........',rim:'...?.......?....'}},
      'Lo-Fi':{kit:['kick1','snare5'],sw:'swing16',fill:'hiphop',s:[{K:'x......x..x.....',S:B16,chh:E},{K:'x......x..x.....',rim:B16,chh:E}],m:{chh:'x.x.x.x.x?x.x.x.',shaker:'..?...?...?...?.',K:'x......x..x..?..'},b:{K:'x.x....x..x..?..',ohh:'..............?.',rim:'..........?.....'}},
      Memphis:{kit:['kick3','snare3'],fill:'trap',s:{K:'x.........x.....',S:B16,chh:E,cowbell:'x..x..x...x..x..'},m:{chh:H,K:'x.....xx..x.....',cowbell:'x..x..x.x..x..x.'},b:{roll:1,K:'x.x...xx..x..x..'}}}},
    Worship:{kit:['kick1','snare1'],styles:{
      Gospel:{sw:'swing16',fill:'gospel',crash:'m',s:{K:'x.....x.x.......',S:B16,chh:E},m:{chh:H,S:'....x..?....x...',K:'x.....x.x..x....'},b:{K:'x..x..x.x..x..x.',S:'....x.?x....x.?x',ohh:'..............x.'}},
      'Contemporary Worship':{fill:'rock',crash:'m',s:{K:'x...x...',rim:B8,chh:E},m:{K:'x.....x.x.......',S:B16,rim:'',ride:E,chh:''},b:{K:Q,tomLow:E,tamb:B4}},
      'Black Gospel':{sw:'swing16',fill:'gospel',crash:'s',s:{K:'x.x.',S:B4,chh:E},m:{K:'x..x..x.x..x....',S:'....x..x....x.xx',chh:H,ohh:'..............x.'},b:{K:'x.xx..x.x.xx..x.',S:'....x..?.x..x..?',ohh:'......x.......x.'}},
      'Southern Gospel':{sw:'shuffle',fill:'jazz',s:{K:'x.x.',S:B4,chh:E},m:{K:'x..xx..x',S:B8,ride:'x.x.x.x.x.x.x.x.',chh:FT},b:{S:'..?.x.?...?.x.?.',tamb:B4}},
      'Urban Gospel':{kit:['kick2','snare2'],sw:'swing16',fill:'gospel',crash:'m',s:{K:'x......x..x.....',S:B16,clap:B16,chh:E},m:{chh:H,K:'x.x....x..x..x..',ohh:'..............?.'},b:{S:'....x..?.?..x...',chh:'x.xxx.xxx?xxx.xx',K:'x.x...xx..x..x..'}},
      'Praise & Worship':{fill:'rock',crash:'s',s:{K:'x.x.',S:B4,chh:E},m:{K:Q,ohh:OFF8,chh:'x.x.x.x.',tamb:B4},b:{chh:H16O,tomLow:'..............xx'}},
      'Traditional Hymns':{fill:'soft',crash:'b',s:{K:'x.x.',rim:B4},m:{ride:Q},b:{S:B4,rim:'',tomLow:'x...',ride:E}},
      'Modern Hymns':{fill:'rock',crash:'b',s:{K:'x...x...',rim:B8,chh:E},m:{K:'x.....x.x.......',S:B16,rim:'',ride:E,chh:''},b:{K:Q,tomLow:E}},
      'Worship Ballads':{fill:'soft',crash:'b',s:{K:'x...',rim:B4,chh:Q},m:{K:'x.......x.x.....',chh:E},b:{S:B4,rim:'',ride:E,chh:'',tomLow:'..x...x.'}},
      'Acoustic Worship':{fill:'soft',s:{K:'x...x...',rim:B8,shaker:E},m:{K:'x...x.x.',shaker:'x.x?x.x?x.x?x.x?',tamb:B8},b:{rim:'....x..?....x..?',conga:'......x.......x.'}},
      'Gospel Choir':{sw:'shuffle',fill:'gospel',crash:'m',s:{K:'x.x.',clap:B4,tamb:B4},m:{S:B4,chh:E,K:'x...x..x'},b:{ride:E,S:'....x.x.....x.x.',tamb:E}},
      'Contemporary Christian (CCM)':{fill:'rock',crash:'m',s:{K:'x...x...',S:B8,chh:E},m:{K:'x.....x.x.......',tamb:B4},b:{chh:H16S,ohh:'..............x.',K:'x.....x.x.....x.'}}}},
    Rock:{kit:['kick1','snare1'],styles:{
      Classic:{fill:'rock',crash:'m',s:{K:'x...x...',S:B8,chh:E},m:{K:'x.....x.x.......',ohh:'.......?'},b:{K:'x.....x.x.....x.',ride:E,chh:'',ohh:''}},
      Alternative:{fill:'rock',crash:'m',s:{K:'x...x...',S:B8,chh:E},m:{K:'x..x....x.x.....',ohh:E,chh:''},b:{K:'x..x..x.x.x...x.',S:'....x.......x..?',ride:E,ohh:''}},
      Punk:{fill:'rock',crash:'s',s:{K:'x...x...',S:B8,chh:E},m:{K:'x.x.x.x.',S:OFF8},b:{K:'x.xxx.xx',S:OFF8,crash:Q,chh:''}},
      Grunge:{fill:'rock',crash:'s',s:{K:'x...x...',S:B8,chh:E},m:{K:'x..x.x..',ohh:E,chh:''},b:{K:'x..x..x.x.x...x.',S:'....x.......x.x.',crash:'x...'}},
      'Hard Rock':{fill:'rock',crash:'s',s:{K:'x...x...',S:B8,chh:E},m:{K:'x.x.....x.x.....'},b:{K:'x.x...x.x.x...x.',ride:E,rideBell:Q,chh:''}},
      Progressive:{fill:'rock',crash:'m',s:{K:'x.....x.x.......',S:B16,chh:E},m:{K:'x..x..x...x..x..',S:'....x.......x..?',rideBell:'x..x..x.',chh:''},b:{K:'x..x..x.x..x..x.',S:'....x..?..x.x...',ride:E}},
      Indie:{fill:'rock',crash:'m',s:{K:'x...x...',S:B8,chh:E},m:[{K:'x.x...x.',tomLow:Q,tamb:B8},{K:Q,ohh:OFF8,chh:'x.x.x.x.'}],b:{K:'x..x..x.x.x.....',tomLow:E,chh:''}},
      'Pop Punk':{fill:'rock',crash:'s',s:{K:'x...x...',S:B8,chh:E},m:{K:'x..xx...'},b:[{K:'x.x.x.x.',S:OFF8,crash:Q,chh:''},{K:'x.xxx.x.',crash:Q,chh:''}]}}},
    'R&B':{kit:['kick2','snare2'],styles:{
      'Classic R&B':{kit:['kick1','snare1'],sw:'light',fill:'rock',s:{K:'x...x...',S:B8,chh:E,tamb:B8},m:{K:'x.....x.x.......',S:'....x..?....x...'},b:{chh:H16S,K:'x.....x.x..x....'}},
      '90s R&B':{kit:['kick2','snare3'],sw:'swing16',fill:'hiphop',s:{K:'x......x..x.....',S:B16,clap:B16,chh:'x.x.x.x.x.x.x.x.'},m:{K:'x..x...x..x.....',chh:H,rim:'..........?.....'},b:{K:'x..x..xx..x..x..',S:'....x..?....x..?',ohh:'..............x.',tamb:B16}},
      'Neo-Soul':{kit:['kick1','snare5'],sw:'swing16',fill:'hiphop',s:{K:'x......x..x.....',rim:B16,chh:E},m:{S:B16,rim:'',chh:'x.x?x.x?x.x?x.x?',K:'x......x.x...?..'},b:{S:'..?.x..?.?..x..?',ohh:'......?.......x.'}},
      'Contemporary R&B':{kit:['kick3','snare2'],fill:'trap',s:{K:'x.........x.....',S:'........x.......',chh:E},m:{chh:H,roll:1,K:'x......x..x.....'},b:{roll:2,K:'x..x...x..x..x..',rim:'....?.......?...'}},
      'Slow Jam':{kit:['kick1','snare2'],sw:'swing16',fill:'soft',s:{K:'x.......x.x.....',S:B16,chh:E},m:{chh:'x.x?x.x?x.x?x.x?',K:'x......xx.x.....',shaker:H},b:{ohh:'..............x.',rim:'..?.......?.....',tamb:B16}},
      'Alternative R&B':{kit:['kick3','snare5'],fill:'trap',s:{K:'x.........x.....',rim:'........x.......',chh:Q},m:{K:'x......x..x.....',S:'........x.......',rim:'...?......?.....',chh:'x.x?x.x.x.x?x.x.'},b:{roll:1,K:'x..x...x..x..?..',ohh:'......?.......?.'}}}},
    Soul:{kit:['kick1','snare1'],styles:{
      Motown:{sw:'light',fill:'rock',s:{K:'x.x.',S:B4,tamb:B4,chh:E},m:{K:'x..xx...',S:Q},b:{K:'x..xx..x',tamb:E}},
      'Southern Soul':{sw:'light',fill:'rock',s:{K:'x...x...',S:B8,chh:E},m:{K:'x.....x.x.......',tamb:B8},b:{K:'x..x..x.x..x....',S:'....x..?....x...'}},
      'Classic Soul':{sw:'light',fill:'rock',s:{K:'x.x.',S:B4,chh:E},m:{K:'x.....x.x.......',tamb:B4},b:{chh:H16S,K:'x.....x.x..x....',S:'....x..?....x...'}},
      'Philly Soul':{fill:'rock',crash:'m',s:{K:Q,S:B4,chh:E},m:{ohh:OFF8,chh:H16O,tamb:E},b:{conga:'...x..x....x..x.',shaker:H}}}},
    Funk:{kit:['kick1','snare1'],styles:{
      'Classic Funk':{sw:'swing16',fill:'rock',s:{K:'x.....x...x.....',S:B16,chh:'x.x.x.x.x.x.x.x.'},m:{K:'x.x.......x..x..',S:'....x..?.?..x..?',chh:'xxxxxxx.xxxxxxxx',ohh:'.......x........'},b:{S:'....x..x.x.x..x.',ohh:'.......x.......?'}},
      'P-Funk':{sw:'swing16',fill:'rock',s:{K:'x.....x...x.....',S:B16,chh:E},m:{K:'x..x..x...x.....',chh:'x.x.x.x.x.x.x.x.',clap:B16,ohh:'..............x.'},b:{K:'x..x..x..xx...x.',S:'....x..?....x.?.',cowbell:'...x..x...x...x.'}},
      Disco:{fill:'rock',crash:'m',s:{K:Q,S:B4,chh:E},m:{ohh:OFF8,chh:'x.x.x.x.',clap:B4},b:{chh:H16O,conga:'..x...x...x...x.',S:'....x..?....x...'}},
      Boogie:{kit:['kick2','snare2'],sw:'swing16',fill:'rock',s:{K:'x.....x.x.......',clap:B4,chh:E},m:{K:'x..x..x.x.......',chh:'x.x.x.x.x.x.x.x.',ohh:'..x...x...x...x.',S:B4},b:{tamb:H16S,K:'x..x..x.x..x..x.'}}}},
    Jazz:{kit:['kick1','snare1'],styles:{
      Standards:{sw:'shuffle',fill:'jazz',s:{ride:JR,chh:FT},m:{S:'......?.....?.?.',K:'x.........?.....'},b:{S:'..?...x...?...x.',K:'x.....?.....?...'}},
      Bebop:{sw:'shuffle',fill:'jazz',s:{ride:JR,chh:FT},m:{S:'......x...?.....',K:'..........?.....'},b:{S:'..x...x.?.x...x.',K:'x.....?...x.....'}},
      Modal:{sw:'shuffle',fill:'jazz',s:{ride:JR,chh:FT},m:{S:'..x.....x.?.....',K:'x.....x.........'},b:{ride:'x.x.x.x.x.x.x.x.',S:'.xx...x..xx...x.',tomHi:'.....x..........',tomLow:'.........x......'}},
      'Bossa Nova':{fill:'soft',s:{rim:BOSSA,K:'x..xx..xx..xx..x',chh:E},m:{shaker:H16S},b:{ride:E,chh:FT,conga:'......x.......x.'}},
      'Smooth Jazz':{kit:['kick1','snare2'],sw:'swing16',fill:'soft',s:{K:'x.....x.x.......',S:B16,chh:E},m:{chh:H,shaker:'x.x.x.x.x.x.x.x.'},b:{S:'....x..?....x..?',ohh:'..............x.',rideBell:'..x...x.'}},
      'Jazz Ballad':{sw:'shuffle',fill:'jazz',s:{ride:Q,chh:FT},m:{ride:JR,K:'x.......'},b:{S:'......?.....?...',tomLow:'..........x.....'}},
      'Gypsy Jazz':{sw:'shuffle',fill:'jazz',s:{K:'x.x.',rim:B4},m:{ride:JR,chh:FT},b:{S:'......?.....?...',K:'x.x.....?.......'}}}},
    Blues:{kit:['kick1','snare1'],styles:{
      '12-Bar':{sw:'shuffle',fill:'jazz',s:{K:'x.x.',S:B4,chh:E},m:{K:Q,S:'..?.x.?...?.x.?.'},b:{ride:E,chh:FT}},
      'Minor Blues':{sw:'shuffle',fill:'jazz',s:{K:'x.x.',S:B4,ride:E},m:{chh:FT,ride:'x.x.x.x.x.x.x.x.',K:'x.....x...?.....'},b:{S:'..?.x.?...?.x.?.',tomLow:'..............x.'}},
      'Slow Blues':{sw:'shuffle',fill:'jazz',s:{chh:TRI,K:'x.......x.......',S:B16},m:{K:'x.....x.x.......'},b:{ride:TRI,chh:FT,S:'....x.?.....x.x.',K:'x.....x.x.....x.'}},
      'Chicago Blues':{sw:'shuffle',fill:'jazz',s:{K:Q,S:B4,chh:E},m:{S:'..?.x.?...?.x.?.',tamb:B4},b:{ride:E,chh:FT}},
      'Delta Blues':{sw:'shuffle',fill:'soft',s:{K:'x.x.',rim:B4},m:{K:Q,shaker:E},b:{tamb:E,S:'......?.....x...'}},
      'Blues Rock':{sw:'light',fill:'rock',crash:'m',s:{K:'x...x...',S:B8,chh:E},m:{K:'x.....x.x.......',ride:E,chh:''},b:{K:'x.....x.x.x...x.',S:'....x..?....x...'}}}},
    Reggae:{kit:['kick1','snare1'],styles:{
      Roots:{sw:'light',fill:'reggae',s:{K:'..x.',rim:'..x.',chh:E},m:{chh:'x.xxx.x.x.xxx.x.',ohh:'..............?.'},b:{rim:'..x...?.',tomLow:'..............x.'}},
      Dancehall:{kit:['kick2','snare3'],fill:'reggae',s:{K:'x..x..x...x.....',clap:B16,chh:E},m:{rim:'..x..x....x..x..',chh:H},b:{K:'x..x..x.x..x..x.',ohh:'......?.......?.'}},
      Ska:{sw:'light',fill:'rock',s:{K:'x.x.',S:B4,chh:E},m:{ohh:OFF8,chh:'x.x.x.x.'},b:{K:Q,ride:E,chh:''}},
      'Lovers Rock':{sw:'light',fill:'reggae',s:{K:'..x.',rim:'..x.',chh:E},m:{K:'x.x.',rim:B4,chh:H16S},b:{shaker:H,ohh:'..............x.'}},
      Dub:{fill:'reggae',s:{K:'..x.',rim:'..x.',chh:'x.x.x.x.'},m:{S:'..x.',rim:'......?.',chh:OFF8},b:{K:Q,ohh:OFF8,chh:'',tomLow:'..............xx'}}}},
    Folk:{kit:['kick1','snare1'],styles:{
      Traditional:{fill:'soft',s:{K:'x.x.',tamb:B4},m:{rim:B4,shaker:E},b:{tomLow:'x...x...',S:B4,rim:''}},
      Americana:{sw:'light',fill:'rock',s:{K:'x...x...',rim:B8,chh:E},m:{K:'x.....x.x.......',S:B16,rim:'',tamb:B8},b:{tomLow:E,ride:E,chh:''}},
      Bluegrass:{fill:'soft',s:{K:'x.x.',rim:B4},m:{chh:E},b:{S:B4,rim:'',chh:H16S}},
      Celtic:{sw:'shuffle',fill:'perc',s:{tomLow:'x...x...x...x...',tomMid:'..x...x...x...x.'},m:{tomMid:'.xx..xx..xx..xx.',K:'x.......x.......'},b:{tamb:'x.x.x.x.x.x.x.x.'}},
      'Indie Folk':{fill:'soft',s:{K:'x.x.',clap:B4},m:{tamb:B4,tomLow:Q},b:{tomLow:E,shaker:H}}}},
    Latin:{kit:['kick1','snare1'],styles:{
      Reggaeton:{kit:['kick2','snare3'],fill:'edm',s:{K:Q,S:DEM},m:{chh:E,clap:'....?.......?...'},b:{chh:H,tomHi:'..............xx',ohh:'......?.........'}},
      Salsa:{fill:'latin',s:{rim:CLAVE23,conga:TUMBAO,cowbell:Q},m:{tomHi:'x.x.x.x.x.x.x.x.',shaker:E},b:{cowbell:'x.x.xx.xx.xxx.x.',K:'......x.......x.'}},
      Bachata:{fill:'latin',s:{shaker:GUIRA,conga:E},m:{K:'x.x.',conga:'x.xxx.x.x.xxx.x.'},b:{rim:B8,tomHi:'..............xx'}},
      Cumbia:{fill:'latin',s:{shaker:GUIRA,conga:OFF8,K:'x.x.'},m:{cowbell:Q,rim:B8},b:{tamb:B4,K:'x..xx..x'}},
      'Latin Pop':{kit:['kick2','snare2'],fill:'latin',crash:'m',s:{K:'x.x.',S:B4,shaker:E,conga:'......x.......x.'},m:{K:Q,S:DEM,chh:E},b:{chh:H,tomHi:'..............x.',shaker:''}}}},
    Afrobeats:{kit:['kick2','snare2'],styles:{
      Afrobeats:{sw:'swing16',fill:'perc',s:{K:'x.......x.......',rim:DEM,shaker:H16S},m:{clap:B16,conga:'..x.x...x.x.x...',K:'x.......x..x....'},b:{cowbell:'x.x..x.x.x..x.x.',tomHi:'..............x.'}},
      Amapiano:{sw:'swing16',fill:'perc',s:{K:Q,clap:B4,shaker:H16S},m:{tomLow:'x..x..x...x.x...',rim:'..x..x....x..x..'},b:{conga:'...x..x....x..x.',ohh:OFF8}},
      'Afro-Fusion':{sw:'swing16',fill:'perc',s:{K:'x.....x...x.....',rim:DEM,shaker:H16S},m:{clap:B16,conga:'..x...x...x.x...'},b:{tomHi:'..............x.',chh:'x.x.x.x.x.x.x.x.'}},
      Highlife:{sw:'light',fill:'perc',s:{cowbell:'x..x..x...x.x...',K:'x.......x.......',shaker:E},m:{S:B16,conga:'..x...xx..x...xx'},b:{chh:H16S,tomLow:'..............x.'}}}}
  };
  // Fills: parts from `from` (a canonical step) to the bar end; the pattern
  // string spreads evenly over that span. Hats, snares, toms and claps there
  // make way; kicks and hand percussion keep playing unless the fill sets them.
  const FILLS={
    rock:{s:{from:48,S:'x.x.',tomLow:'.x.x'},m:{from:48,S:'x.x.....',tomHi:'....x...',tomMid:'......x.',tomLow:'.......x'},b:{from:32,S:'x.xx....',tomHi:'....xx..',tomMid:'......x.',tomLow:'.......x'}},
    metal:{s:{from:48,S:'xxxx'},m:{from:48,S:'xx..',tomHi:'..x.',tomLow:'...x',K:'xxxx'},b:{from:32,S:'xxxx....',tomHi:'....xx..',tomMid:'......x.',tomLow:'.......x',K:E}},
    jazz:{s:{from:48,S:'x.x.'},m:{from:48,S:'x...',tomHi:'.x..',tomLow:'..x.',K:'..x.'},b:{from:32,S:'xxx.....',tomHi:'....x...',tomMid:'.....x..',tomLow:'......x.',K:'..x...x.'}},
    edm:{s:{from:48,S:'xxxx'},m:{from:32,S:'x.x.xxxx'},b:{from:0,S:'x...x...x...x...x.x.x.x.xxxxxxxx'}},
    trap:{s:{from:48,chh:'x.x.xxxx'},m:{from:48,chh:E,S:'......xx',K:'x...'},b:{from:32,chh:'x.x.x.x.xxxxxxxx',S:'x...........x.xx',K:'x.....x.........'}},
    hiphop:{s:{from:48,S:'x..x',K:'..x.'},m:{from:48,S:'x.xx',K:'..x.'},b:{from:48,S:'x.xx',tomLow:'.x..',K:'..x.',chh:E}},
    latin:{s:{from:48,tomHi:'x.x.',tomLow:'...x'},m:{from:48,tomHi:'xx..',tomMid:'..x.',tomLow:'...x'},b:{from:32,tomHi:'x.xxx...',tomMid:'.....xx.',tomLow:'.......x'}},
    reggae:{s:{from:48,S:'x.xx'},m:{from:48,S:'x.x.',tomHi:'.x..',tomLow:'...x'},b:{from:32,S:'x..x..x.',tomHi:'.x...x..',tomLow:'.......x'}},
    gospel:{s:{from:48,S:'x.xx'},m:{from:48,K:'x..x..x.',S:'.xx.xx.x'},b:{from:32,K:'x..x..x..x..x...',S:'.xx.xx.xx.xx.x..',tomHi:'..............x.',tomLow:'...............x'}},
    soft:{s:{from:48,S:'...x'},m:{from:48,S:'x...',tomHi:'..x.',tomLow:'...x'},b:{from:48,S:'x.x.....',tomHi:'....x...',tomMid:'.....x..',tomLow:'......x.'}},
    timpani:{s:{from:48,tomLow:'x.x.'},m:{from:48,tomLow:E},b:{from:32,tomLow:H}},
    perc:{s:{from:48,conga:'x.x.'},m:{from:48,conga:'xx..',tomHi:'..x.'},b:{from:32,conga:'xxx.....',tomHi:'....xx..',tomLow:'......x.'}}
  };
  // Older builds (and saved Studio links) name a style by one word.
  const LEGACY_STYLES={rock:['Rock','Classic'],pop:['Pop','Contemporary'],rap:['Rap','Hip Hop'],trap:['Rap','Trap'],boombap:['Rap','Boom Bap'],gfunk:['Rap','G-Funk']};

  // --- Style-aware beat generator -----------------------------------------
  // Patterns are written on the canonical 64-step grid:
  // 0,16,32,48 = quarter notes; 8-step spacing = eighth notes;
  // 4-step spacing = sixteenth notes; 2 = 32nds; 1 = 64ths.
  function addHit(id, bar, step){
    if(!beat.tracks[id] || bar < 0 || bar >= 16) return;
    step=((Math.round(step)%64)+64)%64;
    if(!beat.tracks[id][bar].includes(step)) beat.tracks[id][bar].push(step);
  }
  function chance(p){ return Math.random() < p; }
  function pick(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
  function addMany(id,bar,steps){ steps.forEach(s=>addHit(id,bar,s)); }
  function clearAllBeat(){
    DRUMS.forEach(([id])=>{ for(let b=0;b<16;b++) beat.tracks[id][b]=[]; });
  }
  function styleEntry(genre,style){
    const G=BEAT_STYLES[genre],st=G?.styles?.[style];
    return st?{...st,genre,style,kit:st.kit||G.kit}:null;
  }
  // 'Genre|Style', {genre,style}, or an older one-word style (rap, trap, ...).
  function resolveStyle(x){
    if(x&&typeof x==='object')return styleEntry(x.genre,x.style);
    const v=String(x||'');if(LEGACY_STYLES[v])return styleEntry(...LEGACY_STYLES[v]);
    const cut=v.indexOf('|');return cut>0?styleEntry(v.slice(0,cut),v.slice(cut+1)):null;
  }
  function chosenStyle(){ return styleEntry($('crpBeatGenre')?.value,$('crpBeatStyle')?.value)||styleEntry('Rap','Hip Hop'); }
  function fillStyleOptions(genre,style){
    const sel=$('crpBeatStyle'),G=BEAT_STYLES[genre];if(!sel||!G)return;
    const names=Object.keys(G.styles).sort();
    sel.innerHTML=names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');
    sel.value=names.includes(style)?style:names[0];
  }
  function setStyleChoice(st){
    if(!st||!$('crpBeatGenre'))return false;
    $('crpBeatGenre').value=st.genre;fillStyleOptions(st.genre,st.style);return true;
  }
  // The generator starts on the genre and style last picked in Scale Rider, unless one
  // was picked here since.
  const STYLE_KEY='crp-beat-style-v1',SCALE_RIDER_STYLE_KEY='scale-rider-last-style-v1';
  function readChoice(key){ try{const c=JSON.parse(localStorage.getItem(key)||'null');return c&&styleEntry(c.genre,c.style)?c:null;}catch{return null;} }
  function rememberStyle(){ try{localStorage.setItem(STYLE_KEY,JSON.stringify({genre:$('crpBeatGenre').value,style:$('crpBeatStyle').value,at:Date.now()}));}catch{} }
  function applyRememberedStyle(){
    const own=readChoice(STYLE_KEY),sr=readChoice(SCALE_RIDER_STYLE_KEY);
    const c=own&&sr?((Number(sr.at)||0)>(Number(own.at)||0)?sr:own):(own||sr);
    setStyleChoice(c?styleEntry(c.genre,c.style):styleEntry('Rap','Hip Hop'));
  }
  function pickOne(x){ return Array.isArray(x)?pick(x):(x||{}); }
  // One complexity's parts: Simple, plus Medium's, plus Busy's (one variation of each).
  function styleLayer(st,complexity){
    const L={...pickOne(st.s)};
    if(complexity!=='simple')Object.assign(L,pickOne(st.m));
    if(complexity==='busy')Object.assign(L,pickOne(st.b));
    return L;
  }
  function partId(st,k){ return k==='K'?st.kit[0]:k==='S'?st.kit[1]:k; }
  function writePart(id,bar,str,from=0){
    if(!str||!beat.tracks[id])return;
    const bars=str.split('|'),v=bars[bar%bars.length],stride=(64-from)/v.length;
    for(let i=0;i<v.length;i++)if(v[i]==='x'||(v[i]==='?'&&chance(.5)))addHit(id,bar,from+i*stride);
  }
  function hatRolls(bar,n,busy){
    for(let r=0;r<n;r++){
      const start=pick([12,28,44,52]);
      [0,2,4,6].forEach(x=>addHit('chh',bar,start+x));
      if(busy&&chance(.45))[0,1,2,3].forEach(x=>addHit('chh',bar,start+4+x));
    }
  }
  function grooveBar(bar,st,complexity,L=styleLayer(st,complexity)){
    for(const [k,v] of Object.entries(L))if(typeof v==='string')writePart(partId(st,k),bar,v);
    if(L.roll)hatRolls(bar,L.roll,complexity==='busy');
  }
  const LEVEL={simple:0,medium:1,busy:2,s:0,m:1,b:2};
  function addCrash(st,complexity,bar){
    if(!st.crash||LEVEL[complexity]<LEVEL[st.crash])return;
    addHit('crash',bar,0);
    ['chh','ohh','ride'].forEach(id=>{beat.tracks[id][bar]=beat.tracks[id][bar].filter(s=>s!==0);});
  }
  // In a fill the hats, ride, snares, toms and claps make way; kicks and hand
  // percussion keep playing unless the fill has its own.
  const FILL_KEEPS=new Set(['kick1','kick2','kick3','shaker','tamb','cowbell','conga','crash']);
  function addFillToBar(bar,st,complexity){
    const L=(FILLS[st.fill]||FILLS.rock)[complexity==='simple'?'s':complexity==='busy'?'b':'m'],from=L.from??48;
    const own=new Set(Object.keys(L).filter(k=>k!=='from').map(k=>partId(st,k)));
    DRUMS.forEach(([id])=>{ if(FILL_KEEPS.has(id)&&!own.has(id))return; beat.tracks[id][bar]=beat.tracks[id][bar].filter(s=>s<from); });
    for(const [k,v] of Object.entries(L))if(k!=='from')writePart(partId(st,k),bar,v,from);
  }
  // The finest grid the hits need (1/16 or 1/32; 64th rolls stay audible at 1/32).
  function fitResolution(){
    let res=16;DRUMS.forEach(([id])=>beat.tracks[id].forEach(bar=>{if(bar.some(s=>s%4))res=32;}));
    beat.resolution=res;
  }
  const SWING_LABEL={light:'light swing',shuffle:'shuffle',swing16:'16th swing'};
  function randomizeBeat(){
    const st=chosenStyle(),complexity=$('crpBeatComplexity')?.value||'medium';
    if(!beforeBigChange('Replace this drum region with a random beat?')) return;
    rememberStyle();
    clearAllBeat();
    const L=styleLayer(st,complexity);
    // Two-bar patterns (clave, drill) need two bars to be heard whole.
    if(beat.bars===1&&Object.values(L).some(v=>typeof v==='string'&&v.includes('|')))beat.bars=2;
    beat.swing=st.sw||'straight';
    for(let b=0;b<beat.bars;b++) grooveBar(b,st,complexity,L);
    addCrash(st,complexity,0);
    // Give multi-bar patterns a musical turnaround without making every bar busy.
    if(beat.bars>1 && complexity!=='simple') addFillToBar(beat.bars-1,st,complexity);
    fitResolution();
    currentBar=0;
    renderEditor();
    persistBeatIntoProject();
    status(`${st.genre} • ${st.style} • ${complexity} • ${beat.bars} bar${beat.bars===1?'':'s'}${beat.swing!=='straight'?` • ${SWING_LABEL[beat.swing]}`:''} generated`);
  }
  function fillLastBar(){
    const st=chosenStyle(),complexity=$('crpBeatComplexity')?.value||'medium';
    const bar=Math.max(0,beat.bars-1);
    if(!beforeBigChange('Add a fill to the last bar of this drum region?')) return;
    // If the last bar is empty, make a groove first, then add the fill.
    const hasHits=DRUMS.some(([id])=>beat.tracks[id][bar].length);
    if(!hasHits){ if(!countHits()) beat.swing=st.sw||'straight'; grooveBar(bar,st,complexity); }
    addFillToBar(bar,st,complexity);
    if(RES[beat.resolution]>2) fitResolution();
    currentBar=bar;
    renderEditor();
    persistBeatIntoProject();
    status(`${st.style} fill added to Bar ${bar+1}`);
  }

  function getBpm(){ return clamp(+($('bpmInput')?.value||92),40,240); }
  // Drums share the suite's audio clock and master limiter (window.CRPAudio from app.js).
  function drumOutput(){ return window.CRPAudio ? window.CRPAudio.master() : audioCtx.destination; }
  // Song hits queued ahead but not sounding yet. Stop, Pause, a seek or Preview
  // cancels them, so drums from the old position do not play on for the look-ahead.
  const mainQueued=new Set();
  // Song drums (not Preview or the editor's taps) go through the Drums track's
  // effects, or a region's own, when Baby DAW routes them (window.CRPMusicFx).
  function songDrumOutput(regionId){ return window.CRPMusicFx?.drumDestination?.(audioCtx,regionId) || drumOutput(); }
  function playBuffer(id,time,gain,queue=null,regionId=null){
    const buf=buffers.get(id); if(!buf||!audioCtx) return false;
    const src=audioCtx.createBufferSource(), g=audioCtx.createGain(); src.buffer=buf; g.gain.value=gain; src.connect(g).connect(queue===mainQueued?songDrumOutput(regionId):drumOutput()); src.start(time);
    if(queue){src.__at=time;queue.add(src);src.onended=()=>queue.delete(src);}
    return true;
  }
  // Each audible song kick is reported so the song's Pump can duck the other
  // tracks at exactly that time (live here, from the region data in export).
  const KICKS=new Set(['kick1','kick2','kick3']);
  function reportKick(time,regionId=null){ try{window.CRPMusicFx?.onKick?.(audioCtx,time,regionId);}catch{} }
  function cancelQueuedMainHits(){
    const now=audioCtx?.currentTime||0;
    for(const src of mainQueued)if(src.__at>now){try{src.stop();}catch{}}
    mainQueued.clear();
    try{window.CRPMusicFx?.onKickCancel?.(audioCtx,now);}catch{}
  }
  async function ensureDrums(){
    if(!audioCtx) audioCtx=window.CRPAudio ? window.CRPAudio.context() : new (window.AudioContext||window.webkitAudioContext)();
    if(audioCtx.state==='suspended') await audioCtx.resume();
    if(buffers.size===DRUMS.length) return;
    if(loading) return loading;

    // Resolve samples relative to beat-maker.js. This is safer on GitHub Pages
    // where the app may live inside a repository sub-folder.
    loading=Promise.allSettled(DRUMS.map(async([id,,url])=>{
      const resolved = new URL(url, SCRIPT_URL).href;
      const r=await fetch(resolved, {cache:'no-store'});
      if(!r.ok) throw new Error(`${url} (${r.status})`);
      const a=await r.arrayBuffer();
      const buf=await audioCtx.decodeAudioData(a);
      buffers.set(id,buf);
      return id;
    })).then(results=>{
      const failed=[];
      results.forEach((result,i)=>{
        if(result.status==='rejected') failed.push(DRUMS[i][2]);
      });
      if(failed.length){
        console.error('Beat Maker missing/invalid samples:', failed);
        const first=failed[0].split('/').pop();
        status(`Missing sample: ${first}${failed.length>1 ? ` (+${failed.length-1})` : ''}`);
      }else{
        status(`${countHits()} hits • BPM ${getBpm()}`);
      }
      return failed;
    }).finally(()=>loading=null);
    return loading;
  }
  function hit(id,time,gain=1){ playBuffer(id,time,beat.gain*DRUM_OUTPUT_SCALE*gain); }
  async function audition(id,gain=.78){ try{await ensureDrums();hit(id,audioCtx.currentTime+.01,gain)}catch(e){console.error(e);status(`Drum error: ${e.message||e}`);} }
  function scheduleCanonicalStep(absStep,time,barIndex,gainScale=1,pattern=beat,queue=null){
    const pat=normalizeBeat(pattern),step=((absStep%64)+64)%64,gain=pat.gain*DRUM_OUTPUT_SCALE*gainScale;let kick=false;
    time+=swingSteps(pat,step)*stepSeconds()/feelRate(pat);
    DRUMS.forEach(([id])=>{ if(pat.tracks[id][barIndex]?.includes(step)&&playBuffer(id,time,gain,queue)&&KICKS.has(id)&&gain>0) kick=true; });
    if(kick&&queue===mainQueued) reportKick(time);
  }
  function arrangementHitCount(events){
    let n=0;for(const ev of Array.isArray(events)?events:[]){const pat=normalizeBeat(ev?.pattern);DRUMS.forEach(([id])=>{for(let b=0;b<pat.bars;b++)n+=pat.tracks[id][b].length;});}return n;
  }
  function scheduleArrangementStep(absStep,time,gainScale=1){
    const songBeat=absStep/16;
    for(const ev of Array.isArray(mainArrangement)?mainArrangement:[]){
      const start=Math.max(0,Number(ev?.startBeat)||0),dur=Math.max(0,Number(ev?.durationBeats)||0),end=start+dur;if(songBeat<start-1e-6||songBeat>=end-1e-6)continue;
      const pat=normalizeBeat(ev?.pattern),offset=Number(ev?.patternOffsetBeats)||0,patternSteps=Math.max(64,Math.max(1,pat.bars)*64),rawStep=Math.round((songBeat-start+offset)*16);
      const gain=pat.gain*DRUM_OUTPUT_SCALE*gainScale,regionId=ev?.id??null;
      for(const [p,frac] of patternStepsIn(rawStep,feelRate(pat))){
        const localCanonical=((p%patternSteps)+patternSteps)%patternSteps,bar=Math.floor(localCanonical/64),step=localCanonical%64,at=time+(frac+swingSteps(pat,step)/feelRate(pat))*stepSeconds();let kick=false;
        DRUMS.forEach(([id])=>{ if(pat.tracks[id][bar]?.includes(step)&&playBuffer(id,at,gain,mainQueued,regionId)&&KICKS.has(id)&&gain>0) kick=true; });
        if(kick) reportKick(at,regionId);
      }
    }
  }
  function stepSeconds(){ return (60/getBpm())/16; } // one 64th = quarter/16
  // v3.3.54 — drums need enough scheduled headroom to survive UI/layout work.
  // 100ms was easy to starve when Track Master redrew waveforms or a SoundFont
  // decoded on mobile. WebAudio still fires these hits sample-accurately once queued.
  const LOOKAHEAD=.55;
  // A song step that is already this late (the page stalled for longer than the
  // look-ahead) is skipped: scheduling it would fire every missed hit at once.
  const LATE_STEP=.03;
  function startPreviewScheduler(){
    clearInterval(previewTimer);
    previewTimer=setInterval(()=>{
      if(!audioCtx) return;
      while(previewNextTime < audioCtx.currentTime+LOOKAHEAD){
        for(const [p,frac] of patternStepsIn(previewStep,feelRate(beat))){
          const bar=Math.floor(p/64)%beat.bars; scheduleCanonicalStep(p,previewNextTime+frac*stepSeconds(),bar,1);
          markPlayingStep(bar,p%64);
        }
        previewStep++; previewNextTime+=stepSeconds();
      }
    },25);
  }
  function startMainScheduler(){
    clearInterval(mainTimer);
    mainTimer=setInterval(()=>{
      if(!audioCtx) return;
      while(mainNextTime < audioCtx.currentTime+LOOKAHEAD){
        if(mainArrangement) repeatAtSongEnd();
        // While Beat Maker previews a pattern, the song's drums keep counting
        // silently so they come back on the beat when the preview stops.
        if(!previewing && mainNextTime>=audioCtx.currentTime-LATE_STEP){
          if(mainArrangement) scheduleArrangementStep(mainStep,mainNextTime,mainGainScale);
          else for(const [p,frac] of patternStepsIn(mainStep,feelRate(beat))){const bar=Math.floor(p/64)%beat.bars; scheduleCanonicalStep(p,mainNextTime+frac*stepSeconds(),bar,mainGainScale,beat,mainQueued);}
        }
        mainStep++; mainNextTime+=stepSeconds();
      }
    },25);
  }
  function loopsAt(end){
    const start=Math.max(0,Number(mainArrangementRangeStart)||0);
    return !!mainArrangement&&Number.isFinite(end)&&end>start&&mainArrangementCanLoop&&(mainArrangementForceLoop||!!$('loopToggle')?.checked);
  }
  // Repeat returns to the song start at the exact moment the transport does, also
  // when the song end is not on the drum grid (vocal clips, dragged end marker).
  // Rounding it to the grid moved the drums against the song on every pass.
  function repeatAtSongEnd(){
    const end=Number(mainArrangementRangeEnd);if(!loopsAt(end)||mainStep/16<end-1e-6)return;
    const start=Math.max(0,Number(mainArrangementRangeStart)||0),beatSec=stepSeconds()*16,over=mainStep/16-end;
    // Just crossed the end: time it exactly. The end moved behind the playhead
    // (edit during playback): repeat now, as the transport does.
    const endTime=mainNextTime-(over<1/16?over*beatSec:0);
    placeMainStep(start,endTime);
  }
  // The first drum step at or after song beat `pos`, which sounds at `time`; so a
  // song started between two grid steps (seek, pause/resume) stays on the beat.
  function placeMainStep(pos,time){
    const first=Math.ceil(pos*16-1e-6);mainStep=first;mainNextTime=time+(first/16-pos)*stepSeconds()*16;
  }
  // Song beat `startBeat` sounds at `startTime` (an AudioContext time) or after
  // `delaySeconds`. If that moment passed while the samples loaded, join the song
  // where it is by now. Returns the time `startBeat` (or that later beat) sounds.
  function placeMainStart(startBeat,delaySeconds,startTime){
    const beatSec=stepSeconds()*16,earliest=audioCtx.currentTime+.01;
    let pos=Math.max(0,Number(startBeat)||0),t0=startTime==null?NaN:Number(startTime);
    if(!Number.isFinite(t0)) t0=audioCtx.currentTime+Math.max(.01,Number(delaySeconds)||.01);
    else if(t0<earliest){pos+=(earliest-t0)/beatSec;t0=earliest;}
    const end=Number(mainArrangementRangeEnd),start=Math.max(0,Number(mainArrangementRangeStart)||0);
    if(pos>=end&&loopsAt(end))pos=start+(pos-start)%(end-start);
    placeMainStep(pos,t0);
    return t0;
  }
  // A start time is only meaningful on Beat Maker's own clock.
  function startTimeOn(options){ return options?.context&&options.context===audioCtx ? options.startTime : null; }
  async function startPreview(){
    try{await ensureDrums(); previewing=true; cancelQueuedMainHits(); previewStep=Math.round(currentBar*64/feelRate(beat)); previewNextTime=audioCtx.currentTime+.04; $('crpPreview').textContent='■ Stop Preview'; startPreviewScheduler();}
    catch(e){console.error(e);status(`Drum error: ${e.message||e}`);}
  }
  function stopPreview(){ previewing=false; clearInterval(previewTimer); previewTimer=null; if($('crpPreview')) $('crpPreview').textContent='▶ Preview'; document.querySelectorAll('.crp-step.playing').forEach(x=>x.classList.remove('playing')); }
  function markPlayingStep(bar,step){
    if(!$('crpBeatModal')?.classList.contains('open')||bar!==currentBar) return;
    const stride=RES[beat.resolution]||4; if(step%stride) return;
    requestAnimationFrame(()=>{ document.querySelectorAll('.crp-step.playing').forEach(x=>x.classList.remove('playing')); document.querySelectorAll(`.crp-step[data-canonical="${step}"]`).forEach(x=>x.classList.add('playing')); });
  }

  function startMainDrums(delaySeconds=.01,startBeat=0,gainScale=1,startTime=null){
    if(!audioCtx||!beat.enabled) return null;
    mainPlaying=true;mainArrangement=null;mainArrangementRangeStart=0;mainArrangementRangeEnd=null;mainArrangementCanLoop=true;
    mainGainScale=Math.max(0,Math.min(1,Number(gainScale)||0));
    // 16 canonical drum steps per quarter-note beat (64 per 4/4 bar).
    // Starting from the same song beat keeps drums aligned when playback begins
    // from Line 2/3/etc. instead of always forcing the drums back to Bar 1.
    const t0=placeMainStart(startBeat,delaySeconds,startTime);
    startMainScheduler();
    return t0;
  }
  function stopMainDrums(){ mainGen++; cancelQueuedMainHits(); mainPlaying=false; mainArrangement=null; mainArrangementRangeStart=0; mainArrangementRangeEnd=null; mainArrangementCanLoop=true; mainArrangementForceLoop=false; mainGainScale=1; clearInterval(mainTimer); mainTimer=null; }

  // Main-transport drums are started and stopped explicitly by the transport
  // (CRPParts.startPlayback/stopPlayback, or the core's fallback player).

  // Public bridge used by the core project save/load code. The beat is now
  // stored in the same project payload as chords, BPM, notes, etc.
  window.CRPBeatMaker = {
    getBeat(){
      return JSON.parse(JSON.stringify(normalizeBeat(beat)));
    },
    getDrumDefs(){
      return DRUMS.map(([id,name])=>({id,name}));
    },
    // style: 'Genre|Style' (as in Scale Rider), or genre + style, or an older one-word style.
    generateBeat({style='rap',genre=null,complexity='medium'}={}){
      setStyleChoice(genre?styleEntry(genre,style):resolveStyle(style));const cx=$('crpBeatComplexity');if(cx&&[...cx.options].some(o=>o.value===complexity))cx.value=complexity;
      $('crpRandomizeBeat')?.click();return JSON.parse(JSON.stringify(normalizeBeat(beat)));
    },
    fillLastBar({style='rap',genre=null,complexity='medium'}={}){
      setStyleChoice(genre?styleEntry(genre,style):resolveStyle(style));const cx=$('crpBeatComplexity');if(cx&&[...cx.options].some(o=>o.value===complexity))cx.value=complexity;
      $('crpFillLastBar')?.click();return JSON.parse(JSON.stringify(normalizeBeat(beat)));
    },
    // {genre: [style, ...]}: the generator's genres and styles.
    getStyles(){ return Object.fromEntries(Object.entries(BEAT_STYLES).map(([g,G])=>[g,Object.keys(G.styles)])); },
    getStyleChoice(){ return {genre:$('crpBeatGenre')?.value||null,style:$('crpBeatStyle')?.value||null}; },
    swingOffsetSteps(pattern,step){ return swingSteps(normalizeBeat(pattern),step); },
    setBeat(next,{persist=true}={}){
      beat=normalizeBeat(next);
      currentBar=clamp(currentBar,0,beat.bars-1);
      beatUpdatedAt=Date.now();
      updateMainControls();
      if($('crpBeatModal')?.classList.contains('open'))renderEditor();
      if(persist)persistBeatIntoProject();
      try{window.dispatchEvent(new CustomEvent('crp-beat-changed',{detail:{source:'vox-box'}}));}catch{}
      return JSON.parse(JSON.stringify(beat));
    },
    // The Drums track's mix ({gain, muted, solo, enabled}). setMix changes only the
    // fields given and never a drum pattern; the caller saves.
    getMix(){ return mixOf(eventEditPriorBeat||beat); },
    setMix(next){ return applyMix(next); },
    editBeatEvent(next,{onCommit=null,onClose=null}={}){
      // A playing song keeps its drums: the region's edits reach them through
      // updateArrangement as they are committed.
      stopPreview();eventEditPriorBeat=JSON.parse(JSON.stringify(normalizeBeat(beat)));eventEditCommit=typeof onCommit==='function'?onCommit:null;eventEditClose=typeof onClose==='function'?onClose:null;
      beat=normalizeBeat(next);currentBar=0;updateMainControls();renderEditor();$('crpBeatModal')?.classList.add('open');
      return JSON.parse(JSON.stringify(beat));
    },
    // Resolves to the AudioContext time at which startBeat sounds (null if the
    // drums did not start). options.startTime (with options.context, the caller's
    // AudioContext) joins a song that is already playing at an exact moment.
    async startArrangementNow(events,delaySeconds=.01,startBeat=0,gainScale=1,options={}){
      const list=(Array.isArray(events)?events:[]).filter(e=>Number(e?.durationBeats)>0);if(!beat.enabled||!list.length||arrangementHitCount(list)===0)return null;
      const gen=++mainGen;
      stopPreview();try{await ensureDrums();if(gen!==mainGen)return null;mainPlaying=true;mainArrangement=JSON.parse(JSON.stringify(list));mainArrangementRangeStart=Math.max(0,Number(options?.rangeStart)||0);mainArrangementRangeEnd=Number.isFinite(Number(options?.rangeEnd))?Math.max(mainArrangementRangeStart+.03,Number(options.rangeEnd)):null;mainArrangementCanLoop=options?.canLoop!==false;mainArrangementForceLoop=options?.forceLoop===true;mainGainScale=Math.max(0,Math.min(1,Number(gainScale)||0));const t0=placeMainStart(startBeat,delaySeconds,startTimeOn(options));startMainScheduler();return t0;}catch(e){console.error(e);return null;}
    },
    updateArrangement(events,options={}){
      if(!mainArrangement)return false;const list=(Array.isArray(events)?events:[]).filter(e=>Number(e?.durationBeats)>0);mainArrangement=JSON.parse(JSON.stringify(list));if(Number.isFinite(Number(options?.rangeStart)))mainArrangementRangeStart=Math.max(0,Number(options.rangeStart));if(Number.isFinite(Number(options?.rangeEnd)))mainArrangementRangeEnd=Math.max(mainArrangementRangeStart+.03,Number(options.rangeEnd));if(options?.canLoop!==undefined)mainArrangementCanLoop=options.canLoop!==false;if(options?.forceLoop!==undefined)mainArrangementForceLoop=options.forceLoop===true;return true;
    },
    getUpdatedAt(){ return Number(beatUpdatedAt)||0; },
    loadProject(project){
      // Passing null means New/blank project: start from an empty sequencer.
      loadBeatFromProject(project || null);
    },
    refreshUndoButton(enabled){ const b=$('crpBeatUndo'); if(b) b.disabled=!enabled; },
    persist(){
      return persistBeatIntoProject();
    },
    async startMainNow(delaySeconds=.01,startBeat=0,gainScale=1,options={}){
      if(!beat.enabled || countHits()===0) return null;
      const gen=++mainGen;
      stopPreview();
      try{await ensureDrums();if(gen!==mainGen)return null;return startMainDrums(delaySeconds,startBeat,gainScale,startTimeOn(options));}catch(e){console.error(e);return null;}
    },
    getDurationBeats(){ return beat.enabled&&countHits()>0 ? Math.max(4,(Number(beat.bars)||1)*4) : 0; },
    setMainGainScale(scale){ mainGainScale=Math.max(0,Math.min(1,Number(scale)||0)); return mainGainScale; },
    isMainPlaying(){ return !!mainPlaying; },
    stopMainNow(){stopMainDrums();}
  };

  // beat-maker.js loads after app.js/parts.js, so the core restored the open project
  // before this bridge existed. Announce readiness so the core loads that project's beat.
  function init(){
    if(!document.querySelector('link[href$="beat-maker.css"]')){
      const css=document.createElement('link'); css.rel='stylesheet'; css.href='beat-maker.css'; document.head.appendChild(css);
    }
    injectUi();
    beat=freshBeat();
    beatUpdatedAt=0;
    // LEGACY_DRAFT_KEY is left alone: it may hold the only copy of a beat an older
    // build never saved into a song.
    updateMainControls();
    // The core answers by loading the open project's (or draft's) beat into this module.
    try{window.dispatchEvent(new CustomEvent('crp-beat-ready'));}catch{}
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
