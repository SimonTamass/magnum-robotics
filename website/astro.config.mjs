import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  output: 'static',
  site: process.env.SITE_URL || 'http://127.0.0.1:4321',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  build: { format: 'directory', inlineStylesheets: 'auto' },
  vite: {
    resolve: { alias: { '@data': fileURLToPath(new URL('./src/data', import.meta.url)) } },
    server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.local-private/**', '**/*.{csv,sqlite,sqlite3,db,log}', '**/reports/**'] } }
  }
});
