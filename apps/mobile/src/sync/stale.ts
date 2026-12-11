// How long a shared log can be out of step before Today says so. Short drops (a lift, a tunnel)
// stay silent: the note is for the case where the other parent's phone may be well behind.
import type { SharingState } from './session';

export const STALE_AFTER_MS = 5 * 60_000;

/** When the phone was last in step, if it's shared and has been out of step for a while. Else null. */
export function notSyncedSince(s: Pick<SharingState, 'household' | 'status' | 'syncedAt'>, now: number): number | null {
  if (!s.household || s.syncedAt === null) return null;
  if (s.status === 'synced' || s.status === 'off' || s.status === 'removed') return null;
  return now - s.syncedAt > STALE_AFTER_MS ? s.syncedAt : null;
}
