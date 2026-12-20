// Settings › Appearance: light, dark or Midnight, each shown as a little picture of the screen, and Midnight during the
// baby's night (Settings › Baby's night: the household's hours, so the room dims when the baby's night starts).
import { View } from 'react-native';
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { ROW_LAYOUT } from '../../ui/arrive';
import { MS } from '../../ui/physics';
import { nightText, useNightHours } from '../../data/night';
import { updateSettings, useSettings, type Appearance } from '../../data/settings';
import { APPEARANCE_NOTES, APPEARANCE_TITLES } from '../../features/settings/display';
import { SettingsGroup, SettingsPage, SettingsSwitch } from '../../features/settings/Page';
import { dark, light, midnight, type Palette } from '../../ui/palette';
import { Press } from '../../ui/press';
import Svg, { Circle, ClipPath, Defs, G, Polygon, Rect } from 'react-native-svg';
import { CORNER, Text, useReduceMotion, usePalette, SPACE } from '../../ui/theme';

const LOOKS: readonly Appearance[] = ['system', 'light', 'dark', 'midnight'];

export default function AppearanceSettings() {
  const settings = useSettings();
  const night = useNightHours();
  // Only where it changes something: Light keeps the day look all night, Midnight is already on.
  const canSchedule = settings.appearance !== 'light' && settings.appearance !== 'midnight';
  const reduce = useReduceMotion();
  return (
    <SettingsPage title="Appearance" grouped>
      <SettingsGroup first footer={APPEARANCE_NOTES[settings.appearance]}>
        <View
          accessibilityRole="radiogroup"
          style={{ flexDirection: 'row', justifyContent: 'space-between', padding: SPACE.group }}
        >
          {LOOKS.map((look) => (
            <Look
              key={look}
              look={look}
              selected={settings.appearance === look}
              onPress={() => updateSettings({ appearance: look })}
            />
          ))}
        </View>
      </SettingsGroup>
      {canSchedule && (
        <Reanimated.View
          entering={reduce ? undefined : FadeIn.duration(MS.fade)}
          exiting={reduce ? undefined : FadeOut.duration(120)}
          layout={reduce ? undefined : ROW_LAYOUT}
        >
          <SettingsGroup>
            <SettingsSwitch
              title="Midnight during the night"
              // No-break spaces keep the hours on one line.
              sub={`Dim and warm in the baby’s night, ${nightText(night).replace(/ /g, '\u00A0')}`}
              value={settings.midnightAtNight}
              onChange={(midnightAtNight) => updateSettings({ midnightAtNight })}
            />
          </SettingsGroup>
        </Reanimated.View>
      )}
    </SettingsPage>
  );
}

/** Swatch size: a phone screen turned on its side, small enough for four in a row. */
const W = 64;
const H = 46;
/** The ring around the chosen one: its line, and the gap inside it. */
const RING = 2; // drawn: the selected look's ring
const GAP = 2; // drawn: between the ring and the picture

/** One look: a little screen in its colors (System is light and dark split corner to corner), and its name. */
function Look({ look, selected, onPress }: { look: Appearance; selected: boolean; onPress: () => void }) {
  const c = usePalette();
  return (
    <Press
      give="fade"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={APPEARANCE_TITLES[look]}
      style={{ alignItems: 'center', gap: SPACE.near }}
    >
      <View
        style={{
          borderRadius: CORNER + RING + GAP,
          borderWidth: RING,
          borderColor: selected ? c.ink : 'transparent',
          padding: GAP,
        }}
      >
        <View
          style={{
            width: W,
            height: H,
            borderRadius: CORNER,
            overflow: 'hidden',
          }}
        >
          <Svg width={W} height={H}>
            <Defs>
              <ClipPath id="lower">
                <Polygon points={`${W},0 ${W},${H} 0,${H}`} />
              </ClipPath>
            </Defs>
            {look === 'system' ? (
              <>
                <Screen p={light} />
                <G clipPath="url(#lower)">
                  <Screen p={dark} />
                </G>
              </>
            ) : (
              <Screen p={look === 'light' ? light : look === 'dark' ? dark : midnight} />
            )}
            {/* A white screen's edge, so it doesn't melt into a white panel. */}
            <Rect x={0.5} y={0.5} width={W - 1} height={H - 1} rx={CORNER - 0.5} fill="none" stroke={c.hairline} />
          </Svg>
        </View>
      </View>
      <Text variant="footnote" weight={selected ? 600 : 400} tone={selected ? undefined : 'secondary'}>
        {APPEARANCE_TITLES[look]}
      </Text>
    </Press>
  );
}

/** A screen in a palette, drawn on the swatch's own grid: two lines of text and a dot, in its paper and ink. */
function Screen({ p }: { p: Palette }) {
  return (
    <G>
      <Rect width={W} height={H} fill={p.paper} />
      <Rect x={9} y={10} width={28} height={3} rx={1.5} fill={p.ink} />
      <Rect x={9} y={17} width={18} height={3} rx={1.5} fill={p.ink} opacity={0.5} />
      <Circle cx={W - 14} cy={H - 14} r={5} fill={p.ink} />
    </G>
  );
}
