# Song Rider Suite home-screen widget (Android)

A small Android app for the Home screen: Chord Rider, Baby DAW and Song Rider circles over gold Track Master and
Scale Rider bars, a song bar (the song in view, a cloud-save dot, Play, Stop, Record a take) and, when tall enough,
a scrollable song list with Chord Rider and Song Rider tabs and an Archive switch (that module's archived songs). Also a 2x1 mini widget, a 1x1 button widget, three Quick Settings tiles and a settings
screen. A tap opens the suite in the installed Song Rider Suite web app if there is one (Chrome's
`org.chromium.webapk.*`), else Chrome, else the default browser.

- `app/` — manifest, Java sources (`src/com/songridersuite/widget`) and resources. No Gradle, no libraries.
- `build.sh` — builds and signs `downloads/song-rider-suite-widget.apk`, which the suite serves (see the
  manual's "Home-screen widget" section). Bump `VERSION_CODE` for each release and sign with the same keystore.
- `tools/render-art.mjs` + `tools/prepare-art.py` — draw the widget's pieces from the running suite in every
  skin, so the widget looks like the app. Re-run them when a skin changes:

      node android-widget/tools/render-art.mjs /tmp/art http://127.0.0.1:8787
      python3 android-widget/tools/prepare-art.py /tmp/art

  `prepare-art.py` also writes `res/values/skin_palette.xml` (each skin's panel, text, muted, accent and line
  colours, read from the suite), which the song bar, tabs and list use.
- `tools/make-extras.py` — the 24k gold frame (a 9-patch per density) and the long-press shortcut icons in
  `assets/brand/shortcut-*-192.png`.
- `check/run.sh` — runs the widget's real code off-device on Robolectric (Android 15): every layout in several
  skins, the song rows, the providers, refresh jobs and settings screens, and draws each widget to a PNG. Run it
  after `build.sh`; it needs Java 17+, Maven, and network the first time. There is no emulator here, so this is
  the check that the widget draws and does not crash before it goes on a phone.

## Pages and skin

The widget opens `?workspace=chord-rider`, `?workspace=baby-daw`, `song-rider/index.html?crpMode=1`,
`?trackMaster=1` and `?workspace=chord-rider&scaleRider=1`, each with `srsWidget=1&srsWidgetSkin=<skin it shows>`.

The suite (`skins.js`) hands a skin to the widget with `intent://skin/<id>#Intent;scheme=songridersuite;…`,
which `SkinActivity` saves before redrawing the widget. Android only allows that from a tap, so it is sent
when a skin is picked, or from the "Match your home-screen widget" prompt the suite shows when the widget
reports another skin.

## Songs on the widget (the feed)

The widget makes a random code (`Suite.token`, 24 random bytes) and adds `srsWidgetFeed=<code>` to every link it
opens. The suite (`widget-link.js`) keeps the code and posts a small JSON feed to `POST /api/widget/feed`
(`{token, feed}`) whenever the song in view, the song list or the cloud-save state changes, and when the page is
hidden. The widget reads it with `GET /api/widget/feed` and `Authorization: Bearer <code>` (`Feed.fetch`): every
30 minutes, on Refresh, and a few times in the minutes after it opens the suite (`RefreshJob`). The server keeps a
hash of the code, no login is involved, and feeds unused for 120 days are removed.

    {v:1, app:'crp'|'bd'|'srp', skin, at,
     crp:{current:{id,name,detail,audio?,audioKey?}, list:[{id,name,detail,updatedAt,audio?,audioKey?}],
          archived:[...same, up to 30], sync:{signedIn,state,pending,note}},
     srp:{...same, and linked:<Chord Rider song id> on songs linked to one}}

`sync.state` is `ok`, `syncing`, `pending`, `error` or `local` (not signed in); the dot is green, amber, red or grey.
The pages work it out in `widget-link.js` (`syncOf`): `error` only when the server turned an upload down or the
account is signed out (`note` says why, e.g. "signed out", "server error 500"); a dropped connection leaves songs
`pending`. A part kept from the module that isn't open is never `syncing`.

## Play on the phone (audio copies)

When the suite has a widget code and a saved Chord Rider song is open, `widget-audio.js` waits until the song
has been left alone for 8 seconds (not playing or recording, page in view), renders its mix offline with Baby
DAW's export engine (`CRPParts.renderWidgetMix`, 48 kHz, songs up to 6 minutes), encodes it to Opus at 96 kbit/s
with WebCodecs and wraps it in WebM itself, then sends it with `PUT /api/widget/audio?key=crp|<id>&v=<version>`
and `Authorization: Bearer <code>`. The version is a hash of what the song sounds like (instrument, chords, tempo,
key, parts, drums), so it only sends again when that changes. The server keeps up to 80 copies per code (12 MB
each) in R2 (`widget-audio/…`), and `GET` with the same key returns the copy (`audio/webm`, `X-Audio-Version`).
Browsers without WebCodecs Opus simply don't make copies.

Song Rider songs not linked to a Chord Rider song play their newest audio instead: the newest entry in the
song's cloud recordings (`cloudAudioManifest`, a take or an uploaded file). The signed-in Song Rider page
(`shareWidgetAudio` in song-rider/app.js) sends `POST /api/widget/audio/link` with `{token, links:[{key:'srp|<id>',
projectId, path, v}]}` (20 at a time); the server checks the file is in that user's song and points the widget's
row at it (`widget_audio.r2_key` = the user's own file, never deleted by the widget's clean-up), so `GET` serves
it with its own type (MP3, WAV, M4A...). An empty `path` takes a song off the widget.

The feed marks songs with audio: `audio` (the version) and `audioKey`: `crp|<id>` for Chord Rider songs and Song
Rider songs linked to one that has a copy, else `srp|<id>` when the Song Rider song has a take. On the widget, Play on a marked song starts `PlayerService` (a
media-playback foreground service started from the tap, `PendingIntent.getForegroundService`): `AudioCache`
downloads the version once into the app's cache (files up to 64 MB, 200 MB in all, oldest out first), `MediaPlayer` plays it, and a
MediaSession notification shows Pause and Stop on the lock screen. The widget shows Ⅱ Pause and "Playing" while
it plays. Play on an unmarked song opens the suite as before.

Links the suite understands: `srsProject=<id>` opens that song, `srsAction=record|play|stop`, and `srsNew=1`.
Record asks "Record in <song>" or "+ New project"; Play plays straight away when the browser allows sound without
a tap, else it shows a Play button.
