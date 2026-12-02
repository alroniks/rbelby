import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';
import {
  DateWindowSchema,
  PublicEventSchema,
  TrackSchema,
  type PublicEvent,
} from '../../lib/brevly';
import {
  getEventFilterTags,
  resolveEventState,
  resolveFestProgress,
} from './format';

const messages: Record<string, string> = {
  'home.event.opens_on': 'opens {date}',
  'home.event.today': 'today',
  'home.event.tomorrow': 'tomorrow',
  'home.event.in_days': 'in {count} days',
  'home.fests.opens_in': 'opens in {count} days',
  'home.fests.days_left': '{count} days left',
  'home.fests.ride_any_day': 'ride any day',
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
  });
}

describe('resolveEventState', () => {
  const opensAt = '2027-03-24T09:00:00Z';
  const closesAt = '2027-04-23T20:59:00Z';

  it('returns soon with formatted Minsk opening date before registrationOpensAt', () => {
    const event = makeEvent({
      registrationOpensAt: opensAt,
      registrationClosesAt: closesAt,
      dateStart: '2027-04-24',
    });

    expect(
      resolveEventState(event, 'en', t, new Date('2027-03-10T12:00:00Z'))
    ).toEqual({
      status: 'soon',
      sublabel: 'opens MAR 24',
    });
  });

  it('returns open with relative start countdown inside the registration window', () => {
    const event = makeEvent({
      registrationOpensAt: opensAt,
      registrationClosesAt: closesAt,
      dateStart: '2027-04-24',
    });

    expect(
      resolveEventState(event, 'en', t, new Date('2027-04-20T12:00:00Z'))
    ).toEqual({
      status: 'open',
      sublabel: 'in 4 days',
    });

    expect(
      resolveEventState(event, 'en', t, new Date('2027-04-23T12:00:00Z'))
    ).toEqual({
      status: 'open',
      sublabel: 'tomorrow',
    });
  });

  it('omits status once registrationClosesAt passes while event remains scheduled', () => {
    const event = makeEvent({
      registrationOpensAt: opensAt,
      registrationClosesAt: closesAt,
      dateStart: '2027-04-24',
    });

    expect(
      resolveEventState(event, 'en', t, new Date('2027-04-23T20:59:00Z'))
    ).toEqual({
      status: undefined,
      sublabel: 'tomorrow',
    });

    expect(
      resolveEventState(event, 'en', t, new Date('2027-04-23T21:00:00Z'))
    ).toEqual({
      status: undefined,
      sublabel: 'today',
    });

    expect(
      resolveEventState(event, 'en', t, new Date('2027-04-23T21:30:00Z'))
    ).toEqual({
      status: undefined,
      sublabel: 'today',
    });

    expect(
      resolveEventState(event, 'en', t, new Date('2027-04-24T06:00:00Z'))
    ).toEqual({
      status: undefined,
      sublabel: 'today',
    });
  });

  it('maps live, cancelled, postponed, and finished lifecycle statuses directly', () => {
    const now = new Date('2027-04-24T06:00:00Z');
    for (const status of [
      'live',
      'cancelled',
      'postponed',
      'finished',
    ] as const) {
      expect(resolveEventState(makeEvent({ status }), 'en', t, now)).toEqual({
        status,
      });
    }
  });
});

describe('resolveFestProgress', () => {
  it('uses Europe/Minsk calendar day and inclusive remaining days at UTC midnight boundaries', () => {
    const fest = makeEvent({
      type: 'fest',
      dateStart: '2027-04-24',
      dateEnd: '2027-04-30',
    });

    expect(
      resolveFestProgress(fest, t, new Date('2027-04-23T20:59:00Z'))
    ).toEqual({
      percent: 0,
      label: 'opens in 1 days',
    });

    expect(
      resolveFestProgress(fest, t, new Date('2027-04-23T21:30:00Z'))
    ).toEqual({
      percent: 14,
      label: '7 days left',
    });
  });
});

describe('getEventFilterTags', () => {
  it('buckets non-canonical distances consistently with DistanceBadge bands', () => {
    expect(getEventFilterTags(makeEvent({ distancesKm: [215] }))).toEqual([
      '200',
    ]);
    expect(getEventFilterTags(makeEvent({ distancesKm: [301] }))).toEqual([
      '300',
    ]);
    expect(
      getEventFilterTags(makeEvent({ type: 'fleche', distancesKm: [360] }))
    ).toEqual(['fleche', '300']);
    expect(getEventFilterTags(makeEvent({ distancesKm: [405] }))).toEqual([
      '400',
    ]);
    expect(getEventFilterTags(makeEvent({ distancesKm: [599] }))).toEqual([
      '400',
    ]);
    expect(getEventFilterTags(makeEvent({ distancesKm: [600] }))).toEqual([
      '600+',
    ]);
    expect(getEventFilterTags(makeEvent({ distancesKm: [1200] }))).toEqual([
      '600+',
    ]);
  });

  it('includes fest tag and all unique distance bands for multi-track fests', () => {
    expect(
      getEventFilterTags(makeEvent({ type: 'fest', distancesKm: [200, 300] }))
    ).toEqual(['fest', '200', '300']);
  });
});
