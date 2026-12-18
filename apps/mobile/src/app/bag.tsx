// Add a bag to the freezer stash by hand, or change one: how much, and when it was pumped. A bag from a pump entry
// starts from that entry (the pump sheet's Into the freezer). A bag in the freezer is taken out here too: Used it or
// Threw it out, as every other thing in Sprig is changed in its own sheet.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { milkBags } from '../data/milkBags';
import * as Tracker from '../data/tracker';
import * as Units from '../data/units';
import {
  DateTimeField,
  DeleteButton,
  MissingEntry,
  NumberInput,
  numberText,
  parseNumber,
  Row,
  Section,
  Sheet,
} from '../features/editor/Form';
import { ButtonLabel, LineButton, useNow } from '../ui/components';
import { SPACE } from '../ui/theme';
import { View } from 'react-native';
import { haptic } from '../ui/haptics';

const textOf = (mL: number) => numberText(Units.usesMillilitres() ? Math.round(mL) : Units.ounces(mL));

export default function BagSheet() {
  const now = useNow(60_000);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [existing] = useState(() => (id ? milkBags().find((b) => b.id === id) : undefined));
  const [amount, setAmount] = useState(existing ? textOf(existing.amountML) : '');
  const [pumpedAt, setPumpedAt] = useState(existing?.pumpedAt ?? now);
  if (id && !existing) return <MissingEntry />;

  // An amount left as it was keeps its exact stored value, so saving never rounds it through ounces.
  const typed = parseNumber(amount);
  const amountML =
    existing && amount === textOf(existing.amountML)
      ? existing.amountML
      : typed === null
        ? null
        : Units.usesMillilitres()
          ? typed
          : Units.ml(typed);

  function save() {
    if (amountML === null) return;
    if (existing) Tracker.updateBag(existing.id, { amountML, pumpedAt });
    else Tracker.addBag(amountML, pumpedAt);
    haptic.logged();
    router.back();
  }

  return (
    <Sheet title={existing ? 'Edit bag' : 'Add bag'} onSave={save} canSave={amountML !== null}>
      {existing && !existing.out && (
        <View style={{ flexDirection: 'row', gap: SPACE.near, paddingTop: SPACE.group }}>
          <LineButton
            style={{ flex: 1 }}
            onPress={() => {
              Tracker.takeOutBag(existing.id, 'used');
              haptic.logged();
              router.back();
            }}
            accessibilityHint="Takes it out of the stash as fed"
          >
            <ButtonLabel title="Used it" glyph="check" center />
          </LineButton>
          <LineButton
            style={{ flex: 1 }}
            onPress={() => {
              Tracker.takeOutBag(existing.id, 'thrownOut');
              haptic.act();
              router.back();
            }}
            accessibilityHint="Takes it out of the stash, not fed"
          >
            <ButtonLabel title="Threw it out" glyph="close" center />
          </LineButton>
        </View>
      )}
      <Section>
        <Row label="Amount">
          <NumberInput
            value={amount}
            onChangeText={setAmount}
            unit={Units.volumeUnit()}
            autoFocus={!existing}
            accessibilityLabel="Amount in the bag"
          />
        </Row>
        <Row label="Pumped" last>
          <DateTimeField value={pumpedAt} onChange={setPumpedAt} max={now} />
        </Row>
      </Section>
      {existing && <DeleteButton what="bag" onDelete={() => Tracker.removeBag(existing.id)} />}
    </Sheet>
  );
}
