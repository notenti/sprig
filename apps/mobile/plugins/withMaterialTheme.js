// Android's date and time pickers (@react-native-community/datetimepicker, design="material") and
// other system dialogs are Material 3, which needs the app theme to inherit from Material3. Their
// colors come from src/ui/palette.ts (light, and dark for night mode): ink for the picked value
// and the buttons, paper and wash behind, so they read as Sprig's and not Material's purple.
const fs = require('fs');
const path = require('path');
const { withAndroidStyles, withAndroidColors, withAndroidColorsNight, AndroidConfig } = require('expo/config-plugins');

function palette(name) {
  const src = fs.readFileSync(path.join(__dirname, '../src/ui/palette.ts'), 'utf8');
  const block = src.match(new RegExp(`export const ${name}: Palette = \\{([\\s\\S]*?)\\n\\};`))?.[1];
  if (!block) throw new Error(`withMaterialTheme: no ${name} palette in src/ui/palette.ts`);
  return Object.fromEntries([...block.matchAll(/(\w+): '(#[0-9A-Fa-f]{6})'/g)].map((m) => [m[1], m[2]]));
}

// Material 3 color roles, from Sprig's palette.
const roles = (p) => ({
  colorPrimary: p.ink,
  colorOnPrimary: p.paper,
  colorPrimaryContainer: p.wash,
  colorOnPrimaryContainer: p.ink,
  colorSecondaryContainer: p.wash,
  colorOnSecondaryContainer: p.ink,
  colorTertiaryContainer: p.wash,
  colorOnTertiaryContainer: p.ink,
  colorSurface: p.paper,
  colorOnSurface: p.ink,
  colorOnSurfaceVariant: p.secondary,
  colorSurfaceContainerLowest: p.paper,
  colorSurfaceContainerLow: p.paper,
  colorSurfaceContainer: p.paper,
  colorSurfaceContainerHigh: p.paper,
  colorSurfaceContainerHighest: p.wash,
  colorSurfaceVariant: p.wash,
  colorOutline: p.hairline,
  colorOutlineVariant: p.hairline,
});

function setColors(colors, values) {
  for (const [name, value] of Object.entries(values)) {
    colors = AndroidConfig.Colors.assignColorValue(colors, { name: `sprig_${name}`, value });
  }
  return colors;
}

module.exports = function withMaterialTheme(config) {
  const light = roles(palette('light'));
  const dark = roles(palette('dark'));
  config = withAndroidColors(config, (c) => {
    c.modResults = setColors(c.modResults, light);
    return c;
  });
  config = withAndroidColorsNight(config, (c) => {
    c.modResults = setColors(c.modResults, dark);
    return c;
  });
  return withAndroidStyles(config, (c) => {
    const style = c.modResults.resources.style.find((s) => s.$.name === 'AppTheme');
    style.$.parent = 'Theme.Material3.DayNight.NoActionBar';
    style.item = style.item.filter((i) => !Object.hasOwn(light, i.$.name));
    for (const name of Object.keys(light)) style.item.push({ $: { name }, _: `@color/sprig_${name}` });
    return c;
  });
};
