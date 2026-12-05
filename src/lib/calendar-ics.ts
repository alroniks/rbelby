import type { APIRoute } from 'astro';
import {
  getLangFromUrl,
  useTranslatedPath,
  useTranslations,
} from '../i18n/utils';
import type { BrevlyLocale } from './brevly';
import { listDirectoryEvents } from './directory';
import {
  getEventAcpSeasonYear,
  getEventStartPlace,
  getEventTypeTag,
} from './directory/event-presentation';
import type { DirectoryEvent, DirectoryRuntimeConfig } from './directory/types';
import { MS_PER_DAY, formatMessage, parseIsoDateUtc } from './format';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Folds an iCalendar content line per RFC 5545 §3.1 at 75 UTF-8 octets
 * using `CRLF` + single leading space continuations.
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) {
    return line;
  }

  const lines: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    const maxBytes = lines.length === 0 ? 75 : 74;
    if (currentBytes + chBytes > maxBytes && current.length > 0) {
      lines.push(lines.length === 0 ? current : ` ${current}`);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    lines.push(lines.length === 0 ? current : ` ${current}`);
  }
  return lines.join('\r\n');
}

function toIcsDateCompact(isoDate: string): string | undefined {
  const parsed = parseIsoDateUtc(isoDate);
  if (!parsed) return undefined;
  return parsed.toISOString().slice(0, 10).replace(/-/g, '');
}

function toExclusiveIcsEndDate(startIso: string, endIso?: string): string {
  const start = parseIsoDateUtc(startIso)!;
  const end = endIso ? parseIsoDateUtc(endIso) : undefined;
  const effectiveEnd = end && end.getTime() >= start.getTime() ? end : start;
  const nextDay = new Date(effectiveEnd.getTime() + MS_PER_DAY);
  return nextDay.toISOString().slice(0, 10).replace(/-/g, '');
}

function formatIcsTimestampUtc(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function buildEventUrl(
  ev: DirectoryEvent,
  siteOrigin: string,
  locale: BrevlyLocale,
  translatePath: (path: string, l?: string) => string
): string | undefined {
  if (ev.source === 'brevly') {
    return new URL(translatePath(`/events/${ev.id}`, locale), siteOrigin).href;
  }
  return ev.announcementUrl ?? ev.resultsUrl ?? undefined;
}

/**
 * Serializes merged Brevly + External ACP events as an RFC 5545 `VCALENDAR`
 * feed (`CRLF` line endings, UTF-8 75-octet folding, exclusive `DTEND;VALUE=DATE`).
 */
export function serializeCalendarIcs(options: {
  events: ReadonlyArray<DirectoryEvent>;
  siteOrigin: string;
  locale: BrevlyLocale;
  calendarName: string;
  now?: Date;
}): string {
  const t = useTranslations(options.locale);
  const translatePath = useTranslatedPath(options.locale);
  const dtStamp = formatIcsTimestampUtc(options.now ?? new Date());

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Randonneurs Belarus//rbel.by//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    foldIcsLine(`X-WR-CALNAME:${escapeIcsText(options.calendarName)}`),
    'X-WR-TIMEZONE:Europe/Minsk',
  ];

  const acpEvents = options.events
    .filter((ev) => ev.type !== 'cycling')
    .slice()
    .sort((a, b) =>
      a.dateStart !== b.dateStart
        ? a.dateStart.localeCompare(b.dateStart)
        : a.key.localeCompare(b.key)
    );

  for (const ev of acpEvents) {
    const dtStart = toIcsDateCompact(ev.dateStart);
    if (!dtStart) continue;
    const dtEnd = toExclusiveIcsEndDate(ev.dateStart, ev.dateEnd);

    const summaryDist =
      ev.distancesKm.length > 0
        ? ` (${ev.distancesKm.join('/')} ${t('event.unit.km')})`
        : '';
    const summary = `${ev.name}${summaryDist}`;

    const startPlace = getEventStartPlace(ev);
    const typeLabel = getEventTypeTag(ev, t);
    const eventUrl = buildEventUrl(
      ev,
      options.siteOrigin,
      options.locale,
      translatePath
    );
    const status =
      (ev.source === 'brevly' ? ev.event.status : ev.status) === 'cancelled'
        ? 'CANCELLED'
        : 'CONFIRMED';

    const descParts = [
      typeLabel,
      ev.distancesKm.length > 0
        ? `${ev.distancesKm.join('/')} ${t('event.unit.km')}`
        : undefined,
      ev.clubName,
      startPlace,
      eventUrl,
    ].filter(Boolean);

    lines.push('BEGIN:VEVENT');
    lines.push(foldIcsLine(`UID:${ev.key}@rbel.by`));
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
    lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
    lines.push(foldIcsLine(`SUMMARY:${escapeIcsText(summary)}`));
    if (startPlace) {
      lines.push(foldIcsLine(`LOCATION:${escapeIcsText(startPlace)}`));
    }
    if (descParts.length > 0) {
      lines.push(
        foldIcsLine(`DESCRIPTION:${escapeIcsText(descParts.join(', '))}`)
      );
    }
    if (eventUrl) {
      lines.push(foldIcsLine(`URL:${eventUrl}`));
    }
    lines.push(`STATUS:${status}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

/** Handles `GET /(be|en)?/calendar.ics` requests with optional `?season=YYYY` and `?download=1`. */
export async function renderCalendarIcsResponse(options: {
  locale: BrevlyLocale;
  siteOrigin: string;
  requestUrl: URL;
  directoryConfig?: DirectoryRuntimeConfig;
  now?: Date;
}): Promise<Response> {
  const now = options.now ?? new Date();
  const rawSeason = options.requestUrl.searchParams.get('season')?.trim() ?? '';
  const requestedSeason = /^\d{4}$/.test(rawSeason)
    ? Number.parseInt(rawSeason, 10)
    : undefined;
  const validSeason =
    requestedSeason !== undefined &&
    requestedSeason >= 2020 &&
    requestedSeason <= 2100
      ? requestedSeason
      : undefined;
  const isDownload = options.requestUrl.searchParams.get('download') === '1';

  const result = await listDirectoryEvents(
    { locale: options.locale, now },
    options.directoryConfig
  );

  if (!result.brevlyAvailable) {
    return new Response('Calendar feed temporarily unavailable', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'Retry-After': '300',
        'X-Robots-Tag': 'noindex',
      },
    });
  }

  const filteredEvents =
    validSeason !== undefined
      ? result.data.filter((ev) => getEventAcpSeasonYear(ev) === validSeason)
      : result.data;

  const t = useTranslations(options.locale);
  const calendarName =
    validSeason !== undefined
      ? `${t('calendar.ics.name')} — ${formatMessage(t('calendar.actions.season'), { year: validSeason })}`
      : t('calendar.ics.name');

  const icsBody = serializeCalendarIcs({
    events: filteredEvents,
    siteOrigin: options.siteOrigin,
    locale: options.locale,
    calendarName,
    now,
  });

  const filename =
    validSeason !== undefined
      ? `rbelby-${validSeason}.ics`
      : 'rbelby-calendar.ics';

  return new Response(icsBody, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `${isDownload ? 'attachment' : 'inline'}; filename="${filename}"`,
      'Cache-Control': 'public, max-age=900',
      'X-Robots-Tag': 'noindex',
    },
  });
}

/** Shared Astro GET handler for `/calendar.ics`, `/be/calendar.ics`, and `/en/calendar.ics`. */
export const GET: APIRoute = async ({ site, url }) => {
  const siteOrigin = site?.toString() ?? url.origin;
  return renderCalendarIcsResponse({
    locale: getLangFromUrl(url, undefined),
    siteOrigin,
    requestUrl: url,
  });
};
