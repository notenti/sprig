// The freezer stash: the household's bags of pumped milk, oldest first, the first one marked to use next, each with
// its age against the CDC's freezer times (src/data/milk.ts). Tap a bag to mark it used or thrown out; the last few
// taken out are listed under it, to put one back. Reached from the + sheet; a bag comes from a pump entry or Add a bag.
import { router } from 'expo-router';
import { Alert, View } from 'react-native';
import { Press } from '../ui/press';
import { time, timeOnDay } from '../data/format';
import { startOfDay } from '../data/queries';
import { daysOld, FREEZER_BEST_MONTHS, FREEZER_LIMIT_MONTHS, freezerAge } from '../data/milk';
import { inFreezer, useMilkBags, type MilkBag } from '../data/milkBags';
import * as Tracker from '../data/tracker';
import * as Units from '../data/units';
import { SettingsPage } from '../features/settings/Page';
import { ButtonLabel, Hairline, LineButton, SectionHead, useNow } from '../ui/components';
import { haptic } from '../ui/haptics';
import { Icon, Text, usePalette, SPACE } from '../ui/theme';

/** How many bags taken out stay listed, to put one back. */
const RECENT_OUT = 5;

export default function Freezer() {
  const now = useNow(60_000);
  const bags = useMilkBags();
  const stash = inFreezer(bags);
  const out = bags
    .filter((b) => b.out)
    .sort((a, b) => (b.outAt ?? 0) - (a.outAt ?? 0))
    .slice(0, RECENT_OUT);
  const total = stash.reduce((n, b) => n + b.amountML, 0);
  const sub = stash.length
    ? `${stash.length} ${stash.length === 1 ? 'bag' : 'bags'} · ${Units.volume(total)}`
    : 'Empty';

  return (
    <SettingsPage title="Freezer stash" intro="Bags of pumped milk, oldest first. On both phones when you share.">
      <View style={{ paddingTop: SPACE.section }}>
        <SectionHead title="In the freezer" sub={sub} />
        {stash.map((b, i) => (
          <BagRow key={b.id} bag={b} first={i === 0} next={i === 0} now={now} />
        ))}
        <LineButton style={{ marginTop: SPACE.inset }} onPress={() => router.push('/bag')}>
          <ButtonLabel title="Add a bag" glyph="plus" center />
        </LineButton>
        <Text variant="footnote" tone="secondary" style={{ marginTop: SPACE.near }}>
          The CDC says frozen breast milk is best within about {FREEZER_BEST_MONTHS} months, and fine up to{' '}
          {FREEZER_LIMIT_MONTHS}. Use the oldest first. Or turn on Into the freezer when you log pumping.
        </Text>
      </View>

      {out.length > 0 && (
        <View style={{ paddingTop: SPACE.apart }}>
          <SectionHead title="Taken out" sub="Tap one to put it back." />
          {out.map((b, i) => (
            <BagRow key={b.id} bag={b} first={i === 0} next={false} now={now} />
          ))}
        </View>
      )}
    </SettingsPage>
  );
}

/** "Pumped Dec 2 · 12 days", "Used today at 9:10 AM". */
function bagDetail(b: MilkBag, now: number): string {
  if (b.out) {
    const at = b.outAt ?? now;
    return `${b.out === 'used' ? 'Used' : 'Thrown out'} ${startOfDay(at) === startOfDay(now) ? `at ${time(at)}` : timeOnDay(at, now)}`;
  }
  const days = daysOld(b.pumpedAt, now);
  const pumped = new Date(b.pumpedAt).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: days > 300 ? 'numeric' : undefined,
  });
  const months = Math.floor(days / 30.44);
  const age = days === 0 ? 'today' : days === 1 ? '1 day' : days < 60 ? `${days} days` : `${months} months`;
  return `Pumped ${pumped} · ${age}`;
}

/** The age warning, by the CDC's freezer times, or null while it's fine. */
function ageNote(b: MilkBag, now: number): string | null {
  const age = freezerAge(b.pumpedAt, now);
  if (age === 'pastLimit') return `Over ${FREEZER_LIMIT_MONTHS} months: past the CDC's limit`;
  if (age === 'pastBest') return `Over ${FREEZER_BEST_MONTHS} months: best used soon`;
  return null;
}

function BagRow({ bag: b, first, next, now }: { bag: MilkBag; first: boolean; next: boolean; now: number }) {
  const c = usePalette();
  const detail = bagDetail(b, now);
  const warn = b.out ? null : ageNote(b, now);
  const amount = Units.volume(b.amountML);
  const open = () => {
    if (b.out) {
      Alert.alert(`Put the ${amount} bag back?`, 'Back in the freezer stash.', [
        { text: 'Put back', onPress: () => Tracker.takeOutBag(b.id, null) },
        { text: 'Cancel', style: 'cancel' },
      ]);
      return;
    }
    Alert.alert(
      `${amount} bag`,
      detail,
      [
        {
          text: 'Used it',
          onPress: () => {
            Tracker.takeOutBag(b.id, 'used');
            haptic.logged();
          },
        },
        { text: 'Threw it out', onPress: () => Tracker.takeOutBag(b.id, 'thrownOut') },
        {
          text: 'Edit',
          onPress: () => router.push({ pathname: '/bag', params: { id: b.id } }),
        },
        { text: 'Cancel', style: 'cancel' },
      ],
      // Android shows three buttons at most and drops Cancel: tapping outside or Back closes it.
      { cancelable: true },
    );
  };
  const label = [amount, next ? 'use this one next' : null, detail, warn].filter(Boolean).join(', ');
  return (
    <>
      {!first && <Hairline />}
      <Press
        give="fade"
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={b.out ? 'Puts it back in the freezer' : 'Mark it used or thrown out, or edit it'}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.inset,
          minHeight: 56,
          paddingVertical: SPACE.inset,
        }}
      >
        {/* Ink, like pumping: a bag of milk isn't a bottle until it's fed. */}
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: c.wash,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="freezer" role="lead" text="subheadline" color={b.out ? c.secondary : c.ink} />
        </View>
        <View style={{ flex: 1, gap: SPACE.part }}>
          <Text variant="subheadline" weight={600} color={b.out ? c.secondary : c.ink}>
            {amount}
          </Text>
          <Text variant="footnote" tone="secondary" figures numberOfLines={1}>
            {detail}
          </Text>
          {warn && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
              <Icon name="warning" text="footnote" color={c.ink} />
              <Text variant="footnote" weight={600} numberOfLines={2} style={{ flexShrink: 1 }}>
                {warn}
              </Text>
            </View>
          )}
        </View>
        {next && (
          <View
            style={{
              paddingHorizontal: SPACE.inset,
              paddingVertical: SPACE.part,
              borderRadius: 999,
              borderWidth: 1.5,
              borderColor: c.ink,
            }}
          >
            <Text variant="caption" weight={600}>
              Use next
            </Text>
          </View>
        )}
      </Press>
    </>
  );
}
