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
  formatDateWindowRange,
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

export interface CalendarFilters {
  season?: number;
  month?: string;
  distance?: DistanceFilter;
  type?: EventTypeFilter;
  weekends?: boolean;
  open?: boolean;
  big?: boolean;
  all?: boolean;
}

export interface MonthGroup<
  T extends PublicEvent | DirectoryEvent = DirectoryEvent,
> {
  monthKey: string;
  events: T[];
  rides: T[];
  fests: T[];
}

export type OverviewDayKind =
  | 'weekday'
  | 'weekend'
  | 'holiday'
  | 'brevet'
  | 'window'
  | 'fest_date'
  | 'cycling';

export type OverviewOverlapDotKind = 'accent' | 'lime' | 'cycling';

export interface OverviewHoliday {
  isoDate: string;
  labelKey: string;
}

export interface YearOverviewDayItem {
  kind: 'brevet' | 'fleche' | 'window' | 'fest_date' | 'cycling' | 'holiday';
  title: string;
  titleKey?: string;
  meta?: string;
  clubName?: string;
  dateRange?: string;
  distanceKm?: number;
  target?: YearOverviewDayTarget;
  externalUrl?: string;
}

export type YearOverviewDayTarget =
  | { kind: 'internal'; id: string }
  | { kind: 'anchor'; anchorId: string; startMonthKey: string };

export interface YearOverviewDayCell {
  day: number;
  isoDate: string;
  isSaturday: boolean;
  isWeekend: boolean;
  kind: OverviewDayKind;
  inSpan: boolean;
  isRangeStart: boolean;
  isRangeEnd: boolean;
  overlapDot?: OverviewOverlapDotKind;
  titles: string[];
  items: YearOverviewDayItem[];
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
const EXTENDED_WINDOW_MAX_DAYS = 14;
const MAX_MULTI_DAY_BREVET_DAYS = 4;

function getMinskIsoDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: MINSK_TIME_ZONE,
  }).format(now);
}

function countDaysInclusive(startIso: string, endIso: string): number {
  const start = parseIsoDateUtc(startIso);
  const end = parseIsoDateUtc(endIso);
  if (!start || !end || end.getTime() < start.getTime()) return 1;
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1;
}

/** Computes Gregorian Radunitsa (`Orthodox Easter + 9 days`) for years 1900–2099. */
export function getBelarusRadunitsaIsoDate(year: number): string {
  const a = year % 4;
  const b = year % 7;
  const c = year % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const julianMonth = Math.floor((d + e + 114) / 31);
  const julianDay = ((d + e + 114) % 31) + 1;
  // Convert Julian calendar date to Gregorian (+13 days) and add 9 days for Radunitsa.
  const radunitsaUtc = new Date(
    Date.UTC(year, julianMonth - 1, julianDay + 22)
  );
  return radunitsaUtc.toISOString().slice(0, 10);
}

/** Returns official Belarusian public holidays for a given calendar year. */
export function getBelarusPublicHolidays(year: number): OverviewHoliday[] {
  return [
    { isoDate: `${year}-01-01`, labelKey: 'calendar.holiday.new_year' },
    { isoDate: `${year}-01-02`, labelKey: 'calendar.holiday.new_year_2' },
    {
      isoDate: `${year}-01-07`,
      labelKey: 'calendar.holiday.orthodox_christmas',
    },
    { isoDate: `${year}-03-08`, labelKey: 'calendar.holiday.womens_day' },
    {
      isoDate: getBelarusRadunitsaIsoDate(year),
      labelKey: 'calendar.holiday.radunitsa',
    },
    { isoDate: `${year}-05-01`, labelKey: 'calendar.holiday.labour_day' },
    { isoDate: `${year}-05-09`, labelKey: 'calendar.holiday.victory_day' },
    {
      isoDate: `${year}-07-03`,
      labelKey: 'calendar.holiday.independence_day',
    },
    {
      isoDate: `${year}-11-07`,
      labelKey: 'calendar.holiday.october_revolution',
    },
    {
      isoDate: `${year}-12-25`,
      labelKey: 'calendar.holiday.catholic_christmas',
    },
  ];
}

export function parseCalendarFilters(
  searchParams: URLSearchParams
): CalendarFilters {
  const rawSeason = searchParams.get('season')?.trim() ?? '';
  const rawMonth = searchParams.get('month')?.trim() ?? '';
  const rawDistance = searchParams.get('distance')?.trim() ?? '';
  const normalizedDistance = rawDistance === '600+' ? '600plus' : rawDistance;
  const rawType = searchParams.get('type')?.trim().toLowerCase() ?? '';
  const rawWeekends = searchParams.get('weekends')?.trim() ?? '';
  const rawOpen = searchParams.get('open')?.trim() ?? '';
  const rawBig = searchParams.get('big')?.trim() ?? '';
  const rawAll = searchParams.get('all')?.trim() ?? '';

  const filters: CalendarFilters = {};
  if (/^\d{4}$/.test(rawSeason)) {
    const parsedSeason = Number.parseInt(rawSeason, 10);
    if (parsedSeason >= 2020 && parsedSeason <= 2100) {
      filters.season = parsedSeason;
    }
  }
  if (MONTH_KEY_RE.test(rawMonth)) {
    filters.month = rawMonth;
  }
  if ((DISTANCE_FILTERS as readonly string[]).includes(normalizedDistance)) {
    filters.distance = normalizedDistance as DistanceFilter;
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
  if (rawBig === '1' && !filters.distance && !filters.type) {
    filters.big = true;
  }
  if (rawAll === '1') {
    filters.all = true;
  }
  return filters;
}

export function hasActiveFilters(filters: CalendarFilters): boolean {
  return Boolean(
    filters.month ||
    filters.distance ||
    filters.type ||
    filters.weekends ||
    filters.open ||
    filters.big
  );
}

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
  if (filters.season !== undefined) {
    params.set('season', String(filters.season));
  }
  if (filters.month) params.set('month', filters.month);
  if (filters.distance) params.set('distance', filters.distance);
  if (filters.type) params.set('type', filters.type);
  if (filters.weekends) params.set('weekends', '1');
  if (filters.open) params.set('open', '1');
  if (filters.big && !filters.distance && !filters.type) {
    params.set('big', '1');
  }
  if (filters.all) params.set('all', '1');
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

function toOverviewTarget(
  ev: DirectoryEvent
): YearOverviewDayTarget | undefined {
  if (ev.source === 'brevly') {
    return { kind: 'internal', id: ev.id };
  }
  if (ev.type === 'cycling') {
    return undefined;
  }
  return {
    kind: 'anchor',
    anchorId: ev.key,
    startMonthKey: ev.dateStart.slice(0, 7),
  };
}

interface NormalizedOverviewLayer {
  kind: 'brevet' | 'window' | 'fest_date' | 'cycling';
  event: DirectoryEvent;
  startIso: string;
  endIso: string;
  isSpan: boolean;
}

function classifyOverviewLayers(
  events: ReadonlyArray<DirectoryEvent>
): NormalizedOverviewLayer[] {
  const layers: NormalizedOverviewLayer[] = [];

  for (const ev of events) {
    if (!ev.dateStart) continue;
    const effectiveEnd =
      ev.dateEnd && ev.dateEnd >= ev.dateStart ? ev.dateEnd : ev.dateStart;
    const spanDays = countDaysInclusive(ev.dateStart, effectiveEnd);

    if (ev.type === 'cycling') {
      layers.push({
        kind: 'cycling',
        event: ev,
        startIso: ev.dateStart,
        endIso: effectiveEnd,
        isSpan: spanDays >= 2,
      });
      continue;
    }

    if (ev.type === 'fest') {
      if (spanDays >= 2 && spanDays <= EXTENDED_WINDOW_MAX_DAYS) {
        layers.push({
          kind: 'window',
          event: ev,
          startIso: ev.dateStart,
          endIso: effectiveEnd,
          isSpan: true,
        });
      } else {
        const homologationIso = spanDays > 1 ? effectiveEnd : ev.dateStart;
        layers.push({
          kind: 'fest_date',
          event: ev,
          startIso: homologationIso,
          endIso: homologationIso,
          isSpan: false,
        });
      }
      continue;
    }

    const maxDist = ev.distancesKm.length > 0 ? Math.max(...ev.distancesKm) : 0;
    const isMultiDaySpan =
      maxDist >= 600 && spanDays >= 2 && spanDays <= MAX_MULTI_DAY_BREVET_DAYS;
    const spanEnd = isMultiDaySpan ? effectiveEnd : ev.dateStart;

    layers.push({
      kind: 'brevet',
      event: ev,
      startIso: ev.dateStart,
      endIso: spanEnd,
      isSpan: isMultiDaySpan,
    });
  }

  return layers;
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
  const layers = classifyOverviewLayers(normalizedEvents);

  const holidayMap = new Map<string, OverviewHoliday>();
  for (const year of [seasonYear - 1, seasonYear]) {
    for (const h of getBelarusPublicHolidays(year)) {
      holidayMap.set(h.isoDate, h);
    }
  }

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

    const monthStartIso = `${monthKey}-01`;
    const monthEndIso = `${monthKey}-${String(daysInMonth).padStart(2, '0')}`;
    const monthLayers = layers.filter(
      (layer) => layer.startIso <= monthEndIso && layer.endIso >= monthStartIso
    );

    const days: YearOverviewDayCell[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const isoDate = `${monthKey}-${String(day).padStart(2, '0')}`;
      const colIndex = (leadingBlanks + day - 1) % 7;
      const isSaturday = colIndex === 5;
      const isWeekend = colIndex === 5 || colIndex === 6;

      const dayLayers = monthLayers.filter(
        (layer) => isoDate >= layer.startIso && isoDate <= layer.endIso
      );
      const dayBrevets = dayLayers.filter((l) => l.kind === 'brevet');
      const dayFestDates = dayLayers.filter((l) => l.kind === 'fest_date');
      const dayWindows = dayLayers.filter((l) => l.kind === 'window');
      const dayCycling = dayLayers.filter((l) => l.kind === 'cycling');
      const holiday = holidayMap.get(isoDate);

      let kind: OverviewDayKind = isWeekend ? 'weekend' : 'weekday';
      if (dayBrevets.length > 0) {
        kind = 'brevet';
      } else if (dayFestDates.length > 0) {
        kind = 'fest_date';
      } else if (holiday) {
        kind = 'holiday';
      } else if (dayCycling.length > 0) {
        kind = 'cycling';
      } else if (dayWindows.length > 0) {
        kind = 'window';
      }

      // Compute span-respecting corner radii across any active multi-day layer.
      const spanningLayer =
        dayBrevets.find((l) => l.isSpan) ??
        dayWindows.find((l) => l.isSpan) ??
        dayCycling.find((l) => l.isSpan);

      let isRangeStart = false;
      let isRangeEnd = false;
      if (spanningLayer) {
        isRangeStart =
          isoDate === spanningLayer.startIso || colIndex === 0 || day === 1;
        isRangeEnd =
          isoDate === spanningLayer.endIso ||
          colIndex === 6 ||
          day === daysInMonth;
      }

      const markerCount = dayLayers.length + (holiday ? 1 : 0);
      let overlapDot: OverviewOverlapDotKind | undefined;
      if (markerCount >= 2) {
        if (
          dayCycling.length > 0 &&
          (kind === 'brevet' || kind === 'fest_date')
        ) {
          overlapDot = 'cycling';
        } else if (kind === 'brevet' || kind === 'fest_date') {
          overlapDot = 'lime';
        } else {
          overlapDot = 'accent';
        }
      }

      const orderedLayers = [
        ...dayBrevets,
        ...dayFestDates,
        ...dayWindows,
        ...dayCycling,
      ];

      const items: YearOverviewDayItem[] = orderedLayers.map((layer) => {
        const ev = layer.event;
        const primaryDist = ev.distancesKm[0];
        const externalUrl =
          ev.source === 'external'
            ? (ev.resultsUrl ?? ev.announcementUrl)
            : undefined;
        const itemKind: YearOverviewDayItem['kind'] =
          layer.kind === 'brevet' && ev.type === 'fleche'
            ? 'fleche'
            : layer.kind;
        const target = toOverviewTarget(ev);

        return {
          kind: itemKind,
          title: ev.name,
          ...(ev.clubName ? { clubName: ev.clubName } : {}),
          ...(layer.kind === 'window' && ev.dateStart && ev.dateEnd
            ? {
                dateRange: formatDateWindowRange(
                  ev.dateStart,
                  ev.dateEnd,
                  lang
                ),
              }
            : {}),
          ...(primaryDist !== undefined ? { distanceKm: primaryDist } : {}),
          ...(target ? { target } : {}),
          ...(externalUrl ? { externalUrl } : {}),
        };
      });

      if (holiday) {
        items.push({
          kind: 'holiday',
          title: holiday.labelKey,
          titleKey: holiday.labelKey,
        });
      }

      const titles = items.map((item) => item.title);
      const primaryEvent = orderedLayers[0]?.event;
      const firstEventTarget = primaryEvent
        ? toOverviewTarget(primaryEvent)
        : undefined;
      const firstEventId =
        primaryEvent?.source === 'brevly' ? primaryEvent.id : undefined;

      days.push({
        day,
        isoDate,
        isSaturday,
        isWeekend,
        kind,
        inSpan: Boolean(spanningLayer),
        isRangeStart,
        isRangeEnd,
        ...(overlapDot ? { overlapDot } : {}),
        titles,
        items,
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

export function formatOverviewDayPopoverDate(
  isoDate: string,
  lang: BrevlyLocale
): string {
  const date = parseIsoDateUtc(isoDate);
  if (!date) return isoDate;
  return new Intl.DateTimeFormat(LOCALE_TAGS[lang], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(date)
    .replace(/\.+$/, '');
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

export const CALENDAR_INITIAL_VISIBLE_LIMIT = 20;

export interface CalendarShowMorePartition {
  visibleCount: number;
  hiddenCount: number;
  hiddenFromIndex: number;
  firstHiddenMonthKey?: string;
  lastHiddenMonthKey?: string;
}

/**
 * Returns the ACP season year for a merged directory event (Nov 1 of `year - 1`
 * through Oct 31 of `year`), preferring explicit `seasonYear` on External events.
 */
export function getEventAcpSeasonYear(ev: DirectoryEvent): number | undefined {
  if (ev.source === 'external') {
    return ev.seasonYear;
  }
  const parsed = parseIsoDateUtc(ev.dateStart);
  if (!parsed) return undefined;
  const year = parsed.getUTCFullYear();
  const month = parsed.getUTCMonth() + 1;
  return month >= 11 ? year + 1 : year;
}

/**
 * Collects distinct ACP season years that contain at least one ACP ride
 * (excluding non-ACP `cycling` entries), always including `defaultSeasonYear`,
 * sorted descending.
 */
export function extractAvailableSeasonYears(
  events: ReadonlyArray<DirectoryEvent>,
  defaultSeasonYear: number
): number[] {
  const years = new Set<number>([defaultSeasonYear]);
  for (const ev of events) {
    if (ev.type === 'cycling') continue;
    const seasonYear = getEventAcpSeasonYear(ev);
    if (seasonYear !== undefined) {
      years.add(seasonYear);
    }
  }
  return [...years].sort((a, b) => b - a);
}

/**
 * Splits ordered month groups on complete month boundaries once cumulative
 * displayed items reach `limit` (default `20`), collapsing trailing months under
 * a "Show more" toggle when at least one later month remains.
 */
export function partitionMonthGroupsForShowMore<
  T extends PublicEvent | DirectoryEvent,
>(
  groups: ReadonlyArray<MonthGroup<T>>,
  options: {
    showSidebarFests: boolean;
    showAll?: boolean;
    limit?: number;
  }
): CalendarShowMorePartition {
  const countForGroup = (group: MonthGroup<T>) =>
    options.showSidebarFests ? group.rides.length : group.events.length;
  const totalCount = groups.reduce(
    (sum, group) => sum + countForGroup(group),
    0
  );
  const limit = options.limit ?? CALENDAR_INITIAL_VISIBLE_LIMIT;

  if (options.showAll || groups.length <= 1 || totalCount <= limit) {
    return {
      visibleCount: totalCount,
      hiddenCount: 0,
      hiddenFromIndex: groups.length,
    };
  }

  let visibleCount = 0;
  let hiddenFromIndex = groups.length;
  for (let i = 0; i < groups.length; i++) {
    visibleCount += countForGroup(groups[i]);
    if (visibleCount >= limit && i + 1 < groups.length) {
      hiddenFromIndex = i + 1;
      break;
    }
  }

  const hiddenGroups = groups.slice(hiddenFromIndex);
  const hiddenCount = hiddenGroups.reduce(
    (sum, group) => sum + countForGroup(group),
    0
  );
  if (hiddenCount === 0) {
    return {
      visibleCount: totalCount,
      hiddenCount: 0,
      hiddenFromIndex: groups.length,
    };
  }

  return {
    visibleCount,
    hiddenCount,
    hiddenFromIndex,
    firstHiddenMonthKey: hiddenGroups[0].monthKey,
    lastHiddenMonthKey: hiddenGroups[hiddenGroups.length - 1].monthKey,
  };
}

/** Formats a `YYYY-MM` key as a capitalized standalone month name. */
export function formatMonthNameStandalone(
  monthKey: string,
  lang: BrevlyLocale
): string {
  const date = parseMonthKeyUtc(monthKey);
  if (!date) return monthKey;
  const month = new Intl.DateTimeFormat(LOCALE_TAGS[lang], {
    month: 'long',
    timeZone: 'UTC',
  }).format(date);
  return capitalize(month);
}

/** Formats a single month or inclusive `MonthA–MonthB` range label for Show more buttons. */
export function formatMonthRangeLabel(
  firstMonthKey: string,
  lastMonthKey: string,
  lang: BrevlyLocale
): string {
  const firstLabel = formatMonthNameStandalone(firstMonthKey, lang);
  if (!lastMonthKey || firstMonthKey === lastMonthKey) {
    return firstLabel;
  }
  const lastLabel = formatMonthNameStandalone(lastMonthKey, lang);
  return `${firstLabel}–${lastLabel}`;
}

/**
 * Resolves the target href for an item inside `YearOverview` `DayPopover`,
 * preserving `filters.season` when falling back to an out-of-DOM month anchor.
 */
export function resolveOverviewItemHref(options: {
  item: YearOverviewDayItem;
  monthKey: string;
  filters: CalendarFilters;
  calendarPath: string;
  translatePath: (path: string) => string;
  visibleSet: ReadonlySet<string>;
  renderedSet?: ReadonlySet<string>;
}): { href?: string; external?: boolean } {
  const {
    item,
    monthKey,
    filters,
    calendarPath,
    translatePath,
    visibleSet,
    renderedSet,
  } = options;

  if (item.target?.kind === 'internal') {
    return {
      href: translatePath(`/events/${item.target.id}`),
      external: false,
    };
  }
  if (item.externalUrl) {
    return { href: item.externalUrl, external: true };
  }
  if (item.target?.kind === 'anchor' && item.kind !== 'cycling') {
    const inDom = renderedSet
      ? renderedSet.has(item.target.anchorId)
      : (!filters.month || filters.month === monthKey) &&
        visibleSet.has(monthKey);
    const href = inDom
      ? `#${item.target.anchorId}`
      : `${buildCalendarHref(calendarPath, {
          season: filters.season,
          month: item.target.startMonthKey || monthKey,
        })}#${item.target.anchorId}`;
    return { href, external: false };
  }
  return {};
}
