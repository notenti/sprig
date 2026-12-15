// A row that has just appeared on a day in History (a sleep saved from its card, something added from a sheet, or a
// partner's entry arriving) says so for a moment: its badge lands as a solid check and rolls back to what it is, and
// the row sits on a wash that fades back to the page. The haptic (`logged`) came with the save; this is what the eye
// gets. Rows already there when the day was drawn are just there.
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Reanimated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { MS, SPRINGS } from '../../ui/physics';
import { CORNER, Icon, solid, usePalette, useReduceMotion } from '../../ui/theme';
import { Roll } from '../../ui/unfold';

/** The ids that weren't on this day a moment ago, for as long as they say they're new. */
export function useFresh(ids: readonly string[], day: number) {
  const [seen, setSeen] = useState(() => ({ day, ids: new Set(ids) }));
  const [fresh, setFresh] = useState<readonly string[]>([]);
  if (seen.day !== day) {
    setSeen({ day, ids: new Set(ids) });
    if (fresh.length) setFresh([]);
  } else if (ids.length !== seen.ids.size || ids.some((id) => !seen.ids.has(id))) {
    const added = ids.filter((id) => !seen.ids.has(id));
    setSeen({ day, ids: new Set(ids) });
    if (added.length) setFresh([...fresh, ...added]);
  }
  useEffect(() => {
    if (!fresh.length) return;
    const t = setTimeout(() => setFresh([]), MS.added);
    return () => clearTimeout(t);
  }, [fresh]);
  return fresh;
}

/** The wash behind a new row, fading back to the page. */
export function Flash() {
  const c = usePalette();
  const reduce = useReduceMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    o.set(
      reduce
        ? withDelay(MS.added, withTiming(0, { duration: 0 }))
        : withDelay(MS.added - MS.unmark, withTiming(0, { duration: MS.unmark })),
    );
  }, [o, reduce]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Reanimated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: 2,
          bottom: 2,
          left: -10,
          right: -10,
          borderRadius: CORNER,
          backgroundColor: c.wash,
        },
        style,
      ]}
    />
  );
}

/** A new row's badge: it lands as a solid check, a hair past its size and back, then rolls to the entry's own badge. */
export function AddedBadge({ fresh, size, children }: { fresh: boolean; size: number; children: ReactNode }) {
  const c = usePalette();
  const reduce = useReduceMotion();
  const on = solid(c, c.ink);
  const [landing] = useState(fresh);
  const s = useSharedValue(landing && !reduce ? 0.4 : 1);
  useEffect(() => {
    if (landing && !reduce) s.set(withSpring(1, SPRINGS.release));
  }, [landing, reduce, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Reanimated.View style={style}>
      <Roll
        index={fresh ? 1 : 0}
        items={[
          <View key="badge">{children}</View>,
          <View
            key="added"
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: on.fill,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="check" role="solo" text="subheadline" color={on.ink} />
          </View>,
        ]}
      />
    </Reanimated.View>
  );
}
