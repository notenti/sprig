// Add or edit a diaper: type (Today's tiles), time, amounts, and a poop's color and consistency.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { PRESS_SCALE } from '../../ui/physics';
import { Press } from '../../ui/press';
import { DIAPER_AMOUNTS } from '../../data/describe';
import { capitalize } from '../../data/format';
import { entry } from '../../data/log';
import { DIAPER_KINDS, diaperKind, diaperShortTitle, hasPee, hasPoop, type DiaperKind } from '../../data/model';
import {
  POOP_COLORS,
  POOP_CONSISTENCIES,
  type DiaperAmount,
  type DiaperEntry,
  type PoopColor,
  type PoopConsistency,
} from '../../data/schema';
import * as Tips from '../../data/tips';
import { otherZone } from '../../data/zone';
import * as Tracker from '../../data/tracker';
import {
  DateTimeField,
  DeleteButton,
  MissingEntry,
  NoteField,
  Row,
  Section,
  Sheet,
  Toggle,
  useAutosave,
  useInline,
} from './Form';
import { Choices, DiaperGlyph, Segmented } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { tint } from '../../ui/palette';
import {
  Icon,
  POOP_SWATCH as SWATCH,
  POOP_SWATCH_INK as SWATCH_INK,
  solid,
  Text,
  TILE,
  usePalette,
  SPACE,
} from '../../ui/theme';

/** Worth a call to the pediatrician (black is normal only in the first few days). */
const isWarning = (color: PoopColor | null) => color === 'red' || color === 'white' || color === 'black';

type Params = { id?: string; type?: DiaperKind };

export function DiaperEditor() {
  const params = useLocalSearchParams<Params>();
  // Which diaper this sheet edits is settled when it opens, so a change elsewhere can't turn it into a new one.
  const [opened] = useState(() => {
    if (!params.id) return { existing: null };
    const e = entry(params.id);
    return e?.kind === 'diaper' ? { existing: e } : null;
  });
  if (!opened) return <MissingEntry />;
  return <DiaperForm params={params} existing={opened.existing} />;
}

export function DiaperForm({ params, existing }: { params: Params; existing: DiaperEntry | null }) {
  const c = usePalette();
  const inline = useInline();

  const [type, setType] = useState<DiaperKind>(existing ? diaperKind(existing) : (params.type ?? 'pee'));
  const [at, setAt] = useState(() => existing?.at ?? Date.now());
  const [note, setNote] = useState(existing?.note ?? '');
  const [peeAmount, setPeeAmount] = useState<DiaperAmount>(existing?.peeAmount ?? 1);
  const [poopAmount, setPoopAmount] = useState<DiaperAmount>(existing?.poopAmount ?? 1);
  const [color, setColor] = useState<PoopColor | null>(existing?.poopColor ?? null);
  const [consistency, setConsistency] = useState<PoopConsistency | null>(existing?.poopConsistency ?? null);
  const [leak, setLeak] = useState(existing?.leak === true);

  function save() {
    Tracker.saveDiaper(existing?.id ?? null, {
      type,
      at,
      note,
      peeAmount,
      poopAmount,
      poopColor: color,
      poopConsistency: consistency,
      // Only a wet or dirty diaper can leak; off is "not said".
      leak: leak && type !== 'dry' ? true : null,
    });
    // Logged a little earlier by hand: holding Pee or Poop on Today does that in a tap.
    if (Tips.longWay(at, existing?.at ?? null)) Tips.due('diaper');
    // Inline, each change is kept as it's made, with nothing to close.
    if (inline) return;
    haptic.logged();
    router.back();
  }
  useAutosave({ type, at, note, peeAmount, poopAmount, color, consistency, leak }, save);

  const amounts = DIAPER_AMOUNTS.map((title, i) => ({ value: i as DiaperAmount, title }));

  return (
    <Sheet zone={existing ? otherZone(existing) : null} title={existing ? 'Edit diaper' : 'Add diaper'} onSave={save}>
      <Section>
        <View
          style={{
            flexDirection: 'row',
            gap: SPACE.near,
            paddingVertical: inline ? SPACE.part : SPACE.inset,
          }}
          accessibilityRole="radiogroup"
          accessibilityLabel="Type"
        >
          {DIAPER_KINDS.map((k) => (
            <TypeTile key={k} kind={k} selected={type === k} onPress={() => setType(k)} />
          ))}
        </View>
        <Row label="Time" last={type === 'dry'}>
          <DateTimeField value={at} onChange={setAt} />
        </Row>
        {type !== 'dry' && (
          <Row label="Blowout or leak" last>
            <Toggle
              accessibilityLabel="Blowout or leak"
              accessibilityHint="It got past the diaper"
              value={leak}
              onValueChange={setLeak}
            />
          </Row>
        )}
      </Section>

      {hasPee(type) && (
        <Section header="Pee">
          <Segmented label="Pee amount" value={peeAmount} onChange={setPeeAmount} options={amounts} />
        </Section>
      )}

      {hasPoop(type) && (
        <Section
          header="Poop"
          footer={
            isWarning(color) ? (
              <View style={{ flexDirection: 'row', gap: SPACE.near }}>
                <Icon name="warning" text="footnote" color={c.ink} />
                <Text variant="footnote" color={c.ink} style={{ flex: 1 }}>
                  Red, white or pale poop is worth a call to your pediatrician. So is black poop after the first few
                  days.
                </Text>
              </View>
            ) : undefined
          }
        >
          <Segmented label="Poop amount" value={poopAmount} onChange={setPoopAmount} options={amounts} />
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingTop: SPACE.group,
              paddingBottom: SPACE.part,
            }}
          >
            <Text variant="footnote" weight={600} tone="secondary">
              Color
            </Text>
            <Text variant="footnote" tone="secondary">
              {color ? capitalize(color) : 'Not set'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row' }} accessibilityRole="radiogroup" accessibilityLabel="Color">
            {POOP_COLORS.map((p) => (
              <Press
                key={p}
                give="scale"
                accessibilityRole="radio"
                accessibilityLabel={capitalize(p)}
                accessibilityState={{ selected: color === p }}
                // Tapping the chosen one again clears it.
                onPress={() => {
                  haptic.select();
                  setColor(color === p ? null : p);
                }}
                style={{
                  flex: 1,
                  minHeight: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: SWATCH[p],
                    borderWidth: color === p ? 3 : 1,
                    borderColor: color === p ? c.ink : c.hairline,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {color === p && <Icon name="check" size={12} color={SWATCH_INK[p]} />}
                </View>
              </Press>
            ))}
          </View>
          <Text
            variant="footnote"
            weight={600}
            tone="secondary"
            style={{ paddingTop: SPACE.inset, paddingBottom: SPACE.near }}
          >
            Consistency
          </Text>
          <Choices
            label="Consistency"
            optional
            value={consistency}
            onChange={setConsistency}
            options={POOP_CONSISTENCIES.map((k) => ({
              value: k,
              title: capitalize(k),
            }))}
          />
        </Section>
      )}

      <NoteField value={note} onChange={setNote} placeholder="Optional (rash, …)" />
      {existing && <DeleteButton what="diaper" onDelete={() => Tracker.remove(existing.id)} />}
    </Sheet>
  );
}

/** A diaper type as on Today: pee and poop tinted in their colors, both and dry on wash; the chosen one solid. */
function TypeTile({ kind, selected, onPress }: { kind: DiaperKind; selected: boolean; onPress: () => void }) {
  const c = usePalette();
  // Inline, under the diaper's own row, the tiles are chips' height: the row stays the biggest thing.
  const inline = useInline();
  const color = kind === 'pee' ? c.rain : kind === 'poop' ? c.bark : null;
  const fill = selected ? solid(c, color ?? c.ink).fill : color ? tint(color) : c.wash;
  const ink = selected ? solid(c, color ?? c.ink).ink : (color ?? c.ink);
  return (
    <Press
      scale={PRESS_SCALE.tile}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={diaperShortTitle(kind)}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: inline ? 44 : 64,
        borderRadius: inline ? 12 : TILE,
        backgroundColor: fill,
        alignItems: 'center',
        justifyContent: 'center',
        gap: SPACE.part,
        flexDirection: inline ? 'row' : 'column',
      }}
    >
      {kind === 'both' && !selected ? (
        <DiaperGlyph kind="both" colored role="lead" text={inline ? 'footnote' : 'body'} />
      ) : (
        <Icon
          name={kind === 'both' ? 'peeAndPoop' : kind === 'dry' ? 'diaper' : kind}
          role="lead"
          text={inline ? 'footnote' : 'body'}
          color={ink}
        />
      )}
      <Text variant={inline ? 'footnote' : 'subheadline'} weight={600} color={ink}>
        {diaperShortTitle(kind)}
      </Text>
    </Press>
  );
}
