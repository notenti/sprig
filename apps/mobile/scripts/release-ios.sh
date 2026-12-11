#!/bin/zsh
# Archive the iPhone app with its release identity and upload it to TestFlight.
#
#   apps/mobile/scripts/release-ios.sh
#
# The build number is the time (YYYYMMDD.HHMM), so every upload sorts after the last; the version
# people see is the mobile-vX.Y.Z tag being built (else "version" in app.json).
#
# Identity and signing come from the environment (CI) or ~/.config/sprig/release.env (this Mac,
# lines like SPRIG_ID_PREFIX=com.example):
#   SPRIG_ID_PREFIX, DEVELOPMENT_TEAM   the bundle id prefix (<prefix>.sprig) and Apple team
#   ASC_KEY_PATH, ASC_KEY_ID, ASC_ISSUER_ID
#     an App Store Connect API key (Admin, so Xcode can manage the signing certificates). Without
#     it, the Apple ID signed in to Xcode is used.
#
# The release prebuild replaces ios/. On this Mac the script puts the dev identity back afterwards;
# never install the release build on a device or Simulator yourself, it replaces the real app.
set -euo pipefail

mobile=${0:A:h:h}
root=${mobile:h:h}
cd $mobile

local_config=${SPRIG_RELEASE_ENV:-$HOME/.config/sprig/release.env}
setting() { [[ -f $local_config ]] && sed -n "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*//p" $local_config | tr -d '[:space:]'; }
prefix=${SPRIG_ID_PREFIX:-$(setting SPRIG_ID_PREFIX)}
team=${DEVELOPMENT_TEAM:-$(setting DEVELOPMENT_TEAM)}
if [[ -z $prefix || $prefix == dev.local || ! $team =~ '^[A-Z0-9]{10}$' ]]; then
  echo "Set SPRIG_ID_PREFIX and DEVELOPMENT_TEAM (environment or $local_config)." >&2
  exit 1
fi

if [[ -n $(git status --porcelain) ]]; then
  echo "Note: uncommitted changes will be in this build."
fi

export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
export SPRIG_RELEASE_PREFIX=$prefix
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
export SPRIG_BUILD_NUMBER=$(date +%Y%m%d.%H%M)
commit=$(git rev-parse --short HEAD)
out=$root/build/release-mobile/$SPRIG_BUILD_NUMBER
archive=$out/Sprig.xcarchive
mkdir -p $out

auth=()
if [[ -n ${ASC_KEY_PATH:-} ]]; then
  auth=(-authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID"
        -authenticationKeyIssuerID "$ASC_ISSUER_ID")
fi

restore_dev() {
  echo "Putting the dev identity back in ios/"
  unset SPRIG_RELEASE_PREFIX SPRIG_BUILD_NUMBER SPRIG_VERSION
  npx expo prebuild --platform ios --clean --no-install > /dev/null
  (cd ios && pod install > /dev/null)
}
[[ -z ${CI:-} ]] && trap restore_dev EXIT

echo "Building $version ($SPRIG_BUILD_NUMBER) from $commit"
npx expo prebuild --platform ios --clean --no-install > /dev/null
(cd ios && pod install > /dev/null)

xcodebuild archive \
  -workspace ios/Sprig.xcworkspace -scheme Sprig -configuration Release \
  -destination 'generic/platform=iOS' -archivePath $archive \
  DEVELOPMENT_TEAM=$team CODE_SIGN_STYLE=Automatic \
  -allowProvisioningUpdates $auth -quiet

cat > $out/ExportOptions.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>signingStyle</key><string>automatic</string>
  <key>teamID</key><string>$team</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict>
</plist>
PLIST

echo "Uploading to App Store Connect"
xcodebuild -exportArchive \
  -archivePath $archive -exportOptionsPlist $out/ExportOptions.plist -exportPath $out \
  -allowProvisioningUpdates $auth -quiet

echo "Uploaded $version build $SPRIG_BUILD_NUMBER ($commit). It reaches TestFlight once App Store Connect finishes processing."
