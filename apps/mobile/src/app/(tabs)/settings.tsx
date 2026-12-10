import { useState, type ReactNode } from 'react';
import { Alert, Platform, ScrollView, Switch, View } from 'react-native';
import { requestPinWidget } from 'react-native-android-widget';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useValue } from 'tinybase/ui-react';
import { benchmarkSave } from '../../data/bench';
import { tint } from '../../ui/palette';
import { KIND_TITLES } from '../../data/describe';
import { TODAY_OPTIONAL_KINDS, updateSettings, useSettings, type UnitSystem } from '../../data/settings';
import { store } from '../../data/store';
import * as Tracker from '../../data/tracker';
import { VALUES, dateFromKey, type BabySex } from '../../data/schema';
import { DateTimeField, Row, TextField } from '../../features/editor/Form';
import { SERVER_URL } from '../../sync/config';
import { debugHousehold, setSession, useSync } from '../../sync/session';
import { ButtonLabel, Hairline, LineButton, Segmented } from '../../ui/components';
import { Icon, kindColor, Text, usePalette } from '../../ui/theme';
import { WIDGET_NAME } from '../../widgets/android/SinceLastFeedWidget';

export default function Settings() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const settings = useSettings();

  // Content scrolls under a paper band, never under the status bar.
  return (
    <View style={{ flex: 1, backgroundColor: c.paper, paddingTop: insets.top }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ flex: 1, backgroundColor: c.paper }} contentContainerStyle={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: 40 }}>
        <Text variant="largeTitle" weight={700} accessibilityRole="header" style={{ marginBottom: 8 }}>
          Settings
        </Text>

        <Group title="Baby">
          <Baby />
        </Group>

        <Group title="Show on Today" footer="Hidden rows are still in the + menu, and show up on a day they're logged.">
          {TODAY_OPTIONAL_KINDS.map((k, i) => (
            <Row key={k} label={KIND_TITLES[k]} last={i === TODAY_OPTIONAL_KINDS.length - 1}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Icon name={k} size={15} color={kindColor(c, k)} />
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

        <Group title="Sharing" footer="Share one log with a partner's phone. Sign-in comes with the household server; until then Sprig keeps everything on this phone.">
          <Sharing />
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

/** The baby's name, birth date and sex: shared by the household, used by Growth (phase 4). */
function Baby() {
  const name = (useValue(VALUES.babyName, store) as string | undefined) ?? '';
  const birth = dateFromKey(useValue(VALUES.babyBirthDate, store));
  const sex = useValue(VALUES.babySex, store) as BabySex | null | undefined;
  const [draft, setDraft] = useState(name);
  return (
    <View>
      <TextField
        value={draft}
        onChangeText={setDraft}
        onEndEditing={() => Tracker.setBaby({ name: draft.trim() })}
        placeholder="Name"
        accessibilityLabel="Baby's name"
        autoCapitalize="words"
      />
      <Row label="Born">
        {birth != null ? (
          <DateTimeField value={birth} onChange={(t) => Tracker.setBaby({ birthDate: t })} />
        ) : (
          <LineButton compact onPress={() => Tracker.setBaby({ birthDate: new Date(new Date().setHours(0, 0, 0, 0)).getTime() })}>
            <ButtonLabel title="Set birth date" />
          </LineButton>
        )}
      </Row>
      <View style={{ paddingTop: 10 }}>
        <Segmented<BabySex>
          label="Sex, for the growth charts"
          value={sex ?? null}
          onChange={(s) => Tracker.setBaby({ sex: s })}
          options={[
            { value: 'girl', title: 'Girl' },
            { value: 'boy', title: 'Boy' },
          ]}
        />
      </View>
    </View>
  );
}

const STATUS: Record<string, string> = {
  off: 'Not shared. Everything stays on this phone.',
  connecting: 'Connecting…',
  synced: 'Shared and up to date',
  offline: 'Offline. Changes sync when the connection is back.',
  removed: 'No longer in this household. The log stays on this phone.',
};

function Sharing() {
  const c = usePalette();
  const { status, server } = useSync();
  const [url, setUrl] = useState(SERVER_URL);
  const [token, setToken] = useState('');
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="sync" size={15} color={status === 'synced' ? c.moss : status === 'offline' ? c.berry : c.secondary} />
        <Text variant="subheadline" style={{ flex: 1 }}>
          {STATUS[status]}
        </Text>
      </View>
      {server ? (
        <LineButton onPress={() => setSession(null)}>
          <ButtonLabel title="Stop sharing on this phone" center />
        </LineButton>
      ) : (
        __DEV__ && (
          // Debug builds only: connect to a local Worker with a session token from it.
          <View style={{ gap: 4 }}>
            <TextField value={url} onChangeText={setUrl} placeholder="Server" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Server" />
            <TextField value={token} onChangeText={setToken} placeholder="Session token" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Session token" />
            <LineButton look={{ kind: 'tinted', colors: [c.moss] }} disabled={!url || !token} onPress={async () => {
                const server = url.trim();
                const t = token.trim();
                try {
                  await setSession({ server, token: t, household: await debugHousehold(server, t) });
                } catch (e) {
                  Alert.alert('Couldn’t connect', String(e));
                }
              }}>
              <ButtonLabel title="Connect (debug)" center />
            </LineButton>
          </View>
        )
      )}
    </View>
  );
}
