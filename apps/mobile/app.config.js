// app.json, plus these switches:
//
// - SPRIG_RELEASE_PREFIX (SPRIG_ID_PREFIX in ~/.config/sprig/release.env) gives the iPhone build
//   its release identity: bundle id <prefix>.sprig, App Group group.<prefix>.sprig, widgets
//   <prefix>.sprig.widgets (the original Swift app's, which it replaced in place). Without it the
//   app is dev.local.sprig.expo and installs beside the release app. Native code finds the App
//   Group as "group." + the app's bundle id.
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
  // The release scripts set SPRIG_VERSION from the mobile-vX.Y.Z tag they build, so the tag is the
  // version both stores show. Without it the version is app.json's.
  const version = process.env.SPRIG_VERSION;
  if (version) {
    if (!/^\d+\.\d+\.\d+$/.test(version)) {
      throw new Error(`SPRIG_VERSION must look like 2.0.1 (from a mobile-v2.0.1 tag), not "${version}"`);
    }
    config.version = version;
  }
  // scripts/release-ios.sh stamps each upload with the time (YYYYMMDD.HHMM).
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
