#!/usr/bin/env bash
# Build the signed Android app bundle for Google Play's internal testing track.
#
#   apps/mobile/scripts/release-android.sh
#
# The version code is minutes since 1970, so every build is higher than the last; the version
# people see is the mobile-vX.Y.Z tag being built (else "version" in app.json). The bundle lands in build/release-mobile/android/<code>/.
# CI uploads it to the internal track (.github/workflows/mobile-android-release.yml); the very
# first one goes up by hand in the Play Console.
#
# Signing, from the environment (plugins/withReleaseSigning.js):
#   SPRIG_UPLOAD_KEYSTORE, SPRIG_UPLOAD_PASSWORD, SPRIG_UPLOAD_ALIAS
# On this Mac they default to ~/.config/sprig/upload.p12, the macOS Keychain item
# "sprig-upload-key" and the alias "upload". Firebase's google-services.json must be in
# apps/mobile/ or ~/.config/sprig/.
set -euo pipefail

# bash, not zsh: CI runs this on Ubuntu, which has no zsh.
mobile=$(cd "$(dirname "$0")/.." && pwd)
root=$(cd "$mobile/../.." && pwd)
cd "$mobile"

export SPRIG_UPLOAD_KEYSTORE=${SPRIG_UPLOAD_KEYSTORE:-$HOME/.config/sprig/upload.p12}
export SPRIG_UPLOAD_ALIAS=${SPRIG_UPLOAD_ALIAS:-upload}
if [[ -z ${SPRIG_UPLOAD_PASSWORD:-} ]] && [[ $(uname) == Darwin ]]; then
  SPRIG_UPLOAD_PASSWORD=$(security find-generic-password -s sprig-upload-key -w 2>/dev/null || true)
fi
export SPRIG_UPLOAD_PASSWORD=${SPRIG_UPLOAD_PASSWORD:-}
if [[ ! -f "$SPRIG_UPLOAD_KEYSTORE" || -z "$SPRIG_UPLOAD_PASSWORD" ]]; then
  echo "No upload key: see README › Google Play internal testing." >&2
  exit 1
fi

# Firebase's google-services.json gives the app its FCM token for partner pushes (app.config.js).
# CI writes it from a secret; on this Mac it comes from ~/.config/sprig/. A Play build without it
# would never be woken by a partner's change, so don't build one.
firebase=$HOME/.config/sprig/google-services.json
if [[ ! -f google-services.json && -f "$firebase" ]]; then
  cp "$firebase" google-services.json
fi
if ! node -e 'const j = require("./google-services.json"); if (!j.client.some(c => c.client_info.android_client_info.package_name === "com.notenti.sprig")) process.exit(1)' 2>/dev/null; then
  echo "No google-services.json for com.notenti.sprig: see docs/releasing.md › Android." >&2
  exit 1
fi

if [[ -z ${JAVA_HOME:-} && -d /opt/homebrew/opt/openjdk@17 ]]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
fi
export ANDROID_HOME=${ANDROID_HOME:-$HOME/Library/Android/sdk}

if [[ -n $(git status --porcelain) ]]; then
  echo "Note: uncommitted changes will be in this build."
fi

# The version people see is the mobile-vX.Y.Z tag being released: the tag CI was pushed, or one on
# HEAD here. With no tag it is "version" in app.json. app.config.js checks the form.
if [[ ${GITHUB_REF_TYPE:-} == tag ]]; then
  tag=$GITHUB_REF_NAME
else
  tag=$(git tag --points-at HEAD --list 'mobile-v*' --sort=-v:refname | head -n 1)
fi
if [[ -n $tag ]]; then
  if [[ $tag != mobile-v* ]]; then
    echo "Tag $tag is not a mobile-v* release tag." >&2
    exit 1
  fi
  export SPRIG_VERSION=${tag#mobile-v}
fi
version=${SPRIG_VERSION:-$(node -p "require('./app.json').expo.version")}

export SPRIG_VERSION_CODE=$(( $(date +%s) / 60 ))
commit=$(git rev-parse --short HEAD)
out=$root/build/release-mobile/android/$SPRIG_VERSION_CODE
mkdir -p "$out"

echo "Building $version (version code $SPRIG_VERSION_CODE) from $commit"
npx expo prebuild --platform android --clean --no-install > /dev/null
(cd android && ./gradlew :app:bundleRelease -q)
cp android/app/build/outputs/bundle/release/app-release.aab "$out/"
echo "$out/app-release.aab"
