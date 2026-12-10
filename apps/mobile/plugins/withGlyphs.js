// Puts the tab-bar glyphs that scripts/glyphs.mts writes to assets/glyphs into the native projects:
// iOS image sets into the app's asset catalog, Android vector drawables into res/drawable.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const SOURCE = path.join(__dirname, '..', 'assets', 'glyphs');

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dest);
    else fs.copyFileSync(src, dest);
  }
}

module.exports = function withGlyphs(config) {
  config = withDangerousMod(config, [
    'ios',
    (c) => {
      const catalog = path.join(c.modRequest.platformProjectRoot, c.modRequest.projectName, 'Images.xcassets');
      copyDir(path.join(SOURCE, 'ios'), catalog);
      return c;
    },
  ]);
  return withDangerousMod(config, [
    'android',
    (c) => {
      copyDir(path.join(SOURCE, 'android'), path.join(c.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'drawable'));
      return c;
    },
  ]);
};
