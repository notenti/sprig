import { router } from 'expo-router';
import { View } from 'react-native';
import { Press } from '../ui/press';
import { entryDetail, entryTitle } from '../data/describe';
import { time } from '../data/format';
import { diaperKind } from '../data/model';
import type { Entry } from '../data/schema';
import { DiaperGlyph } from '../ui/components';
import { badge } from '../ui/palette';
import { Icon, kindColor, Text, usePalette, type GlyphFit, SPACE } from '../ui/theme';

/** Opens an entry's editor, over the detail sheet when it comes from there, so Cancel and Save go back to it. */
export function editEntry(e: Entry) {
  // A running feed is changed with its side buttons on Today, not in the editor.
  if (e.kind === 'feed' && e.endAt === null) return router.navigate('/');
  const pathname =
    e.kind === 'feed' ? '/feed' : e.kind === 'diaper' ? '/diaper' : e.kind === 'question' ? '/question' : '/event';
  router.push({ pathname, params: { id: e.id } });
}

/** Opens an entry's detail sheet (a running feed goes to Today, where its controls are). */
export function showEntry(e: Entry) {
  if (e.kind === 'feed' && e.endAt === null) return router.navigate('/');
  router.push({ pathname: '/entry', params: { id: e.id } });
}

/** An entry's glyph: nursing for a feed, pee and poop for a diaper, the wet floor sign for an accident. Sized like an `Icon`. */
export function EntryGlyph({ e, ...fit }: GlyphFit & { e: Entry }) {
  const c = usePalette();
  if (e.kind === 'feed') return <Icon name="nursing" {...fit} color={c.ink} />;
  if (e.kind === 'diaper') return <DiaperGlyph kind={diaperKind(e)} {...fit} />;
  // An accident is a potty entry, but it's drawn as one, not as a sit on the potty.
  if (e.kind === 'potty' && e.outcome === 'accident') return <Icon name="accident" {...fit} color={c.ink} />;
  return <Icon name={e.kind} {...fit} color={c.ink} />;
}

/** An entry's glyph (ink) in a 44 pt round badge, tinted in the entry's family color (pee, poop, diaper and potty,
 * bottle and pumping and solids, sleep, tummy time and bath); health and the rest on wash. */
export function EntryBadge({ e, size = 44, length }: { e: Entry; size?: number; length?: number }) {
  const c = usePalette();
  const kind = e.kind === 'diaper' ? diaperKind(e) : null;
  // A dry diaper has no pee or poop to color: it's the diaper alone, in iris, like a sit on the potty. An accident is ink.
  const sit = e.kind === 'potty' && e.outcome !== 'accident';
  const color =
    kind === 'poop'
      ? c.bark
      : kind === 'pee' || kind === 'both'
        ? c.rain
        : kind === 'dry' || sit
          ? c.iris
          : e.kind === 'potty' || e.kind === 'feed' || e.kind === 'diaper'
            ? null
            : (kindColor(c, e.kind) ?? null);
  return (
    <View
      style={{
        width: size,
        // Longer than wide for something that lasted (History's day draws it to scale): a pill, its glyph at the top.
        height: Math.max(size, length ?? size),
        borderRadius: size / 2,
        alignItems: 'center',
        backgroundColor: color ? badge(c, color) : c.wash,
      }}
    >
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <EntryGlyph e={e} role="lead" text={size < 44 ? 'subheadline' : 'body'} />
      </View>
    </View>
  );
}

/**
 * One entry, as in Today so far: badge, what it was, details, and the time on the right. Tap to open it (the editor
 * by default); `open` null draws it without a tap, as an import's preview does. `stamp` replaces the time of day.
 */
export function EntryRow({
  e,
  now,
  open = editEntry,
  stamp = time,
}: {
  e: Entry;
  now: number;
  open?: ((e: Entry) => void) | null;
  stamp?: (at: number) => string;
}) {
  const title = entryTitle(e, now);
  const detail = entryDetail(e, now);
  return (
    <Press
      give="fade"
      onPress={open ? () => open(e) : undefined}
      disabled={!open}
      accessibilityRole={open ? 'button' : 'text'}
      accessibilityLabel={[stamp(e.at), title, detail].filter(Boolean).join(', ')}
      accessibilityHint={!open ? undefined : open === editEntry ? 'Opens it to edit' : 'Opens it in full'}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: SPACE.inset, gap: SPACE.inset }}
    >
      <EntryBadge e={e} />
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="subheadline" weight={600} figures numberOfLines={1}>
          {title}
        </Text>
        {detail && (
          <Text variant="footnote" tone="secondary" figures numberOfLines={2}>
            {detail}
          </Text>
        )}
      </View>
      <Text variant="body" weight={600} figures numberOfLines={1}>
        {stamp(e.at)}
      </Text>
    </Press>
  );
}
