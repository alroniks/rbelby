import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';
import { useTranslations } from '../../i18n/utils';
import {
  DateWindowSchema,
  PublicClubSummarySchema,
  PublicEventResultsSummarySchema,
  PublicEventSchema,
} from '../../lib/brevly';
import type { DirectoryClub } from '../../lib/directory/types';
import {
  buildClubDetailHref,
  buildClubsHref,
  clubMatchesDirectoryFilters,
  computeClubSeasonSummary,
  computeClubsHeaderStats,
  extractCityChipOptions,
  extractClubSeasonYears,
  formatClubCity,
  formatClubCount,
  formatClubEventsCount,
  formatClubNextStartDate,
  formatCompactClubKm,
  getClubInitials,
  normalizeCityKey,
  parseClubsDirectoryFilters,
  resolveClubSelectedSeason,
  sortDirectoryClubs,
} from './format';

const sampleClubs: DirectoryClub[] = [
  {
    source: 'brevly',
    acpCode: '520017',
    name: 'Polesie Randonneurs',
    city: 'Gomel',
    eventsCount: 7,
    nextStartDate: '2027-06-15',
    club: create(PublicClubSummarySchema, {
      id: '2100000000003',
      name: 'Polesie Randonneurs',
      regionCode: 'by',
      eventsCount: 7,
      nextStartDate: '2027-06-15',
      publicUrl: 'https://brevly.app/by/clubs/2100000000003',
    }),
  },
  {
    source: 'brevly',
    acpCode: '520001',
    name: 'Eight Cycling Club',
    city: 'Minsk',
    eventsCount: 14,
    nextStartDate: '2027-05-02',
    club: create(PublicClubSummarySchema, {
      id: '2100000000001',
      name: 'Eight Cycling Club',
      regionCode: 'by',
      eventsCount: 14,
      nextStartDate: '2027-05-02',
      publicUrl: 'https://brevly.app/by/clubs/2100000000001',
    }),
  },
  {
    source: 'external',
    acpCode: '520002',
    name: 'Siabry Randonneurs',
    city: 'Минск',
    eventsCount: 9,
    ridersCount: 128,
    seasonKm: 61000,
    nextStartDate: '2027-04-17',
    externalUrl: 'https://forum.poehali.net/',
  },
  {
    source: 'external',
    acpCode: '520004',
    name: 'Hrodna Audax',
    city: 'Hrodna',
    eventsCount: 6,
    ridersCount: 52,
    seasonKm: 22000,
  },
];

describe('getClubInitials', () => {
  it('extracts first letters of the first two words for multi-word club names', () => {
    expect(getClubInitials('Siabry Randonneurs')).toBe('SR');
    expect(getClubInitials('Minsk Cycling Club')).toBe('MC');
    expect(getClubInitials('Brest Randonneurs')).toBe('BR');
    expect(getClubInitials('Сябры Ранданеры')).toBe('СР');
    expect(getClubInitials('minsk cycling club')).toBe('MC');
  });

  it('uses the first two characters for single-word club names', () => {
    expect(getClubInitials('Siabry')).toBe('SI');
    expect(getClubInitials('Сябры')).toBe('СЯ');
    expect(getClubInitials('A')).toBe('A');
  });

  it('handles punctuation, quotes, hyphens, and whitespace edge cases', () => {
    expect(getClubInitials('  Eight   Cycling   Club  ')).toBe('EC');
    expect(getClubInitials('«Сябры» Рандоннеры')).toBe('СР');
    expect(getClubInitials('"Eight" Cycling Club')).toBe('EC');
    expect(getClubInitials('«Сябры»')).toBe('СЯ');
    expect(getClubInitials('Brest-Litovsk')).toBe('BL');
    expect(getClubInitials('Randonneurs — Belarus')).toBe('RB');
    expect(getClubInitials('Minsk · Cycling')).toBe('MC');
    expect(getClubInitials('')).toBe('RB');
    expect(getClubInitials('   ')).toBe('RB');
    expect(getClubInitials('--- · «»')).toBe('RB');
  });
});

describe('formatCompactClubKm, formatClubCount & formatClubEventsCount', () => {
  it('formats integers, pluralized event counts, and compact thousands cleanly per locale', () => {
    const tEn = useTranslations('en');
    expect(formatClubCount(128, 'en')).toBe('128');
    expect(formatClubEventsCount(1, 'en', tEn)).toBe('1 event');
    expect(formatClubEventsCount(3, 'en', tEn)).toBe('3 events');
    expect(formatCompactClubKm(850, 'en')).toBe('850');
    expect(formatCompactClubKm(9000, 'en')).toBe('9K');
    expect(formatCompactClubKm(61000, 'ru')).toBe('61K');
    expect(formatCompactClubKm(12500, 'en')).toBe('12.5K');
    expect(formatCompactClubKm(12500, 'ru')).toBe('12,5K');
    expect(formatCompactClubKm(12500, 'be')).toBe('12,5K');
  });
});

describe('city normalization & localization', () => {
  it('normalizes RU/BE/EN city names to canonical keys and formats localized labels', () => {
    const tRu = useTranslations('ru');
    const tBe = useTranslations('be');
    const tEn = useTranslations('en');

    expect(normalizeCityKey('Minsk')).toBe('minsk');
    expect(normalizeCityKey('Минск')).toBe('minsk');
    expect(normalizeCityKey('Гродно')).toBe('hrodna');
    expect(normalizeCityKey('Магілёў')).toBe('mahiliou');
    expect(normalizeCityKey('Zhodino')).toBe('zhodino');

    expect(formatClubCity('Minsk', tRu)).toBe('Минск');
    expect(formatClubCity('Мінск', tEn)).toBe('Minsk');
    expect(formatClubCity('Hrodna', tBe)).toBe('Гродна');
    expect(formatClubCity('Zhodino', tEn)).toBe('Zhodino');
  });
});

describe('directory filtering, URL helpers, chips, stats & sorting', () => {
  it('parses and serializes /clubs query params omitting defaults', () => {
    const parsed = parseClubsDirectoryFilters(
      new URLSearchParams(
        'q=%20%20Гродно%20&city=%D0%9C%D0%B8%D0%BD%D1%81%D0%BA&sort=events'
      )
    );
    expect(parsed).toEqual({
      q: 'Гродно',
      city: 'minsk',
      sort: 'events',
    });

    expect(buildClubsHref('/clubs', parsed)).toBe(
      '/clubs?q=%D0%93%D1%80%D0%BE%D0%B4%D0%BD%D0%BE&city=minsk&sort=events'
    );
    expect(buildClubsHref('/clubs', { sort: 'acp', q: '  ', city: '' })).toBe(
      '/clubs'
    );
    expect(
      parseClubsDirectoryFilters(new URLSearchParams('sort=unknown')).sort
    ).toBe('acp');
  });

  it('extracts sorted city chips and computes live header stats with fallback', () => {
    const tEn = useTranslations('en');
    expect(extractCityChipOptions(sampleClubs, tEn)).toEqual([
      { key: 'minsk', label: 'Minsk', count: 2 },
      { key: 'gomel', label: 'Gomel', count: 1 },
      { key: 'hrodna', label: 'Hrodna', count: 1 },
    ]);

    expect(computeClubsHeaderStats(sampleClubs, 6)).toEqual({
      eventsCount: 36,
      citiesCount: 3,
    });

    const noCityClubs = sampleClubs.map((c) => ({ ...c, city: undefined }));
    expect(computeClubsHeaderStats(noCityClubs, 6)).toEqual({
      eventsCount: 36,
      citiesCount: 6,
    });
    expect(computeClubsHeaderStats([], 6)).toEqual({
      eventsCount: 0,
      citiesCount: 0,
    });
  });

  it('matches clubs across trilingual city aliases, names, and ACP codes', () => {
    const tRu = useTranslations('ru');
    expect(
      sampleClubs
        .filter((c) => clubMatchesDirectoryFilters(c, { city: 'minsk' }, tRu))
        .map((c) => c.acpCode)
    ).toEqual(['520001', '520002']);

    expect(
      sampleClubs
        .filter((c) => clubMatchesDirectoryFilters(c, { q: 'гродно' }, tRu))
        .map((c) => c.acpCode)
    ).toEqual(['520004']);

    expect(
      sampleClubs
        .filter((c) => clubMatchesDirectoryFilters(c, { q: 'acp 520002' }, tRu))
        .map((c) => c.acpCode)
    ).toEqual(['520002']);
  });

  it('sorts clubs by acp, name, events, and next start date', () => {
    expect(
      sortDirectoryClubs(sampleClubs, 'acp', 'en').map((c) => c.acpCode)
    ).toEqual(['520001', '520002', '520004', '520017']);

    expect(
      sortDirectoryClubs(sampleClubs, 'name', 'en').map((c) => c.name)
    ).toEqual([
      'Eight Cycling Club',
      'Hrodna Audax',
      'Polesie Randonneurs',
      'Siabry Randonneurs',
    ]);

    expect(
      sortDirectoryClubs(sampleClubs, 'events', 'en').map((c) => c.acpCode)
    ).toEqual(['520001', '520002', '520017', '520004']);

    expect(
      sortDirectoryClubs(sampleClubs, 'next', 'en').map((c) => c.acpCode)
    ).toEqual(['520002', '520001', '520017', '520004']);
  });
});

function makeClubEvent(overrides: {
  id: string;
  dateStart: string;
  status?: string;
  published?: boolean;
  finishersCount?: number;
}) {
  return create(PublicEventSchema, {
    id: overrides.id,
    name: `Event ${overrides.id}`,
    type: 'brevet',
    regionCode: 'by',
    publicUrl: `https://brevly.app/by/events/${overrides.id}`,
    registerUrl: `https://brevly.app/events/${overrides.id}/register`,
    status: overrides.status ?? 'scheduled',
    window: create(DateWindowSchema, {
      dateStart: overrides.dateStart,
      dateEnd: overrides.dateStart,
    }),
    ...(overrides.published !== undefined
      ? {
          resultsSummary: create(PublicEventResultsSummarySchema, {
            published: overrides.published,
            finishersCount: overrides.finishersCount ?? 0,
          }),
        }
      : {}),
  });
}

describe('club detail season helpers', () => {
  it('extracts sorted ACP season years and falls back for empty clubs', () => {
    const upcoming = [makeClubEvent({ id: '1', dateStart: '2027-04-17' })];
    const past = [
      makeClubEvent({ id: '2', dateStart: '2026-09-12' }),
      makeClubEvent({ id: '3', dateStart: '2025-11-10' }), // ACP season 2026
    ];

    expect(extractClubSeasonYears(upcoming, past, 2027)).toEqual([2027, 2026]);
    expect(extractClubSeasonYears([], past, 2027)).toEqual([2026]);
    expect(extractClubSeasonYears([], [], 2027)).toEqual([2027]);
  });

  it('resolves default and requested seasons safely and builds canonical hrefs', () => {
    expect(resolveClubSelectedSeason([2027, 2026], 2027, null)).toEqual({
      defaultSeason: 2027,
      selectedSeason: 2027,
    });
    expect(resolveClubSelectedSeason([2027, 2026], 2027, '2026')).toEqual({
      defaultSeason: 2027,
      selectedSeason: 2026,
    });
    expect(resolveClubSelectedSeason([2027, 2026], 2027, '2024')).toEqual({
      defaultSeason: 2027,
      selectedSeason: 2027,
    });
    expect(resolveClubSelectedSeason([2026], 2027, 'invalid')).toEqual({
      defaultSeason: 2026,
      selectedSeason: 2026,
    });

    expect(buildClubDetailHref('/be/clubs/2100000000001', 2027, 2027)).toBe(
      '/be/clubs/2100000000001'
    );
    expect(buildClubDetailHref('/be/clubs/2100000000001', 2026, 2027)).toBe(
      '/be/clubs/2100000000001?season=2026'
    );
  });

  it('computes season summary stats across upcoming-only, published past, and unpublished past seasons', () => {
    const upcoming = [
      makeClubEvent({ id: 'u2', dateStart: '2027-05-15' }),
      makeClubEvent({ id: 'u1', dateStart: '2027-04-17' }),
      makeClubEvent({
        id: 'u0',
        dateStart: '2027-04-01',
        status: 'cancelled',
      }),
    ];
    const pastPublished = [
      makeClubEvent({
        id: 'p1',
        dateStart: '2026-06-12',
        status: 'finished',
        published: true,
        finishersCount: 12,
      }),
      makeClubEvent({
        id: 'p2',
        dateStart: '2026-09-12',
        status: 'finished',
        published: true,
        finishersCount: 3,
      }),
    ];

    const summary2027 = computeClubSeasonSummary({
      upcomingEvents: upcoming,
      pastEvents: pastPublished,
      selectedSeason: 2027,
      lang: 'en',
    });
    expect(summary2027.nextStartLabel).toBe('Sat, Apr 17');
    expect(summary2027.seasonEventsCount).toBe(2);
    expect(summary2027.finishesCount).toBe(0);
    expect(summary2027.seasonPastEvents).toEqual([]);

    const summary2026 = computeClubSeasonSummary({
      upcomingEvents: upcoming,
      pastEvents: pastPublished,
      selectedSeason: 2026,
      lang: 'en',
    });
    expect(summary2026.seasonEventsCount).toBe(2);
    expect(summary2026.finishesCount).toBe(15);
    expect(summary2026.seasonPastEvents.map((e) => e.id)).toEqual(['p2', 'p1']);

    const unpublishedPast = [
      makeClubEvent({ id: 'p3', dateStart: '2026-09-12', status: 'finished' }),
    ];
    const summaryUnpublished = computeClubSeasonSummary({
      upcomingEvents: [],
      pastEvents: unpublishedPast,
      selectedSeason: 2026,
      lang: 'en',
    });
    expect(summaryUnpublished.finishesCount).toBeUndefined();
  });

  it('formats next start date across en, ru, and be locales without trailing dots', () => {
    expect(formatClubNextStartDate('2027-04-17', 'en')).toBe('Sat, Apr 17');
    const ru = formatClubNextStartDate('2027-04-17', 'ru');
    const be = formatClubNextStartDate('2027-04-17', 'be');
    expect(ru).toBeTruthy();
    expect(ru).not.toContain('.');
    expect(be).toBeTruthy();
    expect(be).not.toContain('.');
    expect(formatClubNextStartDate(undefined, 'en')).toBeUndefined();
  });
});
