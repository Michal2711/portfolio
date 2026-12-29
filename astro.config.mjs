import preact from '@astrojs/preact';
import { defineConfig } from 'astro/config';

export default defineConfig({
  integrations: [preact()],
  build: { format: 'file', assets: 'assets' },
  devToolbar: { enabled: false },
});
