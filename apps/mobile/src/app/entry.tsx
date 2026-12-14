// One entry in full: what it was, how it sits among the feeds and diapers around it, and the last
// seven days of the same thing. Opened from Today's log, the Log's timeline and its Health list.
import { MAX_TEXT } from '@sprig/shared';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { entryTitle } from '../data/describe';
import { time } from '../data/format';
import { entry, useEntries } from '../data/log';
import type { Entry } from '../data/schema';
import * as Tracker from '../data/tracker';
import * as D from '../features/detail/context';
import { DeleteButton } from '../features/editor/Form';
import { EntryGlyph, editEntry } from '../features/EntryRow';
import { Hairline } from '../ui/components';
import { CORNER, font, Icon, POOP_SWATCH, sideColor, SIZES, Text, usePalette, useReduceMotion, type Glyph } from '../ui/theme';

export default function EntryDetail() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const log = useEntries();
  const [currentId, setCurrentId] = useState(params.id);
  const [now] = useState(() => Date.now());

  const current = log.find((e) => e.id === currentId) ?? null;
  // The day stays the one the sheet opened on, so previous and next never wander off it.
  const [dayAt] = useState(() => current?.at ?? now);
  const day = useMemo(() => D.openable(log, dayAt), [log, dayAt]);
  const index = day.findIndex((e) => e.id === currentId);
  const previous = index > 0 ? day[index - 1] : null;
  const next = index >= 0 && index + 1 < day.length ? day[index + 1] : null;

  // Back from its editor after Delete there: the entry is gone, so this sheet closes too.
  const left = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (left.current && !entry(currentId)) router.back();
      return () => {
        left.current = true;
      };
    }, [currentId]),
  );

  return (
    // An iOS form sheet with a scroll view holds exactly the header and the scroll view.
    <>
      <View collapsable={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 16, paddingBottom: 8, backgroundColor: c.paper }}>
        <Round glyph="close" label="Close" onPress={() => router.back()} />
        <Step target={previous} glyph="previous" label="Previous entry" onPress={setCurrentId} now={now} leading />
        <View style={{ flex: 1 }} />
        <Step target={next} glyph="chevron" label="Next entry" onPress={setCurrentId} now={now} />
        {current && <Round glyph="edit" label="Edit" onPress={() => editEntry(current)} />}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        style={{ backgroundColor: c.paper }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: insets.bottom + 32 }}
      >
        {current ? <Body key={current.id} e={current} log={log} now={now} /> : null}
      </ScrollView>
    </>
  );
}

function Round({ glyph, label, onPress }: { glyph: Glyph; label: string; onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.hairline : c.wash })}
    >
      <Icon name={glyph} role="solo" color={c.ink} />
    </Pressable>
  );
}

/** Previous and next show the time they go to. */
function Step({ target, glyph, label, onPress, now, leading }: { target: Entry | null; glyph: Glyph; label: string; onPress: (id: string) => void; now: number; leading?: boolean }) {
  const c = usePalette();
  if (!target) return null;
  return (
    <Pressable
      onPress={() => onPress(target.id)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={{ text: `${entryTitle(target, now)}, ${time(target.at)}` }}
      hitSlop={4}
      style={({ pressed }) => ({
        height: 44,
        paddingHorizontal: 12,
        borderRadius: 22,
        flexDirection: leading ? 'row' : 'row-reverse',
        alignItems: 'center',
        gap: 4,
        backgroundColor: pressed ? c.hairline : c.wash,
      })}
    >
      <Icon name={glyph} text="subheadline" color={c.ink} />
      <Text variant="subheadline" weight={500} color={c.ink} figures>
        {time(target.at)}
      </Text>
    </Pressable>
  );
}

function Body({ e, log, now }: { e: Entry; log: Entry[]; now: number }) {
  const facts = D.facts(e, now);
  const rows = D.contextRows(e, log, now);
  const footnote = D.footnote(e);
  const chart = D.weekChart(e, log, now);
  return (
    <View>
      <View accessible style={{ gap: 4, paddingBottom: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 24, alignItems: 'center' }}>
            <EntryGlyph e={e} />
          </View>
          <Text variant="title2" weight={700} figures style={{ flexShrink: 1 }} accessibilityRole="header">
            {entryTitle(e, now)}
          </Text>
        </View>
        <Text variant="subheadline" tone="secondary" figures>
          {D.when(e, now)}
          {e.loggedByName ? ` · logged by ${e.loggedByName}` : ''}
        </Text>
      </View>
      {facts.length > 0 && (
        <>
          <FactGrid facts={facts} />
          <Hairline />
        </>
      )}
      {rows.map((r) => (
        <View key={r.label}>
          <ContextRow row={r} />
          <Hairline />
        </View>
      ))}
      {footnote && (
        <Text variant="footnote" tone="secondary" style={{ paddingTop: 10 }}>
          {footnote}
        </Text>
      )}
      {chart && <WeekBars chart={chart} now={now} />}
      <Note e={e} />
      <DeleteButton what={D.noun(e)} onDelete={() => Tracker.remove(e.id)} />
    </View>
  );
}

/** Labels above values, side by side, wrapping on large type. */
function FactGrid({ facts }: { facts: D.Fact[] }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 28, rowGap: 12, paddingVertical: 16 }}>
      {facts.map((f) => (
        <View key={f.label} accessible style={{ gap: 2 }}>
          <Text variant="footnote" tone="secondary">
            {f.label}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {f.swatch && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: POOP_SWATCH[f.swatch], borderWidth: f.swatch === 'white' ? 1 : 0, borderColor: c.hairline }} />}
            <Text weight={600} figures color={f.side ? sideColor(c, f.side) : c.ink}>
              {f.value}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function ContextRow({ row }: { row: D.ContextRow }) {
  return (
    <View accessible style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 13 }}>
      <Text style={{ flex: 1 }}>{row.label}</Text>
      <View style={{ alignItems: 'flex-end', gap: 1 }}>
        <Text weight={600} figures>
          {row.value}
        </Text>
        {row.note && (
          <Text variant="footnote" tone="secondary" figures>
            {row.note}
          </Text>
        )}
      </View>
    </View>
  );
}

const LABEL = 140;

/** Seven daily bars, the entry's day in full colour and the rest quieter, that day's value above
 *  it and a dashed line at the average of the days before. */
function WeekBars({ chart, now }: { chart: D.WeekChart; now: number }) {
  const c = usePalette();
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  const tint = { left: c.pine, pee: c.rain, poop: c.bark, bottle: c.heather, ink: c.ink }[chart.tint];
  const avg = D.average(chart);
  const isToday = chart.highlight === D.weekOf(now)[6];
  const top = Math.max(...chart.bars.map((b) => b.value), avg ?? 0);
  const slot = width / 7;
  const weekday = (day: number) => new Date(day).toLocaleDateString([], { weekday: 'short' });
  const caption = { ...font(SIZES.caption), color: c.secondary };
  return (
    <View style={{ paddingTop: 28, gap: 10 }}>
      <Text variant="subheadline" weight={600} tone="secondary">
        {chart.title}
      </Text>
      <View
        onLayout={(ev) => setWidth(ev.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={chart.title}
        accessibilityValue={{ text: chart.bars.map((b) => `${new Date(b.day).toLocaleDateString([], { weekday: 'long' })} ${chart.format(b.value)}`).join(', ') }}
      >
        {width > 0 && (
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <BarChart
              key={`${width}-${chart.highlight}`}
              data={chart.bars.map((b, i) => {
                const isDay = b.day === chart.highlight;
                // Centred over its bar, but kept inside the chart at either end.
                const center = slot * 0.225 + i * slot + slot * 0.275;
                const shift = Math.min(Math.max(center, LABEL / 2), width - LABEL / 2) - center;
                return {
                  value: b.value,
                  label: weekday(b.day),
                  frontColor: isDay ? tint : `${tint}59`,
                  topLabelComponent: isDay
                    ? () => (
                        <View style={{ width: LABEL, marginBottom: 4, transform: [{ translateX: shift }], alignItems: shift < 0 ? 'flex-end' : shift > 0 ? 'flex-start' : 'center' }}>
                          <Text variant="caption" weight={600} figures numberOfLines={1} style={{ backgroundColor: c.paper, paddingHorizontal: 3, borderRadius: 3 }}>
                            {chart.format(b.value) + (isToday ? ' so far' : '')}
                          </Text>
                        </View>
                      )
                    : undefined,
                };
              })}
              width={width}
              height={110}
              barWidth={slot * 0.55}
              spacing={slot * 0.45}
              initialSpacing={slot * 0.225}
              endSpacing={0}
              barBorderTopLeftRadius={3}
              barBorderTopRightRadius={3}
              maxValue={top > 0 ? top * 1.3 : 1}
              noOfSections={1}
              hideRules
              hideYAxisText
              yAxisLabelWidth={0}
              yAxisThickness={0}
              xAxisThickness={0}
              xAxisLabelTextStyle={caption}
              disableScroll
              showReferenceLine1={avg !== null}
              referenceLine1Position={avg ?? 0}
              referenceLine1Config={{
                color: c.secondary,
                thickness: 1,
                dashWidth: 3,
                dashGap: 3,
                labelText: avg !== null ? `avg ${chart.format(avg)}` : '',
                labelTextStyle: { ...font(SIZES.caption), color: c.secondary, backgroundColor: c.paper, paddingHorizontal: 3, top: -16 },
              }}
              isAnimated={!reduceMotion}
              animationDuration={400}
            />
          </View>
        )}
      </View>
    </View>
  );
}

/** Saved when the field loses focus and when the sheet moves on or closes. */
function Note({ e }: { e: Entry }) {
  const c = usePalette();
  const [note, setNote] = useState(e.note);
  const latest = useRef(note);
  useEffect(() => {
    latest.current = note;
  }, [note]);
  useEffect(() => {
    const save = () => {
      const trimmed = latest.current.trim();
      if (trimmed !== e.note) Tracker.setNote(e.id, trimmed);
    };
    return save;
  }, [e.id, e.note]);
  return (
    <View style={{ paddingTop: 28, gap: 6 }}>
      <Text variant="subheadline" weight={600} tone="secondary">
        Note
      </Text>
      <TextInput
        maxFontSizeMultiplier={1.6}
        value={note}
        onChangeText={setNote}
        onBlur={() => {
          const trimmed = note.trim();
          if (trimmed !== e.note) Tracker.setNote(e.id, trimmed);
        }}
        placeholder="Add a note"
        placeholderTextColor={c.tertiary}
        maxLength={MAX_TEXT}
        multiline
        accessibilityLabel="Note"
        style={{ ...font(SIZES.body), color: c.ink, backgroundColor: c.wash, borderRadius: CORNER, padding: 12, minHeight: 46, maxHeight: 120 }}
      />
    </View>
  );
}
