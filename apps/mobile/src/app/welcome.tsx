// First launch on a fresh install: start a new log or join a partner's, then (new log only) the baby's name, birth
// date and sex, all skippable. Asking which log first matters: details typed before joining would merge into the
// partner's log and overwrite theirs. Join my partner opens Sharing over this screen; it sets `welcomed` once the
// phone has a household. Today sends a phone here only until `welcomed` is set, and the root layout sets
// it at launch on any phone that already has a log, a baby's details or an account, so nobody updating sees it.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  BackHandler,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  useColorScheme,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { currentBaby } from '../data/babies';
import { faceSalt, inFamily, makeFace, withPick, type Face, type FacePart } from '../data/face';
import { type BabySex } from '../data/schema';
import { getSettings, updateSettings } from '../data/settings';
import * as Tracker from '../data/tracker';
import { FaceChip, FaceStudio, TwinFacePanel } from '../features/babies/FaceStudio';
import { DateTimeField, Row, TextField } from '../features/editor/Form';
import { HeaderIcon, useHeaderDivider } from '../features/timeline/Clock';
import { Turn } from '../ui/arrive';
import { ButtonLabel, LineButton, Segmented } from '../ui/components';
import { type Glyph } from '../ui/glyphs';
import { Icon, solid, Text, usePalette, SPACE } from '../ui/theme';

const MARK = {
  light: require('../../assets/splash-icon.png'),
  dark: require('../../assets/splash-icon-dark.png'),
};

const finish = () => {
  updateSettings({ welcomed: true });
  router.replace('/');
};

export default function Welcome() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<'choose' | 'baby'>('choose');

  // Swiped back from Sharing after joining there: Welcome is done, so go on to Today.
  useFocusEffect(
    useCallback(() => {
      if (getSettings().welcomed) router.replace('/');
    }, []),
  );

  useEffect(() => {
    if (step !== 'baby') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (setStep('choose'), true));
    return () => sub.remove();
  }, [step]);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: c.paper }}
    >
      <View
        style={{
          flex: 1,
          paddingTop: insets.top + SPACE.near,
          paddingBottom: insets.bottom + SPACE.group,
          paddingHorizontal: SPACE.screen,
        }}
      >
        {/* The baby step comes in from the right, and Back brings the first one in from the left. */}
        <Turn at={step === 'choose' ? 0 : 1} style={{ flex: 1 }}>
          {step === 'choose' ? <Choose onNew={() => setStep('baby')} /> : <Baby onBack={() => setStep('choose')} />}
        </Turn>
      </View>
    </KeyboardAvoidingView>
  );
}

function Choose({ onNew }: { onNew: () => void }) {
  const c = usePalette();
  const scheme = useColorScheme();
  // Over Welcome, so Back comes here until the phone has joined (Sharing then sets `welcomed`).
  const join = () => router.push({ pathname: '/settings/sharing', params: { join: '1' } });
  return (
    <>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: SPACE.inset }}>
        <Image
          source={scheme === 'dark' ? MARK.dark : MARK.light}
          style={{ width: 112, height: 112 }}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
        <Text variant="largeTitle" weight={700} accessibilityRole="header" style={{ textAlign: 'center' }}>
          Welcome to Sprig
        </Text>
        <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>
          A simple baby tracker. Everything stays on this phone, and you don’t need an account.
        </Text>
      </View>
      <View style={{ gap: SPACE.near }}>
        <LineButton look={{ kind: 'solid', color: c.ink }} onPress={onNew} style={{ minHeight: 52 }}>
          <Big title="Get started" color={solid(c, c.ink).ink} />
        </LineButton>
        <LineButton
          onPress={join}
          style={{ minHeight: 52 }}
          accessibilityHint="Opens Sharing, to sign in and enter your partner’s code"
        >
          <Big title="Join my partner" glyph="sync" />
        </LineButton>
        <Text variant="footnote" tone="secondary" style={{ textAlign: 'center', paddingTop: SPACE.part }}>
          To join, your partner sends you a code from their phone.
        </Text>
      </View>
    </>
  );
}

function Baby({ onBack }: { onBack: () => void }) {
  const c = usePalette();
  // How many babies: one, twins or triplets. Twins share a birth date and a due date; each has a name and sex.
  const [count, setCount] = useState<1 | 2 | 3>(1);
  const [names, setNames] = useState(['', '', '']);
  const [sexes, setSexes] = useState<(BabySex | null)[]>([null, null, null]);
  const [birth, setBirth] = useState<number | null>(null);
  const [due, setDue] = useState<number | null>(null);
  // Each baby's face: made from a random number picked once for them here and the name as typed, so every letter gives
  // a new face, Backspace the last one, and no two Olives look alike. New face rolls again; parts picked by hand stay.
  // Once a parent picks a part, the face stops following the name (it's theirs now): only New face changes it.
  const [salts] = useState(() => [faceSalt(), faceSalt(), faceSalt()]);
  const [rolls, setRolls] = useState([0, 0, 0]);
  const [kept, setKept] = useState<Partial<Face>[]>([{}, {}, {}]);
  const [heldName, setHeldName] = useState<(string | null)[]>([null, null, null]);
  const [faceOpen, setFaceOpen] = useState<number | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  // Where each baby's row sits in the scroll, so a name being typed or a face being changed is brought into view
  // (above the keyboard, or with the parts under it) rather than left under the keyboard or the buttons.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const formY = useRef(0);
  const rowY = useRef<number[]>([]);
  const bringIntoView = (i: number) =>
    setTimeout(
      () =>
        scroll.current?.scrollTo({
          y: Math.max(0, formY.current + (rowY.current[i] ?? 0) - SPACE.near),
          animated: true,
        }),
      320,
    );
  // One baby: any background. Twins and triplets: each keeps a color family of its own (see inFamily).
  const faces = [0, 1, 2].map((i) => {
    const face = makeFace(`${salts[i]}|${(heldName[i] ?? names[i]).trim()}#${rolls[i]}`, kept[i]);
    return count === 1 ? face : inFamily(face, i, salts[0], kept[i]);
  });
  const roll = (i: number) => setRolls(rolls.map((r, j) => (j === i ? r + 1 : r)));
  const pickPart = (i: number) => (part: FacePart, value: number) => {
    setKept(kept.map((k, j) => (j === i ? withPick(faces[i], k, part, value) : k)));
    if (heldName[i] === null) setHeldName(heldName.map((h, j) => (j === i ? names[i] : h)));
  };
  // The further babies already added (Bring, then Back, then Done keeps twice): changed, never added again.
  const added = useRef<string[]>([]);
  // While typing a name, the buttons step aside so they never cover the field.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setTyping(true),
    );
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setTyping(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const filled = count > 1 || names[0].trim() !== '' || birth != null || sexes[0] != null || due != null;
  const setAt = <T,>(list: T[], i: number, v: T) => list.map((x, j) => (j === i ? v : x));

  const keep = () => {
    // The face they saw is the one they keep, even when they skip the rest.
    if (!filled) return Tracker.setBaby({ face: faces[0] }, currentBaby().id);
    Tracker.setBaby(
      {
        face: faces[0],
        ...(names[0].trim() && { name: names[0].trim() }),
        ...(birth != null && { birthDate: birth }),
        ...(due != null && { dueDate: due }),
        ...(sexes[0] && { sex: sexes[0] }),
      },
      currentBaby().id,
    );
    for (let i = 1; i < count; i++) {
      const id = added.current[i - 1];
      if (id)
        Tracker.setBaby({ name: names[i].trim(), birthDate: birth, dueDate: due, sex: sexes[i], face: faces[i] }, id);
      // In birth order: the household lists babies by when they were added.
      else
        added.current.push(
          Tracker.addBaby(names[i], birth, { dueDate: due, sex: sexes[i], createdAt: Date.now() + i, face: faces[i] }),
        );
    }
    for (const id of added.current.slice(count - 1)) Tracker.removeBaby(id);
    added.current = added.current.slice(0, count - 1);
    updateSettings({ together: true });
  };
  const save = () => {
    keep();
    finish();
  };
  // Keeps what's filled in, then opens the apps Sprig can import from over Welcome, so Back comes here. An import
  // there finishes Welcome and goes on to Today.
  const bring = () => {
    keep();
    router.push('/settings/bring');
  };
  const ORDER = ['First born', 'Second born', 'Third born'];
  const { divider, scrollProps } = useHeaderDivider();

  return (
    <>
      {/* The title stays put under Back, as on every pushed screen, and what scrolls goes under a hairline. */}
      <View style={{ gap: SPACE.near, paddingBottom: SPACE.near }}>
        <View style={{ flexDirection: 'row' }}>
          <HeaderIcon glyph="back" label="Back" onPress={onBack} />
        </View>
        <Text variant="largeTitle" weight={700} accessibilityRole="header" numberOfLines={1}>
          {count === 1 ? 'Your baby' : count === 2 ? 'Your twins' : 'Your triplets'}
        </Text>
        {divider && (
          <View
            style={{
              position: 'absolute',
              left: -SPACE.screen,
              right: -SPACE.screen,
              bottom: 0,
              height: StyleSheet.hairlineWidth,
              backgroundColor: c.hairline,
            }}
          />
        )}
      </View>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: SPACE.apart }}
        {...scrollProps}
      >
        <Text variant="body" tone="secondary" style={{ paddingBottom: SPACE.section }}>
          {count === 1 ? 'For their age' : 'For their ages'} and the growth charts. You can skip this and add it later
          in Baby › Details.
        </Text>
        <Segmented<1 | 2 | 3>
          label="How many babies"
          value={count}
          onChange={(n) => {
            setCount(n);
            setStudioOpen(false);
            setFaceOpen(null);
          }}
          options={[
            { value: 1, title: 'One baby' },
            { value: 2, title: 'Twins' },
            { value: 3, title: 'Triplets' },
          ]}
        />
        <View style={{ paddingTop: SPACE.section }} onLayout={(e) => (formY.current = e.nativeEvent.layout.y)}>
          {count === 1 && (
            <View style={{ paddingBottom: SPACE.group }}>
              <FaceStudio
                face={faces[0]}
                onRoll={() => roll(0)}
                onPick={pickPart(0)}
                onOpenChange={(open) => {
                  setStudioOpen(open);
                  if (open) {
                    Keyboard.dismiss();
                    rowY.current[0] = 0;
                    bringIntoView(0);
                  }
                }}
              />
            </View>
          )}
          {count === 1 && (
            <TextField
              value={names[0]}
              onChangeText={(t) => setNames(setAt(names, 0, t))}
              placeholder="Name"
              accessibilityLabel="Baby's name"
              autoCapitalize="words"
              returnKeyType="done"
            />
          )}
          <Row label="Born">
            {birth != null ? (
              <DateTimeField value={birth} onChange={setBirth} />
            ) : (
              <LineButton compact onPress={() => setBirth(new Date(new Date().setHours(0, 0, 0, 0)).getTime())}>
                <ButtonLabel title="Set birth date" />
              </LineButton>
            )}
          </Row>
          {/* Twins are most often early: their due date gives the corrected age. Optional, and only asked here. */}
          {count > 1 && (
            <Row label="Due, if born early">
              {due != null ? (
                <DateTimeField value={due} onChange={setDue} />
              ) : (
                <LineButton
                  compact
                  onPress={() => setDue(birth ?? new Date(new Date().setHours(0, 0, 0, 0)).getTime())}
                >
                  <ButtonLabel title="Set due date" />
                </LineButton>
              )}
            </Row>
          )}
          {count === 1 ? (
            <View style={{ paddingTop: SPACE.inset }}>
              <Segmented<BabySex>
                label="Sex, for the growth charts"
                value={sexes[0]}
                onChange={(v) => setSexes(setAt(sexes, 0, v))}
                options={[
                  { value: 'girl', title: 'Girl' },
                  { value: 'boy', title: 'Boy' },
                ]}
              />
            </View>
          ) : (
            Array.from({ length: count }, (_, i) => (
              <View
                key={i}
                style={{ paddingTop: SPACE.section, gap: SPACE.near }}
                onLayout={(e) => (rowY.current[i] = e.nativeEvent.layout.y)}
              >
                <Text variant="footnote" weight={600} tone="secondary">
                  {ORDER[i]}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset }}>
                  <FaceChip
                    face={faces[i]}
                    name={names[i].trim() || ORDER[i]}
                    open={faceOpen === i}
                    onPress={() => {
                      Keyboard.dismiss();
                      setFaceOpen(faceOpen === i ? null : i);
                      if (faceOpen !== i) bringIntoView(i);
                    }}
                  />
                  <View style={{ flex: 1 }}>
                    <TextField
                      value={names[i]}
                      onChangeText={(t) => setNames(setAt(names, i, t))}
                      onFocus={() => {
                        setFaceOpen(null);
                        bringIntoView(i);
                      }}
                      placeholder="Name"
                      accessibilityLabel={`${ORDER[i]} baby's name`}
                      autoCapitalize="words"
                      returnKeyType="done"
                    />
                  </View>
                </View>
                <TwinFacePanel
                  open={faceOpen === i}
                  face={faces[i]}
                  onRoll={() => roll(i)}
                  onPick={pickPart(i)}
                  onDone={() => setFaceOpen(null)}
                />
                <Segmented<BabySex>
                  label={`${ORDER[i]} baby's sex, for the growth charts`}
                  value={sexes[i]}
                  onChange={(v) => setSexes(setAt(sexes, i, v))}
                  options={[
                    { value: 'girl', title: 'Girl' },
                    { value: 'boy', title: 'Boy' },
                  ]}
                />
              </View>
            ))
          )}
        </View>
      </ScrollView>
      {/* Out of the way while typing, and while a face's parts are open (their Done is the one to tap then). */}
      <View style={{ gap: SPACE.near, display: typing || studioOpen || faceOpen !== null ? 'none' : 'flex' }}>
        <LineButton
          onPress={bring}
          style={{ minHeight: 52 }}
          accessibilityHint="Opens the apps Sprig can bring entries from"
        >
          <Big title="Bring your history from another app" glyph="import" />
        </LineButton>
        {/* Quiet until something is filled in: skipping is fine, so it shouldn't look like the main step. */}
        <LineButton
          look={filled ? { kind: 'solid', color: c.ink } : undefined}
          onPress={save}
          style={{ minHeight: 52 }}
        >
          <Big title={filled ? 'Done' : 'Skip for now'} color={filled ? solid(c, c.ink).ink : undefined} />
        </LineButton>
      </View>
    </>
  );
}

/** A main button's label: body size and semibold, like Today's tiles, so it holds its own under a large title. */
function Big({ title, glyph, color }: { title: string; glyph?: Glyph; color?: string }) {
  const c = usePalette();
  const ink = color ?? c.ink;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.near }}>
      {glyph && <Icon name={glyph} text="body" color={ink} />}
      <Text variant="body" weight={600} color={ink}>
        {title}
      </Text>
    </View>
  );
}
