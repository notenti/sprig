import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { entryDetail, entryTitle } from '../data/describe';
import { time } from '../data/format';
import { diaperKind, eventIsRunning, isFever, lastSide, sideSeconds } from '../data/model';
import type { Entry } from '../data/schema';
import { Cups, DiaperGlyph } from '../ui/components';
import { Icon, kindColor, Text, usePalette } from '../ui/theme';

/** Opens an entry's editor. */
export function openEntry(e: Entry) {
  if (e.kind === 'feed') {
    // A running feed is changed with its side buttons on Today, not in the editor.
    if (e.endAt === null) return router.navigate('/');
    return router.push({ pathname: '/feed', params: { id: e.id } });
  }
  if (e.kind === 'diaper') return router.push({ pathname: '/diaper', params: { id: e.id } });
  router.push({ pathname: '/event', params: { id: e.id } });
}

export function EntryGlyph({ e }: { e: Entry }) {
  const c = usePalette();
  if (e.kind === 'feed') {
    if (e.endAt === null) return <Cups left={lastSide(e) === 'left' ? 1 : 0} right={lastSide(e) === 'right' ? 1 : 0} size={11} />;
    return <Cups left={sideSeconds(e, 'left')} right={sideSeconds(e, 'right')} size={11} />;
  }
  if (e.kind === 'diaper') return <DiaperGlyph kind={diaperKind(e)} size={15} />;
  const alert = (e.kind === 'temperature' && isFever(e)) || eventIsRunning(e);
  return <Icon name={e.kind} size={15} color={alert ? c.berry : kindColor(c, e.kind)} />;
}

/** One entry: glyph, what it was, details, and the time. Tap to edit. */
export function EntryRow({ e, now }: { e: Entry; now: number }) {
  const detail = entryDetail(e, now);
  return (
    <Pressable
      onPress={() => openEntry(e)}
      accessibilityRole="button"
      accessibilityHint="Opens it to edit"
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 12 })}
    >
      <View style={{ width: 30, alignItems: 'center' }}>
        <EntryGlyph e={e} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="subheadline" weight={500} figures>
          {entryTitle(e, now)}
        </Text>
        {detail && (
          <Text variant="footnote" tone="secondary" numberOfLines={2}>
            {detail}
          </Text>
        )}
      </View>
      <Text variant="footnote" tone="secondary" figures>
        {time(e.at)}
      </Text>
    </Pressable>
  );
}
