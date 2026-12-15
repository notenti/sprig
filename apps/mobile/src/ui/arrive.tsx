// Rows that come and go in place (docs/motion.md › Lists). When a diaper is logged, its row grows into Today so far
// from nothing, the rows below ride down to make room, and the oldest folds away at the bottom: the list moves like
// one strip, so what's new is plain to see. The same when an entry arrives from the other parent's phone.
//
// It's the unfold's language: only the height moves, the edge uncovers the row (nothing fades or slides in), and the
// new row's badge lands a beat later (`Pop`). What's there when the screen opens is simply there.
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import type { ViewStyle } from 'react-native';
import Reanimated, {
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { SPRINGS } from './physics';
import { useReduceMotion } from './theme';

export type Arrival = 'here' | 'arriving' | 'leaving';

/** A row moving to its new place in a list (To do's done items sinking to the end), on the `row` spring. */
export const ROW_LAYOUT = LinearTransition.springify()
  .stiffness(SPRINGS.row.stiffness)
  .damping(SPRINGS.row.damping)
  .mass(SPRINGS.row.mass);

/** How long a row that has gone stays drawn while it folds away. */
const LEAVE_MS = 420;

/**
 * `items` with what has just come and gone marked: new keys are `arriving` (never on the first draw), and keys that
 * have gone stay a moment, `leaving`, where they were.
 */
export function useArrivals<T>(items: T[], key: (t: T) => string): { item: T; key: string; arrival: Arrival }[] {
  // The list as it was when its keys last changed, so a row that goes can still be drawn while it folds away.
  const [state, setState] = useState(() => ({
    items,
    keys: items.map(key).join('\n'),
    arriving: new Set<string>(),
    leaving: [] as { item: T; at: number; before: string[] }[],
  }));
  const keys = items.map(key).join('\n');
  if (keys !== state.keys) {
    const before = new Set(state.items.map(key));
    const now = new Set(items.map(key));
    const arriving = new Set([...state.arriving].filter((k) => now.has(k)));
    for (const k of now) if (!before.has(k)) arriving.add(k);
    const leaving = [
      ...state.leaving.filter((l) => !now.has(key(l.item))),
      ...state.items.flatMap((item, at) => (now.has(key(item)) ? [] : [{ item, at, before: state.items.map(key) }])),
    ];
    setState({ items, keys, arriving, leaving });
  }
  const leavingKeys = state.leaving.map((l) => key(l.item)).join('\n');
  useEffect(() => {
    if (!leavingKeys) return;
    const t = setTimeout(() => setState((s) => ({ ...s, leaving: [] })), LEAVE_MS);
    return () => clearTimeout(t);
  }, [leavingKeys]);
  const out: { item: T; key: string; arrival: Arrival }[] = items.map((item) => ({
    item,
    key: key(item),
    arrival: state.arriving.has(key(item)) ? 'arriving' : 'here',
  }));
  // Each row that's going stays just after the row it followed (or first, if none of those are left).
  for (const l of state.leaving) {
    let after = -1;
    for (let i = l.at - 1; i >= 0 && after < 0; i--) {
      const k = l.before[i];
      after = out.findIndex((o) => o.key === k);
    }
    out.splice(after + 1, 0, { item: l.item, key: key(l.item), arrival: 'leaving' });
  }
  return out;
}

const Arriving = createContext(false);

/** One row of a list that comes and goes: grows from nothing when arriving, folds to nothing when leaving. */
export function Arrive({ arrival, children }: { arrival: Arrival; children: ReactNode }) {
  const reduce = useReduceMotion();
  // The row's height while it moves; -1 at rest, when it's as tall as its content.
  const h = useSharedValue(arrival === 'arriving' && !reduce ? 0 : -1);
  const content = useRef(0);
  const [grown] = useState(arrival === 'arriving');
  useEffect(() => {
    if (arrival !== 'leaving') return;
    if (reduce) return h.set(0);
    // From the height it has now, down to nothing.
    h.set(content.current);
    h.set(withSpring(0, SPRINGS.fold));
  }, [arrival, reduce, h]);
  const outer = useAnimatedStyle(() =>
    h.value < 0
      ? { height: 'auto' as const, overflow: 'visible' as const }
      : { height: Math.max(0, h.value), overflow: 'hidden' as const },
  );
  // While it moves, the content is laid out at its own height and the edge uncovers it (nothing is squeezed).
  const inner = useAnimatedStyle(() =>
    h.value < 0 ? { position: 'relative' as const } : { position: 'absolute' as const, top: 0, left: 0, right: 0 },
  );
  return (
    <Arriving.Provider value={grown}>
      <Reanimated.View
        style={outer}
        pointerEvents={arrival === 'leaving' ? 'none' : 'auto'}
        importantForAccessibility={arrival === 'leaving' ? 'no-hide-descendants' : 'auto'}
      >
        <Reanimated.View
          style={inner}
          onLayout={(e) => {
            const next = e.nativeEvent.layout.height;
            const was = content.current;
            content.current = next;
            // Measured while arriving: grow to it, and on to its own height once there.
            if (arrival === 'arriving' && next > 0 && next !== was && h.get() >= 0)
              h.set(withSpring(next, SPRINGS.row, (done) => done && h.set(-1)));
          }}
        >
          {children}
        </Reanimated.View>
      </Reanimated.View>
    </Arriving.Provider>
  );
}

/**
 * Inside an arriving row, something that lands a beat after the row opens: from a little smaller, a hair past its
 * size and back (the row's badge, its glyph). Elsewhere it's just there.
 */
export function Pop({ children }: { children: ReactNode }) {
  const arriving = useContext(Arriving);
  const reduce = useReduceMotion();
  const s = useSharedValue(arriving && !reduce ? 0.4 : 1);
  useEffect(() => {
    if (arriving && !reduce) s.set(withDelay(90, withSpring(1, SPRINGS.release)));
  }, [arriving, reduce, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Reanimated.View style={style}>{children}</Reanimated.View>;
}

/**
 * What's inside changes to the next or the previous of something (a day in History, a step in Welcome): it comes in
 * from the side it moved toward, a short nudge on `row` that fades up from 30 %, so the eye knows which way it went.
 * `at` orders the pages: higher is later, and comes in from the right. Each page is its own view, keyed by `at`, so
 * the nudge starts on the UI thread in the frame the page is first drawn (nothing flashes in place first). Nothing
 * moves under Reduce Motion.
 */
export function Turn({
  at,
  distance = 32,
  style,
  children,
}: {
  at: number;
  distance?: number;
  style?: ViewStyle;
  children: ReactNode;
}) {
  const reduce = useReduceMotion();
  // Which way the last change went, worked out while rendering so the new page is born knowing it.
  const [turn, setTurn] = useState({ at, dir: 0 });
  if (at !== turn.at) setTurn({ at, dir: Math.sign(at - turn.at) });
  const dir = turn.dir;
  const entering =
    reduce || dir === 0
      ? undefined
      : () => {
          'worklet';
          return {
            initialValues: { opacity: 0.3, transform: [{ translateX: dir * distance }] },
            animations: {
              opacity: withSpring(1, SPRINGS.row),
              transform: [{ translateX: withSpring(0, SPRINGS.row) }],
            },
          };
        };
  return (
    <Reanimated.View key={at} entering={entering} style={style}>
      {children}
    </Reanimated.View>
  );
}
