// Add or edit a bottle, pumping, medicine, temperature, growth, tummy time or bath entry. Typed
// numbers are kept as text in the display units and converted to metric on save. Port of
// EventEditor.swift and EventDraft in Events.swift.
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { contentsTitle, KIND_TITLES, methodTitle } from '../data/describe';
import { duration } from '../data/format';
import { entries, entry } from '../data/log';
import { elapsed, eventIsRunning } from '../data/model';
import { lastEvent, recentMedicines } from '../data/queries';
import { BOTTLE_CONTENTS, TEMPERATURE_METHODS, type BottleContents, type EventEntry, type EventKind, type TemperatureMethod } from '../data/schema';
import * as Tracker from '../data/tracker';
import * as Units from '../data/units';
import { DateTimeField, DeleteButton, NoteField, NumberInput, numberText, parseNumber, Row, Section, Sheet, TextField } from '../features/editor/Form';
import { ButtonLabel, LineButton, Segmented, success, useNow } from '../ui/components';
import { Icon, Text, usePalette } from '../ui/theme';

const MIN = 60_000;
const timed = (k: EventKind) => k === 'pump' || k === 'tummyTime';

type Draft = {
  at: number;
  /** Length in seconds; 0 means "not timed" (bottles only). */
  seconds: number;
  note: string;
  contents: BottleContents;
  name: string;
  dose: string;
  method: TemperatureMethod;
};

/** A new entry starts from the last one of its kind (same bottle size, same medicine…). */
function newDraft(kind: EventKind, last: EventEntry | undefined): { d: Draft; ml: number; left: number; right: number } {
  let seconds = kind === 'tummyTime' ? 5 * 60 : kind === 'pump' ? 15 * 60 : 0;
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
    },
    ml: kind === 'bottle' ? (last?.amountML ?? (Units.usesMetric() ? 60 : Units.ml(2))) : 0,
    left: kind === 'pump' ? (last?.leftML ?? 0) : 0,
    right: kind === 'pump' ? (last?.rightML ?? 0) : 0,
  };
}

const volumeText = (mL: number) => (mL > 0 ? numberText(Units.usesMetric() ? Math.round(mL) : Units.ounces(mL)) : '');
const mlFrom = (text: string) => {
  const v = parseNumber(text) ?? 0;
  return Units.usesMetric() ? v : Units.ml(v);
};

export default function EventEditor() {
  const c = usePalette();
  const params = useLocalSearchParams<{ id?: string; kind?: EventKind }>();
  const existing = params.id ? (entry(params.id) as EventEntry | null) : null;
  const kind: EventKind = existing?.kind ?? params.kind ?? 'bottle';
  const metric = Units.usesMetric();
  const running = !!existing && eventIsRunning(existing);

  const initial = useMemo(() => {
    if (!existing) return newDraft(kind, lastEvent(entries(), kind));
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
      },
      ml: existing.amountML ?? 0,
      left: existing.leftML ?? 0,
      right: existing.rightML ?? 0,
    };
  }, [existing, kind, running]);

  const now = useNow(30_000);
  const [d, setD] = useState<Draft>(initial.d);
  const set = (change: Partial<Draft>) => setD((x) => ({ ...x, ...change }));
  const [amount, setAmount] = useState(volumeText(initial.ml));
  const [left, setLeft] = useState(volumeText(initial.left));
  const [right, setRight] = useState(volumeText(initial.right));
  const [temp, setTemp] = useState(() =>
    existing?.temperatureC != null ? numberText(metric ? existing.temperatureC : Units.fahrenheit(existing.temperatureC)) : '',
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
    return v === null ? null : metric ? v : Units.celsius(v);
  })();
  const weightKG = (() => {
    if (weight.a === shown.weight.a && weight.oz === shown.weight.oz && existing) return existing.weightKG;
    if (metric) return parseNumber(weight.a);
    const lb = parseNumber(weight.a);
    const oz = parseNumber(weight.oz);
    return lb === null && oz === null ? null : Units.kgFromPounds((lb ?? 0) + (oz ?? 0) / 16);
  })();
  const toCM = (t: string, was: string, stored: number | null | undefined) => {
    if (t === was && existing) return stored ?? null;
    const v = parseNumber(t);
    return v === null ? null : metric ? v : Units.cmFromInches(v);
  };
  const lengthCM = toCM(lengthText, shown.lengthText, existing?.lengthCM);
  const headCM = toCM(head, shown.head, existing?.headCM);

  /** Pumping and tummy time always have an end; a bottle only once it's timed. */
  const hasEnd = timed(kind) || (kind === 'bottle' && d.seconds > 0);
  const end = d.at + d.seconds * 1000;

  /** Moving the start keeps the end where it was. A move that would leave no length or more than
   * 6 hours keeps the length instead. */
  function setStart(t: number) {
    const len = (end - t) / 1000;
    if (hasEnd && len >= 60 && len <= 6 * 3600) set({ at: t, seconds: len });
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
        return weightKG !== null || lengthCM !== null || headCM !== null;
      case 'tummyTime':
        return d.seconds > 0;
      case 'bath':
        return true;
    }
  })();

  function save() {
    const base = existing ?? Tracker.blankEvent(kind, d.at);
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
      durationSeconds: timed(kind) ? d.seconds : kind === 'bottle' && d.seconds > 0 ? d.seconds : null,
      name: kind === 'medicine' ? d.name.trim() : '',
      dose: kind === 'medicine' ? d.dose.trim() : '',
      temperatureC: kind === 'temperature' ? temperatureC : null,
      method: kind === 'temperature' ? d.method : null,
      weightKG: kind === 'growth' ? weightKG : null,
      lengthCM: kind === 'growth' ? lengthCM : null,
      headCM: kind === 'growth' ? headCM : null,
    });
    success();
    router.back();
  }

  const title = !existing ? `Add ${KIND_TITLES[kind].toLowerCase()}` : running && kind === 'bottle' ? 'Finish bottle' : `Edit ${KIND_TITLES[kind].toLowerCase()}`;
  const medicines = kind === 'medicine' ? recentMedicines(entries()) : [];

  return (
    <Sheet title={title} onSave={save} canSave={canSave}>
      <Section
        footer={
          running
            ? 'The timer is running. Saving stops it at the end time.'
            : kind === 'bottle' && !existing ? (
                <LineButton
                  look={{ kind: 'tinted', colors: [c.heather] }}
                  onPress={() => {
                    Tracker.startBottle(d.contents);
                    success();
                    router.back();
                  }}
                  accessibilityHint="Starts timing now. Set the amount when it's done."
                >
                  <ButtonLabel title="Start bottle timer" glyph="feed" center />
                </LineButton>
              ) : undefined
        }
      >
        {kind === 'bottle' && (
          <View style={{ paddingVertical: 10 }}>
            <Segmented
              label="Contents"
              value={d.contents}
              onChange={(contents) => set({ contents })}
              options={BOTTLE_CONTENTS.map((b) => ({ value: b, title: contentsTitle(b) }))}
            />
          </View>
        )}
        <Row label={hasEnd ? 'Started' : 'Time'} last={!hasEnd && kind !== 'bottle'}>
          <DateTimeField value={d.at} onChange={setStart} />
        </Row>
        {hasEnd ? (
          <Row label="Ended" sub={duration(d.seconds)} last>
            <DateTimeField timeOnly value={end} min={d.at} max={Math.max(d.at, now)} onChange={setEnd} />
          </Row>
        ) : null}
        {kind === 'bottle' && !running && (
          <LineButton
            compact
            style={{ alignSelf: 'flex-start', marginTop: 10 }}
            onPress={() => {
              if (hasEnd) return set({ seconds: 0 });
              // Times a bottle logged afterwards: it ended now, or 15 minutes after a start set earlier.
              const at = now - d.at < 5 * MIN ? now - 15 * MIN : d.at;
              set({ at, seconds: Math.max(60, (Math.min(at + 15 * MIN, now) - at) / 1000) });
            }}
          >
            <ButtonLabel title={hasEnd ? 'Remove end time' : 'Add end time'} glyph={hasEnd ? 'close' : 'clock'} />
          </LineButton>
        )}
      </Section>

      {kind === 'bottle' && (
        <Section header="Amount">
          <Row label="Fed" last>
            <NumberInput value={amount} onChangeText={setAmount} unit={Units.volumeUnit()} autoFocus={running} accessibilityLabel="Amount fed" />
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
            <Text figures tone="secondary">
              {Units.volume(leftML + rightML)}
            </Text>
          </Row>
        </Section>
      )}

      {kind === 'medicine' && (
        <Section
          footer={
            medicines.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {medicines.map((m) => (
                  <LineButton key={m.id} compact look={{ kind: 'tinted', colors: [c.moss] }} onPress={() => set({ name: m.name, dose: m.dose })}>
                    <Text variant="footnote" weight={500}>
                      {m.dose ? `${m.name} · ${m.dose}` : m.name}
                    </Text>
                  </LineButton>
                ))}
              </ScrollView>
            ) : undefined
          }
        >
          <TextField value={d.name} onChangeText={(name) => set({ name })} placeholder="Name" autoCapitalize="words" autoFocus={!existing && !d.name} accessibilityLabel="Name" />
          <TextField value={d.dose} onChangeText={(dose) => set({ dose })} placeholder="Dose (e.g. 2.5 mL)" accessibilityLabel="Dose" />
        </Section>
      )}

      {kind === 'temperature' && (
        <Section
          footer={
            temperatureC !== null && temperatureC >= 38 ? (
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <Icon name="warning" size={14} color={c.berry} />
                <Text variant="footnote" color={c.berry}>
                  Fever: {Units.temperature(38)} or higher
                </Text>
              </View>
            ) : undefined
          }
        >
          <Row label="Reading">
            <NumberInput value={temp} onChangeText={setTemp} unit={Units.temperatureUnit()} autoFocus={!existing} accessibilityLabel="Reading" />
          </Row>
          <View style={{ paddingVertical: 10 }}>
            <Segmented
              label="Taken"
              value={d.method}
              onChange={(method) => set({ method })}
              options={TEMPERATURE_METHODS.map((m) => ({ value: m, title: methodTitle(m) }))}
            />
          </View>
        </Section>
      )}

      {kind === 'growth' && (
        <Section footer="Fill in whatever was measured.">
          <Row label="Weight">
            {metric ? (
              <NumberInput value={weight.a} onChangeText={(a) => setWeight({ ...weight, a })} unit="kg" autoFocus={!existing} accessibilityLabel="Weight in kilograms" />
            ) : (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <NumberInput width={56} value={weight.a} onChangeText={(a) => setWeight({ ...weight, a })} unit="lb" autoFocus={!existing} accessibilityLabel="Pounds" />
                <NumberInput width={56} value={weight.oz} onChangeText={(oz) => setWeight({ ...weight, oz })} unit="oz" accessibilityLabel="Ounces" />
              </View>
            )}
          </Row>
          <Row label="Length">
            <NumberInput value={lengthText} onChangeText={setLength} unit={Units.lengthUnit()} accessibilityLabel="Length" />
          </Row>
          <Row label="Head" last>
            <NumberInput value={head} onChangeText={setHead} unit={Units.lengthUnit()} accessibilityLabel="Head" />
          </Row>
        </Section>
      )}

      <NoteField value={d.note} onChange={(note) => set({ note })} />
      {existing && <DeleteButton what={KIND_TITLES[kind].toLowerCase()} onDelete={() => Tracker.remove(existing.id)} />}
    </Sheet>
  );
}
