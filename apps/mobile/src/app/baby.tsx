// The baby: age, weight, length and head over time against the WHO curves, every measurement, the
// newborn rhythm guide, and the name, birth date and sex the household shares.
// Debug builds: /baby?preview=1 shows made-up measurements and never touches the log.
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useValue } from 'tinybase/ui-react';
import { age } from '../data/format';
import { useEntries } from '../data/log';
import { isEvent } from '../data/model';
import { dateFromKey, VALUES, type BabySex, type EventEntry } from '../data/schema';
import { store } from '../data/store';
import * as Tracker from '../data/tracker';
import { DateTimeField, Row, TextField } from '../features/editor/Form';
import { GrowthChart, METRICS, format, type Point, type Profile } from '../features/growth/GrowthChart';
import { LinkRow } from '../features/insights/charts';
import { HeaderPill, ScreenHeader } from '../features/timeline/Clock';
import { Hairline, LineButton, ButtonLabel, Segmented } from '../ui/components';
import { Icon, Text, usePalette } from '../ui/theme';

type Measurement = { id: string; at: number; weightKG: number | null; lengthCM: number | null; headCM: number | null; note: string };

const DAY = 86_400_000;

function preview(now: number): { measurements: Measurement[]; profile: Profile } {
  const rows: [number, number, number | null, number | null][] = [
    [-70, 3.4, 50.0, 34.5], [-63, 3.3, null, null], [-56, 3.62, null, null],
    [-42, 4.05, 53.5, 36.8], [-28, 4.6, null, null], [-14, 5.1, 57.0, 38.6], [-2, 5.45, 58.4, 39.2],
  ];
  return {
    measurements: rows.map(([d, kg, l, h], i) => ({ id: `preview-${i}`, at: now + d * DAY, weightKG: kg, lengthCM: l, headCM: h, note: '' })),
    profile: { birth: now - 72 * DAY, sex: 'girl' },
  };
}

export default function Baby() {
  const c = usePalette();
  const params = useLocalSearchParams<{ preview?: string }>();
  const isPreview = __DEV__ && params.preview === '1';
  const log = useEntries();
  const birth = dateFromKey(useValue(VALUES.babyBirthDate, store));
  const sex = useValue(VALUES.babySex, store) as BabySex | null | undefined;
  const name = ((useValue(VALUES.babyName, store) as string | undefined) ?? '').trim();
  const [opened] = useState(() => Date.now());

  const { measurements, profile } = useMemo(() => {
    if (isPreview) return preview(opened);
    const own = log
      .filter((e): e is EventEntry => isEvent(e) && e.kind === 'growth')
      .map((e) => ({ id: e.id, at: e.at, weightKG: e.weightKG, lengthCM: e.lengthCM, headCM: e.headCM, note: e.note }))
      .sort((a, b) => a.at - b.at);
    return { measurements: own, profile: birth != null && sex ? { birth, sex } : null };
  }, [isPreview, opened, log, birth, sex]);

  const add = () => router.push({ pathname: '/event', params: { kind: 'growth' } });
  const key = { weight: 'weightKG', length: 'lengthCM', head: 'headCM' } as const;

  const shownBirth = isPreview ? profile?.birth : birth;
  const years = shownBirth != null ? age(shownBirth, opened) : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader title={name || 'Baby'}>{!isPreview && measurements.length > 0 && <HeaderPill title="Measure" glyph="plus" onPress={add} />}</ScreenHeader>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        {years && (
          <Text variant="body" tone="secondary" style={{ paddingTop: 2 }}>
            {years}
          </Text>
        )}
        <Heading title="Growth" />
        {measurements.length === 0 ? (
          <View style={{ gap: 12, paddingBottom: 8 }}>
            <Text variant="subheadline" tone="secondary">
              Add weight, length or head size after a checkup or a weigh-in.
            </Text>
            <LineButton onPress={add}>
              <ButtonLabel title="Add measurement" glyph="plus" center />
            </LineButton>
          </View>
        ) : (
          <>
            {METRICS.map(({ metric, title }) => {
              const points: Point[] = measurements.flatMap((m) => (m[key[metric]] != null ? [{ id: m.id, at: m.at, value: m[key[metric]]! }] : []));
              return points.length > 0 && <GrowthChart key={metric} metric={metric} title={title} points={points} profile={profile} />;
            })}
            <Text variant="footnote" tone="secondary" style={{ paddingTop: 16 }}>
              {profile
                ? 'Shaded: WHO Child Growth Standards, 15th–85th and 3rd–97th percentiles; the dashed line is the median. Curves run from birth to 24 months by age since birth. For a baby born early, ask your pediatrician about using corrected age.'
                : 'Add the birth date and sex below to compare with the WHO growth curves.'}
            </Text>
            <Measurements measurements={measurements} disabled={isPreview} />
          </>
        )}
        <Heading title="Rhythm" />
        <LinkRow title="A newborn’s day" subtitle="Feeds, naps and bedtime on a clock: a general guide, not a plan" onPress={() => router.push('/rhythm')} />
        <Heading title="Details" />
        <Details />
      </ScrollView>
    </View>
  );
}

function Heading({ title }: { title: string }) {
  return (
    <View style={{ paddingTop: 28, gap: 12, paddingBottom: 8 }}>
      <Hairline />
      <Text variant="title3" weight={600} accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

/** The baby's name, birth date and sex: shared by the household, used by the growth charts. */
function Details() {
  const name = (useValue(VALUES.babyName, store) as string | undefined) ?? '';
  const birth = dateFromKey(useValue(VALUES.babyBirthDate, store));
  const sex = useValue(VALUES.babySex, store) as BabySex | null | undefined;
  const [draft, setDraft] = useState(name);
  return (
    <View>
      <TextField
        value={draft}
        onChangeText={setDraft}
        onEndEditing={() => Tracker.setBaby({ name: draft.trim() })}
        placeholder="Name"
        accessibilityLabel="Baby's name"
        autoCapitalize="words"
      />
      <Row label="Born">
        {birth != null ? (
          <DateTimeField value={birth} onChange={(t) => Tracker.setBaby({ birthDate: t })} />
        ) : (
          <LineButton compact onPress={() => Tracker.setBaby({ birthDate: new Date(new Date().setHours(0, 0, 0, 0)).getTime() })}>
            <ButtonLabel title="Set birth date" />
          </LineButton>
        )}
      </Row>
      <View style={{ paddingTop: 10 }}>
        <Segmented<BabySex>
          label="Sex, for the growth charts"
          value={sex ?? null}
          onChange={(s) => Tracker.setBaby({ sex: s })}
          options={[
            { value: 'girl', title: 'Girl' },
            { value: 'boy', title: 'Boy' },
          ]}
        />
      </View>
    </View>
  );
}

/** Newest first: weight on top, length and head below, then the date. Tap one to edit it. */
function Measurements({ measurements, disabled }: { measurements: Measurement[]; disabled: boolean }) {
  const c = usePalette();
  const thisYear = new Date().getFullYear();
  return (
    <View style={{ paddingTop: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 }}>
        <Icon name="growth" size={15} color={c.moss} />
        <Text variant="body" weight={600} style={{ flex: 1 }} accessibilityRole="header">
          Measurements
        </Text>
        <Text variant="subheadline" tone="secondary" figures>
          {measurements.length}
        </Text>
      </View>
      {[...measurements].reverse().map((m, i) => {
        const lines = [
          m.weightKG != null ? format('weight', m.weightKG) : null,
          m.lengthCM != null ? `Length ${format('length', m.lengthCM)}` : null,
          m.headCM != null ? `Head ${format('head', m.headCM)}` : null,
          m.note || null,
        ].filter((x): x is string => x !== null);
        const d = new Date(m.at);
        const date = d.toLocaleDateString([], { month: 'short', day: 'numeric', ...(d.getFullYear() === thisYear ? {} : { year: 'numeric' }) });
        return (
          <View key={m.id}>
            {i > 0 && <Hairline />}
            <Pressable
              disabled={disabled}
              onPress={() => router.push({ pathname: '/event', params: { id: m.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${lines.join(', ')}, ${date}`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'baseline', paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="body">{lines[0] ?? 'Measurement'}</Text>
                {lines.length > 1 && (
                  <Text variant="subheadline" tone="secondary">
                    {lines.slice(1).join(' · ')}
                  </Text>
                )}
              </View>
              <Text variant="subheadline" tone="secondary">
                {date}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
