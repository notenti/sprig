// What each parent goes by ("Mama", "Dad", a name), asked in Welcome: kept on this phone in settings (`myName`) until
// it's signed in, then in the household's `memberNames` value under the account, so a partner's notes and Who did
// what say "Dad gave a bottle" rather than "Your partner". Older builds ignore the value.
import { useSyncExternalStore } from 'react';
import { author } from './author';
import { VALUES } from './schema';
import { getSettings } from './settings';
import { store } from './store';
import * as Tracker from './tracker';

export type MemberNames = Record<string, string>;

let raw: unknown;
let cache: MemberNames = {};
/** Every member's name, by user id. */
export function memberNames(): MemberNames {
  const v = store.getValue(VALUES.memberNames);
  if (v === raw) return cache;
  raw = v;
  cache = {};
  if (typeof v === 'string')
    try {
      const parsed = JSON.parse(v) as unknown;
      if (parsed && typeof parsed === 'object')
        for (const [id, name] of Object.entries(parsed as Record<string, unknown>))
          if (typeof name === 'string' && name.trim()) cache[id] = name.trim();
    } catch {
      // Not ours to fix: read as no names.
    }
  return cache;
}

const subscribe = (listener: () => void) => {
  const id = store.addValuesListener(listener);
  return () => void store.delListener(id);
};
export const useMemberNames = () => useSyncExternalStore(subscribe, memberNames);

/** What `user` goes by, or null when they haven't said. */
export const memberName = (user: string | null | undefined): string | null => (user && memberNames()[user]) || null;

/** Puts this phone's name under its account once it's signed in; nothing when it's already there. */
export function publishMyName() {
  const me = author();
  const name = getSettings().myName?.trim();
  if (!me || !name || memberNames()[me] === name) return;
  Tracker.setMemberName(me, name);
}
