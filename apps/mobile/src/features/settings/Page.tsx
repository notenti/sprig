// The pieces Settings and its pages share: a page with a short intro (its sections are ui/components' Section),
// and the rows on Settings that open a page (a glyph, a title, what it's set to now, a chevron).
import { Stack } from 'expo-router';
import { type ReactNode } from 'react';
import { Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { Press } from '../../ui/press';
import { ScreenHeader, useHeaderDivider } from '../timeline/Clock';
import { Hairline } from '../../ui/components';
import { type Glyph } from '../../ui/glyphs';
import { font, Icon, SIZES, Text, usePalette } from '../../ui/theme';

export function SettingsPage({
  title,
  intro,
  children,
  onBack,
  native,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
  onBack?: () => void;
  /** Preview: the platform's own header (iOS's large title that folds into the bar, Android's top app bar). */
  native?: boolean;
}) {
  const { divider, scrollProps } = useHeaderDivider();
  const c = usePalette();
  const scroll = (
    <ScrollView
      {...(native ? null : scrollProps)}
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
  );
  if (native) {
    // The scroll view is the screen's first view, so iOS can fold the large title into the bar as it scrolls.
    return (
      <>
        <Stack.Screen
          options={{
            headerShown: true,
            title,
            headerLargeTitle: true,
            headerBackButtonDisplayMode: 'minimal',
            headerTintColor: c.ink,
            headerShadowVisible: false,
            headerLargeTitleShadowVisible: false,
            // iOS 26 draws the bar as Liquid Glass over the page; Android's top bar is paper.
            headerTransparent: Platform.OS === 'ios',
            headerStyle: Platform.OS === 'ios' ? undefined : { backgroundColor: c.paper },
            headerTitleStyle: { ...pick(font(SIZES.body, 600)), color: c.ink },
            headerLargeTitleStyle: { ...pick(font(SIZES.largeTitle, 700)), color: c.ink },
          }}
        />
        {scroll}
      </>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <ScreenHeader divider={divider} title={title} onBack={onBack} />
      {scroll}
    </View>
  );
}

/** The header takes only a family, a size and a weight (as a string). */
function pick(f: ReturnType<typeof font>) {
  return { fontFamily: f.fontFamily as string, fontSize: f.fontSize as number, fontWeight: f.fontWeight as '600' };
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
          gap: 14,
          minHeight: 56,
          paddingVertical: stacked ? 12 : 8,
        }}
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
      {!last && <Hairline inset={38} />}
    </>
  );
}
