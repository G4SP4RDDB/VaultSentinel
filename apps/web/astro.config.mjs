// @ts-check
import { defineConfig } from 'astro/config';

// Sous-chemin de publication (GitHub Pages : « /nom-du-depot/ »). Racine par défaut.
const rawBase = process.env.MW_BASE ?? '/';
const base = `/${rawBase.replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/');

export default defineConfig({
  output: 'static',
  base,
  site: process.env.MW_SITE || undefined,
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  devToolbar: { enabled: false },
});
