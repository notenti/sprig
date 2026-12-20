// Settings › Notifications: everything that can buzz this phone, and whether it does. Each kind is a switch, its timing
// under it while it's on: a feed coming due, a medicine dose, winding down before a nap or bedtime, and the household's
// one-off reminders (the list itself is Reminders, in the menu). All of it is this phone's own: each parent picks
// theirs. They're local notifications worked out from the shared log (src/reminders/schedule.ts); Coming up lists the
// next ones. A bottle past its use-by always reminds, with no switch: it's over within the hour or two.
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Linking } from 'react-native';
import { useBabies } from '../../data/babies';
import { duration, timeOnDay } from '../../data/format';
import { useEntries } from '../../data/log';
import { findMedicine, useMedicines } from '../../data/medicines';
import { nightText, useNightHours } from '../../data/night';
import { useReminders } from '../../data/reminders';
import { updateSettings, useSettings, type Reminders } from '../../data/settings';
import {
  SettingsChoice,
  SettingsGroup,
  SettingsItem,
  SettingsPage,
  SettingsRow,
  SettingsSwitch,
} from '../../features/settings/Page';
import { dueDoses, nextDoses } from '../../reminders/medicine';
import { useMedicineReminder } from '../../reminders/MedicineReminderSwitch';
import { allowReminders, useNotificationsDenied } from '../../reminders/permission';
import { plannedReminders } from '../../reminders/schedule';
import { useNow } from '../../ui/components';
import { Text } from '../../ui/theme';

const every = (m: number) => duration(m * 60);

export default function NotificationsSettings() {
  const log = useEntries();
  const now = useNow(30_000);
  const { reminders: r } = useSettings();
  const saved = useMedicines();
  const { current } = useBabies();
  const custom = useReminders();
  const night = useNightHours();
  const denied = useNotificationsDenied();
  const [medicineOn, setMedicineOn] = useMedicineReminder();
  const upcoming = useMemo(
    () => plannedReminders(log, r, custom, current.name, now),
    [log, r, custom, current.name, now],
  );
  // As needed: when the next dose is allowed. On a schedule: when the next one is due.
  const medicines = useMemo(() => {
    const due = new Map<string, { id: string | undefined; name: string; at: number; due: boolean }>();
    for (const d of dueDoses(log, now, now + 48 * 3600_000))
      if (!due.has(d.medicine.id))
        due.set(d.medicine.id, { id: d.medicine.id, name: d.medicine.name, at: d.at, due: true });
    return [
      ...nextDoses(log).map((d) => ({ id: findMedicine(d.name)?.id, name: d.name, at: d.at, due: false })),
      ...due.values(),
    ];
  }, [log, saved, now]); // oxlint-disable-line react/exhaustive-deps

  const set = (change: Partial<Reminders>) => updateSettings({ reminders: { ...r, ...change } });
  /** Asks for permission the first time one is turned on; a no leaves it off and says where to change that. */
  const flip = (on: boolean, change: Partial<Reminders>) => {
    if (!on) return set(change);
    void allowReminders().then((ok) => ok && set(change));
  };
  const soon = custom.filter((x) => x.at > now).length;

  return (
    <SettingsPage title="Notifications" grouped>
      {denied && (
        <SettingsGroup first footer="Nothing here goes off until notifications for Sprig are allowed.">
          <SettingsRow
            glyph="settings"
            title="Turned off in the phone’s settings"
            onPress={() => Linking.openSettings()}
          />
        </SettingsGroup>
      )}

      <SettingsGroup
        first={!denied}
        footer={
          r.feed.on
            ? 'From when the last feed started, nursing or bottle. Not while a feed is running. Today shows when the next one is due.'
            : undefined
        }
      >
        <SettingsSwitch
          title="Feed due"
          sub={r.feed.on ? undefined : 'A while after the last feed started'}
          label="Feed due notification"
          value={r.feed.on}
          onChange={(on) => flip(on, { feed: { ...r.feed, on } })}
        />
        {r.feed.on && (
          <SettingsChoice<number>
            title="Every"
            value={r.feed.minutes}
            onChange={(minutes) => set({ feed: { ...r.feed, minutes } })}
            options={[120, 150, 180, 210, 240].map((m) => ({ value: m, title: every(m) }))}
          />
        )}
        {r.feed.on && (
          <SettingsChoice<number>
            title={`At night, ${nightText(night)}`}
            value={r.feed.nightMinutes ?? 0}
            onChange={(m) => set({ feed: { ...r.feed, nightMinutes: m === 0 ? null : m } })}
            options={[0, 180, 210, 240, 270, 300].map((m) => ({
              value: m,
              title: m === 0 ? 'The same as the day' : every(m),
            }))}
          />
        )}
        {r.feed.on && (
          <SettingsChoice<number>
            title="Heads-up before"
            value={r.feed.lead}
            onChange={(lead) => set({ feed: { ...r.feed, lead } })}
            options={[0, 15, 30, 45, 60].map((m) => ({ value: m, title: m === 0 ? 'None' : every(m) }))}
          />
        )}
      </SettingsGroup>

      <SettingsGroup
        footer={
          medicineOn
            ? 'For a medicine on a schedule, when a dose is due; for one given as needed, when the next is allowed. Set them up in Medicines, in the menu.'
            : undefined
        }
      >
        <SettingsSwitch
          title="Medicine"
          sub={medicineOn ? undefined : 'When a dose is due or allowed'}
          label="Medicine notification"
          value={medicineOn}
          onChange={(on) => void setMedicineOn(on)}
        />
        {medicineOn && medicines.length === 0 && (
          <SettingsItem title="No medicine with times yet" sub="Or with hours between doses" />
        )}
        {medicineOn &&
          medicines.map((m) => (
            <SettingsRow
              key={m.name}
              title={m.name}
              value={m.due ? `Due ${timeOnDay(m.at)}` : m.at > now ? `Next ${timeOnDay(m.at)}` : 'Allowed now'}
              onPress={() => m.id && router.push({ pathname: '/medicine', params: { id: m.id } })}
            />
          ))}
      </SettingsGroup>

      <SettingsGroup
        footer={
          r.windDown.on
            ? 'Before the next nap, from the baby’s own wake windows once a few days are logged, and before the sleep plan’s bedtime.'
            : undefined
        }
      >
        <SettingsSwitch
          title="Wind-down"
          sub={r.windDown.on ? undefined : 'Before naps and bedtime'}
          label="Wind-down notification"
          value={r.windDown.on}
          onChange={(on) => flip(on, { windDown: { ...r.windDown, on } })}
        />
        {r.windDown.on && (
          <SettingsChoice<number>
            title="How long before"
            value={r.windDown.minutes}
            onChange={(minutes) => set({ windDown: { ...r.windDown, minutes } })}
            options={[10, 15, 20, 30].map((m) => ({ value: m, title: every(m) }))}
          />
        )}
      </SettingsGroup>

      <SettingsGroup>
        <SettingsSwitch
          title="Reminders"
          sub="The one-offs either of you adds"
          label="Reminder notifications"
          value={r.oneOff.on}
          onChange={(on) => flip(on, { oneOff: { on } })}
        />
        <SettingsRow
          title="Open Reminders"
          value={soon === 0 ? undefined : soon === 1 ? '1 coming up' : `${soon} coming up`}
          onPress={() => router.push('/reminders')}
        />
      </SettingsGroup>

      <SettingsGroup label="Coming up on this phone" footer={upcoming.length === 0 ? 'Nothing scheduled.' : undefined}>
        {upcoming.slice(0, 8).map((p) => (
          <SettingsItem key={p.id} title={p.title} sub={p.body}>
            <Text variant="subheadline" weight={600} figures>
              {timeOnDay(p.at)}
            </Text>
          </SettingsItem>
        ))}
      </SettingsGroup>
    </SettingsPage>
  );
}
