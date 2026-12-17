// One question of Welcome's walk-through (src/features/welcome/Questions.tsx): Back and how far along it is, a large
// question, what answers it, and at the foot the main button with a quiet way past it. The foot sits on the keyboard
// (Welcome avoids it), so a name being typed is never under it.
import { type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { HeaderIcon, useHeaderDivider } from '../timeline/Clock';
import { LineButton } from '../../ui/components';
import { Press } from '../../ui/press';
import { type Glyph } from '../../ui/glyphs';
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
        <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= at ? c.ink : c.hairline }} />
      ))}
    </View>
  );
}

/** A main button's label: body size and semibold, so it holds its own under a large title. */
export function Big({ title, glyph, color }: { title: string; glyph?: Glyph; color?: string }) {
  const c = usePalette();
  const ink = color ?? c.ink;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.near }}>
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
      style={{ minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text variant="body" weight={600} tone="secondary">
        {title}
      </Text>
    </Press>
  );
}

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
}) {
  const c = usePalette();
  const { divider, scrollProps } = useHeaderDivider();
  const body = (
    <>
      <Text variant="largeTitle" weight={700} accessibilityRole="header" style={{ paddingTop: SPACE.group }}>
        {title}
      </Text>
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset, paddingBottom: SPACE.near }}>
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
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: SPACE.apart }}
          {...scrollProps}
        >
          {body}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{body}</View>
      )}
      <View style={{ gap: SPACE.part, paddingTop: SPACE.near }}>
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
        {quiet && <Quiet {...quiet} />}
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
  return (
    <Press
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: !!on }}
      accessibilityLabel={sub ? `${title}, ${sub}` : title}
      fill={{ rest: on ? c.paper : c.wash, pressed: c.hairline }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.group,
        minHeight: 80,
        paddingHorizontal: SPACE.group,
        paddingVertical: SPACE.inset,
        borderRadius: 18,
        borderWidth: 2,
        borderColor: on ? c.ink : 'transparent',
        marginBottom: SPACE.inset,
      }}
    >
      {lead}
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="body" weight={600}>
          {title}
        </Text>
        {sub && (
          <Text variant="footnote" tone="secondary">
            {sub}
          </Text>
        )}
      </View>
    </Press>
  );
}
