// "Sign in with Google" as Google's branding guidelines draw it: the four-color "G" mark, Roboto Medium (Android's
// own system font), and Google's light or dark fill and outline. Like Apple's native button beside it, it's the
// one place Sprig uses another company's mark and colors, so they're fixed here rather than in the palette:
// https://developers.google.com/identity/branding-guidelines
import { Platform, Text, useColorScheme, View } from 'react-native';
import { Press } from '../../ui/press';
import Svg, { Path } from 'react-native-svg';
import { CORNER, SPACE } from '../../ui/theme';

const LOOK = {
  light: { fill: '#FFFFFF', stroke: '#747775', text: '#1F1F1F' },
  dark: { fill: '#131314', stroke: '#8E918F', text: '#E3E3E3' },
} as const;

export function GoogleSignInButton({ onPress }: { onPress: () => void }) {
  const look = LOOK[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Sign in with Google"
      style={{
        height: 48,
        borderRadius: CORNER,
        borderWidth: 1,
        borderColor: look.stroke,
        backgroundColor: look.fill,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: SPACE.near,
      }}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <GoogleMark size={20} />
      </View>
      <Text
        maxFontSizeMultiplier={1.4}
        style={{
          color: look.text,
          fontSize: 15,
          fontFamily: Platform.OS === 'android' ? 'sans-serif-medium' : undefined,
          fontWeight: Platform.OS === 'android' ? undefined : '500',
        }}
      >
        Sign in with Google
      </Text>
    </Press>
  );
}

/** Google's "G", in its own four colors (never recolored, per the guidelines). */
function GoogleMark({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}
