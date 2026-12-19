// Baby's Milestones: the CDC's "Learn the Signs. Act Early." checklist. Folded, the next few for the age the baby is
// working toward; See all unfolds the checklist one age at a time. Tap a milestone to tick it off today; tap a ticked one to change its date or untick it.
import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import { pressedSolid } from '../../ui/palette';
import { Press } from '../../ui/press';
import { AREA_TITLES, CDC_AGES, CDC_MILESTONES, type MilestoneArea } from '../../data/cdcMilestones';
import { ageFor, useTickedMilestones } from '../../data/milestones';
import { tickMilestone } from '../../data/tracker';
import { ButtonLabel, Hairline, LineButton, Section } from '../../ui/components';
import { Unfold } from '../../ui/unfold';
import { haptic } from '../../ui/haptics';
import { Icon, solid, Text, usePalette, useReduceMotion, SPACE, PILL } from '../../ui/theme';
import Reanimated, { withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { Burst } from '../../ui/burst';
import { SPRINGS } from '../../ui/physics';

const AREAS = Object.keys(AREA_TITLES) as MilestoneArea[];

/** "Dec 2", with the year when it isn't this one. */
export function milestoneDay(t: number) {
  const d = new Date(t);
  return d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
  });
}

export function MilestonesSection({ birth, disabled }: { birth: number | null; disabled?: boolean }) {
  const ticked = useTickedMilestones();
  const [open, setOpen] = useState(false);
  const [months, setMonths] = useState(() => ageFor(birth));
  const now = ageFor(birth);
  const age = CDC_AGES.find((a) => a.months === months)!;
  const items = CDC_MILESTONES.filter((m) => m.months === months);
  const done = items.filter((m) => ticked.has(m.id)).length;
  // Folded, the section is the age they're working toward and the next few to watch for.
  const current = CDC_MILESTONES.filter((m) => m.months === now);
  const currentAge = CDC_AGES.find((a) => a.months === now)!;
  const currentDone = current.filter((m) => ticked.has(m.id)).length;
  // Chosen once, so one ticked here stays (and shows its tick) instead of making way for the next.
  const [nextIds] = useState(() =>
    current
      .filter((m) => !ticked.has(m.id))
      .slice(0, 3)
      .map((m) => m.id),
  );
  const next = current.filter((m) => nextIds.includes(m.id));
  const who = (m: number) => (m <= 12 ? 'babies' : 'children');

  return (
    <>
      {/* Without a birth date the age is a guess, so no count for it. */}
      <Section
        title="Milestones"
        sub={birth === null ? undefined : `${currentDone} of ${current.length} for ${currentAge.title}`}
      />
      {!open && (
        <View>
          <Text variant="footnote" tone="secondary" style={{ paddingBottom: SPACE.part }}>
            {next.length > 0 ? `Next to watch for by ${currentAge.title}` : `All of ${currentAge.title}’s are ticked`}
          </Text>
          {next.map((m, i) => (
            <View key={m.id}>
              {i > 0 && <Hairline inset={40} />}
              <MilestoneRow id={m.id} text={m.text} disabled={disabled} />
            </View>
          ))}
        </View>
      )}
      <Unfold open={open}>
        <View>
          <AgeChips selected={months} onChoose={setMonths} />
          <Text variant="footnote" tone="secondary" figures style={{ paddingBottom: SPACE.part }}>
            What most {who(months)} do by {age.title}, {done} of {items.length} ticked
          </Text>
          {AREAS.map((area) => {
            const rows = items.filter((m) => m.area === area);
            return (
              <View key={area} style={{ paddingTop: SPACE.group }}>
                <Text
                  variant="footnote"
                  weight={600}
                  tone="secondary"
                  accessibilityRole="header"
                  style={{ paddingBottom: SPACE.part }}
                >
                  {AREA_TITLES[area]}
                </Text>
                {rows.map((m, i) => (
                  <View key={m.id}>
                    {i > 0 && <Hairline inset={40} />}
                    <MilestoneRow id={m.id} text={m.text} disabled={disabled} />
                  </View>
                ))}
              </View>
            );
          })}
          <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.group }}>
            From the CDC’s “Learn the Signs. Act Early.” milestone checklists. Tap one when you see it to note the date.
            Ticked ones go on the doctor report.
          </Text>
        </View>
      </Unfold>
      <LineButton
        compact
        style={{ alignSelf: 'flex-start', marginTop: SPACE.near }}
        onPress={() => {
          haptic.act();
          if (open) setMonths(now);
          setOpen(!open);
        }}
        accessibilityHint={open ? 'Folds the checklist away' : 'Shows every milestone, by age'}
      >
        <ButtonLabel title={open ? 'Show less' : 'See all'} />
      </LineButton>
    </>
  );
}

/** A milestone: tap to tick it off today; tap a ticked one to change its date or untick it. */
function MilestoneRow({ id, text, disabled }: { id: string; text: string; disabled?: boolean }) {
  const t = useTickedMilestones().get(id);
  return (
    <Press
      give="fade"
      disabled={disabled}
      onPress={() => {
        if (t) router.push({ pathname: '/milestone', params: { id } });
        else {
          haptic.logged();
          tickMilestone(id);
        }
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !!t }}
      accessibilityLabel={t ? `${text}, ticked ${milestoneDay(t.at)}` : text}
      accessibilityHint={t ? 'Change the date or untick it' : 'Ticks it off today'}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.inset,
        minHeight: 44,
        paddingVertical: SPACE.inset,
      }}
    >
      <Mark ticked={t?.at ?? null} />
      <Text variant="body" style={{ flex: 1 }}>
        {text}
      </Text>
      {t && (
        <Text variant="subheadline" tone="secondary" figures>
          {milestoneDay(t.at)}
        </Text>
      )}
    </Press>
  );
}

/**
 * A milestone's round mark. Ticking one off is a small occasion: the ink fills out from the middle, the check lands a
 * beat later, and a little spray of ink flies off it (`Burst`). Marks already ticked when they come into view are
 * simply there.
 */
export function Mark({ ticked, quiet }: { ticked: number | null; quiet?: boolean }) {
  const c = usePalette();
  // Quiet (a question that's been asked): done is the end of it, so the tick steps back instead of standing out.
  const on = quiet ? { fill: c.wash, ink: c.tertiary } : solid(c, c.ink);
  // Only a tick made while it's on screen moves: one already there when the row appeared (opening the screen,
  // choosing another age) is simply there.
  const [born] = useState(ticked);
  const reduce = useReduceMotion();
  const animate = !reduce && ticked !== born;
  return (
    <View style={{ width: 28, height: 28 }}>
      {!quiet && <Burst fire={ticked} size={28} reach={9} />}
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          // Not ticked yet: a ring, which reads as something to tick, not a fill that reads as nothing.
          borderWidth: 1.5,
          borderColor: c.secondary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {ticked !== null && (
          <Reanimated.View
            entering={animate ? fillIn : undefined}
            style={{
              position: 'absolute',
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: on.fill,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Reanimated.View entering={animate ? checkIn : undefined}>
              <Icon name="check" role="solo" text="footnote" color={on.ink} />
            </Reanimated.View>
          </Reanimated.View>
        )}
      </View>
    </View>
  );
}

const fillIn = () => {
  'worklet';
  return {
    initialValues: { transform: [{ scale: 0.2 }] },
    animations: { transform: [{ scale: withSpring(1, SPRINGS.release) }] },
  };
};
const checkIn = () => {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.4 }] },
    animations: {
      opacity: withDelay(60, withTiming(1, { duration: 0 })),
      transform: [{ scale: withDelay(60, withSpring(1, SPRINGS.release)) }],
    },
  };
};

/** The checklist's ages, one row of chips (the chosen one solid ink), scrolled so the chosen one shows. */
function AgeChips({ selected, onChoose }: { selected: number; onChoose: (months: number) => void }) {
  const c = usePalette();
  const on = solid(c, c.ink);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const placed = useRef(false);
  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -SPACE.screen }}
      contentContainerStyle={{ paddingHorizontal: SPACE.screen, gap: SPACE.near, paddingBottom: SPACE.near }}
      accessibilityRole="radiogroup"
      accessibilityLabel="Age"
    >
      {CDC_AGES.map((a) => {
        const picked = a.months === selected;
        return (
          <Press
            key={a.months}
            onPress={() => onChoose(a.months)}
            onLayout={(e) => {
              if (!picked || placed.current) return;
              placed.current = true;
              scroll.current?.scrollTo({
                x: Math.max(0, e.nativeEvent.layout.x - 20),
                animated: false,
              });
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: picked }}
            fill={picked ? { rest: on.fill, pressed: pressedSolid(c, c.ink) } : { rest: c.wash, pressed: c.hairline }}
            style={{
              minHeight: 44,
              paddingHorizontal: SPACE.group,
              borderRadius: PILL,
              justifyContent: 'center',
              backgroundColor: picked ? on.fill : c.wash,
            }}
          >
            <Text variant="subheadline" weight={picked ? 600 : 500} figures color={picked ? on.ink : c.ink}>
              {a.title}
            </Text>
          </Press>
        );
      })}
    </ScrollView>
  );
}
