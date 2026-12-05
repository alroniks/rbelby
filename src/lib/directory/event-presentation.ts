import type { Translator, UiKey } from '../../i18n/utils';
import type { BrevlyLocale, PublicEvent } from '../brevly';
import {
  INTL_LOCALE,
  MINSK_TIME_ZONE,
  MS_PER_DAY,
  formatMessage,
  getAcpSeasonForDate,
  getMinskTodayUtcMs,
  parseIsoDateUtc,
  selectPluralForm,
  stripTrailingDots,
} from '../format';
import type {
  BrevlyDirectoryEvent,
  DirectoryEvent,
  EventRowVariant,
  RegistrationWindowState,
  ResolvedEventState,
} from './types';

function isDirectoryEvent(
  event: PublicEvent | DirectoryEvent
): event is DirectoryEvent {
  return 'source' in event;
}

function formatRelativeDays(days: number, lang: BrevlyLocale): string {
  return new Intl.RelativeTimeFormat(INTL_LOCALE[lang], {
    numeric: 'auto',
  }).format(days, 'day');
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

/** Formats a UTC calendar date as a short day + month string without trailing dots. */
export function formatShortDayMonth(
  isoDate: string,
  lang: BrevlyLocale
): string {
  const date = parseIsoDateUtc(isoDate);
  if (!date) return isoDate;
  return stripTrailingDots(
    new Intl.DateTimeFormat(INTL_LOCALE[lang], {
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

/** Returns the localized calendar type tag (`BRM`, `Flèche`, `Fest`, or `Cycling`). */
export function getEventTypeTag(
  event: PublicEvent | DirectoryEvent,
  t: Translator
): string {
  const typeKey: UiKey =
    event.type === 'fleche'
      ? 'calendar.row.type_fleche'
      : event.type === 'fest'
        ? 'calendar.row.type_fest'
        : event.type === 'cycling'
          ? 'calendar.row.type_cycling'
          : 'calendar.row.type_brm';
  return t(typeKey);
}

/** Resolves status chip state and sublabel using `Europe/Minsk` date boundaries (Decision 05). */
export function resolveEventState(
  event: PublicEvent,
  now: Date,
  lang: BrevlyLocale,
  t: Translator,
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

/**
 * Returns the ACP season year for a merged directory event (Nov 1 of `year - 1`
 * through Oct 31 of `year`), preferring explicit `seasonYear` on External events.
 */
export function getEventAcpSeasonYear(ev: DirectoryEvent): number | undefined {
  if (ev.source === 'external') {
    return ev.seasonYear;
  }
  return getAcpSeasonForDate(ev.dateStart);
}
