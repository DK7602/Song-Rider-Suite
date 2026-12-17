#!/usr/bin/env bash
# Runs the widget's real code off-device (Robolectric, Android 15): every widget layout in several skins, the song
# list rows, the providers, the refresh jobs and the settings screens, and draws each widget to a PNG.
# Run android-widget/build.sh first. Needs Java 17+, Maven, zip/unzip, and network on the first run (about 250 MB
# of Robolectric and its Android runtime go into ~/.m2).
#   android-widget/check/run.sh [folder for the PNGs, default android-widget/build/check]
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); W=$(dirname "$HERE")
SDK=${ANDROID_SDK_DIR:-$HOME/.cache/srs-android-sdk}
OUT=$(mkdir -p "${1:-$W/build/check}" && cd "${1:-$W/build/check}" && pwd)
LIBS=$W/build/check-libs
[ -f "$W/build/aligned.apk" ] && [ -d "$W/build/classes" ] || { echo "Build the widget first: android-widget/build.sh" >&2; exit 1; }
mkdir -p "$LIBS/res/com/android/tools"
rm -f "$LIBS/widget-classes.jar"; (cd "$W/build/classes" && zip -q -r "$LIBS/widget-classes.jar" .)
printf 'android_resource_apk=%s\nandroid_merged_manifest=%s\nandroid_custom_package=com.songridersuite.widget\n' \
  "$W/build/aligned.apk" "$W/app/AndroidManifest.xml" > "$LIBS/res/com/android/tools/test_config.properties"
M2=${MAVEN_REPO:-$HOME/.m2/repository}
get() { mvn -q -B dependency:get -Dartifact="$1" -DremoteRepositories="$2" >/dev/null; }
for a in androidx.test:monitor:1.7.2 androidx.test.espresso:espresso-idling-resource:3.6.1; do
  IFS=: read -r g n v <<<"$a"; f=$M2/${g//.//}/$n/$v/$n-$v.aar
  [ -f "$f" ] || get "$a:aar" google::default::https://maven.google.com
  unzip -q -o -p "$f" classes.jar > "$LIBS/$n-$v.jar"
done
# Robolectric downloads its Android runtime itself and can be rate-limited; fetching it through Maven avoids that.
get org.robolectric:android-all-instrumented:15-robolectric-12650502-i7 central::default::https://repo.maven.apache.org/maven2
cd "$HERE"
mvn -q -B test -Dtest=WidgetCheck -Dlibs="$LIBS" -DandroidJar="$SDK/android-35/android.jar" -DoutDir="$OUT"
echo "Widget check passed. Drawings: $OUT"
