#!/bin/zsh
# Archive a Release build and upload it to TestFlight.
#
#   tools/release.sh
#
# Needs Config/Local.xcconfig with a paid Developer Program team, the app created in App Store
# Connect, and either your Apple ID signed in under Xcode › Settings › Accounts or an App Store
# Connect API key in ASC_KEY_PATH, ASC_KEY_ID and ASC_ISSUER_ID.
#
# The build number is the current time (YYYYMMDD.HHMM), so every upload is higher than the last
# and project.yml isn't touched. The version people see stays MARKETING_VERSION in project.yml.
set -euo pipefail

cd "${0:A:h}/.."

local_config=Config/Local.xcconfig
if [[ ! -f $local_config ]] || ! grep -Eq '^[[:space:]]*DEVELOPMENT_TEAM[[:space:]]*=[[:space:]]*[A-Z0-9]{10}' $local_config; then
  echo "Set DEVELOPMENT_TEAM in $local_config first (see Config/Local.xcconfig.example)." >&2
  exit 1
fi

if [[ -n $(git status --porcelain) ]]; then
  echo "Note: uncommitted changes will be in this build."
fi

build_number=$(date +%Y%m%d.%H%M)
commit=$(git rev-parse --short HEAD)
out=build/release/$build_number
archive=$out/Sprig.xcarchive
mkdir -p $out

auth=()
if [[ -n ${ASC_KEY_PATH:-} ]]; then
  auth=(-authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID"
        -authenticationKeyIssuerID "$ASC_ISSUER_ID")
fi

echo "Building $build_number from $commit"
xcodegen generate --quiet

xcodebuild archive \
  -project Sprig.xcodeproj -scheme Sprig -configuration Release \
  -destination 'generic/platform=iOS' -archivePath $archive \
  CURRENT_PROJECT_VERSION=$build_number \
  -allowProvisioningUpdates $auth -quiet

cat > $out/ExportOptions.plist <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>uploadSymbols</key><true/>
</dict>
</plist>
PLIST

echo "Uploading to App Store Connect"
xcodebuild -exportArchive \
  -archivePath $archive -exportOptionsPlist $out/ExportOptions.plist -exportPath $out \
  -allowProvisioningUpdates $auth -quiet

echo "Uploaded build $build_number ($commit). It reaches TestFlight once App Store Connect finishes processing, usually 5 to 15 minutes."
