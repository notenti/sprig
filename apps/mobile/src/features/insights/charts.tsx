// Small shared pieces for the Log's charts and the growth charts: hour labels, numbers, a paler color,
// a titled section and a link row.
import { type ReactNode } from 'react';
import { View } from 'react-native';
import { Press } from '../../ui/press';
import { uses24Hour } from '../../data/format';
import { Hairline, SectionHead } from '../../ui/components';
import { Icon, Text, usePalette, SPACE } from '../../ui/theme';

/** "12a", "6a", "12p", "6p" (or "00", "06", "12", "18"): short enough to sit under narrow hourly bars. */
export function shortHour(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  if (uses24Hour()) return String(h).padStart(2, '0');
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h < 12 ? `${h}a` : `${h - 12}p`;
}

/** Up to one decimal, no trailing zero: "7", "7.5". */
export const number = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });

/** A paler step of a color, mixed toward the background (formula on top of breast milk; naps under night sleep). */
export function lighter(hex: string, by: number, toward: string) {
  const n = parseInt(hex.slice(1, 7), 16);
  const t = parseInt(toward.slice(1, 7), 16);
  const ch = (x: number, s: number) => (x >> s) & 255;
  const mix = (s: number) => Math.round(ch(n, s) + (ch(t, s) - ch(n, s)) * by);
  const r = mix(16),
    g = mix(8),
    b = mix(0);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

// MARK: Card

/** A titled section, divided from the next by a hairline: no card chrome. */
/** `nested`: a chart inside a section (Baby › Growth's Weight, Length, Head), so its title is a sub-heading. */
export function Card({
  title,
  subtitle,
  accessory,
  nested,
  children,
}: {
  title: string;
  subtitle?: string;
  accessory?: ReactNode;
  nested?: boolean;
  children: ReactNode;
}) {
  return (
    <View>
      <View style={{ paddingVertical: SPACE.apart, gap: SPACE.part }}>
        {nested ? (
          <View style={{ gap: SPACE.part, marginBottom: SPACE.near }}>
            <Text variant="title3" weight={600} accessibilityRole="header">
              {title}
            </Text>
            {subtitle && (
              <Text variant="subheadline" tone="secondary" figures>
                {subtitle}
              </Text>
            )}
          </View>
        ) : (
          <SectionHead title={title} sub={subtitle} />
        )}
        {/* Under the heading, not beside it, so a long title is never cut off. */}
        {accessory && <View style={{ paddingBottom: SPACE.near }}>{accessory}</View>}
        {children}
      </View>
      <Hairline />
    </View>
  );
}

/** A row that opens somewhere else, such as the day timeline. */
export function LinkRow({ title, subtitle, onPress }: { title: string; subtitle: string; onPress: () => void }) {
  const c = usePalette();
  return (
    <Press
      give="fade"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      style={{
        minHeight: 56,
        paddingVertical: SPACE.near,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.inset,
      }}
    >
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="body" weight={600}>
          {title}
        </Text>
        <Text variant="footnote" tone="secondary">
          {subtitle}
        </Text>
      </View>
      <Icon name="chevron" color={c.tertiary} />
    </Press>
  );
}
