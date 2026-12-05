import { defineMiddleware } from 'astro:middleware';
import { resolveMiddlewareRedirect } from './lib/redirects';

export const onRequest = defineMiddleware(async (context, next) => {
  const target = resolveMiddlewareRedirect({
    pathname: context.url.pathname,
    search: context.url.search,
    method: context.request.method,
    isStaticPrerender: import.meta.env.PROD && context.isPrerendered,
  });
  if (target) {
    return context.redirect(target, 301);
  }
  const response = await next();
  if (
    context.url.pathname.startsWith('/_server-islands/') &&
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
