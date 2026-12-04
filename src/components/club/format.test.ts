import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';
import { useTranslations } from '../../i18n/utils';
import { PublicClubSummarySchema } from '../../lib/brevly';
import type { DirectoryClub } from '../../lib/directory/types';
import {
  buildClubsHref,
  clubMatchesDirectoryFilters,
  computeClubsHeaderStats,
  extractCityChipOptions,
  formatClubCity,
  formatClubCount,
  formatCompactClubKm,
  getClubInitials,
  normalizeCityKey,
  parseClubsDirectoryFilters,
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

describe('formatCompactClubKm & formatClubCount', () => {
  it('formats integers and compact thousands cleanly per locale', () => {
    expect(formatClubCount(128, 'en')).toBe('128');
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
