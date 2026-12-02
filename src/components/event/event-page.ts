import {
  getEvent,
  listEventResults,
  listEventStartlist,
  type BrevlyLocale,
  type BrevlyResult,
  type DateWindow,
  type PublicEvent,
  type PublicFlecheTeamResult,
  type StartlistGroup,
  type Track,
} from '../../lib/brevly';

export type EventPageDataResult =
  | { kind: 'not_found' }
  | { kind: 'unavailable' }
  | {
      kind: 'ok';
      event: PublicEvent;
      startlist: BrevlyResult<StartlistGroup[]>;
      flecheTeams: PublicFlecheTeamResult[];
    };

export const INTL_LOCALE: Record<BrevlyLocale, string> = {
  ru: 'ru-BY',
  be: 'be-BY',
  en: 'en-US',
};

export const OG_LOCALE: Record<BrevlyLocale, string> = {
  ru: 'ru_BY',
  be: 'be_BY',
  en: 'en_US',
};

const MINSK_TIME_ZONE = 'Europe/Minsk';

/** Loads an event, its startlist, and Flèche teams (if applicable) from Brevly. */
export async function loadEventPage(
  id: string,
  locale: BrevlyLocale
): Promise<EventPageDataResult> {
  if (!/^\d+$/.test(id)) {
    return { kind: 'not_found' };
  }

  const [eventRes, startlistRes] = await Promise.all([
    getEvent({ id, locale }),
    listEventStartlist({ id }),
  ]);

  if (eventRes.status === 'not_found') {
    return { kind: 'not_found' };
  }
  if (eventRes.status === 'unavailable') {
    return { kind: 'unavailable' };
  }

  let flecheTeams: PublicFlecheTeamResult[] = [];
  if (eventRes.data.type === 'fleche') {
    const resultsRes = await listEventResults({ eventId: id, locale });
    if (resultsRes.status === 'ok') {
      flecheTeams = resultsRes.data.flecheTeams;
    }
  }

  return {
    kind: 'ok',
    event: eventRes.data,
    startlist: startlistRes,
    flecheTeams,
  };
}

/** Parses a `YYYY-MM-DD` calendar date at UTC noon so it never shifts across timezones. */
function parseCalendarDate(isoDate: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return undefined;
  const date = new Date(`${isoDate}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Formats a `YYYY-MM-DD` calendar date in the active locale without timezone drift. */
export function formatCalendarDate(
  isoDate: string,
  locale: BrevlyLocale,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }
): string {
  const parsed = parseCalendarDate(isoDate);
  if (!parsed) return isoDate;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    ...options,
    timeZone: 'UTC',
  }).format(parsed);
}

/**
 * Formats an event's date window per Design Decision 04:
 * fests show their full window (`dateStart – dateEnd`); brevets/Flèche show `dateStart` only.
 */
export function formatEventWindow(
  window: DateWindow,
  locale: BrevlyLocale,
  isFest: boolean,
  includeYear = false
): string {
  const yearOption: Intl.DateTimeFormatOptions = includeYear
    ? { year: 'numeric' }
    : {};

  if (!isFest || window.dateStart === window.dateEnd) {
    return formatCalendarDate(window.dateStart, locale, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      ...yearOption,
    });
  }

  const start = formatCalendarDate(window.dateStart, locale, {
    month: 'short',
    day: 'numeric',
  });
  const end = formatCalendarDate(window.dateEnd, locale, {
    month: 'short',
    day: 'numeric',
    ...yearOption,
  });
  return `${start} – ${end}`;
}

/** Formats an ISO instant in `Europe/Minsk` with 24-hour time (`Apr 16 · 23:59`). */
export function formatMinskDateTime(
  isoTimestamp: string,
  locale: BrevlyLocale,
  includeWeekday = false
): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;

  const datePart = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    ...(includeWeekday ? { weekday: 'short' } : {}),
    month: 'short',
    day: 'numeric',
    timeZone: MINSK_TIME_ZONE,
  }).format(date);

  const timePart = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: MINSK_TIME_ZONE,
  }).format(date);

  return `${datePart} · ${timePart}`;
}

/** Formats a short calendar date (`Apr 1`) for an ISO timestamp in `Europe/Minsk`. */
export function formatMinskShortDate(
  isoTimestamp: string,
  locale: BrevlyLocale
): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    month: 'short',
    day: 'numeric',
    timeZone: MINSK_TIME_ZONE,
  }).format(date);
}

export interface FestWindowProgress {
  state: 'upcoming' | 'open' | 'closed';
  totalDays: number;
  daysLeft: number;
  percent: number;
}

/** Computes fest window state, remaining days, and progress percentage in `Europe/Minsk`. */
export function computeFestWindowProgress(
  window: DateWindow,
  now: Date = new Date()
): FestWindowProgress {
  const start = parseCalendarDate(window.dateStart);
  const end = parseCalendarDate(window.dateEnd);
  if (!start || !end) {
    return { state: 'upcoming', totalDays: 0, daysLeft: 0, percent: 0 };
  }

  const todayIso = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: MINSK_TIME_ZONE,
  }).format(now);
  const today = parseCalendarDate(todayIso) ?? now;

  const dayMs = 86_400_000;
  const totalDays = Math.max(
    1,
    Math.round((end.getTime() - start.getTime()) / dayMs) + 1
  );

  if (today.getTime() < start.getTime()) {
    return { state: 'upcoming', totalDays, daysLeft: totalDays, percent: 0 };
  }

  if (today.getTime() > end.getTime()) {
    return { state: 'closed', totalDays, daysLeft: 0, percent: 100 };
  }

  const elapsedDays = Math.max(
    1,
    Math.round((today.getTime() - start.getTime()) / dayMs) + 1
  );
  const daysLeft = Math.max(
    0,
    Math.round((end.getTime() - today.getTime()) / dayMs) + 1
  );
  const percent = Math.min(
    100,
    Math.max(4, Math.round((elapsedDays / totalDays) * 100))
  );

  return { state: 'open', totalDays, daysLeft, percent };
}

/** Formats an ACP club code with region prefix (e.g. `"520001"` -> `"BY520001"`). */
export function formatClubCode(
  code?: string,
  regionCode = 'by'
): string | undefined {
  const trimmed = code?.trim();
  if (!trimmed) return undefined;
  if (/^[a-z]/i.test(trimmed)) return trimmed.toUpperCase();
  return `${regionCode.toUpperCase()}${trimmed}`;
}

/** Deduplicates track distances and joins them (e.g. `"200 / 300"` or `"200 / 300 km"`). */
export function formatDistancesSummary(
  tracks: Track[],
  unitKm?: string
): string | undefined {
  if (tracks.length === 0) return undefined;
  const unique = Array.from(
    new Set(tracks.map((track) => Math.round(track.distanceKm * 10) / 10))
  ).sort((a, b) => a - b);
  const joined = unique.join(' / ');
  return unitKm ? `${joined} ${unitKm}` : joined;
}

/** Formats a numeric value using locale-appropriate grouping. */
export function formatNumber(value: number, locale: BrevlyLocale): string {
  return new Intl.NumberFormat(INTL_LOCALE[locale]).format(value);
}

/** Selects the localized plural noun form via `Intl.PluralRules`. */
export function pluralizeCount(
  count: number,
  locale: BrevlyLocale,
  forms: { one: string; few: string; many: string }
): string {
  const rule = new Intl.PluralRules(locale).select(count);
  if (rule === 'one') return forms.one;
  if (rule === 'few') return forms.few;
  return forms.many;
}

/** Extracts up to 2 uppercase initials from a rider or club name. */
export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** Replaces `{key}` placeholders in localized copy templates. */
export function interpolate(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`
  );
}

/** Maps a Brevly event status to Schema.org `EventStatusType`. */
function mapSchemaEventStatus(status: string): string {
  if (status === 'cancelled') return 'https://schema.org/EventCancelled';
  if (status === 'postponed') return 'https://schema.org/EventPostponed';
  return 'https://schema.org/EventScheduled';
}

/** Builds Schema.org `SportsEvent` JSON-LD from Brevly event data. */
export function buildSportsEventJsonLd(params: {
  event: PublicEvent;
  canonicalUrl: string;
  clubUrl?: string;
}): Record<string, unknown> {
  const { event, canonicalUrl, clubUrl } = params;
  const clubName = event.clubInfo?.name || event.club;
  const startPlace = event.tracks[0]?.controls[0]?.name;

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    name: event.name,
    url: canonicalUrl,
    sport: 'Cycling',
    eventStatus: mapSchemaEventStatus(event.status),
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
  };

  if (event.window?.dateStart) {
    jsonLd.startDate = event.window.dateStart;
  }
  if (event.window?.dateEnd) {
    jsonLd.endDate = event.window.dateEnd;
  }
  if (event.description) {
    jsonLd.description = event.description;
  }
  if (event.coverImageUrl) {
    jsonLd.image = [event.coverImageUrl];
  }

  jsonLd.location = {
    '@type': 'Place',
    ...(startPlace ? { name: startPlace } : {}),
    address: {
      '@type': 'PostalAddress',
      addressCountry: event.regionCode.toUpperCase(),
    },
  };

  if (clubName) {
    jsonLd.organizer = {
      '@type': 'SportsOrganization',
      name: clubName,
      ...(clubUrl ? { url: clubUrl } : {}),
    };
  }

  return jsonLd;
}

export type RegistrationWindowState = 'before_open' | 'open' | 'closed';

/** Resolves whether registration has not opened yet, is open, or has passed `registrationClosesAt`. */
export function resolveRegistrationWindowState(
  event: Pick<PublicEvent, 'registrationOpensAt' | 'registrationClosesAt'>,
  nowMs: number = Date.now()
): RegistrationWindowState {
  const closesAtMs = event.registrationClosesAt
    ? Date.parse(event.registrationClosesAt)
    : Number.NaN;
  if (!Number.isNaN(closesAtMs) && closesAtMs <= nowMs) {
    return 'closed';
  }
  const opensAtMs = event.registrationOpensAt
    ? Date.parse(event.registrationOpensAt)
    : Number.NaN;
  if (!Number.isNaN(opensAtMs) && opensAtMs > nowMs) {
    return 'before_open';
  }
  return 'open';
}
