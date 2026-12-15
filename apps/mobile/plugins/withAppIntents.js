// Adds the Swift files in plugins/app-intents to the iOS app target. App Intents must be compiled
// into the app itself (not a pod) for iOS to find them and run LiveActivityIntents in the app.
const fs = require('fs');
const path = require('path');
const { withXcodeProject, IOSConfig } = require('expo/config-plugins');

module.exports = function withAppIntents(config) {
  return withXcodeProject(config, (c) => {
    const project = c.modResults;
    const name = IOSConfig.XcodeUtils.getProjectName(c.modRequest.projectRoot);
    const source = path.join(c.modRequest.projectRoot, 'plugins', 'app-intents');
    for (const file of fs.readdirSync(source).filter((f) => f.endsWith('.swift'))) {
      fs.copyFileSync(path.join(source, file), path.join(c.modRequest.platformProjectRoot, name, file));
      const filepath = `${name}/${file}`;
      if (!project.hasFile(filepath)) {
        IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
          filepath,
          groupName: name,
          project,
        });
      }
    }
    return c;
  });
};
