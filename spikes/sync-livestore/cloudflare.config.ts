import { defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "sync-livestore-spike",
		compatibilityDate: "2026-11-27",
		entrypoint,
		exports: {
			SyncBackendDO: exports.durableObject({ storage: "sqlite" }),
		},
	},
});
