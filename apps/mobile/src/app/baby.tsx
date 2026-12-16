// The baby: age, the first weeks by day of life (under three weeks old), weight, length and head over time against
// the WHO curves, every measurement, the CDC's milestone checklist, sleep (the plan and the newborn rhythm guide) and
// the foods tried. Name, birth date, sex and the other babies are on Details (babies.tsx).
// Debug builds: /baby?preview=1 shows made-up measurements, /baby?preview=first those and a made-up first nine days;
// neither touches the log.
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Press } from '../ui/press';
import { useBabies } from '../data/babies';
import { age, correctedAge } from '../data/format';
import { firstWeeks, type FirstWeeks as Weeks } from '../data/firstWeeks';
import { allergensTried, foodsTried } from '../data/foods';
import { useEntries } from '../data/log';
import { isEvent } from '../data/model';
import { type EventEntry } from '../data/schema';
import { FirstWeeks } from '../features/growth/FirstWeeks';
import { GrowthChart, METRICS, format, type Point, type Profile } from '../features/growth/GrowthChart';
import { LinkRow } from '../features/insights/charts';
import { MilestonesSection } from '../features/milestones/Milestones';
import { HeaderPill, ScreenHeader, useHeaderDivider } from '../features/timeline/Clock';
import { ButtonLabel, Hairline, LineButton, Section } from '../ui/components';
import { Icon, solid, Text, usePalette, SPACE, ROW_TEXT } from '../ui/theme';

type Measurement = {
  id: string;
  at: number;
  weightKG: number | null;
  lengthCM: number | null;
  headCM: number | null;
  wellVisit?: boolean;
  note: string;
};

const DAY = 86_400_000;

function preview(now: number): { measurements: Measurement[]; profile: Profile } {
  const rows: [number, number, number | null, number | null][] = [
    [-70, 3.4, 50.0, 34.5],
    [-63, 3.3, null, null],
    [-56, 3.62, null, null],
    [-42, 4.05, 53.5, 36.8],
    [-28, 4.6, null, null],
    [-14, 5.1, 57.0, 38.6],
    [-2, 5.45, 58.4, 39.2],
  ];
  return {
    measurements: rows.map(([d, kg, l, h], i) => ({
      id: `preview-${i}`,
      at: now + d * DAY,
      weightKG: kg,
      lengthCM: l,
      headCM: h,
      note: '',
    })),
    profile: { birth: now - 72 * DAY, sex: 'girl' },
  };
}

/** Nine days old: made-up feeds, wet diapers and weights, with day 4 not logged and today so far. */
function previewWeeks(now: number): Weeks {
  const first = new Date(now - 8 * DAY).setHours(0, 0, 0, 0);
  const rows: [number | null, number | null, number | null][] = [
    [6, 1, 3.42],
    [9, 2, null],
    [10, 3, 3.21],
    [null, null, null],
    [11, 5, 3.25],
    [10, 6, null],
    [12, 6, 3.36],
    [11, 7, null],
    [5, 3, null],
  ];
  return {
    dayOfLife: 9,
    birthWeightKG: 3.42,
    days: rows.map(([feeds, wet, kg], i) => ({
      dayOfLife: i + 1,
      day: new Date(first).setDate(new Date(first).getDate() + i),
      today: i === 8,
      feeds,
      wet,
      weight: kg === null ? null : { kg, change: ((kg - 3.42) / 3.42) * 100 },
    })),
  };
}

export default function Baby() {
  const { divider, scrollProps } = useHeaderDivider();
  const c = usePalette();
  const params = useLocalSearchParams<{ preview?: string }>();
  const isPreview = __DEV__ && (params.preview === '1' || params.preview === 'first');
  const log = useEntries();
  const { current } = useBabies();
  const { birth, sex, name } = current;
  const [opened] = useState(() => Date.now());
  const foods = useMemo(() => foodsTried(log), [log]);
  const weeks = useMemo(
    () => (isPreview ? (params.preview === 'first' ? previewWeeks(opened) : null) : firstWeeks(log, birth, opened)),
    [isPreview, params.preview, log, birth, opened],
  );

  const { measurements, profile } = useMemo(() => {
    if (isPreview) return preview(opened);
    const own = log
      .filter((e): e is EventEntry => isEvent(e) && e.kind === 'growth')
      .map((e) => ({
        id: e.id,
        at: e.at,
        weightKG: e.weightKG,
        lengthCM: e.lengthCM,
        headCM: e.headCM,
        wellVisit: e.wellVisit === true,
        note: e.note,
      }))
      .sort((a, b) => a.at - b.at);
    return { measurements: own, profile: birth != null && sex ? { birth, sex } : null };
  }, [isPreview, opened, log, birth, sex]);

  const vaccines = useMemo(
    () => log.filter((e): e is EventEntry => isEvent(e) && e.kind === 'vaccine').sort((a, b) => b.at - a.at),
    [log],
  );

  const add = () => router.push({ pathname: '/event', params: { kind: 'growth' } });
  const key = { weight: 'weightKG', length: 'lengthCM', head: 'headCM' } as const;

  const shownBirth = isPreview ? profile?.birth : birth;
  const years = shownBirth != null ? age(shownBirth, opened) : null;
  const corrected = isPreview ? null : correctedAge(birth, current.due, opened);

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader divider={divider} title={name || 'Baby'}>
        {!isPreview && measurements.length > 0 && <HeaderPill title="Measure" glyph="plus" onPress={add} />}
      </ScreenHeader>
      <ScrollView
        {...scrollProps}
        contentContainerStyle={{ paddingHorizontal: SPACE.screen, paddingBottom: SPACE.end }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near, paddingTop: SPACE.part }}>
          {corrected ? (
            <View style={{ flex: 1, gap: SPACE.part }}>
              <Text variant="body">{years}</Text>
              <Text variant="body" tone="secondary">
                {corrected}
              </Text>
            </View>
          ) : (
            <Text variant="body" tone="secondary" style={{ flex: 1 }}>
              {years ?? 'Birth date not set'}
            </Text>
          )}
          <LineButton
            compact
            onPress={() => router.push('/babies')}
            accessibilityHint="Name, birth date, due date, sex and the other babies"
          >
            <ButtonLabel title="Details" glyph="edit" />
          </LineButton>
        </View>
        {weeks && <FirstWeeks weeks={weeks} />}
        <Section
          title="Growth"
          sub={measurements.length ? `Last measured ${shortDay(measurements.at(-1)!.at)}` : 'Not measured yet'}
        />
        {measurements.length === 0 ? (
          <View style={{ gap: SPACE.inset, paddingBottom: SPACE.near }}>
            <Text variant="subheadline" tone="secondary">
              Add weight, length or head size after a checkup or a weigh-in.
            </Text>
            <LineButton look={{ kind: 'solid', color: c.ink }} onPress={add}>
              <ButtonLabel title="Add measurement" glyph="plus" color={solid(c, c.ink).ink} center />
            </LineButton>
          </View>
        ) : (
          <>
            {METRICS.map(({ metric, title }) => {
              const points: Point[] = measurements.flatMap((m) =>
                m[key[metric]] != null ? [{ id: m.id, at: m.at, value: m[key[metric]]! }] : [],
              );
              return (
                points.length > 0 && (
                  <GrowthChart key={metric} metric={metric} title={title} points={points} profile={profile} />
                )
              );
            })}
            <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.group }}>
              {profile
                ? 'Shaded: WHO Child Growth Standards, 15th–85th and 3rd–97th percentiles; the dashed line is the median. Curves run from birth to 24 months by age since birth. For a baby born early, ask your pediatrician about using corrected age.'
                : 'Add the birth date and sex in Details to compare with the WHO growth curves.'}
            </Text>
            <Measurements measurements={measurements} disabled={isPreview} />
          </>
        )}
        <MilestonesSection key={current.id ?? 'first'} birth={shownBirth ?? null} disabled={isPreview} />
        <Section
          title="Vaccines"
          sub={vaccines.length ? `Last given ${shortDay(vaccines[0].at)}` : 'None recorded yet'}
        />
        <Vaccines vaccines={isPreview ? [] : vaccines} />
        <Section title="Sleep" />
        <View style={{ gap: SPACE.inset }}>
          <LinkRow
            title="Sleep plan"
            subtitle="Wake-up, naps and bedtime from your targets and the baby’s own sleep"
            onPress={() => router.push('/sleep')}
          />
          <LinkRow
            title="A newborn’s day"
            subtitle="Feeds, naps and bedtime on a clock: a general guide, not a plan"
            onPress={() => router.push('/rhythm')}
          />
        </View>
        {foods.length > 0 && (
          <>
            <Section title="Foods" sub={foods.length === 1 ? '1 food so far' : `${foods.length} foods so far`} />
            <Foods foods={foods} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** Newest first: weight on top, length and head below, then the date. Tap one to edit it. */
function Measurements({ measurements, disabled }: { measurements: Measurement[]; disabled: boolean }) {
  const c = usePalette();
  return (
    <View style={{ paddingTop: SPACE.apart }}>
      <SubHead title="Measurements" trailing={String(measurements.length)} />
      {[...measurements].reverse().map((m, i) => {
        const lines = [
          m.weightKG != null ? format('weight', m.weightKG) : null,
          m.lengthCM != null ? `Length ${format('length', m.lengthCM)}` : null,
          m.headCM != null ? `Head ${format('head', m.headCM)}` : null,
          m.wellVisit ? 'Well visit' : null,
          m.note || null,
        ].filter((x): x is string => x !== null);
        const date = shortDay(m.at);
        return (
          <View key={m.id}>
            {i > 0 && <Hairline inset={ROW_TEXT} />}
            <Press
              give="fade"
              disabled={disabled}
              onPress={() => router.push({ pathname: '/entry', params: { id: m.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${lines.join(', ')}, ${date}`}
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
                <Icon name="growth" role="lead" text="body" color={c.ink} />
              </View>
              <View style={{ flex: 1, gap: SPACE.part }}>
                <Text variant="subheadline" weight={600} figures>
                  {lines[0] ?? 'Measurement'}
                </Text>
                {lines.length > 1 && (
                  <Text variant="footnote" tone="secondary" figures>
                    {lines.slice(1).join(' · ')}
                  </Text>
                )}
              </View>
              <Text variant="body" weight={600} figures>
                {date}
              </Text>
            </Press>
          </View>
        );
      })}
    </View>
  );
}

/** Every vaccine recorded, newest first, and a button to add one. Tap one to edit it. */
function Vaccines({ vaccines }: { vaccines: EventEntry[] }) {
  const c = usePalette();
  return (
    <View>
      {vaccines.map((v, i) => {
        const date = shortDay(v.at);
        const detail = [v.lot ? `Lot ${v.lot}` : null, v.note || null]
          .filter((x): x is string => x !== null)
          .join(' · ');
        return (
          <View key={v.id}>
            {i > 0 && <Hairline inset={ROW_TEXT} />}
            <Press
              give="fade"
              onPress={() => router.push({ pathname: '/entry', params: { id: v.id } })}
              accessibilityRole="button"
              accessibilityLabel={[v.name, detail, date].filter(Boolean).join(', ')}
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
                <Icon name="vaccine" role="lead" text="body" color={c.ink} />
              </View>
              <View style={{ flex: 1, gap: SPACE.part }}>
                <Text variant="subheadline" weight={600}>
                  {v.name || 'Vaccine'}
                </Text>
                {detail !== '' && (
                  <Text variant="footnote" tone="secondary">
                    {detail}
                  </Text>
                )}
              </View>
              <Text variant="body" weight={600} figures>
                {date}
              </Text>
            </Press>
          </View>
        );
      })}
      <LineButton
        compact
        style={{ alignSelf: 'flex-start', marginTop: vaccines.length ? SPACE.near : 0 }}
        onPress={() => router.push({ pathname: '/event', params: { kind: 'vaccine' } })}
      >
        <ButtonLabel title="Add vaccine" glyph="plus" />
      </LineButton>
    </View>
  );
}

/** Foods first given, newest first, and which of the common allergens have come up so far. */
function Foods({ foods }: { foods: ReturnType<typeof foodsTried> }) {
  const c = usePalette();
  const [all, setAll] = useState(false);
  const shown = all ? foods : foods.slice(0, 8);
  const allergens = allergensTried(foods);
  const day = shortDay;
  return (
    <View>
      {shown.map((f, i) => (
        <View key={f.food}>
          {i > 0 && <Hairline />}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'baseline',
              paddingVertical: SPACE.inset,
              gap: SPACE.near,
            }}
            accessible
          >
            <View style={{ flex: 1, gap: SPACE.part }}>
              <Text variant="body">{f.food}</Text>
              <Text variant="footnote" color={f.possibleAllergy ? c.ink : c.secondary}>
                {[
                  f.times === 1 ? 'Once' : `${f.times} times`,
                  f.liked > 0 && `liked ${f.liked}`,
                  f.disliked > 0 && `didn’t like ${f.disliked}`,
                  f.possibleAllergy && 'possible reaction',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <Text variant="subheadline" tone="secondary">
              First {day(f.first)}
            </Text>
          </View>
        </View>
      ))}
      {foods.length > 8 && (
        <LineButton compact style={{ alignSelf: 'flex-start', marginTop: SPACE.near }} onPress={() => setAll(!all)}>
          <ButtonLabel title={all ? 'Show fewer' : `Show all ${foods.length}`} />
        </LineButton>
      )}
      <View style={{ paddingTop: SPACE.apart }}>
        <SubHead
          title="Common allergens"
          trailing={`${allergens.filter((a) => a.food).length} of ${allergens.length}`}
        />
      </View>
      {allergens.map((a, i) => (
        <View key={a.name}>
          {i > 0 && <Hairline />}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: SPACE.inset,
              gap: SPACE.near,
            }}
            accessible
          >
            <Icon name={a.food ? 'check' : 'gap'} role="lead" color={a.food ? c.ink : c.tertiary} />
            <Text variant="body" style={{ flex: 1 }}>
              {a.name}
            </Text>
            <Text variant="subheadline" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
              {a.food ? `${a.food.food}, ${day(a.food.first)}` : 'Not yet'}
            </Text>
          </View>
        </View>
      ))}
      <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.near }}>
        The nine major food allergens the US FDA lists, matched by the names of the foods you’ve logged. Ask your
        pediatrician how and when to introduce them.
      </Text>
    </View>
  );
}

/** "Dec 2", with the year when it isn't this one. */
function shortDay(t: number) {
  const d = new Date(t);
  return d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** A heading inside a section, as in a sheet: small, with a count on the right. */
function SubHead({ title, trailing }: { title: string; trailing?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: SPACE.part }}>
      <Text variant="footnote" weight={600} tone="secondary" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </Text>
      {trailing && (
        <Text variant="footnote" tone="secondary" figures>
          {trailing}
        </Text>
      )}
    </View>
  );
}
