import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRouterTransport } from '@connectrpc/connect';
import type { APIContext } from 'astro';
import { describe, expect, it, vi } from 'vitest';
import { Code, ConnectError, PublicService } from './brevly';
import { buildRobotsTxt, GET as getRobotsTxt } from '../pages/robots.txt';
import { GET as getEmDashCollectionSitemap } from '../pages/sitemap-[collection].xml';
import { GET as getEmDashSitemap } from '../pages/sitemap.xml';
import { renderLiveSitemap } from '../pages/sitemap-live.xml';
import {
  buildAlternateUrls,
  buildArticleJsonLd,
  buildCollectionPageJsonLd,
  buildHomeGraphJsonLd,
  buildRideResultWebPageJsonLd,
  buildRiderProfileJsonLd,
  DEFAULT_OG_IMAGE_BY_LOCALE,
  FACET_FILTER_QUERY_KEYS,
  hasIndexBlockingQueryParams,
  hasSessionOrAuthCookie,
  isEdgeCacheLookupEligible,
  isEdgeCacheStoreEligible,
  isNoindexInternalPath,
  isNonProductionDeployment,
  mapSchemaEventStatus,
  OG_ALTERNATE_LOCALES,
  OG_LOCALE,
  PUBLIC_ISLAND_CACHE_CONTROL,
  resolveDefaultOgImageUrl,
  resolvePublicEdgeCacheControl,
  resolveQueryRobotsDirective,
  resolveRobotsDirective,
  serializeInlineJson,
  serializeJsonLd,
  SITE_LOCALES,
} from './seo';

describe('SEO locale and OpenGraph image helpers', () => {
  it('exposes canonical locale maps and resolves localized default OG image URLs', () => {
    expect(SITE_LOCALES).toEqual(['ru', 'be', 'en']);
    expect(OG_LOCALE).toEqual({
      ru: 'ru_BY',
      be: 'be_BY',
      en: 'en_US',
    });
    expect(OG_ALTERNATE_LOCALES).toEqual({
      ru: ['be_BY', 'en_US'],
      be: ['ru_BY', 'en_US'],
      en: ['ru_BY', 'be_BY'],
    });
    expect(DEFAULT_OG_IMAGE_BY_LOCALE).toEqual({
      ru: '/og-ru.png',
      be: '/og-be.png',
      en: '/og-en.png',
    });
    expect(resolveDefaultOgImageUrl('ru', 'https://rbel.by')).toBe(
      'https://rbel.by/og-ru.png'
    );
    expect(resolveDefaultOgImageUrl('be', 'https://rbel.by/be/calendar')).toBe(
      'https://rbel.by/og-be.png'
    );
    expect(resolveDefaultOgImageUrl('en', 'https://rbel.by')).toBe(
      'https://rbel.by/og-en.png'
    );
  });

  it('builds localized hreflang alternates with x-default pointing to ru', () => {
    const translatePath = (path: string, lang = 'ru') =>
      lang === 'ru' ? path : `/${lang}${path === '/' ? '' : path}`;

    expect(buildAlternateUrls('/', 'https://rbel.by', translatePath)).toEqual([
      { hreflang: 'ru', href: 'https://rbel.by/' },
      { hreflang: 'be', href: 'https://rbel.by/be' },
      { hreflang: 'en', href: 'https://rbel.by/en' },
      { hreflang: 'x-default', href: 'https://rbel.by/' },
    ]);

    expect(
      buildAlternateUrls(
        '/clubs/2100000000001',
        'https://rbel.by',
        translatePath
      )
    ).toEqual([
      { hreflang: 'ru', href: 'https://rbel.by/clubs/2100000000001' },
      { hreflang: 'be', href: 'https://rbel.by/be/clubs/2100000000001' },
      { hreflang: 'en', href: 'https://rbel.by/en/clubs/2100000000001' },
      { hreflang: 'x-default', href: 'https://rbel.by/clubs/2100000000001' },
    ]);
  });

  it('escapes < characters when serializing inline JSON and JSON-LD', () => {
    const inlinePayload = {
      title: '</script><img src=x onerror=alert(1)>',
    };
    const inlineSerialized = serializeInlineJson(inlinePayload);
    expect(inlineSerialized).not.toContain('<');
    expect(inlineSerialized).toContain('\\u003c/script>');
    expect(JSON.parse(inlineSerialized)).toEqual(inlinePayload);

    const serialized = serializeJsonLd({
      name: 'Test </script><script>alert(1)</script>',
    });
    expect(serialized).not.toContain('<');
    expect(serialized).toContain('\\u003c/script>');
    expect(JSON.parse(serialized)).toEqual({
      name: 'Test </script><script>alert(1)</script>',
    });
  });

  it('detects index-blocking query params and resolves environment robots directives', () => {
    expect(
      hasIndexBlockingQueryParams(new URLSearchParams('filter=200'), ['filter'])
    ).toBe(true);
    expect(
      hasIndexBlockingQueryParams(new URLSearchParams('utm_source=tg'), [
        'filter',
      ])
    ).toBe(false);

    expect(
      isNonProductionDeployment({
        cloudflareEnv: 'dev',
        siteUrl: 'https://rbel.by',
        requestUrl: 'https://rbel.by/',
      })
    ).toBe(true);
    expect(
      isNonProductionDeployment({
        siteUrl: 'https://dev.rbel.by',
        requestUrl: 'https://rbel.by/',
      })
    ).toBe(true);
    expect(
      isNonProductionDeployment({
        siteUrl: 'https://rbel.by',
        requestUrl: 'https://dev.rbel.by/calendar',
      })
    ).toBe(true);
    expect(
      isNonProductionDeployment({
        siteUrl: 'https://rbel.by',
        requestUrl: 'https://preview.ws-rbelby.workers.dev/',
      })
    ).toBe(true);
    expect(
      isNonProductionDeployment({
        siteUrl: 'https://rbel.by',
        requestUrl: 'https://rbel.by/',
      })
    ).toBe(false);
    expect(
      isNonProductionDeployment({
        siteUrl: 'https://rbel.by',
        requestUrl: 'http://localhost:4321/',
      })
    ).toBe(false);

    expect(resolveRobotsDirective({ isNonProduction: true })).toBe('noindex');
    expect(
      resolveRobotsDirective({
        isNonProduction: true,
        robots: 'noindex, follow',
      })
    ).toBe('noindex');
    expect(
      resolveRobotsDirective({
        isNonProduction: false,
        robots: 'noindex, follow',
      })
    ).toBe('noindex, follow');
    expect(
      resolveRobotsDirective({ isNonProduction: false, noindex: true })
    ).toBe('noindex');
    expect(resolveRobotsDirective({ isNonProduction: false })).toBe(
      'index, follow'
    );
  });

  it('builds enriched Schema.org JSON-LD graphs and page entities', () => {
    expect(mapSchemaEventStatus('scheduled')).toBe(
      'https://schema.org/EventScheduled'
    );
    expect(mapSchemaEventStatus('cancelled')).toBe(
      'https://schema.org/EventCancelled'
    );
    expect(mapSchemaEventStatus('postponed')).toBe(
      'https://schema.org/EventPostponed'
    );

    const homeGraph = buildHomeGraphJsonLd({
      siteName: 'Беларускія Ранданёры',
      description: 'Каляндар брэветаў',
      mission: 'Доўгія дыстанцыі па Беларусі',
      pageUrl: 'https://rbel.by/be',
      origin: 'https://rbel.by',
      searchUrlTemplate: 'https://rbel.by/be/search?q={search_term_string}',
      inLanguage: 'be',
      email: 'info@rbel.by',
      sameAs: ['https://t.me/randonneurs_belarus'],
    });
    expect(homeGraph).toEqual({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          name: 'Беларускія Ранданёры',
          description: 'Каляндар брэветаў',
          url: 'https://rbel.by/be',
          inLanguage: 'be',
          potentialAction: {
            '@type': 'SearchAction',
            target: {
              '@type': 'EntryPoint',
              urlTemplate: 'https://rbel.by/be/search?q={search_term_string}',
            },
            'query-input': 'required name=search_term_string',
          },
        },
        {
          '@type': 'SportsOrganization',
          name: 'Беларускія Ранданёры',
          description: 'Доўгія дыстанцыі па Беларусі',
          sport: 'Randonneuring',
          url: 'https://rbel.by/',
          logo: 'https://rbel.by/rbel-icon.png',
          areaServed: 'BY',
          email: 'info@rbel.by',
          sameAs: ['https://t.me/randonneurs_belarus'],
        },
      ],
    });

    expect(
      buildCollectionPageJsonLd({
        name: 'Results',
        description: 'Official results',
        url: 'https://rbel.by/en/events/4100000000001/results',
        inLanguage: 'en',
        about: {
          '@type': 'SportsEvent',
          name: 'Minsk 200',
          url: 'https://rbel.by/en/events/4100000000001',
        },
      })
    ).toEqual({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Results',
      description: 'Official results',
      url: 'https://rbel.by/en/events/4100000000001/results',
      inLanguage: 'en',
      about: {
        '@type': 'SportsEvent',
        name: 'Minsk 200',
        url: 'https://rbel.by/en/events/4100000000001',
      },
    });

    expect(
      buildRideResultWebPageJsonLd({
        name: 'Артём — Минская 200',
        description: 'Ride card',
        url: 'https://rbel.by/results/6100000000001',
        inLanguage: 'ru',
        resultsParentName: 'Результаты',
        resultsParentUrl: 'https://rbel.by/events/4100000000001/results',
        event: {
          name: 'Минская 200',
          url: 'https://rbel.by/events/4100000000001',
          status: 'finished',
          dateStart: '2026-09-12',
          dateEnd: '2026-09-12',
        },
      })
    ).toEqual({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Артём — Минская 200',
      description: 'Ride card',
      url: 'https://rbel.by/results/6100000000001',
      inLanguage: 'ru',
      isPartOf: {
        '@type': 'CollectionPage',
        name: 'Результаты',
        url: 'https://rbel.by/events/4100000000001/results',
      },
      about: {
        '@type': 'SportsEvent',
        name: 'Минская 200',
        url: 'https://rbel.by/events/4100000000001',
        sport: 'Cycling',
        eventStatus: 'https://schema.org/EventScheduled',
        startDate: '2026-09-12',
        endDate: '2026-09-12',
      },
    });

    expect(
      buildRiderProfileJsonLd({
        riderName: 'Артём Ветрогонов',
        description: 'Профиль рандоннёра',
        canonicalUrl: 'https://rbel.by/riders/8100000000001',
        inLanguage: 'ru',
        club: {
          name: 'Eight Cycling Club',
          url: 'https://rbel.by/clubs/2100000000001',
        },
        globalProfileUrl: 'https://brevly.app/riders/8100000000001',
      })
    ).toEqual({
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      name: 'Артём Ветрогонов',
      description: 'Профиль рандоннёра',
      url: 'https://rbel.by/riders/8100000000001',
      inLanguage: 'ru',
      mainEntity: {
        '@type': 'Person',
        name: 'Артём Ветрогонов',
        url: 'https://rbel.by/riders/8100000000001',
        memberOf: {
          '@type': 'SportsOrganization',
          name: 'Eight Cycling Club',
          url: 'https://rbel.by/clubs/2100000000001',
        },
        sameAs: ['https://brevly.app/riders/8100000000001'],
      },
    });

    expect(
      buildArticleJsonLd({
        headline: 'ACP Rules',
        description: 'Brevet rules',
        canonicalUrl: 'https://rbel.by/en/learn/rules',
        inLanguage: 'en',
        imageUrl: 'https://rbel.by/og-en.png',
        publisherName: 'Belarusian Randonneurs',
        publisherUrl: 'https://rbel.by/',
        publisherLogoUrl: 'https://rbel.by/rbel-icon.png',
      })
    ).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: 'ACP Rules',
      description: 'Brevet rules',
      url: 'https://rbel.by/en/learn/rules',
      inLanguage: 'en',
      image: ['https://rbel.by/og-en.png'],
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': 'https://rbel.by/en/learn/rules',
      },
      publisher: {
        '@type': 'Organization',
        name: 'Belarusian Randonneurs',
        url: 'https://rbel.by/',
        logo: {
          '@type': 'ImageObject',
          url: 'https://rbel.by/rbel-icon.png',
        },
      },
    });
  });
});

describe('robots.txt endpoint', () => {
  it('allows crawling with sitemaps on production rbel.by and disallows / on non-production', async () => {
    expect(
      buildRobotsTxt({
        siteOrigin: 'https://rbel.by',
        requestUrl: 'https://rbel.by/robots.txt',
      })
    ).toBe(
      [
        'User-agent: *',
        'Allow: /',
        'Allow: /_server-islands/',
        'Disallow: /_emdash/',
        'Disallow: /dev/',
        'Disallow: /be/dev/',
        'Disallow: /en/dev/',
        'Disallow: /search',
        'Disallow: /be/search',
        'Disallow: /en/search',
        ...FACET_FILTER_QUERY_KEYS.flatMap((key) => [
          `Disallow: /*?${key}=`,
          `Disallow: /*&${key}=`,
        ]),
        '',
        'Sitemap: https://rbel.by/sitemap-index.xml',
        'Sitemap: https://rbel.by/sitemap-live.xml',
        '',
      ].join('\n')
    );

    expect(FACET_FILTER_QUERY_KEYS).not.toContain('page');
    expect(
      resolveQueryRobotsDirective(new URLSearchParams(''))
    ).toBeUndefined();
    expect(resolveQueryRobotsDirective(new URLSearchParams('page=2'))).toBe(
      'noindex, follow'
    );
    expect(
      resolveQueryRobotsDirective(new URLSearchParams('distance=200'))
    ).toBe('noindex, nofollow');
    expect(
      resolveQueryRobotsDirective(new URLSearchParams('track=200&page=2'), [
        'track',
        'status',
        'club',
        'q',
      ])
    ).toBe('noindex, nofollow');

    const response = await getRobotsTxt({
      site: new URL('https://rbel.by'),
      url: new URL('https://rbel.by/robots.txt'),
    } as unknown as APIContext);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe(
      'text/plain; charset=utf-8'
    );
    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=3600, s-maxage=86400'
    );

    expect(
      buildRobotsTxt({
        siteOrigin: 'https://dev.rbel.by',
        requestUrl: 'https://dev.rbel.by/robots.txt',
      })
    ).toBe('User-agent: *\nDisallow: /\n');

    expect(
      buildRobotsTxt({
        siteOrigin: 'https://rbel.by',
        requestUrl: 'https://rbel.by/robots.txt',
        cloudflareEnv: 'dev',
      })
    ).toBe('User-agent: *\nDisallow: /\n');
  });

  it('detects session/auth cookies and resolves public edge Cache-Control safely', () => {
    expect(hasSessionOrAuthCookie(null)).toBe(false);
    expect(hasSessionOrAuthCookie('_cfuvid=abc; theme=dark')).toBe(false);
    expect(hasSessionOrAuthCookie('emdash_session=xyz')).toBe(true);
    expect(hasSessionOrAuthCookie('astro-session=xyz')).toBe(true);
    expect(hasSessionOrAuthCookie('better-auth.session_token=xyz')).toBe(true);
    expect(hasSessionOrAuthCookie('__Host-auth=xyz')).toBe(true);
    expect(hasSessionOrAuthCookie('__Secure-token=xyz')).toBe(true);

    expect(
      resolvePublicEdgeCacheControl({
        method: 'GET',
        pathname: '/calendar',
        status: 200,
        cookieHeader: '_cfuvid=abc',
        hasSetCookie: false,
      })
    ).toBe('public, max-age=0, s-maxage=120, stale-while-revalidate=600');

    expect(
      resolvePublicEdgeCacheControl({
        method: 'GET',
        pathname: '/missing-page',
        status: 404,
        hasSetCookie: false,
      })
    ).toBe('public, max-age=0, s-maxage=300');

    expect(
      resolvePublicEdgeCacheControl({
        method: 'GET',
        pathname: '/events/2025/old-brevet',
        status: 410,
        hasSetCookie: false,
      })
    ).toBe('public, max-age=3600, s-maxage=86400');

    expect(
      resolvePublicEdgeCacheControl({
        method: 'GET',
        pathname: '/events/42',
        status: 503,
        hasSetCookie: false,
      })
    ).toBeUndefined();

    expect(
      resolvePublicEdgeCacheControl({
        method: 'POST',
        pathname: '/calendar',
        status: 200,
        hasSetCookie: false,
      })
    ).toBeUndefined();

    expect(
      resolvePublicEdgeCacheControl({
        method: 'GET',
        pathname: '/_emdash/admin',
        status: 200,
        hasSetCookie: false,
      })
    ).toBeUndefined();

    expect(
      resolvePublicEdgeCacheControl({
        method: 'GET',
        pathname: '/calendar',
        status: 200,
        cookieHeader: 'emdash_session=abc',
        hasSetCookie: false,
      })
    ).toBeUndefined();

    expect(
      resolvePublicEdgeCacheControl({
        method: 'GET',
        pathname: '/calendar',
        status: 200,
        hasSetCookie: true,
      })
    ).toBeUndefined();

    expect(
      resolvePublicEdgeCacheControl({
        method: 'GET',
        pathname: '/search',
        status: 200,
        hasSetCookie: false,
        existingCacheControl: 'no-store',
      })
    ).toBeUndefined();
  });
});

describe('sitemap-live.xml endpoint', () => {
  it('emits localized URLs and hreflang alternates for Brevly events, published results, and clubs without getClub fan-out', async () => {
    const getClubSpy = vi.fn(() => {
      throw new Error('getClub must not be called');
    });

    const transport = createRouterTransport(({ service }) => {
      service(PublicService, {
        listEvents: () => ({
          events: [
            {
              id: '4100000000001',
              name: 'Минская кругосветка 200',
              resultsSummary: { published: true, finishersCount: 3 },
            },
            {
              id: '4100000000002',
              name: 'Брестская осенняя 300',
              resultsSummary: { published: false, finishersCount: 0 },
            },
            {
              id: '-1',
              name: 'Ignored',
            },
          ],
        }),
        listClubs: () => ({
          clubs: [
            { id: '2100000000001', name: 'Eight Cycling Club' },
            { id: '2100000000002', name: 'Brest Randonneurs' },
          ],
        }),
        getClub: getClubSpy,
      });
    });

    const response = await renderLiveSitemap({
      siteOrigin: 'https://rbel.by',
      requestUrl: 'https://rbel.by/sitemap-live.xml',
      brevlyConfig: { isProd: true, transport },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe(
      'application/xml; charset=utf-8'
    );
    expect(response.headers.get('cache-control')).toBe('public, max-age=900');
    expect(response.headers.get('x-robots-tag')).toBeNull();
    expect(getClubSpy).not.toHaveBeenCalled();

    const xml = await response.text();
    expect(xml).toContain(
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'
    );

    // Event 1 + its published results + Event 2 (no results) + 2 clubs = 5 routes × 3 locales = 15 <url> entries
    expect(xml.match(/<url>/g)).toHaveLength(15);

    expect(xml).toContain('<loc>https://rbel.by/events/4100000000001</loc>');
    expect(xml).toContain('<loc>https://rbel.by/be/events/4100000000001</loc>');
    expect(xml).toContain('<loc>https://rbel.by/en/events/4100000000001</loc>');
    expect(xml).toContain(
      '<xhtml:link rel="alternate" hreflang="x-default" href="https://rbel.by/events/4100000000001" />'
    );

    expect(xml).toContain(
      '<loc>https://rbel.by/events/4100000000001/results</loc>'
    );
    expect(xml).not.toContain('/events/4100000000002/results');
    expect(xml).toContain('<loc>https://rbel.by/clubs/2100000000001</loc>');
    expect(xml).toContain('<loc>https://rbel.by/en/clubs/2100000000002</loc>');
    expect(xml).not.toContain('/events/-1');
    expect(xml).not.toContain('/riders/');
    expect(xml).not.toContain('t.me');
  });

  it('returns 503 with no-store and valid XML when Brevly is unavailable, and adds X-Robots-Tag on dev', async () => {
    const transport = createRouterTransport(({ service }) => {
      service(PublicService, {
        listEvents: () => {
          throw new ConnectError('upstream down', Code.Unavailable);
        },
        listClubs: () => {
          throw new ConnectError('upstream down', Code.Unavailable);
        },
      });
    });

    const response = await renderLiveSitemap({
      siteOrigin: 'https://dev.rbel.by',
      requestUrl: 'https://dev.rbel.by/sitemap-live.xml',
      brevlyConfig: { isProd: true, transport },
    });

    expect(response.status).toBe(503);
    expect(response.headers.get('content-type')).toBe(
      'application/xml; charset=utf-8'
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-robots-tag')).toBe('noindex');

    const xml = await response.text();
    expect(xml).toContain('<urlset');
    expect(xml).not.toContain('<url>');
  });

  it('isolates public SEO metadata, sitemaps, and X-Robots-Tag from EmDash defaults', async () => {
    expect(isNoindexInternalPath('/_server-islands/CalendarSchedule')).toBe(
      true
    );
    expect(isNoindexInternalPath('/_emdash/admin')).toBe(true);
    expect(isNoindexInternalPath('/_emdash/api/manifest')).toBe(true);
    expect(isNoindexInternalPath('/.well-known/oauth-protected-resource')).toBe(
      true
    );
    expect(isNoindexInternalPath('/')).toBe(false);
    expect(isNoindexInternalPath('/calendar')).toBe(false);
    expect(isNoindexInternalPath('/.well-known/security.txt')).toBe(false);

    const sitemapRedirect = await getEmDashSitemap({
      redirect: (path: string, status?: number) =>
        new Response(null, {
          status: status ?? 302,
          headers: { Location: path },
        }),
    } as unknown as APIContext);
    expect(sitemapRedirect.status).toBe(301);
    expect(sitemapRedirect.headers.get('location')).toBe('/sitemap-index.xml');

    const collectionSitemap = await getEmDashCollectionSitemap(
      {} as unknown as APIContext
    );
    expect(collectionSitemap.status).toBe(404);
    expect(collectionSitemap.headers.get('x-robots-tag')).toBe('noindex');

    const layoutSource = readFileSync(
      resolve('src/layouts/Layout.astro'),
      'utf8'
    );
    expect(layoutSource).not.toContain('EmDashHead');
    expect(layoutSource).not.toContain('getSiteSettings');
  });

  it('determines Workers caches.default lookup and storage eligibility safely', () => {
    expect(
      isEdgeCacheLookupEligible({
        method: 'GET',
        pathname: '/calendar',
      })
    ).toBe(true);
    expect(
      isEdgeCacheLookupEligible({
        method: 'GET',
        pathname: '/_server-islands/CalendarSchedule',
      })
    ).toBe(true);
    expect(
      isEdgeCacheLookupEligible({
        method: 'POST',
        pathname: '/_server-islands/CalendarSchedule',
      })
    ).toBe(false);
    expect(
      isEdgeCacheLookupEligible({
        method: 'GET',
        pathname: '/_emdash',
      })
    ).toBe(false);
    expect(
      isEdgeCacheLookupEligible({
        method: 'GET',
        pathname: '/_emdash/admin',
      })
    ).toBe(false);
    expect(
      isEdgeCacheLookupEligible({
        method: 'GET',
        pathname: '/.well-known/oauth-authorization-server',
      })
    ).toBe(false);
    expect(
      isEdgeCacheLookupEligible({
        method: 'GET',
        pathname: '/calendar',
        cookieHeader: 'emdash_session=abc',
      })
    ).toBe(false);
    expect(
      isEdgeCacheLookupEligible({
        method: 'GET',
        pathname: '/calendar',
        cookieHeader: 'astro-session=xyz',
      })
    ).toBe(false);

    expect(
      isEdgeCacheStoreEligible({
        method: 'GET',
        status: 200,
        hasSetCookie: false,
        cacheControl:
          'public, max-age=0, s-maxage=120, stale-while-revalidate=600',
      })
    ).toBe(true);
    expect(
      isEdgeCacheStoreEligible({
        method: 'GET',
        status: 200,
        hasSetCookie: false,
        cacheControl: PUBLIC_ISLAND_CACHE_CONTROL,
      })
    ).toBe(true);
    expect(
      isEdgeCacheStoreEligible({
        method: 'GET',
        status: 404,
        hasSetCookie: false,
        cacheControl: 'public, max-age=0, s-maxage=300',
      })
    ).toBe(true);
    expect(
      isEdgeCacheStoreEligible({
        method: 'GET',
        status: 410,
        hasSetCookie: false,
        cacheControl: 'public, max-age=3600, s-maxage=86400',
      })
    ).toBe(true);
    expect(
      isEdgeCacheStoreEligible({
        method: 'GET',
        status: 200,
        hasSetCookie: false,
        cacheControl: 'no-store',
      })
    ).toBe(false);
    expect(
      isEdgeCacheStoreEligible({
        method: 'GET',
        status: 200,
        hasSetCookie: false,
        cacheControl: 'private, max-age=300',
      })
    ).toBe(false);
    expect(
      isEdgeCacheStoreEligible({
        method: 'GET',
        status: 200,
        hasSetCookie: true,
        cacheControl: 'public, max-age=0, s-maxage=120',
      })
    ).toBe(false);
    expect(
      isEdgeCacheStoreEligible({
        method: 'GET',
        status: 500,
        hasSetCookie: false,
        cacheControl: 'public, max-age=0, s-maxage=120',
      })
    ).toBe(false);
  });
});
