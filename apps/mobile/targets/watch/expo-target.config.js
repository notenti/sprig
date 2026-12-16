/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
// The Apple Watch app: Feed, Diaper and Sleep from the wrist. It gets its data from the phone (WatchModel.swift).
module.exports = (config) => ({
  type: 'watch',
  name: 'SprigWatch',
  displayName: 'Sprig',
  // Apple requires the phone app's id + a suffix; the complications' id extends this one.
  bundleIdentifier: '.watchkitapp',
  icon: '../../assets/icon.png',
  deploymentTarget: '26.0',
  entitlements: {
    'com.apple.security.application-groups': config.ios.entitlements['com.apple.security.application-groups'],
  },
});
