// The freezer stash: the household's bags of pumped milk, oldest first, the first one marked to use next, each with
// its age against the CDC's freezer times (src/data/milk.ts). Tap a bag to mark it used or thrown out; the last few
// taken out are listed under it, to put one back. Reached from the + sheet; a bag comes from a pump entry or Add bag.
import { router } from 'expo-router';
import { View } from 'react-native';
import { Press } from '../ui/press';
import { time, timeOnDay } from '../data/format';
import { startOfDay } from '../data/queries';
import { daysOld, FREEZER_BEST_MONTHS, FREEZER_LIMIT_MONTHS, freezerAge } from '../data/milk';
import { inFreezer, useMilkBags, type MilkBag } from '../data/milkBags';
import * as Tracker from '../data/tracker';
import * as Units from '../data/units';
import { SettingsPage } from '../features/settings/Page';
import { ButtonLabel, GlyphBadge, Hairline, LineButton, SectionHead, useNow } from '../ui/components';
import { confirm } from '../ui/confirm';
import { Icon, Text, usePalette, SPACE, ROW_TEXT } from '../ui/theme';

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
  const sub = stash.length ? `${stash.length} ${stash.length === 1 ? 'bag' : 'bags'}, ${Units.volume(total)}` : 'Empty';

  return (
    <SettingsPage title="Freezer stash" intro="Bags of pumped milk, oldest first. On both phones when you share.">
      <View style={{ paddingTop: SPACE.section }}>
        <SectionHead title="In the freezer" sub={sub} />
        {stash.map((b, i) => (
          <BagRow key={b.id} bag={b} first={i === 0} next={i === 0} now={now} />
        ))}
        <LineButton style={{ marginTop: SPACE.inset }} onPress={() => router.push('/bag')}>
          <ButtonLabel title="Add bag" glyph="plus" center />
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

/** "Pumped Dec 2, 12 days ago", "Used today at 9:10 AM". */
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
  if (days === 0) return 'Pumped today';
  const age = days === 1 ? '1 day' : days < 60 ? `${days} days` : `${months} months`;
  return `Pumped ${pumped}, ${age} ago`;
}

/** The age warning, by the CDC's freezer times, or null while it's fine. */
function ageNote(b: MilkBag, now: number): string | null {
  const age = freezerAge(b.pumpedAt, now);
  if (age === 'pastLimit') return `Over ${FREEZER_LIMIT_MONTHS} months: past the CDC’s limit`;
  if (age === 'pastBest') return `Over ${FREEZER_BEST_MONTHS} months: best used soon`;
  return null;
}

function BagRow({ bag: b, first, next, now }: { bag: MilkBag; first: boolean; next: boolean; now: number }) {
  const c = usePalette();
  const detail = bagDetail(b, now);
  const warn = b.out ? null : ageNote(b, now);
  const amount = Units.volume(b.amountML);
  const open = () => {
    if (!b.out) return router.push({ pathname: '/bag', params: { id: b.id } });
    confirm({
      title: `Put the ${amount} bag back?`,
      message: 'It goes back in the freezer stash.',
      action: 'Put back',
      destructive: false,
      onConfirm: () => Tracker.takeOutBag(b.id, null),
    });
  };
  const label = [amount, next ? 'use this one next' : null, detail, warn].filter(Boolean).join(', ');
  return (
    <>
      {!first && <Hairline inset={ROW_TEXT} />}
      <Press
        give="fade"
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={
          b.out ? 'Puts it back in the freezer' : 'Opens it, to mark it used or thrown out, or change it'
        }
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.inset,
          paddingVertical: SPACE.inset,
        }}
      >
        {/* Ink, like pumping: a bag of milk isn't a bottle until it's fed. */}
        <GlyphBadge glyph="freezer" muted={!!b.out} />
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
