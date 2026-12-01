// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import { remarkModifiedTime } from './src/plugins/remark-modified-time.mjs';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  // Self-hosted brand fonts (spec 0019). Downloaded at build time, served from
  // this site; mapped to --font-heading / --font-body in global.css.
  fonts: [
    {
      name: 'Overpass',
      cssVariable: '--font-overpass',
      provider: fontProviders.fontsource(),
      weights: [700, 800, 900],
      styles: ['normal'],
      subsets: ['latin', 'cyrillic'],
      formats: ['woff2'],
      fallbacks: ['sans-serif'],
    },
    {
      name: 'Montserrat',
      cssVariable: '--font-montserrat',
      provider: fontProviders.fontsource(),
      weights: [400, 500, 600, 700, 800],
      styles: ['normal'],
      subsets: ['latin', 'cyrillic'],
      formats: ['woff2'],
      fallbacks: ['sans-serif'],
    },
  ],
  i18n: {
    locales: ['ru', 'be', 'en'],
    defaultLocale: 'ru',
    fallback: {
      be: 'ru',
      en: 'ru',
    },
    routing: {
      prefixDefaultLocale: false,
      fallbackType: 'rewrite',
    },
  },
  prefetch: {
    prefetchAll: true,
  },
  markdown: {
    remarkPlugins: [remarkModifiedTime],
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
