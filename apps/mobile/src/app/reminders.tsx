// Reminders on this phone: a feed some time after the last one started, a medicine's next dose, a wind-down before
// naps and bedtime, and one-off reminders. All off until turned on; each parent picks their own. They're local
// notifications worked out from the log (src/reminders/schedule.ts), so nothing goes to the server.
import { randomUUID } from 'expo-crypto';
import { useMemo, useState, type ReactNode } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useBabies } from '../data/babies';
import { dateTime, duration } from '../data/format';
import { useEntries } from '../data/log';
import { updateSettings, useSettings, type Reminders } from '../data/settings';
import { DateTimeField, TextField } from '../features/editor/Form';
import { ScreenHeader } from '../features/timeline/Clock';
import { nextDoses } from '../reminders/medicine';
import { askForReminders, plannedReminders } from '../reminders/schedule';
import { ButtonLabel, Choices, Hairline, LineButton, SectionHead, useNow } from '../ui/components';
import { Icon, solid, Text, usePalette } from '../ui/theme';

const HOUR = 3600_000;

export default function RemindersScreen() {
  const c = usePalette();
  const log = useEntries();
  const now = useNow(30_000);
  const { reminders: r, medicineGaps } = useSettings();
  const { current } = useBabies();
  const upcoming = useMemo(() => plannedReminders(log, r, current.name, now), [log, r, current.name, now]);
  const medicines = useMemo(() => nextDoses(log), [log, medicineGaps]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (change: Partial<Reminders>) => updateSettings({ reminders: { ...r, ...change } });

  /** Asks for permission the first time one is turned on; a no leaves it off and says where to change that. */
  async function turnOn(change: Partial<Reminders>) {
    if (await askForReminders()) return set(change);
    Alert.alert('Notifications are off', 'Allow notifications for Sprig in Settings to get reminders.', [
      { text: 'Not now', style: 'cancel' },
      { text: 'Open Settings', onPress: () => Linking.openSettings() },
    ]);
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader title="Reminders" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        <Text variant="subheadline" tone="secondary" style={{ paddingTop: 4 }}>
          On this phone only. They follow the shared log, so a feed your partner logs moves the feed reminder here too.
        </Text>

        <Group
          title="Feed"
          on={r.feed.on}
          onToggle={(on) => (on ? turnOn({ feed: { ...r.feed, on } }) : set({ feed: { ...r.feed, on } }))}
          footer="Counted from when the last feed started, nursing or bottle. Not while a feed is running."
        >
          <Choices<number>
            label="After the last feed started"
            value={r.feed.minutes}
            onChange={(minutes) => minutes !== null && set({ feed: { ...r.feed, minutes } })}
            options={[120, 150, 180, 210, 240].map((m) => ({ value: m, title: duration(m * 60) }))}
          />
        </Group>

        <Group
          title="Medicine"
          on={r.medicine.on}
          onToggle={(on) => (on ? turnOn({ medicine: { on } }) : set({ medicine: { on } }))}
          footer="When the next dose of a medicine is allowed. Set the hours between doses in a medicine's sheet."
        >
          {medicines.length === 0 ? (
            <Text variant="subheadline" tone="secondary">
              No medicine with hours between doses yet.
            </Text>
          ) : (
            medicines.map((m) => (
              <View key={m.name} style={{ flexDirection: 'row', paddingVertical: 6 }}>
                <Text variant="body" style={{ flex: 1 }}>
                  {m.name}
                </Text>
                <Text variant="subheadline" tone="secondary" figures>
                  {m.at > now ? `Next ${dateTime(m.at)}` : 'Allowed now'}
                </Text>
              </View>
            ))
          )}
        </Group>

        <Group
          title="Wind-down"
          on={r.windDown.on}
          onToggle={(on) => (on ? turnOn({ windDown: { ...r.windDown, on } }) : set({ windDown: { ...r.windDown, on } }))}
          footer="Before the next nap (from the baby's own wake windows, once a few days are logged) and before the sleep plan's bedtime."
        >
          <Choices<number>
            label="Minutes before"
            value={r.windDown.minutes}
            onChange={(minutes) => minutes !== null && set({ windDown: { ...r.windDown, minutes } })}
            options={[10, 15, 20, 30].map((m) => ({ value: m, title: `${m} min` }))}
          />
        </Group>

        <OneOff reminders={r} set={set} turnOn={turnOn} now={now} />

        <View style={{ paddingTop: 24 }}>
          <Hairline />
          <View style={{ height: 18 }} />
          <SectionHead title="Coming up" />
          {upcoming.length === 0 ? (
            <Text variant="subheadline" tone="secondary">
              Nothing scheduled.
            </Text>
          ) : (
            upcoming.slice(0, 8).map((p, i) => (
              <View key={p.id}>
                {i > 0 && <Hairline />}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }} accessible>
                  <Icon name="bell" role="lead" text="subheadline" color={c.secondary} />
                  <View style={{ flex: 1 }}>
                    <Text variant="subheadline" weight={500}>
                      {p.title}
                    </Text>
                    <Text variant="footnote" tone="secondary" numberOfLines={2}>
                      {p.body}
                    </Text>
                  </View>
                  <Text variant="subheadline" weight={600} figures>
                    {dateTime(p.at)}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Group({ title, on, onToggle, footer, children }: { title: string; on: boolean; onToggle: (on: boolean) => void; footer: string; children: ReactNode }) {
  const c = usePalette();
  return (
    <View style={{ paddingTop: 24, gap: 10 }}>
      <Hairline />
      <SectionHead title={title} sub={on ? undefined : 'Off'}>
        <Switch
          accessibilityLabel={`${title} reminder`}
          value={on}
          onValueChange={onToggle}
          trackColor={{ true: solid(c, c.ink).fill, false: c.hairline }}
          thumbColor={on ? solid(c, c.ink).ink : c.stone}
        />
      </SectionHead>
      {on && children}
      <Text variant="footnote" tone="secondary">
        {footer}
      </Text>
    </View>
  );
}

/** One-off reminders: a time and what it's for. Gone once they've gone off. */
function OneOff({ reminders: r, set, turnOn, now }: { reminders: Reminders; set: (c: Partial<Reminders>) => void; turnOn: (c: Partial<Reminders>) => Promise<void>; now: number }) {
  const c = usePalette();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [at, setAt] = useState(() => Math.ceil((Date.now() + HOUR) / (15 * 60_000)) * 15 * 60_000);
  return (
    <View style={{ paddingTop: 24, gap: 10 }}>
      <Hairline />
      <SectionHead title="One-off" sub={r.custom.length ? undefined : 'None set'} />
      {r.custom.map((x) => (
        <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.hairline }}>
          <View style={{ flex: 1, paddingVertical: 8 }}>
            <Text variant="body" weight={600}>{x.title || 'Reminder'}</Text>
            <Text variant="footnote" tone="secondary" figures>
              {dateTime(x.at)}
            </Text>
          </View>
          <Pressable onPress={() => set({ custom: r.custom.filter((y) => y.id !== x.id) })} accessibilityRole="button" accessibilityLabel={`Delete ${x.title || 'reminder'}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="trash" role="solo" text="subheadline" color={c.secondary} />
          </Pressable>
        </View>
      ))}
      {adding ? (
        <View style={{ gap: 10 }}>
          <TextField value={title} onChangeText={setTitle} placeholder="What for (e.g. vitamin D)" autoFocus accessibilityLabel="What the reminder is for" />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="body">At</Text>
            <DateTimeField value={at} min={now} max={now + 30 * 24 * HOUR} onChange={setAt} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <LineButton style={{ flex: 1 }} onPress={() => setAdding(false)}>
              <ButtonLabel title="Cancel" center />
            </LineButton>
            <LineButton
              style={{ flex: 1 }}
              look={{ kind: 'solid', color: c.ink }}
              onPress={async () => {
                await turnOn({ custom: [...r.custom, { id: randomUUID(), at, title: title.trim() }] });
                setAdding(false);
                setTitle('');
              }}
            >
              <ButtonLabel title="Add" glyph="plus" color={solid(c, c.ink).ink} center />
            </LineButton>
          </View>
        </View>
      ) : (
        <LineButton onPress={() => setAdding(true)}>
          <ButtonLabel title="Add a reminder" glyph="plus" center />
        </LineButton>
      )}
    </View>
  );
}
