# Changelog

## v3.4.1 — new look, Link SRP, dictation, drums

### New look
- **A user manual** (`manual.html`): every module, step by step, with tips and troubleshooting. Open it
  from **📖 Manual** in the corner of the Song Rider Suite banner (a round 📖 on phones). It works offline.
- **New Song Rider Suite logo** (gold rider and sound wave in a gold ring): app icon on phones,
  tablets and computers, the splash screen when the installed app opens, a short loading screen
  the first time the suite opens in a visit, Chord Rider PDF/PNG exports and the lock-screen
  media controls.
- **Gold module icons** on the Chord Rider, Baby DAW and Song Rider buttons in every skin.
- All the old skull art is gone (stickers, icons, Baby DAW button art, skeleton horses).
- On computers and tablets, Chord Rider Pro, Baby DAW and Song Rider Pro span the screen, lined up with
  the mode buttons and Track Master bar (they were a narrow 1180 px column).
- The SONG RIDER PRO title has clean letter edges like CHORD RIDER PRO's (the leftover haze from its
  cut-out is gone), and its PRO is green in every skin.
- On phones the Song Rider Suite banner spans the whole top line, and the Chord Rider Pro / Song
  Rider Pro titles fill their row up to the Hide button.

### Better instrument sounds (every instrument)
- **Real recordings** for 16 instruments, from free sample libraries that allow use and sharing
  (credits under "Sound credits" in the sound picker):
  - Piano (Salamander Grand, a Yamaha C5) and Electric Grand (Yamaha CP-80)
  - Electric Piano (a 1977 Rhodes) and Bass
  - Acoustic (Martin HD-28), Acoustic Nylon (from the Fluid R3 sound bank) and Electric (a Fender, recorded
    clean)
  - Sax, Alto Sax, Trumpet, Trombone, Horn, Tuba and Flute; the winds and brass hold notes for as long
    as you hold them
  - Vibraphone and Marimba
- **Built from the recordings:** Bright Grand; Jazz, Muted, Crunch, Drive and Wah Wah Electric (through
  an amp simulation); Brass Section (trumpet, trombone and horn played together).
- **New synthesized sounds:** Vintage E-Piano (FM), Synth (string ensemble), Warm Synth Pad, Poly Synth,
  Saw Synth, Synth Brass, Clavinet, Funk Organ (drawbar organ with a rotating-speaker shimmer), and the
  Funky Worm and G-Funk Whistle, which now glide between notes.
- **Every instrument plays at the same loudness**, so switching sounds no longer jumps in volume. Levels
  are matched on the average of how loud a sound is on full-range speakers and on a phone speaker, so
  mellow sounds (vibraphone, electric pianos, pads) aren't lost on a phone and don't boom in the car.
- **Every recorded note is in tune** to within a few cents. 80 recordings were slightly off (the electric
  guitar's open A string was 10 cents sharp, the bass's low notes up to 14, the Electric Grand's lowest
  note 19), which made chords like Am7 or Fmaj7 beat.
- **Acoustic Nylon replaced.** The first recording had low rumble, hiss and a muffled tone; the new one
  is clean and clear.
- **Vintage E-Piano fixed.** Every note carried a drifting offset that thumped and made the volume pump,
  and its tone swirled; it now rings and decays cleanly.
- **Saw Synth, Poly Synth and Warm Synth Pad each sound distinct.** Saw Synth is a bright, cutting lead;
  Poly Synth a classic polysynth pad whose filter sweeps open on every chord ("wow"), with a wide chorus;
  Warm Synth Pad a slow, soft, dark swell.
- **Funky Worm and G-Funk Whistle are clearly audible on phones.** The worm has a brighter, Moog-style
  tone a phone speaker can play, the whistle sounds an octave above the written note like a real
  whistle, and both sit 2 dB above the other sounds as lead sounds.
- Used everywhere instruments play: Chord Rider, Baby DAW, Track Master and WAV exports.
- The sounds are served by the app itself and kept on the device after first use, so they load faster
  and work offline. The old General MIDI sounds remain as an automatic backup.

### Rhyme box no longer hides the last lines (v3.4.80)
- In Song Rider Pro, while the rhyme box is open the song gets extra room at the bottom, so the last
  lines can be scrolled up above the box. The line you are typing stays above it too.

### Playhead follows what you hear (v3.4.79)
- **The Track Master playhead and the Chord Rider card highlight now follow the sound you hear**, not
  the moment the app schedules it. Phones play sound a little after it is scheduled (more over
  Bluetooth), so the playhead ran ahead of the music. The delay the device reports is taken off, and
  Pause/Stop leave the playhead where you heard it.

### Chord Rider edits close up again (v3.4.78)
- **Deleting or shortening a chord in Chord Rider pulls the chords after it up again**, as it always
  did. Since v3.4.75 a song edited in Track Master kept every chord at a fixed beat, so a Chord Rider
  delete left a blank spot in Track Master. Now only chords you placed after a gap (or on top of
  another) in Track Master keep their fixed beat; everything else follows the chord before it.
- Moving a chord card to another Chord Rider line never changes when it plays.

### Sustain per chord track (v3.4.77)
- **Each chord track has its own Sustain**, so an original can ring while its duplicate plays short
  (or the other way round). Switching tracks in Baby DAW shows that track's setting. Tracks saved
  before keep the setting they were playing with.

### One-time cleanup of hidden chords (v3.4.76)
- **The first time a song opens, each chord track is cleaned up once**, keeping exactly what you
  hear: a chord hidden completely under another is removed, a chord partly covered is trimmed to
  the part that plays, and the Chord Rider lines are put back in time order (moving as few chords
  between lines as possible). Nothing that plays changes. Note-mode tracks are left alone.
- The track's chords from before the cleanup are kept with the song, so they can be brought back
  if anything looks wrong. The cleaned song is saved the next time you save or edit it.

### Chord lines stay in step with Track Master
- **A chord moved in Track Master now moves to the Chord Rider line of its new time.** Before, it
  stayed listed in its old line (often Line 1) even when it sat under other chords later in the
  song, where it was silent. Pasted, dropped and duplicated chords are filed by time the same way
  (before, they could also end up in Line 1).
- **Moving, trimming or deleting one chord in Track Master no longer shifts the chords after it.**
- **A chord added or lengthened in Chord Rider pushes the later chords along** in a song arranged
  in Track Master, instead of sliding in underneath the next line's first chord (silent).
- Songs already affected are tidied by the one-time cleanup above (v3.4.76).

### Track Master: drag to the edge to scroll
- **Moving or trimming an event at the edge of the screen scrolls the timeline that way**: right or
  left along the song, up or down through the tracks, faster the nearer your finger is to the edge.
  Past the end of the song the timeline grows, so an event can go anywhere. Works for chord, lead,
  drum and vocal events, on phones (hold, then drag) and with a mouse.
- Scrolling starts after the event has rested near the edge for a moment (v3.4.75), so a trim that
  just ends close to the edge is not stretched further.
- An edit no longer drops the view back to the top track when the tracks are taller than the screen.

### Beat Maker: every Scale Rider genre, real cymbals and swing
- **The Beat Generator has Scale Rider's genres and styles**: 18 genres, 103 styles (was Rock, Pop, Rap,
  Trap, Boom Bap, G-Funk). Each style has its own groove at Simple, Medium and Busy, its own fill and
  swing: jazz ride and hat on 2 and 4 with a triplet shuffle, reggae one drop, reggaeton dembow, house
  and disco four on the floor, bossa nova rim, son clave for salsa (two bars), the African bell, Arabic
  maqsum/baladi/saidi, taiko and Chinese percussion, classical timpani, trap and drill hats, gospel
  chops, Motown snare on every beat, metal double kick and gallops, and more.
- **It starts on the style last picked in Scale Rider** (until you pick another in the Beat Maker).
- **Ride, Ride Bell and Crash**: three new drum rows, real studio recordings of a jazz kit (Virtuosity
  Drums by Versilian Studios, CC0; see Sound credits). They play everywhere and export to WAV and MIDI
  (General MIDI notes 51, 53 and 49).
- **Swing** next to Feel: Straight, Light swing, Shuffle (triplet) or 16th swing. The off-beats play
  late while the grid stays straight; heard in Chord Rider, Baby DAW, Track Master, the WAV export,
  Studio MIDI and Drag to DAW MIDI.
- Older songs and the one-word styles (rock, rap, trap, …) keep working.

### Track Master: Move Track, Drag to DAW and steadier scrolling
- **What you see is what you hear on a chord track.** A chord hidden under another clip (tucked completely
  underneath, or with its end dragged under the next chord) kept playing along, and *Chords Used* showed both.
  Now the clip on top wins: a hidden stretch is silent in playback, Chords Used, WAV and MIDI exports, and a
  chord's clip ends where a clip on top of it begins. Note-mode tracks can still overlap. Saved chords are untouched.
- **New subtitle:** Track Master reads *Arrange · Mix · Record · Master* (it was *Vocal Event Editor*, from when it only
  edited vocals).
- **Tracks stay below the ruler.** Scrolling down no longer slides track titles over the Multi Select corner or
  the timeline ruler, and the timeline only scrolls up and down when there are more tracks than fit (the START
  and loop guide lines used to make it scroll even with two tracks).
- **No blank band above the tracks** in a song without a vocal track (an empty "No vocal tracks yet" box sat
  there; the Track Effects panel and every track's ⋮ menu show how to add one).
- **The timeline ends at the last track.** Below it the skin's own background shows instead of an empty grid,
  and the grid, playhead and START / loop lines stop at the last track. New tracks fill the space as you add them.
- **Holding a track's title opens its menu** instead of starting a reorder, so a long touch while scrolling no
  longer moves tracks by accident. The Drums title has a menu too.
- **Move Track** (in the track menu): the title box glows gold; drag it up or down and let go. Tap elsewhere to cancel.
- **Drag to DAW** (in the track menu): choose **All** events or **Select** the ones you want. Chord / Note,
  Lead / Bass and Drums tracks become a MIDI file (drums on General MIDI drum notes), vocal tracks a WAV of the
  chosen clips. On a computer drag the gold file chip into your DAW; on a phone or tablet tap Save or Share.
  Files start at bar 1 of the song, so they line up when dropped at bar 1, and MIDI files carry the tempo.

### Colourful Scale Rider progressions and better key detection
- **Scale Rider**: every progression keeps its Core, 7th color and Color versions and now also comes in
  colourful versions in the colours its style uses: **9th color** and **13th color** (R&B, soul, funk, gospel,
  jazz, house, afrobeats, lo-fi, boom bap, G-funk), **Altered** dominants with b9, #9, #11, b13 and alt (jazz,
  neo-soul, alternative R&B, gospel), **Add9 & sus** (pop, worship, hymns, folk, country, rock), **9th & 13th**
  (blues: I9, IV13, V7#9) and **Dark color** with add9, maj7#11, 6 and b9 chords (trap, drill, hip hop, EDM,
  reggaeton, progressive metal). Punk, grunge, hard rock and metal stay in power chords and triads.
  Scale Rider now has 1,954 progressions, each playable in all 12 keys.
- **Key detection**: 9th, 11th and 13th chords count as the 7th chords they grow from, so
  `Fm9 Bb13 EbMaj9 Cm9` (ii9–V13–Imaj9–vi9) is read as Eb major, not F minor.
- **Saved songs keep an automatic key automatic**: a key Chord Rider filled in by itself is saved as automatic,
  so reopening the song (or its Baby DAW parts) lets it follow the chords. Songs saved earlier whose key was
  guessed as F minor for `Fm9 Bb13 Ebmaj9 Cm9` now open in Eb. A key you typed is never changed.
- **Chords that fit** also suggests 9ths, 11ths, 13ths, 6/9 and 7sus4 chords in the key (and V7b9 in minor keys).
- **Song Rider AutoScroll**: pausing right after tapping a line, then scrolling to another line, now resumes on
  the line scrolled to (it used to go back to the tapped line if the page was still gliding to it).

### More chords: 13ths, 11ths, 6/9 and altered chords
- Chord Rider now reads **13th chords** (C13, Cm13, Cmaj13, C13sus4, C13b9, C13#9, C13#11), **11th chords**
  (C11, Cm11, Cmaj11, Cm11b5), **6/9 chords** (C6/9, Cm6/9; C69 works too), **9sus4**, **mMaj9**,
  **maj9#11**, **maj7#5**, **m7#5**, **dim(maj7)**, **add2** and **add13**, and altered dominants (7#11, 9#11,
  7b13, 7#9#5, 7b9b5, 7b9#5, 9b5, 9#5, 7b9b13, 7#9b13 and 7alt). Each one plays, shows its notes on the piano and
  draws a guitar shape in every neck style.
- More ways of writing a chord are understood: **Maj** with a capital M (EbMaj9), **mi7**, **-7**, **Δ**/**Δ7**,
  **M13**, **sus** (= sus4), **9sus**, **+7**/**aug7**, **ø**, and chords in brackets (C(add9), Bm7(b5), Cm(maj7)).
- Song Rider: chord rows with these chords (for example `Fm9 Bb13 EbMaj9 Cm9`) are recognised as chords, and
  9th, 11th and 13th chords now play with their 7th (C13 = C E G Bb D A, Cmaj9 = C E G B D).
- Scale Rider: Neo-Soul, Jazz Standards, Smooth Jazz and Urban Gospel gained progressions with 11ths and 13ths,
  including ii9–V13–Imaj9–vi9 (Fm9 Bb13 Ebmaj9 Cm9 in Eb).

### Scale Rider: R&B and nine more genres
- **New genres**: R&B (Classic R&B, 90s R&B, Neo-Soul, Contemporary R&B, Slow Jam, Alternative R&B),
  Soul, Funk (with Disco and Boogie), Jazz (Standards, Bebop, Modal, Bossa Nova, Smooth Jazz, Jazz Ballad,
  Gypsy Jazz), Blues (12-Bar, Minor, Slow, Chicago, Delta, Blues Rock), Reggae (with Dancehall, Ska and
  Dub), Folk (with Americana, Bluegrass and Celtic), Latin (Reggaeton, Salsa, Bachata, Cumbia, Latin Pop)
  and Afrobeats (with Amapiano and Highlife).
- **New styles**: K-Pop, Indie Pop and Synth-Pop under Pop; Indie and Pop Punk under Rock; Synthwave
  under EDM.
- Every progression, in every key, uses only chords Chord Rider can build and play.

### Faster opens from the widget
- **One loading screen, not two**: when the widget opens the suite, Android has just shown the app's own
  loading screen, so the suite's logo screen is skipped. Opening the suite any other way still shows it
  once per visit.
- **The suite no longer downloads all its code on every open**: it still checks each file with the
  server, but an unchanged file is reused from the phone (the server answers "unchanged"), so pages open
  about a second sooner on a phone connection.

### Widget 1.8: Song Rider songs play their newest take
- **▶ on a Song Rider song that isn't linked to Chord Rider plays its newest audio**: the last take you
  recorded or audio file you uploaded to it (its recordings list), right on the phone. Archived Song Rider
  songs too. Delete that take and the one before it plays; with none left, Play opens the suite as before.
  Linked songs still play their Chord Rider song (or their own newest take while that has no copy yet).
- How: signed in, Song Rider tells the server which file in your cloud recordings is each song's newest
  (`/api/widget/audio/link`), under the widget's code. Nothing is copied: the widget fetches that one file.
  It needs the take to be saved to the cloud and Song Rider opened since.
- The widget plays any audio format Song Rider keeps (MP3, WAV, M4A, OGG, WebM), files up to 64 MB, and
  keeps up to 200 MB of songs on the phone.
- Fixed: audio copies of songs that hadn't changed for 4 months could be cleared away while the widget
  still offered to play them. Now only the copies of widgets nobody has used for 4 months are cleared.

### Widget 1.7: Play right from the Home screen
- **▶ Play on the widget plays the song on your phone**, without opening the suite. While it plays, ▶
  becomes Ⅱ Pause, the song bar says "Playing", and a notification and the lock screen show Pause and
  Stop (Bluetooth and headphone buttons work too). Unplugging headphones or a call pauses it. ■ Stop, or
  Stop in the notification, ends it. The 1×1 Play and Stop buttons work the same way.
- How: when you open a song in Chord Rider or Baby DAW with the widget linked, and leave it for a few
  seconds, the suite makes an audio copy of its mix (Opus, about 100 KB for 10 seconds; songs up to 6
  minutes) and keeps it on the server under the widget's code. It makes a new copy only when the song's
  sound changes (chords, tempo, instrument, parts or drums), never while you play or record. The widget
  downloads a copy the first time it plays it and keeps it on the phone (up to 80 MB).
- A Song Rider song plays the Chord Rider song it's linked to. Songs without a copy yet (Song Rider songs
  without a link, or songs you haven't opened since linking the widget) still open the suite to play.
- Opening the suite to play or record stops a song the widget is playing, so two don't play at once.

### Widget 1.6: the arrows follow the Archive
- With Archive on, the song bar's ‹ › arrows step through the archive the list shows (the lit module's),
  and the bar says "Archive" (e.g. "Chord Rider · Archive · 80 BPM"); Play, Record a take and the name use
  the archived song shown. Turning Archive off, or switching module while it's on, puts the bar back on the
  song open in the suite. In 1.5 the arrows kept stepping through the regular songs.

### Widget 1.5: Archive tab, and a cloud dot you can trust
- **Archive** on the tall widget, next to Chord Rider and Song Rider: it switches the list to the archive of
  the module that's lit (Chord Rider's archive or Song Rider's), newest first. Switch modules while it's on to
  see the other archive; tap it again to go back. Tap an archived song to open it. The ‹ › arrows stay on active
  songs (1.6: they follow the Archive). The tabs share the row evenly and shrink their text to fit narrow widgets; the cloud words moved under them.
- **"Cloud save failed" no longer shows for a dropped connection.** The widget showed red when any cloud
  request failed, including a check for other devices' changes cut off when the phone put the app away, and
  a stale "Saving to cloud" or red state left by the module you weren't using kept showing until you opened
  it again. Now red means the server turned an upload down (or the account is signed out), and it names the
  module and the reason (for example "Song Rider cloud save failed: signed out"). Songs waiting for a
  connection show amber, "N songs not uploaded". A module that isn't open never shows "Saving". Chord Rider's
  count of songs waiting also includes deletes not yet sent.

### Widget 1.4: pick a song with ‹ ›
- ‹ › arrows on the song bar step through your songs on the widget, Chord Rider and Song Rider together,
  newest first. Play, Record a take and tapping the name use the song shown (a Chord Rider song records in
  Baby DAW). The bar follows the suite again once you open another song there. Hidden with fewer than two songs.
- Opening a song from the widget while a never-saved Chord Rider song is open now asks "Save this project?"
  first, like Projects does. Before, the unsaved song stayed hidden in its draft slot.

### Widget 1.3: no more crashes
- Android reported the widget "crashing frequently". On Android 14 and later the system refuses to schedule a
  background job that waits for a network unless the app declares `ACCESS_NETWORK_STATE`, and the widget's
  song-list refresh jobs did not. Every button tap opened the suite and then crashed the widget app, and
  Android stops delivering taps to an app that keeps crashing, so the Chord Rider / Song Rider tabs only
  switched now and then. 1.3 declares the permission, and a refused job can no longer crash the widget.
- The list's Chord Rider / Song Rider tabs and its refresh button are bigger (36dp), so they are easier to hit.
- The off-device widget check (`android-widget/check/run.sh`) now taps the tabs and checks that every
  network job has its permission.

### 24k gold Scale Rider
- Both Scale Rider buttons (Chord Rider's, next to the key, and Baby DAW's Lead/Bass editor) are now the same
  24k gold as Track Master, with its shine, in every skin, matching the widget.

### Widget 1.2: your songs, Record a take, Play/Stop, more sizes, tiles and shortcuts
- **Song bar** on the widget: the song you have open (tap to open it) and a cloud dot: green all saved, amber
  not uploaded yet, red the last cloud save failed, grey only on this phone.
- **Record a take** (red button): opens the suite and offers to record in the song you have open or in a new
  project (named in the card). Chord Rider songs record in Baby DAW; Song Rider uses its own recorder.
- **Play** and **Stop** buttons. Where the phone needs a tap before playing sound, the suite shows a Play button.
- **Song list**: make the widget taller to scroll your Chord Rider or Song Rider songs and tap one to open it.
- **Smaller sizes**: a 2×1 mini widget (the three circles) and a 1×1 button (a module, Record, Play or Stop).
  The main widget drops the list, then the song bar, as it gets shorter.
- **Quick Settings tiles**: Record a take, Play song, Song Rider Suite.
- **Long-press shortcuts** on the installed suite's icon: Record a take, Song Rider Pro, Chord Rider Pro, Baby DAW,
  Track Master, Scale Rider.
- **24k gold** Scale Rider bar (like Track Master's) and a 24k gold frame around every widget.
- The widget follows the suite's skin by itself (no "Match your widget" prompt with widget 1.2).
- How it works: the widget makes a random code and adds it to the links it opens; the suite posts the song
  names and cloud-save state under that code (`/api/widget/feed`, a new `widget_feeds` table that holds a hash
  of the code), and the widget reads them with it. No login on the widget. New links: `srsAction=record|play|stop`,
  `srsProject=<id>`.
- `android-widget/check/run.sh` runs the widget's code off-device (Robolectric) and draws every widget. It caught
  the play/stop rings filling in solid and the record button showing dark red; both are fixed.

### Widget 1.1: taps open your installed suite app
- Widget taps opened the website in Chrome even with Song Rider Suite installed. Android hides apps from each
  other unless asked for by name, and Chrome's installed web apps only answer links to their own site, so the
  widget could only see Chrome. Widget 1.1 asks for both suite sites by name (and may see every app, for another
  address), so it finds the installed app and opens that.
- The widget app's settings now say where taps open: "your installed app", or the website and how to install
  the app.

### Home-screen widget for Android
- **Song Rider Suite Widget** (`downloads/song-rider-suite-widget.apk`, about 2 MB): a Home-screen widget with
  Chord Rider, Baby DAW and Song Rider circles over Track Master and Scale Rider bars. A tap opens the suite on
  that page, in the installed suite app if there is one, else Chrome. Its settings pick which version of the
  suite it opens (the Claude version by default) and offer "Add the widget to your Home screen".
- **Drawn in your skin:** every skin's widget is drawn from the suite itself (panel background, buttons, gold
  icons, Track Master bar and the skin's Scale Rider colour). Picking a skin in Appearance hands it to the widget;
  when the widget shows another skin (first use, or a skin picked on another device) the suite asks "Match your
  home-screen widget to …?" once, at the top of the page.
- **New link:** `?scaleRider=1` opens Scale Rider (the widget's Scale Rider bar).
- The manual has a "Home-screen widget (Android)" section with the download and install steps, and the iPhone
  alternative (Shortcuts).

### Song Rider Pro: a song opened from the archive shows its name in the Projects box
Opening a song from the Completed Projects Archive put its name in the toolbar row next to the Archive button,
where a long name wrapped and showed behind the buttons, while the Projects box still said "Projects". The name
now shows in the Projects box, as it does for any other song (a long name ends in "…"), and the toolbar row
stays clear.

### Song Rider Pro: the Full Song View header stays at the top for all of AutoScroll
Starting AutoScroll from the top of the page (or in landscape, where the header sits below the setup panel) left
the header part way down the screen, and when AutoScroll looped back to line 1 it scrolled the header back down
off the top. AutoScroll now brings the header to the top of the screen as it starts, with the start line right
under it, and never scrolls above that point, so the header stays at the top until you stop. There is room after
the last line, so a short song pins the same way and its last lines can come up under the header.

### Song Rider Pro: Full Song View lines up after rotating the phone
The line numbers, beat lines and syllable counts in Full Song View were measured once, at the width the
lyrics box had when it was drawn. After turning a phone or tablet sideways (or resizing a computer window)
the lyrics re-wrapped but the markers kept the old positions, so they drifted below their lines. They are now
re-measured whenever the box changes width and once fonts finish loading. The box's height follows too, and
AutoScroll's start line (which uses the same measurements) stays right.

### Song Rider Pro: start AutoScroll on any line
- **The Full Song View header stays pinned** at the top while you scroll (AutoScroll, Play, +, delete).
- **AutoScroll starts on the line under the header**: scroll to the line you want and tap ↕. Before, it worked
  out the start line from the editor's scroll position, but the AutoScroll rows are taller than the editor's
  lines, so it started earlier in the song than the line you were looking at. That line now sits right under the
  header when AutoScroll starts.
- **Tap a line while AutoScroll is on** to carry on from it: at once on beat 1 when nothing is playing, on the
  next bar while the song or drums play (outlined until then), or as the Resume point while paused.
- **Scroll while paused, then Resume**: AutoScroll carries on from the line now under the header.

### Song Rider Pro: floating AutoScroll controls
While AutoScroll is on, a small floating Pause/Resume and Stop pair sits at the bottom left of the screen, so
you can pause or stop without scrolling back up to the header. It does exactly what the header's AutoScroll
buttons do and stays in step with them, sits clear of the R (rhymes) button, moves above the Rhymes panel when
that is open, steps aside while you type, and disappears when AutoScroll stops.

### Chord Rider Pro: the setup controls always open in the compact layout
If Baby DAW last had a Vocals or Lead part selected, Chord Rider Pro opened with Chord/Note on a row of
its own, Octave and Sustain stacked down the right side, and Build under the chord box, until you switched
workspaces a couple of times. It now always opens, and shows again after Hide, in the compact layout:
Chord/Note, Octave and Sustain on one row, and Build beside the chord box.

### Track Master: bar numbers on the ruler
Beside each bar's beat number the ruler now names the bar ("5 BAR 2"), smaller and lighter than the beat
number and in the ruler's own colour in every skin; when bars are drawn close together only every 2nd or 4th
is named. The loop strip's label is a darker cyan on light skins so it stays readable.

### Vocals: a backup recorder for phones whose audio engine stalls in call mode
Recording in No-headphones mode on a phone still said the take was too short: in call mode the audio engine
can deliver little or no mic audio to the take. Each take now also runs the browser's own recorder
(MediaRecorder, what voice-memo and call sites use) on the same mic. If the take comes out empty, that
recording is decoded and trimmed (from when the backing was heard to Stop) and saved instead, marked as
approximate timing. If nothing at all came in, the message gives the details (audio heard and kept, the
backup's size, sample rate, engine state) to send along.

### Vocals: a take is kept even when the phone's timing is off (No-headphones mode)
On a phone, recording in No-headphones mode said "Recording was too short" and kept nothing. Echo
cancellation puts Android into call mode, where the timing a take is lined up with can be wrong (the mic
context's clock, or a delay reported in milliseconds), so the take was cut from a moment that never came.
- Reported delays are kept to what a real device can have (a value over 2 is read as milliseconds).
- Everything the mic sends is kept until the take holds a second of audio. If the lined-up take comes out
  empty, it is rebuilt from that, from when the backing was heard to when Stop was tapped (by the page clock,
  which the audio clocks cannot throw off), and the singer is told it may need a nudge in Track Master.
- If the mic sent no sound at all, the message says so (sample rate, mic clock state) and, in No-headphones
  mode, suggests turning it off, instead of "Recording was too short".

### Vocals: no false "backing in the mic" warnings; clearer message
Recording in No-headphones mode saved the take but could warn that the backing got into the mic when it had
not, and the warning ("Re-record…") read as if the take had failed. A steady tone in tune with a backing note
(a held note, Chrome's test-mic beep on the song's G) could look like backing in the mic. The check now also
requires the backing to be there in the take's quiet stretches (its pauses: measured -4 dB with backing in the
mic, -30 dB on a clean take, -60 dB for the test beep) and only looks at delays a speaker can make. The
message starts with "Take N is saved", and in No-headphones mode suggests turning the backing down instead
of turning on the mode that is already on.

### Chord Rider Pro: no blank space under a short line on phones
On phones the lines are a swipe carousel, which was as tall as its longest line: a 4-chord line next to an
8-chord line showed about a screen of blank space before "Line 1 / 4". The carousel now takes the height of
the line in view (blending while a swipe is between two lines) and follows lines that change size.

### Track Master: loop a section
- **🔁 Loop** in the transport (L on a computer) loops the selected time range, or 4 bars from the playhead.
- **Loop markers**: a cyan strip with ⟦ ⟧ handles under the START/FINISH flags. Drag a handle to set the
  loop's start or end, or the middle to move it; they snap to the grid. Labelled with the bars it plays
  ("LOOP bars 1–4").
- While on, the transport plays and repeats between the markers, with Repeat on or off: instruments, vocals
  and the drum regions (Beat Maker follows the loop range). Changing the loop while playing takes effect at
  once. Saved with the song; undoable; the WAV export still uses START/FINISH.
- The 🎧 No-headphones button moved from the transport to Track Master's toolbar (icon only on phones), so
  the transport keeps one row on phones with 🔁 added.

### Vocals: No-headphones mode, and a warning when the backing got into the mic
- **No-headphones mode** (per device): a box under 🎙 Mic and a 🎧 Headphones / 🔊 No headphones button in Track Master's toolbar.
  It records with the browser's echo cancellation, which takes most of the backing out of the mic.
- **Backing in the mic is detected.** While a take records over backing, what the speakers play is captured
  too; afterwards the two are compared (GCC-PHAT on the voice band: the backing's own waveform shows as one
  sharp peak at the speaker-to-mic delay, a voice that only follows the beat does not). A take with backing
  in it gets a message (in Track Master and the vocal panel) and a ⚠ Backing in mic badge.

### Vocals no longer pump or distort the music (even quiet ones)
The piano still distorted under a quiet, rapped vocal with Auto-Tune. Vocals and music shared the master's
loudness stage (+14 dB drive, glue compressor, fast limiter), set for the quiet instrument samples; a vocal
made it turn the music down and up with every syllable. Measured on a WAV export of piano chords with a
-37 dBFS rapped vocal: the piano dipped about 2 dB (up to 4 dB) and picked up distortion 25 dB below it.
- Vocals now have their own copy of that stage (same drive, glue and limiter) and their own copy of the song
  effects, joining the music just before the final safety stage. Alone, a vocal sounds exactly as before;
  the music is no longer touched by it (export test: the chords' level moves less than 0.3 dB with a vocal
  playing; on the old routing it moved 9 dB). The two paths together stay under the final soft clipper.
- Auto-Tune's pitch tracking is spread across the audio engine's time slices instead of landing in every
  fourth one, so its peak cost per slice is about 35–40% lower, which makes crackles on slower computers less likely.

### Vocals: recording on a computer, and music that distorted under a vocal
- **Music distorted while a vocal played.** A take recorded hot (typical of a computer mic with its boost on
  and no automatic gain) drove the master's compressor and limiter hard: with a vocal at -12 dBFS RMS the
  instruments dropped about 13 dB and pumped ±4–5 dB with every syllable, with about 3% distortion. A take is
  now played at the level the vocal chain is set up for (-24 dBFS RMS while singing) when it is louder than
  that, in playback, take preview and the WAV export; quieter takes are unchanged.
- **Recording on a computer.**
  - A mic that refuses the clean settings records with plainer ones.
  - The recording runs at the mic's own rate (44.1 kHz on many PCs, 16 kHz on a Bluetooth headset), which
    some browsers require.
  - Why a recording did not start (mic blocked, missing or in use) is now shown in Track Master and under the
    vocal part, not only in Chord Rider's status line hidden behind them.
  - The mic is released after each take (unless Mic check is on), so the browser's mic light goes off and a
    Bluetooth headset leaves call mode.

### Beat Maker: half time and double time
A **Feel** choice in the drum editor (next to Grid): **Half time** plays the pattern at half speed (one
pattern bar lasts two song bars; a snare on 2 and 4 lands on 3), **Normal**, or **Double time** (twice as
fast). The song's BPM does not change. Saved with the beat and with each Track Master drum region (a new
region is long enough for a half-time bar), and heard in Chord Rider, Baby DAW, Track Master, Preview and
the WAV export.

### Song Rider Pro: the BPM box shows all three digits on a computer
On a computer the browser's up/down arrows appeared inside the BPM box on hover and covered the last digit
("140" read "14("). The arrows are hidden on the BPM and capo boxes (typing, the arrow keys and the mouse
wheel still work) and the BPM box is a little wider on computers.

### Song Rider Pro export: choose what to include, and long lines fit a phone
- **⬇️ Export asks what to include**: Chords, Beat lines (the syllable breaks between beats), Bar numbers
  (1, 2, 3… per section) and Syllable counts (coloured for the song's genre). The choice is remembered on
  the device; the default is chords only, as before.
- **Long chord lines no longer run off a phone screen.** Each line is now a row of word cells (chords on
  top, letters below) that wrap between words in a browser and in print; every chord stays over its letter
  and moves with its word. A chord inside a word stays in that word. Google Docs keeps each line on one row.
- A chord over the space between two words no longer adds an extra space to the lyric.

### Scale Rider: the key's notes, numbered
With a Key set, the progression and Favorites pages show the key's notes numbered 1–7 beside the Scales button
(major scale for a major key, natural minor for a minor key, spelled for the key: Bb major = Bb C D Eb F G A,
C# major = C# D# E# F# G# A# B#). On narrow phones (about 380 px and under) they go on their own row.

### Song Rider Pro: line numbers in the Full Song View
A small number in the left margin of each section counts its lyric lines (bars): blank lines between bars,
chord rows and headings are not counted, and a heading inside a section starts the count again. The numbers
follow typing and wrapped lines, and stay inside the existing margin (they are not part of the lyrics or the export).

### Song Rider Pro: syllable colours for every genre
The syllable counts were coloured for rap only. A **genre picker** between Archive (📁) and Undo (↶) now sets
the green, yellow and red ranges (syllables per lyric line) for the cards, the Full Song View and AutoScroll:

| Genre | Green | Yellow | Red |
|---|---|---|---|
| Hip-hop / Rap (the old rules) | 8–13 | 6–7, 14–15 | 1–5, 16+ |
| Pop | 6–10 | 4–5, 11–12 | 1–3, 13+ |
| Rock | 5–9 | 4, 10–11 | 1–3, 12+ |
| Country | 7–11 | 5–6, 12–13 | 1–4, 14+ |
| R&B / Soul | 5–9 | 3–4, 10–11 | 1–2, 12+ |
| Worship / Gospel | 6–9 | 4–5, 10–11 | 1–3, 12+ |
| Ballad | 4–8 | 3, 9–10 | 1–2, 11+ |
| Folk / Singer-songwriter | 7–12 | 5–6, 13–14 | 1–4, 15+ |
| EDM / Dance | 3–7 | 2, 8–9 | 1, 10+ |

- The genre is saved with the song (and syncs with it). A song that never picked one uses the last genre picked
  on that device; Rap until then, so nothing changes for existing songs.
- Picking a genre recolours the counts at once and shows its ranges in a short note.
- On narrow phones the toolbar buttons shrink a little so all seven still fit (they were already cut off at 320 px).

### Track Master audit: phone, tablet and computer
Every editing action was run with real taps (phone, tablet) and clicks and keys (computer), checking the
song after each one (new test file tests/e2e/trackmaster.test.mjs, 51 checks). Fixed:
- **Paste now goes where you tap.** Tapping an empty spot on a track puts the playhead (snapped to the
  grid) there, so Paste, Record and a double-tapped new event land on that spot. Before, only the ruler
  moved it, so a paste often landed on top of the copied clip and looked like nothing happened.
- **Keyboard shortcuts on a computer** (there were none): Ctrl/⌘+C, X, V, Z, Shift+Z / Y, Delete or
  Backspace, Space play/pause, Home.
- **Range Select by finger:** a sideways drag on a track in Select mode was taken as a scroll and cancelled;
  it now marks the range (up/down still scrolls), also when the drag starts on a clip.
- **Tablets:** clips blocked finger scrolling, so a timeline full of clips could not be swiped; a swipe now
  scrolls on every touch screen and a still long-press grabs a clip, as on phones.
Working on all three: copy / cut / paste of chords, lead notes, drum regions and vocal clips (also across
tracks), delete, split, undo / redo, Multi Select, moving and resizing clips, transport, mute / solo, and
recording a take at the playhead.

### Song Rider Pro: the typing cursor shows in every skin
- The cursor was fixed to white: invisible in the light skins' white lyric boxes on the song cards and on
  the gold section-title pill in every skin. It now takes the colour of the text you type.

### Track Master: the first tap on a phone lands where you tap
- On phones the first tap after opening Track Master (on a track name, a clip or a button below the
  toolbar) often did nothing or hit the wrong control: the long help line above the tracks shrank to a
  one-line message as the finger touched the screen, moving everything 45 px up mid-tap. The status line
  now keeps one two-line height whatever it says, and the help text is shorter.

### Song Rider Pro: chord sheet import and export, exact to the syllable
- **The printable export puts every chord over its syllable at any width.** Chord rows used to be laid out
  as a share of the page width while lyrics were plain text, so chords drifted (right only near one print
  width, far off on phones and wide screens). Each chord row now prints with its lyric cut where each chord
  starts, so every chord sits on its letter on a phone, a computer, on paper and in Google Docs.
- **PDF import rebuilt** from where each piece of text sits on the page: word spacing is kept (monospace PDFs
  lost every space), each chord goes over the lyric letter below it in any font (typeset charts, monospace
  charts, Word documents), two-column charts are read column by column, multi-page charts flow on, and
  copyright / CCLI / page-number lines are left out.
- **ChordPro and [G]inline chords** import as chords over lyrics with song parts ({title:} names a new song;
  {start_of_chorus}, {c: Bridge} … become parts). A chord inside a word ("to[C]night") no longer splits it,
  and non-chord brackets such as (oh) or [x2] stay in the lyric.
- **More song-part headings**: Pre-Chorus 2, Bridge 2, Chorus x2, Hook, Refrain, Instrumental, Repeat Chorus,
  Post-Chorus, Tag, [Verse 1: Artist], Verse One … (everyday words like "Solo" or "Break" only in brackets,
  with a colon or in capitals).
- **One chord-name check for the whole app**: G/B, Bm7(b5), C(add9), G6/9, Am(maj7), N.C., ♭/♯ names (E♭ no
  longer loses its flat) and lowercase chord rows. Lyrics that start with chord letters ("Amazing Grace",
  "Am I the only one", "Be still") stay lyrics, are not printed in red and are never transposed by capo.
- **Editing a card no longer moves every chord in the song.** The Full view keeps each line exactly as
  imported or typed until that card is edited; a chord renamed on a card keeps its column.
- Card chord boxes follow the chord's place in the lyric (not in the chord row).

### Link SRP fills the whole song
- **Chord Rider's lines now go onto the lyric lines of every section in order** (Verse 1, Chorus 1, Verse 2 …),
  not only the first section: line 1 on the first lyric line, line 2 on the next, and so on. Lines past the
  last lyric go on new cards after it; lyric lines past Chord Rider's last line keep their chords; a blank
  Chord Rider line leaves its lyric line without chords. Later chord changes in Chord Rider update every
  section. Songs linked before this are laid out again once (Undo puts the old layout back), and chord-only
  cards left over from the old first-section import are cleared.

### Music effects (tracks, clips and the whole song)
- **Effects for the music, not only the vocals,** in Baby DAW and Track Master, for chord/note parts, lead/bass
  parts and the drums. Each effect is a few presets plus one or two sliders:
  - **EQ** (Warm, Bright, Scoop, Mid push, Thin, Dark, Telephone) with Amount; **Compression** (Light, Medium,
    Heavy, Punch); **Drive** (Warm, Crunch, Fuzz) with Amount; **Modulation** (Chorus, Phaser, Flanger,
    Tremolo, Auto-pan) with Amount and Speed; **Pan**; **Reverb** and **Delay sends**.
  - **Track** effects (Baby DAW: ▸ Effects under the part's volume; Track Master: select the track) and
    **clip** effects (Track Master: select chords, lead notes or drum regions, *Apply to: Selected clip(s)*),
    which replace the track's effects for those clips, like vocal clip effects. *Reset Clip FX to Track*,
    a per-track **Bypass** to compare, and FX tags on tracks and clips.
  - **Song FX** (Track Master toolbar, Baby DAW): EQ, **Glue** compression, the shared **reverb room** (Room,
    Plate, Hall, Large Hall) and **tempo delay** (1/8, dotted 1/8, 1/4, 1/2, with feedback) every track sends
    to, stereo **Width**, and **Pump**: each kick briefly ducks the other tracks (Subtle −3, Medium −6,
    Heavy −11 dB, back before the next beat) so the mix breathes with the beat. Each track has *Duck to kick*
    (on for chord/lead tracks, off for vocals; the drums never duck).
- Compression, glue and drive keep the loudness of Off (within 1.5 dB on piano chords, a melody, a bass line
  and a drum loop), panning keeps a sound's loudness anywhere, switching presets while playing never
  clicks, and effects that are Off take no processing (the shared reverb and delay only run while
  something sends to them).
- **Exports sound like playback:** WAVs have every track, clip and song effect and the same Pump.
- Chord Rider's own chord taps play through the loaded chord part's effects.
- Saved and synced with the song; Track Master Undo/Redo covers every effect change. Older songs open with
  everything Off and sound exactly as before.
- The effects sliders reach both ends: at 100% the thumb sits at the end of the track on phones (the
  skins' text-box padding had inset the thumb's travel while Android drew the track edge to edge).
- **Mute and Solo light up when on in every skin.** In Candy Pop, Royal Wave and Rider Blood Light (both
  versions) a skin-wide button colour hid every pressed toggle; pressed buttons now show the skin's "on"
  colour (yellow, orange, red).

### Fixes
- **Link SRP works again in every situation.** With a Chord Rider project open it links at once;
  with none open it lists your Chord Rider projects to pick from (or explains how to make one);
  it asks before moving a link that belongs to another song; tapping it on a linked song unlinks.
- **Speech-to-text works when signed in on a phone.** The microphone permission prompt and cloud
  refreshes no longer silently end dictation, a silent microphone is reported, and the mic button
  no longer sits under the round "R" button.
- **Track Master drums stay in.** Editing a drum region during playback no longer stops the drums
  for good; drums no longer drift on every repeat when the song end isn't on the beat grid; drums
  switched on mid-song start on the beat; Stop, Pause and seeking silence drums already queued.
  (These problems existed in v3.3 too.)
- **Changing drum volume can no longer erase drums.** The Track Master drum volume, Mute/Solo and
  Drums switch (and Chord Rider's drum Vol slider and Drums box) used to rewrite the whole drum
  pattern from Beat Maker's copy; on songs where that copy was blank or different, one volume
  drag wiped the drums and saved it to the cloud. They now change only volume/mute/solo. Two other
  drum-erasing paths (an unrelated Track Master edit, Chord Rider Undo) are fixed too.
- **Much louder playback.** The sounds are recorded quietly and nothing boosted them (a full mix
  averaged about -32 dBFS). A loudness stage (drive, gentle compression, limiter) now brings the
  whole suite and WAV exports to normal music loudness (about -15 dBFS) without distortion.
- **Dictation in noisy rooms.** Phone microphones boost background noise, so dictation never
  found a pause and sent nothing while you talked. Pause detection now follows the room's noise
  level, a live level meter shows the mic is hearing you, and a blocked microphone explains how
  to allow it.
- **Dictation works every time, not just the first.** A second or third dictation session lost
  its status line after the screen refreshed, and on some Android phones the microphone opened
  but no sound arrived. Dictation now records through an audio engine opened after the
  microphone, and rebuilds it once by itself if no sound comes through.
- **Vocal Auto-Tune and effects, rebuilt.**
  - Auto-Tune now shifts pitch in step with the voice, so it no longer sounds "phasey" (on a test vowel the
    tone wobble dropped from 2.9 to 0.8 dB at 100% and from 4.8 to 1.8 dB at 50%). It lands within about
    5 cents and also tunes high voices up to F6.
  - **Auto-Tune is now in exported WAVs.** Exports used to come out untuned (a vocal 40 cents sharp stayed
    40 cents sharp).
  - With no song key yet, Auto-Tune tunes to the nearest note instead of doing nothing.
  - Reverb: Small, Medium and Large are real rooms (0.7, 1.4 and 2.4 s) with pre-delay, early reflections and
    natural high-frequency fade, instead of one noise burst at three volumes.
  - Delay: 1/8 and 1/4 follow the song's tempo and repeat, fading and darkening; Slap is one quick echo.
  - EQ presets now include a low cut and shape low-mids, presence and air; compression presets keep the same
    loudness.
- **Chords typed in capitals work.** The chord and Key boxes asked phone keyboards for all capitals, so
  "em" arrived as "EM" (not recognised) and "am7" as "AM7" (played as A major 7). They no longer force
  capitals, and a line typed entirely in capitals is read as meant (EM = Em, AM7 = Am7, BB = Bb). Track
  Master's chord box too.
- **Song Rider Pro: capo moves slash-chord bass notes.** With capo 2, D/F# now shows E/G# (it showed E/F#),
  on screen and in the export. BPM up to 240 is kept when a song is reopened (it was cut to 220). The ⬇️
  button now says what it does: download a printable page of the song.
- **Dictation shows its voice meter the moment you tap 🎤 and keeps your first words.** It used to
  start recording only after an online check, and someone who started talking right away had their
  opening words taken as background noise and dropped. The check now runs while the microphone opens,
  everything from the moment it opens is kept until the first phrase is sent, and each later phrase
  keeps a short lead-in so a soft first syllable isn't clipped.
- **No more crackling.** Loud peaks were hitting the very top of the output and clicking on
  phone speakers. Playback now keeps 3 dB of headroom, uses the browser's smooth playback mode
  (fewer audio dropouts on Android), and removes inaudible deep bass that only made speakers
  strain.

## v3.4.0 — reliability release

The theme of this release: **your work is never silently lost**, plus the musical fixes musicians
notice first. Earlier notes (v1.8 → v3.3) are in [`docs/HISTORY.md`](docs/HISTORY.md).

### Before you deploy

1. Update the database schema. It is safe to re-run and only adds what is missing:
   `npx wrangler d1 execute song-rider-suite-prod-db --remote --file=migrations/0001_init.sql`
2. Make sure the `INVITE_CODE` secret is set: `npx wrangler secret put INVITE_CODE`
3. `npx wrangler deploy`

Old cached copies of the app keep working against the new server; they just don't get the new
conflict protection until they update.

### Saving and sync (all modules)

- **No more silent overwrites between devices.** Every song carries a revision number. If your
  phone and PC both edited the same song, the second save no longer replaces the first; the app
  keeps both and adds a "(conflict copy …)" song with a notice.
- **Deleted songs stay deleted.** Deleting a song on one device removes it everywhere, even if
  another device was offline at the time. A song deleted on one device but edited on another is
  kept as a copy instead of vanishing.
- **New songs are saved before you name them.** An unsaved Chord Rider song (with its beat) is
  restored after a reload or crash.
- **You are told when saving fails.** A "Not saved" banner appears when the device is full or
  offline and clears itself once the save succeeds. Song Rider Pro keeps syncing from memory
  even when the device's storage is full.
- **Accounts don't mix.** Signing in with a different account on the same device parks the first
  account's songs instead of uploading them to the second account.
- Songs refresh when you come back to the app (focus, unlock, back online).
- The server refuses saves to a song id owned by another account, and limits repeated wrong
  passwords (per email and per network).

### Chord Rider Pro

- **Flats are spelled as flats.** "Bb Eb F Bb" is in **Bb** (not A#), F major suggests Bb, minor
  keys use their proper key signature, and chords you type keep your spelling. Baby DAW and
  Track Master note names follow the key too.
- **Slash chords** (G/B, D/F#, Am7/G) are accepted, play the bass note underneath on piano and
  guitar, export to PNG/PDF, and carry over to Song Rider Pro.
- **Undo / Redo** for builds, deletes, MIDI edits and Randomize Beat.
- Bigger, separated line Duplicate/Delete buttons (44 px), and tapping a label such as "Sustain"
  or the octave readout no longer presses the button next to it.
- BPM is kept between 40 and 240 everywhere.
- Chord cards work from the keyboard (Enter plays, Delete removes, arrows move); every drum step
  is labelled for screen readers; chord names are readable on the light skins.
- **Compact phone header**: on phones the editor now starts in the top quarter of the screen.
- PDF/PNG export libraries now load only when you export (faster startup).

### Scale Rider

- Minor keys work: in A minor, I–V–vi–IV gives C G Am F ("relative of A minor").
- The dialog can be closed with Escape and keeps keyboard focus inside while open.

### Beat Maker

- Two songs with the same name no longer share (or swap) their drums; the beat is saved with
  the song.

### Baby DAW and Track Master

- **The take you pick is the take you hear.** Take 2 replaces Take 1 on the timeline, and "Use"
  switches back.
- **Takes survive reloads.** If a project was never saved, a "Recover takes" banner offers the
  recordings back. Failed saves of a take are retried and shown as "Not saved".
- **Vocals line up.** Recordings are shifted by the delay your device reports, and a new
  **Recording offset (ms)** setting lets you fine-tune it (useful with Bluetooth headphones).
  Auto-Tune no longer shifts the vocal in time when you change its amount.
- **What you see is what you hear.** New vocal parts start with Repeat off, repeats show as faded
  clips in Track Master, and chords you place in Track Master stay put when you press Play or
  Save in Chord Rider.
- Deleting a track only removes its own clips; audio is only deleted when nothing uses it.
- Recording no longer changes your saved mix (part on/off, volumes, drums).
- Chords, drums and parts share one audio engine with a limiter, so loud mixes don't clip. Baby
  DAW is about 6 dB quieter overall to leave headroom.
- Export renders offline (a 5-second song in under a second), starts at the song's Start
  marker, and matches playback.
- Track Master undo covers drum patterns, tempo and renames; loading a project clears the
  history. The ⋮ track menu opens on phone taps, and the empty effects panel no longer covers
  the timeline on phones.
- No more audio slowdowns over long sessions (audio nodes and decoded instruments are reused
  instead of piling up).

### Song Rider Pro

- **Linking to Chord Rider no longer destroys lyrics.** All cards and lyrics are kept, long
  chord rows continue on the next card, and the import is a single Undo step.
- Pasting or importing over a song that already has lyrics asks first.
- **Dictation follows the song's style**: choose Hip-hop/Rap, Worship, Country, Pop, R&B or
  General next to each mic. Dictation keeps the last phrase when you leave the page, keeps
  phrases in order after a failure, and starts reliably on iPhone.
- Typing stays fast with a large library (about 6× less work per keystroke with 60 songs, and
  almost no network requests while typing). Background timers that ran several times a second
  are gone, which also helps battery life.
- Pasted or imported content is cleaned so it can't run scripts.
- Opening Song Rider directly shows the same layout as opening it from Chord Rider.
- PDF import and MP3 export libraries load only when used, and work offline.

### Offline, speed and housekeeping

- **Song Rider Pro opens offline** after one visit (previously only Chord Rider did).
- First load is much lighter: Chord Rider **6.2 → 2.6 MB**, Song Rider **10.7 → 3.4 MB** (WebP
  logos, resized images; nothing looks different).
- Third-party libraries are served from the app itself (`vendor/`) instead of outside sites.
- Speech-to-text uses Whisper large-v3-turbo and handles long recordings without running out of
  memory.
- ~100 old update notes were collected into `docs/HISTORY.md`; unused files and images removed.
- Automated tests (server contract plus phone/desktop browser tests for every module) run on
  every push via GitHub Actions. See [`tests/README.md`](tests/README.md).

### Things users may notice after updating

- The first sync after updating can turn a song into a "(conflict copy …)" when the device's
  copy is newer than the cloud's and different from it. Nothing is lost; delete whichever
  copy you don't want.
- The browser's "Leave page?" prompt is gone, because unsaved work is now kept automatically.
- Baby DAW playback is a little quieter (headroom for the limiter).
- Pasting over existing lyrics in Song Rider Pro asks for confirmation.
