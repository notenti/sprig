// Set up a medicine, or change one: its name, its usual dose, and when it's given: as needed (the least hours between
// doses) or on a schedule (times of day, ongoing or for a number of days). It's the household's: both phones list it
// and give it with one tap. Finishing one takes it off the list; its doses stay in History.
import { courseDay } from '@sprig/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Press } from '../ui/press';
import { findMedicine, medicines, scheduleOf, timeOfDay } from '../data/medicines';
import { addDays, startOfDay } from '../data/queries';
import * as Tracker from '../data/tracker';
import { MedicineReminderSwitch, useMedicineReminder } from '../reminders/MedicineReminderSwitch';
import {
  DateTimeField,
  DeleteButton,
  MissingEntry,
  NumberInput,
  numberText,
  parseNumber,
  Row,
  Section,
  Sheet,
  TextField,
} from '../features/editor/Form';
import { ButtonLabel, LineButton, Segmented, useNow } from '../ui/components';
import { haptic } from '../ui/haptics';
import { Icon, Text, usePalette, SPACE } from '../ui/theme';

type When = 'asNeeded' | 'scheduled';
type Length = 'ongoing' | 'days';

/** Where a new time goes: 12 hours after the last one (8 PM after 8 AM), or 8 AM for the first. */
const nextTime = (times: readonly number[]) => (times.length ? (times.at(-1)! + 12 * 60) % (24 * 60) : 8 * 60);

export default function MedicineSheet() {
  const c = usePalette();
  const now = useNow(60_000);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [existing] = useState(() => (id ? medicines().find((m) => m.id === id) : undefined));
  const [schedule] = useState(() => (existing ? scheduleOf(existing) : null));
  const [name, setName] = useState(existing?.name ?? '');
  const [dose, setDose] = useState(existing?.dose ?? '');
  const [gap, setGap] = useState(existing?.gapHours ? numberText(existing.gapHours) : '');
  const [when, setWhen] = useState<When>(schedule ? 'scheduled' : 'asNeeded');
  const [times, setTimes] = useState<number[]>(schedule?.times ?? [nextTime([])]);
  const [length, setLength] = useState<Length>(schedule?.days ? 'days' : 'ongoing');
  const [days, setDays] = useState(schedule?.days ? String(schedule.days) : '');
  // Offered only to a phone that had it off when the sheet opened, and stays while the sheet does.
  const [reminderOn] = useMedicineReminder();
  const [offerReminder] = useState(!reminderOn);
  if (id && !existing) return <MissingEntry />;

  // Another medicine of the same name would be two lists of the same doses.
  const clash = findMedicine(name);
  const taken = !!clash && clash.id !== existing?.id;
  const dayCount = parseNumber(days);
  const scheduleOk =
    when === 'asNeeded' || (times.length > 0 && (length === 'ongoing' || (dayCount !== null && dayCount >= 1)));
  const canSave = name.trim().length > 0 && !taken && scheduleOk;

  const today = startOfDay(now);
  // A course keeps the day it started; one set up now starts today.
  const startDay = schedule?.startDay ?? today;
  const course =
    when === 'scheduled' && length === 'days' && dayCount !== null && dayCount >= 1 ? Math.round(dayCount) : null;

  function save() {
    const f = {
      name,
      dose,
      gapHours: when === 'asNeeded' ? parseNumber(gap) : null,
      schedule: when === 'scheduled' ? { times, startDay, days: course } : null,
    };
    if (existing) Tracker.updateMedicine(existing.id, f);
    else Tracker.addMedicine(f);
    haptic.logged();
    router.back();
  }

  const setTime = (i: number, t: number) => {
    const d = new Date(t);
    setTimes(times.map((x, j) => (j === i ? d.getHours() * 60 + d.getMinutes() : x)));
  };

  // "Day 3 of 10, until Dec 10" for a course under way; when a new one ends otherwise.
  const courseNote = (() => {
    if (course === null) return 'Every day until you finish it.';
    const last = new Date(addDays(startDay, course) - 1).toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
    });
    const on = courseDay({ times, startDay, days: course }, now);
    if (startDay < today && on) return `Day ${on.day} of ${on.of}, until ${last}.`;
    return startDay < today ? `It ended ${last}.` : `From today until ${last}.`;
  })();

  return (
    <Sheet title={existing ? 'Edit medicine' : 'Add medicine'} onSave={save} canSave={canSave}>
      <Section
        footer={
          taken
            ? `${clash.name} is already in your medicines.`
            : existing && name.trim() !== existing.name
              ? 'Doses already given keep the name they were given under.'
              : undefined
        }
      >
        <TextField
          value={name}
          onChangeText={setName}
          placeholder="Name"
          autoCapitalize="words"
          autoFocus={!existing}
          accessibilityLabel="Name"
        />
        <TextField value={dose} onChangeText={setDose} placeholder="Dose (e.g. 2.5 mL)" accessibilityLabel="Dose" />
      </Section>

      <Section header="When">
        <Segmented
          label="When it’s given"
          value={when}
          onChange={setWhen}
          options={[
            { value: 'asNeeded', title: 'As needed' },
            { value: 'scheduled', title: 'On a schedule' },
          ]}
        />
      </Section>

      {when === 'asNeeded' ? (
        <Section footer="The least time between doses, as the label or your pediatrician says. Leave it empty for none. Sprig shows when the next dose is allowed, and can remind you.">
          <Row label="Hours between doses" last>
            <NumberInput value={gap} onChangeText={setGap} unit="h" accessibilityLabel="Least hours between doses" />
          </Row>
        </Section>
      ) : (
        <>
          <Section footer="The times it’s due each day, as the label or your pediatrician says. Sprig shows when a dose is due or late, and can remind you.">
            {times.map((m, i) => (
              <Row key={i} label={times.length > 1 ? `Dose ${i + 1}` : 'Time'}>
                <DateTimeField
                  value={today + m * 60_000}
                  onChange={(t) => setTime(i, t)}
                  min={today}
                  max={addDays(today, 1) - 1}
                  timeOnly
                />
                {times.length > 1 && (
                  <Press
                    give="fade"
                    dim={0.5}
                    onPress={() => setTimes(times.filter((_, j) => j !== i))}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${timeOfDay(m)}`}
                    hitSlop={8}
                    style={{ padding: SPACE.near }}
                  >
                    <Icon name="close" text="subheadline" color={c.secondary} />
                  </Press>
                )}
              </Row>
            ))}
            <LineButton style={{ marginTop: SPACE.inset }} onPress={() => setTimes([...times, nextTime(times)])}>
              <ButtonLabel title="Add time" glyph="plus" center />
            </LineButton>
          </Section>

          <Section
            header="For how long"
            footer={length === 'days' && course === null ? 'How many days the course lasts.' : courseNote}
          >
            <Segmented
              label="For how long"
              value={length}
              onChange={setLength}
              options={[
                { value: 'ongoing', title: 'Ongoing' },
                { value: 'days', title: 'Number of days' },
              ]}
            />
            {length === 'days' && (
              <Row label="Days" last>
                <NumberInput
                  value={days}
                  onChangeText={setDays}
                  unit="days"
                  width={110}
                  keyboardType="number-pad"
                  accessibilityLabel="How many days"
                />
              </Row>
            )}
          </Section>
        </>
      )}

      {offerReminder && (when === 'scheduled' || parseNumber(gap) !== null) && (
        <Section footer="On this phone, for every medicine. It’s the same as Medicine in Settings › Notifications.">
          <Row label="Remind me when it’s due" last>
            <MedicineReminderSwitch label="Remind me when a dose is due" />
          </Row>
        </Section>
      )}

      {existing && (
        <View style={{ paddingTop: SPACE.apart, gap: SPACE.near }}>
          <LineButton
            onPress={() => {
              Tracker.updateMedicine(existing.id, {
                finished: !existing.finished,
              });
              haptic.logged();
              router.back();
            }}
            accessibilityHint={
              existing.finished
                ? 'Puts it back on the list to give'
                : 'Takes it off the list to give. Its doses stay in History'
            }
          >
            <ButtonLabel
              title={existing.finished ? 'Give it again' : 'Finished with it'}
              glyph={existing.finished ? 'plus' : 'check'}
              center
            />
          </LineButton>
          {!existing.finished && (
            <Text variant="footnote" tone="secondary" style={{ textAlign: 'center' }}>
              Takes it off the list. Its doses stay in History.
            </Text>
          )}
        </View>
      )}
      {existing && <DeleteButton what="medicine" onDelete={() => Tracker.removeMedicine(existing.id)} />}
    </Sheet>
  );
}
