// What shows when something in the app throws while drawing, instead of a blank screen: the root layout's
// ErrorBoundary (expo-router). It says plainly that what was logged is still on the phone, and offers three ways on:
// Try again (from Today), keep a copy of everything (the Sprig file, as Settings › Your data makes it) and email us what happened.
//
// It draws with as little of the app as it can, because the app is what just broke: the palette, Text and LineButton,
// and nothing that reads the log until a button asks for it.
import { router, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { store, whenReady } from '../../data/store';
import { ButtonLabel, LineButton } from '../../ui/components';
import { solid, Text, usePalette, SPACE } from '../../ui/theme';
import { emailSupport } from '../settings/feedback';
import { shareBackup } from '../settings/shareBackup';

export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme();
  const [busy, setBusy] = useState(false);

  // A throw before the app was ready leaves the splash up over this screen.
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  const keepCopy = async () => {
    setBusy(true);
    try {
      // The log loads at launch; if that's what broke, wait a moment for it rather than share an empty file.
      await Promise.race([whenReady(), new Promise((r) => setTimeout(r, 3000))]);
      const hasEntries = store.getTableIds().some((t) => store.getRowCount(t) > 0);
      if (!hasEntries) {
        Alert.alert(
          'Nothing to save',
          'Sprig couldn’t read any entries right now. Try again, or email us and we’ll help.',
        );
        return;
      }
      await shareBackup();
    } catch (e) {
      Alert.alert('Couldn’t back up', String(e));
    } finally {
      setBusy(false);
    }
  };

  // Back to Today, so a screen that keeps throwing doesn't throw again the moment it's drawn.
  const tryAgain = () => {
    try {
      router.replace('/');
    } catch {
      // No navigator yet (the layout itself threw): drawing it again is all there is.
    }
    void retry();
  };

  const tellUs = () =>
    emailSupport({
      subject: 'Sprig hit a problem',
      prompt: 'What were you doing just before?',
      extra: `\n${error.name}: ${error.message}\n${(error.stack ?? '').split('\n').slice(0, 12).join('\n')}`,
    });

  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + SPACE.near,
          paddingBottom: insets.bottom + SPACE.group,
          paddingHorizontal: SPACE.screen,
        }}
      >
        <View style={{ flex: 1, justifyContent: 'center', gap: SPACE.inset }}>
          <Text variant="largeTitle" weight={700} accessibilityRole="header">
            Something went wrong
          </Text>
          <Text variant="body" tone="secondary">
            Sprig ran into a problem it couldn’t get past. Everything you logged before this is still on this phone.
          </Text>
          <Text variant="footnote" tone="secondary" selectable numberOfLines={4}>
            {error.message}
          </Text>
        </View>
        <View style={{ gap: SPACE.near, paddingTop: SPACE.apart }}>
          <LineButton
            look={{ kind: 'solid', color: c.ink }}
            onPress={tryAgain}
            accessibilityHint="Goes back to Today"
            style={{ minHeight: 52 }}
          >
            <ButtonLabel title="Try again" color={solid(c, c.ink).ink} center />
          </LineButton>
          <LineButton
            onPress={keepCopy}
            disabled={busy}
            style={{ minHeight: 52 }}
            accessibilityHint="Shares a Sprig file with every entry, to keep somewhere safe"
          >
            <ButtonLabel title={busy ? 'Saving…' : 'Save a copy of everything'} glyph="share" center />
          </LineButton>
          <LineButton
            onPress={tellUs}
            style={{ minHeight: 52 }}
            accessibilityHint="Opens an email to Sprig’s support with what went wrong"
          >
            <ButtonLabel title="Email us what happened" glyph="edit" center />
          </LineButton>
        </View>
      </ScrollView>
    </View>
  );
}
