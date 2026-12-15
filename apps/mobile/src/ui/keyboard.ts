import { type ComponentRef, useEffect, useState } from 'react';
import { Keyboard, Platform, TextInput } from 'react-native';
import type { ScrollView } from 'react-native';

type Scroll = Pick<ComponentRef<typeof ScrollView>, 'measureInWindow' | 'scrollResponderScrollNativeHandleToKeyboard'>;

/**
 * Android: room under a scroll view for the keyboard, and the field being typed in scrolled up above it. iOS does
 * both itself (`automaticallyAdjustKeyboardInsets`); Android draws edge to edge, so the window doesn't shrink and a
 * field in an entry's open row went under the keyboard. Returns the room to add below the scroll view's content.
 */
export function useKeyboardRoom(scroll: () => Scroll | null | undefined): number {
  const [room, setRoom] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const shown = Keyboard.addListener('keyboardDidShow', (e) => {
      setRoom(e.endCoordinates.height);
      // Once the room is laid out. RN scrolls the field's bottom to the keyboard's top as if the scroll view began
      // at the top of the window: the offset adds where it really begins, and a little air.
      requestAnimationFrame(() => {
        const view = scroll();
        const field = TextInput.State.currentlyFocusedInput();
        if (!view || !field) return;
        view.measureInWindow((_x, top) => {
          field.measureInWindow((_fx, fy, _fw, fh) => {
            if (fy + fh + 16 > e.endCoordinates.screenY) {
              view.scrollResponderScrollNativeHandleToKeyboard(field, top + 16, true);
            }
          });
        });
      });
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => setRoom(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [scroll]);
  return room;
}
