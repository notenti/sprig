// What unfolds under Shortcuts when a tile needs a value or two before it's logged (data/shortcuts.ts `quickWay`):
// a temperature, a dose of a medicine in use, or pumping. Each starts at the last one logged, so most of the time
// it's one more tap. More opens the whole sheet.
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { lastEvent } from '../../data/queries';
import { findMedicine, isInUse, lastDoseOf, useMedicines } from '../../data/medicines';
import type { Entry } from '../../data/schema';
import { logNow, type ShortcutKind } from '../../data/shortcuts';
import * as Tracker from '../../data/tracker';
import * as Units from '../../data/units';
import { LineButton } from '../../ui/components';
import { Press } from '../../ui/press';
import { Icon, solid, Text, usePalette, SPACE, CORNER, PANEL } from '../../ui/theme';

/** Logged from the panel: the new entry's id, for the tile's Undo. */
type Logged = (id: string) => void;

export function QuickPanel({ kind, log, onLogged }: { kind: ShortcutKind; log: Entry[]; onLogged: Logged }) {
  const c = usePalette();
  return (
    <View style={{ paddingTop: SPACE.inset }}>
      <View style={{ backgroundColor: c.wash, borderRadius: PANEL, padding: SPACE.group, gap: SPACE.near }}>
        {kind === 'temperature' && <Temperature log={log} onLogged={onLogged} />}
        {kind === 'medicine' && <Medicine log={log} onLogged={onLogged} />}
        {kind === 'pump' && <Pumping log={log} onLogged={onLogged} />}
        <Press
          give="fade"
          onPress={() => logNow(kind)}
          accessibilityRole="button"
          accessibilityLabel={kind === 'medicine' ? 'Another medicine or dose' : 'More details'}
          accessibilityHint="Opens the whole sheet"
          style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text variant="footnote" weight={600} tone="secondary">
            {kind === 'medicine'
              ? 'Another medicine or dose'
              : kind === 'temperature'
                ? 'More: how, when, a note'
                : 'More: when, freezer, a note'}
          </Text>
        </Press>
      </View>
    </View>
  );
}

function LogButton({ title, onPress }: { title: string; onPress: () => void }) {
  const c = usePalette();
  return (
    <LineButton look={{ kind: 'solid', color: c.ink }} onPress={onPress} style={{ minHeight: 52 }}>
      <Text variant="body" weight={600} color={solid(c, c.ink).ink} figures style={{ textAlign: 'center' }}>
        {title}
      </Text>
    </LineButton>
  );
}

function Temperature({ log, onLogged }: { log: Entry[]; onLogged: Logged }) {
  const last = lastEvent(log, 'temperature');
  const [shown, setShown] = useState(() =>
    round1(last?.temperatureC != null ? Units.shownTemperature(last.temperatureC) : Units.usesCelsius() ? 37 : 98.6),
  );
  const step = (by: number) =>
    setShown((v) => round1(Math.min(Units.usesCelsius() ? 43 : 109, Math.max(Units.usesCelsius() ? 34 : 93, v + by))));
  const label = `${Units.num(shown, 1)} ${Units.temperatureUnit()}`;
  return (
    <>
      <Stepper value={label} name="Temperature" onStep={(dir) => step(dir * 0.1)} big />
      <LogButton
        title={`Log ${label}`}
        onPress={() => {
          const e = {
            ...Tracker.blankEvent('temperature'),
            temperatureC: Units.storedTemperature(shown),
            method: last?.method ?? 'armpit',
          };
          Tracker.saveEvent(e);
          onLogged(e.id);
        }}
      />
    </>
  );
}

function Medicine({ log, onLogged }: { log: Entry[]; onLogged: Logged }) {
  const c = usePalette();
  const inUse = useMedicines().filter((m) => isInUse(m));
  return (
    <>
      {inUse.map((m) => {
        const dose = m.dose || lastDose(log, m.name);
        return (
          <Press
            key={m.id}
            give="scale"
            onPress={() => {
              const found = findMedicine(m.name);
              onLogged(Tracker.giveDose({ name: found?.name ?? m.name, dose }));
            }}
            accessibilityRole="button"
            accessibilityLabel={`Log ${m.name}${dose ? `, ${dose}` : ''}`}
            style={{
              minHeight: 52,
              borderRadius: CORNER,
              backgroundColor: c.paper,
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: SPACE.group,
              gap: SPACE.near,
            }}
          >
            <Text variant="body" weight={600} numberOfLines={1} style={{ flex: 1 }}>
              {m.name}
            </Text>
            {!!dose && (
              <Text variant="subheadline" tone="secondary" numberOfLines={1}>
                {dose}
              </Text>
            )}
            <Text variant="subheadline" weight={600}>
              Log
            </Text>
          </Press>
        );
      })}
    </>
  );
}
const lastDose = (log: Entry[], name: string) => lastDoseOf(log, name)?.dose ?? '';

function Pumping({ log, onLogged }: { log: Entry[]; onLogged: Logged }) {
  const last = lastEvent(log, 'pump');
  // In the units shown: mL by 10, or ounces by a half.
  const metric = Units.usesMillilitres();
  const by = metric ? 10 : Units.ml(0.5);
  const snap = (ml: number) => (metric ? Math.round(ml / 10) * 10 : Units.ml(Math.round(Units.ounces(ml) * 2) / 2));
  const [left, setLeft] = useState(() => snap(last?.leftML ?? 0));
  const [right, setRight] = useState(() => snap(last?.rightML ?? 0));
  const seconds = last?.durationSeconds ? Math.round(last.durationSeconds / 60) * 60 : 15 * 60;
  const total = left + right;
  const move = (set: (f: (v: number) => number) => void) => (dir: number) =>
    set((v) => snap(Math.min(1000, Math.max(0, v + dir * by))));
  return (
    <>
      <Stepper value={Units.volume(left)} name="Left" onStep={move(setLeft)} />
      <Stepper value={Units.volume(right)} name="Right" onStep={move(setRight)} />
      <LogButton
        title={total > 0 ? `Log ${Units.volume(total)}` : 'Log pumping'}
        onPress={() => {
          if (total <= 0) return;
          const now = Date.now();
          // Logged afterwards, as the sheet does: it ended now and started its usual length ago.
          const e = {
            ...Tracker.blankEvent('pump', now - seconds * 1000),
            leftML: left,
            rightML: right,
            durationSeconds: seconds,
          };
          Tracker.saveEvent(e);
          onLogged(e.id);
        }}
      />
    </>
  );
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** A value with − and + either side; holding one keeps stepping. `name` labels it (Left, Right), unless it's `big`. */
function Stepper({
  value,
  name,
  onStep,
  big,
}: {
  value: string;
  name: string;
  onStep: (dir: 1 | -1) => void;
  big?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset }}>
      <StepButton dir={-1} name={name} onStep={onStep} />
      <View style={{ flex: 1, alignItems: 'center' }} accessible accessibilityLabel={`${name}, ${value}`}>
        {!big && (
          <Text variant="footnote" tone="secondary">
            {name}
          </Text>
        )}
        <Text variant={big ? 'title' : 'title3'} weight={600} figures>
          {value}
        </Text>
      </View>
      <StepButton dir={1} name={name} onStep={onStep} />
    </View>
  );
}

function StepButton({ dir, name, onStep }: { dir: 1 | -1; name: string; onStep: (dir: 1 | -1) => void }) {
  const c = usePalette();
  const repeat = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(repeat.current), []);
  return (
    <Press
      give="scale"
      onPress={() => onStep(dir)}
      onLongPress={() => {
        clearInterval(repeat.current);
        repeat.current = setInterval(() => onStep(dir), 90);
      }}
      onPressOut={() => clearInterval(repeat.current)}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={`${dir > 0 ? 'More' : 'Less'} ${name.toLowerCase()}`}
      style={{
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: c.paper,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={dir > 0 ? 'plus' : 'minus'} role="solo" color={c.ink} />
    </Press>
  );
}
