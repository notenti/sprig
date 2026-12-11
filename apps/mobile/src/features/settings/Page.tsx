// The pieces Settings and its pages share: a page with a short intro, titled sections between hairlines,
// and the rows on Settings that open a page (a glyph, a title, what it's set to now, a chevron).
import { type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { ScreenHeader } from '../timeline/Clock';
import { Hairline } from '../../ui/components';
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

/** A titled part of a page, with an optional footnote, closed by a hairline. */
export function Section({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  return (
    <View style={{ paddingTop: title ? 28 : 16 }}>
      {title && (
        <Text variant="title3" weight={600} accessibilityRole="header" style={{ marginBottom: 6 }}>
          {title}
        </Text>
      )}
      {children}
      {footer && (
        <Text variant="footnote" tone="secondary" style={{ marginTop: 8 }}>
          {footer}
        </Text>
      )}
      <View style={{ marginTop: 20 }}>
        <Hairline />
      </View>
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
  return (
    <>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={value ? `${title}, ${value}` : title}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}
      >
        <Icon name={glyph} role="lead" color={action ? c.moss : c.ink} />
        <Text variant="body" weight={500} color={action ? c.moss : c.ink} style={{ flex: 1 }}>
          {title}
        </Text>
        {value && (
          <Text variant="subheadline" tone="secondary" numberOfLines={1} style={{ flexShrink: 1, textAlign: 'right' }}>
            {value}
          </Text>
        )}
        {!action && <Icon name="chevron" color={c.tertiary} />}
      </Pressable>
      {!last && <Hairline inset={38} />}
    </>
  );
}
