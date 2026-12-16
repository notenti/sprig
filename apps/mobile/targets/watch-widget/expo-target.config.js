/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
// The Apple Watch complications: the side up next, since a diaper, and sleep, on the watch face. They draw what the
// watch app keeps in the App Group (WatchShared.swift, linked from targets/watch).
module.exports = (config) => ({
  type: 'watch-widget',
  name: 'SprigWatchComplications',
  displayName: 'Sprig',
  bundleIdentifier: '.watchkitapp.complications',
  deploymentTarget: '26.0',
  entitlements: {
    'com.apple.security.application-groups': config.ios.entitlements['com.apple.security.application-groups'],
  },
});
