// The household session: which server, and the token the Worker issued at sign-in. Without one
// the app works fully on its own; sharing is a Settings step, not a gate.
//
// Sign-in (Google, Apple) and the household calls arrive with phase 1's server. Until then a debug
// build can point at a local Worker with a token from it (Settings › Sharing).
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { resetLog, store } from '../data/store';
import { startSync, type SyncClient, type SyncConfig, type SyncStatus } from './client';

const KEY = 'sprig.session';
/** The household this phone's log last synced with. Its log came from there. */
const SYNCED_KEY = 'sprig.syncedHousehold';

let client: SyncClient | undefined;
let status: SyncStatus = 'off';
let session: SyncConfig | null = null;
const listeners = new Set<() => void>();
const emit = () => {
  for (const l of listeners) l();
};

function run(config: SyncConfig) {
  client = startSync(store, config);
  client.subscribe((s) => {
    status = s;
    emit();
  });
  status = client.status();
  emit();
}

export async function startSyncFromSavedSession() {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as Partial<SyncConfig>;
    // A session saved before households were part of it can't sync: drop it.
    if (!saved.server || !saved.token || !saved.household) return SecureStore.deleteItemAsync(KEY);
    session = saved as SyncConfig;
    run(session);
  } catch {
    // A broken saved session leaves the app working offline.
  }
}

export async function setSession(config: SyncConfig | null) {
  await client?.stop();
  client = undefined;
  session = config;
  status = 'off';
  if (config) {
    // A log that synced with another household goes back there; the new one starts from its own.
    // A log that never synced stays and joins the household.
    const last = await SecureStore.getItemAsync(SYNCED_KEY);
    if (last && last !== config.household) await resetLog();
    await SecureStore.setItemAsync(SYNCED_KEY, config.household);
    await SecureStore.setItemAsync(KEY, JSON.stringify(config));
    run(config);
  } else {
    await SecureStore.deleteItemAsync(KEY);
    emit();
  }
}

/**
 * Debug builds only: the household a session belongs to, creating one when the user has none.
 * Phase 3's sign-in and invite screens replace this.
 */
export async function debugHousehold(server: string, token: string): Promise<string> {
  const base = server.replace(/\/$/, '');
  const headers = { Authorization: `Bearer ${token}` };
  const me = await fetch(`${base}/me`, { headers });
  if (!me.ok) throw new Error(`GET /me: ${me.status}`);
  const { household } = (await me.json()) as { household: string | null };
  if (household) return household;
  const made = await fetch(`${base}/household`, { method: 'POST', headers });
  if (!made.ok) throw new Error(`POST /household: ${made.status}`);
  return ((await made.json()) as { household: string }).household;
}

export function useSync(): { status: SyncStatus; server: string | null } {
  const s = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );
  return { status: s, server: session?.server ?? null };
}
