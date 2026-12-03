import type { APIRoute } from 'astro';
import { useTranslatedPath } from '../i18n/utils';
import { createBrevlyClient, type BrevlyRuntimeConfig } from '../lib/brevly';
import {
  buildAlternateUrls,
  isNonProductionDeployment,
  resolveCloudflareEnv,
  SITE_LOCALES,
} from '../lib/seo';

export const prerender = false;

const NUMERIC_ID = /^\d+$/;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Queries Brevly `listEvents` + `listClubs` (zero external directory records, zero `getClub` fan-out)
 * and renders the localized XML sitemap for dynamic `/events/{id}`, published `/events/{id}/results`,
 * and `/clubs/{id}` routes.
 */
export async function renderLiveSitemap(options: {
  siteOrigin: string;
  requestUrl: string | URL;
  cloudflareEnv?: string;
  brevlyConfig?: BrevlyRuntimeConfig;
}): Promise<Response> {
  const client = createBrevlyClient(options.brevlyConfig);
  const [eventsRes, clubsRes] = await Promise.all([
    client.listEvents({ locale: 'ru' }),
    client.listClubs({ locale: 'ru' }),
  ]);

  const eventsOk = eventsRes.status === 'ok';
  const clubsOk = clubsRes.status === 'ok';
  const bothUnavailable =
    eventsRes.status === 'unavailable' && clubsRes.status === 'unavailable';

  const routes: string[] = [];
  if (eventsOk) {
    for (const event of eventsRes.data) {
      if (!NUMERIC_ID.test(event.id)) continue;
      routes.push(`/events/${event.id}`);
      if (event.resultsSummary?.published) {
        routes.push(`/events/${event.id}/results`);
      }
    }
  }
  if (clubsOk) {
    for (const club of clubsRes.data) {
      if (!NUMERIC_ID.test(club.id)) continue;
      routes.push(`/clubs/${club.id}`);
    }
  }

  const translatePath = useTranslatedPath('ru');
  const urlEntries = routes.flatMap((routePath) => {
    const alternates = buildAlternateUrls(
      routePath,
      options.siteOrigin,
      translatePath
    );
    const alternateXml = alternates
      .map(
        (alt) =>
          `    <xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(alt.href)}" />`
      )
      .join('\n');

    return SITE_LOCALES.map((locale) => {
      const loc = new URL(translatePath(routePath, locale), options.siteOrigin)
        .href;
      return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n${alternateXml}\n  </url>`;
    });
  });

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urlEntries,
    '</urlset>',
    '',
  ].join('\n');

  const isNonProd = isNonProductionDeployment({
    cloudflareEnv: options.cloudflareEnv,
    siteUrl: options.siteOrigin,
    requestUrl: options.requestUrl,
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': eventsOk && clubsOk ? 'public, max-age=900' : 'no-store',
  };
  if (isNonProd) {
    headers['X-Robots-Tag'] = 'noindex';
  }

  return new Response(xml, {
    status: bothUnavailable ? 503 : 200,
    headers,
  });
}

export const GET: APIRoute = async ({ site, url }) => {
  const siteOrigin = site?.toString() ?? url.origin;
  return renderLiveSitemap({
    siteOrigin,
    requestUrl: url,
    cloudflareEnv: resolveCloudflareEnv(),
  });
};
