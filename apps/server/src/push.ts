import type { Platform } from '@sprig/shared';
import { importPKCS8, SignJWT, type CryptoKey } from 'jose';

// Silent pushes that wake a phone to sync, so its widgets show what the other parent just logged. They carry no
// content: the phone fetches the change itself over its sync socket. iPhone goes through APNs, Android through FCM;
// either is off until its secrets are set (cloudflare.config.ts).

export type Device = { install: string; platform: Platform; token: string; sandbox: boolean };

type Apns = { key: string; keyId: string; teamId: string; topic: string };
type Fcm = { projectId: string; clientEmail: string; privateKey: string };
export type PushConfig = { apns?: Apns; fcm?: Fcm };

export function parsePushConfig(
  env: Partial<Record<'APNS_KEY' | 'APNS_KEY_ID' | 'APNS_TEAM_ID' | 'APNS_TOPIC' | 'FCM_SERVICE_ACCOUNT', string>>,
): PushConfig {
  const config: PushConfig = {};
  const { APNS_KEY: key, APNS_KEY_ID: keyId, APNS_TEAM_ID: teamId, APNS_TOPIC: topic } = env;
  if (key && keyId && teamId && topic) config.apns = { key, keyId, teamId, topic };
  try {
    const account = env.FCM_SERVICE_ACCOUNT ? JSON.parse(env.FCM_SERVICE_ACCOUNT) : undefined;
    if (account?.project_id && account.client_email && account.private_key) {
      config.fcm = {
        projectId: account.project_id,
        clientEmail: account.client_email,
        privateKey: account.private_key,
      };
    }
  } catch {
    console.error('FCM_SERVICE_ACCOUNT is not JSON');
  }
  return config;
}

/** Signed provider tokens, reused until shortly before they expire (APNs refuses one refreshed too often). */
const cached = new Map<string, { value: string; until: number }>();
async function reuse(key: string, lifetimeMs: number, make: () => Promise<string>): Promise<string> {
  const hit = cached.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await make();
  cached.set(key, { value, until: Date.now() + lifetimeMs });
  return value;
}

const keys = new Map<string, Promise<CryptoKey>>();
const importKey = (pem: string, alg: 'ES256' | 'RS256') => {
  if (!keys.has(pem)) keys.set(pem, importPKCS8(pem, alg));
  return keys.get(pem)!;
};

function apnsToken(apns: Apns): Promise<string> {
  return reuse(`apns:${apns.keyId}`, 40 * 60_000, async () =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: apns.keyId })
      .setIssuer(apns.teamId)
      .setIssuedAt()
      .sign(await importKey(apns.key, 'ES256')),
  );
}

function fcmAccessToken(fcm: Fcm): Promise<string> {
  return reuse(`fcm:${fcm.clientEmail}`, 50 * 60_000, async () => {
    const assertion = await new SignJWT({
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(fcm.clientEmail)
      .setAudience('https://oauth2.googleapis.com/token')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(await importKey(fcm.privateKey, 'RS256'));
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!response.ok) throw new Error(`FCM token: ${response.status}`);
    return (await response.json<{ access_token: string }>()).access_token;
  });
}

/** Whether the token is gone for good (the app was deleted, or the token replaced). */
async function wakeIos(device: Device, apns: Apns): Promise<boolean> {
  const host = device.sandbox ? 'api.sandbox.push.apple.com' : 'api.push.apple.com';
  const response = await fetch(`https://${host}/3/device/${device.token}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${await apnsToken(apns)}`,
      'apns-topic': apns.topic,
      'apns-push-type': 'background',
      // Background pushes must be priority 5; iOS delivers them when it sees fit.
      'apns-priority': '5',
      // A newer push replaces one still waiting.
      'apns-collapse-id': 'sprig-sync',
    },
    body: JSON.stringify({ aps: { 'content-available': 1 } }),
  });
  if (response.ok) return false;
  const reason = ((await response.json().catch(() => ({}))) as { reason?: string }).reason;
  return response.status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered';
}

async function wakeAndroid(device: Device, fcm: Fcm): Promise<boolean> {
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${fcm.projectId}/messages:send`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await fcmAccessToken(fcm)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: {
        token: device.token,
        // Data only: no notification is shown. High priority so a dozing phone runs it now.
        data: { sprig: 'sync' },
        android: { priority: 'HIGH', ttl: '3600s', collapse_key: 'sprig-sync' },
      },
    }),
  });
  if (response.ok) return false;
  const status = ((await response.json().catch(() => ({}))) as { error?: { status?: string } }).error?.status;
  return response.status === 404 || status === 'UNREGISTERED';
}

/** Wakes each device it can; returns the tokens that are gone for good. A failure is logged, never thrown. */
export async function wake(devices: Device[], config: PushConfig): Promise<string[]> {
  const results = await Promise.allSettled(
    devices.map(async (device) => {
      if (device.platform === 'ios' && config.apns) return (await wakeIos(device, config.apns)) && device.token;
      if (device.platform === 'android' && config.fcm) return (await wakeAndroid(device, config.fcm)) && device.token;
      return false;
    }),
  );
  const gone: string[] = [];
  for (const result of results) {
    if (result.status === 'rejected') console.error('push failed', result.reason);
    else if (result.value) gone.push(result.value);
  }
  return gone;
}
