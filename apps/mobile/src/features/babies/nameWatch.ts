// A baby's face watching their name being typed: its eyes go down to the field, start where the name starts, move
// along with every letter (back with Backspace, and to the caret wherever it's put), and look up again once the typing
// rests or the field is left. The moving itself is `BabyFace`'s `read`; this says where the letters are.
import { useEffect, useRef, type RefObject } from 'react';
import { type TextInputProps } from 'react-native';
import { type BabyFaceHandle } from './BabyFace';

/** Where the name is, seen from the face: in a field `below` it, in one `beside` it (twins), or `centered` under it. */
export type NamePlace = 'below' | 'beside' | 'centered';

/** About as many letters as a name gets: the eyes have crossed by then. A longer one keeps them at the end. */
const LETTERS = 10;

/** Where to look (with more sweep than the letters really have, so each one's step shows), -1 … 1 across and down, for a caret after `caret` of a name's `length` letters. */
export function nameGaze(place: NamePlace, caret: number, length: number): { x: number; y: number } {
  const along = Math.min(1, caret / LETTERS);
  if (place === 'below') return { x: -1 + 1.8 * along, y: 1 };
  if (place === 'beside') return { x: 0.3 + 0.7 * along, y: 0.2 };
  // Centered, the name grows both ways, so its end is only half its length from the middle.
  return { x: Math.max(-1, Math.min(1, (2 * caret - length) / LETTERS)), y: 1 };
}

/** Has `face` watch a name field: spread what it returns on the field. */
export function useNameWatch(
  face: RefObject<BabyFaceHandle | null>,
  name: string,
  place: NamePlace,
): Pick<TextInputProps, 'onSelectionChange' | 'onBlur'> & { onFocus: () => void } {
  const caret = useRef(name.length);
  const last = useRef(name);
  const look = (length: number) => {
    const { x, y } = nameGaze(place, caret.current, length);
    face.current?.read(x, y);
  };
  // Typing moves the caret too, but its event can come before or after the new text: a caret that was at the end
  // stays at the end until it says otherwise.
  useEffect(() => {
    if (last.current === name) return;
    if (caret.current >= last.current.length) caret.current = name.length;
    last.current = name;
    look(name.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  return {
    // iOS doesn't report the caret when a field is only focused.
    onFocus: () => look(last.current.length),
    onSelectionChange: (e) => {
      caret.current = e.nativeEvent.selection.end;
      look(Math.max(caret.current, last.current.length));
    },
    onBlur: () => face.current?.lookUp(),
  };
}
