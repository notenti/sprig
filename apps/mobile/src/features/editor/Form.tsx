// The editors' shared parts: a sheet with Cancel and Save, sections split by hairlines, rows,
// native date and time pickers, number and note fields.
import { MAX_TEXT } from '@sprig/shared';
import NativeDateTimePicker from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { clockLocale, clockOptions, uses24Hour } from '../../data/format';
import { Alert, Platform, Pressable, ScrollView, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Hairline, LineButton, useNow } from '../../ui/components';
import { CORNER, font, Icon, SIZES, solid, Text, usePalette } from '../../ui/theme';

export function Sheet({
  title,
  onSave,
  canSave = true,
  saveTitle = 'Save',
  children,
}: {
  title: string;
  onSave: () => void;
  canSave?: boolean;
  /** What Save does, for VoiceOver: Save, or Show. */
  saveTitle?: string;
  children: ReactNode;
}) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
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
          paddingHorizontal: 12,
          paddingTop: 16,
          paddingBottom: 8,
          backgroundColor: c.paper,
        }}
      >
        <HeaderButton title="Cancel" glyph="close" onPress={() => router.back()} />
        <Text variant="body" weight={600} style={{ flex: 1, textAlign: 'center' }} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        <HeaderButton title={saveTitle} glyph="check" prominent disabled={!canSave} onPress={onSave} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        style={{ backgroundColor: c.paper }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }}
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
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 16, paddingBottom: 8 }}>
        <HeaderButton title="Close" glyph="close" onPress={() => router.back()} />
      </View>
      <View style={{ paddingHorizontal: 20, paddingTop: 24, gap: 6 }}>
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

function HeaderButton(p: { title: string; glyph: 'close' | 'check'; prominent?: boolean; disabled?: boolean; onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={p.title}
      accessibilityState={{ disabled: !!p.disabled }}
      disabled={p.disabled}
      onPress={p.onPress}
      hitSlop={8}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: p.prominent ? solid(c, c.ink).fill : c.wash,
        opacity: p.disabled ? 0.35 : pressed ? 0.7 : 1,
      })}
    >
      <Icon name={p.glyph} role="solo" color={p.prominent ? solid(c, c.ink).ink : c.ink} />
    </Pressable>
  );
}

/** A group of rows with an optional header above and footer below. */
export function Section({ header, footer, children }: { header?: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ paddingTop: 20 }}>
      {header && (
        <Text variant="footnote" weight={600} tone="secondary" style={{ marginBottom: 4 }}>
          {header}
        </Text>
      )}
      <View>{children}</View>
      {footer && <View style={{ marginTop: 8 }}>{typeof footer === 'string' ? <Text variant="footnote" tone="secondary">{footer}</Text> : footer}</View>}
    </View>
  );
}

/** A labelled row: label (and an optional line under it) on the left, the control on the right. */
export function Row({ label, sub, subColor, children, last }: { label: string; sub?: string; subColor?: string; children?: ReactNode; last?: boolean }) {
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: 12, paddingVertical: 6 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text>{label}</Text>
          {sub && (
            <Text variant="footnote" figures color={subColor} tone="secondary">
              {sub}
            </Text>
          )}
        </View>
        {children}
      </View>
      {!last && <Hairline />}
    </>
  );
}

/** A date and time, or a time only. Native pickers: inline on iOS, dialogs on Android. */
export function DateTimeField({
  value,
  onChange,
  min,
  max: maxTime,
  timeOnly,
}: {
  value: number;
  onChange: (t: number) => void;
  min?: number;
  max?: number;
  timeOnly?: boolean;
}) {
  const c = usePalette();
  const now = useNow(30_000);
  const max = maxTime ?? now;
  const [open, setOpen] = useState<'date' | 'time' | null>(null);
  const clamp = (t: number) => Math.max(min ?? -Infinity, Math.min(max, t));

  if (Platform.OS === 'ios') {
    return (
      <NativeDateTimePicker
        // A new picker when the 12/24-hour choice changes: one that loses its locale keeps the old one.
        key={clockLocale() ?? 'phone'}
        value={new Date(value)}
        mode={timeOnly ? 'time' : 'datetime'}
        display="compact"
        locale={clockLocale()}
        accentColor={c.ink}
        minimumDate={min !== undefined ? new Date(min) : undefined}
        maximumDate={new Date(max)}
        onValueChange={(_e, d) => onChange(clamp(d.getTime()))}
      />
    );
  }

  const chip = (label: string, which: 'date' | 'time') => (
    <Pressable
      accessibilityRole="button"
      onPress={() => setOpen(which)}
      style={({ pressed }) => ({ backgroundColor: pressed ? c.hairline : c.wash, borderRadius: CORNER, paddingHorizontal: 12, paddingVertical: 8 })}
    >
      <Text variant="subheadline" figures>
        {label}
      </Text>
    </Pressable>
  );
  const d = new Date(value);
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {!timeOnly && chip(d.toLocaleDateString([], { month: 'short', day: 'numeric' }), 'date')}
      {chip(d.toLocaleTimeString([], clockOptions()), 'time')}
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

/** A decimal typed in display units, with its unit after it. */
export function NumberInput({ value, onChangeText, unit, width = 96, ...rest }: TextInputProps & { unit: string; width?: number }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <TextInput
        maxFontSizeMultiplier={1.6}
        value={value}
        onChangeText={onChangeText}
        keyboardType="decimal-pad"
        placeholder="—"
        placeholderTextColor={c.tertiary}
        selectTextOnFocus
        style={[font(SIZES.body, 400, true), { color: c.ink, textAlign: 'right', minWidth: width, paddingVertical: 8, paddingHorizontal: 10, backgroundColor: c.wash, borderRadius: CORNER }]}
        {...rest}
      />
      <Text tone="secondary" style={{ minWidth: 24 }}>
        {unit}
      </Text>
    </View>
  );
}

/** A text field. It stops at MAX_TEXT: the server refuses longer text, and a refused write is undone on the phone. */
export function TextField(props: TextInputProps) {
  const c = usePalette();
  return (
    <TextInput
      maxFontSizeMultiplier={1.6}
      maxLength={MAX_TEXT}
      placeholderTextColor={c.tertiary}
      {...props}
      style={[font(SIZES.body), { color: c.ink, paddingVertical: 12, paddingHorizontal: 12, backgroundColor: c.wash, borderRadius: CORNER, marginVertical: 4 }, props.style]}
    />
  );
}

export function NoteField({ value, onChange, placeholder = 'Optional' }: { value: string; onChange: (s: string) => void; placeholder?: string }) {
  return (
    <Section header="Note">
      <TextField value={value} onChangeText={onChange} placeholder={placeholder} multiline accessibilityLabel="Note" style={{ minHeight: 48 }} />
    </Section>
  );
}

/** Delete, after a confirmation. Deletes are soft: the entry is marked deleted, not erased. */
export function DeleteButton({ what, onDelete }: { what: string; onDelete: () => void }) {
  const c = usePalette();
  return (
    <View style={{ paddingTop: 28 }}>
      <LineButton
        onPress={() =>
          Alert.alert(`Delete this ${what}?`, undefined, [
            {
              text: `Delete ${what}`,
              style: 'destructive',
              onPress: () => {
                onDelete();
                router.back();
              },
            },
            { text: 'Cancel', style: 'cancel' },
          ])
        }
      >
        <Text variant="subheadline" weight={500} color={c.ink} style={{ textAlign: 'center' }}>
          Delete {what}
        </Text>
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

