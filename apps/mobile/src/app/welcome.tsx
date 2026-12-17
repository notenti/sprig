// First launch on a fresh install: start a new log or join a partner's, then (new log only) a question at a time about
// the baby and what's worth having from day one (src/features/welcome/Questions.tsx), each one skippable. Asking
// which log first matters: details typed before joining would merge into the partner's log and overwrite theirs. Join my partner opens Sharing over this screen; it sets `welcomed` once the
// phone has a household. Today sends a phone here only until `welcomed` is set, and the root layout sets
// it at launch on any phone that already has a log, a baby's details or an account, so nobody updating sees it.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSettings, updateSettings, WHATS_NEW } from '../data/settings';
import { Big } from '../features/welcome/Question';
import { Questions } from '../features/welcome/Questions';
import { Turn } from '../ui/arrive';
import { useKeyboardUp } from '../ui/keyboard';
import { LineButton } from '../ui/components';
import { solid, Text, usePalette, SPACE } from '../ui/theme';

const MARK = {
  light: require('../../assets/splash-icon.png'),
  dark: require('../../assets/splash-icon-dark.png'),
};

const finish = () => {
  updateSettings({ whatsNew: WHATS_NEW, welcomed: true, welcomeDraft: null });
  router.replace('/');
};

export default function Welcome() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  // Back on the questions after a relaunch partway through them (`welcomeDraft`).
  const [step, setStep] = useState<'choose' | 'baby'>(() => (getSettings().welcomeDraft ? 'baby' : 'choose'));
  // With the keyboard up the foot sits right on it: the home indicator's room is under the keyboard.
  const keyboard = useKeyboardUp();

  // Swiped back from Sharing after joining there: Welcome is done, so go on to Today.
  useFocusEffect(
    useCallback(() => {
      if (getSettings().welcomed) router.replace('/');
    }, []),
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: c.paper }}
    >
      <View
        style={{
          flex: 1,
          paddingTop: insets.top + SPACE.near,
          paddingBottom: keyboard ? SPACE.near : insets.bottom + SPACE.group,
          paddingHorizontal: SPACE.screen,
        }}
      >
        {/* The baby step comes in from the right, and Back brings the first one in from the left. */}
        <Turn at={step === 'choose' ? 0 : 1} style={{ flex: 1 }}>
          {step === 'choose' ? (
            <Choose onNew={() => setStep('baby')} />
          ) : (
            <Questions
              onBack={() => {
                updateSettings({ welcomeDraft: null });
                setStep('choose');
              }}
              onDone={finish}
              onBring={() => router.push('/settings/bring')}
            />
          )}
        </Turn>
      </View>
    </KeyboardAvoidingView>
  );
}

function Choose({ onNew }: { onNew: () => void }) {
  const c = usePalette();
  const scheme = useColorScheme();
  // Over Welcome, so Back comes here until the phone has joined (Sharing then sets `welcomed`).
  const join = () => router.push({ pathname: '/settings/sharing', params: { join: '1' } });
  return (
    <>
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          gap: SPACE.inset,
        }}
      >
        <Image
          source={scheme === 'dark' ? MARK.dark : MARK.light}
          style={{ width: 112, height: 112 }}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
        <Text variant="largeTitle" weight={700} accessibilityRole="header" style={{ textAlign: 'center' }}>
          Welcome to Sprig
        </Text>
        <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>
          A simple baby tracker. Everything stays on this phone, and you don’t need an account.
        </Text>
      </View>
      <View style={{ gap: SPACE.near }}>
        <LineButton look={{ kind: 'solid', color: c.ink }} onPress={onNew} style={{ minHeight: 52 }}>
          <Big title="Get started" color={solid(c, c.ink).ink} />
        </LineButton>
        <LineButton
          onPress={join}
          style={{ minHeight: 52 }}
          accessibilityHint="Opens Sharing, to sign in and enter your partner’s code"
        >
          <Big title="Join my partner" glyph="sync" />
        </LineButton>
        <Text variant="footnote" tone="secondary" style={{ textAlign: 'center', paddingTop: SPACE.part }}>
          To join, your partner sends you a code from their phone.
        </Text>
      </View>
    </>
  );
}
