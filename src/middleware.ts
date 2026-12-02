import { defineMiddleware } from 'astro:middleware';
import { resolveLegacyRedirect } from './lib/redirects';

export const onRequest = defineMiddleware((context, next) => {
  const target = resolveLegacyRedirect(context.url.pathname);
  if (target) {
    return context.redirect(target, 301);
  }
  return next();
});
