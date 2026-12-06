import { SITE_LOCALES, type SiteLocale } from './format';

export { SITE_LOCALES, type SiteLocale };

export const OG_LOCALE: Record<SiteLocale, string> = {
  ru: 'ru_BY',
  be: 'be_BY',
  en: 'en_US',
};

export const OG_ALTERNATE_LOCALES: Record<SiteLocale, readonly string[]> = {
  ru: ['be_BY', 'en_US'],
  be: ['ru_BY', 'en_US'],
  en: ['ru_BY', 'be_BY'],
};

export const DEFAULT_OG_IMAGE_BY_LOCALE: Record<SiteLocale, string> = {
  ru: '/og-ru.png',
  be: '/og-be.png',
  en: '/og-en.png',
};

/** Resolves the localized default OpenGraph preview image URL (`1200x630`). */
export function resolveDefaultOgImageUrl(
  lang: SiteLocale,
  origin: string
): string {
  return new URL(DEFAULT_OG_IMAGE_BY_LOCALE[lang], origin).href;
}

export interface AlternateUrl {
  hreflang: SiteLocale | 'x-default';
  href: string;
}

/** Builds localized `hreflang` alternate links (`ru`, `be`, `en`, `x-default` -> `ru`). */
export function buildAlternateUrls(
  canonicalPath: string,
  origin: string,
  translatePath: (path: string, locale?: string) => string
): AlternateUrl[] {
  const ruHref = new URL(translatePath(canonicalPath, 'ru'), origin).href;
  return [
    { hreflang: 'ru', href: ruHref },
    {
      hreflang: 'be',
      href: new URL(translatePath(canonicalPath, 'be'), origin).href,
    },
    {
      hreflang: 'en',
      href: new URL(translatePath(canonicalPath, 'en'), origin).href,
    },
    { hreflang: 'x-default', href: ruHref },
  ];
}

/** Serializes data safely for inline `<script>` elements by escaping `<` as `\u003c`. */
export function serializeInlineJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/** Serializes JSON-LD safely for inline `<script type="application/ld+json">`. */
export function serializeJsonLd(value: unknown): string {
  return serializeInlineJson(value);
}

export const FACET_FILTER_QUERY_KEYS = [
  'season',
  'month',
  'distance',
  'type',
  'weekends',
  'open',
  'big',
  'all',
  'city',
  'sort',
  'q',
  'track',
  'status',
  'club',
] as const;

export const PUBLIC_ISLAND_CACHE_CONTROL =
  'public, max-age=60, s-maxage=300, stale-while-revalidate=3600';

const AUTH_OR_SESSION_COOKIE_RE =
  /\b(?:emdash|astro[-_]session|better-auth|__Host-|__Secure-)/i;

/** Returns `true` when any index-blocking query key is present in the URL. */
export function hasIndexBlockingQueryParams(
  searchParams: URLSearchParams,
  keys: readonly string[]
): boolean {
  return keys.some((key) => searchParams.has(key));
}

/** Resolves the query-driven robots directive (`noindex, nofollow` for facets/search, `noindex, follow` for pure pagination). */
export function resolveQueryRobotsDirective(
  searchParams: URLSearchParams,
  filterKeys: readonly string[] = FACET_FILTER_QUERY_KEYS
): string | undefined {
  if (hasIndexBlockingQueryParams(searchParams, filterKeys)) {
    return 'noindex, nofollow';
  }
  if (searchParams.has('page')) {
    return 'noindex, follow';
  }
  return undefined;
}

/** Returns `true` when the request carries a CMS/session/auth cookie that must bypass public edge HTML caching. */
export function hasSessionOrAuthCookie(cookieHeader?: string | null): boolean {
  return Boolean(cookieHeader && AUTH_OR_SESSION_COOKIE_RE.test(cookieHeader));
}

/** Resolves CDN-cacheable `Cache-Control` for anonymous public SSR responses without overriding explicit headers. */
export function resolvePublicEdgeCacheControl(options: {
  method: string;
  pathname: string;
  status: number;
  cookieHeader?: string | null;
  hasSetCookie: boolean;
  existingCacheControl?: string | null;
}): string | undefined {
  const method = options.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return undefined;
  if (options.existingCacheControl?.trim()) return undefined;
  if (options.hasSetCookie) return undefined;
  if (isNoindexInternalPath(options.pathname)) return undefined;
  if (hasSessionOrAuthCookie(options.cookieHeader)) return undefined;

  if (options.status === 200) {
    return 'public, max-age=0, s-maxage=120, stale-while-revalidate=600';
  }
  if (options.status === 404) {
    return 'public, max-age=0, s-maxage=300';
  }
  if (options.status === 410) {
    return 'public, max-age=3600, s-maxage=86400';
  }
  return undefined;
}

/** Returns `true` when an incoming request may safely short-circuit from Workers `caches.default`. */
export function isEdgeCacheLookupEligible(options: {
  method: string;
  pathname: string;
  cookieHeader?: string | null;
}): boolean {
  if (options.method.toUpperCase() !== 'GET') return false;
  if (
    options.pathname === '/_emdash' ||
    options.pathname.startsWith('/_emdash/') ||
    options.pathname.startsWith('/.well-known/oauth-')
  ) {
    return false;
  }
  return !hasSessionOrAuthCookie(options.cookieHeader);
}

/** Returns `true` when a rendered response is safe to store in Workers `caches.default`. */
export function isEdgeCacheStoreEligible(options: {
  method: string;
  status: number;
  hasSetCookie: boolean;
  cacheControl?: string | null;
}): boolean {
  if (options.method.toUpperCase() !== 'GET') return false;
  if (options.hasSetCookie) return false;
  if (
    options.status !== 200 &&
    options.status !== 404 &&
    options.status !== 410
  ) {
    return false;
  }
  return Boolean(
    options.cacheControl &&
    /\bpublic\b/i.test(options.cacheControl) &&
    /\bs-maxage=[1-9]\d*/i.test(options.cacheControl)
  );
}

function extractHostname(value?: string | URL): string | undefined {
  if (!value) return undefined;
  try {
    const url = value instanceof URL ? value : new URL(value);
    return url.hostname.toLowerCase();
  } catch {
    return undefined;
  }
}

function isNonProductionHostname(hostname?: string): boolean {
  if (!hostname) return false;
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]'
  ) {
    return false;
  }
  if (hostname === 'rbel.by' || hostname === 'www.rbel.by') {
    return false;
  }
  if (
    hostname === 'dev.rbel.by' ||
    hostname.endsWith('.rbel.by') ||
    hostname.endsWith('.workers.dev') ||
    hostname.endsWith('.pages.dev')
  ) {
    return true;
  }
  return false;
}

/** Resolves `CLOUDFLARE_ENV` from runtime `process.env` or build-time `import.meta.env`. */
export function resolveCloudflareEnv(): string | undefined {
  return (
    process.env?.CLOUDFLARE_ENV ??
    (typeof import.meta.env.CLOUDFLARE_ENV === 'string'
      ? import.meta.env.CLOUDFLARE_ENV
      : undefined)
  );
}

/**
 * Identifies non-production deployments (`CLOUDFLARE_ENV === 'dev'` or `dev.rbel.by` / preview hosts).
 */
export function isNonProductionDeployment(options: {
  cloudflareEnv?: string;
  siteUrl?: string | URL;
  requestUrl?: string | URL;
}): boolean {
  if (options.cloudflareEnv?.trim() === 'dev') {
    return true;
  }
  return (
    isNonProductionHostname(extractHostname(options.siteUrl)) ||
    isNonProductionHostname(extractHostname(options.requestUrl))
  );
}

/** Returns `true` for internal/admin/OAuth routes that must always send `X-Robots-Tag: noindex`. */
export function isNoindexInternalPath(pathname: string): boolean {
  return (
    pathname.startsWith('/_server-islands/') ||
    pathname === '/_emdash' ||
    pathname.startsWith('/_emdash/') ||
    pathname.startsWith('/.well-known/oauth-')
  );
}

/** Resolves the `<meta name="robots">` content directive for a rendered page. */
export function resolveRobotsDirective(options: {
  isNonProduction: boolean;
  noindex?: boolean;
  robots?: string;
}): string {
  if (options.isNonProduction) {
    return 'noindex';
  }
  if (options.robots) {
    return options.robots;
  }
  if (options.noindex) {
    return 'noindex';
  }
  return 'index, follow';
}

/** Maps a Brevly event status string to a Schema.org `EventStatusType` URI. */
export function mapSchemaEventStatus(status?: string): string {
  if (status === 'cancelled') return 'https://schema.org/EventCancelled';
  if (status === 'postponed') return 'https://schema.org/EventPostponed';
  return 'https://schema.org/EventScheduled';
}

/** Builds the Schema.org `@graph` (`WebSite` + `SportsOrganization`) for the homepage. */
export function buildHomeGraphJsonLd(params: {
  siteName: string;
  description: string;
  mission: string;
  pageUrl: string;
  origin: string;
  searchUrlTemplate: string;
  inLanguage: SiteLocale;
  email: string;
  sameAs: string[];
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: params.siteName,
        description: params.description,
        url: params.pageUrl,
        inLanguage: params.inLanguage,
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: params.searchUrlTemplate,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'SportsOrganization',
        name: params.siteName,
        description: params.mission,
        sport: 'Randonneuring',
        url: new URL('/', params.origin).href,
        logo: new URL('/rbel-icon.png', params.origin).href,
        areaServed: 'BY',
        email: params.email,
        sameAs: params.sameAs,
      },
    ],
  };
}

/** Builds a Schema.org `CollectionPage` JSON-LD payload. */
export function buildCollectionPageJsonLd(params: {
  name: string;
  description: string;
  url: string;
  inLanguage: SiteLocale;
  about?: Record<string, unknown>;
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: params.name,
    description: params.description,
    url: params.url,
    inLanguage: params.inLanguage,
    ...(params.about ? { about: params.about } : {}),
  };
}

/** Builds a compact Schema.org `SportsEvent` summary object for `about` references. */
export function buildSportsEventSummaryJsonLd(event: {
  name: string;
  url: string;
  status?: string;
  dateStart?: string;
  dateEnd?: string;
}): Record<string, unknown> {
  return {
    '@type': 'SportsEvent',
    name: event.name,
    url: event.url,
    sport: 'Cycling',
    eventStatus: mapSchemaEventStatus(event.status),
    ...(event.dateStart ? { startDate: event.dateStart } : {}),
    ...(event.dateEnd ? { endDate: event.dateEnd } : {}),
  };
}

/** Builds Schema.org `WebPage` JSON-LD for a rider's individual event result card. */
export function buildRideResultWebPageJsonLd(params: {
  name: string;
  description: string;
  url: string;
  inLanguage: SiteLocale;
  resultsParentName: string;
  resultsParentUrl: string;
  event: {
    name: string;
    url: string;
    status?: string;
    dateStart?: string;
    dateEnd?: string;
  };
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: params.name,
    description: params.description,
    url: params.url,
    inLanguage: params.inLanguage,
    isPartOf: {
      '@type': 'CollectionPage',
      name: params.resultsParentName,
      url: params.resultsParentUrl,
    },
    about: buildSportsEventSummaryJsonLd(params.event),
  };
}

/** Builds Schema.org `ProfilePage` JSON-LD with `Person` for a regional rider page. */
export function buildRiderProfileJsonLd(params: {
  riderName: string;
  description: string;
  canonicalUrl: string;
  inLanguage: SiteLocale;
  club?: { name: string; url: string };
  globalProfileUrl?: string;
}): Record<string, unknown> {
  const trimmedGlobalUrl = params.globalProfileUrl?.trim();
  return {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    name: params.riderName,
    description: params.description,
    url: params.canonicalUrl,
    inLanguage: params.inLanguage,
    mainEntity: {
      '@type': 'Person',
      name: params.riderName,
      url: params.canonicalUrl,
      ...(params.club
        ? {
            memberOf: {
              '@type': 'SportsOrganization',
              name: params.club.name,
              url: params.club.url,
            },
          }
        : {}),
      ...(trimmedGlobalUrl ? { sameAs: [trimmedGlobalUrl] } : {}),
    },
  };
}

/** Builds Schema.org `Article` JSON-LD for a Learn guide page. */
export function buildArticleJsonLd(params: {
  headline: string;
  description: string;
  canonicalUrl: string;
  inLanguage: SiteLocale;
  imageUrl: string;
  publisherName: string;
  publisherUrl: string;
  publisherLogoUrl: string;
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: params.headline,
    description: params.description,
    url: params.canonicalUrl,
    inLanguage: params.inLanguage,
    image: [params.imageUrl],
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': params.canonicalUrl,
    },
    publisher: {
      '@type': 'Organization',
      name: params.publisherName,
      url: params.publisherUrl,
      logo: {
        '@type': 'ImageObject',
        url: params.publisherLogoUrl,
      },
    },
  };
}
