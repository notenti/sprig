// The pediatrician, from Doctor's Add or Edit: who they are, the office and after-hours numbers, the address, a
// website and notes (a patient number, the insurance). They're the household's (both phones see them) and go in the
// Sprig file. Doctor shows them as a contact card.
import { router } from 'expo-router';
import { useState } from 'react';
import { DOCTOR_FIELDS, doctorDetails, hasDoctor, type DoctorDetails } from '../data/doctor';
import * as Tracker from '../data/tracker';
import { DeleteButton, Section, Sheet, TextField } from '../features/editor/Form';
import { haptic } from '../ui/haptics';

export default function PediatricianSheet() {
  const [was] = useState(doctorDetails);
  const [d, setD] = useState<DoctorDetails>(was);
  const set = (key: keyof DoctorDetails) => (v: string) => setD((x) => ({ ...x, [key]: v }));
  const changed = DOCTOR_FIELDS.some((k) => d[k].trim() !== was[k]);
  const empty = !hasDoctor(was);

  function save() {
    Tracker.setDoctor(d);
    haptic.logged();
    router.back();
  }

  const clear = () => Tracker.setDoctor(Object.fromEntries(DOCTOR_FIELDS.map((k) => [k, ''])) as DoctorDetails);

  return (
    <Sheet title="Pediatrician" onSave={save} canSave={changed}>
      <Section header="Doctor">
        <TextField
          value={d.name}
          onChangeText={set('name')}
          placeholder="Dr. Maya Lee"
          autoFocus={empty}
          autoCapitalize="words"
          textContentType="name"
          accessibilityLabel="Doctor’s name"
        />
      </Section>
      <Section header="Practice">
        <TextField
          value={d.practice}
          onChangeText={set('practice')}
          placeholder="Riverside Pediatrics"
          autoCapitalize="words"
          textContentType="organizationName"
          accessibilityLabel="Practice"
        />
      </Section>
      <Section header="Office phone">
        <TextField
          value={d.phone}
          onChangeText={set('phone')}
          placeholder="Phone number"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          accessibilityLabel="Office phone number"
        />
      </Section>
      <Section header="After hours" footer="The nurse line or answering service, for nights and weekends.">
        <TextField
          value={d.afterHours}
          onChangeText={set('afterHours')}
          placeholder="Phone number"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          accessibilityLabel="After-hours phone number"
        />
      </Section>
      <Section header="Address">
        <TextField
          value={d.address}
          onChangeText={set('address')}
          placeholder="Street, city"
          multiline
          textContentType="fullStreetAddress"
          autoComplete="street-address"
          accessibilityLabel="Address"
          style={{ minHeight: 48 }}
        />
      </Section>
      <Section header="Website">
        <TextField
          value={d.website}
          onChangeText={set('website')}
          placeholder="Patient portal or website"
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="URL"
          accessibilityLabel="Website"
        />
      </Section>
      <Section header="Notes" footer="Your partner sees these too when you share.">
        <TextField
          value={d.notes}
          onChangeText={set('notes')}
          placeholder="Patient number, insurance, anything the office asks for"
          multiline
          accessibilityLabel="Notes"
          style={{ minHeight: 48 }}
        />
      </Section>
      {!empty && <DeleteButton what="pediatrician" onDelete={clear} />}
    </Sheet>
  );
}
