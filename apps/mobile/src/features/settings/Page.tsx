// The pieces Settings and its pages share: a page with a short intro, sections between hairlines,
// and the rows on Settings that open a page (a glyph, a title, what it's set to now, a chevron).
import { type ReactNode } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { ScreenHeader } from '../timeline/Clock';
import { Hairline, SectionHead } from '../../ui/components';
import { type Glyph } from '../../ui/glyphs';
import { Icon, Text, usePalette } from '../../ui/theme';

export function SettingsPage({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  const c = usePalette();
  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader title={title} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ flex: 1, backgroundColor: c.paper }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
      >
        {intro && (
          <Text variant="subheadline" tone="secondary" style={{ paddingTop: 4 }}>
            {intro}
          </Text>
        )}
        {children}
      </ScrollView>
    </View>
  );
}

/** A part of a page, as on Today (the `ui` skill): hairline, then a heading with an optional status line, then rows. */
export function Section({ title, sub, footer, children }: { title?: string; sub?: string; footer?: string; children: ReactNode }) {
  return (
    <View style={{ paddingTop: 16, paddingBottom: 12 }}>
      <Hairline />
      <View style={{ height: title ? 18 : 8 }} />
      {title && <SectionHead title={title} sub={sub} />}
      {children}
      {footer && (
        <Text variant="footnote" tone="secondary" style={{ marginTop: 8 }}>
          {footer}
        </Text>
      )}
    </View>
  );
}

/** A row on Settings. With `value` it opens a page and shows what that page is set to; `action` rows do it at once. */
export function SettingsRow({
  glyph,
  title,
  value,
  onPress,
  action,
  last,
}: {
  glyph: Glyph;
  title: string;
  value?: string;
  onPress: () => void;
  action?: boolean;
  last?: boolean;
}) {
  const c = usePalette();
  // At the largest text sizes the value goes under the title, so neither is squeezed to a letter a line.
  const stacked = useWindowDimensions().fontScale > 1.35;
  return (
    <>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={value ? `${title}, ${value}` : title}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: stacked ? 12 : 8, opacity: pressed ? 0.6 : 1 })}
      >
        <Icon name={glyph} role="lead" color={c.ink} />
        {stacked ? (
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="body" weight={500} color={c.ink}>
              {title}
            </Text>
            {value && (
              <Text variant="subheadline" tone="secondary">
                {value}
              </Text>
            )}
          </View>
        ) : (
          <>
            <Text variant="body" weight={500} color={c.ink} style={{ flex: 1 }}>
              {title}
            </Text>
            {value && (
              <Text variant="subheadline" tone="secondary" numberOfLines={1} style={{ flexShrink: 1, textAlign: 'right' }}>
                {value}
              </Text>
            )}
          </>
        )}
        {!action && <Icon name="chevron" color={c.tertiary} />}
      </Pressable>
      {!last && <Hairline inset={38} />}
    </>
  );
}
