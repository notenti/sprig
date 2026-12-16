// Doctor's first section: the household's pediatrician as a contact card. Who (a badge, the doctor and the practice),
// the two things you do (Call, the one solid; Directions), then each detail as a row that does its thing when
// tapped: a number dials, the address opens Maps, the website opens. Empty, it's Add and one line on why.
import { router } from 'expo-router';
import { View } from 'react-native';
import { hasDoctor, mapsURL, open, shownPhone, telURL, useDoctor, webURL } from '../../data/doctor';
import { ButtonLabel, Hairline, LineButton, PillButton, Section } from '../../ui/components';
import { type Glyph } from '../../ui/glyphs';
import { Press } from '../../ui/press';
import { Icon, solid, Text, usePalette, useGlyphSize, SPACE } from '../../ui/theme';

export function PediatricianCard() {
  const c = usePalette();
  const d = useDoctor();
  const has = hasDoctor(d);
  const call = telURL(d.phone) ?? telURL(d.afterHours);
  const directions = mapsURL(d.address);
  const who = d.name || d.practice;
  const badge = useGlyphSize({ role: 'lead', text: 'title3' }) + 24;

  type Detail = { label: string; value: string; glyph?: Glyph; url: string | null; hint?: string };
  const rows = (
    [
      { label: 'Office', value: shownPhone(d.phone), glyph: 'phone', url: telURL(d.phone), hint: 'Calls the office' },
      {
        label: 'After hours',
        value: shownPhone(d.afterHours),
        glyph: 'phone',
        url: telURL(d.afterHours),
        hint: 'Calls the after-hours line',
      },
      { label: 'Address', value: d.address, glyph: 'pin', url: mapsURL(d.address), hint: 'Opens it in Maps' },
      { label: 'Website', value: d.website, glyph: 'globe', url: webURL(d.website), hint: 'Opens the website' },
      { label: 'Notes', value: d.notes, url: null },
    ] satisfies Detail[] as Detail[]
  ).filter((r) => r.value !== '');

  return (
    <Section
      title="Pediatrician"
      sub={has ? undefined : 'Not added yet'}
      top={4}
      action={
        <PillButton
          title={has ? 'Edit' : 'Add'}
          onPress={() => router.push('/pediatrician')}
          hint="Opens the pediatrician’s details"
        />
      }
      footer={has ? undefined : 'Their numbers and address in one place, to call or get directions in a tap.'}
    >
      {has && (
        <View style={{ gap: SPACE.group }}>
          {who !== '' && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset }}>
              <View
                style={{
                  width: badge,
                  height: badge,
                  borderRadius: badge / 2,
                  backgroundColor: c.wash,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="doctor" role="lead" text="title3" color={c.ink} />
              </View>
              <View style={{ flex: 1, gap: SPACE.part }}>
                <Text variant="title3" weight={600}>
                  {who}
                </Text>
                {d.name !== '' && d.practice !== '' && (
                  <Text variant="subheadline" tone="secondary">
                    {d.practice}
                  </Text>
                )}
              </View>
            </View>
          )}

          {(call || directions) && (
            <View style={{ flexDirection: 'row', gap: SPACE.near }}>
              {call && (
                <LineButton
                  style={{ flex: 1 }}
                  look={{ kind: 'solid', color: c.ink }}
                  onPress={() => open(call)}
                  accessibilityHint="Phones the pediatrician’s office"
                >
                  <ButtonLabel title="Call" glyph="phone" color={solid(c, c.ink).ink} center />
                </LineButton>
              )}
              {directions && (
                <LineButton
                  style={{ flex: 1 }}
                  onPress={() => open(directions)}
                  accessibilityHint="Opens the address in Maps"
                >
                  <ButtonLabel title="Directions" glyph="pin" center />
                </LineButton>
              )}
            </View>
          )}

          <View>
            {rows.map((r, i) => (
              <View key={r.label}>
                {i > 0 && <Hairline />}
                <DetailRow {...r} />
              </View>
            ))}
          </View>
        </View>
      )}
    </Section>
  );
}

function DetailRow({
  label,
  value,
  glyph,
  url,
  hint,
}: {
  label: string;
  value: string;
  glyph?: Glyph;
  url: string | null;
  hint?: string;
}) {
  const c = usePalette();
  const body = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.inset,
        minHeight: 56,
        paddingVertical: SPACE.inset,
      }}
    >
      <View style={{ flex: 1, gap: SPACE.part }}>
        <Text variant="footnote" weight={600} tone="secondary">
          {label}
        </Text>
        <Text variant="body" color={url ? c.ink : undefined} selectable={!url}>
          {value}
        </Text>
      </View>
      {url && glyph && <Icon name={glyph} role="lead" text="body" color={c.tertiary} />}
    </View>
  );
  if (!url) return body;
  return (
    <Press
      give="fade"
      onPress={() => open(url)}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      accessibilityHint={hint}
    >
      {body}
    </Press>
  );
}
