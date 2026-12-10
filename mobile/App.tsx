import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { readSnapshotJSON, startOfDay, swiftDate, writeSnapshot } from './src/iosWidget';

export default function App() {
  // SPIKE: each tap logs a finished feed that started now, on the side up next and ending on the
  // other, so the widget's "Start" side flips with every tap.
  const [feeds, setFeeds] = useState(0);
  const [nextSide, setNextSide] = useState<'left' | 'right'>('left');
  const [stored, setStored] = useState<string | null>(() => readSnapshotJSON());

  function feedNow() {
    const now = new Date();
    const other = nextSide === 'left' ? 'right' : 'left';
    writeSnapshot({
      day: swiftDate(startOfDay(now)),
      lastFeedStart: swiftDate(now),
      lastFeedSide: other,
      nextSide: other,
      lastFeedRuns: [
        { side: nextSide, seconds: 11 * 60 },
        { side: other, seconds: 7 * 60 },
      ],
      todayFeeds: feeds + 1,
      todayPee: 0,
      todayPoop: 0,
    });
    setFeeds(feeds + 1);
    setNextSide(other);
    setStored(readSnapshotJSON());
  }

  return (
    <View style={styles.container}>
      <Pressable style={styles.button} onPress={feedNow} accessibilityRole="button">
        <Text style={styles.buttonText}>Feed now</Text>
      </Pressable>
      <Text style={styles.json} selectable>
        {stored ?? 'No snapshot written yet'}
      </Text>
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
    padding: 24,
    gap: 24,
  },
  button: {
    backgroundColor: '#4E6B43',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 10,
  },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  json: { fontSize: 11, color: '#2F2D29', fontFamily: 'Menlo' },
});
