import type { BrevlyLocale } from './brevly';

export const SITE_LOCALES = ['ru', 'be', 'en'] as const;
export type SiteLocale = (typeof SITE_LOCALES)[number];

/** Canonical BCP-47 Intl locale tags (Belarusian region for `ru` and `be`). */
export const INTL_LOCALE: Record<BrevlyLocale, string> = {
  ru: 'ru-BY',
  be: 'be-BY',
  en: 'en-US',
};

export const MINSK_TIME_ZONE = 'Europe/Minsk';
export const MS_PER_DAY = 86_400_000;

const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/;

/** Replaces `{key}` placeholders in localized message templates. */
export function formatMessage(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`
  );
}

/** Formats a numeric value using locale-appropriate grouping separators. */
export function formatNumber(value: number, locale: BrevlyLocale): string {
  return new Intl.NumberFormat(INTL_LOCALE[locale]).format(value);
}

/** Selects a localized plural template via `Intl.PluralRules`. */
export function selectPluralForm(
  lang: BrevlyLocale,
  count: number,
  forms: { one: string; few: string; many: string; other?: string }
): string {
  const category = new Intl.PluralRules(INTL_LOCALE[lang]).select(count);
  if (category === 'one') return forms.one;
  if (category === 'few') return forms.few;
  if (category === 'many') return forms.many;
  return forms.other ?? forms.many;
}

/** Plural helper accepting `(count, locale, forms)` argument order used by result/event templates. */
export function pluralizeCount(
  count: number,
  locale: BrevlyLocale,
  forms: { one: string; few: string; many: string; other?: string }
): string {
  return selectPluralForm(locale, count, forms);
}

/** Parses a `YYYY-MM-DD` string (or ISO timestamp prefix) into a strict UTC midnight `Date`. */
export function parseIsoDateUtc(isoDate?: string): Date | undefined {
  const trimmed = isoDate?.trim();
  if (!trimmed) return undefined;
  const match = ISO_DATE_PREFIX_RE.exec(trimmed);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return date;
}

/** Parses a `YYYY-MM-DD` string at UTC noon so local-timezone formatting never shifts the day. */
export function parseCalendarDateNoon(isoDate?: string): Date | undefined {
  const trimmed = isoDate?.trim();
  if (!trimmed) return undefined;
  const match = ISO_DATE_PREFIX_RE.exec(trimmed);
  if (!match) return undefined;
  const date = new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== Number(match[1]) ||
    date.getUTCMonth() !== Number(match[2]) - 1 ||
    date.getUTCDate() !== Number(match[3])
  ) {
    return undefined;
  }
  return date;
}

/** Formats `now` as `YYYY-MM-DD` in `Europe/Minsk`. */
export function getMinskIsoDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: MINSK_TIME_ZONE,
  }).format(now);
}

/** Returns UTC midnight epoch ms corresponding to today's date in `Europe/Minsk`. */
export function getMinskTodayUtcMs(now: Date = new Date()): number {
  return (
    parseIsoDateUtc(getMinskIsoDate(now))?.getTime() ??
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

/** Strips trailing dots added by ICU short month/weekday formatters. */
export function stripTrailingDots(value: string): string {
  return value.replace(/\.+$/, '');
}

/** Extracts up to 2 uppercase Unicode code-point initials from a rider or club name. */
export function getInitials(name: string, fallback = '?'): string {
  const parts = name
    .trim()
    .match(/[\p{L}\p{N}]+/gu)
    ?.filter(Boolean);
  if (!parts || parts.length === 0) return fallback;
  if (parts.length === 1) {
    return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
  }
  const first = Array.from(parts[0])[0] ?? '';
  const second = Array.from(parts[1])[0] ?? '';
  return `${first}${second}`.toUpperCase();
}

/** Formats an ACP club code with its uppercase region prefix when not already prefixed. */
export function formatAcpCode(
  code?: string,
  regionCode = 'by'
): string | undefined {
  const trimmed = code?.trim();
  if (!trimmed) return undefined;
  if (/^[a-z]{2}/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return `${regionCode.toUpperCase()}${trimmed}`;
}

/** Maps a `YYYY-MM-DD` or ISO timestamp to its ACP season year (`Nov 1 – Oct 31` -> Nov/Dec count next year). */
export function getAcpSeasonForDate(dateIso: string): number | undefined {
  const match = ISO_DATE_PREFIX_RE.exec(dateIso.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return undefined;
  return month >= 11 ? year + 1 : year;
}

/** Returns the active ACP season year for `now` in `Europe/Minsk` (`Nov 1` rolls over). */
export function getDefaultSeasonYear(now: Date = new Date()): number {
  return getAcpSeasonForDate(getMinskIsoDate(now)) ?? now.getUTCFullYear();
}

export const DISTANCE_BAND_ORDER = [
  '200',
  '300',
  '400',
  '600',
  '1000',
] as const;
export type DistanceBand = (typeof DISTANCE_BAND_ORDER)[number];

export const DISTANCE_FILTERS = [
  '200',
  '300',
  '400',
  '600',
  '600plus',
  '1000',
] as const;
export type DistanceFilter = (typeof DISTANCE_FILTERS)[number];

export const EVENT_TYPES = ['brevet', 'fest', 'fleche'] as const;
export type EventTypeFilter = (typeof EVENT_TYPES)[number];

/** Maps a nominal or rounded event distance in km to its canonical BRM distance band. */
export function getDistanceBand(distanceKm: number): DistanceBand {
  if (distanceKm >= 1000) return '1000';
  if (distanceKm >= 600) return '600';
  if (distanceKm >= 400) return '400';
  if (distanceKm >= 300) return '300';
  return '200';
}

/** Maps a calendar distance band filter (`'200'`..`'1000'`) to its numeric km bounds. */
export function distanceBandToRange(band: DistanceFilter): {
  minDistanceKm: number;
  maxDistanceKm?: number;
} {
  switch (band) {
    case '200':
      return { minDistanceKm: 200, maxDistanceKm: 299 };
    case '300':
      return { minDistanceKm: 300, maxDistanceKm: 399 };
    case '400':
      return { minDistanceKm: 400, maxDistanceKm: 599 };
    case '600':
      return { minDistanceKm: 600, maxDistanceKm: 999 };
    case '600plus':
      return { minDistanceKm: 600 };
    case '1000':
      return { minDistanceKm: 1000 };
  }
}

/** Semantic surface + text classes per distance band badge. */
export const DISTANCE_BADGE_CLASSES: Record<DistanceBand, string> = {
  '200': 'bg-dist-200 text-brand-on-accent',
  '300': 'bg-dist-300 text-brand-on-ink',
  '400': 'bg-dist-400 text-on-dist',
  '600': 'bg-dist-600 text-on-dist',
  '1000': 'bg-dist-1000 text-on-dist',
};

export type CanonicalCityKey =
  'minsk' | 'gomel' | 'hrodna' | 'brest' | 'viciebsk' | 'mahiliou' | 'polotsk';

/** Canonical trilingual aliases for Belarusian cities shared by Clubs directory and Site Search. */
export const CITY_ALIAS_GROUPS: ReadonlyArray<
  readonly [key: CanonicalCityKey, aliases: readonly string[]]
> = [
  ['minsk', ['minsk', 'минск', 'мінск']],
  ['gomel', ['gomel', 'homel', 'гомель']],
  ['hrodna', ['hrodna', 'grodno', 'гродно', 'гродна', 'гародня']],
  ['brest', ['brest', 'брест', 'брэст', 'берасце']],
  ['viciebsk', ['viciebsk', 'vitebsk', 'vitsebsk', 'витебск', 'віцебск']],
  ['mahiliou', ['mahiliou', 'mogilev', 'могилев', 'магілеў']],
  ['polotsk', ['polotsk', 'polatsk', 'полоцк', 'полацк']],
];

/** Normalizes text for case-, `ё`-, and `è`-insensitive matching across RU/BE/EN queries. */
export function foldSearchText(value: string): string {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/è/g, 'e');
}

/** Strips scheme, `www.` prefix, query, hash, and trailing slash for compact share display. */
export function formatShortUrl(rawUrl: string): string {
  const stripped = rawUrl
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split(/[?#]/)[0]
    .replace(/\/+$/, '');
  return stripped || 'rbel.by';
}

/** Builds a `https://t.me/share/url` link with encoded target URL and optional caption. */
export function buildTelegramShareUrl(url: string, text?: string): string {
  const base = `https://t.me/share/url?url=${encodeURIComponent(url)}`;
  return text ? `${base}&text=${encodeURIComponent(text)}` : base;
}
