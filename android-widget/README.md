# Song Rider Suite home-screen widget (Android)

A small Android app whose only job is a Home-screen widget: Chord Rider, Baby DAW and Song Rider circles over
Track Master and Scale Rider bars. A tap opens the suite on that page, in the installed Song Rider Suite web
app if there is one (Chrome's `org.chromium.webapk.*`), else Chrome, else the default browser.

- `app/` — manifest, Java sources (`src/com/songridersuite/widget`) and resources. No Gradle, no libraries.
- `build.sh` — builds and signs `downloads/song-rider-suite-widget.apk`, which the suite serves (see the
  manual's "Home-screen widget" section). Bump `VERSION_CODE` for each release and sign with the same keystore.
- `tools/render-art.mjs` + `tools/prepare-art.py` — draw the widget's pieces from the running suite in every
  skin, so the widget looks like the app. Re-run them when a skin changes:

      node android-widget/tools/render-art.mjs /tmp/art http://127.0.0.1:8787
      python3 android-widget/tools/prepare-art.py /tmp/art

## Pages and skin

The widget opens `?workspace=chord-rider`, `?workspace=baby-daw`, `song-rider/index.html?crpMode=1`,
`?trackMaster=1` and `?workspace=chord-rider&scaleRider=1`, each with `srsWidget=1&srsWidgetSkin=<skin it shows>`.

The suite (`skins.js`) hands a skin to the widget with `intent://skin/<id>#Intent;scheme=songridersuite;…`,
which `SkinActivity` saves before redrawing the widget. Android only allows that from a tap, so it is sent
when a skin is picked, or from the "Match your home-screen widget" prompt the suite shows when the widget
reports another skin.
