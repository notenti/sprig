// Caregiver links (packages/shared/src/caregivers.ts): made, renewed and revoked by any member; the server keeps
// only a hash of each token, so the token lives on the phone that made the link (the secure store, by link id), and
// that phone can send it again. Another member's phone sees the link and can renew or revoke it, not send it.
import { caregiverPath, type CaregiverCreated, type CaregiverLink, type CaregiversResponse } from '@sprig/shared';
import * as SecureStore from 'expo-secure-store';
import { SITE_URL } from '../features/settings/about';
import { SERVER_URL } from './config';
import { currentServer, request } from './session';

const tokenKey = (id: string) => `sprig.caregiver.${id}`;

export type Caregiver = CaregiverLink & { token: string | null };

export async function caregivers(): Promise<Caregiver[]> {
  const { links } = await request<CaregiversResponse>('/caregivers');
  return Promise.all(
    links.map(async (l) => ({
      ...l,
      token: await SecureStore.getItemAsync(tokenKey(l.id)).catch(() => null),
    })),
  );
}

export async function addCaregiver(name: string, baby: string | null): Promise<Caregiver> {
  const made = await request<CaregiverCreated>('/caregivers', {
    method: 'POST',
    body: JSON.stringify({ name, baby }),
  });
  await SecureStore.setItemAsync(tokenKey(made.id), made.token);
  return made;
}

export const renewCaregiver = (id: string) =>
  request<CaregiverLink>('/caregivers/renew', { method: 'POST', body: JSON.stringify({ id }) });

export async function revokeCaregiver(id: string) {
  await request<void>('/caregivers/revoke', {
    method: 'POST',
    body: JSON.stringify({ id }),
  }).catch((e: { code?: string }) => {
    // Already gone (another phone revoked it) is done.
    if (e.code !== 'link_not_found') throw e;
  });
  await SecureStore.deleteItemAsync(tokenKey(id)).catch(() => undefined);
}

/** The address a caregiver opens: the website, which hands it to the server; a local server's own in a debug build. */
export function caregiverUrl(token: string) {
  const server = currentServer();
  const local = server && server.replace(/\/$/, '') !== SERVER_URL.replace(/\/$/, '');
  return `${local ? server.replace(/\/$/, '') : (SITE_URL ?? SERVER_URL)}${caregiverPath(token)}`;
}
