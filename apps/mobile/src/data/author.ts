// Who is logging on this phone: the signed-in account's user id, or null when it isn't signed in. session.ts sets
// it; it's kept in expo-sqlite's key-value store so a widget tap, which runs without signing in, knows it too, and
// here rather than in src/sync so the Tracker reads it without loading sign-in's native modules.
import Storage from 'expo-sqlite/kv-store';

const KEY = 'sprig.author';
let user: string | null | undefined;

export function setAuthor(id: string | null) {
  if (id === user) return;
  user = id;
  if (id) Storage.setItemSync(KEY, id);
  else Storage.removeItemSync(KEY);
}

/** The account logging on this phone, or null when it isn't signed in. */
export function author(): string | null {
  if (user === undefined) user = Storage.getItemSync(KEY);
  return user;
}

/** The cells that say who logged a new entry: none when this phone isn't signed in. */
export function authorCells(): { loggedBy: string } | Record<string, never> {
  const id = author();
  return id ? { loggedBy: id } : {};
}
