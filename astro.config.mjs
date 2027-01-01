import preact from '@astrojs/preact';
import { defineConfig } from 'astro/config';

export default defineConfig({
  integrations: [preact()],
  build: { format: 'file', assets: 'assets' },
  devToolbar: { enabled: false },
  // On the server Caddy does this, see deploy/portfolio.caddy.
  vite: {
    server: { proxy: { '/asystent': { target: 'http://127.0.0.1:8200', rewrite: (path) => path.replace('/asystent', '') } } },
  },
});
