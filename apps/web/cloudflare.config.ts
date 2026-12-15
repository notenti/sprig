// The website, as a Worker with only static assets (`public/`, no build step), on sprigbaby.app. Deploy from this
// folder with `cf deploy public` (ask first: it's the live site).
import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'sprig-web',
    compatibilityDate: '2026-11-27',
    domains: ['sprigbaby.app'],
    assets: { htmlHandling: 'auto-trailing-slash', notFoundHandling: 'none' },
  },
});
