/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: "widget",
  name: "SprigWidgets",
  displayName: "Sprig",
  // The app's id + ".widgets", as in the Swift app, so a release build keeps the widgets already
  // on the Home Screen when it replaces that app.
  bundleIdentifier: ".widgets",
  // Same floor as the Swift app's widget, so the copied SwiftUI needs no availability checks.
  deploymentTarget: "26.0",
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
});
