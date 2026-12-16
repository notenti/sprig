// A ticked milestone: change when it was seen, or untick it. Ticking is one tap on Baby; this is for the rest.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { CDC_AGES, CDC_MILESTONES } from '../data/cdcMilestones';
import { useTickedMilestones } from '../data/milestones';
import { dateMilestone, untickMilestone } from '../data/tracker';
import { DateTimeField, MissingEntry, Row, Section, Sheet } from '../features/editor/Form';
import { LineButton, useNow } from '../ui/components';
import { Text, usePalette, SPACE } from '../ui/theme';

export default function MilestoneSheet() {
  const c = usePalette();
  const now = useNow(30_000);
  const { id } = useLocalSearchParams<{ id: string }>();
  const ticked = useTickedMilestones();
  const milestone = CDC_MILESTONES.find((m) => m.id === id);
  const tick = id ? ticked.get(id) : undefined;
  const [at, setAt] = useState(() => tick?.at ?? Date.now());
  if (!milestone || !tick) return <MissingEntry />;
  const age = CDC_AGES.find((a) => a.months === milestone.months)!;

  return (
    <Sheet
      title="Milestone"
      onSave={() => {
        if (at !== tick.at) dateMilestone(tick.tickId, at);
        router.back();
      }}
    >
      <Section footer={`From the CDC’s checklist for ${age.title}.`}>
        <Text variant="body" weight={600}>
          {milestone.text}
        </Text>
      </Section>
      <Section>
        <Row label="Seen" last>
          <DateTimeField value={at} max={now} onChange={setAt} />
        </Row>
      </Section>
      <View style={{ paddingTop: SPACE.apart }}>
        <LineButton
          onPress={() =>
            Alert.alert('Untick this milestone?', undefined, [
              {
                text: 'Untick',
                style: 'destructive',
                onPress: () => {
                  untickMilestone(tick.tickIds);
                  router.back();
                },
              },
              { text: 'Cancel', style: 'cancel' },
            ])
          }
        >
          <Text variant="subheadline" weight={500} color={c.ink} style={{ textAlign: 'center' }}>
            Untick
          </Text>
        </LineButton>
      </View>
    </Sheet>
  );
}
