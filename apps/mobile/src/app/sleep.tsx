// The sleep plan: the parent's wake-up, bedtime and nap targets, anything not set filled in from the baby's own
// sleep over the last week, and the day laid out from them with even wake windows. Opened from the Baby page.
// No age norms and no method: only the parent's targets and the baby's own log.
import { router } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useBabies } from '../data/babies';
import { duration, time, range } from '../data/format';
import { useEntries } from '../data/log';
import { onClocks } from '../data/zone';
import { startOfDay } from '../data/queries';
import { setSleepTargets, sleepTargetsOf, useSettings } from '../data/settings';
import {
  clockTime,
  LOOK_BACK_DAYS,
  nextNap,
  sleepPlan,
  typicalDay,
  wakeWindows,
  type ClockTime,
  type SleepTargets,
} from '../data/sleep';
import { DateTimeField, Row } from '../features/editor/Form';
import { LinkRow } from '../features/insights/charts';
import { ScreenHeader, useHeaderDivider } from '../features/timeline/Clock';
import { ButtonLabel, Choices, Hairline, LineButton, Section, useNow } from '../ui/components';
import { Icon, Text, usePalette, SPACE } from '../ui/theme';

const MIN = 60_000;

export default function SleepPlanScreen() {
  const { divider, scrollProps } = useHeaderDivider();
  const c = usePalette();
  const log = useEntries();
  const now = useNow(60_000);
  const { current } = useBabies();
  const settings = useSettings();
  const { reminders } = settings;
  const targets = sleepTargetsOf(settings);
  const who = current.name || 'the baby';

  const { typical, plan, nap, windows } = useMemo(() => {
    // The usual times as the clock read where each sleep was: after a flight, the plan keeps the baby's hours.
    const typical = typicalDay(onClocks(log), now);
    return {
      typical,
      plan: sleepPlan(targets, typical),
      nap: nextNap(log, now),
      windows: wakeWindows(log, now).length,
    };
  }, [log, now, targets]);

  const set = (change: Partial<SleepTargets>) => setSleepTargets(change);

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader divider={divider} title="Sleep plan" />
      <ScrollView
        {...scrollProps}
        contentContainerStyle={{ paddingHorizontal: SPACE.screen, paddingBottom: SPACE.end }}
      >
        <Text variant="subheadline" tone="secondary" style={{ paddingTop: SPACE.part }}>
          Your targets, with anything you leave open filled in from {who}’s own sleep over the last {LOOK_BACK_DAYS}{' '}
          days. A plan to adjust, not a rule: check sleep questions with your pediatrician.
        </Text>

        <Section title="Targets" />
        <TimeTarget
          label="Wake-up"
          value={targets.wakeUp}
          typical={typical.wakeUp}
          fallback={7 * 60}
          onChange={(wakeUp) => set({ wakeUp })}
        />
        <TimeTarget
          label="Bedtime"
          value={targets.bedtime}
          typical={typical.bedtime}
          fallback={19 * 60 + 30}
          onChange={(bedtime) => set({ bedtime })}
        />
        <View style={{ paddingVertical: SPACE.inset, gap: SPACE.near }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
            <Text variant="body" style={{ flex: 1 }}>
              Naps a day
            </Text>
            <Text variant="footnote" tone="secondary">
              {targets.naps === null
                ? typical.naps !== null
                  ? `From the baby’s sleep: ${typical.naps}`
                  : 'Not enough logged yet'
                : 'Your target'}
            </Text>
          </View>
          <Choices<number>
            label="Naps a day"
            optional
            value={targets.naps}
            onChange={(naps) => set({ naps })}
            options={[0, 1, 2, 3, 4, 5].map((n) => ({ value: n, title: String(n) }))}
          />
        </View>
        <Text variant="footnote" tone="secondary">
          Leave a target open to follow the baby’s own sleep. Tap a chosen nap count again to clear it.
        </Text>

        <Section title="The day" />
        {plan ? (
          <View>
            {plan.blocks.map((b, i) => (
              <View key={i}>
                {i > 0 && <Hairline inset={30} />}
                <PlanRow
                  glyph={b.kind === 'wake' ? 'today' : b.kind === 'nap' ? 'nap' : 'sleep'}
                  title={
                    b.kind === 'wake'
                      ? i === 0
                        ? 'Wake-up, then awake'
                        : 'Awake'
                      : b.kind === 'nap'
                        ? `Nap ${plan.blocks.slice(0, i).filter((x) => x.kind === 'nap').length + 1}`
                        : 'Bedtime'
                  }
                  detail={b.kind === 'bed' ? undefined : duration((b.end - b.start) * 60)}
                  at={
                    b.kind === 'wake'
                      ? clockTime(b.start)
                      : b.kind === 'bed'
                        ? clockTime(b.start)
                        : range(clockTime(b.start), clockTime(b.end))
                  }
                  muted={b.kind === 'wake'}
                />
              </View>
            ))}
            <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.inset }}>
              {[
                `Wake windows of ${duration(plan.windowMin * 60)}, even through the day.`,
                plan.from.napMin === 'baby'
                  ? `Naps of ${duration(plan.napMin * 60)}, ${who}’s usual.`
                  : 'Naps of an hour until a few are logged.',
                plan.from.wakeUp === 'baby' || plan.from.bedtime === 'baby' || plan.from.naps === 'baby'
                  ? 'Open targets follow the baby’s own sleep.'
                  : '',
              ]
                .filter(Boolean)
                .join(' ')}
            </Text>
          </View>
        ) : (
          <Text variant="subheadline" tone="secondary">
            Set a wake-up, bedtime and naps above, or log a few days of sleep, and the day is laid out here.
          </Text>
        )}

        <Section title="Today" />
        {nap ? (
          <Text variant="body">
            Next nap around {time(nap.from)}–{time(nap.to)}.{' '}
            <Text variant="body" tone="secondary">
              {who} has usually been awake {duration(nap.shortMin * 60)}–{duration(nap.longMin * 60)} before a nap, from{' '}
              {nap.windows} wake windows.
            </Text>
          </Text>
        ) : (
          <Text variant="subheadline" tone="secondary">
            {windows < 4
              ? `The next nap shows here once a few days of naps are logged (${windows} of 4 wake windows so far).`
              : `The next nap shows here while ${who} is awake during the day.`}
          </Text>
        )}

        <Section title="Reminders" />
        <LinkRow
          title={
            reminders.windDown.on
              ? `Wind-down reminder on, ${duration(reminders.windDown.minutes * 60)} before`
              : 'Wind-down reminder'
          }
          subtitle="Before the next nap and before bedtime, on this phone"
          onPress={() => router.push('/reminders')}
        />
      </ScrollView>
    </View>
  );
}

/** A time target: the parent's time, or the log's with a button to set one. */
function TimeTarget({
  label,
  value,
  typical,
  fallback,
  onChange,
}: {
  label: string;
  value: ClockTime | null;
  typical: ClockTime | null;
  fallback: ClockTime;
  onChange: (m: ClockTime | null) => void;
}) {
  const day = startOfDay(useNow(60_000));
  const sub =
    value === null
      ? typical !== null
        ? `From the baby’s sleep: ${clockTime(typical)}`
        : 'Not enough logged yet'
      : 'Your target';
  let control: ReactNode;
  if (value === null)
    control = (
      <LineButton compact onPress={() => onChange(Math.round(typical ?? fallback))}>
        <ButtonLabel title="Set" />
      </LineButton>
    );
  else
    control = (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
        <DateTimeField
          timeOnly
          value={day + value * MIN}
          max={day + 24 * 60 * MIN - 1}
          onChange={(t) => onChange(Math.round((t - day) / MIN))}
        />
        <LineButton
          compact
          onPress={() => onChange(null)}
          accessibilityLabel={`Clear the ${label.toLowerCase()} target`}
        >
          <ButtonLabel title="Clear" />
        </LineButton>
      </View>
    );
  return (
    <Row label={label} sub={sub}>
      {control}
    </Row>
  );
}

function PlanRow({
  glyph,
  title,
  detail,
  at,
  muted,
}: {
  glyph: 'today' | 'nap' | 'sleep';
  title: string;
  detail?: string;
  at: string;
  muted?: boolean;
}) {
  const c = usePalette();
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset, paddingVertical: SPACE.inset }}
      accessible
    >
      <View style={{ alignItems: 'center' }}>
        <Icon name={glyph} role="lead" text="subheadline" color={muted ? c.secondary : c.ink} />
      </View>
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="subheadline" weight={muted ? 400 : 600}>
          {title}
        </Text>
        {detail && (
          <Text variant="footnote" tone="secondary">
            {detail}
          </Text>
        )}
      </View>
      <Text variant="footnote" tone="secondary" figures>
        {at}
      </Text>
    </View>
  );
}
