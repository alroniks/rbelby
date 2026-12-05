// @ts-check
import { dirname, resolve } from 'node:path';
import { defineConfig, fontProviders } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import { unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import { d1, r2 } from '@emdash-cms/cloudflare';
import emdash from 'emdash/astro';
import { remarkTipCallout } from './src/plugins/remark-tip-callout.mjs';
import { remarkScrollableTables } from './src/plugins/remark-scrollable-tables.mjs';
import tailwindcss from '@tailwindcss/vite';

const FIXTURE_STUB_PREFIX = '\0fixture-stub:';
const FIXTURE_STUBS = {
  [resolve('src/lib/brevly/fixture-transport.ts')]:
    'export function createFixtureTransport() { throw new Error("Fixtures are disabled in production builds"); }\n',
  [resolve('src/lib/directory/fixtures.ts')]:
    'export const SAMPLE_EXTERNAL_CLUBS = [];\nexport const SAMPLE_EXTERNAL_EVENTS = [];\n',
};

/**
 * Strips dev-only fixture modules from production SSR/client bundles while
 * leaving `astro dev` and `vitest` untouched.
 * @returns {import('vite').Plugin}
 */
function stripDevFixturesPlugin() {
  return {
    name: 'strip-dev-fixtures',
    enforce: 'pre',
    apply: 'build',
    resolveId(source, importer) {
      if (!importer || !source.startsWith('.')) return null;
      const base = resolve(dirname(importer.split('?')[0]), source);
      if (base in FIXTURE_STUBS) return `${FIXTURE_STUB_PREFIX}${base}`;
      if (`${base}.ts` in FIXTURE_STUBS) {
        return `${FIXTURE_STUB_PREFIX}${base}.ts`;
      }
      return null;
    },
    load(id) {
      if (!id.startsWith(FIXTURE_STUB_PREFIX)) return null;
      return FIXTURE_STUBS[id.slice(FIXTURE_STUB_PREFIX.length)] ?? null;
    },
  };
}

const isDevDeploy = process.env.CLOUDFLARE_ENV === 'dev';
const enableEmDash = !isDevDeploy;

const siteUrl = isDevDeploy ? 'https://dev.rbel.by' : 'https://rbel.by';

/** @param {string} rawUrl */
const stripTrailingSlash = (rawUrl) => {
  const parsed = new URL(rawUrl);
  return parsed.pathname !== '/' && rawUrl.endsWith('/')
    ? rawUrl.slice(0, -1)
    : rawUrl;
};

// https://astro.build/config
export default defineConfig({
  site: siteUrl,
  output: 'server',
  adapter: cloudflare(
    enableEmDash
      ? { imageService: 'compile', sessionKVBindingName: 'KV' }
      : { imageService: 'compile' }
  ),
  ...(enableEmDash ? {} : { session: false }),
  integrations: [
    ...(enableEmDash
      ? [
          react(),
          emdash({
            database: d1({ binding: 'DB', session: 'auto', coalesce: true }),
            storage: r2({ binding: 'MEDIA' }),
          }),
        ]
      : []),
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
      ],
      i18n: {
        defaultLocale: 'ru',
        locales: {
          ru: 'ru',
          be: 'be',
          en: 'en',
        },
      },
      filter: (page) =>
        !/^\/(?:(?:be|en)\/)?(?:_emdash|\.well-known|dev|search|404)(?:\/|$)/.test(
          new URL(page).pathname
        ),
      serialize: (item) => {
        const dedupedLinks = new Map();
        for (const link of item.links ?? []) {
          dedupedLinks.set(link.lang, {
            ...link,
            url: stripTrailingSlash(link.url),
          });
        }
        const ruLink = dedupedLinks.get('ru');
        if (dedupedLinks.size > 0 && ruLink && !dedupedLinks.has('x-default')) {
          dedupedLinks.set('x-default', {
            lang: 'x-default',
            url: ruLink.url,
          });
        }
        return {
          ...item,
          url: stripTrailingSlash(item.url),
          ...(dedupedLinks.size > 0
            ? { links: [...dedupedLinks.values()] }
            : {}),
        };
      },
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
    processor: unified({
      remarkPlugins: [remarkTipCallout, remarkScrollableTables],
    }),
  },
  vite: {
    plugins: [tailwindcss(), stripDevFixturesPlugin()],
  },
});
