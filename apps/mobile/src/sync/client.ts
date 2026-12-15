// Keeps the phone's store in step with the household's Durable Object over a WebSocket, using
// TinyBase's WsSynchronizer. The app never waits on this: every write lands in the local store
// first, and the synchronizer sends it when it can. Drops reconnect with backoff, and coming
// back to the foreground retries at once.
import { AppState } from 'react-native';
import type { MergeableStore } from 'tinybase';
import { createWsSynchronizer, type WsSynchronizer } from 'tinybase/synchronizers/synchronizer-ws-client';

export type SyncStatus = 'off' | 'connecting' | 'synced' | 'offline' | 'removed';

/** The server closes the socket with this when the user is no longer in the household (shared CLOSE_NOT_A_MEMBER). */
const CLOSE_NOT_A_MEMBER = 4003;

export type SyncConfig = {
  /** The Worker's origin, such as https://sprig.example.workers.dev. */
  server: string;
  /** The session the Worker issued at sign-in. Sent as a bearer token, never in the URL. */
  token: string;
  /** The household this phone's log belongs to, from GET /me when the log was empty. */
  household: string;
  /** This install, so the server doesn't wake this phone for its own changes. */
  install?: string;
};

export interface SyncClient {
  status(): SyncStatus;
  subscribe(listener: (s: SyncStatus) => void): () => void;
  stop(): Promise<void>;
}

export const syncUrl = (server: string, household: string, install?: string) =>
  server.replace(/^http/, 'ws').replace(/\/$/, '') +
  `/household/sync?household=${encodeURIComponent(household)}` +
  (install ? `&install=${encodeURIComponent(install)}` : '');

export function startSync(store: MergeableStore, config: SyncConfig): SyncClient {
  let status: SyncStatus = 'connecting';
  let stopped = false;
  let attempt = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let synchronizer: WsSynchronizer<WebSocket> | undefined;
  const listeners = new Set<(s: SyncStatus) => void>();

  const set = (s: SyncStatus) => {
    if (s === status) return;
    status = s;
    for (const l of listeners) l(s);
  };

  async function connect() {
    if (stopped) return;
    clearTimeout(retry);
    set('connecting');
    // React Native's WebSocket takes headers as a third argument; browsers can't, but this
    // client only runs on the phones.
    const RNWebSocket = WebSocket as unknown as new (
      url: string,
      protocols: string[] | undefined,
      options: { headers: Record<string, string> },
    ) => WebSocket;
    const ws = new RNWebSocket(syncUrl(config.server, config.household, config.install), undefined, {
      headers: { Authorization: `Bearer ${config.token}` },
    });
    ws.addEventListener('close', (e) => {
      // Left or deleted the household: stop for good. The log stays on this phone.
      if (e.code === CLOSE_NOT_A_MEMBER) {
        stopped = true;
        clearTimeout(retry);
        foreground.remove();
        synchronizer?.destroy().catch(() => undefined);
        synchronizer = undefined;
        set('removed');
        return;
      }
      dropped(ws);
    });
    ws.addEventListener('error', () => dropped(ws));
    try {
      const s = await createWsSynchronizer(store, ws, 5);
      if (stopped || ws.readyState > WebSocket.OPEN) {
        await s.destroy();
        return;
      }
      synchronizer = s;
      await s.startSync();
      attempt = 0;
      set('synced');
    } catch {
      dropped(ws);
    }
  }

  function dropped(ws: WebSocket) {
    if (synchronizer && synchronizer.getWebSocket() !== ws) return;
    const old = synchronizer;
    synchronizer = undefined;
    old?.destroy().catch(() => undefined);
    if (stopped) return;
    set('offline');
    clearTimeout(retry);
    // 1 s, 2 s, 4 s … up to a minute.
    retry = setTimeout(connect, Math.min(60_000, 1000 * 2 ** attempt++));
  }

  const foreground = AppState.addEventListener('change', (state) => {
    if (state === 'active' && status === 'offline') {
      attempt = 0;
      void connect();
    }
  });

  void connect();

  return {
    status: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async stop() {
      stopped = true;
      clearTimeout(retry);
      foreground.remove();
      await synchronizer?.destroy();
      synchronizer = undefined;
      set('off');
    },
  };
}
