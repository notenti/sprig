import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { exportJWK, exportPKCS8, generateKeyPair } from 'jose';
import { defineConfig } from 'vite-plus';

// Stand-ins for Google's and Apple's signing keys, fresh each run, so the tests never need a real OAuth client.
async function signingKey(kid: string) {
  const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
  return {
    jwks: JSON.stringify({
      keys: [{ ...(await exportJWK(publicKey)), kid, alg: 'RS256', use: 'sig' }],
    }),
    privateJwk: JSON.stringify({ ...(await exportJWK(privateKey)), kid, alg: 'RS256' }),
  };
}
const google = await signingKey('test-google-key');
const apple = await signingKey('test-apple-key');
// Push senders' keys: requests to APNs and FCM are stubbed in test/push.test.ts, so these only need to sign.
const apnsKey = await exportPKCS8((await generateKeyPair('ES256', { extractable: true })).privateKey);
const fcmKey = await exportPKCS8((await generateKeyPair('RS256', { extractable: true })).privateKey);
// Sign in with Apple's revocation key: test/account.test.ts stubs Apple's token endpoints.
const appleSignInKey = await exportPKCS8((await generateKeyPair('ES256', { extractable: true })).privateKey);

export default defineConfig({
  plugins: [
    cloudflareTest({
      config: true,
      miniflare: {
        bindings: {
          GOOGLE_CLIENT_IDS: 'test-web.apps.googleusercontent.com, test-ios.apps.googleusercontent.com',
          APPLE_CLIENT_IDS: 'app.sprig.test',
          SESSION_SECRET: 'test-only-session-secret-0123456789abcdef',
          TEST_GOOGLE_JWKS: google.jwks,
          TEST_APPLE_JWKS: apple.jwks,
          TEST_GOOGLE_PRIVATE_JWK: google.privateJwk,
          TEST_APPLE_PRIVATE_JWK: apple.privateJwk,
          APNS_KEY: apnsKey,
          APNS_KEY_ID: 'TESTKEY123',
          APNS_TEAM_ID: 'TESTTEAM12',
          APNS_TOPIC: 'app.sprig.test',
          APPLE_SIGNIN_KEY: appleSignInKey,
          APPLE_SIGNIN_KEY_ID: 'TESTSIWA12',
          APPLE_TEAM_ID: 'TESTTEAM12',
          FCM_SERVICE_ACCOUNT: JSON.stringify({
            project_id: 'sprig-test',
            client_email: 'push@sprig-test.iam.gserviceaccount.com',
            private_key: fcmKey,
          }),
        },
      },
    }),
  ],
});
