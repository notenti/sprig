import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { exportJWK, generateKeyPair } from "jose";
import { defineConfig } from "vite-plus";

// A stand-in for Google's signing key, fresh each run, so the tests never need a real Google client.
const kid = "test-google-key";
const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
const publicJwk = { ...(await exportJWK(publicKey)), kid, alg: "RS256", use: "sig" };
const privateJwk = { ...(await exportJWK(privateKey)), kid, alg: "RS256" };

export default defineConfig({
	plugins: [
		cloudflareTest({
			config: true,
			miniflare: {
				bindings: {
					GOOGLE_CLIENT_IDS: "test-android.apps.googleusercontent.com, test-ios.apps.googleusercontent.com",
					SESSION_SECRET: "test-only-session-secret",
					GOOGLE_JWKS: JSON.stringify({ keys: [publicJwk] }),
					TEST_GOOGLE_PRIVATE_JWK: JSON.stringify(privateJwk),
				},
			},
		}),
	],
});
