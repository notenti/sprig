// The pieces Settings and its pages share. A settings page is `grouped`: its rows sit on soft panels (`SettingsGroup`)
// on a quieter ground, a few rows to a panel, with space between panels instead of headings (the ui skill §3, the one
// place rows are boxed). A row opens a page (`SettingsRow`: a glyph, a title, what it's set to now, a chevron), picks
// one of a few choices from a menu at the row (`SettingsChoice`: the title, the choice under it), or flips a switch
// (`SettingsSwitch`). Pages that aren't settings (Freezer, Medicines) use `SettingsPage` flat, on paper.
import { MenuView } from '@react-native-menu/menu';
import { Children, createContext, isValidElement, useContext, type ReactNode } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { light, type Palette } from '../../ui/palette';
import { Press } from '../../ui/press';
import { ScreenHeader, useHeaderDivider } from '../timeline/Clock';
import { Hairline, Toggle } from '../../ui/components';
import { type Glyph } from '../../ui/glyphs';
import { GroundScope, Icon, RaisedScope, Text, usePalette, SPACE, GLYPH_ROW_TEXT, PANEL } from '../../ui/theme';

/** The page behind a grouped page's panels, and the panels: in light a grey ground under white panels, in dark and
 *  Midnight the page's own black under lighter panels, so a panel always reads as raised. */
export function settingsLook(c: Palette) {
  const lit = c === light;
  return { ground: lit ? c.wash : c.paper, surface: lit ? c.paper : c.wash };
}

/** The line of ground between two rows of a panel. */
const SEAM = 2; // drawn: the seam between a panel's rows, as thin as a line

export function SettingsPage({
  title,
  intro,
  children,
  onBack,
  grouped,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
  onBack?: () => void;
  grouped?: boolean;
}) {
  const { divider, scrollProps } = useHeaderDivider();
  const c = usePalette();
  const bg = grouped ? settingsLook(c).ground : c.paper;
  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      {grouped ? (
        <GroundScope>
          <ScreenHeader divider={divider} title={title} onBack={onBack} />
        </GroundScope>
      ) : (
        <ScreenHeader divider={divider} title={title} onBack={onBack} />
      )}
      <ScrollView
        {...scrollProps}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, backgroundColor: bg }}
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

const InGroup = createContext(false);

/**
 * A panel of rows: each row on the panel, a thin seam of the ground between them. `label` is a small grey line above
 * it (for a page with more than one kind of thing, never on Settings itself), `footer` a note under it.
 */
export function SettingsGroup({
  label,
  footer,
  first,
  children,
}: {
  label?: string;
  footer?: string;
  /** The first group on a page sits a step closer to the title. */
  first?: boolean;
  children: ReactNode;
}) {
  const c = usePalette();
  const { ground, surface } = settingsLook(c);
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={{ paddingTop: first ? SPACE.group : SPACE.apart }}>
      {label && (
        <Text
          variant="footnote"
          weight={600}
          tone="secondary"
          accessibilityRole="header"
          style={{ paddingHorizontal: SPACE.group, paddingBottom: SPACE.near }}
        >
          {label}
        </Text>
      )}
      {rows.length > 0 && (
        <View style={{ borderRadius: PANEL, overflow: 'hidden', backgroundColor: ground, rowGap: SEAM }}>
          <InGroup.Provider value>
            <RaisedScope>
              {rows.map((row, i) => (
                <View key={i} style={{ backgroundColor: surface }}>
                  {row}
                </View>
              ))}
            </RaisedScope>
          </InGroup.Provider>
        </View>
      )}
      {footer && (
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: SPACE.group, paddingTop: SPACE.near }}>
          {footer}
        </Text>
      )}
    </View>
  );
}

/** A row's box: inside a panel it keeps `SPACE.group` from the panel's edge; on a flat page it runs to the margin. */
function useRowBox(stacked = false) {
  const grouped = useContext(InGroup);
  return {
    grouped,
    style: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: SPACE.inset,
      minHeight: 56,
      paddingVertical: grouped || stacked ? SPACE.inset : SPACE.near,
      paddingHorizontal: grouped ? SPACE.group : 0,
    },
  };
}

/** Free content on a panel (Sharing's state and its buttons), `SPACE.group` in from its edge. */
export function SettingsBlock({ children }: { children: ReactNode }) {
  return <View style={{ padding: SPACE.group }}>{children}</View>;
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
  glyph?: Glyph;
  title: string;
  value?: string;
  onPress: () => void;
  action?: boolean;
  last?: boolean;
}) {
  const c = usePalette();
  // At the largest text sizes the value goes under the title, so neither is squeezed to a letter a line.
  const stacked = useWindowDimensions().fontScale > 1.35;
  const { grouped, style } = useRowBox(stacked);
  return (
    <>
      <Press
        give="fade"
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={value ? `${title}, ${value}` : title}
        style={style}
      >
        {glyph && <Icon name={glyph} role="lead" color={c.ink} />}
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
      {!grouped && !last && <Hairline inset={glyph ? GLYPH_ROW_TEXT : 0} />}
    </>
  );
}

/** A title, and under it a line in grey: what a row is set to, or what it does. */
function Titled({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={{ flex: 1, gap: SPACE.part }}>
      <Text variant="body" weight={500}>
        {title}
      </Text>
      {sub && (
        <Text variant="subheadline" tone="secondary">
          {sub}
        </Text>
      )}
    </View>
  );
}

/** A row that picks one of a few choices: the title, the choice under it. A tap opens the menu right at the row. */
export function SettingsChoice<T extends string | number>({
  title,
  value,
  options,
  onChange,
}: {
  title: string;
  value: T;
  options: readonly { value: T; title: string }[];
  onChange: (value: T) => void;
}) {
  const c = usePalette();
  const { style } = useRowBox();
  const chosen = options.find((o) => o.value === value)?.title;
  return (
    <MenuView
      title={title}
      themeVariant={c === light ? 'light' : 'dark'}
      actions={options.map((o) => ({
        id: String(o.value),
        title: o.title,
        state: o.value === value ? 'on' : 'off',
      }))}
      onPressAction={({ nativeEvent }) => {
        const picked = options.find((o) => String(o.value) === nativeEvent.event);
        if (picked && picked.value !== value) onChange(picked.value);
      }}
    >
      {/* A plain view: the menu takes the touch itself, so a Pressable here would swallow it. */}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${chosen ?? ''}`}
        accessibilityHint="Opens the choices"
        style={style}
      >
        <Titled title={title} sub={chosen} />
      </View>
    </MenuView>
  );
}

/** A row with a switch at its end, and an optional line under the title that says what it does. */
export function SettingsSwitch({
  title,
  sub,
  value,
  onChange,
  label,
}: {
  title: string;
  sub?: string;
  value: boolean;
  onChange: (on: boolean) => void;
  /** What a screen reader calls the switch, when the title alone doesn't say. */
  label?: string;
}) {
  const { style } = useRowBox();
  return (
    <View style={style}>
      <Titled title={title} sub={sub} />
      <Toggle accessibilityLabel={label ?? title} value={value} onValueChange={onChange} />
    </View>
  );
}

/** A row with any control at its end (a time field), and an optional line under the title. */
export function SettingsItem({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  const { style } = useRowBox();
  return (
    <View style={style}>
      <Titled title={title} sub={sub} />
      {children}
    </View>
  );
}
