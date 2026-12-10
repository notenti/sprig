// app.json, plus these switches:
//
// - SPRIG_RELEASE_PREFIX (the Swift app's SPRIG_ID_PREFIX, from Config/Local.xcconfig) gives the
//   iPhone build the Swift app's identity: bundle id <prefix>.sprig, App Group group.<prefix>.sprig,
//   widgets <prefix>.sprig.widgets. Installed, it replaces the Swift app in place and keeps its
//   Home Screen widgets and controls. Without it the app is dev.local.sprig.expo and lives beside
//   the Swift app. Native code finds the App Group as "group." + the app's bundle id.
// - google-services.json here: Android gets an FCM token for the partner pushes
//   (apps/server/README.md). Without it the app builds the same and its widgets update when it syncs.
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  const prefix = process.env.SPRIG_RELEASE_PREFIX;
  if (prefix) {
    if (!/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(prefix) || prefix === 'dev.local') {
      throw new Error('SPRIG_RELEASE_PREFIX must be a reverse-DNS prefix such as com.yourname');
    }
    config.ios = { ...config.ios, bundleIdentifier: `${prefix}.sprig` };
  }
  // scripts/release-ios.sh stamps each upload with the time, as tools/release.sh does for the Swift app.
  if (process.env.SPRIG_BUILD_NUMBER) config.ios.buildNumber = process.env.SPRIG_BUILD_NUMBER;
  // scripts/release-android.sh: Play needs a rising integer, so minutes since 1970.
  if (process.env.SPRIG_VERSION_CODE) {
    config.android = { ...config.android, versionCode: Number(process.env.SPRIG_VERSION_CODE) };
  }
  const id = config.ios.bundleIdentifier;
  config.ios.entitlements = {
    ...config.ios.entitlements,
    'com.apple.security.application-groups': [`group.${id}`],
  };
  if (fs.existsSync(path.join(__dirname, 'google-services.json'))) {
    config.android = { ...config.android, googleServicesFile: './google-services.json' };
  }
  return config;
};
