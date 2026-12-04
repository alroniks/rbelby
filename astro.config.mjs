// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';
import { remarkTipCallout } from './src/plugins/remark-tip-callout.mjs';
import { remarkScrollableTables } from './src/plugins/remark-scrollable-tables.mjs';
import tailwindcss from '@tailwindcss/vite';

const siteUrl =
  process.env.CLOUDFLARE_ENV === 'dev'
    ? 'https://dev.rbel.by'
    : 'https://rbel.by';

// https://astro.build/config
export default defineConfig({
  site: siteUrl,
  adapter: cloudflare({
    imageService: 'compile',
  }),
  session: false,
  integrations: [
    sitemap({
      customPages: [
        `${siteUrl}/`,
        `${siteUrl}/be/`,
        `${siteUrl}/en/`,
        `${siteUrl}/calendar/`,
        `${siteUrl}/be/calendar/`,
        `${siteUrl}/en/calendar/`,
        `${siteUrl}/clubs/`,
        `${siteUrl}/be/clubs/`,
        `${siteUrl}/en/clubs/`,
        `${siteUrl}/search/`,
        `${siteUrl}/be/search/`,
        `${siteUrl}/en/search/`,
      ],
      i18n: {
        defaultLocale: 'ru',
        locales: {
          ru: 'ru-BY',
          be: 'be-BY',
          en: 'en-US',
        },
      },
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
    remarkPlugins: [remarkTipCallout, remarkScrollableTables],
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
