import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite-plus';

// Formatting and lint settings are the workspace's, in the root vite.config.ts.
export default defineConfig({
  plugins: [cloudflare()],
});
