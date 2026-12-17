#!/usr/bin/env bash
# Builds the Song Rider Suite widget APK without Gradle, using Android's own tools (aapt2, javac, d8,
# zipalign, apksigner). Needs Java 17+, curl and unzip; the Android pieces are downloaded once.
#
#   SRS_WIDGET_KEYSTORE=/path/widget.jks SRS_WIDGET_KEYSTORE_PASS=... android-widget/build.sh
#
# Sign every release with the same keystore (kept out of the repo), or phones must uninstall the old
# widget app before installing the new one. The APK goes to downloads/song-rider-suite-widget.apk, which
# the suite serves.
set -euo pipefail
VERSION_CODE=5
VERSION_NAME=1.4
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(dirname "$HERE")
SDK=${ANDROID_SDK_DIR:-$HOME/.cache/srs-android-sdk}
BT=$SDK/android-15            # build-tools 35 unpacks as android-15
JAR=$SDK/android-35/android.jar
KS=${SRS_WIDGET_KEYSTORE:?set SRS_WIDGET_KEYSTORE to the widget signing keystore}
PASS=${SRS_WIDGET_KEYSTORE_PASS:?set SRS_WIDGET_KEYSTORE_PASS}

mkdir -p "$SDK"
if [ ! -x "$BT/aapt2" ]; then
  curl -sSfL -o "$SDK/bt.zip" https://dl.google.com/android/repository/build-tools_r35_linux.zip
  unzip -q -o "$SDK/bt.zip" -d "$SDK" && rm "$SDK/bt.zip"
fi
if [ ! -f "$JAR" ]; then
  curl -sSfL -o "$SDK/pf.zip" https://dl.google.com/android/repository/platform-35_r02.zip
  unzip -q -o "$SDK/pf.zip" -d "$SDK" && rm "$SDK/pf.zip"
fi

OUT=$HERE/build
rm -rf "$OUT" && mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$ROOT/downloads"
"$BT/aapt2" compile --dir "$HERE/app/res" -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/unsigned.apk" -I "$JAR" --manifest "$HERE/app/AndroidManifest.xml" --java "$OUT/gen" \
  --min-sdk-version 26 --target-sdk-version 35 --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" "$OUT/res.zip"
javac -source 8 -target 8 -bootclasspath "$JAR" -classpath "$BT/core-lambda-stubs.jar" -Xlint:-options -encoding UTF-8 -d "$OUT/classes" \
  $(find "$HERE/app/src" "$OUT/gen" -name '*.java')
"$BT/d8" --release --min-api 26 --lib "$JAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
(cd "$OUT/dex" && zip -q -j "$OUT/unsigned.apk" classes.dex)
"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$PASS" --out "$ROOT/downloads/song-rider-suite-widget.apk" "$OUT/aligned.apk"
"$BT/apksigner" verify "$ROOT/downloads/song-rider-suite-widget.apk"
rm -f "$ROOT/downloads/song-rider-suite-widget.apk.idsig"
ls -l "$ROOT/downloads/song-rider-suite-widget.apk"
