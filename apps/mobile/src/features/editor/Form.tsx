// The editors' shared parts: a sheet with Cancel and Save, sections split by hairlines, rows,
// native date and time pickers, number and note fields. An editor for an entry also opens inline, in the entry's own
// row on Today and in History (`InlineEdit`): no sheet, nothing to save, each change kept as it's made (`useAutosave`).
import { MAX_TEXT } from '@sprig/shared';
import NativeDateTimePicker from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import { shiftOf, shortZone } from '../../data/zone';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type Ref,
} from 'react';
import { clockLocale, clockOptions, typedTime, uses24Hour } from '../../data/format';
import {
  Alert,
  Platform,
  ScrollView,
  Switch,
  TextInput,
  View,
  type SwitchProps,
  type TextInputProps,
} from 'react-native';
import { Press } from '../../ui/press';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ButtonLabel, Hairline, LineButton, useNow } from '../../ui/components';
import { haptic } from '../../ui/haptics';
import { light } from '../../ui/palette';
import { CORNER, font, Icon, SIZES, solid, Text, usePalette, SPACE } from '../../ui/theme';
import { Unfold } from '../../ui/unfold';

/** Whether an editor is open inline, in its entry's row, rather than in a sheet of its own. */
export const InlineEdit = createContext(false);
export const useInline = () => useContext(InlineEdit);
/**
 * The time zone of the entry being edited, when it was logged on another clock (data/zone.ts): its times are picked
 * as the clock read there, with the zone's short name beside them. Null: the phone's own clock.
 */
export const EntryZone = createContext<string | null>(null);

/** How long a change waits to be kept inline: a typed amount is kept once the typing stops, not at every digit. */
const SETTLE_MS = 600;

/**
 * Inline, keeps an editor's changes as they're made: `save` runs once `state` has changed and settled (if it can be
 * saved), and once more when the editor folds away with a change not yet kept. In a sheet it does nothing: Save does.
 * `state` is the editor's fields, compared as JSON, so the first draw keeps nothing.
 */
export function useAutosave(state: unknown, save: () => void, canSave = true) {
  const inline = useInline();
  const key = JSON.stringify(state);
  const [kept, setKept] = useState(key);
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!inline || key === kept || !canSave) {
      pending.current = null;
      return;
    }
    const keep = () => {
      pending.current = null;
      save();
      setKept(key);
    };
    pending.current = keep;
    const t = setTimeout(keep, SETTLE_MS);
    return () => clearTimeout(t);
  });
  // Folded away before a change settled: keep it then.
  useEffect(() => () => pending.current?.(), []);
}

type SheetProps = {
  title: string;
  onSave: () => void;
  canSave?: boolean;
  /** What Save does, for VoiceOver: Save, or Show. */
  saveTitle?: string;
  children: ReactNode;
};

/**
 * An editor's sheet. `zone`: the time zone of the entry being edited, when it was logged on another clock: every
 * time in it is picked on that clock (`EntryZone`).
 */
export function Sheet({ zone, ...p }: SheetProps & { zone?: string | null }) {
  return (
    <EntryZone.Provider value={zone ?? null}>
      <SheetBody {...p} />
    </EntryZone.Provider>
  );
}

function SheetBody({ title, onSave, canSave = true, saveTitle = 'Save', children }: SheetProps) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  // Inline, in its entry's row: just the fields.
  if (useInline()) return <View>{children}</View>;
  return (
    // An iOS form sheet with a scroll view expects exactly these two subviews, the header (kept
    // unflattened by collapsable={false}) and the scroll view. Any wrapper, such as a
    // KeyboardAvoidingView, puts the header under the scroll view.
    <>
      <View
        collapsable={false}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: SPACE.inset,
          paddingTop: SPACE.group,
          paddingBottom: SPACE.near,
          backgroundColor: c.paper,
        }}
      >
        <HeaderButton title="Cancel" glyph="close" onPress={() => router.back()} />
        <Text
          variant="body"
          weight={600}
          style={{ flex: 1, textAlign: 'center' }}
          accessibilityRole="header"
          numberOfLines={1}
        >
          {title}
        </Text>
        <HeaderButton title={saveTitle} glyph="check" prominent disabled={!canSave} onPress={onSave} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        style={{ backgroundColor: c.paper }}
        contentContainerStyle={{ paddingHorizontal: SPACE.screen, paddingBottom: insets.bottom + SPACE.end }}
      >
        {children}
      </ScrollView>
    </>
  );
}

/** An editor opened for an entry that isn't in the log (deleted here or by a partner, or from a newer Sprig's kind):
 * say so, with only Close, rather than open a blank form whose Save would add a new entry. */
export function MissingEntry() {
  const c = usePalette();
  return (
    <View style={{ flex: 1, backgroundColor: c.paper }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: SPACE.inset,
          paddingTop: SPACE.group,
          paddingBottom: SPACE.near,
        }}
      >
        <HeaderButton title="Close" glyph="close" onPress={() => router.back()} />
      </View>
      <View style={{ paddingHorizontal: SPACE.screen, paddingTop: SPACE.apart, gap: SPACE.near }}>
        <Text variant="title3" weight={600} accessibilityRole="header">
          This entry is gone
        </Text>
        <Text variant="body" tone="secondary">
          It may have been deleted, here or on another phone.
        </Text>
      </View>
    </View>
  );
}

function HeaderButton(p: {
  title: string;
  glyph: 'close' | 'check';
  prominent?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const c = usePalette();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={p.title}
      accessibilityState={{ disabled: !!p.disabled }}
      disabled={p.disabled}
      onPress={p.onPress}
      hitSlop={8}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: p.prominent ? solid(c, c.ink).fill : c.wash,
        opacity: p.disabled ? 0.35 : 1,
      }}
    >
      <Icon name={p.glyph} role="solo" color={p.prominent ? solid(c, c.ink).ink : c.ink} />
    </Press>
  );
}

/** A group of rows with an optional header above and footer below. */
export function Section({ header, footer, children }: { header?: string; footer?: ReactNode; children: ReactNode }) {
  // Inline, under its entry's row, everything sits closer: the row is the heading (as on Today's sleep card).
  const inline = useInline();
  return (
    <View style={{ paddingTop: inline ? SPACE.inset : SPACE.section }}>
      {header && (
        <Text variant="footnote" weight={600} tone="secondary" style={{ marginBottom: SPACE.part }}>
          {header}
        </Text>
      )}
      <View>{children}</View>
      {footer && (
        <View style={{ marginTop: SPACE.near }}>
          {typeof footer === 'string' ? (
            <Text variant="footnote" tone="secondary">
              {footer}
            </Text>
          ) : (
            footer
          )}
        </View>
      )}
    </View>
  );
}

/** A labelled row: label (and an optional line under it) on the left, the control on the right. */
export function Row({
  label,
  sub,
  subColor,
  children,
  last,
}: {
  label: string;
  sub?: string;
  subColor?: string;
  children?: ReactNode;
  last?: boolean;
}) {
  // Inline, a label is quiet, as a reveal's are (`Line`): the entry's row above it is what's read first.
  const inline = useInline();
  return (
    <>
      {/* Inline it wraps, so a time's wheel can unfold full width under its row. */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: inline ? 'wrap' : 'nowrap',
          alignItems: 'center',
          minHeight: inline ? 44 : 52,
          columnGap: SPACE.inset,
          rowGap: SPACE.part,
          paddingVertical: inline ? SPACE.part : SPACE.near,
        }}
      >
        <View style={{ flex: 1, gap: SPACE.part }}>
          {inline ? (
            <Text variant="footnote" weight={600} tone="secondary">
              {label}
            </Text>
          ) : (
            <Text>{label}</Text>
          )}
          {sub && (
            <Text variant="footnote" figures color={subColor} tone="secondary">
              {sub}
            </Text>
          )}
        </View>
        {children}
      </View>
      {!last && !inline && <Hairline />}
    </>
  );
}

/** A date and time, or a time only. Native pickers: inline on iOS, dialogs on Android. */
type DateTimeProps = {
  value: number;
  onChange: (t: number) => void;
  min?: number;
  max?: number;
  timeOnly?: boolean;
  /** A calendar day with no time of day (a due date). */
  dateOnly?: boolean;
};

export function DateTimeField(p: DateTimeProps) {
  const zone = useContext(EntryZone);
  const now = useNow(30_000);
  const d = zone ? shiftOf(zone, p.value) : 0;
  if (d === 0) return <ClockField {...p} />;
  return (
    <ClockField
      {...p}
      value={p.value + d}
      min={p.min !== undefined ? p.min + d : undefined}
      max={(p.max ?? now) + d}
      onChange={(t) => p.onChange(t - d)}
      zoneName={shortZone(zone!, p.value)}
    />
  );
}

function ClockField({
  value,
  onChange,
  min,
  max: maxTime,
  timeOnly,
  dateOnly,
  zoneName,
}: DateTimeProps & { zoneName?: string }) {
  const c = usePalette();
  const inline = useInline();
  const now = useNow(30_000);
  const max = maxTime ?? now;
  const [open, setOpen] = useState<'date' | 'time' | null>(null);
  // Which wheel the iPhone's inline picker shows, kept while it folds away.
  const [wheel, setWheel] = useState<'date' | 'time'>('time');
  const clamp = (t: number) => Math.max(min ?? -Infinity, Math.min(max, t));

  if (Platform.OS === 'ios' && inline) {
    // Under an entry's row the system's compact picker is too loud: chips the size of the fields around them, and a
    // tap unfolds the wheel in place under the row (which wraps to give it the width), as everything here unfolds.
    const d = new Date(value);
    const chip = (label: string, which: 'date' | 'time') => {
      const on = open === which;
      return (
        <Press
          accessibilityRole="button"
          accessibilityLabel={which === 'date' ? `Date, ${label}` : `Time, ${label}`}
          accessibilityState={{ expanded: on }}
          onPress={() => {
            haptic.select();
            setWheel(which);
            setOpen(on ? null : which);
          }}
          fill={{ rest: on ? c.hairline : c.wash, pressed: c.hairline }}
          style={{ borderRadius: CORNER, paddingHorizontal: SPACE.inset, paddingVertical: SPACE.near }}
        >
          <Text variant="subheadline" weight={on ? 600 : 400} figures>
            {label}
          </Text>
        </Press>
      );
    };
    return (
      <>
        <View style={{ flexDirection: 'row', gap: SPACE.near }}>
          {!timeOnly && chip(d.toLocaleDateString([], { month: 'short', day: 'numeric' }), 'date')}
          {!dateOnly && chip(d.toLocaleTimeString([], clockOptions()), 'time')}
          {zoneName && <ZoneName name={zoneName} />}
        </View>
        <View style={{ width: '100%' }}>
          <Unfold open={open !== null}>
            {wheel === 'time' && <TypeTime value={value} min={min} max={max} onChange={onChange} />}
            <NativeDateTimePicker
              key={`${wheel}-${clockLocale() ?? 'phone'}`}
              value={d}
              mode={wheel}
              display="spinner"
              locale={clockLocale()}
              themeVariant={c === light ? 'light' : 'dark'}
              textColor={c.ink}
              minimumDate={min !== undefined ? new Date(min) : undefined}
              maximumDate={new Date(max)}
              onValueChange={(_e, picked) => onChange(clamp(picked.getTime()))}
              style={{ height: 180 }}
            />
          </Unfold>
        </View>
      </>
    );
  }

  if (Platform.OS === 'ios') {
    const picker = (
      <NativeDateTimePicker
        // A new picker when the 12/24-hour choice changes: one that loses its locale keeps the old one.
        key={clockLocale() ?? 'phone'}
        value={new Date(value)}
        mode={timeOnly ? 'time' : dateOnly ? 'date' : 'datetime'}
        display="compact"
        locale={clockLocale()}
        accentColor={c.ink}
        minimumDate={min !== undefined ? new Date(min) : undefined}
        maximumDate={new Date(max)}
        onValueChange={(_e, d) => onChange(clamp(d.getTime()))}
      />
    );
    if (!zoneName) return picker;
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.near }}>
        {picker}
        <ZoneName name={zoneName} />
      </View>
    );
  }

  const chip = (label: string, which: 'date' | 'time') => (
    <Press
      accessibilityRole="button"
      onPress={() => setOpen(which)}
      fill={{ rest: c.wash, pressed: c.hairline }}
      style={{ borderRadius: CORNER, paddingHorizontal: SPACE.inset, paddingVertical: SPACE.near }}
    >
      <Text variant="subheadline" figures>
        {label}
      </Text>
    </Press>
  );
  const d = new Date(value);
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.near }}>
      {!timeOnly && chip(d.toLocaleDateString([], { month: 'short', day: 'numeric' }), 'date')}
      {!dateOnly && chip(d.toLocaleTimeString([], clockOptions()), 'time')}
      {zoneName && <ZoneName name={zoneName} />}
      {open && (
        <NativeDateTimePicker
          value={d}
          mode={open}
          design="material"
          is24Hour={uses24Hour()}
          accentColor={c.ink}
          minimumDate={min !== undefined ? new Date(min) : undefined}
          maximumDate={new Date(max)}
          onValueChange={(_e, picked) => {
            setOpen(null);
            // Keep the part this dialog didn't set.
            const next = new Date(value);
            if (open === 'date') next.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
            else next.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
            onChange(clamp(next.getTime()));
          }}
          onDismiss={() => setOpen(null)}
        />
      )}
    </View>
  );
}

/**
 * Over the time wheel: the time typed on the number pad instead ("435" is 4:35), for anyone quicker typing than rolling.
 * Each digit moves the wheel as soon as it makes a time, to the 4:35 nearest the one shown.
 */
function TypeTime({
  value,
  min,
  max,
  onChange,
}: {
  value: number;
  min?: number;
  max: number;
  onChange: (t: number) => void;
}) {
  const c = usePalette();
  const [text, setText] = useState('');
  // Where the time was when typing began, so each digit is read against that, not against the last digit's time.
  const [from, setFrom] = useState(value);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.inset, paddingTop: SPACE.near }}>
      <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
        Or type it
      </Text>
      <TextInput
        maxFontSizeMultiplier={1.6}
        value={text}
        onFocus={() => {
          setFrom(value);
          setText('');
        }}
        onChangeText={(t) => {
          const digits = t.replace(/\D/g, '').slice(0, 4);
          setText(digits.length > 2 ? `${digits.slice(0, -2)}:${digits.slice(-2)}` : digits);
          // "4" could still become "435": a short one waits for the keyboard to close.
          const at = digits.length >= 3 ? typedTime(digits, from, max, min) : null;
          if (at !== null) onChange(at);
        }}
        onEndEditing={() => {
          const at = text.length && text.length <= 2 ? typedTime(text, from, max, min) : null;
          if (at !== null) onChange(at);
        }}
        keyboardType="number-pad"
        placeholder={new Date(value).toLocaleTimeString([], clockOptions()).replace(/\s?[AP]M$/i, '')}
        placeholderTextColor={c.tertiary}
        accessibilityLabel="Type the time"
        accessibilityHint="Four digits, like 4 3 5 for 4:35"
        returnKeyType="done"
        selectTextOnFocus
        style={[
          font(SIZES.subheadline, 400, true),
          {
            color: c.ink,
            textAlign: 'center',
            minWidth: 88,
            paddingVertical: SPACE.near,
            paddingHorizontal: SPACE.inset,
            backgroundColor: c.wash,
            borderRadius: CORNER,
          },
        ]}
      />
    </View>
  );
}

/** The short name of the clock a time is picked on ("EST"), beside it, when it isn't the phone's. */
function ZoneName({ name }: { name: string }) {
  return (
    <Text variant="footnote" tone="secondary" style={{ alignSelf: 'center' }}>
      {name}
    </Text>
  );
}

/** A decimal typed in display units, with its unit after it. */
export function NumberInput({
  value,
  onChangeText,
  unit,
  width = 96,
  ...rest
}: TextInputProps & { unit: string; width?: number }) {
  const c = usePalette();
  const size = useInline() ? SIZES.subheadline : SIZES.body;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.part }}>
      <TextInput
        maxFontSizeMultiplier={1.6}
        value={value}
        onChangeText={onChangeText}
        keyboardType="decimal-pad"
        placeholder="—"
        placeholderTextColor={c.tertiary}
        selectTextOnFocus
        style={[
          font(size, 400, true),
          {
            color: c.ink,
            textAlign: 'right',
            minWidth: width,
            paddingVertical: SPACE.near,
            paddingHorizontal: SPACE.inset,
            backgroundColor: c.wash,
            borderRadius: CORNER,
          },
        ]}
        {...rest}
      />
      <Text variant={size === SIZES.body ? 'body' : 'subheadline'} tone="secondary" style={{ minWidth: 24 }}>
        {unit}
      </Text>
    </View>
  );
}

/** A text field. It stops at MAX_TEXT: the server refuses longer text, and a refused write is undone on the phone. */
export function TextField(props: TextInputProps & { ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const c = usePalette();
  const inline = useInline();
  return (
    <TextInput
      maxFontSizeMultiplier={1.6}
      maxLength={MAX_TEXT}
      placeholderTextColor={c.tertiary}
      {...props}
      style={[
        font(inline ? SIZES.subheadline : SIZES.body),
        {
          color: c.ink,
          paddingVertical: SPACE.inset,
          paddingHorizontal: SPACE.inset,
          backgroundColor: c.wash,
          borderRadius: CORNER,
          marginVertical: SPACE.part,
        },
        props.style,
      ]}
    />
  );
}

export function NoteField({
  value,
  onChange,
  placeholder = 'Optional',
}: {
  value: string;
  onChange: (s: string) => void;
  placeholder?: string;
}) {
  const inline = useInline();
  return (
    <Section header="Note">
      <TextField
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        multiline
        accessibilityLabel="Note"
        style={{ minHeight: inline ? 40 : 48 }}
      />
    </Section>
  );
}

/** Delete, after a confirmation. Deletes are soft: the entry is marked deleted, not erased. */
export function DeleteButton({ what, onDelete }: { what: string; onDelete: () => void }) {
  const c = usePalette();
  const inline = useInline();
  return (
    <View style={{ paddingTop: inline ? SPACE.group : SPACE.apart, alignItems: inline ? 'flex-start' : 'stretch' }}>
      <LineButton
        compact={inline}
        onPress={() =>
          Alert.alert(`Delete this ${what}?`, undefined, [
            {
              text: `Delete ${what}`,
              style: 'destructive',
              onPress: () => {
                onDelete();
                // Inline, the row folds away with its entry; a sheet closes.
                if (!inline) router.back();
              },
            },
            { text: 'Cancel', style: 'cancel' },
          ])
        }
      >
        {inline ? (
          <ButtonLabel title={`Delete ${what}`} glyph="trash" />
        ) : (
          <Text variant="subheadline" weight={500} color={c.ink} style={{ textAlign: 'center' }}>
            Delete {what}
          </Text>
        )}
      </LineButton>
    </View>
  );
}

/** Typed text to a positive number, accepting a comma as the decimal mark. */
export function parseNumber(text: string): number | null {
  const v = Number(text.trim().replace(',', '.'));
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** A number as editable text: up to two decimals, no grouping. */
export const numberText = (v: number) => String(Math.round(v * 100) / 100);

/** A form's on/off: inline, under an entry's row, a size smaller, like the fields around it. */
export function Toggle(props: SwitchProps) {
  const inline = useInline();
  return (
    <Switch
      {...props}
      style={[
        inline && {
          transform: [{ scale: 0.8 }],
          /* drawn: takes back the scaled switch's empty edge */ marginRight: -6,
        },
        props.style,
      ]}
    />
  );
}
