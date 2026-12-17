import { bindings, defineConfig, exports } from 'cf/config';
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'sprig-sync',
    compatibilityDate: '2026-11-27',
    // The phones' server and the address assistants connect to (https://api.sprigbaby.app/mcp). The zone is on this
    // account; the first deploy with it makes the DNS record and certificate.
    domains: ['api.sprigbaby.app'],
    // Kept on while phones signed in at the old address update (they move at launch); turn off once both run a build
    // that has api.sprigbaby.app.
    workersDev: true,
    // The OAuth provider fetches assistants' Client ID Metadata Documents; this keeps those fetches off private
    // addresses (the library requires it for CIMD).
    compatibilityFlags: ['global_fetch_strictly_public'],
    entrypoint,
    env: {
      // Comma-separated OAuth client ids a Google ID token's `aud` may be: the web client id Android passes as
      // serverClientId, and the iOS client id. Empty turns Google sign-in off.
      GOOGLE_CLIENT_IDS: bindings.secret(),
      // Comma-separated: the app's bundle id (and a Services ID, if web sign-in is ever added). Empty turns it off.
      APPLE_CLIENT_IDS: bindings.secret(),
      // HMAC key for the Worker's sessions, 32 or more characters.
      SESSION_SECRET: bindings.secret(),
      // Silent pushes that wake the other parent's phone to redraw its widgets (src/push.ts). Unset turns them off.
      // APNs: the .p8 auth key's contents, its key id, the Apple team id, and the app's bundle id.
      APNS_KEY: bindings.secret(),
      APNS_KEY_ID: bindings.secret(),
      APNS_TEAM_ID: bindings.secret(),
      APNS_TOPIC: bindings.secret(),
      // FCM: the Firebase service account's JSON key.
      FCM_SERVICE_ACCOUNT: bindings.secret(),
      // Revoking Sign in with Apple when an account is deleted (src/apple.ts). Unset: accounts are still deleted,
      // Apple's tokens aren't revoked. A key with Sign in with Apple enabled (.p8 contents), its key id, the team id.
      APPLE_SIGNIN_KEY: bindings.secret(),
      APPLE_SIGNIN_KEY_ID: bindings.secret(),
      APPLE_TEAM_ID: bindings.secret(),
      // Assistants' OAuth clients, grants and tokens (src/assistant/oauth.ts): tokens only as hashes, each grant's props
      // encrypted with its token.
      OAUTH_KV: bindings.kv(),
    },
    exports: {
      // One instance: who is in which household, and the invite codes.
      Directory: exports.durableObject({ storage: 'sqlite' }),
      // One per household: its log as a TinyBase MergeableStore, and the sync sockets.
      Household: exports.durableObject({ storage: 'sqlite' }),
    },
  },
});
