import { defineMiddleware } from 'astro:middleware';
import {
  resolveCanonicalRedirect,
  resolveLegacyRedirect,
} from './lib/redirects';

export const onRequest = defineMiddleware(async (context, next) => {
  const target =
    context.request.method === 'GET' || context.request.method === 'HEAD'
      ? resolveCanonicalRedirect(context.url.pathname, context.url.search)
      : resolveLegacyRedirect(context.url.pathname);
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
