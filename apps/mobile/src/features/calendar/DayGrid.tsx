// Draws a list of days (`days.ts`) as week rows, and takes every touch on them itself: a tap picks the day under the
// finger. The days are plain views, not buttons, so a month is one touch target and 42 labels.
// VoiceOver and TalkBack still get each day as a button with its date and whether anything was logged.
import { useRef, useState } from 'react';
import { type GestureResponderEvent, View } from 'react-native';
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
  shownRows = [0, Math.ceil(days.length / 7) - 1],
}: {
  days: number[];
  look: (day: number) => DayLook;
  onTap: (day: number) => void;
  /** The rows on screen (the others are clipped away), for screen readers. */
  shownRows?: [number, number];
}) {
  const c = usePalette();
  const on = solid(c, c.ink);
  const [width, setWidth] = useState(0);
  // Where the finger landed and on which day; a finger that moves off is a swipe (the months), not a tap.
  const touch = useRef<{ x: number; y: number; day: number | null } | null>(null);
  const rows = Math.ceil(days.length / 7);

  const dayAt = (x: number, y: number) => {
    if (width <= 0) return null;
    const col = Math.min(6, Math.max(0, Math.floor((x / width) * 7)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor(y / ROW)));
    const d = days[row * 7 + col];
    return d === undefined || look(d).disabled ? null : d;
  };

  return (
    <View
      // The grid takes the touch, not the day under the finger, so the finger's place is measured across the grid.
      pointerEvents="box-only"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(e: GestureResponderEvent) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        touch.current = { x, y, day: dayAt(x, y) };
      }}
      onResponderMove={(e) => {
        const t = touch.current;
        if (t && Math.hypot(e.nativeEvent.locationX - t.x, e.nativeEvent.locationY - t.y) > 10) touch.current = null;
      }}
      onResponderRelease={() => {
        const t = touch.current;
        touch.current = null;
        if (t?.day != null) onTap(t.day);
      }}
      onResponderTerminate={() => {
        touch.current = null;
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
