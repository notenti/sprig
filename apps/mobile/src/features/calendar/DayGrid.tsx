// Draws a list of days (`days.ts`) as week rows, and takes every touch on them itself: a tap picks the day under the
// finger, and where `onDrag` is given, a day held for a moment starts a drag that follows the finger across the grid
// (a range in Pick dates). The days are plain views, not buttons, so a month is one touch target and 42 labels.
// VoiceOver and TalkBack still get each day as a button with its date and whether anything was logged.
import { useRef, useState } from 'react';
import { type GestureResponderEvent, View } from 'react-native';
import { haptic } from '../../ui/haptics';
import { MS } from '../../ui/physics';
import { CORNER, solid, SPACE, Text, usePalette } from '../../ui/theme';

/** A day row's height: a 44 pt touch target. */
export const ROW = 44;

/** How one day looks, worked out by the screen. */
export type DayLook = {
  /** Solid ink for a picked day (the end of a range), wash for the days between. */
  fill?: 'solid' | 'wash';
  /** Something was logged that day. */
  dot?: boolean;
  /** Today, in a heavier weight. */
  today?: boolean;
  /** A day of the next or last month, or still to come: tertiary. */
  muted?: boolean;
  /** Still to come, so it can't be picked. */
  disabled?: boolean;
};

export function DayGrid({
  days,
  look,
  onTap,
  onDrag,
  onDragEnd,
  shownRows = [0, Math.ceil(days.length / 7) - 1],
}: {
  days: number[];
  look: (day: number) => DayLook;
  onTap: (day: number) => void;
  /** A held day dragged to another: from where it was held to where the finger is. */
  onDrag?: (held: number, at: number) => void;
  onDragEnd?: () => void;
  /** The rows on screen (the others are clipped away), for screen readers. */
  shownRows?: [number, number];
}) {
  const c = usePalette();
  const on = solid(c, c.ink);
  const [width, setWidth] = useState(0);
  const touch = useRef<{ x: number; y: number; day: number | null; held: boolean; moved: boolean; at: number | null }>(
    null as never,
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rows = Math.ceil(days.length / 7);

  const dayAt = (x: number, y: number) => {
    if (width <= 0) return null;
    const col = Math.min(6, Math.max(0, Math.floor((x / width) * 7)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor(y / ROW)));
    const d = days[row * 7 + col];
    return d === undefined || look(d).disabled ? null : d;
  };
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      // Once a drag has started, the finger stays with the grid: a page or a sheet around it can't take it away.
      onResponderTerminationRequest={() => !touch.current?.held}
      onResponderGrant={(e: GestureResponderEvent) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        const day = dayAt(x, y);
        touch.current = { x, y, day, held: false, moved: false, at: day };
        stop();
        if (onDrag && day !== null)
          timer.current = setTimeout(() => {
            if (!touch.current || touch.current.moved) return;
            touch.current.held = true;
            haptic.hold();
            onDrag(day, day);
          }, MS.hold);
      }}
      onResponderMove={(e) => {
        const t = touch.current;
        if (!t) return;
        const { locationX: x, locationY: y } = e.nativeEvent;
        if (!t.held) {
          if (Math.hypot(x - t.x, y - t.y) > 10) t.moved = true;
          return;
        }
        const day = dayAt(x, y);
        if (day !== null && day !== t.at && t.day !== null) {
          t.at = day;
          haptic.select();
          onDrag?.(t.day, day);
        }
      }}
      onResponderRelease={() => {
        stop();
        const t = touch.current;
        touch.current = null as never;
        if (!t) return;
        if (t.held) onDragEnd?.();
        else if (!t.moved && t.day !== null) onTap(t.day);
      }}
      onResponderTerminate={() => {
        stop();
        if (touch.current?.held) onDragEnd?.();
        touch.current = null as never;
      }}
    >
      {Array.from({ length: rows }, (_, r) => {
        const hidden = r < shownRows[0] || r > shownRows[1];
        return (
          <View
            key={r}
            style={{ flexDirection: 'row', height: ROW }}
            accessibilityElementsHidden={hidden}
            importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
          >
            {days.slice(r * 7, r * 7 + 7).map((d) => {
              const l = look(d);
              const date = new Date(d);
              return (
                <View
                  key={d}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={`${date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}${l.dot || l.disabled ? '' : ', nothing logged'}`}
                  accessibilityState={{ selected: !!l.fill, disabled: !!l.disabled }}
                  onAccessibilityTap={() => !l.disabled && onTap(d)}
                  style={{ flex: 1, padding: SPACE.part }}
                >
                  <View
                    style={{
                      flex: 1,
                      borderRadius: CORNER,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: l.fill === 'solid' ? on.fill : l.fill === 'wash' ? c.wash : 'transparent',
                    }}
                  >
                    <Text
                      variant="subheadline"
                      figures
                      weight={l.fill === 'solid' || l.today ? 600 : 400}
                      color={l.fill === 'solid' ? on.ink : l.muted ? c.tertiary : c.ink}
                    >
                      {date.getDate()}
                    </Text>
                    {l.dot && (
                      <View
                        style={{
                          position: 'absolute',
                          bottom: 5,
                          width: 4,
                          height: 4,
                          borderRadius: 2,
                          backgroundColor: l.fill === 'solid' ? on.ink : l.muted ? c.tertiary : c.secondary,
                        }}
                      />
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

/** The weekday letters over a grid, from the phone's first day. */
export function Weekdays({ names }: { names: string[] }) {
  return (
    <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {names.map((w, k) => (
        <Text
          key={k}
          variant="caption"
          tone="secondary"
          style={{ flex: 1, textAlign: 'center', paddingBottom: SPACE.near }}
        >
          {w}
        </Text>
      ))}
    </View>
  );
}
