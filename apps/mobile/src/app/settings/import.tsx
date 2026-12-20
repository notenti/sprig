// Settings › Your data › From another app › Huckleberry: what the picked file would add, before anything is written.
// Counts per kind, the dates it covers, one entry of each kind as History will show it, and what's left out and
// why. Import writes it; Cancel (or going back) writes nothing.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { babies, currentBaby } from '../../data/babies';
import { getSettings, updateSettings, WHATS_NEW } from '../../data/settings';
import { dateTime, range } from '../../data/format';
import { GROUP_OF, GROUPS, KIND_ORDER } from '../../data/groups';
import { countsByKind, dropImport, heldImport, previewHuckleberry, runImport } from '../../data/importing';
import type { EntryKind } from '../../data/schema';
import { EntryRow } from '../../features/EntryRow';
import { SettingsPage } from '../../features/settings/Page';
import { ButtonLabel, Hairline, LineButton, Section } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { solid, Text, usePalette, SPACE, ROW_TEXT } from '../../ui/theme';

// Only the kinds an import can bring; a kind missing here shows its History group's name.
const KIND_COUNTS: Partial<Record<EntryKind, string>> = {
  feed: 'Breast feeds',
  bottle: 'Bottles',
  pump: 'Pumping',
  diaper: 'Diapers',
  potty: 'Potty',
  sleep: 'Sleep',
  tummyTime: 'Tummy time',
  bath: 'Baths',
  solids: 'Solids',
  medicine: 'Medicine',
  temperature: 'Temperatures',
  growth: 'Growth',
};

const day = (at: number) => new Date(at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
const entriesWord = (n: number) => (n === 1 ? '1 entry' : `${n.toLocaleString()} entries`);

export default function ImportPreview() {
  const c = usePalette();
  const held = heldImport();
  const preview = useMemo(() => (held ? previewHuckleberry(held.text) : null), [held]);
  const [busy, setBusy] = useState(false);
  const [now] = useState(Date.now);

  const close = () => {
    dropImport();
    router.back();
  };

  if (!preview) {
    return (
      <SettingsPage title="From Huckleberry" intro="Pick the CSV file Huckleberry exports. Nothing was added.">
        <View style={{ height: SPACE.group }} />
      </SettingsPage>
    );
  }

  const counts = countsByKind(preview.add, KIND_ORDER);
  const count = preview.add.length;
  const name = babies().length > 1 ? currentBaby().name : '';
  const span = preview.from !== null && preview.to !== null ? range(day(preview.from), day(preview.to)) : undefined;

  const doImport = () => {
    setBusy(true);
    const added = runImport(preview);
    dropImport();
    haptic.logged();
    if (getSettings().welcomed) router.back();
    else {
      // Brought from Welcome: that's done now, so go on to Today with the history in it.
      updateSettings({ whatsNew: WHATS_NEW, welcomed: true });
      router.dismissAll();
      router.replace('/');
    }
    Alert.alert(
      'Imported',
      added === 1 ? 'Added 1 entry from Huckleberry.' : `Added ${added.toLocaleString()} entries from Huckleberry.`,
    );
  };

  return (
    <SettingsPage
      title="From Huckleberry"
      intro={`Nothing is added until you tap Import.${name ? ` Entries go to ${name}.` : ''} If you share with a partner, they get them too.`}
    >
      <Section
        title={count === 0 ? 'Nothing new' : `${entriesWord(count)} to add`}
        sub={span}
        footer={
          preview.alreadyHere > 0
            ? `${entriesWord(preview.alreadyHere)} in the file ${preview.alreadyHere === 1 ? 'is' : 'are'} already here and won’t be added again.`
            : undefined
        }
      >
        {counts.map(({ kind, count: n }, i) => (
          <View key={kind}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: 44,
                paddingVertical: SPACE.near,
              }}
            >
              <Text variant="body" weight={500} style={{ flex: 1 }}>
                {KIND_COUNTS[kind] ?? GROUPS.find((g) => g.id === GROUP_OF[kind])?.title}
              </Text>
              <Text variant="body" weight={600} figures>
                {n.toLocaleString()}
              </Text>
            </View>
            {i < counts.length - 1 && <Hairline />}
          </View>
        ))}
      </Section>

      {counts.length > 0 && (
        <Section
          title="How they’ll look"
          sub="One of each kind"
          footer={
            preview.readings.length > 0
              ? `Weights are read as pounds and ounces: ${preview.readings.map((r) => `“${r.text}” as ${r.reading}`).join(', ')}.`
              : undefined
          }
        >
          {counts.map(({ kind, sample }, i) => (
            <View key={kind}>
              <EntryRow e={sample} now={now} open={null} stamp={dateTime} />
              {i < counts.length - 1 && <Hairline inset={ROW_TEXT} />}
            </View>
          ))}
        </Section>
      )}

      {preview.skippedRows > 0 && (
        <Section
          title="Left out"
          sub={
            preview.skippedRows === 1 ? '1 row of the file' : `${preview.skippedRows.toLocaleString()} rows of the file`
          }
        >
          {preview.skipped.map(({ reason, count: n }, i) => (
            <View key={reason}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: SPACE.inset,
                  minHeight: 44,
                  paddingVertical: SPACE.near,
                }}
              >
                <Text variant="subheadline" style={{ flex: 1 }}>
                  {reason}
                </Text>
                <Text variant="body" weight={600} figures>
                  {n.toLocaleString()}
                </Text>
              </View>
              {i < preview.skipped.length - 1 && <Hairline />}
            </View>
          ))}
        </Section>
      )}

      <View style={{ gap: SPACE.near, paddingTop: SPACE.group }}>
        {count > 0 && (
          <LineButton look={{ kind: 'solid', color: c.ink }} onPress={doImport} disabled={busy}>
            <ButtonLabel title={`Import ${entriesWord(count)}`} glyph="import" color={solid(c, c.ink).ink} center />
          </LineButton>
        )}
        <LineButton onPress={close}>
          <ButtonLabel title={count > 0 ? 'Cancel' : 'Close'} center />
        </LineButton>
      </View>
    </SettingsPage>
  );
}
