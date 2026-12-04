import type { BrevlyLocale, PublicEvent } from '../../lib/brevly';
import type {
  BrevlyDirectoryEvent,
  DirectoryEvent,
} from '../../lib/directory/types';
import type { StatusChipState } from './StatusChip.astro';
import {
  formatMinskShortDate,
  resolveRegistrationWindowState,
} from '../event/event-page';

export type EventRowVariant = 'calendar' | 'club' | 'home';

export interface EventDateParts {
  weekday: string;
  day: string;
  month: string;
}

export interface ResolvedEventState {
  status?: StatusChipState;
  subLabel?: string;
}

export const LOCALE_TAGS: Record<BrevlyLocale, string> = {
  ru: 'ru-RU',
  be: 'be-BY',
  en: 'en-US',
};

const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/;
const MS_PER_DAY = 86_400_000;
const MINSK_TIME_ZONE = 'Europe/Minsk';

/** Replaces `{key}` placeholders in localized message templates. */
export function formatMessage(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`
  );
}

/** Selects the locale-appropriate plural form using `Intl.PluralRules`. */
export function selectPluralForm(
  lang: BrevlyLocale,
  count: number,
  forms: { one: string; few: string; many: string; other: string }
): string {
  const category = new Intl.PluralRules(LOCALE_TAGS[lang]).select(count);
  if (category === 'one') return forms.one;
  if (category === 'few') return forms.few;
  if (category === 'many') return forms.many;
  return forms.other;
}

/** Parses a `YYYY-MM-DD` string (or ISO timestamp date prefix) into a strict UTC midnight `Date`. */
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

function getMinskIsoDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: MINSK_TIME_ZONE,
  }).format(now);
}

function getMinskTodayUtcMs(now: Date): number {
  return (
    parseIsoDateUtc(getMinskIsoDate(now))?.getTime() ??
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

function stripTrailingDots(value: string): string {
  return value.replace(/\.+$/, '');
}

/** Formats a UTC calendar date as a short day + month string without trailing dots. */
export function formatShortDayMonth(
  isoDate: string,
  lang: BrevlyLocale
): string {
  const date = parseIsoDateUtc(isoDate);
  if (!date) return isoDate;
  return stripTrailingDots(
    new Intl.DateTimeFormat(LOCALE_TAGS[lang], {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(date)
  );
}

/** Formats a mixed-case inclusive date range (`Jun 1 – Aug 31`), or a single date when equal. */
export function formatDateWindowRange(
  dateStart: string,
  dateEnd: string,
  lang: BrevlyLocale
): string {
  const startLabel = formatShortDayMonth(dateStart, lang);
  if (dateStart === dateEnd) return startLabel;
  const endLabel = formatShortDayMonth(dateEnd, lang);
  return `${startLabel} – ${endLabel}`;
}

/** Formats an uppercase inclusive date window for FestTile (`SEP 1 – NOV 30`). */
export function formatFestWindow(
  dateStart: string | undefined,
  dateEnd: string | undefined,
  lang: BrevlyLocale
): string {
  const start = parseIsoDateUtc(dateStart);
  if (!start || !dateStart) return '—';
  const startLabel = formatShortDayMonth(dateStart, lang).toUpperCase();
  const end = parseIsoDateUtc(dateEnd);
  if (!end || !dateEnd || dateStart === dateEnd) return startLabel;
  const endLabel = formatShortDayMonth(dateEnd, lang).toUpperCase();
  return `${startLabel} – ${endLabel}`;
}

/** Formats a compact uppercase card date or window (`SAT, JUL 15, 2027` or `JUN 1 – AUG 31, 2027`). */
export function formatEventCardDate(
  event: PublicEvent | DirectoryEvent,
  lang: BrevlyLocale
): string {
  const dirEvent = toDirectoryEvent(event);
  if (
    dirEvent.type === 'fest' &&
    dirEvent.dateStart &&
    dirEvent.dateEnd &&
    dirEvent.dateEnd !== dirEvent.dateStart
  ) {
    const end = parseIsoDateUtc(dirEvent.dateEnd);
    const base = formatFestWindow(dirEvent.dateStart, dirEvent.dateEnd, lang);
    return end ? `${base}, ${end.getUTCFullYear()}` : base;
  }
  const start = parseIsoDateUtc(dirEvent.dateStart);
  if (!start) return '—';
  return stripTrailingDots(
    new Intl.DateTimeFormat(LOCALE_TAGS[lang], {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(start)
  ).toUpperCase();
}

const FALLBACK_EVENT_COVERS = [
  '/images/rbelby/ride-1781078308293.jpg',
  '/images/rbelby/ride-1781076417211.jpg',
  '/images/rbelby/ride-1781078310416.jpg',
  '/images/rbelby/ride-1781078327069.jpg',
  '/images/rbelby/ride-1778454744307.jpg',
] as const;

/** Resolves an event cover image URL with deterministic photography fallbacks. */
export function resolveEventCoverImage(
  event: PublicEvent | DirectoryEvent
): string {
  const dirEvent = toDirectoryEvent(event);
  if (dirEvent.source === 'brevly' && dirEvent.event.coverImageUrl) {
    return dirEvent.event.coverImageUrl;
  }
  let hash = 0;
  for (let i = 0; i < dirEvent.key.length; i++) {
    hash = (hash * 31 + dirEvent.key.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_EVENT_COVERS[hash % FALLBACK_EVENT_COVERS.length];
}

/** Resolves ACP time limit in hours from the finish control offset or nominal distance. */
export function resolveAcpTimeLimitHours(
  event: PublicEvent | DirectoryEvent
): number | undefined {
  const dirEvent = toDirectoryEvent(event);
  if (dirEvent.type === 'fleche') return 24;
  if (dirEvent.source === 'brevly') {
    const controls = dirEvent.event.tracks[0]?.controls ?? [];
    const last = controls[controls.length - 1];
    const match = /^\+?(\d{1,3}):(\d{2})$/.exec(
      last?.closeTimeOffset?.trim() ?? ''
    );
    if (match) {
      const hours = Number(match[1]) + Number(match[2]) / 60;
      if (hours > 0) return Math.round(hours * 10) / 10;
    }
  }
  const dist = dirEvent.distancesKm[0];
  if (!dist) return undefined;
  if (dist >= 1200) return 90;
  if (dist >= 1000) return 75;
  if (dist >= 600) return 40;
  if (dist >= 400) return 27;
  if (dist >= 300) return 20;
  if (dist >= 200) return 13.5;
  return undefined;
}

/** Formats uppercase weekday, numeric day, and short month parts for an EventRow date badge. */
export function formatEventStartParts(
  dateStart: string | undefined,
  lang: BrevlyLocale
): EventDateParts {
  const date = parseIsoDateUtc(dateStart);
  if (!date) {
    return { weekday: '', day: '—', month: '' };
  }
  const tag = LOCALE_TAGS[lang];
  const weekday = stripTrailingDots(
    new Intl.DateTimeFormat(tag, {
      weekday: 'short',
      timeZone: 'UTC',
    }).format(date)
  ).toUpperCase();
  const month = stripTrailingDots(
    new Intl.DateTimeFormat(tag, {
      month: 'short',
      timeZone: 'UTC',
    }).format(date)
  ).toUpperCase();
  return {
    weekday,
    day: String(date.getUTCDate()),
    month,
  };
}

function isDirectoryEvent(
  event: PublicEvent | DirectoryEvent
): event is DirectoryEvent {
  return 'source' in event;
}

/** Normalizes a `PublicEvent` into a `BrevlyDirectoryEvent`, or returns a `DirectoryEvent` unchanged. */
export function toDirectoryEvent(
  event: PublicEvent | DirectoryEvent
): DirectoryEvent {
  if (isDirectoryEvent(event)) return event;
  const type =
    event.type === 'fest' || event.type === 'fleche' || event.type === 'brevet'
      ? event.type
      : 'brevet';
  const dateStart = event.window?.dateStart ?? '';
  const dateEnd = event.window?.dateEnd || dateStart;
  const clubName = event.clubInfo?.name || event.club || undefined;
  const clubAcpCode = event.clubInfo?.code?.trim() || undefined;
  const result: BrevlyDirectoryEvent = {
    source: 'brevly',
    key: `event-${event.id}`,
    id: event.id,
    name: event.name,
    type,
    dateStart,
    dateEnd,
    distancesKm: getEventDistances(event),
    ...(clubName ? { clubName } : {}),
    ...(clubAcpCode ? { clubAcpCode } : {}),
    event,
  };
  return result;
}

/** Returns sorted unique rounded track distances in kilometres (> 0). */
export function getEventDistances(
  event: PublicEvent | DirectoryEvent
): number[] {
  if (isDirectoryEvent(event)) {
    return event.distancesKm;
  }
  const unique = new Set<number>();
  for (const track of event.tracks) {
    const km = Math.round(track.distanceKm);
    if (km > 0) unique.add(km);
  }
  return [...unique].sort((a, b) => a - b);
}

/** Extracts the start place from an external event or the first 0 km control, stripping `(старт)` / `(start)`. */
export function getEventStartPlace(
  event: PublicEvent | DirectoryEvent
): string | undefined {
  if (isDirectoryEvent(event)) {
    if (event.source === 'external') {
      return event.startPlace?.trim() || undefined;
    }
    return getEventStartPlace(event.event);
  }
  const firstControl = event.tracks[0]?.controls[0];
  if (!firstControl || firstControl.distanceKm !== 0) return undefined;
  const cleaned = firstControl.name
    .replace(/\s*\((?:старт|start)\)\s*$/i, '')
    .trim();
  if (!cleaned || /команд/i.test(cleaned)) return undefined;
  return cleaned;
}

/** Returns the localized calendar type tag (`BRM`, `Flèche`, or `Fest`). */
export function getEventTypeTag(
  event: PublicEvent | DirectoryEvent,
  t: (key: string) => string
): string {
  if (event.type === 'fleche') return t('calendar.row.type_fleche');
  if (event.type === 'fest') return t('calendar.row.type_fest');
  if (event.type === 'cycling') return t('calendar.row.type_cycling');
  return t('calendar.row.type_brm');
}

/** Formats single or min–max track elevation in metres when available. */
export function getEventElevationLabel(
  event: PublicEvent | DirectoryEvent,
  lang: BrevlyLocale,
  t: (key: string) => string
): string | undefined {
  if (isDirectoryEvent(event)) {
    if (event.source === 'brevly') {
      return getEventElevationLabel(event.event, lang, t);
    }
    if (typeof event.elevationM !== 'number' || event.elevationM <= 0) {
      return undefined;
    }
    const fmt = new Intl.NumberFormat(LOCALE_TAGS[lang]);
    return formatMessage(t('calendar.row.elevation'), {
      m: fmt.format(event.elevationM),
    });
  }
  const elevations = event.tracks
    .map((track) => track.elevationM)
    .filter((m): m is number => typeof m === 'number' && m > 0);
  if (elevations.length === 0) return undefined;
  const fmt = new Intl.NumberFormat(LOCALE_TAGS[lang]);
  const min = Math.min(...elevations);
  const max = Math.max(...elevations);
  const value =
    min === max ? fmt.format(min) : `${fmt.format(min)}–${fmt.format(max)}`;
  return formatMessage(t('calendar.row.elevation'), { m: value });
}

/** Builds ordered metadata segments for EventRow according to caller context. */
export function buildEventRowMeta(
  event: PublicEvent | DirectoryEvent,
  options: {
    lang: BrevlyLocale;
    t: (key: string) => string;
    variant?: EventRowVariant;
    showClub?: boolean;
  }
): string[] {
  const { lang, t, variant = 'home' } = options;
  const dirEvent = toDirectoryEvent(event);
  const includeClub = options.showClub ?? variant !== 'club';
  const clubName = includeClub ? dirEvent.clubName : undefined;
  const startPlace = getEventStartPlace(dirEvent);

  if (variant === 'calendar') {
    return [clubName, startPlace, getEventTypeTag(dirEvent, t)].filter(
      (part): part is string => Boolean(part)
    );
  }

  if (variant === 'club') {
    const typeLabel =
      dirEvent.type === 'fest'
        ? t('clubs.event.type.fest')
        : dirEvent.type === 'fleche'
          ? t('clubs.event.type.fleche')
          : dirEvent.type === 'cycling'
            ? t('calendar.row.type_cycling')
            : t('clubs.event.type.brevet');

    if (dirEvent.type === 'fest' && dirEvent.dateStart && dirEvent.dateEnd) {
      const windowText = formatMessage(t('clubs.event.window'), {
        start: formatShortDayMonth(dirEvent.dateStart, lang),
        end: formatShortDayMonth(dirEvent.dateEnd, lang),
      });
      return [clubName, typeLabel, windowText].filter((part): part is string =>
        Boolean(part)
      );
    }

    const multiDayRange =
      dirEvent.dateStart &&
      dirEvent.dateEnd &&
      dirEvent.dateStart !== dirEvent.dateEnd
        ? formatDateWindowRange(dirEvent.dateStart, dirEvent.dateEnd, lang)
        : undefined;

    return [clubName, startPlace, typeLabel, multiDayRange].filter(
      (part): part is string => Boolean(part)
    );
  }

  const typeKey =
    dirEvent.type === 'fleche'
      ? 'home.event.type.fleche'
      : dirEvent.type === 'fest'
        ? 'home.event.type.fest'
        : dirEvent.type === 'cycling'
          ? 'home.event.type.cycling'
          : 'home.event.type.brevet';
  const middle =
    dirEvent.type === 'fleche' ? t('home.event.fleche_teams') : startPlace;

  return [clubName, middle, t(typeKey)].filter((part): part is string =>
    Boolean(part)
  );
}

function formatDaysUnit(days: number, lang: BrevlyLocale): string {
  return new Intl.NumberFormat(LOCALE_TAGS[lang], {
    style: 'unit',
    unit: 'day',
    unitDisplay: 'long',
  }).format(days);
}

function formatRelativeDays(days: number, lang: BrevlyLocale): string {
  return new Intl.RelativeTimeFormat(LOCALE_TAGS[lang], {
    numeric: 'auto',
  }).format(days, 'day');
}

/** Resolves status chip state and sublabel using `Europe/Minsk` date boundaries (Decision 05). */
export function resolveEventState(
  event: PublicEvent,
  now: Date,
  lang: BrevlyLocale,
  t: (key: string) => string,
  options?: { variant?: EventRowVariant }
): ResolvedEventState {
  if (event.status === 'cancelled') {
    return { status: 'cancelled' };
  }
  if (event.status === 'postponed') {
    return { status: 'postponed' };
  }
  if (event.status === 'live') {
    const subLabel =
      options?.variant === 'club' &&
      event.registrationCount !== undefined &&
      event.registrationCount > 0
        ? formatMessage(t('clubs.event.registered'), {
            count: event.registrationCount,
          })
        : t('calendar.row.happening_now');
    return { status: 'live', subLabel };
  }
  if (event.status === 'finished') {
    const finishers = event.resultsSummary?.finishersCount ?? 0;
    const subLabel =
      event.resultsSummary?.published && finishers > 0
        ? formatMessage(
            selectPluralForm(lang, finishers, {
              one: t('calendar.row.finishers_one'),
              few: t('calendar.row.finishers_few'),
              many: t('calendar.row.finishers_many'),
              other: t('calendar.row.finishers_other'),
            }),
            { count: finishers }
          )
        : undefined;
    return { status: 'finished', subLabel };
  }

  const regState = resolveRegistrationWindowState(event, now.getTime());
  if (regState === 'before_open' && event.registrationOpensAt) {
    return {
      status: 'soon',
      subLabel: formatMessage(t('calendar.row.opens_date'), {
        date: stripTrailingDots(
          formatMinskShortDate(event.registrationOpensAt, lang)
        ),
      }),
    };
  }

  const startDate = event.window?.dateStart
    ? parseIsoDateUtc(event.window.dateStart)
    : undefined;
  const todayUtc = getMinskTodayUtcMs(now);
  const countdownSubLabel =
    startDate && startDate.getTime() >= todayUtc
      ? formatRelativeDays(
          Math.round((startDate.getTime() - todayUtc) / MS_PER_DAY),
          lang
        )
      : undefined;

  const subLabel =
    options?.variant === 'club' &&
    event.registrationCount !== undefined &&
    event.registrationCount > 0
      ? formatMessage(t('clubs.event.registered'), {
          count: event.registrationCount,
        })
      : countdownSubLabel;

  if (regState === 'closed') {
    return { subLabel };
  }

  return { status: 'open', subLabel };
}

/** Computes progress bar percentage and window label for a fest using `Europe/Minsk` days. */
export function resolveFestProgress(
  event: PublicEvent | DirectoryEvent,
  now: Date,
  lang: BrevlyLocale,
  t: (key: string) => string
): { progressPct: number; label: string } {
  const rawDateStart = isDirectoryEvent(event)
    ? event.dateStart || undefined
    : event.window?.dateStart;
  const rawDateEnd = isDirectoryEvent(event)
    ? event.dateEnd || rawDateStart
    : event.window?.dateEnd;

  const startDate = rawDateStart ? parseIsoDateUtc(rawDateStart) : undefined;
  const endDate = rawDateEnd ? parseIsoDateUtc(rawDateEnd) : startDate;
  if (!startDate || !endDate || !rawDateStart) {
    return { progressPct: 0, label: '' };
  }

  const todayMs = getMinskTodayUtcMs(now);
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();

  if (todayMs < startMs) {
    return {
      progressPct: 0,
      label: formatMessage(t('calendar.fest.opens_date'), {
        date: formatShortDayMonth(rawDateStart, lang),
      }),
    };
  }

  if (todayMs > endMs) {
    return {
      progressPct: 100,
      label: t('calendar.fest.window_closed'),
    };
  }

  const totalDays = Math.max(1, Math.round((endMs - startMs) / MS_PER_DAY) + 1);
  const elapsedDays = Math.max(
    1,
    Math.round((todayMs - startMs) / MS_PER_DAY) + 1
  );
  const daysLeft = Math.max(1, Math.round((endMs - todayMs) / MS_PER_DAY) + 1);
  const progressPct = Math.min(
    100,
    Math.max(8, Math.round((elapsedDays / totalDays) * 100))
  );

  return {
    progressPct,
    label: formatMessage(t('calendar.fest.days_left'), {
      days: formatDaysUnit(daysLeft, lang),
    }),
  };
}
