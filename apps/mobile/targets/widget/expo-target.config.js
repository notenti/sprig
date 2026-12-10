/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: "widget",
  name: "SprigWidgets",
  displayName: "Sprig",
  // The app's id + ".widgets", as the original Swift app had it, so the widgets people placed
  // stayed when the release build replaced that app.
  bundleIdentifier: ".widgets",
  // iOS 26, like the app, so the SwiftUI needs no availability checks.
  deploymentTarget: "26.0",
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
});
