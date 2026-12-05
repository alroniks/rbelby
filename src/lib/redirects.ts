import legacyEventRedirects from '../../rbelby/data/legacy-event-redirects.json';
import { BREVLY_URLS } from '../config';

/**
 * Hand-kept mapping of legacy club slugs to Brevly numeric club IDs.
 * Empty until Belarusian clubs are seeded in Brevly; unmapped slugs fall back
 * to the regional clubs index.
 */
export const CLUB_SLUG_MAP: Record<string, string> = {};

const STATIC_OR_INTERNAL_PREFIX =
  /^\/(?:_astro|_server-islands|_image|images|favicon)(?:\/|$|\.)/;
const LOCALE_PREFIX = /^\/(be|en)(?=\/|$)(.*)$/;
const NUMERIC_ID = /^\d+$/;
const NUMERIC_EVENT_SUBPATH = /^\d+(?:\/results)?$/;
const LEGACY_DATED_EVENT_SUBPATH = /^\d{4}\//;
const CANONICAL_SLASHLESS_ROUTE =
  /^\/(?:(?:be|en)|(?:(?:be|en)\/)?(?:calendar|clubs|search|learn(?:\/[a-z0-9-]+)?|events\/\d+(?:\/results)?|clubs\/\d+|riders\/\d+|results\/\d+))\/+$/;
const eventArchiveUrls = new Map(Object.entries(legacyEventRedirects));

const LEARN_SLUG_REDIRECTS = new Set(['about', 'rules', 'faq']);

/**
 * Resolves a legacy M0 pathname to its permanent (301) redirect target, or
 * returns `null` when the request should pass through to Astro routing.
 */
export function resolveLegacyRedirect(
  pathname: string,
  clubSlugMap: Record<string, string> = CLUB_SLUG_MAP
): string | null {
  if (!pathname.startsWith('/')) {
    return null;
  }

  if (STATIC_OR_INTERNAL_PREFIX.test(pathname)) {
    return null;
  }

  const normalized =
    pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : pathname;

  const localeMatch = LOCALE_PREFIX.exec(normalized);
  const prefix = localeMatch ? `/${localeMatch[1]}` : '';
  const subpath = localeMatch ? localeMatch[2] || '/' : normalized;

  if (subpath === '/') {
    return null;
  }

  if (subpath === '/events') {
    return `${prefix}/calendar`;
  }
  if (subpath.startsWith('/events/')) {
    const rest = subpath.slice('/events/'.length);
    if (NUMERIC_EVENT_SUBPATH.test(rest)) return null;
    if (LEGACY_DATED_EVENT_SUBPATH.test(rest)) {
      return eventArchiveUrls.get(rest) ?? null;
    }
    return `${prefix}/calendar`;
  }

  if (subpath === '/routes' || subpath.startsWith('/routes/')) {
    return `${prefix}/calendar`;
  }

  if (subpath.startsWith('/clubs/')) {
    const slug = subpath.slice('/clubs/'.length);
    if (NUMERIC_ID.test(slug)) {
      return null;
    }
    if (!slug.includes('/')) {
      const mappedId = Object.hasOwn(clubSlugMap, slug)
        ? clubSlugMap[slug]
        : undefined;
      return mappedId ? `${prefix}/clubs/${mappedId}` : `${prefix}/clubs`;
    }
    return null;
  }

  if (subpath === '/riders') {
    return prefix || '/';
  }
  if (subpath.startsWith('/riders/')) {
    const rest = subpath.slice('/riders/'.length);
    return NUMERIC_ID.test(rest) ? null : prefix || '/';
  }

  if (subpath === '/journal' || subpath.startsWith('/journal/')) {
    return prefix || '/';
  }

  const learnCandidate = subpath.slice(1);
  if (LEARN_SLUG_REDIRECTS.has(learnCandidate)) {
    return `${prefix}/learn/${learnCandidate}`;
  }

  if (subpath === '/privacy') {
    return BREVLY_URLS.privacy;
  }

  if (subpath === '/terms') {
    return BREVLY_URLS.terms;
  }

  return null;
}

/**
 * Resolves legacy M0 redirects first, then normalizes trailing slashes on known
 * canonical routes (preserving `search`) to a single-hop 301 target. Returns `null`
 * for already-canonical URLs, internal prefixes, and unknown 404 paths.
 */
export function resolveCanonicalRedirect(
  pathname: string,
  search = '',
  clubSlugMap: Record<string, string> = CLUB_SLUG_MAP
): string | null {
  const legacy = resolveLegacyRedirect(pathname, clubSlugMap);
  if (legacy) {
    return legacy;
  }
  if (!pathname.startsWith('//') && CANONICAL_SLASHLESS_ROUTE.test(pathname)) {
    return `${pathname.replace(/\/+$/, '')}${search}`;
  }
  return null;
}

/**
 * Resolves middleware redirects for a request, skipping trailing-slash
 * canonicalization during build-time static prerendering.
 */
export function resolveMiddlewareRedirect(options: {
  pathname: string;
  search?: string;
  method: string;
  isStaticPrerender?: boolean;
  clubSlugMap?: Record<string, string>;
}): string | null {
  if (options.isStaticPrerender) {
    return resolveLegacyRedirect(options.pathname, options.clubSlugMap);
  }
  if (options.method === 'GET' || options.method === 'HEAD') {
    return resolveCanonicalRedirect(
      options.pathname,
      options.search ?? '',
      options.clubSlugMap
    );
  }
  return resolveLegacyRedirect(options.pathname, options.clubSlugMap);
}
