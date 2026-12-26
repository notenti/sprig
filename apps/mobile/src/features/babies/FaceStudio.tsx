// Making a baby's face (src/data/face.ts): the face, Shuffle to roll again, and Customize, which unfolds in place
// (ui skill §9) into the parts, each choice drawn as the baby's own face with that part, so there's nothing to read.
// Welcome uses it for one baby (`FaceStudio`) and, beside each name, for twins (`FaceChip` and `FacePanel`); Baby ›
// Details uses `FaceStudio`, with the baby's name and age as its caption.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { ScrollView, View } from 'react-native';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { FACE_PARTS, faceOrder, faceToCell, type Face, type FacePart } from '../../data/face';
import { haptic } from '../../ui/haptics';
import { FACE_ART, faceTone } from '../../ui/palette';
import { SPRINGS } from '../../ui/physics';
import { Press } from '../../ui/press';
import { ButtonLabel, LineButton, Segmented } from '../../ui/components';
import { Roll, Unfold } from '../../ui/unfold';
import { Icon, SPACE, Text, usePalette, useReduceMotion } from '../../ui/theme';
import { BabyFace, type BabyFaceHandle } from './BabyFace';

/** A live face that settles in when it changes: the new one grows from a little smaller, a touch over and back. It
 * follows a finger on it and smiles when it lifts. */
export function PoppingFace({ face, size, ref }: { face: Face; size: number; ref?: Ref<BabyFaceHandle> }) {
  const reduce = useReduceMotion();
  const scale = useSharedValue(1);
  const key = faceToCell(face);
  useEffect(() => {
    if (reduce) return;
    scale.set(0.88);
    scale.set(withSpring(1, SPRINGS.tile));
  }, [key, reduce, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Reanimated.View style={style}>
      <BabyFace ref={ref} face={face} size={size} live follow />
    </Reanimated.View>
  );
}

type Tab = 'skin' | 'hair' | 'eyes' | 'mouth' | 'extras' | 'color';
const TABS: { value: Tab; title: string }[] = [
  { value: 'skin', title: 'Skin' },
  { value: 'hair', title: 'Hair' },
  { value: 'eyes', title: 'Eyes' },
  { value: 'mouth', title: 'Mouth' },
  { value: 'extras', title: 'Extras' },
  { value: 'color', title: 'Color' },
];

/** What each tab holds: a row of faces (a part drawn on the baby) and maybe a row of colors. */
const ROWS: Record<Tab, { faces?: FacePart[]; swatches?: { part: FacePart; colors: readonly string[] } }> = {
  skin: { swatches: { part: 'skin', colors: FACE_ART.skin } },
  hair: { faces: ['hair'], swatches: { part: 'hairColor', colors: FACE_ART.hair } },
  eyes: { faces: ['eyes', 'brows'] },
  mouth: { faces: ['mouth', 'nose', 'cheeks'] },
  extras: { faces: ['hat', 'neck'], swatches: { part: 'outfit', colors: FACE_ART.outfit } },
  color: { faces: ['bg'] },
};

const LABEL: Record<FacePart, string> = {
  skin: 'Skin',
  hair: 'Hair',
  hairColor: 'Hair color',
  eyes: 'Eyes',
  brows: 'Brows',
  nose: 'Nose',
  mouth: 'Mouth',
  cheeks: 'Cheeks',
  hat: 'Hat',
  neck: 'Neckline',
  outfit: 'Outfit',
  bg: 'Background',
};

const MINI = 48;

/** A choice in a row: the thing itself, with an ink ring when it's the one picked. */
function Choice({
  on,
  label,
  onPress,
  children,
  size,
}: {
  on: boolean;
  label: string;
  onPress: () => void;
  children: ReactNode;
  size: number;
}) {
  const c = usePalette();
  return (
    <Press
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={{
        width: size + 8,
        height: size + 8,
        borderRadius: (size + 8) / 2,
        borderWidth: 2,
        borderColor: on ? c.ink : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {children}
    </Press>
  );
}

/**
 * A row of choices that scrolls sideways, opening on (and following) the one picked.
 * Taps land while the keyboard is still going away.
 */
function ChoiceRow({ at, step, label, children }: { at: number; step: number; label?: string; children: ReactNode }) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const width = useRef(0);
  const reduce = useReduceMotion();
  const centre = (animated: boolean) =>
    ref.current?.scrollTo({ x: Math.max(0, at * step - width.current / 2 + step / 2), animated });
  // Flipping with the arrows keeps the pick in view.
  useEffect(() => {
    if (width.current) centre(!reduce);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityLabel={label}
      onLayout={(e) => {
        if (width.current) return;
        width.current = e.nativeEvent.layout.width;
        centre(false);
      }}
    >
      <View style={{ flexDirection: 'row', gap: SPACE.part }}>{children}</View>
    </ScrollView>
  );
}

/**
 * A row's name, and back and next buttons that flip through its choices one tap at a time (round from the last to the
 * first), so a parent can watch the big face change without hunting along the row.
 */
function Flip({ part, at, onPick }: { part: FacePart; at: number; onPick: (value: number) => void }) {
  const c = usePalette();
  const order = faceOrder(part);
  const i = Math.max(0, order.indexOf(at));
  const step = (d: number) => onPick(order[(i + d + order.length) % order.length]);
  const button = (glyph: 'back' | 'chevron', label: string, d: number) => (
    <Press
      onPress={() => step(d)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={`Shows the ${d < 0 ? 'previous' : 'next'} ${LABEL[part].toLowerCase()}`}
      fill={{ rest: c.wash, pressed: c.hairline }}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name={glyph} role="solo" text="subheadline" color={c.ink} />
    </Press>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
      <Text variant="subheadline" weight={600} style={{ flex: 1 }}>
        {LABEL[part]}
      </Text>
      <Text variant="footnote" tone="secondary" style={{ fontVariant: ['tabular-nums'] }}>
        {i + 1} of {order.length}
      </Text>
      {button('back', `Previous ${LABEL[part].toLowerCase()}`, -1)}
      {button('chevron', `Next ${LABEL[part].toLowerCase()}`, 1)}
    </View>
  );
}

/** Words for a choice, read by VoiceOver: "Hair: curls". */
const WORDS: Record<string, string> = { vneck: 'V-neck', blushFreckles: 'blush and freckles' };
const say = (part: FacePart, i: number) => {
  const name: string = FACE_PARTS[part][i];
  return `${LABEL[part]}: ${WORDS[name] ?? name.replace(/([A-Z])/g, ' $1').toLowerCase()}`;
};

/**
 * The parts, a tab at a time. `top` sits above the tabs (twins: Shuffle and Done). A part picked here goes to
 * `onPick`; the face shown in each choice is `face` with that one part changed.
 */
export function FacePanel({
  face,
  onPick,
  top,
}: {
  face: Face;
  onPick: (part: FacePart, value: number) => void;
  top?: ReactNode;
}) {
  const c = usePalette();
  const [tab, setTab] = useState<Tab>('skin');
  const rows = ROWS[tab];
  const pick = (part: FacePart, value: number) => {
    haptic.select();
    onPick(part, value);
  };
  // A hair choice is shown without a hat over it, so the hair can be seen.
  const shown = (part: FacePart, i: number): Face =>
    part === 'hair' ? { ...face, hair: i, hat: 0 } : { ...face, [part]: i };
  return (
    <View style={{ paddingTop: SPACE.group, gap: SPACE.inset }}>
      {top}
      <Segmented<Tab> label="Part of the face" value={tab} onChange={setTab} options={TABS} compact={false} />
      {rows.faces?.map((part) => (
        <View key={`${tab}-${part}`} style={{ gap: SPACE.part }}>
          <Flip part={part} at={face[part]} onPick={(v) => pick(part, v)} />
          <ChoiceRow at={faceOrder(part).indexOf(face[part])} step={MINI + 8 + SPACE.part} label={LABEL[part]}>
            {faceOrder(part).map((i) => (
              <Choice key={i} size={MINI} on={face[part] === i} label={say(part, i)} onPress={() => pick(part, i)}>
                <BabyFace face={shown(part, i)} size={MINI} />
              </Choice>
            ))}
          </ChoiceRow>
        </View>
      ))}
      {rows.swatches && (
        <View key={`${tab}-swatches`} style={{ gap: SPACE.part }}>
          <Flip part={rows.swatches.part} at={face[rows.swatches.part]} onPick={(v) => pick(rows.swatches!.part, v)} />
          <ChoiceRow
            at={faceOrder(rows.swatches.part).indexOf(face[rows.swatches.part])}
            step={(rows.swatches.part === 'skin' ? 40 : 32) + 8 + SPACE.part}
            label={LABEL[rows.swatches.part]}
          >
            <>
              {faceOrder(rows.swatches.part).map((i) => {
                const part = rows.swatches!.part;
                const hex = rows.swatches!.colors[i];
                const d = part === 'skin' ? 40 : 32;
                return (
                  <Choice key={i} size={d} on={face[part] === i} label={say(part, i)} onPress={() => pick(part, i)}>
                    <View
                      style={{
                        width: d,
                        height: d,
                        borderRadius: d / 2,
                        backgroundColor: faceTone(c, hex),
                        borderWidth: hex === FACE_ART.white ? 1 : 0,
                        borderColor: c.hairline,
                      }}
                    />
                  </Choice>
                );
              })}
            </>
          </ChoiceRow>
        </View>
      )}
    </View>
  );
}

/** A pill with a glyph and a word, as wide as it needs. */
function Pill({
  glyph,
  title,
  onPress,
  hint,
}: {
  glyph: 'repeat' | 'edit' | 'check';
  title: string;
  onPress: () => void;
  hint?: string;
}) {
  return (
    <LineButton compact onPress={onPress} accessibilityLabel={title} accessibilityHint={hint}>
      <ButtonLabel title={title} glyph={glyph} />
    </LineButton>
  );
}

/** One baby's face, big, with Shuffle and Customize; Customize unfolds the parts under it and becomes Done. */
export function FaceStudio({
  face,
  onRoll,
  onPick,
  onOpenChange,
  size = 120,
  caption,
  faceRef,
}: {
  face: Face;
  onRoll: () => void;
  onPick: (part: FacePart, value: number) => void;
  /** Told when Customize opens or folds the parts (Welcome makes room for them). */
  onOpenChange?: (open: boolean) => void;
  size?: number;
  /** Between the face and its buttons: who it is (Details puts the name and age there). */
  caption?: ReactNode;
  /** The big face, for a caption with their name in it (nameWatch.ts). */
  faceRef?: Ref<BabyFaceHandle>;
}) {
  const [open, setOpenState] = useState(false);
  const setOpen = (v: boolean) => {
    setOpenState(v);
    onOpenChange?.(v);
  };
  const roll = () => {
    haptic.select();
    onRoll();
  };
  return (
    <View>
      <View style={{ alignItems: 'center', gap: SPACE.inset }}>
        <PoppingFace ref={faceRef} face={face} size={size} />
        {caption}
        <View style={{ flexDirection: 'row', gap: SPACE.near }}>
          <Pill glyph="repeat" title="Shuffle" onPress={roll} hint="Makes another face" />
          <LineButton
            compact
            onPress={() => {
              haptic.act();
              setOpen(!open);
            }}
            accessibilityLabel={open ? 'Done' : 'Customize face'}
            accessibilityHint={open ? 'Folds the face parts away' : 'Shows the parts of the face to change'}
          >
            <Roll
              index={open ? 1 : 0}
              items={[
                <ButtonLabel key="change" title="Customize" glyph="edit" />,
                <ButtonLabel key="done" title="Done" glyph="check" />,
              ]}
            />
          </LineButton>
        </View>
      </View>
      <Unfold open={open}>
        <FacePanel face={face} onPick={onPick} />
      </Unfold>
    </View>
  );
}

/** A twin's face beside their name, with a pencil on it: a tap unfolds their parts under the row. */
export function FaceChip({
  face,
  name,
  open,
  onPress,
  size = 56,
}: {
  face: Face;
  name: string;
  open: boolean;
  onPress: () => void;
  size?: number;
}) {
  const c = usePalette();
  return (
    <Press
      onPress={() => {
        haptic.act();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${name || 'Baby'}’s face`}
      accessibilityState={{ expanded: open }}
      accessibilityHint={open ? 'Folds the face parts away' : 'Shows the parts of the face to change'}
      style={{ width: size, height: size }}
    >
      <PoppingFace face={face} size={size} />
      <View
        style={{
          position: 'absolute',
          right: -SPACE.part,
          bottom: -SPACE.part,
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: c.wash,
          borderWidth: 2,
          borderColor: c.paper,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={open ? 'check' : 'edit'} text={12} color={c.ink} />
      </View>
    </Press>
  );
}

/** Under a twin's row: Shuffle and Done, then the parts. */
export function TwinFacePanel({
  open,
  face,
  onRoll,
  onPick,
  onDone,
}: {
  open: boolean;
  face: Face;
  onRoll: () => void;
  onPick: (part: FacePart, value: number) => void;
  onDone: () => void;
}) {
  return (
    <Unfold open={open}>
      <FacePanel
        face={face}
        onPick={onPick}
        top={
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Pill
              glyph="repeat"
              title="Shuffle"
              onPress={() => {
                haptic.select();
                onRoll();
              }}
              hint="Makes another face"
            />
            <Pill
              glyph="check"
              title="Done"
              onPress={() => {
                haptic.act();
                onDone();
              }}
            />
          </View>
        }
      />
    </Unfold>
  );
}
