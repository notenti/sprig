import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';
import { watchForeground } from '../data/away';
import { currentBaby } from '../data/babies';
import { entries } from '../data/log';
import { getSettings, updateSettings, useSettings, WHATS_NEW } from '../data/settings';
import { moveLocalGaps } from '../data/medicines';
import { moveLocalReminders } from '../data/reminders';
import { settleZones } from '../data/zone';
import { whenReady } from '../data/store';
import { DrawerProvider } from '../features/drawer/Drawer';
import { CrashScreen } from '../features/crash/CrashScreen';
import { sharingState, startSharing } from '../sync/session';
import { midnight } from '../ui/palette';
import { useMidnight, usePalette, useReduceMotion } from '../ui/theme';
import { startDrainingPending } from '../widgets/pending';
import { startPublishing } from '../widgets/publish';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

// Anything that throws while drawing, here or in any screen, shows this instead of a blank screen.
export { CrashScreen as ErrorBoundary };

/** A link straight to a sheet (the pumping Live Activity's Done opens /event) still has Today under it. */
export const unstable_settings = { anchor: 'index' };

export default function RootLayout() {
  const c = usePalette();
  const [ready, setReady] = useState(false);
  const { appearance } = useSettings();
  const isMidnight = useMidnight();
  const scheme = useColorScheme();
  const reduceMotion = useReduceMotion();

  // Settings › Display › Appearance: the whole app, its sheets and alerts follow it. Midnight is dark to the
  // system, so its menus, alerts and keyboard never flash white. The widgets follow the phone.
  useEffect(() => {
    Appearance.setColorScheme(
      isMidnight || appearance === 'midnight' ? 'dark' : appearance === 'system' ? 'auto' : appearance,
    );
  }, [appearance, isMidnight]);

  // When this phone last had the app open, for Today's "While you were away".
  useEffect(watchForeground, []);

  useEffect(() => {
    void whenReady().then(() => {
      moveLocalReminders();
      moveLocalGaps();
      settleZones();
      startPublishing();
      startDrainingPending();
      // Only a fresh install sees the Welcome: a phone that has a log, a baby's details or an account (read once the
      // saved session is loaded) skips it for good, even if its log is emptied later.
      // Waits at most two seconds, so a stuck keychain read can't hold the app on its splash.
      void Promise.race([startSharing(), new Promise((r) => setTimeout(r, 2000))]).then(() => {
        const baby = currentBaby();
        const fresh = entries().length === 0 && !baby.name && baby.birth == null && !sharingState().user;
        // Closed partway through Welcome's questions (which may already have kept the baby): back to them instead.
        const { welcomed, welcomeDraft } = getSettings();
        if (!fresh && !welcomed && !welcomeDraft) updateSettings({ welcomed: true });
        // A fresh install meets all of it in Welcome, so What's new is only for a phone that had Sprig before.
        if (fresh && !welcomed && getSettings().whatsNew < WHATS_NEW) updateSettings({ whatsNew: WHATS_NEW });
        setReady(true);
        SplashScreen.hideAsync().catch(() => undefined);
      });
    });
  }, []);

  if (!ready) return null;

  // Named, not "auto": "auto" misses the Appearance override. On iOS each screen sets it.
  const bar = scheme === 'dark' ? 'light' : 'dark';
  const sheet = {
    presentation: 'formSheet' as const,
    // Android's full-height sheet stops under the status bar and dims it to a bare grey band; a little short of
    // the top, the page behind shows above it, as on the iPhone.
    sheetAllowedDetents: [Platform.OS === 'android' ? 0.96 : 1],
    // Rounded like the + sheet (LogNowSheet), which Sprig draws itself; the iPhone keeps the system's corners.
    ...(Platform.OS === 'android' ? { sheetCornerRadius: 26 } : {}),
    sheetGrabberVisible: true,
    headerShown: false,
    contentStyle: { backgroundColor: c.paper },
  };

  return (
    <DrawerProvider>
      <StatusBar style={bar} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: c.paper },
          statusBarStyle: bar,
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="welcome" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="whats-new" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="log" />
        <Stack.Screen name="trends" />
        <Stack.Screen name="counted" />
        <Stack.Screen name="pick-dates" options={sheet} />
        <Stack.Screen name="baby" />
        <Stack.Screen name="settings/index" />
        <Stack.Screen name="settings/sharing" />
        <Stack.Screen name="settings/caregivers" />
        <Stack.Screen name="settings/assistants" />
        <Stack.Screen name="settings/display" />
        <Stack.Screen name="settings/details" />
        <Stack.Screen name="settings/export" />
        <Stack.Screen name="settings/restore" />
        <Stack.Screen name="settings/import" />
        <Stack.Screen name="settings/bring" />
        <Stack.Screen name="settings/about" />
        <Stack.Screen name="settings/siri" />
        <Stack.Screen name="settings/night" />
        <Stack.Screen name="feed" options={sheet} />
        <Stack.Screen name="diaper" options={sheet} />
        <Stack.Screen name="event" options={sheet} />
        <Stack.Screen name="entry" options={sheet} />
        <Stack.Screen name="ended" options={sheet} />
        <Stack.Screen name="while-away" options={{ ...sheet, sheetAllowedDetents: 'fitToContents' }} />
        <Stack.Screen name="rhythm" />
        <Stack.Screen name="sleep" />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="reminder" options={sheet} />
        <Stack.Screen name="medicines" />
        <Stack.Screen name="medicine" options={sheet} />
        <Stack.Screen name="question" options={sheet} />
        <Stack.Screen name="pediatrician" options={sheet} />
        <Stack.Screen name="milestone" options={sheet} />
        <Stack.Screen name="freezer" />
        <Stack.Screen name="bag" options={sheet} />
        <Stack.Screen name="doctor" />
        {/* Always Midnight, with no status bar to light the room. */}
        <Stack.Screen
          name="bedside"
          options={{
            animation: reduceMotion ? 'none' : 'fade',
            statusBarHidden: true,
            statusBarStyle: 'light',
            contentStyle: { backgroundColor: midnight.paper },
          }}
        />
      </Stack>
    </DrawerProvider>
  );
}
