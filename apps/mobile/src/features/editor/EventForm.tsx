// Add or edit a bottle, pumping, medicine, temperature, growth, tummy time, bath, sleep, solids, potty, vaccine or something else entry. Typed
// numbers are kept as text in the display units and converted to metric on save. Port of
// EventEditor.swift and EventDraft in Events.swift.
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Press } from '../../ui/press';
import {
  contentsTitle,
  KIND_TITLES,
  methodTitle,
  HELP_TITLES,
  resettleSeconds,
  OUTCOME_TITLES,
  placeTitle,
  QUALITY_TITLES,
  REACTION_TITLES,
  SOLIDS_AMOUNT_TITLES,
  SLEEP_TYPE_TITLES,
  SYMPTOM_TITLES,
} from '../../data/describe';
import { duration, time, timeOnDay } from '../../data/format';
import { entries, entry, useEntries } from '../../data/log';
import { elapsed, eventIsRunning } from '../../data/model';
import { lastEvent, otherKey, otherNames, recentFoods, recentMedicines, splitFoods } from '../../data/queries';
import { isNight } from '../../data/sleep';
import {
  BOTTLE_CONTENTS,
  isEventKind,
  POTTY_OUTCOMES,
  SLEEP_HELPS,
  SLEEP_PLACES,
  SLEEP_QUALITIES,
  SOLIDS_AMOUNTS,
  SOLIDS_REACTIONS,
  SLEEP_TYPES,
  SYMPTOMS,
  TEMPERATURE_METHODS,
  type BottleContents,
  type EventEntry,
  type EventKind,
  type PottyOutcome,
  type SleepResettle,
  type SleepPlace,
  type SleepQuality,
  type SleepType,
  type Symptom,
  type SolidsAmount,
  type SolidsReaction,
  type TemperatureMethod,
} from '../../data/schema';
import { currentBaby } from '../../data/babies';
import { dueWellVisit } from '../../data/wellVisits';
import {
  findMedicine,
  isInUse,
  lastDoseOf,
  medicineKey,
  medicines as savedMedicines,
  medicineSummary,
  scheduleOf,
  useMedicines,
  type Medicine,
} from '../../data/medicines';
import { dueCaption, dueState, medicineGap, nextDoseAt } from '../../reminders/medicine';
import { askForReminders, syncReminders } from '../../reminders/schedule';
import { bagFromPump, useMilkBags } from '../../data/milkBags';
import { otherZone } from '../../data/zone';
import * as Tracker from '../../data/tracker';
import * as Units from '../../data/units';
import {
  DateTimeField,
  DeleteButton,
  MissingEntry,
  useAutosave,
  useInline,
  NoteField,
  NumberInput,
  numberText,
  parseNumber,
  Row,
  Section,
  Sheet,
  TextField,
  Toggle,
} from './Form';
import { ButtonLabel, Choices, Hairline, LineButton, ManyChoices, Segmented, useNow } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { Icon, solid, switchColors, Text, usePalette, SPACE } from '../../ui/theme';

const MIN = 60_000;
const timed = (k: EventKind) => k === 'pump' || k === 'tummyTime' || k === 'sleep';
/** The longest a timed entry can be set to by moving its start: a night's sleep runs long. */
const maxHours = (k: EventKind) => (k === 'sleep' ? 16 : 6);

type Draft = {
  at: number;
  /** Length in seconds; 0 means "not timed" (bottles only). */
  seconds: number;
  note: string;
  contents: BottleContents;
  name: string;
  dose: string;
  method: TemperatureMethod;
  place: SleepPlace | null;
  sleepQuality: SleepQuality | null;
  sleepType: SleepType | null;
  symptom: Symptom | null;
  foods: string;
  solidsAmount: SolidsAmount | null;
  reaction: SolidsReaction | null;
  possibleAllergy: boolean;
  pee: boolean;
  poop: boolean;
  outcome: PottyOutcome;
  prompted: boolean | null;
  /** A vaccine's lot number, as typed. */
  lot: string;
  /** Growth: measured at a well-child checkup. */
  wellVisit: boolean;
};

/** A new entry starts from the last one of its kind (same bottle size, same medicine…). */
function newDraft(
  kind: EventKind,
  last: EventEntry | undefined,
): { d: Draft; ml: number; left: number; right: number } {
  let seconds = kind === 'tummyTime' ? 5 * 60 : kind === 'pump' ? 15 * 60 : kind === 'sleep' ? 60 * 60 : 0;
  if (kind === 'sleep' && last?.durationSeconds) seconds = Math.max(5, Math.round(last.durationSeconds / 300) * 5) * 60;
  if (kind === 'pump' && last?.durationSeconds) seconds = Math.round(last.durationSeconds / 60) * 60;
  if (kind === 'tummyTime' && last?.durationSeconds) seconds = Math.max(1, Math.round(last.durationSeconds / 60)) * 60;
  const now = Date.now();
  return {
    // Logged afterwards, so a timed entry ended now and started its length ago.
    d: {
      at: timed(kind) ? now - seconds * 1000 : now,
      seconds,
      note: '',
      contents: last?.contents ?? 'breastMilk',
      name: kind === 'medicine' ? (last?.name ?? '') : '',
      dose: kind === 'medicine' ? (last?.dose ?? '') : '',
      method: last?.method ?? 'armpit',
      place: kind === 'sleep' ? (last?.place ?? null) : null,
      sleepQuality: null,
      sleepType: null,
      symptom: null,
      foods: '',
      solidsAmount: kind === 'solids' ? (last?.solidsAmount ?? null) : null,
      reaction: null,
      possibleAllergy: false,
      pee: true,
      poop: false,
      outcome: 'potty',
      prompted: kind === 'potty' ? (last?.prompted ?? null) : null,
      lot: '',
      wellVisit: false,
    },
    ml: kind === 'bottle' ? (last?.amountML ?? (Units.usesMillilitres() ? 60 : Units.ml(2))) : 0,
    left: kind === 'pump' ? (last?.leftML ?? 0) : 0,
    right: kind === 'pump' ? (last?.rightML ?? 0) : 0,
  };
}

/** Whether a well-child checkup is on To do now. */
const checkupDue = () => dueWellVisit(entries(), currentBaby().birth, Date.now()) !== null;

const volumeText = (mL: number) =>
  mL > 0 ? numberText(Units.usesMillilitres() ? Math.round(mL) : Math.round(Units.ounces(mL) * 10) / 10) : '';
const mlFrom = (text: string) => {
  const v = parseNumber(text) ?? 0;
  return Units.usesMillilitres() ? v : Units.ml(v);
};

/** A new potty entry from Today's Potty buttons: `type` pee, poop or both, `outcome` potty or accident. */
type Params = {
  id?: string;
  kind?: string;
  name?: string;
  type?: string;
  outcome?: string;
  visit?: string;
};

export function EventEditor() {
  // `name` starts a new medicine dose from the last dose of that medicine (Today's To do).
  const params = useLocalSearchParams<Params>();
  // Which entry this sheet edits is settled when it opens, so a change elsewhere can't turn it into another form.
  const [opened] = useState(() => {
    if (!params.id) return isEventKind(params.kind) ? { existing: null, kind: params.kind } : null;
    const e = entry(params.id);
    return e && isEventKind(e.kind) ? { existing: e as EventEntry, kind: e.kind } : null;
  });
  if (!opened) return <MissingEntry />;
  return <EventForm params={params} existing={opened.existing} kind={opened.kind} />;
}

export function EventForm({
  params,
  existing,
  kind,
}: {
  params: Params;
  existing: EventEntry | null;
  kind: EventKind;
}) {
  const c = usePalette();
  const inline = useInline();
  const metric = Units.usesMetric();
  const running = !!existing && eventIsRunning(existing);

  const initial = useMemo(() => {
    if (!existing) {
      const named =
        kind === 'medicine' && params.name
          ? recentMedicines(entries(), 50).find((m) => m.name.toLowerCase() === params.name!.toLowerCase())
          : undefined;
      // With medicines set up, they're the quick way; the form below starts empty for something else.
      const listed = kind === 'medicine' && !params.name && savedMedicines().some((m) => isInUse(m));
      const fresh = newDraft(kind, named ?? (listed ? undefined : lastEvent(entries(), kind)));
      if (kind === 'other' && params.name) fresh.d = { ...fresh.d, name: params.name };
      if (kind === 'potty') {
        const type = params.type === 'pee' || params.type === 'poop' || params.type === 'both' ? params.type : null;
        if (type) fresh.d = { ...fresh.d, pee: type !== 'poop', poop: type !== 'pee' };
        if (params.outcome === 'potty' || params.outcome === 'accident')
          fresh.d = { ...fresh.d, outcome: params.outcome };
      }
      // A measurement starts as a well visit from To do's Log visit, or while a checkup is due.
      if (kind === 'growth') fresh.d = { ...fresh.d, wellVisit: params.visit === '1' || checkupDue() };
      return fresh;
    }
    // A running timer opens at its length so far; saving stops it.
    const seconds = running ? Math.max(60, elapsed(existing)) : (existing.durationSeconds ?? 0);
    return {
      d: {
        at: existing.at,
        seconds,
        note: existing.note,
        contents: existing.contents ?? 'breastMilk',
        name: existing.name,
        dose: existing.dose,
        method: existing.method ?? 'armpit',
        place: existing.place,
        sleepQuality: existing.sleepQuality,
        sleepType: existing.sleepType,
        symptom: existing.symptom,
        foods: existing.foods,
        solidsAmount: existing.solidsAmount,
        reaction: existing.reaction,
        possibleAllergy: existing.possibleAllergy ?? false,
        pee: existing.pee,
        poop: existing.poop,
        outcome: existing.outcome ?? 'potty',
        prompted: existing.prompted,
        lot: existing.lot ?? '',
        wellVisit: existing.wellVisit ?? false,
      },
      ml: existing.amountML ?? 0,
      left: existing.leftML ?? 0,
      right: existing.rightML ?? 0,
    };
  }, [existing, kind, running, params.name, params.type, params.outcome, params.visit]);

  const now = useNow(30_000);
  const [d, setD] = useState<Draft>(initial.d);
  // A new medicine's name: added to the household's medicines on save (unless turned off), with its hours.
  const [keep, setKeep] = useState(true);
  // Pumping: put what was pumped in the freezer stash as a bag, on save. Once per pump entry.
  const bags = useMilkBags();
  const frozen = existing ? bagFromPump(bags, existing.id) : undefined;
  const [freeze, setFreeze] = useState(false);
  const [newGap, setNewGap] = useState('');
  const saved = useMedicines();
  const set = (change: Partial<Draft>) => setD((x) => ({ ...x, ...change }));
  const [amount, setAmount] = useState(volumeText(initial.ml));
  const [left, setLeft] = useState(volumeText(initial.left));
  const [right, setRight] = useState(volumeText(initial.right));
  const [temp, setTemp] = useState(() =>
    existing?.temperatureC != null ? numberText(Units.shownTemperature(existing.temperatureC)) : '',
  );
  const [weight, setWeight] = useState(() => {
    const kg = existing?.weightKG;
    if (kg == null) return { a: '', oz: '' };
    if (metric) return { a: numberText(kg), oz: '' };
    const oz = Units.pounds(kg) * 16;
    return { a: String(Math.floor(oz / 16)), oz: numberText(oz % 16) };
  });
  const [lengthText, setLength] = useState(() =>
    existing?.lengthCM != null ? numberText(metric ? existing.lengthCM : Units.inches(existing.lengthCM)) : '',
  );
  const [head, setHead] = useState(() =>
    existing?.headCM != null ? numberText(metric ? existing.headCM : Units.inches(existing.headCM)) : '',
  );

  // Text to metric. A value whose text wasn't touched keeps its exact stored value, so saving a
  // note never rounds an amount through the display units.
  const [shown] = useState(() => ({ amount, left, right, temp, weight, lengthText, head }));
  const amountML = amount === shown.amount ? initial.ml : mlFrom(amount);
  const leftML = left === shown.left ? initial.left : mlFrom(left);
  const rightML = right === shown.right ? initial.right : mlFrom(right);
  const temperatureC = (() => {
    if (temp === shown.temp && existing) return existing.temperatureC;
    const v = parseNumber(temp);
    return v === null ? null : Units.storedTemperature(v);
  })();
  const decimalPounds = !metric && /[.,]/.test(weight.a);
  const weightKG = (() => {
    if (weight.a === shown.weight.a && weight.oz === shown.weight.oz && existing) return existing.weightKG;
    if (metric) return parseNumber(weight.a);
    const lb = parseNumber(weight.a);
    // Pounds with a decimal ("12.4", as a home scale shows) is the whole weight: the ounces box steps aside.
    const oz = decimalPounds ? null : parseNumber(weight.oz);
    return lb === null && oz === null ? null : Units.kgFromPounds((lb ?? 0) + (oz ?? 0) / 16);
  })();
  // Under Weight, in US units, the weight read back the other way, so either way of typing it is plain to see: pounds
  // with a decimal (as a home scale shows) come back as pounds and ounces, pounds and ounces as decimal pounds. Until
  // there are ounces or a decimal, it says a decimal is fine.
  const typedOz = parseNumber(weight.oz);
  const weightEcho = metric
    ? undefined
    : weightKG !== null && (decimalPounds || (typedOz ?? 0) >= 16)
      ? `That's ${Units.weight(weightKG)}`
      : weightKG !== null && typedOz
        ? `That's ${numberText(Units.pounds(weightKG))} lb`
        : 'Or decimal pounds: 8.4';
  const toCM = (t: string, was: string, stored: number | null | undefined) => {
    if (t === was && existing) return stored ?? null;
    const v = parseNumber(t);
    return v === null ? null : metric ? v : Units.cmFromInches(v);
  };
  const lengthCM = toCM(lengthText, shown.lengthText, existing?.lengthCM);
  const headCM = toCM(head, shown.head, existing?.headCM);

  /** A sleep or tummy time still going stays going: saving changes it without ending it (Woke up on Today does). */
  const still = running && (kind === 'sleep' || kind === 'tummyTime');
  /** Pumping and tummy time always have an end; a bottle only once it's timed. */
  const hasEnd = !still && (timed(kind) || (kind === 'bottle' && d.seconds > 0));
  const end = d.at + d.seconds * 1000;

  /** Moving the start keeps the end where it was. A move that would leave no length or more than
   * 6 hours keeps the length instead. */
  function setStart(t: number) {
    const len = (end - t) / 1000;
    if (hasEnd && len >= 60 && len <= maxHours(kind) * 3600) set({ at: t, seconds: len });
    else set({ at: t });
  }

  /** Setting the end changes the length, never the start; a timed entry keeps at least a minute
   * (pumping can be zero). */
  const setEnd = (t: number) => set({ seconds: Math.max(kind === 'pump' ? 0 : 60, Math.round((t - d.at) / MIN) * 60) });

  const canSave = (() => {
    switch (kind) {
      case 'bottle':
        return amountML > 0;
      case 'pump':
        return leftML + rightML > 0;
      case 'medicine':
        return d.name.trim().length > 0;
      case 'temperature':
        return temperatureC !== null && temperatureC > 30 && temperatureC < 45;
      case 'growth':
        // A well visit counts even with nothing measured: it's the visit that's logged.
        return weightKG !== null || lengthCM !== null || headCM !== null || d.wellVisit;
      case 'tummyTime':
        return d.seconds > 0;
      case 'bath':
        return true;
      case 'sleep':
        return d.seconds > 0;
      case 'solids':
        return d.foods.trim().length > 0;
      case 'potty':
        // An accident is always something; a try in the potty can come to nothing.
        return d.outcome === 'potty' || d.pee || d.poop;
      case 'vaccine':
      case 'other':
        return d.name.trim().length > 0;
      case 'symptom':
        return d.symptom !== null;
    }
  })();

  function save() {
    const base = existing ?? Tracker.blankEvent(kind, d.at);
    if (kind === 'pump' && freeze && !frozen && leftML + rightML > 0) Tracker.addBag(leftML + rightML, d.at, base.id);
    // Clear fields that belong to other kinds, so an edit never leaves stray values.
    Tracker.saveEvent({
      ...base,
      at: d.at,
      note: d.note,
      amountML: kind === 'bottle' ? amountML : null,
      contents: kind === 'bottle' ? d.contents : null,
      leftML: kind === 'pump' ? leftML : null,
      rightML: kind === 'pump' ? rightML : null,
      // A bottle's length is optional: zero means it wasn't timed.
      durationSeconds: still ? null : timed(kind) ? d.seconds : kind === 'bottle' && d.seconds > 0 ? d.seconds : null,
      name: kind === 'medicine' || kind === 'vaccine' || kind === 'other' ? d.name.trim() : '',
      dose: kind === 'medicine' ? d.dose.trim() : '',
      temperatureC: kind === 'temperature' ? temperatureC : null,
      method: kind === 'temperature' ? d.method : null,
      weightKG: kind === 'growth' ? weightKG : null,
      lengthCM: kind === 'growth' ? lengthCM : null,
      headCM: kind === 'growth' ? headCM : null,
      wellVisit: kind === 'growth' && d.wellVisit ? true : null,
      place: kind === 'sleep' ? d.place : null,
      sleepQuality: kind === 'sleep' ? d.sleepQuality : null,
      sleepType: kind === 'sleep' ? d.sleepType : null,
      symptom: kind === 'symptom' ? d.symptom : null,
      foods: kind === 'solids' ? splitFoods(d.foods).join(', ') : '',
      solidsAmount: kind === 'solids' ? d.solidsAmount : null,
      reaction: kind === 'solids' ? d.reaction : null,
      possibleAllergy: kind === 'solids' ? d.possibleAllergy : null,
      pee: kind === 'potty' ? d.pee : false,
      poop: kind === 'potty' ? d.poop : false,
      outcome: kind === 'potty' ? d.outcome : null,
      prompted: kind === 'potty' ? d.prompted : null,
      lot: kind === 'vaccine' && d.lot.trim() ? d.lot.trim() : null,
    });
    if (kind === 'medicine' && !existing && keep && !findMedicine(d.name))
      Tracker.addMedicine({ name: d.name, dose: d.dose, gapHours: parseNumber(newGap) });
    // Inline, each change is kept as it's made, with nothing to close.
    if (inline) return;
    haptic.logged();
    router.back();
  }
  useAutosave({ d, amount, left, right, temp, weight, lengthText, head, freeze }, save, canSave);

  const title = !existing
    ? kind === 'other' && params.name
      ? params.name
      : `Add ${KIND_TITLES[kind].toLowerCase()}`
    : running && kind === 'bottle'
      ? 'Finish bottle'
      : running && kind === 'pump'
        ? 'Finish pumping'
        : `Edit ${KIND_TITLES[kind].toLowerCase()}`;
  const savedMedicine = kind === 'medicine' ? findMedicine(d.name) : undefined;
  const inUse = kind === 'medicine' && !existing && !params.name ? saved.filter((m) => isInUse(m, now)) : [];
  // Recent doses as chips, but not the medicines already listed above.
  const medicines =
    kind === 'medicine'
      ? recentMedicines(entries()).filter((m) => !inUse.some((u) => medicineKey(u.name) === medicineKey(m.name)))
      : [];
  const foods = kind === 'solids' ? recentFoods(entries()) : [];
  // Names given before, to pick instead of typing; the one typed now isn't offered again.
  const names = kind === 'other' ? otherNames(entries(), 8).filter((n) => otherKey(n) !== otherKey(d.name)) : [];
  const chosenFoods = new Set(splitFoods(d.foods).map((f) => f.toLowerCase()));
  const toggleFood = (food: string) => {
    const list = splitFoods(d.foods);
    const on = chosenFoods.has(food.toLowerCase());
    set({
      foods: (on ? list.filter((f) => f.toLowerCase() !== food.toLowerCase()) : [...list, food]).join(', '),
    });
  };
  const gap = kind === 'medicine' ? medicineGap(d.name) : null;
  const nextDose = kind === 'medicine' && !existing ? nextDoseAt(entries(), d.name) : null;

  return (
    <Sheet zone={existing ? otherZone(existing) : null} title={title} onSave={save} canSave={canSave}>
      {inUse.length > 0 && <GiveNow medicines={inUse} now={now} />}
      <Section
        header={inUse.length > 0 ? 'Something else' : undefined}
        footer={
          still ? (
            kind === 'sleep' ? (
              'Still asleep. Woke up on Today ends it.'
            ) : (
              'Still going. Stop on Today ends it.'
            )
          ) : running ? (
            'The timer is running. Saving stops it at the end time.'
          ) : kind === 'pump' && !existing ? (
            <LineButton
              look={{ kind: 'tinted', colors: [c.heather] }}
              onPress={() => {
                // Close first: the sheet redrawn as a running pump held it up for seconds.
                router.back();
                haptic.logged();
                Tracker.startTimer('pump');
              }}
              accessibilityHint="Starts timing now. Done on Today asks how much."
            >
              <ButtonLabel title="Start pumping timer" glyph="pump" center />
            </LineButton>
          ) : kind === 'bottle' && !existing ? (
            <LineButton
              look={{ kind: 'tinted', colors: [c.heather] }}
              onPress={() => {
                Tracker.startBottle(d.contents);
                haptic.logged();
                router.back();
                // The bottle reminds at its use-by: the first one asks to allow notifications (only once).
                askForReminders()
                  .then((ok) => (ok ? syncReminders(entries()) : undefined))
                  .catch(() => undefined);
              }}
              accessibilityHint={`Starts timing now, with a reminder at its use-by (${d.contents === 'breastMilk' ? '2 hours' : '1 hour'}). Set the amount when it's done.`}
            >
              <ButtonLabel title="Start bottle timer" glyph="feed" center />
            </LineButton>
          ) : undefined
        }
      >
        {kind === 'bottle' && (
          <View style={{ paddingVertical: SPACE.inset }}>
            <Segmented
              label="Contents"
              value={d.contents}
              onChange={(contents) => set({ contents })}
              options={BOTTLE_CONTENTS.map((b) => ({
                value: b,
                title: contentsTitle(b),
              }))}
            />
          </View>
        )}
        <Row
          label={hasEnd || still ? 'Started' : kind === 'vaccine' ? 'Given' : 'Time'}
          last={!hasEnd && kind !== 'bottle'}
        >
          <DateTimeField value={d.at} max={still ? now : undefined} onChange={setStart} />
        </Row>
        {hasEnd ? (
          <Row label="Ended" sub={duration(d.seconds)} last>
            <DateTimeField timeOnly value={end} min={d.at} max={Math.max(d.at, now)} onChange={setEnd} />
          </Row>
        ) : null}
        {kind === 'bottle' && !running && (
          <LineButton
            compact
            style={{ alignSelf: 'flex-start', marginTop: SPACE.inset }}
            onPress={() => {
              if (hasEnd) return set({ seconds: 0 });
              // Times a bottle logged afterwards: it ended now, or 15 minutes after a start set earlier.
              const at = now - d.at < 5 * MIN ? now - 15 * MIN : d.at;
              set({
                at,
                seconds: Math.max(60, (Math.min(at + 15 * MIN, now) - at) / 1000),
              });
            }}
          >
            <ButtonLabel title={hasEnd ? 'Remove end time' : 'Add end time'} glyph={hasEnd ? 'close' : 'clock'} />
          </LineButton>
        )}
      </Section>

      {kind === 'bottle' && (
        <Section header="Amount">
          <Row label="Fed" last>
            <NumberInput
              value={amount}
              onChangeText={setAmount}
              unit={Units.volumeUnit()}
              autoFocus={running}
              accessibilityLabel="Amount fed"
            />
          </Row>
        </Section>
      )}

      {kind === 'pump' && (
        <Section header="Amount">
          <Row label="Left">
            <NumberInput value={left} onChangeText={setLeft} unit={Units.volumeUnit()} accessibilityLabel="Left" />
          </Row>
          <Row label="Right">
            <NumberInput value={right} onChangeText={setRight} unit={Units.volumeUnit()} accessibilityLabel="Right" />
          </Row>
          <Row label="Total" last>
            <Text variant={inline ? 'subheadline' : 'body'} figures tone="secondary">
              {Units.volume(leftML + rightML)}
            </Text>
          </Row>
        </Section>
      )}

      {kind === 'pump' &&
        (frozen ? (
          <Section footer={`In the freezer stash as a bag of ${Units.volume(frozen.amountML)}.`}>{null}</Section>
        ) : (
          <Section
            footer={
              freeze
                ? `A bag of ${Units.volume(leftML + rightML)} goes in the freezer stash, oldest used first.`
                : undefined
            }
          >
            <Row label="Into the freezer" last>
              <Toggle
                accessibilityLabel="Put it in the freezer stash"
                value={freeze}
                onValueChange={setFreeze}
                disabled={leftML + rightML <= 0}
                {...switchColors(c, freeze)}
              />
            </Row>
          </Section>
        ))}

      {kind === 'medicine' && (
        <Section
          footer={
            medicines.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACE.near }}>
                {medicines.map((m) => (
                  <LineButton key={m.id} compact onPress={() => set({ name: m.name, dose: m.dose })}>
                    <Text variant="footnote" weight={500}>
                      {m.dose ? `${m.name} · ${m.dose}` : m.name}
                    </Text>
                  </LineButton>
                ))}
              </ScrollView>
            ) : undefined
          }
        >
          <TextField
            value={d.name}
            onChangeText={(name) => set({ name })}
            placeholder="Name"
            autoCapitalize="words"
            autoFocus={!existing && !d.name && inUse.length === 0}
            accessibilityLabel="Name"
          />
          <TextField
            value={d.dose}
            onChangeText={(dose) => set({ dose })}
            placeholder="Dose (e.g. 2.5 mL)"
            accessibilityLabel="Dose"
          />
        </Section>
      )}

      {kind === 'medicine' && d.name.trim() !== '' && !savedMedicine && !existing && (
        <Section footer="Set up once, it's one tap to give next time, from the top of this sheet. Change it in Medicines, in the menu.">
          <Row label="Add to your medicines" last={!keep}>
            <Toggle
              accessibilityLabel="Add to your medicines"
              value={keep}
              onValueChange={setKeep}
              {...switchColors(c, keep)}
            />
          </Row>
          {keep && (
            <Row label="Hours between doses" last>
              <NumberInput
                value={newGap}
                onChangeText={setNewGap}
                unit="h"
                accessibilityLabel="Least hours between doses"
              />
            </Row>
          )}
        </Section>
      )}

      {kind === 'medicine' && savedMedicine && scheduleOf(savedMedicine) && (
        <Section footer="Change its times in Medicines, in the menu.">
          <Row label="On a schedule" sub={medicineSummary(savedMedicine)} last />
        </Section>
      )}

      {kind === 'medicine' && savedMedicine && !scheduleOf(savedMedicine) && (
        <Section
          footer={
            nextDose !== null && nextDose > now ? (
              <View style={{ flexDirection: 'row', gap: SPACE.part, alignItems: 'center' }}>
                <Icon name="warning" text="footnote" color={c.ink} />
                <Text variant="footnote" color={c.ink}>
                  The last dose was less than {gap} h ago. Next dose allowed at {timeOnDay(nextDose, now)}.
                </Text>
              </View>
            ) : (
              'The least time between doses, as the label or your pediatrician says. Sprig shows when the next dose is allowed, and can remind you.'
            )
          }
        >
          <MedicineGapRow key={savedMedicine.id} medicine={savedMedicine} />
        </Section>
      )}

      {kind === 'other' && (
        <Section
          footer={
            names.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACE.near }}>
                {names.map((n) => (
                  <LineButton key={n} compact onPress={() => set({ name: n })} accessibilityLabel={`Pick ${n}`}>
                    <Text variant="footnote" weight={500}>
                      {n}
                    </Text>
                  </LineButton>
                ))}
              </ScrollView>
            ) : (
              'Nails, sunscreen, reading: anything Sprig has no place for.'
            )
          }
        >
          <TextField
            value={d.name}
            onChangeText={(name) => set({ name })}
            placeholder="What was it"
            autoCapitalize="sentences"
            autoFocus={!existing && !d.name}
            accessibilityLabel="What was it"
          />
        </Section>
      )}

      {kind === 'vaccine' && (
        <Section footer="As it’s written on the vaccine record.">
          <TextField
            value={d.name}
            onChangeText={(name) => set({ name })}
            placeholder="Vaccine (e.g. DTaP)"
            autoCapitalize="words"
            autoFocus={!existing}
            accessibilityLabel="Vaccine"
          />
          <TextField
            value={d.lot}
            onChangeText={(lot) => set({ lot })}
            placeholder="Lot number"
            autoCapitalize="characters"
            autoCorrect={false}
            accessibilityLabel="Lot number"
          />
        </Section>
      )}

      {kind === 'temperature' && (
        <Section
          footer={
            temperatureC !== null && temperatureC >= 38 ? (
              <View style={{ flexDirection: 'row', gap: SPACE.part, alignItems: 'center' }}>
                <Icon name="warning" text="footnote" color={c.ink} />
                <Text variant="footnote" color={c.ink}>
                  Fever: {Units.temperature(38)} or higher
                </Text>
              </View>
            ) : undefined
          }
        >
          <Row label="Reading">
            <NumberInput
              value={temp}
              onChangeText={setTemp}
              unit={Units.temperatureUnit()}
              autoFocus={!existing}
              accessibilityLabel="Reading"
            />
          </Row>
          <View style={{ paddingVertical: SPACE.inset }}>
            <Segmented
              label="Taken"
              value={d.method}
              onChange={(method) => set({ method })}
              options={TEMPERATURE_METHODS.map((m) => ({
                value: m,
                title: methodTitle(m),
              }))}
            />
          </View>
        </Section>
      )}

      {kind === 'growth' && (
        <Section
          footer={
            d.wellVisit
              ? 'Fill in whatever was measured. A well visit takes its checkup off To do.'
              : 'Fill in whatever was measured.'
          }
        >
          <Row label="Weight" sub={weightEcho}>
            {metric ? (
              <NumberInput
                value={weight.a}
                onChangeText={(a) => setWeight({ ...weight, a })}
                unit="kg"
                autoFocus={!existing}
                accessibilityLabel="Weight in kilograms"
              />
            ) : (
              <View style={{ flexDirection: 'row', gap: SPACE.near }}>
                <NumberInput
                  width={56}
                  value={weight.a}
                  onChangeText={(a) => setWeight({ ...weight, a })}
                  unit="lb"
                  autoFocus={!existing}
                  accessibilityLabel="Pounds"
                  accessibilityHint="Whole pounds, with ounces next to it, or pounds with a decimal, as a scale shows"
                />
                {!decimalPounds && (
                  <NumberInput
                    width={56}
                    value={weight.oz}
                    onChangeText={(oz) => setWeight({ ...weight, oz })}
                    unit="oz"
                    accessibilityLabel="Ounces"
                  />
                )}
              </View>
            )}
          </Row>
          <Row label="Length">
            <NumberInput
              value={lengthText}
              onChangeText={setLength}
              unit={Units.lengthUnit()}
              accessibilityLabel="Length"
            />
          </Row>
          <Row label="Head">
            <NumberInput value={head} onChangeText={setHead} unit={Units.lengthUnit()} accessibilityLabel="Head" />
          </Row>
          <Row label="Well visit" last>
            <Toggle
              accessibilityLabel="Well visit"
              accessibilityHint="Measured at a well-child checkup"
              value={d.wellVisit}
              onValueChange={(wellVisit) => set({ wellVisit })}
              {...switchColors(c, d.wellVisit)}
            />
          </Row>
        </Section>
      )}

      {kind === 'sleep' && existing && <Resettles id={existing.id} from={d.at} to={still ? now : end} />}

      {kind === 'sleep' && (
        <SleepDetails
          live={still}
          place={d.place}
          quality={d.sleepQuality}
          onPlace={(place) => set({ place })}
          onQuality={(sleepQuality) => set({ sleepQuality })}
        />
      )}

      {kind === 'sleep' && (
        <Section
          header="Nap or night"
          footer={
            d.sleepType === null
              ? `Not picked, it goes by when it started: ${isNight(d.at) ? 'night' : 'a nap'}.`
              : 'History counts it as you picked.'
          }
        >
          <View style={{ paddingVertical: SPACE.inset }}>
            <Choices
              label="Nap or night"
              optional
              value={d.sleepType}
              onChange={(sleepType) => set({ sleepType })}
              options={SLEEP_TYPES.map((t) => ({ value: t, title: SLEEP_TYPE_TITLES[t] }))}
            />
          </View>
        </Section>
      )}

      {kind === 'symptom' && (
        <Section header="What you noticed" footer="Anything else goes in Something else, or the note.">
          <View style={{ paddingVertical: SPACE.inset }}>
            <Choices
              label="What you noticed"
              value={d.symptom}
              onChange={(symptom) => set({ symptom })}
              options={SYMPTOMS.map((s) => ({ value: s, title: SYMPTOM_TITLES[s] }))}
            />
          </View>
        </Section>
      )}

      {kind === 'solids' && (
        <>
          <Section
            footer={
              foods.length ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: SPACE.near }}
                >
                  {foods.map((f) => {
                    const on = chosenFoods.has(f.toLowerCase());
                    return (
                      <LineButton
                        key={f}
                        compact
                        look={on ? { kind: 'solid', color: c.ink } : undefined}
                        onPress={() => toggleFood(f)}
                        accessibilityState={{ selected: on }}
                      >
                        <Text variant="footnote" weight={500} color={on ? solid(c, c.ink).ink : c.ink}>
                          {f}
                        </Text>
                      </LineButton>
                    );
                  })}
                </ScrollView>
              ) : (
                'Separate foods with commas.'
              )
            }
          >
            <TextField
              value={d.foods}
              onChangeText={(text) => set({ foods: text })}
              placeholder="Foods (e.g. avocado, banana)"
              autoCapitalize="sentences"
              autoFocus={!existing && foods.length === 0}
              accessibilityLabel="Foods"
            />
          </Section>
          <Section header="How it went">
            <View style={{ paddingVertical: SPACE.inset, gap: SPACE.near }}>
              <Segmented<SolidsAmount>
                label="How much"
                value={d.solidsAmount}
                onChange={(solidsAmount) =>
                  set({
                    solidsAmount: solidsAmount === d.solidsAmount ? null : solidsAmount,
                  })
                }
                options={SOLIDS_AMOUNTS.map((a) => ({
                  value: a,
                  title: SOLIDS_AMOUNT_TITLES[a],
                }))}
              />
              <Segmented<SolidsReaction>
                label="Reaction"
                value={d.reaction}
                onChange={(reaction) => set({ reaction: reaction === d.reaction ? null : reaction })}
                options={SOLIDS_REACTIONS.map((r) => ({
                  value: r,
                  title: REACTION_TITLES[r],
                }))}
              />
            </View>
            <Row label="Possible allergic reaction" last>
              <Toggle
                accessibilityLabel="Possible allergic reaction"
                value={d.possibleAllergy}
                onValueChange={(possibleAllergy) => set({ possibleAllergy })}
                {...switchColors(c, d.possibleAllergy)}
              />
            </Row>
          </Section>
        </>
      )}

      {kind === 'potty' && (
        <Section header="What happened">
          <View style={{ paddingVertical: SPACE.inset, gap: SPACE.near }}>
            <Segmented<PottyOutcome>
              label="Where"
              value={d.outcome}
              onChange={(outcome) => set({ outcome })}
              options={POTTY_OUTCOMES.map((o) => ({
                value: o,
                title: OUTCOME_TITLES[o],
              }))}
            />
            <View style={{ flexDirection: 'row', gap: SPACE.near }}>
              {(['pee', 'poop'] as const).map((k) => {
                const on = d[k];
                const color = k === 'pee' ? c.rain : c.bark;
                return (
                  <LineButton
                    key={k}
                    look={on ? { kind: 'tinted', colors: [color] } : { kind: 'line' }}
                    style={{ flex: 1, alignItems: 'center' }}
                    onPress={() => set({ [k]: !on })}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: SPACE.near,
                      }}
                    >
                      <Icon name={k} text="subheadline" color={color} filled={on} />
                      <Text variant="subheadline" weight={on ? 600 : 400}>
                        {k === 'pee' ? 'Pee' : 'Poop'}
                      </Text>
                    </View>
                  </LineButton>
                );
              })}
            </View>
            <Segmented<'prompted' | 'asked'>
              label="Who started it"
              value={d.prompted === null ? null : d.prompted ? 'prompted' : 'asked'}
              onChange={(v) => {
                const prompted = v === 'prompted';
                set({ prompted: d.prompted === prompted ? null : prompted });
              }}
              options={[
                { value: 'prompted', title: 'We prompted' },
                { value: 'asked', title: 'Asked to go' },
              ]}
            />
          </View>
        </Section>
      )}

      <NoteField value={d.note} onChange={(note) => set({ note })} />
      {existing && (
        <DeleteButton
          what={kind === 'other' ? 'entry' : KIND_TITLES[kind].toLowerCase()}
          onDelete={() => Tracker.remove(existing.id)}
        />
      )}
    </Sheet>
  );
}

/** The least hours between two doses of this medicine: the household's, changed for both phones as it's typed. */
function MedicineGapRow({ medicine }: { medicine: Medicine }) {
  const [text, setText] = useState(medicine.gapHours ? numberText(medicine.gapHours) : '');
  return (
    <Row label="Hours between doses" last>
      <NumberInput
        value={text}
        onChangeText={(t) => {
          setText(t);
          Tracker.updateMedicine(medicine.id, { gapHours: parseNumber(t) });
        }}
        unit="h"
        accessibilityLabel="Least hours between doses"
      />
    </Row>
  );
}

/**
 * The household's medicines in use, each one tap to give now with its usual dose. One given sooner than its hours
 * between doses asks first. Another time or dose is Something else, below.
 */
function GiveNow({ medicines, now }: { medicines: Medicine[]; now: number }) {
  const c = usePalette();
  const log = entries();
  const give = (m: Medicine) => {
    Tracker.giveDose(m);
    haptic.logged();
    router.back();
  };
  return (
    <Section header="Give now" footer="Logs the usual dose now. For another time or dose, use Something else.">
      {medicines.map((m, i) => {
        const last = lastDoseOf(log, m.name);
        const allowedAt = nextDoseAt(log, m.name);
        const early = last !== undefined && allowedAt !== null && allowedAt > now;
        // On a schedule: where it stands ("Due now · day 2 of 10"); its latest due time's dose already given asks first.
        const due = dueState(log, m, now);
        const twice = due?.kind === 'given' ? due : null;
        const caption = early
          ? `Next dose allowed at ${timeOnDay(allowedAt, now)}`
          : due
            ? [m.dose, dueCaption(due, now)].filter(Boolean).join(' · ')
            : [m.dose, last ? `last ${timeOnDay(last.at, now)}` : ''].filter(Boolean).join(' · ');
        return (
          <View key={m.id}>
            {i > 0 && <Hairline />}
            <Press
              give="fade"
              onPress={() => {
                if (twice)
                  return Alert.alert(
                    `Give ${m.name} again?`,
                    `It was given at ${timeOnDay(twice.at, now)}.${twice.next !== null ? ` The next dose is due ${timeOnDay(twice.next, now)}.` : ''}`,
                    [
                      { text: 'Give now', onPress: () => give(m) },
                      { text: 'Cancel', style: 'cancel' },
                    ],
                  );
                if (!early) return give(m);
                Alert.alert(
                  `Give ${m.name} now?`,
                  `The last dose was at ${time(last.at)}. With ${m.gapHours} h between doses, the next is allowed at ${timeOnDay(allowedAt, now)}.`,
                  [
                    { text: 'Give now', onPress: () => give(m) },
                    { text: 'Cancel', style: 'cancel' },
                  ],
                );
              }}
              onLongPress={() => router.push({ pathname: '/medicine', params: { id: m.id } })}
              accessibilityRole="button"
              accessibilityLabel={[`Give ${m.name}`, caption].filter(Boolean).join(', ')}
              accessibilityHint="Logs a dose now. Touch and hold to change the medicine"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.inset,
                minHeight: 56,
                paddingVertical: SPACE.near,
              }}
            >
              <Icon name="medicine" role="lead" color={c.ink} />
              <View style={{ flex: 1, gap: SPACE.part }}>
                <Text variant="body" weight={600} color={c.ink} numberOfLines={1}>
                  {m.name}
                </Text>
                {caption !== '' && (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: SPACE.part,
                    }}
                  >
                    {(early || (due?.kind === 'due' && due.late)) && (
                      <Icon name="warning" text="footnote" color={c.ink} />
                    )}
                    <Text variant="footnote" tone={early ? 'ink' : 'secondary'} figures numberOfLines={1}>
                      {caption}
                    </Text>
                  </View>
                )}
              </View>
              <Text variant="subheadline" weight={600} color={c.ink}>
                Give
              </Text>
            </Press>
          </View>
        );
      })}
    </Section>
  );
}

/**
 * Each time the baby stirred during the sleep and was settled back down: its times and what helped. Saved as it's
 * changed, as Today's panel does, so one a partner logs meanwhile is kept. A new one is the sleep's last 10 minutes;
 * move it from there.
 */
function Resettles({ id, from, to }: { id: string; from: number; to: number }) {
  const c = usePalette();
  const log = useEntries();
  const sleep = log.find((e) => e.id === id);
  const resettles = sleep && sleep.kind === 'sleep' ? sleep.resettles : [];
  const set = (next: SleepResettle[]) => Tracker.setResettles(id, next);
  const change = (i: number, r: SleepResettle) => set(resettles.map((x, j) => (j === i ? r : x)));
  return (
    <Section
      header="During this sleep"
      footer={
        <LineButton
          compact
          style={{ alignSelf: 'flex-start' }}
          onPress={() => {
            const end = Math.max(from, to);
            set([...resettles, { start: Math.max(from, end - 10 * MIN), end, helped: [] }]);
            haptic.select();
          }}
          accessibilityHint="Adds the sleep's last 10 minutes. Move it from there"
        >
          <ButtonLabel title="Resettled" glyph="plus" />
        </LineButton>
      }
    >
      {resettles.length === 0 ? (
        <Row label="Nothing yet" last>
          {null}
        </Row>
      ) : (
        resettles.map((r, i) => (
          <View key={`${r.start}-${i}`}>
            <Row label="Resettled" sub={r.end === null ? undefined : duration(resettleSeconds(r))} last>
              <DateTimeField
                timeOnly
                value={r.start}
                min={from}
                max={r.end ?? to}
                onChange={(start) => change(i, { ...r, start: Math.min(start, r.end ?? start) })}
              />
              {r.end !== null && (
                <DateTimeField
                  timeOnly
                  value={r.end}
                  min={r.start}
                  max={Math.max(r.start, to)}
                  onChange={(end) => change(i, { ...r, end: Math.max(end, r.start) })}
                />
              )}
              <Press
                onPress={() => {
                  set(resettles.filter((_, j) => j !== i));
                  haptic.undo();
                }}
                accessibilityRole="button"
                accessibilityLabel={`Remove the resettle at ${time(r.start)}`}
                hitSlop={SPACE.near}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.wash,
                }}
              >
                <Icon name="close" text="footnote" color={c.secondary} />
              </Press>
            </Row>
            <View style={{ paddingBottom: SPACE.inset }}>
              <ManyChoices
                label="What helped"
                value={r.helped}
                onChange={(helped) => {
                  change(i, { ...r, helped });
                  haptic.select();
                }}
                options={SLEEP_HELPS.map((h) => ({ value: h, title: HELP_TITLES[h] }))}
              />
            </View>
            {i < resettles.length - 1 && <Hairline />}
          </View>
        ))
      )}
    </Section>
  );
}

/** How a sleep went and where, as Today's running card asks it. While it still runs (`live`) it asks how it's going. */
function SleepDetails({
  place,
  quality,
  onPlace,
  onQuality,
  live,
}: {
  live?: boolean;
  place: SleepPlace | null;
  quality: SleepQuality | null;
  onPlace: (p: SleepPlace | null) => void;
  onQuality: (q: SleepQuality | null) => void;
}) {
  const how = live ? 'How it’s going' : 'How it went';
  return (
    <>
      <Section header={how}>
        <View style={{ paddingVertical: SPACE.inset }}>
          <Choices
            label={how}
            optional
            value={quality}
            onChange={onQuality}
            options={SLEEP_QUALITIES.map((q) => ({
              value: q,
              title: live && q === 'wokeOften' ? 'Waking a lot' : QUALITY_TITLES[q],
            }))}
          />
        </View>
      </Section>
      <Section header="Where">
        <View style={{ paddingVertical: SPACE.inset }}>
          <Choices
            label="Where"
            optional
            value={place}
            onChange={onPlace}
            options={SLEEP_PLACES.map((p) => ({ value: p, title: placeTitle(p) }))}
          />
        </View>
      </Section>
    </>
  );
}
