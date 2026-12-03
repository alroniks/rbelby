import { getEventDistances } from '../common/event-helpers';
import type { BrevlyLocale, PublicEvent } from '../../lib/brevly';
import type { DirectoryEvent } from '../../lib/directory/types';

export const LOCALE_TAG: Record<BrevlyLocale, string> = {
  ru: 'ru-RU',
  be: 'be-BY',
  en: 'en-US',
};

/** Parses a `YYYY-MM-DD` or ISO timestamp string into a UTC midnight `Date`. */
export function parseUtcDate(isoDate?: string): Date | undefined {
  if (!isoDate) return undefined;
  const datePart = isoDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return undefined;
  const parsed = new Date(`${datePart}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) ? parsed : undefined;
}

function stripTrailingDot(value: string): string {
  return value.replace(/\.+$/, '');
}

/** Formats a compact uppercase month + day label (e.g. `APR 17` or `17 АПР`). */
export function formatShortMonthDay(
  isoDate: string | undefined,
  lang: BrevlyLocale
): string {
  const date = parseUtcDate(isoDate);
  if (!date) return '—';
  const formatted = new Intl.DateTimeFormat(LOCALE_TAG[lang], {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
  return stripTrailingDot(formatted).toUpperCase();
}

export const NEXT_STARTS_FILTERS = [
  'all',
  '200',
  '300',
  '400',
  '600+',
  'fleche',
  'fest',
] as const;

export type NextStartsFilter = (typeof NEXT_STARTS_FILTERS)[number];

/** Parses `?filter=` from homepage search params into a canonical `NextStartsFilter`. */
export function parseNextStartsFilter(
  searchParams: URLSearchParams
): NextStartsFilter {
  const raw = searchParams.get('filter')?.trim().toLowerCase() ?? '';
  if (raw === '600') return '600+';
  if ((NEXT_STARTS_FILTERS as readonly string[]).includes(raw)) {
    return raw as NextStartsFilter;
  }
  return 'all';
}

/** Builds a localized homepage href preserving the `NextStarts` filter in the URL. */
export function buildNextStartsHref(
  pageHref: string,
  filter: NextStartsFilter,
  includeHash = true
): string {
  const hash = includeHash ? '#next-starts' : '';
  if (filter === 'all') {
    return `${pageHref}${hash}`;
  }
  const params = new URLSearchParams({ filter });
  return `${pageHref}?${params.toString()}${hash}`;
}

/** Computes quick-filter chip keys matching a Brevly or external `DirectoryEvent`. */
export function getEventFilterTags(
  event: PublicEvent | DirectoryEvent
): string[] {
  const tags = new Set<string>();
  if (event.type === 'fleche') {
    tags.add('fleche');
  } else if (event.type === 'fest') {
    tags.add('fest');
  }

  for (const km of getEventDistances(event)) {
    if (km >= 600) {
      tags.add('600+');
    } else if (km >= 400) {
      tags.add('400');
    } else if (km >= 300) {
      tags.add('300');
    } else {
      tags.add('200');
    }
  }

  return [...tags];
}

/** Extracts 2-letter uppercase initials for a club monogram badge. */
export function getClubInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'RB';
  if (words.length === 1) {
    return [...words[0]].slice(0, 2).join('').toUpperCase();
  }
  return ([...words[0]][0] + [...words[1]][0]).toUpperCase();
}

/** Formats a localized event count string using `Intl.PluralRules`. */
export function formatClubEventsCount(
  count: number,
  lang: BrevlyLocale,
  t: (key: string) => string
): string {
  const category = new Intl.PluralRules(LOCALE_TAG[lang]).select(count);
  const key =
    category === 'one'
      ? 'home.clubs.events_one'
      : category === 'few'
        ? 'home.clubs.events_few'
        : 'home.clubs.events_many';
  return t(key).replace('{count}', String(count));
}
