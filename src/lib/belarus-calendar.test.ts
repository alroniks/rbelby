import { describe, expect, it } from 'vitest';
import {
  getBelarusPublicHolidays,
  getBelarusRadunitsaIsoDate,
  getBelarusWorkdayTransfer,
  isBelarusNonWorkingDay,
  isBelarusPublicHoliday,
  isBelarusWeekendDay,
} from './belarus-calendar';

describe('belarus-calendar', () => {
  it('computes Radunitsa and fixed public holidays', () => {
    expect(getBelarusRadunitsaIsoDate(2026)).toBe('2026-04-21');
    expect(getBelarusRadunitsaIsoDate(2027)).toBe('2027-05-11');

    const holidays2027 = getBelarusPublicHolidays(2027).map((h) => h.isoDate);
    expect(holidays2027).toContain('2027-05-01');
    expect(holidays2027).toContain('2027-05-09');
    expect(holidays2027).toContain('2027-05-11');
  });

  it('resolves official workday transfers in 2026 and 2027', () => {
    expect(getBelarusWorkdayTransfer('2027-05-08')).toEqual({
      role: 'workday',
      counterpartIsoDate: '2027-05-10',
    });
    expect(getBelarusWorkdayTransfer('2027-05-10')).toEqual({
      role: 'rest_day',
      counterpartIsoDate: '2027-05-08',
    });
    expect(getBelarusWorkdayTransfer('2026-04-20')).toEqual({
      role: 'rest_day',
      counterpartIsoDate: '2026-04-25',
    });
    expect(getBelarusWorkdayTransfer('2026-04-25')).toEqual({
      role: 'workday',
      counterpartIsoDate: '2026-04-20',
    });
    expect(getBelarusWorkdayTransfer('2027-05-15')).toBeUndefined();
  });

  it('classifies weekend days accounting for transferred workdays and rest days', () => {
    // 2027 May transfer: Saturday May 8 -> workday, Monday May 10 -> rest day
    expect(isBelarusWeekendDay('2027-05-08')).toBe(false);
    expect(isBelarusWeekendDay('2027-05-09')).toBe(true);
    expect(isBelarusWeekendDay('2027-05-10')).toBe(true);
    expect(isBelarusWeekendDay('2027-05-11')).toBe(false);

    // 2026 April transfer: Monday Apr 20 -> rest day, Saturday Apr 25 -> workday
    expect(isBelarusWeekendDay('2026-04-20')).toBe(true);
    expect(isBelarusWeekendDay('2026-04-25')).toBe(false);

    // Invalid date
    expect(isBelarusWeekendDay('not-a-date')).toBe(false);
  });

  it('classifies public holidays and non-working days across transferred May 2027 bridge', () => {
    expect(isBelarusPublicHoliday('2027-05-09')).toBe(true);
    expect(isBelarusPublicHoliday('2027-05-11')).toBe(true);
    expect(isBelarusPublicHoliday('2027-05-10')).toBe(false);

    expect(isBelarusNonWorkingDay('2027-05-08')).toBe(false);
    expect(isBelarusNonWorkingDay('2027-05-09')).toBe(true);
    expect(isBelarusNonWorkingDay('2027-05-10')).toBe(true);
    expect(isBelarusNonWorkingDay('2027-05-11')).toBe(true);
    expect(isBelarusNonWorkingDay('2027-05-12')).toBe(false);
  });
});
