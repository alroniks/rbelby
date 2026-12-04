import type { APIRoute } from 'astro';
import { renderCalendarIcsResponse } from '../../lib/calendar-ics';

export const prerender = false;

export const GET: APIRoute = async ({ site, url }) => {
  const siteOrigin = site?.toString() ?? url.origin;
  return renderCalendarIcsResponse({
    locale: 'be',
    siteOrigin,
    requestUrl: url,
  });
};
