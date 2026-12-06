import { defineMiddleware } from 'astro:middleware';
import {
  isRetiredLegacyPath,
  resolveMiddlewareRedirect,
} from './lib/redirects';
import { isNoindexInternalPath } from './lib/seo';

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
  const response = await next();
  if (
    response.status === 404 &&
    !isStaticPrerender &&
    isRetiredLegacyPath(context.url.pathname)
  ) {
    return new Response(response.body, {
      status: 410,
      statusText: 'Gone',
      headers: response.headers,
    });
  }
  if (
    isNoindexInternalPath(context.url.pathname) &&
    response.headers.get('X-Robots-Tag') !== 'noindex'
  ) {
    const headers = new Headers(response.headers);
    headers.set('X-Robots-Tag', 'noindex');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  return response;
});
