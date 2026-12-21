(()=>{
'use strict';
const N=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'],NI={C:0,'C#':1,Db:1,Cb:11,'B#':0,D:2,'D#':3,Eb:3,E:4,'E#':5,Fb:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11};
const GENRES={
 Classical:{Baroque:['I-IV-V-I','I-vi-ii-V','I-V-vi-iii-IV-I-IV-V','i-iv-V-i','i-bVI-bIII-bVII'],Classical:['I-V-I-IV-I-V-I','I-ii-V-I','I-vi-IV-V','i-iv-V-i','I-IV-ii-V'],Romantic:['I-iii-IV-iv','I-V7-vi-IV','i-bVI-bIII-bVII','i-iv-bVI-V','I-vi-ii-V']},
 Country:{Traditional:['I-IV-V-I','I-V-IV-I','I-IV-I-V','I-vi-IV-V','I-V-vi-IV'],Modern:['I-V-vi-IV','vi-IV-I-V','I-IV-vi-V','I-V-IV-V','I-iii-IV-I'],Outlaw:['I-bVII-IV-I','i-bVII-bVI-bVII','I-IV-I-V','i-bIII-bVII-IV','I-bVII-I']},
 Cultural:{African:['I-IV-I-V','I-bVII-IV-I','i-bVII-bVI-bVII','I-V-IV-I','i-IV-bVII-i'],Arabic:['i-bII-V-i','i-bII-bVII-i','i-iv-bII-V','i-bVI-V-i','i-bII-i'],Chinese:['I-ii-V-I','I-V-vi-I','i-bIII-iv-i','I-IV-V-I','i-bVII-i'],Indian:['I-bII-I','i-IV-i-bVII','I-IV-I-V','i-bVII-bVI-i','I-V-IV-I'],Japanese:['i-bII-v-i','i-bVI-bVII-i','I-ii-V-I','i-bIII-bVII-i','i-iv-bII-i'],Latin:['I-IV-V-IV','i-iv-V-i','I-V-vi-IV','i-bVII-bVI-V','I-vi-ii-V']},
 EDM:{House:['i-bVI-bIII-bVII','I-V-vi-IV','vi-IV-I-V','i-bVII-bVI-bVII','I-vi-IV-V'],Techno:['i-bVI-i-bVII','i-bII-i-bVII','i-iv-i-bVII','i-bIII-bVII-i','i-bVI-bVII-i'],Trance:['i-bVI-bIII-bVII','vi-IV-I-V','i-bVII-bVI-bIII','I-V-vi-IV','i-bIII-bVII-bVI'],Dubstep:['i-bVI-bVII-i','i-bII-bVI-V','i-bVII-bIII-bVI','i-iv-bVI-V','i-bVI-bIII-bVII'],'Future Bass':['I-iii-vi-IV','vi-IV-I-V','I-V-vi-IV','IV-V-iii-vi','I-vi-IV-V'],'Drum & Bass':['i-bVI-bIII-bVII','i-bVII-bVI-bVII','i-iv-bIII-bVII','vi-IV-I-V','i-bIII-bVI-bVII'],Synthwave:['i-bVI-bIII-bVII','i-bVII-bVI-bVII','vi-IV-I-V','i-iv-bVI-bVII','i-bVI-bVII-i']},
 Metal:{Heavy:['i-bVI-bVII-i','i-bVII-bVI-V','i-bII-bVII-i','i-iv-bVI-V','i-bIII-bVII-i'],Thrash:['i-bII-i-bIII','i-bVII-bII-i','i-iv-bII-i','i-bVI-bVII-i','i-bIII-bII-i'],Doom:['i-bVI-bII-i','i-bVII-bVI-i','i-iv-bII-i','i-bIII-bII-i','i-bVI-bVII-V'],Metalcore:['i-bVI-bIII-bVII','i-bVII-bVI-bIII','i-iv-bVI-bVII','i-bIII-bVII-bVI','i-bVI-bVII-i'],Progressive:['i-bIII-IV-bVI','i-iv-bVII-bIII','i-bII-bVI-V','i-bVI-iv-V','i-bIII-bVII-IV']},
 Pop:{Contemporary:['I-V-vi-IV','vi-IV-I-V','I-vi-IV-V','IV-I-V-vi','I-iii-IV-V'],Ballad:['I-iii-IV-iv','I-V7-vi-IV','I-vi-ii-V','vi-IV-I-V','I-IV-iv-I'],Dance:['vi-IV-I-V','I-V-vi-IV','I-vi-IV-V','IV-V-iii-vi','i-bVI-bIII-bVII'],'K-Pop':['vi-IV-I-V','i-bVI-bVII-i','IVmaj7-V7-iii7-vi7','I-V-vi-iii-IV-I-IV-V','ii7-V7-iii7-vi7'],'Indie Pop':['I-iii-IV-iv','Imaj7-IVmaj7','vi-IV-I-V','I-V-vi-IV','IV-vi-I-V'],'Synth-Pop':['i-bVI-bIII-bVII','vi-IV-I-V','i-bVII-bVI-bVII','I-V-vi-IV','i-iv-bVI-bVII']},
 Rap:{'Hip Hop':['i-iv-v-i','i-bVI-bIII-bVII','i-bVII-bVI-bVII','i-bIII-iv-bVII','i-bVI-iv-V'],'Boom Bap':['i7-iv7-bVII7-bIIImaj7','i7-bVImaj7-iv7-V7','i7-bIIImaj7-iv7-bVII7','i7-iv7-i7-V7','i7-bVII7-bVImaj7-V7'],'G-Funk':['i7-IV7-i7-V7','i7-bVII7-IV7-i7','i9-IV9-bVII9-i9','i7-bIIImaj7-IV7-i7','i9-bVII9-iv9-V9'],Trap:['i-bVI-bIII-bVII','i-bVII-bVI-i','i-bII-bVI-V','i-iv-bVI-V','i-bIII-bVII-bVI'],Drill:['i-bII-bVI-V','i-bVII-bVI-V','i-bIII-bII-i','i-bVI-bVII-i','i-iv-bII-V'],'Lo-Fi':['i7-iv7-bVII7-bIIImaj7','Imaj7-iii7-vi7-ii7','ii7-V7-Imaj7-vi7','i9-bVImaj7-iv9-V7','Imaj7-vi7-ii7-V7'],Memphis:['i-bII-i-bVII','i-bVI-bVII-i','i-bIII-bII-i','i-iv-bII-i','i-bVII-bVI-V']},

 Worship:{
  Gospel:['I-IV-I-V-I','I-vi-ii-V-I','I-IV-iv-I','I-III7-vi-II7-V7-I','I-IV-V7-I'],
  'Contemporary Worship':['I-V-vi-IV','vi-IV-I-V','I-IV-vi-V','IV-I-V-vi','I-V-IV-I'],
  'Black Gospel':['Imaj7-iii7-vi7-ii7-V7-Imaj7','I-III7-vi-II7-V7-I','I-IVmaj7-iv-I','I-vi7-ii7-V7','I-IV-V-IV'],
  'Southern Gospel':['I-IV-V-I','I-IV-I-V','I-vi-IV-V','I-IV-ii-V-I','I-V7-IV-I'],
  'Urban Gospel':['Imaj7-vi7-ii7-V7','Imaj7-iii7-IVmaj7-iv7','IVmaj7-iii7-ii7-V7','Imaj7-IVmaj7-ii7-V7','I-III7-vi7-II7-V7','IVmaj9-V13-iii11-vi9','I6/9-IVmaj9-ii11-V13sus4'],
  'Praise & Worship':['I-IV-V-IV','I-V-vi-IV','IV-I-V-vi','I-IV-I-V','vi-IV-I-V'],
  'Traditional Hymns':['I-IV-I-V-I','I-vi-ii-V-I','I-V-I-IV-V-I','I-IV-ii-V-I','I-ii-V7-I'],
  'Modern Hymns':['I-IV-V-vi','I-vi-IV-V','I-iii-IV-V','I-V-vi-IV','IV-I-V-I'],
  'Worship Ballads':['I-V-vi-IV','IV-I-V-vi','vi-IV-I-V','I-iii-IV-iv','I-vi-IV-V'],
  'Acoustic Worship':['I-IV-I-V','I-V-vi-IV','vi-IV-I-V','I-ii-IV-V','IV-I-V-I'],
  'Gospel Choir':['I-IV-I-V','I-vi-ii-V-I','I-IV-iv-I','I-III7-vi-II7-V7-I','I-IV-V7-I'],
  'Contemporary Christian (CCM)':['I-V-vi-IV','vi-IV-I-V','I-iii-IV-V','IV-I-V-vi','I-vi-IV-V']
 },
 Rock:{Classic:['I-bVII-IV-I','I-IV-V-I','I-V-vi-IV','I-bIII-IV-I','i-bVII-bVI-bVII'],Alternative:['I-iii-IV-iv','i-bIII-bVII-IV','I-V-IV-iv','i-bVI-bIII-bVII','I-bVII-IV-I'],Punk:['I-IV-V-IV','I-V-IV-I','I-bVII-IV-I','vi-IV-I-V','I-IV-I-V'],Grunge:['i-bVI-bIII-bVII','I-bIII-bVII-IV','i-bVII-bVI-i','I-bVII-IV-I','i-bII-bVII-i'],'Hard Rock':['i-bVII-IV-i','I-bVII-IV-I','i-bVI-bVII-i','I-IV-bVII-I','i-bIII-IV-bVII'],Progressive:['i-bIII-IV-bVI','I-iii-IV-bVI','i-iv-bVII-bIII','I-bVII-ii-IV','i-bII-bVI-V'],Indie:['I-iii-IV-iv','vi-IV-I-V','I-V-vi-IV','Iadd9-IV-vi-V','I-bVII-IV-I'],'Pop Punk':['I-V-vi-IV','vi-IV-I-V','I-IV-vi-V','IV-I-V-vi','I-V-IV-V']},
 'R&B':{
  'Classic R&B':['I-vi-IV-V','I-IV-I-V7','I7-IV7-I7-V7','I-vi-ii-V','I-iii-IV-V'],
  '90s R&B':['Imaj7-iii7-vi7-IVmaj7','ii7-V7-Imaj7-vi7','IVmaj7-iii7-vi7-ii7','i7-iv7-bVIImaj7-bIIImaj7','Imaj7-vi7-ii7-V7'],
  'Neo-Soul':['ii9-V9-Imaj9-vi9','Imaj9-iii7-vi9-IVmaj9','IVmaj9-iii7-vi7-ii9','i9-iv9-bVIImaj7-bIIImaj9','Imaj7-I7-IVmaj7-iv7','ii9-V13-Imaj9-vi9','IVmaj9-iii11-vi11-ii11-V13sus4'],
  'Contemporary R&B':['vi-IV-I-V','IVmaj7-V-iii7-vi','i-bVI-bIII-bVII','ii7-IVmaj7-Imaj7-V','i7-bVImaj7-bVII-i7'],
  'Slow Jam':['Imaj7-vi7-ii7-V7','IVmaj7-V7-iii7-vi7','Imaj9-IVmaj9-iii7-vi7','ii7-V7sus4-V7-Imaj7','I-iii7-IV-iv6'],
  'Alternative R&B':['i9-bVImaj7-bIIImaj7-bVII','IVmaj7-iv6-Imaj7-vi7','i7-v7-bVImaj7-bVII','Imaj7-IVmaj7#11-iii7-vi9','i-bIII-bVII-iv7']
 },
 Soul:{
  Motown:['I-vi-IV-V','I-IV-I-V7','I-iii-IV-V','I-V-vi-IV','I-ii7-V7-I'],
  'Southern Soul':['I-IV-I-V7','I7-IV7-I7-V7','I-vi-IV-V','I-iii-IV-iv','I-bVII-IV-I'],
  'Classic Soul':['I-vi-ii-V','Imaj7-vi7-ii7-V7','I-I7-IV-iv','I-III7-vi-IV','i7-iv7-i7-V7'],
  'Philly Soul':['Imaj7-ii7-iii7-IVmaj7','IVmaj7-V7-iii7-vi7','ii7-V7-Imaj7-IVmaj7','Imaj9-vi9-ii9-V9','I-vi7-IVmaj7-V7sus4']
 },
 Funk:{
  'Classic Funk':['I7-IV7','i7-IV7','I9-IV9-I9-V9','i7-bVII7-i7-IV7','I7-bVII7-IV7-I7'],
  'P-Funk':['i7-IV9','i9-bVII9-i9-IV9','I7#9-IV7-I7#9-bVII7','i7-iv7-bVII7-bIII7','I9-bVII9-IV9-I9'],
  Disco:['vi7-ii7-V7-Imaj7','i7-iv7-bVII7-bIIImaj7','Imaj7-iii7-vi7-ii7','ii7-V7-Imaj7-vi7','i7-bVImaj7-bVII7-i7'],
  Boogie:['ii9-V9-Imaj9-vi9','IVmaj7-iii7-ii7-Imaj7','i9-iv9-bVII9-bIIImaj9','Imaj9-IVmaj9-iii7-vi7','ii7-iii7-IVmaj7-V7sus4']
 },
 Jazz:{
  Standards:['ii7-V7-Imaj7','Imaj7-vi7-ii7-V7','iii7-VI7-ii7-V7','Imaj7-IV7-iii7-VI7-ii7-V7-Imaj7','iim7b5-V7b9-i7','ii9-V13-Imaj9','Imaj7-VI7b9-ii9-V13'],
  Bebop:['Imaj7-VI7-ii7-V7','iii7-VI7-ii7-V7-Imaj7','I7-IV7-I7-v7-I7','ii7-V7-iii7-VI7-ii7-V7-Imaj7','Imaj7-#Idim7-ii7-V7'],
  Modal:['i7-IV7','i7-ii7','Imaj7-II7','i7-bIImaj7','I7sus4-bVIImaj7'],
  'Bossa Nova':['Imaj7-II7-ii7-V7','ii7-V7b9-Imaj7-VI7','Imaj7-iv6-iii7-VI7','i7-iv7-V7b9-i7','Imaj9-I6-ii9-V7b9'],
  'Smooth Jazz':['Imaj9-IVmaj9','ii9-V9-Imaj9','IVmaj7-V7sus4-iii7-vi9','i9-bVImaj7-bVIImaj7-i9','Imaj7-iii7-IVmaj7-V7sus4','IVmaj9-V13sus4-Imaj9-vi11'],
  'Jazz Ballad':['Imaj7-vi7-ii7-V7','Imaj7-I7-IVmaj7-iv6','iii7-VI7b9-ii7-V7','Imaj7-#Idim7-ii7-V7','IVmaj7-iv6-iii7-VI7-ii7-V7-Imaj7'],
  'Gypsy Jazz':['i6-iv6-V7-i6','i6-V7b9-i6','i6-iv6-i6-V7','iim7b5-V7-i6','i6-bVI7-V7-i6']
 },
 Blues:{
  '12-Bar':['I7-I7-I7-I7-IV7-IV7-I7-I7-V7-IV7-I7-V7','I7-IV7-I7-I7-IV7-IV7-I7-I7-V7-IV7-I7-I7','I-I-I-I-IV-IV-I-I-V-IV-I-V','I7-IV7-I7-V7','I7-IV7-V7-IV7'],
  'Minor Blues':['i7-i7-i7-i7-iv7-iv7-i7-i7-bVI7-V7-i7-V7','i7-iv7-i7-V7','i-iv-V7-i','i7-iv7-bVI7-V7','i7-bVI7-V7-i7'],
  'Slow Blues':['I7-IV7-I7-I7-IV7-IV7-I7-VI7-ii7-V7-I7-V7','I9-IV9-I9-V9','I7-IV7-I7-#IVdim7-I7-V7','I7-IV7-iv6-I7','I7-VI7-ii7-V7'],
  'Chicago Blues':['I7-IV7-I7-V7-IV7-I7','I7-IV7-V7-I7','I9-IV9-V9-I9','I7-bVII7-IV7-I7','I7-IV7-I7-V7#9'],
  'Delta Blues':['I7-IV7-I7-V7','I-IV-I-V-I','I7-I7-IV7-I7-V7-I7','i7-iv7-i7-V7','I7-bVII7-I7'],
  'Blues Rock':['I5-IV5-I5-V5','I-bIII-IV-I','I-bVII-IV-I','I5-bVII5-IV5-I5','I7#9-IV7-I7#9-V7']
 },
 Reggae:{
  Roots:['I-IV','I-V-IV-V','i-iv','I-ii-IV-V','i-bVII-bVI-bVII'],
  Dancehall:['i-bVI-bVII-i','i-iv-v-i','i-bVII','vi-IV-I-V','i-bIII-bVII-iv'],
  Ska:['I-vi-IV-V','I-IV-V-IV','I-V-I-IV','ii-V-I','I-vi-ii-V'],
  'Lovers Rock':['Imaj7-vi7-ii7-V7','I-iii-IV-V','IVmaj7-V-iii7-vi7','I-vi-IV-V','ii7-V7-Imaj7'],
  Dub:['i-bVII','i7-iv7','i-bVI-bVII','i-iv-bVII-i','i7-bIIImaj7-iv7']
 },
 Folk:{
  Traditional:['I-IV-I-V','I-V-I','I-IV-V-I','I-vi-IV-V','i-bVII-i-V'],
  Americana:['I-V-vi-IV','I-IV-I-V','vi-IV-I-V','I-iii-IV-I','I-bVII-IV-I'],
  Bluegrass:['I-IV-I-V-I','I-I-IV-I-V-I','I-V-I','I-II7-V7-I','I-IV-V7-I'],
  Celtic:['i-bVII-i-bVII','I-bVII-IV-I','i-bVII-bVI-bVII','I-V-vi-IV','i-bIII-bVII-i'],
  'Indie Folk':['I-iii-vi-IV','Iadd9-IV-vi-V','vi-IV-I-V','I-Vsus4-vi-IV','IV-I-V-vi']
 },
 Latin:{
  Reggaeton:['i-bVI-bIII-bVII','i-bVII-bVI-bVII','vi-IV-I-V','i-iv-bVII-bIII','i-bVI-bVII-i'],
  Salsa:['I-IV-V-IV','i-iv-V7-i','ii-V7-I','I-V7-I-V7','i-bVII-bVI-V7'],
  Bachata:['i-iv-V7-i','vi-IV-I-V','I-V-vi-IV','i-bVII-bVI-V7','ii-V7-I-vi'],
  Cumbia:['I-V7-I','I-IV-V7-I','i-iv-V7-i','I-IV-I-V7','i-bVII-bVI-V7'],
  'Latin Pop':['vi-IV-I-V','I-V-vi-IV','i-bVI-bIII-bVII','I-vi-IV-V','IV-V-iii-vi']
 },
 Afrobeats:{
  Afrobeats:['I-vi-IV-V','vi-IV-I-V','ii7-V7-Imaj7-vi7','IVmaj7-iii7-vi7','i7-iv7-bVIImaj7-bIIImaj7'],
  Amapiano:['i7-iv7','i9-bVImaj7-bVII-i9','ii9-V9-Imaj9','Imaj7-vi7-ii9-V7sus4','i7-bIIImaj7-iv7-bVII7'],
  'Afro-Fusion':['I-iii-vi-IV','vi-IV-I-V','IVmaj7-V-vi7','Imaj7-IVmaj7','i-bVI-bIII-bVII'],
  Highlife:['I-IV-V-I','I-V-IV-V','I-IV-I-V','I-vi-IV-V','I-ii-V-I']
 }
};
const SCALES={
 'Major Scale (Ionian Mode)':[0,2,4,5,7,9,11],'Natural Minor Scale (Aeolian Mode)':[0,2,3,5,7,8,10],'Dorian Mode':[0,2,3,5,7,9,10],'Phrygian Mode':[0,1,3,5,7,8,10],'Lydian Mode':[0,2,4,6,7,9,11],'Mixolydian Mode':[0,2,4,5,7,9,10],'Locrian Mode':[0,1,3,5,6,8,10],'Harmonic Minor Scale':[0,2,3,5,7,8,11],'Melodic Minor Scale':[0,2,3,5,7,9,11],'Major Pentatonic Scale':[0,2,4,7,9],'Minor Pentatonic Scale':[0,3,5,7,10],'Blues Scale':[0,3,5,6,7,10],'Major Blues Scale':[0,2,3,4,7,9],'Minor Blues Scale':[0,3,5,6,7,10],'Chromatic Scale':[0,1,2,3,4,5,6,7,8,9,10,11],'Whole-Tone Scale':[0,2,4,6,8,10],'Diminished Scale (Octatonic)':[0,2,3,5,6,8,9,11],'Altered Scale':[0,1,3,4,6,8,10],'Phrygian Dominant':[0,1,4,5,7,8,10],'Double Harmonic Major':[0,1,4,5,7,8,11],'Insen Scale':[0,1,5,7,10],'Hirajoshi Scale':[0,2,3,7,8],'Bebop Dominant':[0,2,4,5,7,9,10,11],'Bebop Major':[0,2,4,5,7,8,9,11],'Neapolitan Major':[0,1,3,5,7,9,11],'Neapolitan Minor':[0,1,3,5,7,8,11],'Hungarian Minor':[0,2,3,6,7,8,11],'Persian Scale':[0,1,4,5,6,8,11],'Hijaz Scale':[0,1,4,5,7,8,10],'Yo Scale':[0,2,5,7,9],'Kumoi Scale':[0,2,3,7,9]};
// Diatonic degree positions used only for conventional note spelling. The
// semitone arrays above remain the pitch source of truth; these degree maps make
// names read as musicians expect (C Altered = C Db Eb Fb Gb Ab Bb, etc.).
const SCALE_DEGREES={
 'Major Scale (Ionian Mode)':[1,2,3,4,5,6,7],
 'Natural Minor Scale (Aeolian Mode)':[1,2,3,4,5,6,7],
 'Dorian Mode':[1,2,3,4,5,6,7],'Phrygian Mode':[1,2,3,4,5,6,7],'Lydian Mode':[1,2,3,4,5,6,7],
 'Mixolydian Mode':[1,2,3,4,5,6,7],'Locrian Mode':[1,2,3,4,5,6,7],
 'Harmonic Minor Scale':[1,2,3,4,5,6,7],'Melodic Minor Scale':[1,2,3,4,5,6,7],
 'Major Pentatonic Scale':[1,2,3,5,6],'Minor Pentatonic Scale':[1,3,4,5,7],
 'Blues Scale':[1,3,4,5,5,7],'Major Blues Scale':[1,2,3,3,5,6],'Minor Blues Scale':[1,3,4,5,5,7],
 'Whole-Tone Scale':[1,2,3,4,5,6],'Diminished Scale (Octatonic)':[1,2,3,4,5,6,6,7],
 'Altered Scale':[1,2,3,4,5,6,7],'Phrygian Dominant':[1,2,3,4,5,6,7],'Double Harmonic Major':[1,2,3,4,5,6,7],
 'Insen Scale':[1,2,4,5,7],'Hirajoshi Scale':[1,2,3,5,6],
 'Bebop Dominant':[1,2,3,4,5,6,7,7],'Bebop Major':[1,2,3,4,5,6,6,7],
 'Neapolitan Major':[1,2,3,4,5,6,7],'Neapolitan Minor':[1,2,3,4,5,6,7],
 'Hungarian Minor':[1,2,3,4,5,6,7],'Persian Scale':[1,2,3,4,5,6,7],'Hijaz Scale':[1,2,3,4,5,6,7],
 'Yo Scale':[1,2,4,5,6],'Kumoi Scale':[1,2,3,5,6]
};
const LETTERS=['C','D','E','F','G','A','B'],NATURAL_PC={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function spelledPitch(root,degree,pc){
 const tonicLetter=String(root||'C')[0]?.toUpperCase(),start=LETTERS.indexOf(tonicLetter);if(start<0)return N[(pc+120)%12];
 const letter=LETTERS[(start+Math.max(0,Number(degree||1)-1))%7],natural=NATURAL_PC[letter],diff=((pc-natural+18)%12)-6;
 if(diff===0)return letter;if(diff===1)return letter+'#';if(diff===-1)return letter+'b';
 // Keep CRP insertable in extreme theoretical keys that would require double
 // accidentals; the pitch remains exact even when the display is enharmonic.
 return N[(pc+120)%12];
}
let activeScale=null; const favKey='scale-rider-favorites-v1';
// Browsing "every key" walks the 12 pitch classes; each key is named the way it is
// written (Bb major, C# minor) via the core's spelling rules.
const ALL_PCS=[...Array(12).keys()];
function tonicName(pc,minor,prefer=null){return window.CRPCore?.keyTonicName?.(pc,minor,prefer)||N[pc];}
function keyAt(pc,minor){return {root:tonicName(pc,minor),minor};}
function pcHeading(pc){const maj=tonicName(pc,false),min=tonicName(pc,true);return maj===min?maj:`${maj} / ${min}m`;}
const favs=()=>{try{return JSON.parse(localStorage.getItem(favKey)||'{}')}catch{return{}}};
const saveFavs=x=>localStorage.setItem(favKey,JSON.stringify(x));
// Scale Rider intentionally keys off the visible CRP Key window only. When that
// field is blank we browse all roots instead of silently inheriting CRP's C fallback.
function key(){return window.CRPCore?.enteredSongKey||null}
function formulaMinor(formula){
 const romans=String(formula||'').split('-').map(t=>String(t).match(/^(?:b|#)?(VII|VI|IV|III|II|V|I|vii|vi|iv|iii|ii|v|i)/)?.[1]).filter(Boolean);
 // The tonic symbol determines the key family. A progression may begin on vi
 // or ii and still be a major-key progression (vi-IV-I-V, ii-V-I, etc.).
 if(romans.includes('i'))return true;
 if(romans.includes('I'))return false;
 return false;
}
function displayKey(k){return `${k.root}${k.minor?' minor':' major'}`}
// A progression is written for a major (I) or minor (i) tonic. In a song key of the
// other quality it is played in the relative key, so every chord still fits the song
// (I–V–vi–IV in A minor = C G Am F).
function resolveKey(formula,songKey){
 const minor=formulaMinor(formula),pc=NI[songKey.root];
 if(songKey.minor===minor)return {root:tonicName(pc,minor,songKey.root),minor};
 const prefer=/b$/.test(songKey.root)?'flat':/#$/.test(songKey.root)?'sharp':null;
 return {root:tonicName(minor?(pc+9)%12:(pc+3)%12,minor,prefer),minor,relativeOf:songKey};
}
function keyLabel(k){return k.relativeOf?`${displayKey(k)} (relative of ${displayKey(k.relativeOf)})`:displayKey(k)}
function romanQuality(roman,suffix=''){const minor=roman===roman.toLowerCase(),s=String(suffix||'');if(!s)return minor?'m':'';if(!minor)return s;if(/^maj/i.test(s))return 'mMaj'+s.slice(3);if(/^m/i.test(s))return s;return 'm'+s;}
function degreeChord(token,k){
 const m=String(token||'').match(/^(b|#)?(VII|VI|IV|III|II|V|I|vii|vi|iv|iii|ii|v|i)(.*)$/);if(!m)return null;
 const acc=m[1]==='b'?-1:m[1]==='#'?1:0,roman=m[2],suffix=m[3]||'',degree={I:0,II:1,III:2,IV:3,V:4,VI:5,VII:6}[roman.toUpperCase()];
 if(degree==null||!(k?.root in NI))return null;
 // Spell from the key's written tonic (D# major is written Eb major: Eb G7 Cm F7 Bb7).
 const tonic=tonicName(NI[k.root],!!k.minor,k.root);
 const base=[0,2,4,5,7,9,11][degree],pc=(NI[tonic]+base+acc+120)%12,root=spelledPitch(tonic,degree+1,pc);
 return root+romanQuality(roman,suffix);
}
function resolve(formula,k){const tokens=String(formula||'').split('-').filter(Boolean),chords=tokens.map(t=>degreeChord(t,k));return chords.length===tokens.length&&chords.every(Boolean)?chords:[]}
// Colourful versions of every progression, in the colours each style really uses: 9ths, 11ths and 13ths
// for R&B, soul, funk, gospel and jazz; altered dominants (b9, #9, #11, b13, alt) for jazz, neo-soul and
// gospel; add9 and sus chords for pop, worship, folk and rock; 9ths and #9s for blues; darker add9,
// maj7#11 and b9 colours for trap, drill and EDM. The written progression always comes first.
const COLOR_LABEL={'9':'9th color','13':'13th color',alt:'Altered',add9:'Add9 & sus',dark:'Dark color',blues:'9th & 13th'};
const C_JAZZ=['9','13','alt'],C_SOUL=['9','13'],C_POP=['add9','9'],C_DARK=['dark','9'];
const COLOR_STYLES={
 Country:{'*':['add9']},Cultural:{Latin:['9'],African:['add9']},
 EDM:{House:C_SOUL,'Future Bass':C_POP,'*':C_DARK},Metal:{Progressive:['dark']},
 Pop:{'*':C_POP},Rap:{'Boom Bap':C_SOUL,'G-Funk':C_SOUL,'Lo-Fi':C_SOUL,'*':C_DARK},
 Worship:{Gospel:C_JAZZ,'Black Gospel':C_JAZZ,'Urban Gospel':C_JAZZ,'Gospel Choir':C_JAZZ,'Traditional Hymns':['add9'],'*':C_POP},
 Rock:{Classic:['add9'],Alternative:['add9'],Indie:['add9'],Progressive:['add9','9'],'Pop Punk':['add9']},
 'R&B':{'Neo-Soul':C_JAZZ,'Alternative R&B':C_JAZZ,'*':C_SOUL},Soul:{'*':C_SOUL},Funk:{'*':C_SOUL},Jazz:{'*':C_JAZZ},
 Blues:{'*':['blues']},Reggae:{'Lovers Rock':C_SOUL,'*':['9']},Folk:{'*':['add9']},
 Latin:{Reggaeton:C_DARK,'Latin Pop':C_POP,'*':['9']},Afrobeats:{Highlife:['add9'],'*':C_SOUL}
};
function colorLevels(g,s){const m=COLOR_STYLES[g]||{};return m[s]||m['*']||[]}
// Per level, key quality and chord kind (M major, D dominant, m minor, h half-diminished): the new
// suffix for each degree ('*' = any other degree). "sus4" on a written 7th chord becomes 7sus4.
const H={'*':'m7b5'},H11={'*':'m11b5'};
const COLOR_MAP={
 '9':{maj:{M:{I:'maj9',IV:'maj9',bVI:'maj9',bIII:'maj9',bVII:'add9',bII:'maj7','*':'add9'},D:{V:'9',II:'9',III:'7b9',VI:'7b9',VII:'7b9','*':'9'},m:{ii:'9',vi:'9',iv:'9',i:'9','*':'7'},h:H},
      min:{M:{bIII:'maj9',bVI:'maj9',bVII:'add9',bII:'maj7',I:'maj9','*':'add9'},D:{V:'7b9',III:'7b9',VI:'7b9',VII:'7b9','*':'9'},m:{i:'9',iv:'9','*':'7'},h:H}},
 '13':{maj:{M:{I:'6/9',IV:'maj7#11',bVI:'maj7#11',bIII:'maj9',bVII:'13',bII:'maj7#11','*':'add9'},D:{III:'7b13',VI:'7b13',VII:'7b13','*':'13'},m:{ii:'11',vi:'11',iv:'6',i:'11','*':'7'},h:H11},
       min:{M:{bIII:'maj9',bVI:'maj7#11',bVII:'13',bII:'maj7#11',I:'6/9','*':'add9'},D:{V:'7b9b13',III:'7b13',VI:'7b13',VII:'7b13','*':'13'},m:{i:'11',iv:'11','*':'7'},h:H11}},
 alt:{maj:{D:{V:'7alt',II:'7#11',III:'7#9',VI:'7b9#5',VII:'7#9',I:'13b9',IV:'9#11',bVII:'9#11',bVI:'9#11','*':'7b9'}},
      min:{D:{V:'7alt',II:'7#11',III:'7#9',VI:'7b9#5',VII:'7#9',IV:'9#11',bVII:'9#11',bVI:'9#11','*':'7b9'}}},
 add9:{maj:{M:{I:'add9',IV:'maj7',bVI:'maj7',bII:'maj7','*':'add9'},D:{V:'sus4',bVII:'add9','*':'7'},m:{i:'add9','*':'7'},h:H},
       min:{M:{bVI:'maj7',bII:'maj7','*':'add9'},D:{IV:'add9',bVII:'add9','*':'7'},m:{i:'add9','*':'7'},h:H}},
 dark:{maj:{M:{I:'add9',IV:'maj7',bVI:'maj7#11',bII:'maj7','*':'add9'},D:{V:'sus4','*':'7'},m:{i:'add9','*':'7'},h:H},
       min:{M:{bIII:'maj7',bVI:'maj7#11',bVII:'6',bII:'maj7',I:'maj7','*':'add9'},D:{V:'7b9',III:'7b9',VI:'7b9',VII:'7b9','*':'9'},m:{i:'add9',iv:'9','*':'7'},h:H}},
 blues:{maj:{M:{I:'9',IV:'13',bVI:'9',bVII:'9',bIII:'9','*':'add9'},D:{I:'9',IV:'13',V:'7#9',VI:'7b9',III:'7b9','*':'9'},m:{ii:'9',iv:'9',i:'9','*':'7'},h:H},
        min:{M:{bVI:'9',bIII:'maj7',bVII:'9','*':'add9'},D:{V:'7#9','*':'9'},m:{i:'9',iv:'9','*':'7'},h:H}}
};
const MAJ_FAMILY=['','maj7','maj9','add9','6','6/9','maj13'],DOM_FAMILY=['7','9','13'],MIN_FAMILY=['','7','9','11','add9'];
function colorToken(token,level,minor){
 const m=String(token).match(/^(b|#)?(VII|VI|IV|III|II|V|I|vii|vi|iv|iii|ii|v|i)(.*)$/);if(!m)return token;
 const acc=m[1]||'',roman=m[2],suf=m[3]||'',up=roman!==roman.toLowerCase(),deg=acc+roman;
 let kind=null;
 if(up&&MAJ_FAMILY.includes(suf))kind='M';else if(up&&DOM_FAMILY.includes(suf))kind='D';
 else if(!up&&MIN_FAMILY.includes(suf))kind='m';else if(!up&&/^m(7|9|11)b5$/.test(suf))kind='h';
 if(!kind)return token;
 // Major chords on V, II, III, VI and VII (and IV in a minor key) act as dominants.
 if(kind==='M'&&!acc&&(['V','II','III','VI','VII'].includes(roman)||minor&&roman==='IV'))kind='D';
 const levels=level==='alt'&&kind!=='D'?'9':level,table=COLOR_MAP[levels]?.[minor?'min':'maj']?.[kind];if(!table)return token;
 let next=table[deg]??table['*'];if(next==null)return token;
 if(next==='sus4'&&/7|9|13/.test(suf))next='7sus4';
 return acc+roman+next;
}
function colorFormula(formula,level){const minor=formulaMinor(formula);return String(formula).split('-').map(t=>colorToken(t,level,minor)).join('-')}
function variants(formulas,g='',s=''){const out=[],seen=new Set(formulas);for(const f of formulas){out.push({formula:f,label:'Core'});if(!/[0-9]/.test(f)){out.push({formula:f.replace(/\bI\b/g,'Imaj7').replace(/\bIV\b/g,'IVmaj7').replace(/\bi\b/g,'i7').replace(/\biv\b/g,'iv7').replace(/\bV\b/g,'V7'),label:'7th color'});out.push({formula:f.replace(/\bI\b/g,'Iadd9').replace(/\bi\b/g,'i9'),label:'Color'});}out.forEach(x=>seen.add(x.formula));for(const level of colorLevels(g,s)){const c=colorFormula(f,level);if(seen.has(c))continue;seen.add(c);out.push({formula:c,label:COLOR_LABEL[level]});}}return out}
// Modal pages. Focus moves into the dialog, Tab stays inside it, Escape closes it,
// and focus returns to the button that opened Scale Rider.
let srTrigger=null;
function closeLayer(){document.querySelector('.sr-layer')?.remove();const t=srTrigger;srTrigger=null;if(t?.isConnected)t.focus();}
function layer(title,body,onBack=null){
 document.querySelector('.sr-layer')?.remove();
 const l=document.createElement('div');l.className='sr-layer';
 l.innerHTML=`<section class="sr-panel" role="dialog" aria-modal="true" aria-labelledby="srDialogTitle" tabindex="-1"><header class="sr-head"><h2 id="srDialogTitle">${title}</h2><div class="sr-head-actions">${onBack?'<button class="sr-back" type="button" aria-label="Back" title="Back">←</button>':''}<button class="sr-close" type="button" aria-label="Close" title="Close">×</button></div></header>${body}</section>`;
 document.body.appendChild(l);
 l.querySelector('.sr-close').onclick=closeLayer;
 const back=l.querySelector('.sr-back');if(back)back.onclick=onBack;
 l.onclick=e=>{if(e.target===l)closeLayer()};
 l.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeLayer();return;}
  if(e.key!=='Tab')return;
  const items=[...l.querySelectorAll('button,input,select,[tabindex="0"]')].filter(x=>!x.disabled&&x.offsetParent!==null);if(!items.length)return;
  const first=items[0],last=items[items.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
 });
 l.querySelector('.sr-panel').focus();
 return l;
}
function openScaleRider(trigger){if(!document.querySelector('.sr-layer'))srTrigger=trigger||document.activeElement;genrePicker();}
function genrePicker(){const names=Object.keys(GENRES).sort();const l=layer('Scale Rider — Choose Genre',`<div class="sr-toolbar"><button id="srFav" class="sr-action">★ Favorites</button><button id="srScales" class="sr-action">Scales</button></div><div class="sr-grid">${names.map(g=>`<button class="sr-choice" data-g="${g}">${g}</button>`).join('')}</div>`);l.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>subPicker(b.dataset.g));l.querySelector('#srFav').onclick=()=>favoritesPage(()=>genrePicker());l.querySelector('#srScales').onclick=()=>scalesPage(()=>genrePicker())}
function subPicker(g){const subs=Object.keys(GENRES[g]).sort();const l=layer(`${g} — Choose Style`,`<div class="sr-grid">${subs.map(x=>`<button class="sr-choice" data-s="${x}">${x}</button>`).join('')}</div>`,()=>genrePicker());l.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>progressionsPage(g,b.dataset.s))}
function progressionId(g,s,f){return `${g}|${s}|${f}`}
// songKey: the CRP song key (progression played in it or its relative), or a browse key.
// The song key's scale (major or natural minor), numbered 1–7, shown beside the Scales button.
function keyNotesHtml(k){if(!k)return '';const name=k.minor?'Natural Minor Scale (Aeolian Mode)':'Major Scale (Ionian Mode)',notes=scaleNotes(k.root,SCALES[name],name);return `<div class="sr-key-notes" role="list" aria-label="Notes in ${displayKey(k)}" title="${displayKey(k)}: ${notes.map((n,i)=>`${i+1} ${n}`).join(', ')}">${notes.map((n,i)=>`<span class="sr-key-note" role="listitem"><small>${i+1}</small><b>${n}</b></span>`).join('')}</div>`}
function progressionRow(g,s,it,songKey,F,onFavorite){const k=resolveKey(it.formula,songKey),chords=resolve(it.formula,k),id=progressionId(g,s,it.formula),row=document.createElement('div');row.className='sr-prog';row.innerHTML=`<button class="sr-prog-main" data-add><div class="sr-prog-chords">${chords.join(' • ')}</div><div class="sr-prog-meta">${keyLabel(k)} • ${it.formula} • ${it.label}</div></button><button class="sr-icon" data-play title="Audition full progression" aria-label="Audition full progression">▶</button><button class="sr-icon sr-star ${F[id]?'is-fav':''}" data-star title="Favorite" aria-label="Favorite">${F[id]?'★':'☆'}</button>`;row.querySelector('[data-add]').onclick=()=>{const hadKey=!!key(),ok=window.CRPCore.addProgressionLine(chords,hadKey?songKey:k);if(ok){window.CRPCore.status(`${g} • ${s} • ${keyLabel(k)} progression added as a new line.`);if(!hadKey&&key())setTimeout(()=>progressionsPage(g,s),0)}};row.querySelector('[data-play]').onclick=()=>window.CRPCore.auditionProgression(chords);row.querySelector('[data-star]').onclick=()=>{const x=favs();if(x[id])delete x[id];else x[id]={g,s,f:it.formula};saveFavs(x);onFavorite?.()};return row}
// Beat Maker's generator starts on the genre and style picked here last.
function rememberStyle(g,s){try{localStorage.setItem('scale-rider-last-style-v1',JSON.stringify({genre:g,style:s,at:Date.now()}))}catch{}}
function progressionsPage(g,s){rememberStyle(g,s);const selected=key(),items=variants(GENRES[g][s],g,s);const note=selected?`${displayKey(selected)} • Tap the progression to add it as a new CRP line. ▶ auditions every chord in order.`:'No Key selected • Showing this style in every key. Tap a progression to add it and set that key. ▶ auditions every chord in order.';const l=layer(`${g} • ${s}`,`<div class="sr-toolbar"><button id="srFav">★ Favorites</button><button id="srScales">Scales</button>${keyNotesHtml(selected)}</div><p class="subtle">${note}</p><div class="sr-prog-list"></div>`,()=>subPicker(g)),box=l.querySelector('.sr-prog-list');
 const render=()=>{const F=favs();box.innerHTML='';if(selected){items.forEach(it=>box.appendChild(progressionRow(g,s,it,selected,F,render)));return;}ALL_PCS.forEach(pc=>{const h=document.createElement('h3');h.className='sr-key-group-title';h.textContent=pcHeading(pc);box.appendChild(h);items.forEach(it=>box.appendChild(progressionRow(g,s,it,keyAt(pc,formulaMinor(it.formula)),F,render)))});};render();l.querySelector('#srFav').onclick=()=>favoritesPage(()=>progressionsPage(g,s));l.querySelector('#srScales').onclick=()=>scalesPage(()=>progressionsPage(g,s))}
function favoritesPage(onBack=()=>genrePicker()){const F=favs(),items=Object.values(F),selected=key(),groups={};items.forEach(x=>(groups[x.g]??=[]).push(x));const l=layer('★ Scale Rider Favorites',`<div class="sr-toolbar"><button id="srGenres">Genres</button><button id="srScales">Scales</button>${keyNotesHtml(selected)}</div><p class="subtle">${selected?`${displayKey(selected)} • Favorites are narrowed to the selected key.`:'No Key selected • Favorites are shown in every key.'}</p><div id="srFavList"></div>`,onBack),box=l.querySelector('#srFavList');if(!items.length)box.innerHTML='<p>No favorites yet. Tap ☆ beside any progression to save it here.</p>';Object.keys(groups).sort().forEach(g=>{const h=document.createElement('h3');h.className='sr-genre-title';h.textContent=g;box.appendChild(h);groups[g].sort((a,b)=>a.s.localeCompare(b.s)).forEach(x=>{const keys=selected?[selected]:ALL_PCS.map(pc=>keyAt(pc,formulaMinor(x.f)));keys.forEach(songKey=>{const kk=resolveKey(x.f,songKey),chords=resolve(x.f,kk),r=document.createElement('div');r.className='sr-prog';r.innerHTML=`<button class="sr-prog-main"><div class="sr-prog-chords">${chords.join(' • ')}</div><div class="sr-prog-meta">${keyLabel(kk)} • ${x.s} • ${x.f}</div></button><button class="sr-icon" title="Audition full progression" aria-label="Audition full progression">▶</button><button class="sr-icon sr-star is-fav" title="Remove favorite" aria-label="Remove favorite">★</button>`;r.children[0].onclick=()=>{const hadKey=!!key(),ok=window.CRPCore.addProgressionLine(chords,hadKey?songKey:kk);if(ok&&!hadKey&&key())setTimeout(()=>favoritesPage(onBack),0)};r.children[1].onclick=()=>window.CRPCore.auditionProgression(chords);r.children[2].onclick=()=>{const z=favs();delete z[progressionId(x.g,x.s,x.f)];saveFavs(z);favoritesPage(onBack)};box.appendChild(r)})})});l.querySelector('#srGenres').onclick=genrePicker;l.querySelector('#srScales').onclick=()=>scalesPage(()=>favoritesPage(onBack))}
function parseKey(raw){const m=String(raw).trim().replace(/♭/g,'b').replace(/♯/g,'#').match(/^([A-Ga-g])([#b]?)\s*(m|minor)?$/i);if(!m)return null;const root=m[1].toUpperCase()+m[2];return root in NI?{root,minor:!!m[3]}:null}
// Name a scale's root like a key of the same quality (minor-third scales use minor key names).
function scaleRootName(pc,ints,typed=null){return tonicName(pc,ints.includes(3)&&!ints.includes(4),typed);}
function scaleNotes(root,ints,name=''){
 const pcs=ints.map(i=>(NI[root]+i+120)%12),degrees=SCALE_DEGREES[name];
 if(Array.isArray(degrees)&&degrees.length===pcs.length)return pcs.map((pc,i)=>spelledPitch(root,degrees[i],pc));
 return pcs.map(pc=>N[pc]);
}
function applyScale(name,k){activeScale={name,root:k.root,intervals:[...SCALES[name]]};renderActive();window.dispatchEvent(new CustomEvent('scale-rider-change',{detail:activeScale}));window.CRPCore?.scheduleAutoSave?.();closeLayer();window.CRPCore?.status?.(`${k.root} ${name} is active for Scale Rider notes.`)}
function scalesPage(onBack=()=>genrePicker()){const selected=key(),initial=selected?`${selected.root}${selected.minor?'m':''}`:'';const l=layer('Scale Rider — Scales',`<div class="sr-toolbar"><button id="srGenres">Progressions</button><button id="srFav">★ Favorites</button></div><div class="sr-keybox"><label>Scale key <input id="srScaleKey" value="${initial}" placeholder="All keys" aria-label="Scale key"></label><span class="subtle">${selected?'Showing the selected song key. Clear the field to browse every key.':'No Key selected — showing every key. Enter a key here to narrow the scale list.'}</span></div><div class="sr-scale-list"></div>`,onBack),box=l.querySelector('.sr-scale-list'),input=l.querySelector('#srScaleKey');const draw=()=>{const raw=input.value.trim(),manual=parseKey(raw);box.innerHTML='';if(raw&&!manual){box.innerHTML='<p class="subtle">Enter a valid key such as C, F#, Bb, Am, or F#m.</p>';return;}const pcs=manual?[NI[manual.root]]:ALL_PCS;pcs.forEach(pc=>{const h=document.createElement('h3');h.className='sr-scale-key-title';h.textContent=manual?manual.root:pcHeading(pc);box.appendChild(h);Object.entries(SCALES).forEach(([name,ints])=>{const root=scaleRootName(pc,ints,manual?.root);const b=document.createElement('button');b.className='sr-scale-card';b.innerHTML=`<strong>${root} ${name}</strong><span>${scaleNotes(root,ints,name).join(' • ')}</span>`;b.onclick=()=>applyScale(name,{root,minor:false});box.appendChild(b)})})};input.oninput=draw;draw();l.querySelector('#srGenres').onclick=genrePicker;l.querySelector('#srFav').onclick=()=>favoritesPage(()=>scalesPage(onBack))}
function renderActive(){
 const wrap=document.getElementById('scaleRiderActive'),title=document.getElementById('scaleRiderActiveTitle'),box=document.getElementById('scaleRiderActiveNotes');if(!wrap||!title||!box)return;
 if(!activeScale){wrap.hidden=true;return}wrap.hidden=false;title.textContent=`${activeScale.root} ${activeScale.name}`;
 const notes=scaleNotes(activeScale.root,activeScale.intervals,activeScale.name),noteMode=window.CRPCore?.mode==='note';
 box.innerHTML=notes.map(n=>noteMode?`<button class="scale-rider-note chip" type="button" data-scale-note="${n}" title="Add ${n} to the selected line">${n}</button>`:`<span class="scale-rider-note">${n}</span>`).join('');
 if(noteMode)box.querySelectorAll('[data-scale-note]').forEach(b=>b.addEventListener('click',()=>window.CRPCore?.addScaleNote?.(b.dataset.scaleNote)));
}
function auditCatalog(){
 const problems=[],core=window.CRPCore,total={formulas:0,progressions:0,scales:0};
 Object.entries(GENRES).forEach(([g,styles])=>{
   Object.entries(styles).forEach(([st,formulas])=>{
     variants(formulas,g,st).forEach(it=>{
       total.formulas++;
       ALL_PCS.forEach(pc=>{
         total.progressions++;
         const k=keyAt(pc,formulaMinor(it.formula)),tokens=it.formula.split('-').filter(Boolean),chords=resolve(it.formula,k);
         if(chords.length!==tokens.length){problems.push(`${g}/${st}: ${it.formula} resolved ${chords.length}/${tokens.length}`);return;}
         const check=core?.validateChordSequence?.(chords);if(check&&!check.valid)problems.push(`${g}/${st}: ${it.formula} unsupported ${check.invalid.join(', ')}`);
       });
     });
   });
 });
 Object.entries(SCALES).forEach(([name,ints])=>{
   total.scales++;const unique=new Set(ints);if(!ints.length||unique.size!==ints.length||ints.some(n=>!Number.isInteger(n)||n<0||n>11))problems.push(`Scale intervals invalid: ${name}`);
   ALL_PCS.forEach(pc=>{const root=scaleRootName(pc,ints),notes=scaleNotes(root,ints,name);if(notes.length!==ints.length||notes.some(n=>core?.validateNote&&!core.validateNote(n)))problems.push(`Scale notes invalid: ${root} ${name}`)});
 });
 return {ok:problems.length===0,problems,total};
}
// Scale selection belongs to the project, never to the browser/session. Older
// projects without scaleRider data intentionally load OFF.
try{localStorage.removeItem('scale-rider-active-v1')}catch{}
function normalizeProjectScale(saved){
 if(!saved?.name||!saved?.root||!SCALES[saved.name]||!(saved.root in NI))return null;
 return {name:saved.name,root:saved.root,intervals:[...SCALES[saved.name]]};
}
function loadProjectScale(project){activeScale=normalizeProjectScale(project?.scaleRider);renderActive();window.dispatchEvent(new CustomEvent('scale-rider-change',{detail:activeScale}));}
function clearProjectScale(){activeScale=null;renderActive();window.dispatchEvent(new CustomEvent('scale-rider-change',{detail:null}));}
window.ScaleRider={get active(){return activeScale},genres(){return Object.fromEntries(Object.keys(GENRES).map(g=>[g,Object.keys(GENRES[g])]))},pitchClasses(){return activeScale?activeScale.intervals.map(i=>(NI[activeScale.root]+i)%12):null},open:()=>openScaleRider(),renderActive,audit:auditCatalog,capture(){return activeScale?{name:activeScale.name,root:activeScale.root}:null},loadProject:loadProjectScale,newProject:clearProjectScale};
// ?scaleRider=1 (the home-screen widget's Scale Rider button) opens Scale Rider once the page is ready.
function openFromLink(){try{const q=new URLSearchParams(location.search);if(q.get('scaleRider')!=='1')return;q.delete('scaleRider');const qs=q.toString();history.replaceState(history.state,'',location.pathname+(qs?'?'+qs:'')+location.hash);setTimeout(()=>openScaleRider(document.getElementById('scaleRiderBtn')),300)}catch{}}
function boot(){document.querySelectorAll('#scaleRiderBtn,#leadScaleRiderBtn').forEach(btn=>btn.addEventListener('click',()=>openScaleRider(btn)));openFromLink();renderActive();setTimeout(()=>{const a=auditCatalog();if(!a.ok)console.warn('Scale Rider catalog audit failed',a);else console.info(`Scale Rider audit OK: ${a.total.progressions} resolved progressions, ${a.total.scales} scales.`)},0)} document.readyState==='loading'?document.addEventListener('DOMContentLoaded',boot):boot();
})();
