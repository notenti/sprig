// Add a bag to the freezer stash by hand, or change one: how much, and when it was pumped. A bag from a pump entry
// starts from that entry (the pump sheet's Into the freezer).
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
import { useNow } from '../ui/components';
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
    <Sheet title={existing ? 'Edit bag' : 'Add a bag'} onSave={save} canSave={amountML !== null}>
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
