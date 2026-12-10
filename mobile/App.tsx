import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Button, StyleSheet, Text, View } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { renderSinceLastFeed, WIDGET_NAME } from './widgets/android/SinceLastFeedWidget';
import { logFeed, nextSide, readState, type FeedState } from './widgets/android/state';

export default function App() {
  const [state, setState] = useState<FeedState | null>(null);

  useEffect(() => {
    const refresh = () => readState().then(setState);
    refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, []);

  async function feedNow() {
    const next = await logFeed();
    setState(next);
    await requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: () => renderSinceLastFeed(next) });
  }

  return (
    <View style={styles.container}>
      <Text>Last feed: {state?.lastFeedAt ? new Date(state.lastFeedAt).toLocaleTimeString() : 'none'}</Text>
      <Text>Last diaper: {state?.lastDiaperAt ? new Date(state.lastDiaperAt).toLocaleTimeString() : 'none'}</Text>
      {state && <Button title={`Feed now (${nextSide(state)})`} onPress={feedNow} />}
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
});
