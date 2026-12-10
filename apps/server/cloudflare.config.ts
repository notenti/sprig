import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "sprig-sync",
		compatibilityDate: "2026-11-27",
		entrypoint,
		env: {
			// Comma-separated OAuth client ids a Google ID token's `aud` may be: the web client id Android passes as
			// serverClientId, and the iOS client id. Empty turns Google sign-in off.
			GOOGLE_CLIENT_IDS: bindings.secret(),
			// Comma-separated: the app's bundle id (and a Services ID, if web sign-in is ever added). Empty turns it off.
			APPLE_CLIENT_IDS: bindings.secret(),
			// HMAC key for the Worker's sessions, 32 or more characters.
			SESSION_SECRET: bindings.secret(),
		},
		exports: {
			// One instance: who is in which household, and the invite codes.
			Directory: exports.durableObject({ storage: "sqlite" }),
			// One per household: its log as a TinyBase MergeableStore, and the sync sockets.
			Household: exports.durableObject({ storage: "sqlite" }),
		},
	},
});
