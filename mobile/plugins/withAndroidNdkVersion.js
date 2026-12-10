// expo-build-properties has no ndkVersion option. This sets the Gradle property that
// Expo's root project plugin reads, so the build uses the NDK installed on this Mac.
const { withGradleProperties } = require('expo/config-plugins');

module.exports = function withAndroidNdkVersion(config, ndkVersion) {
  return withGradleProperties(config, (c) => {
    c.modResults = c.modResults.filter((item) => !(item.type === 'property' && item.key === 'ndkVersion'));
    c.modResults.push({ type: 'property', key: 'ndkVersion', value: ndkVersion });
    return c;
  });
};
