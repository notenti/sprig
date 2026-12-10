// The household session: which server, and the token the Worker issued at sign-in. Without one
// the app works fully on its own; sharing is a Settings step, not a gate.
//
// Sign-in (Google, Apple) and the household calls arrive with phase 1's server. Until then a debug
// build can point at a local Worker with a token from it (Settings › Sharing).
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { store } from '../data/store';
import { startSync, type SyncClient, type SyncConfig, type SyncStatus } from './client';

const KEY = 'sprig.session';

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
    session = JSON.parse(raw) as SyncConfig;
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
    await SecureStore.setItemAsync(KEY, JSON.stringify(config));
    run(config);
  } else {
    await SecureStore.deleteItemAsync(KEY);
    emit();
  }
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
