// Set up a medicine, or change one: its name, its usual dose and the least hours between doses. It's the household's:
// both phones list it and give it with one tap. Finishing one takes it off the list; its doses stay in History.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { findMedicine, medicines } from '../data/medicines';
import * as Tracker from '../data/tracker';
import { DeleteButton, MissingEntry, NumberInput, numberText, parseNumber, Row, Section, Sheet, TextField } from '../features/editor/Form';
import { ButtonLabel, LineButton, success } from '../ui/components';
import { Text } from '../ui/theme';

export default function MedicineSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [existing] = useState(() => (id ? medicines().find((m) => m.id === id) : undefined));
  const [name, setName] = useState(existing?.name ?? '');
  const [dose, setDose] = useState(existing?.dose ?? '');
  const [gap, setGap] = useState(existing?.gapHours ? numberText(existing.gapHours) : '');
  if (id && !existing) return <MissingEntry />;

  // Another medicine of the same name would be two lists of the same doses.
  const clash = findMedicine(name);
  const taken = !!clash && clash.id !== existing?.id;
  const canSave = name.trim().length > 0 && !taken;

  function save() {
    const f = { name, dose, gapHours: parseNumber(gap) };
    if (existing) Tracker.updateMedicine(existing.id, f);
    else Tracker.addMedicine(f);
    success();
    router.back();
  }

  return (
    <Sheet title={existing ? 'Edit medicine' : 'Add a medicine'} onSave={save} canSave={canSave}>
      <Section
        footer={
          taken
            ? `${clash.name} is already in your medicines.`
            : existing && name.trim() !== existing.name
              ? 'Doses already given keep the name they were given under.'
              : undefined
        }
      >
        <TextField value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" autoFocus={!existing} accessibilityLabel="Name" />
        <TextField value={dose} onChangeText={setDose} placeholder="Dose (e.g. 2.5 mL)" accessibilityLabel="Dose" />
      </Section>

      <Section footer="The least time between doses, as the label or your pediatrician says. Leave it empty for none. Sprig shows when the next dose is allowed, and can remind you.">
        <Row label="Hours between doses" last>
          <NumberInput value={gap} onChangeText={setGap} unit="h" accessibilityLabel="Least hours between doses" />
        </Row>
      </Section>

      {existing && (
        <View style={{ paddingTop: 28, gap: 8 }}>
          <LineButton
            onPress={() => {
              Tracker.updateMedicine(existing.id, {
                finished: !existing.finished,
              });
              success();
              router.back();
            }}
            accessibilityHint={existing.finished ? 'Puts it back on the list to give' : 'Takes it off the list to give. Its doses stay in History'}
          >
            <ButtonLabel title={existing.finished ? 'Give it again' : 'Finished with it'} glyph={existing.finished ? 'plus' : 'check'} center />
          </LineButton>
          {!existing.finished && (
            <Text variant="footnote" tone="secondary" style={{ textAlign: 'center' }}>
              Takes it off the list. Its doses stay in History.
            </Text>
          )}
        </View>
      )}
      {existing && <DeleteButton what="medicine" onDelete={() => Tracker.removeMedicine(existing.id)} />}
    </Sheet>
  );
}
