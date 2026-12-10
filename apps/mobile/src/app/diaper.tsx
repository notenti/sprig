// Add or edit a diaper: type, time, amounts, and a poop's color and consistency. Port of DiaperEditor.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { DIAPER_AMOUNTS } from '../data/describe';
import { capitalize } from '../data/format';
import { entry } from '../data/log';
import { DIAPER_KINDS, diaperKind, diaperShortTitle, hasPee, hasPoop, type DiaperKind } from '../data/model';
import {
  POOP_COLORS,
  POOP_CONSISTENCIES,
  type DiaperAmount,
  type DiaperEntry,
  type PoopColor,
  type PoopConsistency,
} from '../data/schema';
import * as Tracker from '../data/tracker';
import { DateTimeField, DeleteButton, NoteField, Row, Section, Sheet } from '../features/editor/Form';
import { Segmented, success } from '../ui/components';
import { Icon, Text, usePalette } from '../ui/theme';

/** The real-world color, the same in light and dark mode. */
const SWATCH: Record<PoopColor, string> = {
  yellow: '#D9A82B',
  green: '#738738',
  brown: '#7A5230',
  black: '#211C1A',
  red: '#B34030',
  white: '#EDE6D6',
};
/** Worth a call to the pediatrician (black is normal only in the first few days). */
const isWarning = (color: PoopColor | null) => color === 'red' || color === 'white' || color === 'black';

export default function DiaperEditor() {
  const c = usePalette();
  const params = useLocalSearchParams<{ id?: string; type?: DiaperKind }>();
  const existing = params.id ? (entry(params.id) as DiaperEntry | null) : null;

  const [type, setType] = useState<DiaperKind>(existing ? diaperKind(existing) : (params.type ?? 'pee'));
  const [at, setAt] = useState(() => existing?.at ?? Date.now());
  const [note, setNote] = useState(existing?.note ?? '');
  const [peeAmount, setPeeAmount] = useState<DiaperAmount>(existing?.peeAmount ?? 1);
  const [poopAmount, setPoopAmount] = useState<DiaperAmount>(existing?.poopAmount ?? 1);
  const [color, setColor] = useState<PoopColor | null>(existing?.poopColor ?? null);
  const [consistency, setConsistency] = useState<PoopConsistency | null>(existing?.poopConsistency ?? null);

  function save() {
    Tracker.saveDiaper(existing?.id ?? null, {
      type,
      at,
      note,
      peeAmount,
      poopAmount,
      poopColor: color,
      poopConsistency: consistency,
    });
    success();
    router.back();
  }

  const amounts = DIAPER_AMOUNTS.map((title, i) => ({ value: i as DiaperAmount, title }));

  return (
    <Sheet title={existing ? 'Edit diaper' : 'Add diaper'} onSave={save}>
      <Section>
        <View style={{ paddingVertical: 10 }}>
          <Segmented
            label="Type"
            value={type}
            onChange={setType}
            options={DIAPER_KINDS.map((k) => ({ value: k, title: diaperShortTitle(k) }))}
          />
        </View>
        <Row label="Time" last>
          <DateTimeField value={at} onChange={setAt} />
        </Row>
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
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Icon name="warning" size={14} color={c.berry} />
                <Text variant="footnote" color={c.berry} style={{ flex: 1 }}>
                  Red, white or pale poop is worth a call to your pediatrician. So is black poop after the first few days.
                </Text>
              </View>
            ) : undefined
          }
        >
          <Segmented label="Poop amount" value={poopAmount} onChange={setPoopAmount} options={amounts} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 16, paddingBottom: 4 }}>
            <Text variant="subheadline" weight={500}>
              Color
            </Text>
            <Text variant="subheadline" tone="secondary">
              {color ? capitalize(color) : 'Not set'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row' }} accessibilityRole="radiogroup" accessibilityLabel="Color">
            {POOP_COLORS.map((p) => (
              <Pressable
                key={p}
                accessibilityRole="radio"
                accessibilityLabel={capitalize(p)}
                accessibilityState={{ selected: color === p }}
                // Tapping the chosen one again clears it.
                onPress={() => setColor(color === p ? null : p)}
                style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: SWATCH[p],
                    borderWidth: color === p ? 3 : 1,
                    borderColor: color === p ? c.ink : c.ink + '26',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {color === p && <Icon name="check" size={12} color={p === 'yellow' || p === 'white' ? '#000000' : '#FFFFFF'} />}
                </View>
              </Pressable>
            ))}
          </View>
          <Text variant="subheadline" weight={500} style={{ paddingTop: 12, paddingBottom: 6 }}>
            Consistency
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {POOP_CONSISTENCIES.map((k) => {
              const selected = consistency === k;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => setConsistency(selected ? null : k)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 18,
                    backgroundColor: selected ? c.bark : c.wash,
                  }}
                >
                  <Text variant="subheadline" color={selected ? c.paper : c.ink}>
                    {capitalize(k)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Section>
      )}

      <NoteField value={note} onChange={setNote} placeholder="Optional (rash, …)" />
      {existing && <DeleteButton what="diaper" onDelete={() => Tracker.remove(existing.id)} />}
    </Sheet>
  );
}
