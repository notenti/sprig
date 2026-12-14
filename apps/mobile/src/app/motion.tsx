// Debug builds: the motion lab (sprig://motion, docs/motion.md). Every spring Sprig moves on, drawn as the curve its
// physics makes, with how far it overshoots and when it settles, and a tile to tap and feel it. Then the pieces built
// on them, side by side, to try in isolation: a press, a rolling figure, a sliding choice, a row arriving, and the
// haptic words. A release build goes straight back to Today.
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Line, Polyline } from 'react-native-svg';
import { SettingsPage } from '../features/settings/Page';
import { OpenRow } from '../features/OpenRow';
import { useEntries } from '../data/log';
import { Arrive, ROW_LAYOUT, useArrivals } from '../ui/arrive';
import { Hairline, LineButton, Section, Segmented, useNoSwipeBack } from '../ui/components';
import { haptic } from '../ui/haptics';
import { curve, INTENT, measure, SPRINGS, type SpringName } from '../ui/physics';
import { Press } from '../ui/press';
import { Rolling } from '../ui/rolling';
import { Text, TILE, usePalette } from '../ui/theme';

const MS = 700;
const W = 120;
const H = 56;

export default function MotionLab() {
  useEffect(() => {
    if (!__DEV__) router.replace('/');
  }, []);
  if (!__DEV__) return null;
  return (
    <SettingsPage title="Motion lab" intro="Every spring, as its physics draws it, and the pieces built on them. Tap to feel each one.">
      <Section title="Rows that open" sub="A demo: tap one of today's entries and it opens here, not in a sheet">
        <OpenRows />
      </Section>
      <Section title="Springs" sub="Overshoot and settle time, measured from the physics">
        {(Object.keys(SPRINGS) as SpringName[]).map((name, i) => (
          <View key={name}>
            {i > 0 && <Hairline />}
            <SpringRow name={name} />
          </View>
        ))}
      </Section>
      <Section title="Figures" sub="Roll up when they grow, down when they shrink">
        <Figures />
      </Section>
      <Section title="Choices" sub="The thumb slides to what's picked">
        <Choice />
      </Section>
      <Section title="Rows" sub="Grow in at the top; the oldest folds away">
        <Rows />
      </Section>
      <Section title="Haptics" sub="One word for each thing a buzz can mean">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(Object.keys(haptic) as (keyof typeof haptic)[]).map((k) => (
            <LineButton key={k} compact onPress={haptic[k]}>
              <Text variant="subheadline" weight={600}>
                {k}
              </Text>
            </LineButton>
          ))}
        </View>
      </Section>
    </SettingsPage>
  );
}

/** One spring: its curve over 700 ms (the dashed line is where it comes to rest), its numbers, and a tile riding it. */
function SpringRow({ name }: { name: SpringName }) {
  const c = usePalette();
  const s = SPRINGS[name];
  const m = measure(s);
  const pts = curve(s, MS, 10);
  const top = Math.max(...pts, 1);
  const y = (v: number) => H - 4 - (v / top) * (H - 12);
  const x = useSharedValue(0);
  const [far, setFar] = useState(false);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * 64 }] }));
  return (
    <View style={{ paddingVertical: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Svg width={W} height={H}>
          <Line x1={0} x2={W} y1={y(1)} y2={y(1)} stroke={c.hairline} strokeDasharray="3 3" />
          <Line x1={(m.settleMs / MS) * W} x2={(m.settleMs / MS) * W} y1={0} y2={H} stroke={c.hairline} />
          <Polyline points={pts.map((v, i) => `${(i / (pts.length - 1)) * W},${y(v)}`).join(' ')} fill="none" stroke={c.ink} strokeWidth={2} />
        </Svg>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="subheadline" weight={600}>
            {name}
          </Text>
          <Text variant="footnote" tone="secondary" figures>
            {`${(m.overshoot * 100).toFixed(1)} % over · rests in ${m.settleMs} ms · ζ ${m.ratio.toFixed(2)}`}
          </Text>
          <Text variant="footnote" tone="secondary">
            {INTENT[name].why}
          </Text>
        </View>
      </View>
      <Press
        onPress={() => {
          setFar((f) => !f);
          x.set(withSpring(far ? 0 : 1, s));
        }}
        accessibilityRole="button"
        accessibilityLabel={`Play ${name}`}
        style={{ height: 44, borderRadius: TILE, backgroundColor: c.wash, justifyContent: 'center', paddingHorizontal: 8 }}
      >
        <Reanimated.View style={[{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.ink }, style]} />
      </Press>
    </View>
  );
}

function Figures() {
  const c = usePalette();
  const [n, setN] = useState(6);
  const [seconds, setSeconds] = useState(59);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1, minHeight: 76, borderRadius: TILE, padding: 12, backgroundColor: c.wash, justifyContent: 'space-between' }}>
          <Text variant="footnote" weight={600} tone="secondary">
            Count
          </Text>
          <Rolling value={String(n)} n={n} size={28} weight={600} figures fit />
        </View>
        <View style={{ flex: 1.5, minHeight: 76, borderRadius: TILE, padding: 12, backgroundColor: c.wash, justifyContent: 'space-between' }}>
          <Text variant="footnote" weight={600} tone="secondary">
            Clock
          </Text>
          <Rolling value={`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`} n={seconds} ticking size={28} weight={600} figures fit />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <LineButton compact onPress={() => setN((v) => v + 1)}>
          <Text variant="subheadline" weight={600}>
            Up one
          </Text>
        </LineButton>
        <LineButton compact onPress={() => setN((v) => Math.max(0, v - 1))}>
          <Text variant="subheadline" weight={600}>
            Down one
          </Text>
        </LineButton>
        <LineButton compact onPress={() => setSeconds((v) => v + 1)}>
          <Text variant="subheadline" weight={600}>
            Tick
          </Text>
        </LineButton>
        <LineButton compact onPress={() => setSeconds(0)}>
          <Text variant="subheadline" weight={600}>
            Reset
          </Text>
        </LineButton>
      </View>
    </View>
  );
}

function Choice() {
  const [v, setV] = useState<'day' | 'week' | 'month'>('day');
  return (
    <Segmented
      label="Range"
      value={v}
      onChange={setV}
      options={[
        { value: 'day', title: 'Day' },
        { value: 'week', title: 'Week' },
        { value: 'month', title: 'Month' },
      ]}
    />
  );
}

/** The last few entries as rows that open in place: one open at a time. They're the real entries, so changes save. */
function OpenRows() {
  const c = usePalette();
  const log = useEntries();
  const [now] = useState(() => Date.now());
  const [openId, setOpenId] = useState<string | null>(null);
  useNoSwipeBack(openId !== null);
  // Rows glide to a new order only while a time is being moved: on all the time, they'd trail behind an unfold.
  const [glide, setGlide] = useState(false);
  const stop = useRef<ReturnType<typeof setTimeout>>(undefined);
  const moving = () => {
    setGlide(true);
    clearTimeout(stop.current);
    stop.current = setTimeout(() => setGlide(false), 900);
  };
  // The same rows for the whole visit, kept in time order: a row moved earlier glides to its new place.
  const [ids] = useState(() => new Set(log.filter((e) => !(e.kind === 'feed' && e.endAt === null)).slice(0, 5).map((e) => e.id)));
  const recent = log.filter((e) => ids.has(e.id));
  if (!recent.length) return <Text tone="secondary">Nothing logged yet. Fill the demo first (sprig://demo).</Text>;
  return (
    <View>
      {recent.map((e, i) => (
        <Reanimated.View key={e.id} layout={glide ? ROW_LAYOUT : undefined} style={{ zIndex: openId === e.id ? 1 : 0, backgroundColor: c.paper }}>
          {i > 0 && <Hairline />}
          <OpenRow e={e} log={log} now={now} open={openId === e.id} onToggle={() => setOpenId((x) => (x === e.id ? null : e.id))} onMove={moving} />
        </Reanimated.View>
      ))}
    </View>
  );
}

function Rows() {
  const c = usePalette();
  const [items, setItems] = useState([3, 2, 1]);
  const rows = useArrivals(items, (i) => String(i));
  return (
    <View>
      {rows.map(({ item, key, arrival }, i) => (
        <Arrive key={key} arrival={arrival}>
          {i > 0 && <Hairline />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.wash }} />
            <Text variant="subheadline" weight={600}>
              Row {item}
            </Text>
          </View>
        </Arrive>
      ))}
      <View style={{ flexDirection: 'row', gap: 8, paddingTop: 8 }}>
        <LineButton compact onPress={() => setItems((x) => [Math.max(...x, 0) + 1, ...x].slice(0, 3))}>
          <Text variant="subheadline" weight={600}>
            Add a row
          </Text>
        </LineButton>
        <LineButton compact onPress={() => setItems((x) => x.slice(1))}>
          <Text variant="subheadline" weight={600}>
            Take the top back
          </Text>
        </LineButton>
      </View>
    </View>
  );
}
