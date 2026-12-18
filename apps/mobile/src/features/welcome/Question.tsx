// One question of Welcome's walk-through (src/features/welcome/Questions.tsx): Back and how far along it is, a large
// question, what answers it, and at the foot the main button with a quiet way past it. The foot sits on the keyboard
// (Welcome avoids it), so a name being typed is never under it; the quiet way past steps aside while it's up, and the
// field being typed in is scrolled into the room that's left (`useReveal`).
import { createContext, useCallback, useContext, type ComponentRef, useEffect, useRef, type ReactNode } from 'react';
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { HeaderIcon, useHeaderDivider } from '../timeline/Clock';
import { Sprout, type SproutHandle, type SproutMood } from '../sprout/Sprout';
import { LineButton } from '../../ui/components';
import { useKeyboardUp } from '../../ui/keyboard';
import { Press } from '../../ui/press';
import { type Glyph } from '../../ui/glyphs';
import { pressedSolid } from '../../ui/palette';
import { Icon, solid, SPACE, Text, usePalette } from '../../ui/theme';

/** How far along the questions are: a short line per question, the ones done in ink. */
function Progress({ at, of }: { at: number; of: number }) {
  const c = usePalette();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Question ${at + 1} of ${of}`}
      style={{ flex: 1, flexDirection: 'row', gap: SPACE.part }}
    >
      {Array.from({ length: of }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: 4,
            borderRadius: 2,
            backgroundColor: i <= at ? c.ink : c.hairline,
          }}
        />
      ))}
    </View>
  );
}

/** A main button's label: body size and semibold, so it holds its own under a large title. */
export function Big({ title, glyph, color }: { title: string; glyph?: Glyph; color?: string }) {
  const c = usePalette();
  const ink = color ?? c.ink;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: SPACE.near,
      }}
    >
      {glyph && <Icon name={glyph} text="body" color={ink} />}
      <Text variant="body" weight={600} color={ink}>
        {title}
      </Text>
    </View>
  );
}

/** A quiet text button under the main one: Not now, Skip, Bring your history. */
export function Quiet({ title, onPress, hint }: { title: string; onPress: () => void; hint?: string }) {
  const c = usePalette();
  return (
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={hint}
      fill={{ rest: `${c.wash}00`, pressed: c.wash }}
      style={{
        minHeight: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text variant="body" weight={600} tone="secondary">
        {title}
      </Text>
    </Press>
  );
}

const Reveal = createContext<() => void>(() => undefined);

/** For a field's onFocus: scrolls it into what's left above the keyboard once that's settled. */
export const useReveal = () => useContext(Reveal);

export function Question({
  at,
  of,
  onBack,
  title,
  sub,
  children,
  main,
  quiet,
  scroll = true,
  sprout,
}: {
  at: number;
  of: number;
  onBack: () => void;
  title: string;
  sub?: string;
  children?: ReactNode;
  /** The main button; none when a tap on an answer goes on by itself. */
  main?: { title: string; onPress: () => void; disabled?: boolean };
  quiet?: { title: string; onPress: () => void; hint?: string };
  scroll?: boolean;
  /** Sprout beside the title, in this mood, watching where the parent taps. Only on a page with no baby's face. */
  sprout?: SproutMood;
}) {
  const c = usePalette();
  const guide = useRef<SproutHandle>(null);
  const watch = sprout
    ? { onTouchStart: (e: GestureResponderEvent) => guide.current?.lookAt(e.nativeEvent.pageX, e.nativeEvent.pageY) }
    : {};
  const { divider, scrollProps } = useHeaderDivider();
  const keyboard = useKeyboardUp();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const reveal = useCallback(() => {
    // After the keyboard and Welcome's room for it have settled.
    setTimeout(() => {
      const field = TextInput.State.currentlyFocusedInput();
      const view = scroller.current;
      if (!field || !view) return;
      view.measureInWindow((_x, top, _w, height) =>
        field.measureInWindow((_fx, y, _fw, h) => {
          const below = y + h + SPACE.group - (top + height);
          const above = top + SPACE.near - y;
          if (below > 0) view.scrollTo({ y: offset.current + below, animated: true });
          else if (above > 0)
            view.scrollTo({
              y: Math.max(0, offset.current - above),
              animated: true,
            });
        }),
      );
    }, 300);
  }, []);
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', reveal);
    return () => sub.remove();
  }, [reveal]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
    scrollProps.onScroll(e);
  };
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.inset, paddingTop: SPACE.group }}>
        <Text variant="largeTitle" weight={700} accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Text>
        {sprout && <Sprout ref={guide} mood={sprout} size={64} greet />}
      </View>
      {sub && (
        <Text variant="body" tone="secondary" style={{ paddingTop: SPACE.near }}>
          {sub}
        </Text>
      )}
      <View style={{ paddingTop: SPACE.section }}>{children}</View>
    </>
  );
  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.inset,
          paddingBottom: SPACE.near,
        }}
      >
        <HeaderIcon glyph="back" label="Back" onPress={onBack} />
        <Progress at={at} of={of} />
        <View style={{ width: 44 }} />
        {divider && (
          <View
            style={{
              position: 'absolute',
              left: -SPACE.screen,
              right: -SPACE.screen,
              bottom: 0,
              height: StyleSheet.hairlineWidth,
              backgroundColor: c.hairline,
            }}
          />
        )}
      </View>
      {scroll ? (
        <ScrollView
          ref={scroller}
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingBottom: keyboard ? SPACE.group : SPACE.apart,
          }}
          {...scrollProps}
          onScroll={onScroll}
        >
          <View {...watch}>
            <Reveal.Provider value={reveal}>{body}</Reveal.Provider>
          </View>
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }} {...watch}>
          {body}
        </View>
      )}
      <View style={{ gap: SPACE.part, paddingTop: SPACE.near }} {...watch}>
        {main && (
          <LineButton
            look={main.disabled ? undefined : { kind: 'solid', color: c.ink }}
            disabled={main.disabled}
            onPress={main.onPress}
            style={{ minHeight: 52 }}
          >
            <Big title={main.title} color={main.disabled ? c.tertiary : solid(c, c.ink).ink} />
          </LineButton>
        )}
        {quiet && !keyboard && <Quiet {...quiet} />}
      </View>
    </>
  );
}

/** A big answer to tap: a row with what it shows on the left (faces, a badge) and its words. */
export function Answer({
  lead,
  title,
  sub,
  on,
  onPress,
}: {
  lead?: ReactNode;
  title: string;
  sub?: string;
  on?: boolean;
  onPress: () => void;
}) {
  const c = usePalette();
  // Picked is solid in ink, as a picked chip is (`Choices`); the rest sit on the wash.
  const picked = solid(c, c.ink);
  return (
    <Press
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: !!on }}
      accessibilityLabel={sub ? `${title}, ${sub}` : title}
      fill={{
        rest: on ? picked.fill : c.wash,
        pressed: on ? pressedSolid(c, c.ink) : c.hairline,
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.group,
        minHeight: 80,
        paddingHorizontal: SPACE.group,
        paddingVertical: SPACE.inset,
        borderRadius: 18,
        marginBottom: SPACE.inset,
      }}
    >
      {lead}
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="body" weight={600} color={on ? picked.ink : undefined}>
          {title}
        </Text>
        {sub && (
          <Text variant="footnote" tone={on ? undefined : 'secondary'} color={on ? picked.ink : undefined}>
            {sub}
          </Text>
        )}
      </View>
    </Press>
  );
}
