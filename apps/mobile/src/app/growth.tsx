// Weight, length and head over time against the WHO curves, with every measurement listed below.
// Opened from Insights. Port of App/GrowthView.swift.
// Debug builds: /growth?preview=1 shows made-up measurements and never touches the log.
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useValue } from 'tinybase/ui-react';
import { useEntries } from '../data/log';
import { isEvent } from '../data/model';
import { dateFromKey, VALUES, type BabySex, type EventEntry } from '../data/schema';
import { store } from '../data/store';
import { GrowthChart, METRICS, format, type Point, type Profile } from '../features/growth/GrowthChart';
import { HeaderPill, ScreenHeader } from '../features/timeline/Clock';
import { Hairline, LineButton, ButtonLabel } from '../ui/components';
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

export default function Growth() {
  const c = usePalette();
  const params = useLocalSearchParams<{ preview?: string }>();
  const isPreview = __DEV__ && params.preview === '1';
  const log = useEntries();
  const birth = dateFromKey(useValue(VALUES.babyBirthDate, store));
  const sex = useValue(VALUES.babySex, store) as BabySex | null | undefined;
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

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader title="Growth">
        {!isPreview && <HeaderPill title="Add" glyph="plus" onPress={add} />}
      </ScreenHeader>
      {measurements.length === 0 ? (
        <View style={{ alignItems: 'center', paddingTop: 80, paddingHorizontal: 32, gap: 8 }}>
          <Icon name="growth" size={34} color={c.tertiary} />
          <Text variant="title3" weight={600}>
            No measurements yet
          </Text>
          <Text variant="subheadline" tone="secondary" style={{ textAlign: 'center' }}>
            Add weight, length or head size after a checkup or a weigh-in.
          </Text>
          <View style={{ marginTop: 12, alignSelf: 'stretch' }}>
            <LineButton onPress={add}>
              <ButtonLabel title="Add measurement" glyph="plus" center />
            </LineButton>
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}>
          {!profile && <SetupPrompt />}
          {METRICS.map(({ metric, title }) => {
            const points: Point[] = measurements.flatMap((m) => (m[key[metric]] != null ? [{ id: m.id, at: m.at, value: m[key[metric]]! }] : []));
            return points.length > 0 && <GrowthChart key={metric} metric={metric} title={title} points={points} profile={profile} />;
          })}
          {profile && (
            <Text variant="footnote" tone="secondary" style={{ paddingTop: 16 }}>
              Shaded: WHO Child Growth Standards, 15th–85th and 3rd–97th percentiles; the dashed line is the median. Curves run from birth to 24 months by
              age since birth. For a baby born early, ask your pediatrician about using corrected age.
            </Text>
          )}
          <Measurements measurements={measurements} disabled={isPreview} />
        </ScrollView>
      )}
    </View>
  );
}

/** Percentiles need a birth date and sex, which live in Settings. */
function SetupPrompt() {
  const c = usePalette();
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="body">Compare with WHO growth curves</Text>
          <Text variant="footnote" tone="secondary">
            Add the birth date and sex in Settings to see percentiles.
          </Text>
        </View>
        <Pressable
          onPress={() => router.navigate('/settings')}
          accessibilityRole="button"
          style={({ pressed }) => ({ paddingHorizontal: 14, height: 36, borderRadius: 18, justifyContent: 'center', backgroundColor: pressed ? c.hairline : c.wash })}
        >
          <Text variant="subheadline" weight={600} color={c.moss}>
            Settings
          </Text>
        </Pressable>
      </View>
      <Hairline />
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
