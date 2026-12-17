// The pieces Settings and its pages share: a page with a short intro (its sections are ui/components' Section),
// and the rows on Settings that open a page (a glyph, a title, what it's set to now, a chevron).
import { type ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { Press } from '../../ui/press';
import { ScreenHeader, useHeaderDivider } from '../timeline/Clock';
import { Hairline } from '../../ui/components';
import { type Glyph } from '../../ui/glyphs';
import { Icon, Text, usePalette, SPACE, GLYPH_ROW_TEXT } from '../../ui/theme';

export function SettingsPage({
  title,
  intro,
  children,
  onBack,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
  onBack?: () => void;
}) {
  const { divider, scrollProps } = useHeaderDivider();
  const c = usePalette();
  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader divider={divider} title={title} onBack={onBack} />
      <ScrollView
        {...scrollProps}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, backgroundColor: c.paper }}
        contentContainerStyle={{ paddingHorizontal: SPACE.screen, paddingBottom: SPACE.end }}
      >
        {intro && (
          <Text variant="subheadline" tone="secondary" style={{ paddingTop: SPACE.part }}>
            {intro}
          </Text>
        )}
        {children}
      </ScrollView>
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
      <Press
        give="fade"
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={value ? `${title}, ${value}` : title}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.inset,
          minHeight: 56,
          paddingVertical: stacked ? SPACE.inset : SPACE.near,
        }}
      >
        <Icon name={glyph} role="lead" color={c.ink} />
        {stacked ? (
          <View style={{ flex: 1, gap: SPACE.part }}>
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
              <Text
                variant="subheadline"
                tone="secondary"
                numberOfLines={1}
                style={{ flexShrink: 1, textAlign: 'right' }}
              >
                {value}
              </Text>
            )}
          </>
        )}
        {!action && <Icon name="chevron" color={c.tertiary} />}
      </Press>
      {!last && <Hairline inset={GLYPH_ROW_TEXT} />}
    </>
  );
}
