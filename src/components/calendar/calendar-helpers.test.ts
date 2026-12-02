import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';
import {
  DateWindowSchema,
  PublicEventResultsSummarySchema,
  PublicEventSchema,
  TrackSchema,
  type PublicEvent,
} from '../../lib/brevly';
import {
  distanceBandToRange,
  getDefaultSeasonYear,
  parseCalendarFilters,
  resolveEventState,
  resolveFestProgress,
} from './calendar-helpers';

const messages: Record<string, string> = {
  'calendar.row.happening_now': 'On the road',
  'calendar.row.opens_date': 'opens {date}',
  'calendar.row.finishers_one': '{count} finisher',
  'calendar.row.finishers_few': '{count} finishers',
  'calendar.row.finishers_many': '{count} finishers',
  'calendar.row.finishers_other': '{count} finishers',
  'calendar.fest.opens_date': 'opens {date} · ride any day',
  'calendar.fest.days_left': '{days} left · ride any day',
  'calendar.fest.window_closed': 'window closed',
};

const t = (key: string): string => messages[key] ?? key;

function makeEvent(overrides: {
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
  return create(PublicEventSchema, {
    id: '4100000000001',
    name: 'Test Brevet',
    type: overrides.type ?? 'brevet',
    status: overrides.status ?? 'scheduled',
    regionCode: 'by',
    publicUrl: 'https://brevly.app/by/events/4100000000001',
    registerUrl: 'https://brevly.app/events/4100000000001/register',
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
      label: 'opens Apr 24 · ride any day',
    });

    // 21:30Z on Apr 23 is 00:30 on Apr 24 in Europe/Minsk -> day 1 of 7 (7 days left).
    expect(
      resolveFestProgress(fest, new Date('2027-04-23T21:30:00Z'), 'en', t)
    ).toEqual({
      progressPct: 14,
      label: '7 days left · ride any day',
    });

    expect(
      resolveFestProgress(fest, new Date('2027-05-01T12:00:00Z'), 'en', t)
    ).toEqual({
      progressPct: 100,
      label: 'window closed',
    });
  });
});
