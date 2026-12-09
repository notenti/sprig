#!/usr/bin/env bash
# Screenshots of every screen without a device: runs the app in Robolectric (on the JVM) with a
# throwaway store and sample data, and writes PNGs to build/shots. Build the app first (../../build.sh).
# AndroidX test isn't on Maven Central, so the few classes Robolectric needs from it are stubbed in stubs/.
set -euo pipefail
cd "$(dirname "$0")"
HERE=$(pwd); APP=$(cd ../.. && pwd)
CACHE=${SPRIG_CACHE:-$HOME/.cache/sprig-android}
MIRROR=https://maven-central.storage-download.googleapis.com/maven2
OUT=$APP/build/shots; WORK=$APP/build/shots-work
mkdir -p "$CACHE/robolectric" "$OUT" "$WORK/classes" "$WORK/stubs" "$WORK/cfg/com/android/tools"

# Robolectric and its dependencies (resolved by Gradle from Maven Central).
if [[ ! -d "$CACHE/robolectric/libs" ]]; then
  cp robolectric.gradle.kts "$CACHE/robolectric/build.gradle.kts"
  echo 'rootProject.name = "robo"' > "$CACHE/robolectric/settings.gradle.kts"
  (cd "$CACHE/robolectric" && gradle -q grab)
fi
ALL=$CACHE/android-all-15-robolectric-14663667-2.jar
[[ -s $ALL ]] || curl -fsSL -o "$ALL" "$MIRROR/org/robolectric/android-all/15-robolectric-14663667-2/android-all-15-robolectric-14663667-2.jar"
INST=$CACHE/robolectric/deps/android-all-instrumented-15-robolectric-12650502-i7.jar
[[ -s $INST ]] || { mkdir -p "$(dirname "$INST")"; curl -fsSL -o "$INST" "$MIRROR/org/robolectric/android-all-instrumented/15-robolectric-12650502-i7/android-all-instrumented-15-robolectric-12650502-i7.jar"; }

ROBO=$(ls "$CACHE"/robolectric/libs/*.jar | tr '\n' ':')
KC=$CACHE/kotlin-2.1.21; STD=$KC/kotlin-stdlib-2.1.21.jar
javac -nowarn -cp "$ALL" -d "$WORK/stubs" $(find stubs -name '*.java')
java -cp "$KC/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-reflect -jvm-target 17 -nowarn \
  -cp "$ALL:$ROBO$APP/build/classes:$STD" -d "$WORK/classes" Shots.kt Seed.kt
cat > "$WORK/cfg/com/android/tools/test_config.properties" <<P
android_merged_manifest=$APP/AndroidManifest.xml
android_resource_apk=$APP/build/unsigned.apk
android_merged_assets=$APP/build/assets
android_custom_package=app.sprig
P
java -Drobolectric.dependency.dir="$CACHE/robolectric/deps" -Dshots.out="$OUT" \
  -cp "$ROBO$APP/build/classes:$WORK/classes:$WORK/cfg:$WORK/stubs:$STD:$ALL" org.junit.runner.JUnitCore app.sprig.Shots
echo "Screenshots in $OUT"
