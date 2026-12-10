// Signs Android release builds with the Play upload key when scripts/release-android.sh (or CI)
// passes it in the environment. Without it, release builds keep Expo's default, the debug key, so
// `expo run:android --variant release` still works on this Mac.
//
//   SPRIG_UPLOAD_KEYSTORE  path to the upload keystore (PKCS12)
//   SPRIG_UPLOAD_PASSWORD  its password, also the key's
//   SPRIG_UPLOAD_ALIAS     the key's alias
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_CONFIG = `
        release {
            if (System.getenv('SPRIG_UPLOAD_KEYSTORE')) {
                storeFile file(System.getenv('SPRIG_UPLOAD_KEYSTORE'))
                storePassword System.getenv('SPRIG_UPLOAD_PASSWORD')
                keyAlias System.getenv('SPRIG_UPLOAD_ALIAS')
                keyPassword System.getenv('SPRIG_UPLOAD_PASSWORD')
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    let gradle = c.modResults.contents;
    if (!gradle.includes("SPRIG_UPLOAD_KEYSTORE")) {
      gradle = gradle.replace(/signingConfigs \{/, (m) => m + RELEASE_CONFIG);
      // The release build type's line, the second `signingConfig signingConfigs.debug`.
      const releaseType = gradle.indexOf('release {', gradle.indexOf('buildTypes {'));
      const line = gradle.indexOf('signingConfig signingConfigs.debug', releaseType);
      if (releaseType < 0 || line < 0) throw new Error('withReleaseSigning: release build type not found');
      gradle =
        gradle.slice(0, line) +
        "signingConfig System.getenv('SPRIG_UPLOAD_KEYSTORE') ? signingConfigs.release : signingConfigs.debug" +
        gradle.slice(line + 'signingConfig signingConfigs.debug'.length);
    }
    c.modResults.contents = gradle;
    return c;
  });
};
