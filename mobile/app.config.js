// SPIKE: @bacons/apple-targets 5 crashes ("reading 'removeFromProject'") whenever a project
// already has a widget target it didn't make, including its own target on a --no-clean rerun. So
// the two widget plugins can't run in one prebuild. Run them one after the other:
//   SPRIG_WIDGETS=apple npx expo prebuild -p ios --no-install             (clean, Swift widget)
//   SPRIG_WIDGETS=expo npx expo prebuild -p ios --no-install --no-clean   (adds ExpoWidgetsTarget)
// SPRIG_WIDGETS=expo alone on a clean prebuild builds only the expo-widgets target.
const expoWidgetsPlugins = ['expo-widgets', './plugins/withExpoWidgetsFont'];

module.exports = ({ config }) => {
  const only = process.env.SPRIG_WIDGETS;
  const name = (plugin) => (Array.isArray(plugin) ? plugin[0] : plugin);
  const keep = (plugin) =>
    only === 'apple'
      ? !expoWidgetsPlugins.includes(name(plugin))
      : only === 'expo'
        ? name(plugin) !== '@bacons/apple-targets'
        : true;
  return { ...config, plugins: config.plugins.filter(keep) };
};
