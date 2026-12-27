// @ts-check
import { defineConfig } from 'astro/config';

// User site: served from the root of https://steven91007.github.io
export default defineConfig({
  site: 'https://steven91007.github.io',
  redirects: {
    // Keep links shared before the project was renamed working.
    '/projects/line-order-agent': '/projects/ai-powered-order-automation-platform/',
  },
  vite: {
    // The home-page park lazy-loads Three.js as one chunk (~150 KB gzip, see docs/specs/3d-skill-park.md §6).
    build: { chunkSizeWarningLimit: 700 },
    server: {
      // The repo lives on a Windows drive (/mnt/e) under WSL, where file-change events are unreliable:
      // poll so `astro dev` picks up edits.
      watch: { usePolling: true, interval: 400 },
    },
  },
});
