// A chart's days as one tap area over it, in place of a button a day: tapping opens the day under the finger, and
// VoiceOver and TalkBack move through the days with swipes up and down (an adjustable control) and open one with a
// double tap. One view however many days there are, so changing range doesn't tear down and rebuild a button a day.
import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { usePalette } from '../../ui/theme';

export function DayTaps({
  count,
  gap = 0,
  label,
  can,
  onOpen,
  hint,
  style,
}: {
  count: number;
  /** Points between columns, as the chart under it draws them. */
  gap?: number;
  /** What a column is, for VoiceOver; only worked out for the column it's on. */
  label: (i: number) => string;
  /** Whether a column opens (days still to come don't). */
  can: (i: number) => boolean;
  onOpen: (i: number) => void;
  hint: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = usePalette();
  const [width, setWidth] = useState(0);
  const [pressed, setPressed] = useState<number | null>(null);
  const [focus, setFocus] = useState(() => lastOpen(count, can));
  const at = (x: number) =>
    width > 0 && count > 0 ? Math.max(0, Math.min(count - 1, Math.floor((x / (width + gap)) * count))) : null;
  const col = (width + gap) / Math.max(count, 1);
  const f = Math.min(focus, count - 1);
  return (
    <Pressable
      style={[StyleSheet.absoluteFill, style]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onPressIn={(e) => {
        const i = at(e.nativeEvent.locationX);
        setPressed(i !== null && can(i) ? i : null);
      }}
      onPressOut={() => setPressed(null)}
      onPress={(e) => {
        const i = at(e.nativeEvent.locationX);
        if (i !== null && can(i)) onOpen(i);
      }}
      accessibilityRole="adjustable"
      accessibilityValue={{ text: count > 0 ? label(f) : '' }}
      accessibilityHint={hint}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'increment') setFocus(Math.min(count - 1, f + 1));
        else if (e.nativeEvent.actionName === 'decrement') setFocus(Math.max(0, f - 1));
        else if (can(f)) onOpen(f);
      }}
    >
      {pressed !== null && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: pressed * col,
            width: col - gap,
            borderRadius: 6,
            backgroundColor: c.hairline,
            opacity: 0.5,
          }}
        />
      )}
    </Pressable>
  );
}

/** VoiceOver starts on the latest day that has come. */
function lastOpen(count: number, can: (i: number) => boolean) {
  for (let i = count - 1; i >= 0; i--) if (can(i)) return i;
  return 0;
}
