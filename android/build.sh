#!/usr/bin/env bash
# Builds Sprig for Android into build/sprig.apk without Gradle or Android Studio.
#
# Needs Java 17+ and curl. Uses an Android SDK if ANDROID_HOME (or ANDROID_SDK_ROOT) points at one
# with platforms;android-35 and build-tools installed; otherwise set these yourself:
#   ANDROID_JAR   android.jar to compile against (API 35)
#   AAPT_JAR      android.jar for aapt to link resources against (defaults to ANDROID_JAR)
#   AAPT, ZIPALIGN, APKSIGNER   the tools (default: from build-tools, else from PATH)
#   D8            a d8 command (default: build-tools d8, else R8 downloaded from Google)
# The Kotlin compiler is downloaded from Maven Central into ~/.cache/sprig-android on first run.
set -euo pipefail

cd "$(dirname "$0")"
ROOT=$(pwd)
OUT=$ROOT/build
CACHE=${SPRIG_CACHE:-$HOME/.cache/sprig-android}
KOTLIN=2.1.21
VERSION_CODE=1
VERSION_NAME=1.0

SDK=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
BT=""
if [[ -n "$SDK" && -d "$SDK/build-tools" ]]; then
  BT=$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)
fi
ANDROID_JAR=${ANDROID_JAR:-${SDK:+$SDK/platforms/android-35/android.jar}}
AAPT_JAR=${AAPT_JAR:-$ANDROID_JAR}
AAPT=${AAPT:-${BT:+$BT/aapt}}; AAPT=${AAPT:-aapt}
ZIPALIGN=${ZIPALIGN:-${BT:+$BT/zipalign}}; ZIPALIGN=${ZIPALIGN:-zipalign}
APKSIGNER=${APKSIGNER:-${BT:+$BT/apksigner}}; APKSIGNER=${APKSIGNER:-apksigner}
[[ -f "${ANDROID_JAR:-}" ]] || { echo "No android.jar: set ANDROID_HOME or ANDROID_JAR" >&2; exit 1; }

fetch() { # url dest
  [[ -s "$2" ]] || { mkdir -p "$(dirname "$2")"; curl -fsSL -o "$2.part" "$1" && mv "$2.part" "$2"; }
}
MC=https://repo1.maven.org/maven2
KC=$CACHE/kotlin-$KOTLIN
for a in "org/jetbrains/kotlin/kotlin-compiler-embeddable/$KOTLIN" "org/jetbrains/kotlin/kotlin-stdlib/$KOTLIN" \
         "org/jetbrains/kotlin/kotlin-script-runtime/$KOTLIN" "org/jetbrains/kotlin/kotlin-daemon-embeddable/$KOTLIN" \
         "org/jetbrains/kotlin/kotlin-reflect/1.6.10" "org/jetbrains/intellij/deps/trove4j/1.0.20200330" \
         "org/jetbrains/annotations/13.0" "org/jetbrains/kotlinx/kotlinx-coroutines-core-jvm/1.8.0"; do
  name=$(basename "$(dirname "$a")"); ver=$(basename "$a")
  fetch "$MC/$a/$name-$ver.jar" "$KC/$name-$ver.jar"
done
STDLIB=$KC/kotlin-stdlib-$KOTLIN.jar

if [[ -z "${D8:-}" ]]; then
  if [[ -n "$BT" && -x "$BT/d8" ]]; then D8="$BT/d8"
  else
    fetch https://storage.googleapis.com/r8-releases/raw/8.7.18/r8lib.jar "$CACHE/r8-8.7.18.jar"
    D8="java -cp $CACHE/r8-8.7.18.jar com.android.tools.r8.D8"
  fi
fi

rm -rf "$OUT"; mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$OUT/assets/fonts"
cp ../Shared/Fonts/AlloVariable.ttf "$OUT/assets/fonts/"

echo "• Resources"
"$AAPT" package -f -m --auto-add-overlay -J "$OUT/gen" -M AndroidManifest.xml -S res -A "$OUT/assets" -I "$AAPT_JAR" \
  --min-sdk-version 26 --target-sdk-version 35 --version-code $VERSION_CODE --version-name $VERSION_NAME \
  -F "$OUT/unsigned.apk"
javac --release 8 -nowarn -cp "$ANDROID_JAR" -d "$OUT/classes" "$OUT/gen/app/sprig/R.java" 2>&1 | grep -v '^Picked up\|warning' || true

echo "• Kotlin"
java -cp "$KC/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-jdk -no-reflect -jvm-target 17 -nowarn \
  -cp "$ANDROID_JAR:$OUT/classes:$STDLIB" -d "$OUT/classes" src 2>&1 | grep -v '^Picked up' || true
[[ -f "$OUT/classes/app/sprig/MainActivity.class" ]] || { echo "Kotlin compile failed" >&2; exit 1; }

echo "• Dex"
find "$OUT/classes" -name '*.class' > "$OUT/classes.txt"
$D8 --release --min-api 26 --lib "$ANDROID_JAR" --output "$OUT/dex" @"$OUT/classes.txt" "$STDLIB" 2>&1 | grep -v '^Picked up' || true
(cd "$OUT/dex" && zip -q "$OUT/unsigned.apk" classes*.dex)

echo "• Sign"
KS=${SPRIG_KEYSTORE:-$ROOT/signing/sprig.keystore}
"$ZIPALIGN" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
"$APKSIGNER" sign --ks "$KS" --ks-pass pass:${SPRIG_KEYSTORE_PASS:-sprigsprig} --out "$OUT/sprig.apk" "$OUT/aligned.apk" 2>&1 | grep -v '^Picked up' || true
rm -f "$OUT/sprig.apk.idsig"
echo "Built $OUT/sprig.apk ($(du -h "$OUT/sprig.apk" | cut -f1))"
