import type {
  BrevlyLocale,
  ListEventsParams,
  PublicEvent,
} from '../../lib/brevly';
import type { StatusChipState } from '../common/StatusChip.astro';
import {
  formatMinskShortDate,
  resolveRegistrationWindowState,
} from '../event/event-page';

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

export interface EventDateParts {
  weekday: string;
  day: string;
  month: string;
}

export interface ResolvedEventState {
  status?: StatusChipState;
  subLabel?: string;
}

export interface MonthGroup {
  monthKey: string;
  events: PublicEvent[];
  rides: PublicEvent[];
  fests: PublicEvent[];
}

export type OverviewDayKind = 'weekday' | 'weekend' | 'brevet' | 'fest';

export interface YearOverviewDayCell {
  day: number;
  isoDate: string;
  kind: OverviewDayKind;
  isRangeStart: boolean;
  isRangeEnd: boolean;
  titles: string[];
  firstEventId?: string;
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
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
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

function getMinskTodayUtcMs(now: Date): number {
  return (
    parseIsoDateUtc(getMinskIsoDate(now))?.getTime() ??
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

const LOCALE_TAGS: Record<BrevlyLocale, string> = {
  ru: 'ru-RU',
  be: 'be-BY',
  en: 'en-US',
};

export function formatMessage(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`
  );
}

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

export function parseIsoDateUtc(isoDate: string): Date | undefined {
  const match = ISO_DATE_RE.exec(isoDate);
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

function parseMonthKeyUtc(monthKey: string): Date | undefined {
  if (!MONTH_KEY_RE.test(monthKey)) return undefined;
  const [yearStr, monthStr] = monthKey.split('-');
  return new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, 1));
}

function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function cleanShortMonth(value: string): string {
  return value.replace(/\.$/, '').toUpperCase();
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

export function formatShortDayMonth(
  isoDate: string,
  lang: BrevlyLocale
): string {
  const date = parseIsoDateUtc(isoDate);
  if (!date) return isoDate;
  return new Intl.DateTimeFormat(LOCALE_TAGS[lang], {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
    .format(date)
    .replace(/\.$/, '');
}

export function formatEventStartParts(
  dateStart: string,
  lang: BrevlyLocale
): EventDateParts {
  const date = parseIsoDateUtc(dateStart);
  if (!date) {
    return { weekday: '', day: '—', month: '' };
  }
  const tag = LOCALE_TAGS[lang];
  const weekday = new Intl.DateTimeFormat(tag, {
    weekday: 'short',
    timeZone: 'UTC',
  })
    .format(date)
    .replace(/\.$/, '')
    .toUpperCase();
  const month = cleanShortMonth(
    new Intl.DateTimeFormat(tag, {
      month: 'short',
      timeZone: 'UTC',
    }).format(date)
  );
  return {
    weekday,
    day: String(date.getUTCDate()),
    month,
  };
}

export function formatFestWindow(
  dateStart: string,
  dateEnd: string,
  lang: BrevlyLocale
): string {
  const start = parseIsoDateUtc(dateStart);
  const end = parseIsoDateUtc(dateEnd);
  if (!start || !end) {
    return dateStart || dateEnd;
  }
  const startLabel = formatShortDayMonth(dateStart, lang).toUpperCase();
  if (dateStart === dateEnd) return startLabel;
  const endLabel = formatShortDayMonth(dateEnd, lang).toUpperCase();
  return `${startLabel} – ${endLabel}`;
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

export function resolveEventState(
  event: PublicEvent,
  now: Date,
  lang: BrevlyLocale,
  t: (key: string) => string
): ResolvedEventState {
  if (event.status === 'cancelled') {
    return { status: 'cancelled' };
  }
  if (event.status === 'postponed') {
    return { status: 'postponed' };
  }
  if (event.status === 'live') {
    return { status: 'live', subLabel: t('calendar.row.happening_now') };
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
        date: formatMinskShortDate(event.registrationOpensAt, lang).replace(
          /\.$/,
          ''
        ),
      }),
    };
  }

  const startDate = event.window?.dateStart
    ? parseIsoDateUtc(event.window.dateStart)
    : undefined;
  const todayUtc = getMinskTodayUtcMs(now);
  const subLabel =
    startDate && startDate.getTime() >= todayUtc
      ? formatRelativeDays(
          Math.round((startDate.getTime() - todayUtc) / MS_PER_DAY),
          lang
        )
      : undefined;

  if (regState === 'closed') {
    return { subLabel };
  }

  return { status: 'open', subLabel };
}

export function resolveFestProgress(
  event: PublicEvent,
  now: Date,
  lang: BrevlyLocale,
  t: (key: string) => string
): { progressPct: number; label: string } {
  const startDate = event.window?.dateStart
    ? parseIsoDateUtc(event.window.dateStart)
    : undefined;
  const endDate = event.window?.dateEnd
    ? parseIsoDateUtc(event.window.dateEnd)
    : startDate;
  if (!startDate || !endDate) {
    return { progressPct: 0, label: '' };
  }

  const todayMs = getMinskTodayUtcMs(now);
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();

  if (todayMs < startMs) {
    return {
      progressPct: 0,
      label: formatMessage(t('calendar.fest.opens_date'), {
        date: formatShortDayMonth(event.window!.dateStart, lang),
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

export function getEventDistances(event: PublicEvent): number[] {
  const unique = new Set<number>();
  for (const track of event.tracks) {
    const km = Math.round(track.distanceKm);
    if (km > 0) unique.add(km);
  }
  return [...unique].sort((a, b) => a - b);
}

export function getEventStartPlace(event: PublicEvent): string | undefined {
  const firstControl = event.tracks[0]?.controls[0];
  if (!firstControl || firstControl.distanceKm !== 0) return undefined;
  const cleaned = firstControl.name
    .replace(/\s*\((?:старт|start)\)\s*$/i, '')
    .trim();
  if (!cleaned || /команд/i.test(cleaned)) return undefined;
  return cleaned;
}

export function getEventTypeTag(
  event: PublicEvent,
  t: (key: string) => string
): string {
  if (event.type === 'fleche') return t('calendar.row.type_fleche');
  if (event.type === 'fest') return t('calendar.row.type_fest');
  return t('calendar.row.type_brm');
}

export function getEventElevationLabel(
  event: PublicEvent,
  lang: BrevlyLocale,
  t: (key: string) => string
): string | undefined {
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

export function groupEventsByMonth(events: PublicEvent[]): MonthGroup[] {
  const groups = new Map<string, MonthGroup>();

  for (const ev of events) {
    const monthKey = ev.window?.dateStart?.slice(0, 7);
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

export function buildYearOverviewData(
  seasonYear: number,
  events: PublicEvent[],
  lang: BrevlyLocale
): YearOverviewMonth[] {
  const weekdayLabels = getWeekdayShortHeaders(lang);
  const months = getAcpSeasonMonths(seasonYear);

  return months.map((monthKey) => {
    const [yearStr, monthStr] = monthKey.split('-');
    const year = Number(yearStr);
    const monthIndex = Number(monthStr) - 1;
    const firstDay = new Date(Date.UTC(year, monthIndex, 1));
    const daysInMonth = new Date(
      Date.UTC(year, monthIndex + 1, 0)
    ).getUTCDate();
    const leadingBlanks = (firstDay.getUTCDay() + 6) % 7;

    const monthEvents = events.filter((ev) => {
      if (!ev.window) return false;
      const startMonth = ev.window.dateStart.slice(0, 7);
      const endMonth = ev.window.dateEnd.slice(0, 7);
      return monthKey >= startMonth && monthKey <= endMonth;
    });

    const days: YearOverviewDayCell[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const isoDate = `${monthKey}-${String(day).padStart(2, '0')}`;
      const colIndex = (leadingBlanks + day - 1) % 7;
      const isWeekend = colIndex === 5 || colIndex === 6;

      // Decision 04: multi-day rides highlight start day only; fests highlight their window.
      const dayRides = monthEvents.filter(
        (ev) => ev.type !== 'fest' && ev.window?.dateStart === isoDate
      );
      const dayFests = monthEvents.filter(
        (ev) =>
          ev.type === 'fest' &&
          ev.window !== undefined &&
          isoDate >= ev.window.dateStart &&
          isoDate <= ev.window.dateEnd
      );

      let kind: OverviewDayKind = isWeekend ? 'weekend' : 'weekday';
      let isRangeStart = false;
      let isRangeEnd = false;
      const titles: string[] = [];
      let firstEventId: string | undefined;

      if (dayRides.length > 0) {
        kind = 'brevet';
        firstEventId = dayRides[0].id;
        for (const r of dayRides) titles.push(r.name);
        for (const f of dayFests) titles.push(f.name);
      } else if (dayFests.length > 0) {
        kind = 'fest';
        firstEventId = dayFests[0].id;
        for (const f of dayFests) titles.push(f.name);
        const primaryFest = dayFests[0];
        isRangeStart =
          isoDate === primaryFest.window!.dateStart ||
          colIndex === 0 ||
          day === 1;
        isRangeEnd =
          isoDate === primaryFest.window!.dateEnd ||
          colIndex === 6 ||
          day === daysInMonth;
      }

      days.push({
        day,
        isoDate,
        kind,
        isRangeStart,
        isRangeEnd,
        titles,
        firstEventId,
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
