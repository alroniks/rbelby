import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';
import {
  DateWindowSchema,
  PublicEventSchema,
  TrackSchema,
  type PublicEvent,
} from '../../lib/brevly';
import type { ExternalDirectoryEvent } from '../../lib/directory/types';
import {
  buildNextStartsHref,
  formatClubEventsCount,
  getClubInitials,
  getEventFilterTags,
  parseNextStartsFilter,
} from './format';

const messages: Record<string, string> = {
  'home.clubs.events_one': '{count} event',
  'home.clubs.events_few': '{count} events',
  'home.clubs.events_many': '{count} events',
};

const t = (key: string): string => messages[key] ?? key;

function makeEvent(overrides: {
  type?: string;
  distancesKm?: number[];
}): PublicEvent {
  const distances = overrides.distancesKm ?? [200];
  return create(PublicEventSchema, {
    id: '4100000000001',
    name: 'Test Brevet',
    type: overrides.type ?? 'brevet',
    status: 'scheduled',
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
      dateStart: '2027-04-24',
      dateEnd: '2027-04-24',
    }),
  });
}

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

  it('computes filter tags for ExternalDirectoryEvent items', () => {
    const externalFest: ExternalDirectoryEvent = {
      source: 'external',
      key: 'event-ext-fest',
      slug: 'fest',
      seasonYear: 2027,
      name: 'External Fest',
      type: 'fest',
      dateStart: '2027-06-01',
      dateEnd: '2027-08-31',
      distancesKm: [200, 300],
      clubName: 'Siabry',
      clubAcpCode: '520002',
      status: 'scheduled',
    };
    expect(getEventFilterTags(externalFest)).toEqual(['fest', '200', '300']);
  });
});

describe('parseNextStartsFilter', () => {
  it('normalizes valid filters, maps 600 to 600+, and defaults unknown values to all', () => {
    expect(parseNextStartsFilter(new URLSearchParams())).toBe('all');
    expect(parseNextStartsFilter(new URLSearchParams('filter=all'))).toBe(
      'all'
    );
    expect(parseNextStartsFilter(new URLSearchParams('filter=200'))).toBe(
      '200'
    );
    expect(parseNextStartsFilter(new URLSearchParams('filter=600%2B'))).toBe(
      '600+'
    );
    expect(parseNextStartsFilter(new URLSearchParams('filter=%20600%20'))).toBe(
      '600+'
    );
    expect(parseNextStartsFilter(new URLSearchParams('filter=FEST'))).toBe(
      'fest'
    );
    expect(parseNextStartsFilter(new URLSearchParams('filter=invalid'))).toBe(
      'all'
    );
  });
});

describe('buildNextStartsHref', () => {
  it('builds localized URLs with optional #next-starts hash', () => {
    expect(buildNextStartsHref('/', 'all')).toBe('/#next-starts');
    expect(buildNextStartsHref('/', 'all', false)).toBe('/');
    expect(buildNextStartsHref('/', '200')).toBe('/?filter=200#next-starts');
    expect(buildNextStartsHref('/be', '600+')).toBe(
      '/be?filter=600%2B#next-starts'
    );
    expect(buildNextStartsHref('/en', 'fest', false)).toBe('/en?filter=fest');
  });
});

describe('getClubInitials & formatClubEventsCount', () => {
  it('builds two-letter initials and formats pluralized club event counts', () => {
    expect(getClubInitials('Siabry Randonneurs')).toBe('SR');
    expect(getClubInitials('Siabry')).toBe('SI');
    expect(getClubInitials('')).toBe('RB');
    expect(formatClubEventsCount(1, 'en', t)).toBe('1 event');
    expect(formatClubEventsCount(3, 'en', t)).toBe('3 events');
  });
});
