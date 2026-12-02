import type { StatusChipState } from '../common/StatusChip.astro';
import {
  formatMinskShortDate,
  resolveRegistrationWindowState,
} from '../event/event-page';
import type { BrevlyLocale, PublicEvent } from '../../lib/brevly';

const MS_PER_DAY = 86_400_000;
const MINSK_TIME_ZONE = 'Europe/Minsk';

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

function getMinskTodayUtcMidnight(now: Date): number {
  const minskIso = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: MINSK_TIME_ZONE,
  }).format(now);
  return (
    parseUtcDate(minskIso)?.getTime() ??
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

/** Formats an ISO date into uppercase weekday, numeric day, and short month. */
export function formatDateBadge(
  isoDate: string | undefined,
  lang: BrevlyLocale
): { weekday: string; day: string; month: string } {
  const date = parseUtcDate(isoDate);
  if (!date) {
    return { weekday: '—', day: '—', month: '—' };
  }
  const tag = LOCALE_TAG[lang];
  const weekday = stripTrailingDot(
    new Intl.DateTimeFormat(tag, {
      weekday: 'short',
      timeZone: 'UTC',
    }).format(date)
  ).toUpperCase();
  const day = String(date.getUTCDate());
  const month = stripTrailingDot(
    new Intl.DateTimeFormat(tag, {
      month: 'short',
      timeZone: 'UTC',
    }).format(date)
  ).toUpperCase();

  return { weekday, day, month };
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

/** Formats an inclusive date window (e.g. `MAY 1 – MAY 9`). */
export function formatDateWindow(
  start: string | undefined,
  end: string | undefined,
  lang: BrevlyLocale
): string {
  const startLabel = formatShortMonthDay(start, lang);
  const endLabel = formatShortMonthDay(end, lang);
  if (!end || start === end) return startLabel;
  return `${startLabel} – ${endLabel}`;
}

/** Returns sorted unique rounded distances in km across an event's tracks. */
export function getUniqueDistances(event: PublicEvent): number[] {
  const unique = new Set<number>();
  for (const track of event.tracks) {
    const km = Math.round(track.distanceKm);
    if (km > 0) unique.add(km);
  }
  return [...unique].sort((a, b) => a - b);
}

/** Maps a Brevly `PublicEvent` status + registration window to a StatusChip state and sublabel. */
export function resolveEventState(
  event: PublicEvent,
  lang: BrevlyLocale,
  t: (key: string) => string,
  now: Date = new Date()
): { status?: StatusChipState; sublabel?: string } {
  switch (event.status) {
    case 'live':
      return { status: 'live' };
    case 'cancelled':
      return { status: 'cancelled' };
    case 'postponed':
      return { status: 'postponed' };
    case 'finished':
      return { status: 'finished' };
    default:
      break;
  }

  const regState = resolveRegistrationWindowState(event, now.getTime());
  if (regState === 'before_open' && event.registrationOpensAt) {
    return {
      status: 'soon',
      sublabel: t('home.event.opens_on').replace(
        '{date}',
        stripTrailingDot(
          formatMinskShortDate(event.registrationOpensAt, lang)
        ).toUpperCase()
      ),
    };
  }

  const startDate = parseUtcDate(event.window?.dateStart);
  let sublabel: string | undefined;
  if (startDate) {
    const daysUntil = Math.round(
      (startDate.getTime() - getMinskTodayUtcMidnight(now)) / MS_PER_DAY
    );
    if (daysUntil === 0) {
      sublabel = t('home.event.today');
    } else if (daysUntil === 1) {
      sublabel = t('home.event.tomorrow');
    } else if (daysUntil > 1) {
      sublabel = t('home.event.in_days').replace('{count}', String(daysUntil));
    }
  }

  if (regState === 'closed') {
    return { sublabel };
  }

  return { status: 'open', sublabel };
}

/** Computes progress bar percentage and remaining-days copy for a fest window. */
export function resolveFestProgress(
  event: PublicEvent,
  t: (key: string) => string,
  now: Date = new Date()
): { percent: number; label: string } {
  const startDate = parseUtcDate(event.window?.dateStart);
  const endDate = parseUtcDate(event.window?.dateEnd);
  if (!startDate || !endDate) {
    return { percent: 0, label: t('home.fests.ride_any_day') };
  }

  const todayMs = getMinskTodayUtcMidnight(now);
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();

  if (todayMs < startMs) {
    const daysUntil = Math.max(1, Math.round((startMs - todayMs) / MS_PER_DAY));
    return {
      percent: 0,
      label: t('home.fests.opens_in').replace('{count}', String(daysUntil)),
    };
  }

  if (todayMs > endMs) {
    return { percent: 100, label: t('home.fests.ride_any_day') };
  }

  const totalDays = Math.max(1, Math.round((endMs - startMs) / MS_PER_DAY) + 1);
  const elapsedDays = Math.round((todayMs - startMs) / MS_PER_DAY) + 1;
  const remainingDays = Math.max(
    1,
    Math.round((endMs - todayMs) / MS_PER_DAY) + 1
  );
  const percent = Math.min(
    100,
    Math.max(4, Math.round((elapsedDays / totalDays) * 100))
  );

  return {
    percent,
    label: t('home.fests.days_left').replace('{count}', String(remainingDays)),
  };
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

/** Computes quick-filter chip keys matching a Brevly `PublicEvent`. */
export function getEventFilterTags(event: PublicEvent): string[] {
  const tags = new Set<string>();
  if (event.type === 'fleche') {
    tags.add('fleche');
  } else if (event.type === 'fest') {
    tags.add('fest');
  }

  for (const km of getUniqueDistances(event)) {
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
