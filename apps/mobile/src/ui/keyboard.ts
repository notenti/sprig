import { useEffect, useState } from 'react';
import { Keyboard, Platform, TextInput } from 'react-native';

type Scroll = { scrollTo: (to: { y: number; animated?: boolean }) => void };

/**
 * Android: room under a scroll view for the keyboard, and the field being typed in scrolled up above it. iOS does
 * both itself (`automaticallyAdjustKeyboardInsets`); Android draws edge to edge, so the window doesn't shrink and a
 * field in an entry's open row went under the keyboard. `offset` is how far the view is scrolled now. Returns the
 * room to add below the scroll view's content.
 */
export function useKeyboardRoom(scroll: () => Scroll | null | undefined, offset: () => number): number {
  const [room, setRoom] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const shown = Keyboard.addListener('keyboardDidShow', (e) => {
      setRoom(e.endCoordinates.height);
      const top = e.endCoordinates.screenY - 16;
      // Once the room is laid out: the field's bottom a little above the keyboard, if it's under it.
      requestAnimationFrame(() => {
        const field = TextInput.State.currentlyFocusedInput();
        if (!field) return;
        field.measureInWindow((_x, y, _w, h) => {
          const over = y + h - top;
          if (over > 0) scroll()?.scrollTo({ y: offset() + over, animated: true });
        });
      });
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => setRoom(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [scroll, offset]);
  return room;
}

/** Whether the keyboard is up: from when it starts to come up on iOS (so a layout can make room as it slides in). */
export function useKeyboardUp(): boolean {
  const [up, setUp] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setUp(true));
    const hidden = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setUp(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return up;
}
