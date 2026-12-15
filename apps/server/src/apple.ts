// Revoking Sign in with Apple when someone deletes their account, as Apple requires: the fresh authorization code the
// app sends is exchanged for the app's tokens, which are then revoked. Off until its secrets are set
// (cloudflare.config.ts): the account is still deleted, only Apple isn't told.
import { importPKCS8, SignJWT } from 'jose';

const APPLE = 'https://appleid.apple.com';

export type AppleSignInConfig = { key: string; keyId: string; teamId: string };

export function parseAppleSignInConfig(
  env: Partial<Record<'APPLE_SIGNIN_KEY' | 'APPLE_SIGNIN_KEY_ID' | 'APPLE_TEAM_ID', string>>,
): AppleSignInConfig | undefined {
  const { APPLE_SIGNIN_KEY: key, APPLE_SIGNIN_KEY_ID: keyId, APPLE_TEAM_ID: teamId } = env;
  return key && keyId && teamId ? { key, keyId, teamId } : undefined;
}

/** The client secret Apple's token endpoints take: a short-lived JWT signed with the Sign in with Apple key. */
async function clientSecret(clientId: string, config: AppleSignInConfig): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: config.keyId })
    .setIssuer(config.teamId)
    .setSubject(clientId)
    .setAudience(APPLE)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(await importPKCS8(config.key, 'ES256'));
}

const form = (fields: Record<string, string>): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(fields),
});

/** Exchanges the code for the app's tokens and revokes them. `clientId` is the app's bundle id, the ID token's `aud`. */
export async function revokeAppleTokens(
  authorizationCode: string,
  clientId: string,
  config: AppleSignInConfig,
): Promise<void> {
  const client_secret = await clientSecret(clientId, config);
  const exchanged = await fetch(
    `${APPLE}/auth/token`,
    form({
      grant_type: 'authorization_code',
      code: authorizationCode,
      client_id: clientId,
      client_secret,
    }),
  );
  if (!exchanged.ok) throw new Error(`Apple token exchange failed: ${exchanged.status}`);
  const tokens = await exchanged.json<{ refresh_token?: string; access_token?: string }>();
  const [token, hint] = tokens.refresh_token
    ? [tokens.refresh_token, 'refresh_token']
    : [tokens.access_token, 'access_token'];
  if (!token) throw new Error('Apple token exchange returned no token');
  const revoked = await fetch(
    `${APPLE}/auth/revoke`,
    form({ client_id: clientId, client_secret, token, token_type_hint: hint }),
  );
  if (!revoked.ok) throw new Error(`Apple revoke failed: ${revoked.status}`);
}
