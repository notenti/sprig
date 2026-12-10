import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "sprig-sync",
		compatibilityDate: "2026-11-27",
		entrypoint,
		env: {
			// Comma-separated OAuth client ids a Google ID token may be issued to (Android, iOS, web).
			GOOGLE_CLIENT_IDS: bindings.secret(),
			// HMAC key for the Worker's own session and invite tokens.
			SESSION_SECRET: bindings.secret(),
		},
		exports: {
			Household: exports.durableObject({ storage: "sqlite" }),
		},
	},
});
