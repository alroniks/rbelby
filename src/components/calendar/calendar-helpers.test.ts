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
import type {
  BrevlyDirectoryEvent,
  ExternalDirectoryEvent,
} from '../../lib/directory/types';
import { toDirectoryEvent } from '../common/event-helpers';
import {
  buildCalendarHref,
  buildCalendarItemListJsonLd,
  buildYearOverviewData,
  distanceBandToRange,
  extractAvailableSeasonYears,
  filterCalendarEvents,
  filtersToListEventsParams,
  formatMonthRangeLabel,
  getBelarusPublicHolidays,
  getBelarusRadunitsaIsoDate,
  getDefaultSeasonYear,
  getEventAcpSeasonYear,
  groupEventsByMonth,
  hasActiveFilters,
  isWeekendEvent,
  parseCalendarFilters,
  partitionMonthGroupsForShowMore,
  resolveEventState,
  resolveFestProgress,
  resolveOverviewItemHref,
} from './calendar-helpers';

const messages: Record<string, string> = {
  'calendar.row.happening_now': 'On the road',
  'calendar.row.opens_date': 'opens {date}',
  'calendar.row.finishers_one': '{count} finisher',
  'calendar.row.finishers_few': '{count} finishers',
  'calendar.row.finishers_many': '{count} finishers',
  'calendar.row.finishers_other': '{count} finishers',
  'calendar.fest.opens_date': 'opens {date}, ride any day',
  'calendar.fest.days_left': '{days} left, ride any day',
  'calendar.fest.window_closed': 'window closed',
};

const t = (key: string): string => messages[key] ?? key;

function makeEvent(overrides: {
  id?: string;
  name?: string;
  type?: string;
  status?: string;
  distancesKm?: number[];
  dateStart?: string;
  dateEnd?: string;
  registrationOpensAt?: string;
  registrationClosesAt?: string;
  finishersCount?: number;
  resultsPublished?: boolean;
}): PublicEvent {
  const distances = overrides.distancesKm ?? [200];
  const id = overrides.id ?? '4100000000001';
  return create(PublicEventSchema, {
    id,
    name: overrides.name ?? 'Test Brevet',
    type: overrides.type ?? 'brevet',
    status: overrides.status ?? 'scheduled',
    regionCode: 'by',
    publicUrl: `https://brevly.app/by/events/${id}`,
    registerUrl: `https://brevly.app/events/${id}/register`,
    tracks: distances.map((distanceKm, idx) =>
      create(TrackSchema, {
        id: `trk-${idx}`,
        name: `Track ${distanceKm}`,
        distanceKm,
      })
    ),
    window: create(DateWindowSchema, {
      dateStart: overrides.dateStart ?? '2027-04-24',
      dateEnd: overrides.dateEnd ?? overrides.dateStart ?? '2027-04-24',
    }),
    ...(overrides.registrationOpensAt !== undefined
      ? { registrationOpensAt: overrides.registrationOpensAt }
      : {}),
    ...(overrides.registrationClosesAt !== undefined
      ? { registrationClosesAt: overrides.registrationClosesAt }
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

describe('parseCalendarFilters', () => {
  it('parses valid month, distance, and case-insensitive type parameters', () => {
    expect(
      parseCalendarFilters(
        new URLSearchParams('month=2027-04&distance=300&type=%20FEST%20')
      )
    ).toEqual({
      month: '2027-04',
      distance: '300',
      type: 'fest',
    });
  });

  it('drops invalid month, distance, and type values', () => {
    expect(
      parseCalendarFilters(
        new URLSearchParams('month=2027-13&distance=250&type=race')
      )
    ).toEqual({});

    expect(parseCalendarFilters(new URLSearchParams('month=bad'))).toEqual({});
  });

  it('parses weekends=1 and open=1 and drops non-"1" values', () => {
    expect(
      parseCalendarFilters(new URLSearchParams('weekends=1&open=1'))
    ).toEqual({
      weekends: true,
      open: true,
    });

    expect(
      parseCalendarFilters(
        new URLSearchParams('weekends=true&open=0&month=2027-05')
      )
    ).toEqual({
      month: '2027-05',
    });

    expect(
      parseCalendarFilters(new URLSearchParams('weekends=yes&open=false'))
    ).toEqual({});
  });

  it('parses distance=600plus and big=1 and lets explicit distance or type supersede big', () => {
    expect(
      parseCalendarFilters(new URLSearchParams('distance=600plus'))
    ).toEqual({
      distance: '600plus',
    });
    expect(
      parseCalendarFilters(new URLSearchParams('distance=600%2B'))
    ).toEqual({
      distance: '600plus',
    });
    expect(parseCalendarFilters(new URLSearchParams('big=1'))).toEqual({
      big: true,
    });
    expect(
      parseCalendarFilters(new URLSearchParams('big=1&distance=300'))
    ).toEqual({
      distance: '300',
    });
    expect(
      parseCalendarFilters(new URLSearchParams('big=1&type=fest'))
    ).toEqual({
      type: 'fest',
    });
  });
});

describe('hasActiveFilters, buildCalendarHref, and filtersToListEventsParams', () => {
  it('treats weekends, open, and big flags as active filters', () => {
    expect(hasActiveFilters({})).toBe(false);
    expect(hasActiveFilters({ weekends: true })).toBe(true);
    expect(hasActiveFilters({ open: true })).toBe(true);
    expect(hasActiveFilters({ big: true })).toBe(true);
    expect(hasActiveFilters({ month: '2027-05' })).toBe(true);
  });

  it('serializes active filters including weekends=1, open=1, and big=1 and omits superseded ones', () => {
    expect(buildCalendarHref('/calendar', {})).toBe('/calendar');
    expect(buildCalendarHref('/calendar', { big: true })).toBe(
      '/calendar?big=1'
    );
    expect(
      buildCalendarHref('/calendar', { big: true, distance: '600plus' })
    ).toBe('/calendar?distance=600plus');
    expect(
      buildCalendarHref('/calendar', {
        month: '2027-05',
        distance: '300',
        type: 'brevet',
        weekends: true,
        open: true,
      })
    ).toBe(
      '/calendar?month=2027-05&distance=300&type=brevet&weekends=1&open=1'
    );
  });

  it('omits client-computed weekends and open flags from ListEventsParams', () => {
    expect(
      filtersToListEventsParams(
        {
          month: '2027-05',
          distance: '400',
          type: 'fleche',
          weekends: true,
          open: true,
        },
        'en'
      )
    ).toEqual({
      month: '2027-05',
      type: 'fleche',
      minDistanceKm: 400,
      maxDistanceKm: 599,
      locale: 'en',
    });
  });
});

describe('distanceBandToRange', () => {
  it('maps every canonical distance band to its ListEvents min/max bounds', () => {
    expect(distanceBandToRange('200')).toEqual({
      minDistanceKm: 200,
      maxDistanceKm: 299,
    });
    expect(distanceBandToRange('300')).toEqual({
      minDistanceKm: 300,
      maxDistanceKm: 399,
    });
    expect(distanceBandToRange('400')).toEqual({
      minDistanceKm: 400,
      maxDistanceKm: 599,
    });
    expect(distanceBandToRange('600')).toEqual({
      minDistanceKm: 600,
      maxDistanceKm: 999,
    });
    expect(distanceBandToRange('600plus')).toEqual({
      minDistanceKm: 600,
    });
    expect(distanceBandToRange('1000')).toEqual({
      minDistanceKm: 1000,
    });
  });
});

describe('getDefaultSeasonYear', () => {
  it('rolls over to the next ACP season at midnight Europe/Minsk on Nov 1', () => {
    expect(getDefaultSeasonYear(new Date('2026-10-31T20:59:00Z'))).toBe(2026);
    expect(getDefaultSeasonYear(new Date('2026-10-31T21:30:00Z'))).toBe(2027);
    expect(getDefaultSeasonYear(new Date('2027-04-24T12:00:00Z'))).toBe(2027);
  });
});

describe('resolveEventState', () => {
  const opensAt = '2027-03-31T21:30:00Z'; // Apr 1 00:30 in Europe/Minsk
  const closesAt = '2027-04-23T20:59:00Z';

  it('returns soon with Minsk-formatted opening date before registrationOpensAt', () => {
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
  });

  it('returns open with relative day countdown inside the registration window', () => {
    const event = makeEvent({
      registrationOpensAt: opensAt,
      registrationClosesAt: closesAt,
      dateStart: '2027-04-24',
    });

    expect(
      resolveEventState(event, new Date('2027-04-20T12:00:00Z'), 'en', t)
    ).toEqual({
      status: 'open',
      subLabel: 'in 4 days',
    });

    expect(
      resolveEventState(event, new Date('2027-04-23T12:00:00Z'), 'en', t)
    ).toEqual({
      status: 'open',
      subLabel: 'tomorrow',
    });
  });

  it('omits status after registrationClosesAt and resolves today at Europe/Minsk midnight', () => {
    const event = makeEvent({
      registrationOpensAt: opensAt,
      registrationClosesAt: closesAt,
      dateStart: '2027-04-24',
    });

    expect(
      resolveEventState(event, new Date('2027-04-23T20:59:00Z'), 'en', t)
    ).toEqual({
      subLabel: 'tomorrow',
    });

    // 21:30Z on Apr 23 is already 00:30 on Apr 24 in Europe/Minsk.
    expect(
      resolveEventState(event, new Date('2027-04-23T21:30:00Z'), 'en', t)
    ).toEqual({
      subLabel: 'today',
    });
  });

  it('maps live, cancelled, postponed, and finished statuses directly', () => {
    const now = new Date('2027-04-24T06:00:00Z');

    expect(
      resolveEventState(makeEvent({ status: 'live' }), now, 'en', t)
    ).toEqual({
      status: 'live',
      subLabel: 'On the road',
    });
    expect(
      resolveEventState(makeEvent({ status: 'cancelled' }), now, 'en', t)
    ).toEqual({
      status: 'cancelled',
    });
    expect(
      resolveEventState(makeEvent({ status: 'postponed' }), now, 'en', t)
    ).toEqual({
      status: 'postponed',
    });
    expect(
      resolveEventState(makeEvent({ status: 'finished' }), now, 'en', t)
    ).toEqual({
      status: 'finished',
      subLabel: undefined,
    });
    expect(
      resolveEventState(
        makeEvent({
          status: 'finished',
          resultsPublished: true,
          finishersCount: 12,
        }),
        now,
        'en',
        t
      )
    ).toEqual({
      status: 'finished',
      subLabel: '12 finishers',
    });
  });
});

describe('resolveFestProgress', () => {
  it('uses Europe/Minsk calendar day and inclusive elapsed/remaining days across UTC midnight', () => {
    const fest = makeEvent({
      type: 'fest',
      dateStart: '2027-04-24',
      dateEnd: '2027-04-30',
    });

    // 20:59Z on Apr 23 is 23:59 on Apr 23 in Europe/Minsk -> before window opens.
    expect(
      resolveFestProgress(fest, new Date('2027-04-23T20:59:00Z'), 'en', t)
    ).toEqual({
      progressPct: 0,
      label: 'opens Apr 24, ride any day',
    });

    // 21:30Z on Apr 23 is 00:30 on Apr 24 in Europe/Minsk -> day 1 of 7 (7 days left).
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
  });
});

describe('isWeekendEvent and filterCalendarEvents', () => {
  const now = new Date('2027-04-20T12:00:00Z');
  const opensPast = '2027-04-01T00:00:00Z';
  const opensFuture = '2027-05-01T00:00:00Z';
  const closesFuture = '2027-05-10T00:00:00Z';
  const closesPast = '2027-04-10T00:00:00Z';

  it('matches rides starting on Saturday or Sunday and rejects weekday starts even if multi-day', () => {
    const saturdayRide = makeEvent({
      id: 'sat',
      dateStart: '2027-04-24', // Saturday
      dateEnd: '2027-04-24',
    });
    const sundayRide = makeEvent({
      id: 'sun',
      dateStart: '2027-04-25', // Sunday
      dateEnd: '2027-04-25',
    });
    const weekdayMultiDayBrevet = makeEvent({
      id: 'fri-mon',
      dateStart: '2027-04-23', // Friday start
      dateEnd: '2027-04-26', // Monday end (spans weekend, but starts on weekday)
    });

    expect(isWeekendEvent(saturdayRide)).toBe(true);
    expect(isWeekendEvent(sundayRide)).toBe(true);
    expect(isWeekendEvent(weekdayMultiDayBrevet)).toBe(false);
  });

  it('matches fests when their [dateStart, dateEnd] window includes Saturday or Sunday', () => {
    const weekdayFest = makeEvent({
      id: 'fest-wd',
      type: 'fest',
      dateStart: '2027-04-19', // Monday
      dateEnd: '2027-04-23', // Friday
    });
    const weekendSpanFest = makeEvent({
      id: 'fest-we',
      type: 'fest',
      dateStart: '2027-04-21', // Wednesday
      dateEnd: '2027-04-24', // Saturday
    });
    const longFest = makeEvent({
      id: 'fest-long',
      type: 'fest',
      dateStart: '2027-05-01',
      dateEnd: '2027-05-31',
    });

    expect(isWeekendEvent(weekdayFest)).toBe(false);
    expect(isWeekendEvent(weekendSpanFest)).toBe(true);
    expect(isWeekendEvent(longFest)).toBe(true);
  });

  it('filters by weekends, open registration status, and their combination', () => {
    const openSat = makeEvent({
      id: 'open-sat',
      dateStart: '2027-04-24',
      registrationOpensAt: opensPast,
      registrationClosesAt: closesFuture,
    });
    const openWed = makeEvent({
      id: 'open-wed',
      dateStart: '2027-04-21',
      registrationOpensAt: opensPast,
      registrationClosesAt: closesFuture,
    });
    const soonSun = makeEvent({
      id: 'soon-sun',
      dateStart: '2027-04-25',
      registrationOpensAt: opensFuture,
      registrationClosesAt: closesFuture,
    });
    const closedSat = makeEvent({
      id: 'closed-sat',
      dateStart: '2027-04-24',
      registrationOpensAt: opensPast,
      registrationClosesAt: closesPast,
    });
    const liveSat = makeEvent({
      id: 'live-sat',
      status: 'live',
      dateStart: '2027-04-24',
    });
    const finishedSat = makeEvent({
      id: 'fin-sat',
      status: 'finished',
      dateStart: '2027-04-24',
    });
    const cancelledSat = makeEvent({
      id: 'can-sat',
      status: 'cancelled',
      dateStart: '2027-04-24',
    });
    const postponedSat = makeEvent({
      id: 'post-sat',
      status: 'postponed',
      dateStart: '2027-04-24',
    });

    const all = [
      openSat,
      openWed,
      soonSun,
      closedSat,
      liveSat,
      finishedSat,
      cancelledSat,
      postponedSat,
    ];

    expect(
      filterCalendarEvents(all, {}, now, 'en', t).map((e) => e.id)
    ).toEqual(all.map((e) => e.id));
    expect(
      filterCalendarEvents(all, { weekends: true }, now, 'en', t).map(
        (e) => e.id
      )
    ).toEqual([
      'open-sat',
      'soon-sun',
      'closed-sat',
      'live-sat',
      'fin-sat',
      'can-sat',
      'post-sat',
    ]);
    expect(
      filterCalendarEvents(all, { open: true }, now, 'en', t).map((e) => e.id)
    ).toEqual(['open-sat', 'open-wed']);
    expect(
      filterCalendarEvents(
        all,
        { weekends: true, open: true },
        now,
        'en',
        t
      ).map((e) => e.id)
    ).toEqual(['open-sat']);
  });
});

describe('groupEventsByMonth', () => {
  it('groups rides and fests chronologically and exposes ride-only vs total counts', () => {
    const mayBrevet = makeEvent({
      id: 'b-may',
      type: 'brevet',
      dateStart: '2027-05-15',
    });
    const aprFleche = makeEvent({
      id: 'f-apr',
      type: 'fleche',
      dateStart: '2027-04-10',
    });
    const aprFest = makeEvent({
      id: 'fest-apr',
      type: 'fest',
      dateStart: '2027-04-01',
      dateEnd: '2027-04-30',
    });
    const junFestOnly = makeEvent({
      id: 'fest-jun',
      type: 'fest',
      dateStart: '2027-06-01',
      dateEnd: '2027-06-30',
    });

    const groups = groupEventsByMonth([
      mayBrevet,
      junFestOnly,
      aprFest,
      aprFleche,
    ]);

    expect(groups.map((g) => g.monthKey)).toEqual([
      '2027-04',
      '2027-05',
      '2027-06',
    ]);
    expect(groups[0].rides.map((e) => e.id)).toEqual(['f-apr']);
    expect(groups[0].fests.map((e) => e.id)).toEqual(['fest-apr']);
    expect(groups[0].events.length).toBe(2);
    expect(groups[1].rides.length).toBe(1);
    expect(groups[2].rides.length).toBe(0);
    expect(groups[2].fests.length).toBe(1);
  });

  it('groups mixed Brevly and external events and populates YearOverview targets', () => {
    const brevlyRide = makeEvent({
      id: 'b-1',
      name: 'Brevly Spring 200',
      dateStart: '2027-04-10',
    });
    const externalRide: ExternalDirectoryEvent = {
      source: 'external',
      key: 'event-ext-siabry-200',
      slug: 'siabry-200',
      seasonYear: 2027,
      name: 'Siabry 200',
      type: 'brevet',
      dateStart: '2027-04-17',
      dateEnd: '2027-04-17',
      distancesKm: [200],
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
      dateEnd: '2027-07-15',
      distancesKm: [200, 300],
      clubName: 'Siabry Randonneurs',
      clubAcpCode: '520002',
      status: 'scheduled',
    };

    const overview = buildYearOverviewData(
      2027,
      [brevlyRide, externalRide, externalFest],
      'en'
    );
    const april = overview.find((m) => m.monthKey === '2027-04')!;
    const april10 = april.days.find((d) => d.isoDate === '2027-04-10')!;
    const april17 = april.days.find((d) => d.isoDate === '2027-04-17')!;
    expect(april10.firstEventId).toBe('b-1');
    expect(april10.firstEventTarget).toEqual({ kind: 'internal', id: 'b-1' });
    expect(april17.firstEventId).toBeUndefined();
    expect(april17.firstEventTarget).toEqual({
      kind: 'anchor',
      anchorId: 'event-ext-siabry-200',
      startMonthKey: '2027-04',
    });

    const july = overview.find((m) => m.monthKey === '2027-07')!;
    const july15 = july.days.find((d) => d.isoDate === '2027-07-15')!;
    expect(july15.kind).toBe('fest_date');
    expect(july15.firstEventTarget).toEqual({
      kind: 'anchor',
      anchorId: 'event-ext-summer-fest',
      startMonthKey: '2027-06',
    });

    const mixedGroups = groupEventsByMonth([externalRide, externalFest]);
    expect(mixedGroups.map((g) => g.monthKey)).toEqual(['2027-04', '2027-06']);
    expect(mixedGroups[0].rides[0].key).toBe('event-ext-siabry-200');
  });

  it('computes Belarusian holidays, multi-day 600+ spans, extended windows, cycling events, and overlap dots', () => {
    expect(getBelarusRadunitsaIsoDate(2026)).toBe('2026-04-21');
    expect(getBelarusRadunitsaIsoDate(2027)).toBe('2027-05-11');
    const holidays2027 = getBelarusPublicHolidays(2027).map((h) => h.isoDate);
    expect(holidays2027).toContain('2027-05-01');
    expect(holidays2027).toContain('2027-05-09');
    expect(holidays2027).toContain('2027-07-03');
    expect(holidays2027).toContain('2027-11-07');

    const overnight300 = makeEvent({
      id: 'b-300',
      name: 'Overnight 300',
      dateStart: '2027-04-24',
      dateEnd: '2027-04-25',
      distancesKm: [300],
    });
    const brevet600 = makeEvent({
      id: 'b-600',
      name: 'Polesie 600',
      dateStart: '2027-06-12',
      dateEnd: '2027-06-13',
      distancesKm: [600],
    });
    const mayWindowFest = makeEvent({
      id: 'f-may',
      type: 'fest',
      name: 'May Extended Fest',
      dateStart: '2027-05-01',
      dateEnd: '2027-05-09',
      distancesKm: [200],
    });
    const mayBrevet = makeEvent({
      id: 'b-may',
      name: 'May 8 Brevet',
      dateStart: '2027-05-08',
      dateEnd: '2027-05-08',
      distancesKm: [300],
    });
    const junCycling: ExternalDirectoryEvent = {
      source: 'external',
      key: 'event-ext-cycling-jun',
      slug: 'cycling-jun',
      seasonYear: 2027,
      name: 'Minsk Fondo',
      type: 'cycling',
      dateStart: '2027-06-12',
      dateEnd: '2027-06-12',
      distancesKm: [120],
      clubName: 'Siabry Randonneurs',
      clubAcpCode: '520002',
      status: 'scheduled',
    };
    const junCyclingSoloNoUrl: ExternalDirectoryEvent = {
      source: 'external',
      key: 'event-ext-cycling-jun-19',
      slug: 'cycling-jun-19',
      seasonYear: 2027,
      name: 'Solo Gravel Ride',
      type: 'cycling',
      dateStart: '2027-06-19',
      dateEnd: '2027-06-19',
      distancesKm: [95],
      clubName: 'Siabry Randonneurs',
      clubAcpCode: '520002',
      status: 'scheduled',
    };
    const junCyclingWithUrl: ExternalDirectoryEvent = {
      source: 'external',
      key: 'event-ext-cycling-jun-20',
      slug: 'cycling-jun-20',
      seasonYear: 2027,
      name: 'Gran Fondo Minsk',
      type: 'cycling',
      dateStart: '2027-06-20',
      dateEnd: '2027-06-20',
      distancesKm: [130],
      clubName: 'Siabry Randonneurs',
      clubAcpCode: '520002',
      status: 'scheduled',
      announcementUrl: 'https://example.com/gran-fondo',
    };

    const overview = buildYearOverviewData(
      2027,
      [
        overnight300,
        brevet600,
        mayWindowFest,
        mayBrevet,
        junCycling,
        junCyclingSoloNoUrl,
        junCyclingWithUrl,
      ],
      'en'
    );

    const apr = overview.find((m) => m.monthKey === '2027-04')!;
    const apr24 = apr.days.find((d) => d.isoDate === '2027-04-24')!;
    expect(apr24.kind).toBe('brevet');
    expect(apr24.inSpan).toBe(false);
    expect(apr.days.find((d) => d.isoDate === '2027-04-25')!.kind).toBe(
      'weekend'
    );

    const may = overview.find((m) => m.monthKey === '2027-05')!;
    const may1 = may.days.find((d) => d.isoDate === '2027-05-01')!;
    const may4 = may.days.find((d) => d.isoDate === '2027-05-04')!;
    const may8 = may.days.find((d) => d.isoDate === '2027-05-08')!;
    const may9 = may.days.find((d) => d.isoDate === '2027-05-09')!;
    expect(may1.kind).toBe('holiday');
    expect(may1.overlapDot).toBe('accent');
    expect(may1.isRangeStart).toBe(true);
    expect(may4.kind).toBe('window');
    expect(may4.inSpan).toBe(true);
    expect(may8.kind).toBe('brevet');
    expect(may8.overlapDot).toBe('lime');
    expect(may9.kind).toBe('holiday');
    expect(may9.isRangeEnd).toBe(true);

    const jun = overview.find((m) => m.monthKey === '2027-06')!;
    const jun12 = jun.days.find((d) => d.isoDate === '2027-06-12')!;
    const jun13 = jun.days.find((d) => d.isoDate === '2027-06-13')!;
    const jun19 = jun.days.find((d) => d.isoDate === '2027-06-19')!;
    const jun20 = jun.days.find((d) => d.isoDate === '2027-06-20')!;
    expect(jun12.kind).toBe('brevet');
    expect(jun12.inSpan).toBe(true);
    expect(jun12.isRangeStart).toBe(true);
    expect(jun12.isRangeEnd).toBe(false);
    expect(jun12.overlapDot).toBe('cycling');
    const jun12Cycling = jun12.items.find((i) => i.kind === 'cycling');
    expect(jun12Cycling).toBeDefined();
    expect(jun12Cycling?.target).toBeUndefined();
    expect(jun12Cycling?.externalUrl).toBeUndefined();
    expect(jun13.kind).toBe('brevet');
    expect(jun13.isRangeEnd).toBe(true);
    expect(jun19.kind).toBe('cycling');
    expect(jun19.firstEventTarget).toBeUndefined();
    expect(jun19.items[0].kind).toBe('cycling');
    expect(jun19.items[0].target).toBeUndefined();
    expect(jun19.items[0].externalUrl).toBeUndefined();
    expect(jun20.kind).toBe('cycling');
    expect(jun20.firstEventTarget).toBeUndefined();
    expect(jun20.items[0].kind).toBe('cycling');
    expect(jun20.items[0].target).toBeUndefined();
    expect(jun20.items[0].externalUrl).toBe('https://example.com/gran-fondo');
  });
});

describe('buildCalendarItemListJsonLd', () => {
  const translatePath = (path: string, l = 'ru') =>
    l === 'ru' ? path : `/${l}${path === '/' ? '' : path}`;

  it('filters strictly to Brevly events, excludes external URLs, and populates location and eventStatus', () => {
    const externalWithLinks: ExternalDirectoryEvent = {
      source: 'external',
      key: 'event-ext-siabry-200',
      slug: 'siabry-200',
      seasonYear: 2027,
      name: 'Siabry 200',
      type: 'brevet',
      dateStart: '2027-04-17',
      dateEnd: '2027-04-17',
      distancesKm: [200],
      clubName: 'Siabry Randonneurs',
      clubAcpCode: '520002',
      status: 'scheduled',
      announcementUrl: 'https://t.me/siabry/100',
      resultsUrl: 'https://docs.google.com/spreadsheets/d/abc',
    };

    expect(
      buildCalendarItemListJsonLd({
        events: [externalWithLinks],
        name: '1 event',
        listUrl: 'https://rbel.by/en/calendar',
        origin: 'https://rbel.by',
        lang: 'en',
        translatePath,
      })
    ).toBeNull();

    const brevlyRaw = create(PublicEventSchema, {
      id: '4100000000001',
      name: 'Minsk 200',
      type: 'brevet',
      status: 'postponed',
      regionCode: 'by',
      club: 'Eight Cycling Club',
      clubInfo: create(PublicEventClubSchema, {
        id: '2100000000001',
        name: 'Eight Cycling Club',
        code: '520001',
        regionCode: 'by',
        createdAt: '2021-01-15T00:00:00Z',
        publicUrl: 'https://brevly.app/by/clubs/2100000000001',
      }),
      window: create(DateWindowSchema, {
        dateStart: '2027-05-01',
        dateEnd: '2027-05-01',
      }),
      tracks: [
        create(TrackSchema, {
          id: 'trk-1',
          name: 'Minsk 200',
          distanceKm: 200,
          controls: [
            create(ControlPointSchema, {
              name: 'Минск (старт)',
              distanceKm: 0,
            }),
          ],
        }),
      ],
    });

    const brevlyDir: BrevlyDirectoryEvent = {
      source: 'brevly',
      key: 'event-4100000000001',
      id: '4100000000001',
      name: 'Minsk 200',
      type: 'brevet',
      dateStart: '2027-05-01',
      dateEnd: '2027-05-01',
      distancesKm: [200],
      clubName: 'Eight Cycling Club',
      clubAcpCode: '520001',
      event: brevlyRaw,
    };

    const jsonLd = buildCalendarItemListJsonLd({
      events: [externalWithLinks, brevlyDir],
      name: '2 events',
      listUrl: 'https://rbel.by/en/calendar',
      origin: 'https://rbel.by',
      lang: 'en',
      translatePath,
    });

    expect(jsonLd).toEqual({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: '2 events',
      url: 'https://rbel.by/en/calendar',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          item: {
            '@type': 'SportsEvent',
            name: 'Minsk 200',
            url: 'https://rbel.by/en/events/4100000000001',
            eventStatus: 'https://schema.org/EventPostponed',
            startDate: '2027-05-01',
            endDate: '2027-05-01',
            location: {
              '@type': 'Place',
              name: 'Минск',
              address: {
                '@type': 'PostalAddress',
                addressCountry: 'BY',
              },
            },
            organizer: {
              '@type': 'SportsOrganization',
              name: 'Eight Cycling Club',
              url: 'https://rbel.by/en/clubs/2100000000001',
            },
          },
        },
      ],
    });
  });

  it('parses and serializes season & all params while keeping hasActiveFilters scoped to ride filters', () => {
    const parsed = parseCalendarFilters(
      new URLSearchParams('season=2026&all=1')
    );
    expect(parsed).toEqual({ season: 2026, all: true });
    expect(hasActiveFilters(parsed)).toBe(false);
    expect(buildCalendarHref('/be/calendar', parsed)).toBe(
      '/be/calendar?season=2026&all=1'
    );
    expect(
      parseCalendarFilters(new URLSearchParams('season=invalid&month=2027-05'))
    ).toEqual({ month: '2027-05' });
  });

  it('derives ACP season years (with Nov 1 rollover) and available season tabs', () => {
    const nov2026Ride = toDirectoryEvent(
      makeEvent({
        id: 'b-nov',
        dateStart: '2026-11-14',
        dateEnd: '2026-11-14',
      })
    );
    const sep2026Ride = toDirectoryEvent(
      makeEvent({
        id: 'b-sep',
        dateStart: '2026-09-12',
        dateEnd: '2026-09-12',
      })
    );
    const cyclingExt: ExternalDirectoryEvent = {
      source: 'external',
      key: 'event-ext-cycling-2025',
      slug: 'cycling-2025',
      seasonYear: 2025,
      name: 'Non-ACP ride',
      type: 'cycling',
      dateStart: '2025-06-01',
      dateEnd: '2025-06-01',
      distancesKm: [100],
      clubName: 'Club',
      clubAcpCode: '520002',
      status: 'scheduled',
    };

    expect(getEventAcpSeasonYear(nov2026Ride)).toBe(2027);
    expect(getEventAcpSeasonYear(sep2026Ride)).toBe(2026);
    expect(getEventAcpSeasonYear(cyclingExt)).toBe(2025);
    expect(
      extractAvailableSeasonYears([nov2026Ride, sep2026Ride, cyclingExt], 2027)
    ).toEqual([2027, 2026]);
  });

  it('partitions month groups at complete month boundaries once 20+ items are visible', () => {
    const april = Array.from({ length: 12 }, (_, idx) =>
      makeEvent({
        id: `apr-${idx}`,
        dateStart: `2027-04-${String(idx + 1).padStart(2, '0')}`,
      })
    );
    const may = Array.from({ length: 9 }, (_, idx) =>
      makeEvent({
        id: `may-${idx}`,
        dateStart: `2027-05-${String(idx + 1).padStart(2, '0')}`,
      })
    );
    const july = Array.from({ length: 2 }, (_, idx) =>
      makeEvent({
        id: `jul-${idx}`,
        dateStart: `2027-07-${String(idx + 1).padStart(2, '0')}`,
      })
    );
    const sep = [
      makeEvent({
        id: 'sep-0',
        dateStart: '2027-09-04',
      }),
    ];
    const groups = groupEventsByMonth([...april, ...may, ...july, ...sep]);

    const collapsed = partitionMonthGroupsForShowMore(groups, {
      showSidebarFests: true,
    });
    expect(collapsed).toEqual({
      visibleCount: 21,
      hiddenCount: 3,
      hiddenFromIndex: 2,
      firstHiddenMonthKey: '2027-07',
      lastHiddenMonthKey: '2027-09',
    });

    expect(
      partitionMonthGroupsForShowMore(groups, {
        showSidebarFests: true,
        showAll: true,
      })
    ).toEqual({
      visibleCount: 24,
      hiddenCount: 0,
      hiddenFromIndex: 4,
    });

    expect(
      partitionMonthGroupsForShowMore(groupEventsByMonth(april), {
        showSidebarFests: true,
      })
    ).toEqual({
      visibleCount: 12,
      hiddenCount: 0,
      hiddenFromIndex: 1,
    });

    expect(formatMonthRangeLabel('2027-07', '2027-09', 'en')).toBe(
      'July–September'
    );
    expect(formatMonthRangeLabel('2027-07', '2027-07', 'en')).toBe('July');
  });

  it('preserves filters.season in YearOverview out-of-DOM fallback links', () => {
    const baseItem = {
      kind: 'brevet' as const,
      title: 'External 200',
      target: {
        kind: 'anchor' as const,
        anchorId: 'event-ext-ride',
        startMonthKey: '2026-05',
      },
    };
    const translatePath = (p: string) => `/be${p}`;

    expect(
      resolveOverviewItemHref({
        item: baseItem,
        monthKey: '2026-05',
        filters: { season: 2026, month: '2026-04' },
        calendarPath: '/be/calendar',
        translatePath,
        visibleSet: new Set(['2026-04']),
        renderedSet: new Set(['event-other']),
      })
    ).toEqual({
      href: '/be/calendar?season=2026&month=2026-05#event-ext-ride',
      external: false,
    });

    expect(
      resolveOverviewItemHref({
        item: {
          ...baseItem,
          target: {
            kind: 'anchor',
            anchorId: 'event-ext-ride',
            startMonthKey: '2027-05',
          },
        },
        monthKey: '2027-05',
        filters: { month: '2027-04' },
        calendarPath: '/calendar',
        translatePath: (p) => p,
        visibleSet: new Set(['2027-04']),
        renderedSet: new Set(['event-other']),
      })
    ).toEqual({
      href: '/calendar?month=2027-05#event-ext-ride',
      external: false,
    });

    expect(
      resolveOverviewItemHref({
        item: baseItem,
        monthKey: '2026-05',
        filters: { season: 2026 },
        calendarPath: '/be/calendar',
        translatePath,
        visibleSet: new Set(['2026-05']),
        renderedSet: new Set(['event-ext-ride']),
      })
    ).toEqual({
      href: '#event-ext-ride',
      external: false,
    });

    expect(
      resolveOverviewItemHref({
        item: {
          kind: 'brevet',
          title: 'Internal',
          target: { kind: 'internal', id: '4100000000001' },
        },
        monthKey: '2027-04',
        filters: {},
        calendarPath: '/be/calendar',
        translatePath,
        visibleSet: new Set(),
      })
    ).toEqual({
      href: '/be/events/4100000000001',
      external: false,
    });

    expect(
      resolveOverviewItemHref({
        item: {
          kind: 'brevet',
          title: 'External URL',
          externalUrl: 'https://example.com/ride',
          target: {
            kind: 'anchor',
            anchorId: 'event-ext-ride',
            startMonthKey: '2027-04',
          },
        },
        monthKey: '2027-04',
        filters: {},
        calendarPath: '/calendar',
        translatePath: (p) => p,
        visibleSet: new Set(),
      })
    ).toEqual({
      href: 'https://example.com/ride',
      external: true,
    });

    expect(
      resolveOverviewItemHref({
        item: {
          kind: 'cycling',
          title: 'Cycling',
          target: {
            kind: 'anchor',
            anchorId: 'event-ext-cycling',
            startMonthKey: '2027-04',
          },
        },
        monthKey: '2027-04',
        filters: {},
        calendarPath: '/calendar',
        translatePath: (p) => p,
        visibleSet: new Set(),
      })
    ).toEqual({});
  });
});
