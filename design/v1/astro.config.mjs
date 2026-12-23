import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';

// A tartalom egyetlen forrása a gyökérben lévő src/data. A design csak a megjelenést adja hozzá.
export default defineConfig({
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  build: { format: 'directory' },
  vite: {
    resolve: { alias: { '@data': fileURLToPath(new URL('../../src/data', import.meta.url)) } },
    server: { fs: { allow: [fileURLToPath(new URL('../../', import.meta.url))] } }
  }
});
