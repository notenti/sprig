// Reminders, from the menu. One-off reminders are the household's: set on either phone, they show and go off on
// both. The feed, medicine and wind-down reminders are each phone's own, off until turned on, and worked out from
// the shared log. All of them are local notifications (src/reminders/schedule.ts).
import { nightText, useNightHours } from '../data/night';
import { router } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { Alert, Linking, ScrollView, Switch, View } from 'react-native';
import { Press } from '../ui/press';
import { useBabies } from '../data/babies';
import { dateTime, duration } from '../data/format';
import { useEntries } from '../data/log';
import { findMedicine, useMedicines } from '../data/medicines';
import { useReminders, type Reminder } from '../data/reminders';
import * as Tracker from '../data/tracker';
import { updateSettings, useSettings, type Reminders } from '../data/settings';
import { useSharing } from '../sync/session';
import { ScreenHeader, useHeaderDivider } from '../features/timeline/Clock';
import { dueDoses, nextDoses } from '../reminders/medicine';
import { useMedicineReminder } from '../reminders/MedicineReminderSwitch';
import { allowReminders, useNotificationsDenied } from '../reminders/permission';
import { plannedReminders } from '../reminders/schedule';
import { ButtonLabel, Choices, Hairline, LineButton, Section, SectionHead, useNow } from '../ui/components';
import { Icon, switchColors, Text, usePalette, SPACE, ROW_TEXT } from '../ui/theme';

export default function RemindersScreen() {
  const { divider, scrollProps } = useHeaderDivider();
  const c = usePalette();
  const log = useEntries();
  const now = useNow(30_000);
  const { reminders: r } = useSettings();
  const saved = useMedicines();
  const { current } = useBabies();
  const custom = useReminders();
  const night = useNightHours();
  const upcoming = useMemo(
    () => plannedReminders(log, r, custom, current.name, now),
    [log, r, custom, current.name, now],
  );
  // As needed: when the next dose is allowed. On a schedule: when the next one is due.
  const medicines = useMemo(() => {
    const due = new Map<string, { id: string | undefined; name: string; at: number; due: boolean }>();
    for (const d of dueDoses(log, now, now + 48 * 3600_000))
      if (!due.has(d.medicine.id))
        due.set(d.medicine.id, {
          id: d.medicine.id,
          name: d.medicine.name,
          at: d.at,
          due: true,
        });
    return [
      ...nextDoses(log).map((d) => ({
        id: findMedicine(d.name)?.id,
        name: d.name,
        at: d.at,
        due: false,
      })),
      ...due.values(),
    ];
  }, [log, saved, now]); // oxlint-disable-line react/exhaustive-deps

  const set = (change: Partial<Reminders>) => updateSettings({ reminders: { ...r, ...change } });
  const denied = useNotificationsDenied();
  const [medicineOn, setMedicineOn] = useMedicineReminder();

  /** Asks for permission the first time one is turned on; a no leaves it off and says where to change that. */
  async function turnOn(change: Partial<Reminders>) {
    if (await allowReminders()) set(change);
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader divider={divider} title="Reminders" />
      <ScrollView
        {...scrollProps}
        contentContainerStyle={{ paddingHorizontal: SPACE.screen, paddingBottom: SPACE.end }}
      >
        {denied && (
          <View style={{ paddingTop: SPACE.inset, gap: SPACE.near }}>
            <SectionHead
              title="Notifications are off"
              sub="Reminders here won’t go off until notifications for Sprig are allowed."
            />
            <LineButton onPress={() => Linking.openSettings()}>
              <ButtonLabel title="Open Settings" glyph="settings" center />
            </LineButton>
          </View>
        )}
        <OneOff reminders={custom} now={now} />

        <Group
          title="Feed"
          on={r.feed.on}
          onToggle={(on) => (on ? turnOn({ feed: { ...r.feed, on } }) : set({ feed: { ...r.feed, on } }))}
          footer="Due this long after the last feed started, nursing or bottle, or the night's gap after one that started at night. Today shows when; a reminder goes off then, and a heads-up before it if you pick one. Not while a feed is running."
        >
          <Caption>Feed every</Caption>
          <Choices<number>
            label="Feed every"
            value={r.feed.minutes}
            onChange={(minutes) => minutes !== null && set({ feed: { ...r.feed, minutes } })}
            options={[120, 150, 180, 210, 240].map((m) => ({
              value: m,
              title: duration(m * 60),
            }))}
          />
          <Caption>{`At night, ${nightText(night)}`}</Caption>
          <Choices<number>
            label="At night, feed every"
            value={r.feed.nightMinutes ?? 0}
            onChange={(m) => m !== null && set({ feed: { ...r.feed, nightMinutes: m === 0 ? null : m } })}
            options={[0, 180, 210, 240, 270, 300].map((m) => ({
              value: m,
              title: m === 0 ? 'The same' : duration(m * 60),
            }))}
          />
          <Caption>{"Heads-up before it's due"}</Caption>
          <Choices<number>
            label="Heads-up before it's due"
            value={r.feed.lead}
            onChange={(lead) => lead !== null && set({ feed: { ...r.feed, lead } })}
            options={[0, 15, 30, 45, 60].map((m) => ({
              value: m,
              title: m === 0 ? 'None' : m === 60 ? '1 h' : `${m} min`,
            }))}
          />
        </Group>

        <Group
          title="Medicine"
          on={medicineOn}
          onToggle={setMedicineOn}
          footer="When a dose is due, for a medicine on a schedule, or when the next is allowed, for one given as needed. Set them up in Medicines, in the menu."
        >
          {medicines.length === 0 ? (
            <Text variant="subheadline" tone="secondary">
              No medicine with times or hours between doses yet.
            </Text>
          ) : (
            medicines.map((m) => (
              <Press
                key={m.name}
                give="fade"
                disabled={!m.id}
                onPress={() => m.id && router.push({ pathname: '/medicine', params: { id: m.id } })}
                accessibilityRole="button"
                accessibilityHint="Opens the medicine"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: SPACE.near,
                  minHeight: 44,
                }}
              >
                <Text variant="body" style={{ flex: 1 }}>
                  {m.name}
                </Text>
                <Text variant="subheadline" tone="secondary" figures>
                  {m.due ? `Due ${dateTime(m.at)}` : m.at > now ? `Next ${dateTime(m.at)}` : 'Allowed now'}
                </Text>
                <Icon name="chevron" color={c.tertiary} />
              </Press>
            ))
          )}
        </Group>

        <Group
          title="Wind-down"
          on={r.windDown.on}
          onToggle={(on) =>
            on ? turnOn({ windDown: { ...r.windDown, on } }) : set({ windDown: { ...r.windDown, on } })
          }
          footer="Before the next nap (from the baby's own wake windows, once a few days are logged) and before the sleep plan's bedtime."
        >
          <Choices<number>
            label="Minutes before"
            value={r.windDown.minutes}
            onChange={(minutes) => minutes !== null && set({ windDown: { ...r.windDown, minutes } })}
            options={[10, 15, 20, 30].map((m) => ({ value: m, title: `${m} min` }))}
          />
        </Group>

        <View style={{ paddingTop: SPACE.apart }}>
          <Hairline />
          <View style={{ height: SPACE.section }} />
          <SectionHead title="Coming up" />
          {upcoming.length === 0 ? (
            <Text variant="subheadline" tone="secondary">
              Nothing scheduled.
            </Text>
          ) : (
            upcoming.slice(0, 8).map((p, i) => (
              <View key={p.id}>
                {i > 0 && <Hairline />}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: SPACE.near,
                    paddingVertical: SPACE.inset,
                  }}
                  accessible
                >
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

/** What a row of choices sets, above it. */
function Caption({ children }: { children: string }) {
  return (
    <Text variant="footnote" tone="secondary" style={{ marginBottom: -SPACE.part }}>
      {children}
    </Text>
  );
}

function Group({
  title,
  on,
  onToggle,
  footer,
  children,
}: {
  title: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  footer: string;
  children: ReactNode;
}) {
  const c = usePalette();
  return (
    <Section
      title={title}
      sub={on ? undefined : 'Off'}
      footer={footer}
      action={
        <Switch accessibilityLabel={`${title} reminder`} value={on} onValueChange={onToggle} {...switchColors(c, on)} />
      }
    >
      {on && <View style={{ gap: SPACE.near }}>{children}</View>}
    </Section>
  );
}

/** One-off reminders: a time and what it's for. The household's, so they're the same on every phone in it. Gone
 * from here once they've gone off. New ones are made in their own sheet. */
function OneOff({ reminders, now }: { reminders: readonly Reminder[]; now: number }) {
  const c = usePalette();
  const sharing = useSharing();
  const soon = reminders.filter((x) => x.at > now);
  return (
    <View style={{ paddingTop: SPACE.near }}>
      <SectionHead title="One-off" sub={soon.length ? undefined : 'None set'} />
      {soon.map((x, i) => (
        <View key={x.id}>
          {i > 0 && <Hairline inset={ROW_TEXT} />}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.inset,
              paddingVertical: SPACE.inset,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: c.wash,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="bell" role="lead" text="body" color={c.ink} />
            </View>
            <View style={{ flex: 1, gap: SPACE.part }}>
              <Text variant="subheadline" weight={600} numberOfLines={1}>
                {x.title || 'Reminder'}
              </Text>
              <Text variant="footnote" tone="secondary" figures>
                {dateTime(x.at)}
              </Text>
            </View>
            <Press
              give="fade"
              onPress={() =>
                Alert.alert(
                  `Delete ${x.title ? `“${x.title}”` : 'this reminder'}?`,
                  'It’s deleted on every phone in the household.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: () => Tracker.removeReminder(x.id),
                    },
                  ],
                )
              }
              accessibilityRole="button"
              accessibilityLabel={`Delete ${x.title || 'reminder'}`}
              style={{
                width: 44,
                height: 44,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="trash" role="solo" text="subheadline" color={c.secondary} />
            </Press>
          </View>
        </View>
      ))}
      <LineButton style={{ marginTop: SPACE.inset }} onPress={() => router.push('/reminder')}>
        <ButtonLabel title="Add a reminder" glyph="plus" center />
      </LineButton>
      <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.near }}>
        {sharing.household
          ? 'Shared: they show and go off on every phone in the household.'
          : 'Once you share with a partner, they show and go off on every phone in the household.'}{' '}
        {"The ones below are this phone's own."}
      </Text>
    </View>
  );
}
