/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: "widget",
  name: "SprigWidgets",
  displayName: "Sprig",
  // Same floor as the Swift app's widget, so the copied SwiftUI needs no availability checks.
  deploymentTarget: "26.0",
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
});
