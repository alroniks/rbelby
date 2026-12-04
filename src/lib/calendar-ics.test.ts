import { create } from '@bufbuild/protobuf';
import { Code, ConnectError, createRouterTransport } from '@connectrpc/connect';
import { describe, expect, it } from 'vitest';
import {
  ControlPointSchema,
  DateWindowSchema,
  PublicEventClubSchema,
  PublicEventSchema,
  PublicService,
  TrackSchema,
} from './brevly';
import {
  foldIcsLine,
  renderCalendarIcsResponse,
  serializeCalendarIcs,
} from './calendar-ics';
import type { DirectoryEvent, ExternalDirectoryEvent } from './directory/types';

function makeBrevlyEvent(): DirectoryEvent {
  const event = create(PublicEventSchema, {
    id: '4100000000001',
    name: 'Minsk, Grand; Loop',
    type: 'brevet',
    status: 'scheduled',
    club: 'Eight Cycling Club',
    clubInfo: create(PublicEventClubSchema, {
      id: '2100000000001',
      name: 'Eight Cycling Club',
      code: '520001',
    }),
    window: create(DateWindowSchema, {
      dateStart: '2027-04-17',
      dateEnd: '2027-04-17',
    }),
    tracks: [
      create(TrackSchema, {
        id: 't1',
        name: '200',
        distanceKm: 200,
        controls: [
          create(ControlPointSchema, {
            name: 'Minsk, Oktyabrskaya (Start)',
            distanceKm: 0,
            openTimeOffset: '+00:00',
            closeTimeOffset: '+01:00',
          }),
        ],
      }),
    ],
  });
  return {
    source: 'brevly',
    key: 'event-4100000000001',
    id: event.id,
    name: event.name,
    type: 'brevet',
    dateStart: '2027-04-17',
    dateEnd: '2027-04-17',
    distancesKm: [200],
    clubName: 'Eight Cycling Club',
    clubAcpCode: '520001',
    event,
  };
}

function makeExternalCancelledFest(): ExternalDirectoryEvent {
  return {
    source: 'external',
    key: 'event-ext-summer-fest',
    slug: 'summer-fest',
    seasonYear: 2027,
    name: 'Летний Фестиваль',
    type: 'fest',
    dateStart: '2027-06-14',
    dateEnd: '2027-06-20',
    distancesKm: [200, 300],
    startPlace: 'Гродно',
    clubName: 'Hrodna Audax',
    clubAcpCode: '520003',
    status: 'cancelled',
    announcementUrl: 'https://example.com/fest',
  };
}

describe('calendar-ics', () => {
  it('folds lines to <= 75 UTF-8 octets with CRLF + single space continuation', () => {
    const raw =
      'SUMMARY:Минская кругосветка по самым живописным озёрам Беларуси 200 (200/300 км)';
    const folded = foldIcsLine(raw);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    const encoder = new TextEncoder();
    for (const part of parts) {
      expect(encoder.encode(part).length).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, '')).toBe(raw);
  });

  it('serializes merged ACP events with RFC 5545 headers, escaping, exclusive DTEND, and excludes cycling events', () => {
    const cycling: ExternalDirectoryEvent = {
      source: 'external',
      key: 'event-ext-cycling',
      slug: 'cycling',
      seasonYear: 2027,
      name: 'Unofficial Fondo',
      type: 'cycling',
      dateStart: '2027-05-05',
      dateEnd: '2027-05-05',
      distancesKm: [120],
      clubName: 'Club',
      clubAcpCode: '520002',
      status: 'scheduled',
    };

    const ics = serializeCalendarIcs({
      events: [makeBrevlyEvent(), makeExternalCancelledFest(), cycling],
      siteOrigin: 'https://rbel.by',
      locale: 'en',
      calendarName: 'Randonneurs Belarus',
      now: new Date('2027-04-01T12:00:00Z'),
    });

    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('END:VCALENDAR\r\n');
    expect(ics).toContain('DTSTAMP:20270401T120000Z\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270417\r\n');
    expect(ics).toContain('DTEND;VALUE=DATE:20270418\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270614\r\n');
    expect(ics).toContain('DTEND;VALUE=DATE:20270621\r\n');
    expect(ics).toContain('SUMMARY:Minsk\\, Grand\\; Loop (200 km)\r\n');
    expect(ics).toContain('URL:https://rbel.by/en/events/4100000000001\r\n');
    expect(ics).toContain('STATUS:CONFIRMED\r\n');
    expect(ics).toContain('STATUS:CANCELLED\r\n');
    expect(ics).not.toContain('Unofficial Fondo');
  });

  it('serves localized iCal response with season filtering and attachment disposition', async () => {
    const res2026 = await renderCalendarIcsResponse({
      locale: 'be',
      siteOrigin: 'https://rbel.by',
      requestUrl: new URL(
        'https://rbel.by/be/calendar.ics?season=2026&download=1'
      ),
      directoryConfig: { brevlyFixtures: '1', isProd: false },
      now: new Date('2027-04-01T12:00:00Z'),
    });
    expect(res2026.status).toBe(200);
    expect(res2026.headers.get('Content-Type')).toBe(
      'text/calendar; charset=utf-8'
    );
    expect(res2026.headers.get('Content-Disposition')).toBe(
      'attachment; filename="rbelby-2026.ics"'
    );
    expect(res2026.headers.get('X-Robots-Tag')).toBe('noindex');

    const body2026 = await res2026.text();
    expect(body2026).toContain('DTSTART;VALUE=DATE:20260912');
    expect(body2026).not.toContain('DTSTART;VALUE=DATE:20270417');

    const resAll = await renderCalendarIcsResponse({
      locale: 'ru',
      siteOrigin: 'https://rbel.by',
      requestUrl: new URL('https://rbel.by/calendar.ics'),
      directoryConfig: { brevlyFixtures: '1', isProd: false },
      now: new Date('2027-04-01T12:00:00Z'),
    });
    expect(resAll.headers.get('Content-Disposition')).toBe(
      'inline; filename="rbelby-calendar.ics"'
    );
    const bodyAll = await resAll.text();
    expect(bodyAll).toContain('DTSTART;VALUE=DATE:20260912');
    expect(bodyAll).toContain('DTSTART;VALUE=DATE:20270417');
  });

  it('returns 503 when Brevly is unavailable even if external events exist', async () => {
    const failingTransport = createRouterTransport(({ service }) => {
      service(PublicService, {
        listEvents() {
          throw new ConnectError('Unavailable', Code.Unavailable);
        },
      });
    });

    const res = await renderCalendarIcsResponse({
      locale: 'ru',
      siteOrigin: 'https://rbel.by',
      requestUrl: new URL('https://rbel.by/calendar.ics'),
      directoryConfig: {
        brevlyFixtures: '0',
        isProd: false,
        transport: failingTransport,
        externalClubs: [
          {
            acpCode: '520003',
            name: 'Hrodna Audax',
          },
        ],
        externalEvents: [
          {
            slug: 'hrodna-200',
            seasonYear: 2027,
            clubAcpCode: '520003',
            name: 'Hrodna 200',
            type: 'brevet',
            dateStart: '2027-05-15',
            distancesKm: [200],
            status: 'scheduled',
          },
        ],
      },
      now: new Date('2027-04-01T12:00:00Z'),
    });

    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Retry-After')).toBe('300');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(await res.text()).toBe('Calendar feed temporarily unavailable');
  });
});
