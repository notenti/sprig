// Baby's First weeks section: feeds, wet diapers and weight against birth weight by day of life, newest day
// first. Numbers only, no norms (src/data/firstWeeks.ts). A day with nothing of a kind logged shows a dash.
import { View } from 'react-native';
import { percentChange, type FirstDay, type FirstWeeks as Weeks } from '../../data/firstWeeks';
import { weight } from '../../data/units';
import { Hairline, Section } from '../../ui/components';
import { Text, usePalette, SPACE } from '../../ui/theme';

const COL = 64;
const WEIGHT_COL = 96;

export function FirstWeeks({ weeks }: { weeks: Weeks }) {
  const latest = weeks.days.findLast((d) => d.weight !== null && d.dayOfLife > 1);
  const sub =
    weeks.birthWeightKG === null
      ? `Day ${weeks.dayOfLife} of life · no birth weight`
      : latest?.weight?.change != null
        ? `Day ${weeks.dayOfLife} of life · ${percentChange(latest.weight.change)} from birth weight on day ${latest.dayOfLife}`
        : `Day ${weeks.dayOfLife} of life · born ${weight(weeks.birthWeightKG)}`;
  return (
    <Section title="First weeks" sub={sub}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.near,
          paddingBottom: SPACE.part,
        }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Head title="Day of life" style={{ flex: 1 }} />
        <Head title="Feeds" style={{ width: COL, textAlign: 'right' }} />
        <Head title="Wet" style={{ width: COL, textAlign: 'right' }} />
        <Head title="Weight" style={{ width: WEIGHT_COL, textAlign: 'right' }} />
      </View>
      {[...weeks.days].reverse().map((d, i) => (
        <View key={d.dayOfLife}>
          {i > 0 && <Hairline />}
          <Row d={d} />
        </View>
      ))}
      <Text variant="footnote" tone="secondary" style={{ paddingTop: SPACE.near }}>
        {[
          'Day 1 is the day of birth; today counts so far.',
          'Feeds are nursing and bottles; wet is diapers with pee.',
          weeks.birthWeightKG === null
            ? 'To see weight against birth weight, add a measurement dated the day of birth.'
            : `Weight is the change from the birth weight, ${weight(weeks.birthWeightKG)}.`,
          '— means nothing of that kind was logged that day, which isn’t the same as none.',
        ].join(' ')}
      </Text>
    </Section>
  );
}

function Head({ title, style }: { title: string; style: object }) {
  return (
    <Text variant="footnote" weight={600} tone="secondary" style={style}>
      {title}
    </Text>
  );
}

function Row({ d }: { d: FirstDay }) {
  const c = usePalette();
  const date = new Date(d.day).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
  const dash = (
    <Text variant="body" tone="tertiary">
      —
    </Text>
  );
  const w = d.weight;
  const said = [
    `Day ${d.dayOfLife}, ${d.today ? 'today so far' : date}`,
    `${d.feeds ?? 'no'} ${d.feeds === 1 ? 'feed' : 'feeds'}${d.feeds === null ? ' logged' : ''}`,
    d.wet === null ? 'no diapers logged' : `${d.wet} wet`,
    w &&
      `weight ${weight(w.kg)}${w.change !== null && d.dayOfLife > 1 ? `, ${percentChange(w.change)} from birth weight` : ''}`,
  ];
  return (
    <View
      accessible
      accessibilityLabel={said.filter(Boolean).join(', ')}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.near,
        paddingVertical: SPACE.inset,
        minHeight: 44,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text variant="subheadline" weight={600} figures>
          Day {d.dayOfLife}
        </Text>
        <Text variant="footnote" tone="secondary" figures>
          {d.today ? 'Today so far' : date}
        </Text>
      </View>
      <View style={{ width: COL, alignItems: 'flex-end' }}>
        {d.feeds === null ? (
          dash
        ) : (
          <Text variant="body" weight={600} figures>
            {d.feeds}
          </Text>
        )}
      </View>
      <View style={{ width: COL, alignItems: 'flex-end' }}>
        {d.wet === null ? (
          dash
        ) : (
          <Text variant="body" weight={600} color={c.rain} figures>
            {d.wet}
          </Text>
        )}
      </View>
      <View style={{ width: WEIGHT_COL, alignItems: 'flex-end' }}>
        {w === null ? (
          dash
        ) : (
          <>
            <Text variant="body" weight={600} figures>
              {d.dayOfLife === 1 || w.change === null ? weight(w.kg) : percentChange(w.change)}
            </Text>
            {d.dayOfLife > 1 && w.change !== null && (
              <Text variant="footnote" tone="secondary" figures>
                {weight(w.kg)}
              </Text>
            )}
          </>
        )}
      </View>
    </View>
  );
}
