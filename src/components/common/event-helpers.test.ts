import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';
import {
  ControlPointSchema,
  DateWindowSchema,
  PublicEventClubSchema,
  PublicEventResultsSummarySchema,
  PublicEventSchema,
  TrackSchema,
  type PublicEvent,
} from '../../lib/brevly';
import type { ExternalDirectoryEvent } from '../../lib/directory/types';
import {
  buildEventRowMeta,
  formatEventCardDate,
  formatEventStartParts,
  formatFestWindow,
  getEventDistances,
  getEventElevationLabel,
  getEventStartPlace,
  getEventTypeTag,
  isEventAcpSanctioned,
  isNonAcpBrevet,
  resolveAcpTimeLimitHours,
  resolveEventCoverImage,
  resolveEventState,
  resolveFestProgress,
  toDirectoryEvent,
} from './event-helpers';

const messages: Record<string, string> = {
  'calendar.row.type_brm': 'BRM',
  'calendar.row.type_brevet': 'Brevet',
  'calendar.row.type_fleche': 'Flèche',
  'calendar.row.type_fest': 'Fest',
  'calendar.row.elevation': '{m} m ↑',
  'calendar.row.happening_now': 'On the road',
  'calendar.row.opens_date': 'opens {date}',
  'calendar.row.finishers_one': '{count} finisher',
  'calendar.row.finishers_few': '{count} finishers',
  'calendar.row.finishers_many': '{count} finishers',
  'calendar.row.finishers_other': '{count} finishers',
  'calendar.fest.opens_date': 'opens {date}, ride any day',
  'calendar.fest.days_left': '{days} left, ride any day',
  'calendar.fest.window_closed': 'window closed',
  'clubs.event.type.brevet': 'Brevet',
  'clubs.event.type.fest': 'Fest',
  'clubs.event.type.fleche': 'Flèche',
  'clubs.event.window': 'window {start} – {end}',
  'clubs.event.registered': '{count} registered',
  'home.event.type.brevet': 'BRM',
  'home.event.type.non_acp_brevet': 'Brevet',
  'home.event.type.fleche': 'Flèche',
  'home.event.type.fest': 'Fest',
  'home.event.fleche_teams': 'teams of 3–5',
};

const t = (key: string): string => messages[key] ?? key;

function makeEvent(overrides: {
  id?: string;
  name?: string;
  type?: string;
  status?: string;
  club?: string;
  clubName?: string;
  dateStart?: string;
  dateEnd?: string;
  hasWindow?: boolean;
  tracks?: Array<{
    distanceKm: number;
    elevationM?: number;
    startControl?: { name: string; distanceKm: number };
  }>;
  registrationOpensAt?: string;
  registrationClosesAt?: string;
  registrationCount?: number;
  finishersCount?: number;
  resultsPublished?: boolean;
}): PublicEvent {
  const id = overrides.id ?? '4100000000001';
  const trackDefs = overrides.tracks ?? [{ distanceKm: 200 }];
  return create(PublicEventSchema, {
    id,
    name: overrides.name ?? 'Test Brevet',
    type: overrides.type ?? 'brevet',
    status: overrides.status ?? 'scheduled',
    club: overrides.club ?? 'Minsk CC',
    ...(overrides.clubName !== undefined
      ? {
          clubInfo: create(PublicEventClubSchema, {
            id: 'club-1',
            name: overrides.clubName,
            code: '510001',
            regionCode: 'by',
            publicUrl: 'https://brevly.app/by/clubs/club-1',
          }),
        }
      : {}),
    regionCode: 'by',
    publicUrl: `https://brevly.app/by/events/${id}`,
    registerUrl: `https://brevly.app/events/${id}/register`,
    tracks: trackDefs.map((track, idx) =>
      create(TrackSchema, {
        id: `trk-${idx}`,
        name: `Track ${track.distanceKm}`,
        distanceKm: track.distanceKm,
        ...(track.elevationM !== undefined
          ? { elevationM: track.elevationM }
          : {}),
        controls: track.startControl
          ? [
              create(ControlPointSchema, {
                name: track.startControl.name,
                distanceKm: track.startControl.distanceKm,
              }),
            ]
          : [],
      })
    ),
    ...(overrides.hasWindow === false
      ? {}
      : {
          window: create(DateWindowSchema, {
            dateStart: overrides.dateStart ?? '2027-04-24',
            dateEnd: overrides.dateEnd ?? overrides.dateStart ?? '2027-04-24',
          }),
        }),
    ...(overrides.registrationOpensAt !== undefined
      ? { registrationOpensAt: overrides.registrationOpensAt }
      : {}),
    ...(overrides.registrationClosesAt !== undefined
      ? { registrationClosesAt: overrides.registrationClosesAt }
      : {}),
    ...(overrides.registrationCount !== undefined
      ? { registrationCount: overrides.registrationCount }
      : {}),
    ...(overrides.finishersCount !== undefined ||
    overrides.resultsPublished !== undefined
      ? {
          resultsSummary: create(PublicEventResultsSummarySchema, {
            published: overrides.resultsPublished ?? false,
            finishersCount: overrides.finishersCount ?? 0,
          }),
        }
      : {}),
  });
}

describe('formatEventStartParts & formatFestWindow', () => {
  it('formats valid start date parts across locales and falls back on invalid dates', () => {
    expect(formatEventStartParts('2027-04-24', 'en')).toEqual({
      day: '24',
      month: 'APR',
    });

    const ruParts = formatEventStartParts('2027-04-24', 'ru');
    expect(ruParts.day).toBe('24');
    expect(ruParts.month.length).toBeGreaterThan(0);

    const beParts = formatEventStartParts('2027-04-24', 'be');
    expect(beParts.day).toBe('24');
    expect(beParts.month.length).toBeGreaterThan(0);

    expect(formatEventStartParts(undefined, 'en')).toEqual({
      day: '—',
      month: '',
    });
    expect(formatEventStartParts('2027-02-31', 'en')).toEqual({
      day: '—',
      month: '',
    });
  });

  it('formats single-day, multi-day, and missing fest windows', () => {
    expect(formatFestWindow('2027-09-01', '2027-11-30', 'en')).toBe(
      'SEP 1 – NOV 30'
    );
    expect(formatFestWindow('2027-05-01', '2027-05-01', 'en')).toBe('MAY 1');
    expect(formatFestWindow(undefined, undefined, 'en')).toBe('—');
    expect(formatFestWindow('bad-date', '2027-05-01', 'en')).toBe('—');
  });
});

describe('getEventDistances, getEventStartPlace, getEventElevationLabel', () => {
  it('deduplicates and sorts rounded track distances > 0', () => {
    const event = makeEvent({
      tracks: [
        { distanceKm: 300.4 },
        { distanceKm: 200 },
        { distanceKm: 0 },
        { distanceKm: 199.8 },
      ],
    });
    expect(getEventDistances(event)).toEqual([200, 300]);
  });

  it('extracts start place from 0 km control, strips start suffix, and ignores team placeholders', () => {
    expect(
      getEventStartPlace(
        makeEvent({
          tracks: [
            {
              distanceKm: 200,
              startControl: { name: 'Минск, Стела (старт)', distanceKm: 0 },
            },
          ],
        })
      )
    ).toBe('Минск, Стела');

    expect(
      getEventStartPlace(
        makeEvent({
          tracks: [
            {
              distanceKm: 200,
              startControl: { name: 'Hrodna (Start)', distanceKm: 0 },
            },
          ],
        })
      )
    ).toBe('Hrodna');

    expect(
      getEventStartPlace(
        makeEvent({
          tracks: [
            {
              distanceKm: 360,
              startControl: { name: 'Старт команд', distanceKm: 0 },
            },
          ],
        })
      )
    ).toBeUndefined();

    expect(
      getEventStartPlace(
        makeEvent({
          tracks: [
            {
              distanceKm: 200,
              startControl: { name: 'CP1', distanceKm: 50 },
            },
          ],
        })
      )
    ).toBeUndefined();
  });

  it('formats single and min-max elevation ranges', () => {
    expect(
      getEventElevationLabel(
        makeEvent({ tracks: [{ distanceKm: 200, elevationM: 1200 }] }),
        'en',
        t
      )
    ).toBe('1,200 m ↑');

    expect(
      getEventElevationLabel(
        makeEvent({
          tracks: [
            { distanceKm: 200, elevationM: 900 },
            { distanceKm: 300, elevationM: 1500 },
          ],
        }),
        'en',
        t
      )
    ).toBe('900–1,500 m ↑');

    expect(
      getEventElevationLabel(
        makeEvent({ tracks: [{ distanceKm: 200 }] }),
        'en',
        t
      )
    ).toBeUndefined();
  });
});

describe('buildEventRowMeta', () => {
  it('builds calendar metadata with club, start place, and BRM/Flèche/Fest tag', () => {
    const brevet = makeEvent({
      clubName: 'Hrodna Audax',
      tracks: [
        {
          distanceKm: 200,
          startControl: { name: 'Hrodna (start)', distanceKm: 0 },
        },
      ],
    });
    expect(
      buildEventRowMeta(brevet, { lang: 'en', t, variant: 'calendar' })
    ).toEqual(['Hrodna Audax', 'Hrodna', 'BRM']);
  });

  it('omits club by default for club variant and supports showClub override, fest windows, and multi-day ranges', () => {
    const multiDayBrevet = makeEvent({
      clubName: 'Siabry',
      dateStart: '2027-06-05',
      dateEnd: '2027-06-07',
      tracks: [
        {
          distanceKm: 600,
          startControl: { name: 'Minsk, Stela (старт)', distanceKm: 0 },
        },
      ],
    });

    expect(
      buildEventRowMeta(multiDayBrevet, { lang: 'en', t, variant: 'club' })
    ).toEqual(['Minsk, Stela', 'Brevet', 'Jun 5 – Jun 7']);

    expect(
      buildEventRowMeta(multiDayBrevet, {
        lang: 'en',
        t,
        variant: 'club',
        showClub: true,
      })
    ).toEqual(['Siabry', 'Minsk, Stela', 'Brevet', 'Jun 5 – Jun 7']);

    const fest = makeEvent({
      type: 'fest',
      clubName: 'Siabry',
      dateStart: '2027-06-01',
      dateEnd: '2027-08-31',
    });
    expect(buildEventRowMeta(fest, { lang: 'en', t, variant: 'club' })).toEqual(
      ['Fest', 'window Jun 1 – Aug 31']
    );
  });

  it('builds home metadata with Flèche team note and start place for brevets', () => {
    const fleche = makeEvent({
      type: 'fleche',
      clubName: 'Minsk CC',
    });
    expect(
      buildEventRowMeta(fleche, { lang: 'en', t, variant: 'home' })
    ).toEqual(['Minsk CC', 'teams of 3–5', 'Flèche']);

    const brevet = makeEvent({
      clubName: 'Brest Randonneurs',
      tracks: [
        {
          distanceKm: 200,
          startControl: { name: 'Brest (start)', distanceKm: 0 },
        },
      ],
    });
    expect(
      buildEventRowMeta(brevet, { lang: 'en', t, variant: 'home' })
    ).toEqual(['Brest Randonneurs', 'Brest', 'BRM']);
  });
});

describe('resolveEventState', () => {
  const opensAt = '2027-03-31T21:30:00Z'; // Apr 1 00:30 Europe/Minsk
  const closesAt = '2027-04-23T20:59:00Z';

  it('resolves soon, open countdowns across Europe/Minsk midnight, and closed registration without a chip', () => {
    const event = makeEvent({
      registrationOpensAt: opensAt,
      registrationClosesAt: closesAt,
      dateStart: '2027-04-24',
    });

    expect(
      resolveEventState(event, new Date('2027-03-10T12:00:00Z'), 'en', t)
    ).toEqual({
      status: 'soon',
      subLabel: 'opens Apr 1',
    });

    expect(
      resolveEventState(event, new Date('2027-04-20T12:00:00Z'), 'en', t)
    ).toEqual({
      status: 'open',
      subLabel: 'in 4 days',
    });

    expect(
      resolveEventState(event, new Date('2027-04-23T20:59:00Z'), 'en', t)
    ).toEqual({
      subLabel: 'tomorrow',
    });

    expect(
      resolveEventState(event, new Date('2027-04-23T21:30:00Z'), 'en', t)
    ).toEqual({
      subLabel: 'today',
    });
  });

  it('resolves live, cancelled, postponed, finished, and club registration counts', () => {
    const now = new Date('2027-04-24T06:00:00Z');

    expect(
      resolveEventState(makeEvent({ status: 'live' }), now, 'en', t)
    ).toEqual({
      status: 'live',
      subLabel: 'On the road',
    });

    expect(
      resolveEventState(
        makeEvent({ status: 'live', registrationCount: 18 }),
        now,
        'en',
        t,
        { variant: 'club' }
      )
    ).toEqual({
      status: 'live',
      subLabel: '18 registered',
    });

    expect(
      resolveEventState(
        makeEvent({ registrationCount: 24, dateStart: '2027-04-28' }),
        now,
        'en',
        t,
        { variant: 'club' }
      )
    ).toEqual({
      status: 'open',
      subLabel: '24 registered',
    });

    expect(
      resolveEventState(makeEvent({ status: 'cancelled' }), now, 'en', t)
    ).toEqual({ status: 'cancelled' });

    expect(
      resolveEventState(makeEvent({ status: 'postponed' }), now, 'en', t)
    ).toEqual({ status: 'postponed' });

    expect(
      resolveEventState(
        makeEvent({
          status: 'finished',
          resultsPublished: true,
          finishersCount: 15,
        }),
        now,
        'en',
        t
      )
    ).toEqual({
      status: 'finished',
      subLabel: '15 finishers',
    });
  });
});

describe('resolveFestProgress', () => {
  it('computes progress across Europe/Minsk day boundaries and handles missing window', () => {
    const fest = makeEvent({
      type: 'fest',
      dateStart: '2027-04-24',
      dateEnd: '2027-04-30',
    });

    expect(
      resolveFestProgress(fest, new Date('2027-04-23T20:59:00Z'), 'en', t)
    ).toEqual({
      progressPct: 0,
      label: 'opens Apr 24, ride any day',
    });

    expect(
      resolveFestProgress(fest, new Date('2027-04-23T21:30:00Z'), 'en', t)
    ).toEqual({
      progressPct: 14,
      label: '7 days left, ride any day',
    });

    expect(
      resolveFestProgress(fest, new Date('2027-05-01T12:00:00Z'), 'en', t)
    ).toEqual({
      progressPct: 100,
      label: 'window closed',
    });

    expect(
      resolveFestProgress(
        makeEvent({ type: 'fest', hasWindow: false }),
        new Date('2027-04-24T12:00:00Z'),
        'en',
        t
      )
    ).toEqual({
      progressPct: 0,
      label: '',
    });
  });
});

describe('DirectoryEvent adapter helpers', () => {
  const externalRide: ExternalDirectoryEvent = {
    source: 'external',
    key: 'event-ext-spring-200',
    slug: 'spring-200',
    seasonYear: 2027,
    name: 'Весенний 200',
    type: 'brevet',
    dateStart: '2027-04-17',
    dateEnd: '2027-04-17',
    distancesKm: [200, 300],
    startPlace: 'Minsk',
    elevationM: 1320,
    clubName: 'Siabry Randonneurs',
    clubAcpCode: '520002',
    status: 'scheduled',
  };

  const externalFest: ExternalDirectoryEvent = {
    source: 'external',
    key: 'event-ext-summer-fest',
    slug: 'summer-fest',
    seasonYear: 2027,
    name: 'Summer Fest',
    type: 'fest',
    dateStart: '2027-06-01',
    dateEnd: '2027-08-31',
    distancesKm: [200],
    clubName: 'Siabry Randonneurs',
    clubAcpCode: '520002',
    status: 'scheduled',
  };

  it('normalizes PublicEvent via toDirectoryEvent and preserves ExternalDirectoryEvent fields', () => {
    const wrapped = toDirectoryEvent(
      makeEvent({
        id: 'ev-99',
        clubName: 'Minsk CC',
        tracks: [{ distanceKm: 300, elevationM: 1850 }],
      })
    );
    expect(wrapped.source).toBe('brevly');
    expect(wrapped.key).toBe('event-ev-99');
    expect(wrapped.distancesKm).toEqual([300]);
    expect(getEventElevationLabel(wrapped, 'en', t)).toBe('1,850 m ↑');

    expect(toDirectoryEvent(externalRide)).toBe(externalRide);
    expect(getEventDistances(externalRide)).toEqual([200, 300]);
    expect(getEventStartPlace(externalRide)).toBe('Minsk');
    expect(getEventElevationLabel(externalRide, 'en', t)).toBe('1,320 m ↑');
    expect(getEventElevationLabel(externalFest, 'en', t)).toBeUndefined();
  });

  it('builds EventRow metadata and FestProgress for external directory events', () => {
    expect(
      buildEventRowMeta(externalRide, { lang: 'en', t, variant: 'calendar' })
    ).toEqual(['Siabry Randonneurs', 'Minsk', 'BRM']);

    expect(
      buildEventRowMeta(externalRide, { lang: 'en', t, variant: 'home' })
    ).toEqual(['Siabry Randonneurs', 'Minsk', 'BRM']);

    expect(
      buildEventRowMeta(externalFest, { lang: 'en', t, variant: 'club' })
    ).toEqual(['Fest', 'window Jun 1 – Aug 31']);

    expect(
      resolveFestProgress(
        externalFest,
        new Date('2027-06-01T10:00:00Z'),
        'en',
        t
      )
    ).toEqual({
      progressPct: 8,
      label: '92 days left, ride any day',
    });
  });

  it('formats EventCard dates, deterministic covers, and ACP time limits', () => {
    expect(formatEventCardDate(externalRide, 'en')).toBe('SAT, APR 17, 2027');
    expect(formatEventCardDate(externalFest, 'en')).toBe(
      'JUN 1 – AUG 31, 2027'
    );
    expect(resolveEventCoverImage(externalRide)).toMatch(
      /^\/images\/rbelby\/ride-\d+\.jpg$/
    );
    expect(resolveAcpTimeLimitHours(externalRide)).toBe(13.5);
    expect(
      resolveAcpTimeLimitHours(
        makeEvent({ type: 'fleche', tracks: [{ distanceKm: 360 }] })
      )
    ).toBe(24);
  });

  it('distinguishes <200 km non-ACP club brevets from homologated BRMs', () => {
    const nonAcpClubRide: ExternalDirectoryEvent = {
      source: 'external',
      key: 'event-ext-vkatka-100',
      slug: 'vkatka-100',
      seasonYear: 2027,
      name: 'Вкатка 100',
      type: 'brevet',
      acpSanctioned: false,
      dateStart: '2027-04-03',
      dateEnd: '2027-04-03',
      distancesKm: [100],
      startPlace: 'Minsk',
      clubName: 'Siabry Randonneurs',
      clubAcpCode: '520002',
      status: 'scheduled',
    };

    expect(isEventAcpSanctioned(externalRide)).toBe(true);
    expect(isNonAcpBrevet(externalRide)).toBe(false);
    expect(isEventAcpSanctioned(nonAcpClubRide)).toBe(false);
    expect(isNonAcpBrevet(nonAcpClubRide)).toBe(true);
    expect(getEventTypeTag(nonAcpClubRide, t)).toBe('Brevet');
    expect(
      buildEventRowMeta(nonAcpClubRide, { lang: 'en', t, variant: 'calendar' })
    ).toEqual(['Siabry Randonneurs', 'Minsk', 'Brevet']);
    expect(
      buildEventRowMeta(nonAcpClubRide, { lang: 'en', t, variant: 'home' })
    ).toEqual(['Siabry Randonneurs', 'Minsk', 'Brevet']);
    expect(resolveAcpTimeLimitHours(nonAcpClubRide)).toBeUndefined();
  });
});
