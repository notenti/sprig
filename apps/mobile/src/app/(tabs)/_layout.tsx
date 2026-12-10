import { NativeTabs } from 'expo-router/native-tabs';
import { tint } from '../../ui/palette';
import { usePalette } from '../../ui/theme';

export default function TabsLayout() {
  const c = usePalette();
  return (
    <NativeTabs
      tintColor={c.moss}
      backgroundColor={c.paper}
      labelStyle={{ fontFamily: 'Allo Variable' }}
      indicatorColor={tint(c.moss, true)}
      rippleColor={tint(c.moss, false)}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon xcasset={{ default: 'glyph.today', selected: 'glyph.today.fill' }} drawable={{ default: 'glyph_today', selected: 'glyph_today_fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="history">
        <NativeTabs.Trigger.Label>History</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon xcasset={{ default: 'glyph.history', selected: 'glyph.history.fill' }} drawable={{ default: 'glyph_history', selected: 'glyph_history_fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="insights">
        <NativeTabs.Trigger.Label>Insights</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon xcasset={{ default: 'glyph.insights', selected: 'glyph.insights.fill' }} drawable={{ default: 'glyph_insights', selected: 'glyph_insights_fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon xcasset={{ default: 'glyph.settings', selected: 'glyph.settings.fill' }} drawable={{ default: 'glyph_settings', selected: 'glyph_settings_fill' }} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
