import { defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "sync-tinybase-spike",
		compatibilityDate: "2026-11-27",
		entrypoint,
		exports: {
			Household: exports.durableObject({ storage: "sqlite" }),
		},
	},
});
