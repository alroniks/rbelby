import type { StatusChipState } from '../common/StatusChip.astro';
import type { BrevlyLocale, PublicEvent } from '../../lib/brevly';

export const INTL_LOCALE: Record<BrevlyLocale, string> = {
  ru: 'ru-RU',
  be: 'be-BY',
  en: 'en-US',
};

export const OG_LOCALE: Record<BrevlyLocale, string> = {
  ru: 'ru_RU',
  be: 'be_BY',
  en: 'en_US',
};

/** Formats an ACP club code with its uppercase region prefix when not already prefixed. */
export function formatAcpCode(
  code: string | undefined,
  regionCode: string
): string | undefined {
  const trimmed = code?.trim();
  if (!trimmed) return undefined;
  if (/^[a-z]{2}/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return `${regionCode.trim().toUpperCase()}${trimmed}`;
}

/** Parses an ISO date (`YYYY-MM-DD`) or timestamp into a UTC Date, returning undefined if invalid. */
export function parseUtcDate(isoOrDate: string | undefined): Date | undefined {
  const value = isoOrDate?.trim();
  if (!value) return undefined;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`)
    : new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

/** Extracts UTC ISO founding date and year from a club's `createdAt` timestamp. */
export function extractFoundingInfo(createdAt: string | undefined): {
  isoDate?: string;
  year?: number;
} {
  const parsed = parseUtcDate(createdAt);
  if (!parsed) return {};
  return {
    year: parsed.getUTCFullYear(),
    isoDate: parsed.toISOString().slice(0, 10),
  };
}

/** Formats a short month + day string in UTC for the given locale without trailing dots. */
export function formatShortDate(
  isoOrDate: string | undefined,
  lang: BrevlyLocale
): string | undefined {
  const parsed = parseUtcDate(isoOrDate);
  if (!parsed) return undefined;
  return new Intl.DateTimeFormat(INTL_LOCALE[lang], {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
    .format(parsed)
    .replace(/\./g, '');
}

/** Formats a short uppercase date badge (e.g. "APR 17") for club cards. */
export function formatShortDateBadge(
  isoOrDate: string | undefined,
  lang: BrevlyLocale
): string | undefined {
  return formatShortDate(isoOrDate, lang)?.toUpperCase();
}

/** Formats weekday, day-of-month, and month parts for an event row date column. */
export function formatEventDateParts(
  isoDate: string | undefined,
  lang: BrevlyLocale
): { weekday: string; day: string; month: string } | undefined {
  const parsed = parseUtcDate(isoDate);
  if (!parsed) return undefined;
  const locale = INTL_LOCALE[lang];
  const weekday = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    timeZone: 'UTC',
  })
    .format(parsed)
    .replace(/\./g, '')
    .toUpperCase();
  const day = String(parsed.getUTCDate());
  const month = new Intl.DateTimeFormat(locale, {
    month: 'short',
    timeZone: 'UTC',
  })
    .format(parsed)
    .replace(/\./g, '')
    .toUpperCase();
  return { weekday, day, month };
}

/** Formats an inclusive date window range (single date when start equals end). */
export function formatDateWindowRange(
  start: string,
  end: string,
  lang: BrevlyLocale
): string {
  const startLabel = formatShortDate(start, lang) ?? start;
  if (start === end) return startLabel;
  const endLabel = formatShortDate(end, lang) ?? end;
  return `${startLabel} – ${endLabel}`;
}

/** Maps a Brevly PublicEvent status and registration window to a StatusChip state. */
export function resolveEventChipStatus(
  event: PublicEvent,
  nowMs = Date.now()
): StatusChipState {
  switch (event.status) {
    case 'cancelled':
      return 'cancelled';
    case 'postponed':
      return 'postponed';
    case 'live':
      return 'live';
    case 'finished':
      return 'finished';
    default: {
      const opensAt = parseUtcDate(event.registrationOpensAt);
      if (opensAt && opensAt.getTime() > nowMs) {
        return 'soon';
      }
      return 'open';
    }
  }
}

/** Returns sorted unique rounded track distances in kilometres for an event. */
export function getUniqueTrackDistances(event: PublicEvent): number[] {
  const values = new Set<number>();
  for (const track of event.tracks) {
    if (track.distanceKm > 0) {
      values.add(Math.round(track.distanceKm));
    }
  }
  return [...values].sort((a, b) => a - b);
}

/** Formats localized finisher counts using Intl.PluralRules. */
export function formatFinishersCount(
  count: number,
  lang: BrevlyLocale,
  t: (key: string) => string
): string {
  const rule = new Intl.PluralRules(INTL_LOCALE[lang]).select(count);
  const key =
    rule === 'one' || rule === 'few' || rule === 'many'
      ? `clubs.event.finishers_${rule}`
      : 'clubs.event.finishers_other';
  return t(key).replace('{count}', String(count));
}

/** Extracts 2-letter uppercase initials for a club monogram badge. */
export function getClubInitials(name: string): string {
  const [first, second] = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!first) return 'RB';
  if (!second) {
    return [...first].slice(0, 2).join('').toUpperCase();
  }
  const firstChar = [...first][0] ?? '';
  const secondChar = [...second][0] ?? '';
  return `${firstChar}${secondChar}`.toUpperCase();
}

/** Serializes JSON-LD safely for inline <script type="application/ld+json">. */
export function escapeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
