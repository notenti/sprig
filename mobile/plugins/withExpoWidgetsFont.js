// SPIKE: expo-widgets has no option for fonts, and it rewrites ios/ExpoWidgetsTarget on every
// prebuild. This copies a font into that target, lists it in UIAppFonts and adds it to the
// target's Resources phase, last (finalized), after expo-widgets has generated the target.
const fs = require('fs');
const path = require('path');
const plist = require('@expo/plist').default;
const { IOSConfig, withFinalizedMod } = require('expo/config-plugins');

const TARGET = 'ExpoWidgetsTarget';

module.exports = (config, { font }) =>
  withFinalizedMod(config, [
    'ios',
    (config) => {
      const iosRoot = config.modRequest.platformProjectRoot;
      const targetDir = path.join(iosRoot, TARGET);
      const fileName = path.basename(font);
      fs.copyFileSync(path.join(config.modRequest.projectRoot, font), path.join(targetDir, fileName));

      const infoPath = path.join(targetDir, 'Info.plist');
      const info = plist.parse(fs.readFileSync(infoPath, 'utf8'));
      info.UIAppFonts = [fileName];
      fs.writeFileSync(infoPath, plist.build(info));

      const project = IOSConfig.XcodeUtils.getPbxproj(config.modRequest.projectRoot);
      const [targetUuid] = Object.entries(project.pbxNativeTargetSection()).find(
        ([, target]) => target.name === TARGET
      );
      const hasResources = project
        .pbxNativeTargetSection()
        [targetUuid].buildPhases.some(({ comment }) => comment === 'Resources');
      if (!hasResources) {
        project.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', targetUuid);
      }
      IOSConfig.XcodeUtils.addResourceFileToGroup({
        filepath: fileName,
        groupName: TARGET,
        isBuildFile: true,
        project,
        targetUuid,
      });
      fs.writeFileSync(project.filepath, project.writeSync());
      return config;
    },
  ]);
