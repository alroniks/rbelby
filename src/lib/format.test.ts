import { describe, expect, it } from 'vitest';
import {
  buildTelegramShareUrl,
  distanceBandToRange,
  foldSearchText,
  formatAcpCode,
  formatMessage,
  formatNumber,
  formatShortUrl,
  getAcpSeasonForDate,
  getDefaultSeasonYear,
  getDistanceBand,
  getInitials,
  getMinskIsoDate,
  getMinskTodayUtcMs,
  parseCalendarDateNoon,
  parseIsoDateUtc,
  pluralizeCount,
  selectPluralForm,
  stripTrailingDots,
} from './format';

describe('format helpers', () => {
  it('substitutes known placeholders and keeps unknown ones', () => {
    expect(formatMessage('{count} riders ({missing})', { count: 12 })).toBe(
      '12 riders ({missing})'
    );
  });

  it('formats numbers cleanly across ru, be, and en locales', () => {
    expect(formatNumber(1234, 'en')).toBe('1,234');
    expect(formatNumber(42, 'ru')).toBe('42');
    expect(formatNumber(42, 'be')).toBe('42');
  });

  it('selects plural forms via Intl.PluralRules for ru, be, and en', () => {
    const forms = { one: '1', few: '2-4', many: '5+', other: 'other' };
    expect(selectPluralForm('ru', 1, forms)).toBe('1');
    expect(selectPluralForm('ru', 2, forms)).toBe('2-4');
    expect(selectPluralForm('ru', 5, forms)).toBe('5+');
    expect(selectPluralForm('be', 21, forms)).toBe('1');
    expect(pluralizeCount(2, 'en', forms)).toBe('other');
  });

  it('parses strict ISO UTC dates and rejects invalid calendar dates', () => {
    const valid = parseIsoDateUtc('2026-04-18T10:30:00Z');
    expect(valid?.toISOString()).toBe('2026-04-18T00:00:00.000Z');
    expect(parseIsoDateUtc('2026-02-29')).toBeUndefined();
    expect(parseIsoDateUtc('')).toBeUndefined();

    const noon = parseCalendarDateNoon('2026-05-01');
    expect(noon?.toISOString()).toBe('2026-05-01T12:00:00.000Z');
    expect(parseCalendarDateNoon('2026-04-31')).toBeUndefined();
  });

  it('computes Europe/Minsk ISO dates and UTC midnight timestamps', () => {
    // 21:30Z is already 00:30 next day in UTC+3 Europe/Minsk
    const boundary = new Date('2026-06-14T21:30:00Z');
    expect(getMinskIsoDate(boundary)).toBe('2026-06-15');
    expect(getMinskTodayUtcMs(boundary)).toBe(Date.UTC(2026, 5, 15));
  });

  it('strips trailing dots added by short date formatters', () => {
    expect(stripTrailingDots('апр..')).toBe('апр');
    expect(stripTrailingDots('May')).toBe('May');
  });

  it('extracts initials handling surrogate pairs, punctuation, and fallback', () => {
    expect(getInitials('  ')).toBe('?');
    expect(getInitials('  ', 'RB')).toBe('RB');
    expect(getInitials('Madonna')).toBe('MA');
    expect(getInitials('Ivan — Ivanov')).toBe('II');
    expect(getInitials('🚴Veloriders Minsk')).toBe('VM');
    expect(getInitials('𝕬lexander')).toBe('𝕬L'.toUpperCase());
  });

  it('formats ACP codes with uppercase region prefixes', () => {
    expect(formatAcpCode('123456')).toBe('BY123456');
    expect(formatAcpCode('by654321')).toBe('BY654321');
    expect(formatAcpCode('  100  ', 'pl')).toBe('PL100');
    expect(formatAcpCode('   ')).toBeUndefined();
  });

  it('calculates ACP season rollover at November 1', () => {
    expect(getAcpSeasonForDate('2026-10-31')).toBe(2026);
    expect(getAcpSeasonForDate('2026-11-01')).toBe(2027);
    expect(getAcpSeasonForDate('bad')).toBeUndefined();
    expect(getDefaultSeasonYear(new Date('2026-10-31T21:30:00Z'))).toBe(2027);
  });

  it('maps distances to canonical bands and ranges', () => {
    expect(getDistanceBand(200)).toBe('200');
    expect(getDistanceBand(300)).toBe('300');
    expect(getDistanceBand(400)).toBe('400');
    expect(getDistanceBand(600)).toBe('600');
    expect(getDistanceBand(1200)).toBe('1000');
    expect(distanceBandToRange('400')).toEqual({
      minDistanceKm: 400,
      maxDistanceKm: 599,
    });
    expect(distanceBandToRange('600plus')).toEqual({ minDistanceKm: 600 });
    expect(distanceBandToRange('1000')).toEqual({ minDistanceKm: 1000 });
  });

  it('folds search text across case, ё, and è', () => {
    expect(foldSearchText('Flèche Могилёв')).toBe('fleche могилев');
  });

  it('formats short URLs and Telegram share links', () => {
    expect(formatShortUrl('https://www.rbel.by/events/1/?x=1#top')).toBe(
      'rbel.by/events/1'
    );
    expect(formatShortUrl('https://rbel.by/')).toBe('rbel.by');
    expect(buildTelegramShareUrl('https://rbel.by/en/results/1', 'Done!')).toBe(
      'https://t.me/share/url?url=https%3A%2F%2Frbel.by%2Fen%2Fresults%2F1&text=Done!'
    );
  });
});
