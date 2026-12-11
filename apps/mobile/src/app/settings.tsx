import { router } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as Share from 'expo-sharing';
import { type ReactNode } from 'react';
import { Alert, Platform, ScrollView, Switch, View } from 'react-native';
import { requestPinWidget } from 'react-native-android-widget';
import { benchmarkSave } from '../data/bench';
import { tint } from '../ui/palette';
import { toCSV } from '../data/csv';
import { KIND_TITLES } from '../data/describe';
import { entries } from '../data/log';
import { TODAY_OPTIONAL_KINDS, updateSettings, useSettings, type Appearance, type Reminders, type UnitSystem } from '../data/settings';
import { LinkRow } from '../features/insights/charts';
import { currentBaby } from '../data/babies';
import { Row } from '../features/editor/Form';
import { ScreenHeader } from '../features/timeline/Clock';
import { Sharing } from '../features/sharing/Sharing';
import { ButtonLabel, Hairline, LineButton, Segmented } from '../ui/components';
import { Icon, kindColor, Text, usePalette } from '../ui/theme';
import { WIDGET_NAME } from '../widgets/android/SinceLastFeedWidget';

export default function Settings() {
  const c = usePalette();
  const settings = useSettings();

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader title="Settings" />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ flex: 1, backgroundColor: c.paper }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        <Group title="Show on Today" footer="Hidden rows are still in the + menu, and show up on a day they're logged.">
          {TODAY_OPTIONAL_KINDS.map((k, i) => (
            <Row key={k} label={KIND_TITLES[k]} last={i === TODAY_OPTIONAL_KINDS.length - 1}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Icon name={k} role="lead" color={kindColor(c, k)} />
                <Switch
                  accessibilityLabel={`Show ${KIND_TITLES[k].toLowerCase()} on Today`}
                  value={settings.todayKinds.includes(k)}
                  trackColor={{ true: tint(c.moss, true), false: c.hairline }}
                  thumbColor={settings.todayKinds.includes(k) ? c.moss : c.stone}
                  onValueChange={(on) =>
                    updateSettings({
                      todayKinds: TODAY_OPTIONAL_KINDS.filter((x) => (x === k ? on : settings.todayKinds.includes(x))),
                    })
                  }
                />
              </View>
            </Row>
          ))}
        </Group>

        <Group title="Units" footer="Automatic follows the phone's region. Entries are always stored in metric.">
          <Segmented<UnitSystem>
            label="Units"
            value={settings.unitSystem}
            onChange={(unitSystem) => updateSettings({ unitSystem })}
            options={[
              { value: 'automatic', title: 'Automatic' },
              { value: 'metric', title: 'Metric' },
              { value: 'us', title: 'US' },
            ]}
          />
        </Group>

        <Group title="Appearance" footer="System follows the phone's light or dark mode.">
          <Segmented<Appearance>
            label="Appearance"
            value={settings.appearance}
            onChange={(appearance) => updateSettings({ appearance })}
            options={[
              { value: 'system', title: 'System' },
              { value: 'light', title: 'Light' },
              { value: 'dark', title: 'Dark' },
            ]}
          />
        </Group>

        <Group title="Reminders" footer="Feeds, medicine doses, wind-down before naps and bedtime, and one-off reminders. On this phone only.">
          <LinkRow title="Reminders" subtitle={remindersSummary(settings.reminders)} onPress={() => router.push('/reminders')} />
        </Group>

        <Group title="Sharing" footer="Share one log with a partner's phone. It's optional: the log always stays on this phone too.">
          <Sharing />
        </Group>

        <Group title="Export" footer="A PDF report for your pediatrician, or every entry as a spreadsheet file for a backup.">
          <View style={{ gap: 10 }}>
            <LineButton look={{ kind: 'tinted', colors: [c.moss] }} onPress={() => router.push('/report')}>
              <ButtonLabel title="Doctor report (PDF)" glyph="report" center />
            </LineButton>
            <LineButton look={{ kind: 'tinted', colors: [c.moss] }} onPress={exportCSV}>
              <ButtonLabel title="Export CSV" glyph="share" center />
            </LineButton>
          </View>
        </Group>

        {Platform.OS === 'android' && (
          <Group title="Widget">
            <LineButton look={{ kind: 'tinted', colors: [c.moss] }} onPress={() => requestPinWidget({ widgetName: WIDGET_NAME }).catch(() => undefined)}>
              <ButtonLabel title="Add widget to home screen" glyph="plus" center />
            </LineButton>
          </Group>
        )}

        {__DEV__ && (
          <Group title="Debug">
            <LineButton
              onPress={async () => {
                const lines: string[] = [];
                for (const which of ['json', 'incremental'] as const) {
                  const r = await benchmarkSave(which);
                  lines.push(`${which}: ${r.entries} entries, ${(r.bytes / 1e6).toFixed(1)} MB, save median ${r.saveMedianMs} ms (max ${r.saveMaxMs}), load ${r.loadMs} ms`);
                }
                Alert.alert('Save time', lines.join('\n\n'));
              }}
            >
              <ButtonLabel title="Measure save time (separate test database)" center />
            </LineButton>
          </Group>
        )}
      </ScrollView>
    </View>
  );
}

function Group({ title, footer, children }: { title: string; footer?: string; children: ReactNode }) {
  return (
    <View style={{ paddingTop: 28 }}>
      <Text variant="title3" weight={600} accessibilityRole="header" style={{ marginBottom: 6 }}>
        {title}
      </Text>
      {children}
      {footer && (
        <Text variant="footnote" tone="secondary" style={{ marginTop: 8 }}>
          {footer}
        </Text>
      )}
      <View style={{ marginTop: 20 }}>
        <Hairline />
      </View>
    </View>
  );
}

function remindersSummary(r: Reminders) {
  const on = [r.feed.on && 'feeds', r.medicine.on && 'medicine', r.windDown.on && 'wind-down', r.custom.length > 0 && `${r.custom.length} one-off`].filter(Boolean);
  return on.length ? `On: ${on.join(', ')}` : 'All off';
}

/** Every entry of the shown baby as a CSV file, through the share sheet. */
async function exportCSV() {
  try {
    const name = currentBaby().name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase();
    const file = new File(Paths.cache, name ? `sprig-${name}.csv` : 'sprig-export.csv');
    if (file.exists) file.delete();
    file.create();
    file.write(toCSV(entries()));
    await Share.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Sprig export', UTI: 'public.comma-separated-values-text' });
  } catch (error) {
    Alert.alert("Couldn't export", String(error));
  }
}
