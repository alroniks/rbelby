import { defineMiddleware } from 'astro:middleware';
import {
  isRetiredLegacyPath,
  resolveMiddlewareRedirect,
} from './lib/redirects';
import {
  FACET_FILTER_QUERY_KEYS,
  hasIndexBlockingQueryParams,
  isEdgeCacheLookupEligible,
  isEdgeCacheStoreEligible,
  isNoindexInternalPath,
  resolvePublicEdgeCacheControl,
} from './lib/seo';

interface WorkersCacheStorage {
  default?: Cache;
}

function getWorkersDefaultCache(): Cache | undefined {
  if (typeof caches === 'undefined') return undefined;
  return (caches as unknown as WorkersCacheStorage).default;
}

export const onRequest = defineMiddleware(async (context, next) => {
  const isStaticPrerender = import.meta.env.PROD && context.isPrerendered;
  const target = resolveMiddlewareRedirect({
    pathname: context.url.pathname,
    search: context.url.search,
    method: context.request.method,
    isStaticPrerender,
    protocol: context.url.protocol,
    hostname: context.url.hostname,
    forwardedProto: context.request.headers.get('x-forwarded-proto'),
  });
  if (target) {
    return context.redirect(target, 301);
  }

  const edgeCache =
    !isStaticPrerender &&
    isEdgeCacheLookupEligible({
      method: context.request.method,
      pathname: context.url.pathname,
      cookieHeader: context.request.headers.get('cookie'),
    })
      ? getWorkersDefaultCache()
      : undefined;
  const edgeCacheKey = edgeCache
    ? new Request(context.url.href, { method: 'GET' })
    : undefined;
  if (edgeCache && edgeCacheKey) {
    const cached = await edgeCache.match(edgeCacheKey).catch(() => undefined);
    if (cached) {
      return cached;
    }
  }

  const response = await next();
  if (isStaticPrerender) {
    return response;
  }

  const status =
    response.status === 404 && isRetiredLegacyPath(context.url.pathname)
      ? 410
      : response.status;
  const statusText = status === 410 ? 'Gone' : response.statusText;

  const currentRobots = response.headers.get('X-Robots-Tag');
  const nextRobots =
    isNoindexInternalPath(context.url.pathname) || status === 410
      ? currentRobots !== 'noindex'
        ? 'noindex'
        : undefined
      : hasIndexBlockingQueryParams(
            context.url.searchParams,
            FACET_FILTER_QUERY_KEYS
          ) && !currentRobots
        ? 'noindex, nofollow'
        : undefined;

  const edgeCacheControl = resolvePublicEdgeCacheControl({
    method: context.request.method,
    pathname: context.url.pathname,
    status,
    cookieHeader: context.request.headers.get('cookie'),
    hasSetCookie: response.headers.has('set-cookie'),
    existingCacheControl: response.headers.get('cache-control'),
  });

  let finalResponse = response;
  if (status !== response.status || nextRobots || edgeCacheControl) {
    const headers = new Headers(response.headers);
    if (nextRobots) {
      headers.set('X-Robots-Tag', nextRobots);
    }
    if (edgeCacheControl) {
      headers.set('Cache-Control', edgeCacheControl);
    }
    finalResponse = new Response(response.body, {
      status,
      statusText,
      headers,
    });
  }

  if (
    edgeCache &&
    edgeCacheKey &&
    isEdgeCacheStoreEligible({
      method: context.request.method,
      status: finalResponse.status,
      hasSetCookie: finalResponse.headers.has('set-cookie'),
      cacheControl: finalResponse.headers.get('cache-control'),
    })
  ) {
    await edgeCache.put(edgeCacheKey, finalResponse.clone()).catch(() => {});
  }

  return finalResponse;
});
