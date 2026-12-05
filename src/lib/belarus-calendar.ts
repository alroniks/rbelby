import type { UiKey } from '../i18n/utils';
import { parseIsoDateUtc } from './format';

export interface BelarusHoliday {
  isoDate: string;
  labelKey: UiKey;
}

export interface BelarusWorkdayTransfer {
  restIsoDate: string;
  workIsoDate: string;
}

export interface ResolvedBelarusWorkdayTransfer {
  role: 'rest_day' | 'workday';
  counterpartIsoDate: string;
}

/** Official Council of Ministers workday transfers for standard 5-day workweeks in Belarus. */
export const BELARUS_WORKDAY_TRANSFERS: ReadonlyArray<BelarusWorkdayTransfer> =
  [
    // Resolution No. 397 of 22 July 2025 (Radunitsa bridge in 2026)
    { restIsoDate: '2026-04-20', workIsoDate: '2026-04-25' },
    // Resolution No. 499 of 3 October 2026 (Victory Day / Radunitsa bridge in 2027)
    { restIsoDate: '2027-05-10', workIsoDate: '2027-05-08' },
  ];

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
export function getBelarusPublicHolidays(year: number): BelarusHoliday[] {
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

/** Looks up whether an ISO date is part of an official Belarusian workday transfer. */
export function getBelarusWorkdayTransfer(
  isoDate: string
): ResolvedBelarusWorkdayTransfer | undefined {
  for (const transfer of BELARUS_WORKDAY_TRANSFERS) {
    if (transfer.restIsoDate === isoDate) {
      return {
        role: 'rest_day',
        counterpartIsoDate: transfer.workIsoDate,
      };
    }
    if (transfer.workIsoDate === isoDate) {
      return {
        role: 'workday',
        counterpartIsoDate: transfer.restIsoDate,
      };
    }
  }
  return undefined;
}

/** Returns true when an ISO date is a weekend rest day in Belarus (accounting for workday transfers). */
export function isBelarusWeekendDay(isoDate: string): boolean {
  const date = parseIsoDateUtc(isoDate);
  if (!date) return false;
  const transfer = getBelarusWorkdayTransfer(isoDate);
  if (transfer?.role === 'workday') return false;
  if (transfer?.role === 'rest_day') return true;
  const utcDay = date.getUTCDay();
  return utcDay === 0 || utcDay === 6;
}

/** Returns true when an ISO date is an official Belarusian public holiday. */
export function isBelarusPublicHoliday(isoDate: string): boolean {
  const date = parseIsoDateUtc(isoDate);
  if (!date) return false;
  const year = date.getUTCFullYear();
  return getBelarusPublicHolidays(year).some((h) => h.isoDate === isoDate);
}

/** Returns true when an ISO date is a non-working day (weekend, transferred rest day, or public holiday). */
export function isBelarusNonWorkingDay(isoDate: string): boolean {
  return isBelarusWeekendDay(isoDate) || isBelarusPublicHoliday(isoDate);
}
