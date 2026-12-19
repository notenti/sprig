// Months side by side: swipe for the month before or after, or use the arrows over it, which slide the same way.
// Only three months are ever built (the one shown and its neighbours); once a swipe lands, the shown month moves and
// the pages are recentred under it. Nothing past `latest` is built, so the next arrow and the swipe stop there.
import { type ComponentRef, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { haptic } from '../../ui/haptics';
import { RoundButton } from '../../ui/components';
import { SPACE, Text } from '../../ui/theme';
import { addMonths } from './days';

/** The month's name and arrows: as tall as the arrows. */
export const TITLE = 44;

export function MonthPager({
  month,
  onMonth,
  latest,
  below,
  above,
  children,
}: {
  /** The first of the month shown. */
  month: number;
  onMonth: (month: number) => void;
  /** The first of the last month there is to show. */
  latest: number;
  /** The month's name and arrows under the days (History's strip, near the thumb) instead of over them. */
  below?: boolean;
  /** What sits over the pages and doesn't move with them: the weekday letters. */
  above?: ReactNode;
  children: (month: number) => ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  // Set once a page has landed, until the pages are recentred: the scroll events still arriving don't step twice.
  const stepping = useRef(false);
  const hasNext = addMonths(month, 1) <= latest;
  const pages = [addMonths(month, -1), month, ...(hasNext ? [addMonths(month, 1)] : [])];
  // A new month (from a swipe, an arrow, or the screen): the middle page is it, so sit on it without moving.
  useLayoutEffect(() => {
    if (width > 0) pager.current?.scrollTo({ x: width, animated: false });
    stepping.current = false;
  }, [month, width]);
  const landed = (x: number) => {
    if (width <= 0 || stepping.current) return;
    if (x <= 1) {
      stepping.current = true;
      haptic.select();
      onMonth(addMonths(month, -1));
    } else if (hasNext && x >= 2 * width - 1) {
      stepping.current = true;
      haptic.select();
      onMonth(addMonths(month, 1));
    }
  };
  const title = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        height: TITLE,
        ...(below ? { marginTop: SPACE.near } : { marginBottom: SPACE.inset }),
      }}
    >
      <Text variant="body" weight={600} style={{ flex: 1 }} accessibilityRole="header">
        {new Date(month).toLocaleDateString([], { month: 'long', year: 'numeric' })}
      </Text>
      <View style={{ flexDirection: 'row', gap: SPACE.near }}>
        <RoundButton
          glyph="previous"
          label="Previous month"
          onPress={() => pager.current?.scrollTo({ x: 0, animated: true })}
        />
        <RoundButton
          glyph="chevron"
          label="Next month"
          onPress={() => pager.current?.scrollTo({ x: 2 * width, animated: true })}
          disabled={!hasNext}
        />
      </View>
    </View>
  );
  return (
    <View>
      {!below && title}
      {above}
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {/* Until its width is known the shown month stands alone, so the days are there on the first frame. */}
        {width === 0 && children(month)}
        {width > 0 && (
          <ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: width, y: 0 }}
            scrollEventThrottle={16}
            onScroll={(e) => landed(e.nativeEvent.contentOffset.x)}
            onMomentumScrollEnd={(e) => landed(e.nativeEvent.contentOffset.x)}
          >
            {pages.map((m) => (
              <View
                key={m}
                style={{ width }}
                accessibilityElementsHidden={m !== month}
                importantForAccessibility={m === month ? 'auto' : 'no-hide-descendants'}
              >
                {children(m)}
              </View>
            ))}
          </ScrollView>
        )}
      </View>
      {below && title}
    </View>
  );
}
