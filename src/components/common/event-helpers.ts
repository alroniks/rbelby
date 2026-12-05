import type { Translator, UiKey } from '../../i18n/utils';
import type { BrevlyLocale, PublicEvent } from '../../lib/brevly';
import {
  formatDateWindowRange,
  formatShortDayMonth,
  getEventDistances,
  getEventStartPlace,
  getEventTypeTag,
  isEventAcpSanctioned,
  isNonAcpBrevet,
  resolveEventState,
  toDirectoryEvent,
} from '../../lib/directory/event-presentation';
import type {
  DirectoryEvent,
  EventRowVariant,
  ResolvedEventState,
} from '../../lib/directory/types';
import {
  INTL_LOCALE,
  MS_PER_DAY,
  formatMessage,
  getMinskTodayUtcMs,
  parseIsoDateUtc,
  selectPluralForm,
  stripTrailingDots,
} from '../../lib/format';

export {
  formatDateWindowRange,
  formatMessage,
  formatShortDayMonth,
  getEventDistances,
  getEventStartPlace,
  getEventTypeTag,
  isEventAcpSanctioned,
  isNonAcpBrevet,
  parseIsoDateUtc,
  resolveEventState,
  selectPluralForm,
  toDirectoryEvent,
  type EventRowVariant,
  type ResolvedEventState,
};

export interface EventDateParts {
  day: string;
  month: string;
}

/** Formats an uppercase compact event date or window string (e.g. `SAT, JUL 15, 2027`). */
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
    new Intl.DateTimeFormat(INTL_LOCALE[lang], {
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
  if (!isEventAcpSanctioned(dirEvent) && dirEvent.source === 'external') {
    return undefined;
  }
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

/** Formats uppercase numeric day and short month parts for an EventRow date badge. */
export function formatEventStartParts(
  dateStart: string | undefined,
  lang: BrevlyLocale
): EventDateParts {
  const date = parseIsoDateUtc(dateStart);
  if (!date) {
    return { day: '—', month: '' };
  }
  const tag = INTL_LOCALE[lang];
  const month = stripTrailingDots(
    new Intl.DateTimeFormat(tag, {
      month: 'short',
      timeZone: 'UTC',
    }).format(date)
  ).toUpperCase();
  return {
    day: String(date.getUTCDate()),
    month,
  };
}

function isDirectoryEvent(
  event: PublicEvent | DirectoryEvent
): event is DirectoryEvent {
  return 'source' in event;
}

/** Formats single or min–max track elevation in metres when available. */
export function getEventElevationLabel(
  event: PublicEvent | DirectoryEvent,
  lang: BrevlyLocale,
  t: Translator
): string | undefined {
  if (isDirectoryEvent(event)) {
    if (event.source === 'brevly') {
      return getEventElevationLabel(event.event, lang, t);
    }
    if (typeof event.elevationM !== 'number' || event.elevationM <= 0) {
      return undefined;
    }
    const fmt = new Intl.NumberFormat(INTL_LOCALE[lang]);
    return formatMessage(t('calendar.row.elevation'), {
      m: fmt.format(event.elevationM),
    });
  }
  const elevations = event.tracks
    .map((track) => track.elevationM)
    .filter((m): m is number => typeof m === 'number' && m > 0);
  if (elevations.length === 0) return undefined;
  const fmt = new Intl.NumberFormat(INTL_LOCALE[lang]);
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
    t: Translator;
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

  const typeKey: UiKey =
    dirEvent.type === 'fleche'
      ? 'home.event.type.fleche'
      : dirEvent.type === 'fest'
        ? 'home.event.type.fest'
        : dirEvent.type === 'cycling'
          ? 'home.event.type.cycling'
          : isEventAcpSanctioned(dirEvent)
            ? 'home.event.type.brevet'
            : 'home.event.type.non_acp_brevet';
  const middle =
    dirEvent.type === 'fleche' ? t('home.event.fleche_teams') : startPlace;

  return [clubName, middle, t(typeKey)].filter((part): part is string =>
    Boolean(part)
  );
}

function formatDaysUnit(days: number, lang: BrevlyLocale): string {
  return new Intl.NumberFormat(INTL_LOCALE[lang], {
    style: 'unit',
    unit: 'day',
    unitDisplay: 'long',
  }).format(days);
}

/** Computes progress bar percentage and window label for a fest using `Europe/Minsk` days. */
export function resolveFestProgress(
  event: PublicEvent | DirectoryEvent,
  now: Date,
  lang: BrevlyLocale,
  t: Translator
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
