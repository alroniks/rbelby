import type {
  BrevlyLocale,
  ListEventsParams,
  PublicEvent,
} from '../../lib/brevly';
import type {
  BrevlyDirectoryEvent,
  DirectoryEvent,
} from '../../lib/directory/types';
import { mapSchemaEventStatus } from '../../lib/seo';
import {
  LOCALE_TAGS,
  formatEventStartParts,
  formatFestWindow,
  formatMessage,
  formatShortDayMonth,
  getEventDistances,
  getEventElevationLabel,
  getEventStartPlace,
  getEventTypeTag,
  parseIsoDateUtc,
  resolveEventState,
  resolveFestProgress,
  selectPluralForm,
  toDirectoryEvent,
  type EventDateParts,
  type ResolvedEventState,
} from '../common/event-helpers';

export {
  formatEventStartParts,
  formatFestWindow,
  formatMessage,
  formatShortDayMonth,
  getEventDistances,
  getEventElevationLabel,
  getEventStartPlace,
  getEventTypeTag,
  parseIsoDateUtc,
  resolveEventState,
  resolveFestProgress,
  selectPluralForm,
  type EventDateParts,
  type ResolvedEventState,
};

export const DISTANCE_BANDS = ['200', '300', '400', '600', '1000'] as const;
export type DistanceBand = (typeof DISTANCE_BANDS)[number];

export const EVENT_TYPES = ['brevet', 'fest', 'fleche'] as const;
export type EventTypeFilter = (typeof EVENT_TYPES)[number];

export interface CalendarFilters {
  month?: string;
  distance?: DistanceBand;
  type?: EventTypeFilter;
  weekends?: boolean;
  open?: boolean;
}

export interface MonthGroup<
  T extends PublicEvent | DirectoryEvent = DirectoryEvent,
> {
  monthKey: string;
  events: T[];
  rides: T[];
  fests: T[];
}

export type OverviewDayKind = 'weekday' | 'weekend' | 'brevet' | 'fest';

export type YearOverviewDayTarget =
  | { kind: 'internal'; id: string }
  | { kind: 'anchor'; anchorId: string; startMonthKey: string };

export interface YearOverviewDayCell {
  day: number;
  isoDate: string;
  kind: OverviewDayKind;
  isRangeStart: boolean;
  isRangeEnd: boolean;
  titles: string[];
  firstEventId?: string;
  firstEventTarget?: YearOverviewDayTarget;
}

export interface YearOverviewMonth {
  monthKey: string;
  shortLabel: string;
  weekdayLabels: string[];
  leadingBlanks: number;
  days: YearOverviewDayCell[];
  eventCount: number;
}

const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MS_PER_DAY = 86_400_000;
const MINSK_TIME_ZONE = 'Europe/Minsk';

function getMinskIsoDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: MINSK_TIME_ZONE,
  }).format(now);
}

export function parseCalendarFilters(
  searchParams: URLSearchParams
): CalendarFilters {
  const rawMonth = searchParams.get('month')?.trim() ?? '';
  const rawDistance = searchParams.get('distance')?.trim() ?? '';
  const rawType = searchParams.get('type')?.trim().toLowerCase() ?? '';
  const rawWeekends = searchParams.get('weekends')?.trim() ?? '';
  const rawOpen = searchParams.get('open')?.trim() ?? '';

  const filters: CalendarFilters = {};
  if (MONTH_KEY_RE.test(rawMonth)) {
    filters.month = rawMonth;
  }
  if ((DISTANCE_BANDS as readonly string[]).includes(rawDistance)) {
    filters.distance = rawDistance as DistanceBand;
  }
  if ((EVENT_TYPES as readonly string[]).includes(rawType)) {
    filters.type = rawType as EventTypeFilter;
  }
  if (rawWeekends === '1') {
    filters.weekends = true;
  }
  if (rawOpen === '1') {
    filters.open = true;
  }
  return filters;
}

export function hasActiveFilters(filters: CalendarFilters): boolean {
  return Boolean(
    filters.month ||
    filters.distance ||
    filters.type ||
    filters.weekends ||
    filters.open
  );
}

export function distanceBandToRange(band: DistanceBand): {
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
    case '1000':
      return { minDistanceKm: 1000 };
  }
}

export function filtersToListEventsParams(
  filters: CalendarFilters,
  locale: BrevlyLocale
): ListEventsParams {
  const range = filters.distance
    ? distanceBandToRange(filters.distance)
    : undefined;
  return {
    ...(filters.month ? { month: filters.month } : {}),
    ...(filters.type ? { type: filters.type } : {}),
    ...(range ? range : {}),
    locale,
  };
}

export function buildCalendarHref(
  calendarPath: string,
  filters: CalendarFilters
): string {
  const params = new URLSearchParams();
  if (filters.month) params.set('month', filters.month);
  if (filters.distance) params.set('distance', filters.distance);
  if (filters.type) params.set('type', filters.type);
  if (filters.weekends) params.set('weekends', '1');
  if (filters.open) params.set('open', '1');
  const qs = params.toString();
  return qs ? `${calendarPath}?${qs}` : calendarPath;
}

function isUtcWeekendDay(utcDay: number): boolean {
  return utcDay === 0 || utcDay === 6;
}

export function isWeekendEvent(event: PublicEvent): boolean {
  if (!event.window?.dateStart) return false;
  const start = parseIsoDateUtc(event.window.dateStart);
  if (!start) return false;
  if (event.type !== 'fest') {
    return isUtcWeekendDay(start.getUTCDay());
  }
  const end = event.window.dateEnd
    ? parseIsoDateUtc(event.window.dateEnd)
    : start;
  if (!end || end.getTime() < start.getTime()) {
    return isUtcWeekendDay(start.getUTCDay());
  }
  const spanDays = Math.min(
    7,
    Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1
  );
  const startDay = start.getUTCDay();
  for (let i = 0; i < spanDays; i++) {
    if (isUtcWeekendDay((startDay + i) % 7)) {
      return true;
    }
  }
  return false;
}

export function filterCalendarEvents(
  events: PublicEvent[],
  filters: Pick<CalendarFilters, 'weekends' | 'open'>,
  now: Date,
  lang: BrevlyLocale,
  t: (key: string) => string
): PublicEvent[] {
  if (!filters.weekends && !filters.open) {
    return events;
  }
  return events.filter((ev) => {
    if (filters.weekends && !isWeekendEvent(ev)) {
      return false;
    }
    if (filters.open && resolveEventState(ev, now, lang, t).status !== 'open') {
      return false;
    }
    return true;
  });
}

export function getDefaultSeasonYear(now: Date = new Date()): number {
  const minskIso = getMinskIsoDate(now);
  const parsedYear = Number.parseInt(minskIso.slice(0, 4), 10);
  const parsedMonth = Number.parseInt(minskIso.slice(5, 7), 10);
  const year = Number.isFinite(parsedYear) ? parsedYear : now.getUTCFullYear();
  const month = Number.isFinite(parsedMonth)
    ? parsedMonth
    : now.getUTCMonth() + 1;
  // ACP season runs Nov 1 (year-1) – Oct 31 (year); Nov–Dec belong to next season.
  return month >= 11 ? year + 1 : year;
}

export function getAcpSeasonMonths(seasonYear: number): string[] {
  const prevYear = seasonYear - 1;
  return [
    `${prevYear}-11`,
    `${prevYear}-12`,
    `${seasonYear}-01`,
    `${seasonYear}-02`,
    `${seasonYear}-03`,
    `${seasonYear}-04`,
    `${seasonYear}-05`,
    `${seasonYear}-06`,
    `${seasonYear}-07`,
    `${seasonYear}-08`,
    `${seasonYear}-09`,
    `${seasonYear}-10`,
  ];
}

function parseMonthKeyUtc(monthKey: string): Date | undefined {
  if (!MONTH_KEY_RE.test(monthKey)) return undefined;
  const [yearStr, monthStr] = monthKey.split('-');
  return new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, 1));
}

function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatMonthYearLong(
  monthKey: string,
  lang: BrevlyLocale
): string {
  const date = parseMonthKeyUtc(monthKey);
  if (!date) return monthKey;
  const month = new Intl.DateTimeFormat(LOCALE_TAGS[lang], {
    month: 'long',
    timeZone: 'UTC',
  }).format(date);
  return `${capitalize(month)} ${date.getUTCFullYear()}`;
}

export function formatMonthYearShort(
  monthKey: string,
  lang: BrevlyLocale
): string {
  const date = parseMonthKeyUtc(monthKey);
  if (!date) return monthKey;
  const month = new Intl.DateTimeFormat(LOCALE_TAGS[lang], {
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
  return `${capitalize(month.replace(/\.$/, ''))} ${date.getUTCFullYear()}`;
}

export function groupEventsByMonth<T extends PublicEvent | DirectoryEvent>(
  events: T[]
): MonthGroup<T>[] {
  const groups = new Map<string, MonthGroup<T>>();

  for (const ev of events) {
    const rawDateStart = 'source' in ev ? ev.dateStart : ev.window?.dateStart;
    const monthKey = rawDateStart?.slice(0, 7);
    if (!monthKey || !MONTH_KEY_RE.test(monthKey)) continue;
    let group = groups.get(monthKey);
    if (!group) {
      group = { monthKey, events: [], rides: [], fests: [] };
      groups.set(monthKey, group);
    }
    group.events.push(ev);
    if (ev.type === 'fest') {
      group.fests.push(ev);
    } else {
      group.rides.push(ev);
    }
  }

  return [...groups.values()].sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );
}

function getWeekdayShortHeaders(lang: BrevlyLocale): string[] {
  const formatter = new Intl.DateTimeFormat(LOCALE_TAGS[lang], {
    weekday: 'narrow',
    timeZone: 'UTC',
  });
  // 2024-01-01 is a Monday.
  return Array.from({ length: 7 }, (_, i) =>
    formatter.format(new Date(Date.UTC(2024, 0, 1 + i))).toUpperCase()
  );
}

function toOverviewTarget(ev: DirectoryEvent): YearOverviewDayTarget {
  if (ev.source === 'brevly') {
    return { kind: 'internal', id: ev.id };
  }
  return {
    kind: 'anchor',
    anchorId: ev.key,
    startMonthKey: ev.dateStart.slice(0, 7),
  };
}

export function buildYearOverviewData(
  seasonYear: number,
  events: ReadonlyArray<PublicEvent | DirectoryEvent>,
  lang: BrevlyLocale
): YearOverviewMonth[] {
  const weekdayLabels = getWeekdayShortHeaders(lang);
  const months = getAcpSeasonMonths(seasonYear);
  const normalizedEvents = events
    .map(toDirectoryEvent)
    .filter((ev) => Boolean(ev.dateStart));

  return months.map((monthKey) => {
    const [yearStr, monthStr] = monthKey.split('-');
    const year = Number(yearStr);
    const monthIndex = Number(monthStr) - 1;
    const firstDay = new Date(Date.UTC(year, monthIndex, 1));
    const daysInMonth = new Date(
      Date.UTC(year, monthIndex + 1, 0)
    ).getUTCDate();
    const leadingBlanks = (firstDay.getUTCDay() + 6) % 7;

    const monthEvents = normalizedEvents.filter((ev) => {
      const startMonth = ev.dateStart.slice(0, 7);
      const endMonth = (ev.dateEnd || ev.dateStart).slice(0, 7);
      return monthKey >= startMonth && monthKey <= endMonth;
    });

    const days: YearOverviewDayCell[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const isoDate = `${monthKey}-${String(day).padStart(2, '0')}`;
      const colIndex = (leadingBlanks + day - 1) % 7;
      const isWeekend = colIndex === 5 || colIndex === 6;

      // Decision 04: multi-day rides highlight start day only; fests highlight their window.
      const dayRides = monthEvents.filter(
        (ev) => ev.type !== 'fest' && ev.dateStart === isoDate
      );
      const dayFests = monthEvents.filter(
        (ev) =>
          ev.type === 'fest' &&
          isoDate >= ev.dateStart &&
          isoDate <= (ev.dateEnd || ev.dateStart)
      );

      let kind: OverviewDayKind = isWeekend ? 'weekend' : 'weekday';
      let isRangeStart = false;
      let isRangeEnd = false;
      const titles: string[] = [];
      let firstEventId: string | undefined;
      let firstEventTarget: YearOverviewDayTarget | undefined;

      if (dayRides.length > 0) {
        kind = 'brevet';
        const primary = dayRides[0];
        firstEventTarget = toOverviewTarget(primary);
        if (primary.source === 'brevly') {
          firstEventId = primary.id;
        }
        for (const r of dayRides) titles.push(r.name);
        for (const f of dayFests) titles.push(f.name);
      } else if (dayFests.length > 0) {
        kind = 'fest';
        const primaryFest = dayFests[0];
        firstEventTarget = toOverviewTarget(primaryFest);
        if (primaryFest.source === 'brevly') {
          firstEventId = primaryFest.id;
        }
        for (const f of dayFests) titles.push(f.name);
        const festEnd = primaryFest.dateEnd || primaryFest.dateStart;
        isRangeStart =
          isoDate === primaryFest.dateStart || colIndex === 0 || day === 1;
        isRangeEnd =
          isoDate === festEnd || colIndex === 6 || day === daysInMonth;
      }

      days.push({
        day,
        isoDate,
        kind,
        isRangeStart,
        isRangeEnd,
        titles,
        ...(firstEventId ? { firstEventId } : {}),
        ...(firstEventTarget ? { firstEventTarget } : {}),
      });
    }

    return {
      monthKey,
      shortLabel: formatMonthYearShort(monthKey, lang),
      weekdayLabels,
      leadingBlanks,
      days,
      eventCount: monthEvents.length,
    };
  });
}

/**
 * Builds Schema.org `ItemList` JSON-LD for the calendar schedule strictly from Brevly-managed events.
 * External directory entries are excluded so off-domain URLs never appear inside `ItemList`.
 */
export function buildCalendarItemListJsonLd(params: {
  events: ReadonlyArray<DirectoryEvent>;
  name: string;
  listUrl: string;
  origin: string;
  lang: BrevlyLocale;
  translatePath: (path: string, l?: string) => string;
}): Record<string, unknown> | null {
  const brevlyEvents = params.events.filter(
    (ev): ev is BrevlyDirectoryEvent => ev.source === 'brevly'
  );
  if (brevlyEvents.length === 0) {
    return null;
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: params.name,
    url: params.listUrl,
    itemListElement: brevlyEvents.map((ev, index) => {
      const startPlace = getEventStartPlace(ev.event);
      const clubId = ev.event.clubInfo?.id;
      const clubUrl = clubId
        ? new URL(
            params.translatePath(`/clubs/${clubId}`, params.lang),
            params.origin
          ).href
        : undefined;

      return {
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'SportsEvent',
          name: ev.name,
          url: new URL(
            params.translatePath(`/events/${ev.id}`, params.lang),
            params.origin
          ).href,
          eventStatus: mapSchemaEventStatus(ev.event.status),
          ...(ev.dateStart ? { startDate: ev.dateStart } : {}),
          ...(ev.dateEnd ? { endDate: ev.dateEnd } : {}),
          location: {
            '@type': 'Place',
            ...(startPlace ? { name: startPlace } : {}),
            address: {
              '@type': 'PostalAddress',
              addressCountry: (ev.event.regionCode || 'by').toUpperCase(),
            },
          },
          ...(ev.clubName
            ? {
                organizer: {
                  '@type': 'SportsOrganization',
                  name: ev.clubName,
                  ...(clubUrl ? { url: clubUrl } : {}),
                },
              }
            : {}),
        },
      };
    }),
  };
}
