import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { whenReady } from '../data/store';
import { DrawerProvider } from '../features/drawer/Drawer';
import { startSharing } from '../sync/session';
import { usePalette } from '../ui/theme';
import { startDrainingPending } from '../widgets/pending';
import { startPublishing } from '../widgets/publish';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const c = usePalette();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    whenReady().then(() => {
      startPublishing();
      startDrainingPending();
      startSharing();
      setReady(true);
      SplashScreen.hideAsync().catch(() => undefined);
    });
  }, []);

  if (!ready) return null;

  const sheet = {
    presentation: 'formSheet' as const,
    sheetAllowedDetents: [1],
    sheetGrabberVisible: true,
    headerShown: false,
    contentStyle: { backgroundColor: c.paper },
  };

  return (
    <DrawerProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.paper } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="log" />
        <Stack.Screen name="baby" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="feed" options={sheet} />
        <Stack.Screen name="diaper" options={sheet} />
        <Stack.Screen name="event" options={sheet} />
        <Stack.Screen name="entry" options={sheet} />
        <Stack.Screen name="rhythm" />
        <Stack.Screen name="sleep" />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="report" />
      </Stack>
    </DrawerProvider>
  );
}
