// The pediatrician, from Doctor: a name or practice and a phone number, for Doctor's Call button. They're the
// household's (both phones see them) and go in the Sprig file. Clearing both and saving removes them.
import { router } from 'expo-router';
import { useState } from 'react';
import { doctorDetails } from '../data/doctor';
import * as Tracker from '../data/tracker';
import { Section, Sheet, TextField } from '../features/editor/Form';
import { haptic } from '../ui/haptics';

export default function PediatricianSheet() {
  const [was] = useState(doctorDetails);
  const [name, setName] = useState(was.name);
  const [phone, setPhone] = useState(was.phone);
  const changed = name.trim() !== was.name || phone.trim() !== was.phone;

  function save() {
    Tracker.setDoctor({ name, phone });
    haptic.logged();
    router.back();
  }

  return (
    <Sheet title="Pediatrician" onSave={save} canSave={changed}>
      <Section header="Name">
        <TextField
          value={name}
          onChangeText={setName}
          placeholder="Dr. Lee, or the practice"
          autoFocus={!was.name && !was.phone}
          autoCapitalize="words"
          textContentType="name"
          returnKeyType="next"
          accessibilityLabel="Pediatrician’s name"
        />
      </Section>
      <Section
        header="Phone"
        footer="Doctor shows a Call button with this number. Your partner sees it too when you share."
      >
        <TextField
          value={phone}
          onChangeText={setPhone}
          placeholder="Phone number"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          accessibilityLabel="Pediatrician’s phone number"
        />
      </Section>
    </Sheet>
  );
}
