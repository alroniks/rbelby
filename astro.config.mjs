// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';
import { remarkModifiedTime } from './src/plugins/remark-modified-time.mjs';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://rbel.by',
  adapter: cloudflare({
    imageService: 'compile',
  }),
  session: false,
  integrations: [
    sitemap({
      customPages: [
        'https://rbel.by/',
        'https://rbel.by/be/',
        'https://rbel.by/en/',
        'https://rbel.by/calendar/',
        'https://rbel.by/be/calendar/',
        'https://rbel.by/en/calendar/',
      ],
      filter: (page) =>
        !/^\/(?:(?:be|en)\/)?(?:dev|404)(?:\/|$)/.test(new URL(page).pathname),
    }),
  ],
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
