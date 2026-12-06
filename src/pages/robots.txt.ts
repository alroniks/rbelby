import type { APIRoute } from 'astro';
import {
  FACET_FILTER_QUERY_KEYS,
  isNonProductionDeployment,
  resolveCloudflareEnv,
} from '../lib/seo';

export const prerender = false;

/** Builds the `/robots.txt` body for production (`rbel.by`) or non-production deployments. */
export function buildRobotsTxt(options: {
  siteOrigin: string;
  requestUrl: string | URL;
  cloudflareEnv?: string;
}): string {
  const isNonProd = isNonProductionDeployment({
    cloudflareEnv: options.cloudflareEnv,
    siteUrl: options.siteOrigin,
    requestUrl: options.requestUrl,
  });

  if (isNonProd) {
    return 'User-agent: *\nDisallow: /\n';
  }

  return [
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
    `Sitemap: ${new URL('/sitemap-index.xml', options.siteOrigin).href}`,
    `Sitemap: ${new URL('/sitemap-live.xml', options.siteOrigin).href}`,
    '',
  ].join('\n');
}

export const GET: APIRoute = ({ site, url }) => {
  const siteOrigin = site?.toString() ?? url.origin;
  const body = buildRobotsTxt({
    siteOrigin,
    requestUrl: url,
    cloudflareEnv: resolveCloudflareEnv(),
  });

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
};
