import { describe, expect, it } from 'vitest';
import {
  buildEventSlug,
  cleanAnnouncementUrl,
  mergeClubWithExisting,
  mergeEventWithExisting,
  parseCsvText,
  parseDistancesAndType,
  parseSheetDate,
  parseSheetRows,
} from './sync-external-directory.mjs';

describe('Google Sheet external directory sync helpers', () => {
  it('parses RFC-4180 CSV rows with quoted commas and strips bare placeholder URLs', () => {
    const csv = [
      'День,Месяц,Дата,КМ,Клуб,Город,Инициатор,е-адрес,Наименование,Анонс,Омологации,Трек,Комментарий,,,,',
      'Сб,11,07.11.2026,200,BY520001,Минск,,,Хатыньский,https://poehali.net/,,,Клуб,,,,Khatyn 200',
      'Сб,01,24.01.2027,200,BY520013,Горкі,,,Калядкі-Яліначкі,https://rbel.by,https://vk.com/doc1,https://nakarte.me/#m=9/54.0/30.9,,,,,Kalyadki',
      'Вс,02,23.02.2027,200,BY520002,Минск,,,"Подснежник, памяти А.Молочко",https://poehali.net/forum/event/99/,ОТМЕНЁН!,,,,,,Podsnezhnik',
      'Сб,03,20.03.2027,100,BY520001,Лунинец,,,Лунинецкая сотка,,,https://nakarte.me/#m=10/52.2/26.8,,,,,Luninets 100',
      'Сб,05,15.05.2027,Флеш,BY520001,Минск,,,Белорусская флеш,,https://nakarte.me/#m=7/53.5/27.5,,,,,,Belarus Fleche',
      'Сб,06,12.06.2027,Фест Б200,BY520005,Гродно,,,Неманский фест,,,,,,,,Neman Fest',
    ].join('\n');

    const rows = parseCsvText(csv);
    const events = parseSheetRows(rows);

    expect(events).toHaveLength(6);

    // Nov/Dec belongs to ACP next seasonYear
    expect(events[0].date_start).toBe('2026-11-07');
    expect(events[0].season_year).toBe(2027);
    expect(events[0].club_acp_code).toBe('520001');
    expect(events[0].announcement_url).toBeUndefined();
    expect(events[0].name_en).toBe('Khatyn 200');

    // Strip rbel.by root placeholder, keep real VK results and track URL
    expect(events[1].announcement_url).toBeUndefined();
    expect(events[1].results_url).toBe('https://vk.com/doc1');
    expect(events[1].track_url).toBe('https://nakarte.me/#m=9/54.0/30.9');

    // Quoted comma, valid poehali.net thread URL preserved, ОТМЕНЁН mapped to cancelled
    expect(events[2].name).toBe('Подснежник, памяти А.Молочко');
    expect(events[2].announcement_url).toBe(
      'https://poehali.net/forum/event/99/'
    );
    expect(events[2].event_status).toBe('cancelled');

    // < 200 km club ride classified as non-ACP brevet
    expect(events[3].type).toBe('brevet');
    expect(events[3].acp_sanctioned).toBe(false);
    expect(events[3].distances_km).toEqual(['100']);

    // Fleche & nakarte.me pasted into Омологации column routed to track_url
    expect(events[4].type).toBe('fleche');
    expect(events[4].acp_sanctioned).toBe(true);
    expect(events[4].distances_km).toEqual(['360']);
    expect(events[4].results_url).toBeUndefined();
    expect(events[4].track_url).toBe('https://nakarte.me/#m=7/53.5/27.5');

    // Fest parsed from "Фест Б200"
    expect(events[5].type).toBe('fest');
    expect(events[5].acp_sanctioned).toBe(true);
    expect(events[5].distances_km).toEqual(['200']);
  });

  it('handles placeholder URL cleaning, dates, distance parsing, and slug deduplication', () => {
    expect(cleanAnnouncementUrl('https://poehali.net')).toBeUndefined();
    expect(cleanAnnouncementUrl('https://poehali.net/')).toBeUndefined();
    expect(cleanAnnouncementUrl('https://rbel.by/')).toBeUndefined();
    expect(cleanAnnouncementUrl('https://poehali.net/event/123')).toBe(
      'https://poehali.net/event/123'
    );

    expect(parseSheetDate('15.11.2026')).toEqual({
      dateStart: '2026-11-15',
      seasonYear: 2027,
    });
    expect(parseSheetDate('invalid')).toBeNull();
    expect(parseDistancesAndType('200/300')).toEqual({
      type: 'brevet',
      distancesKm: [200, 300],
      acpSanctioned: true,
    });
    expect(parseDistancesAndType('100')).toEqual({
      type: 'brevet',
      distancesKm: [100],
      acpSanctioned: false,
    });

    const used = new Set();
    const base = {
      season_year: 2027,
      name: 'Бревет 200',
      name_en: 'Spring Brevet',
      club_acp_code: '520001',
      date_start: '2027-04-17',
      distances_km: ['200'],
    };
    expect(buildEventSlug(base, used)).toBe('2027-spring-brevet-200-0417');
    expect(buildEventSlug(base, used)).toBe('2027-spring-brevet-200-0417-2');
  });

  it('performs non-destructive merges unless overwrite is enabled', () => {
    const incoming = {
      club_acp_code: '520001',
      name: 'Spring 200',
      season_year: 2027,
      type: 'brevet',
      acp_sanctioned: true,
      event_status: 'scheduled',
      date_start: '2027-04-17',
      distances_km: ['200'],
    };
    const existing = {
      club_acp_code: '520001',
      organizer: null,
      name: 'Spring 200',
      name_en: null,
      season_year: 2027,
      type: 'brevet',
      acp_sanctioned: 1,
      event_status: 'postponed',
      date_start: '2027-04-17',
      date_end: '2027-04-18',
      distances_km: ['200'],
      start_place: null,
      elevation_m: 1200,
      announcement_url: 'https://rbel.by/posts/spring-200',
      results_url: 'https://example.org/results.pdf',
      track_url: null,
    };

    const preserved = mergeEventWithExisting(incoming, existing, {
      overwrite: false,
    });
    expect(preserved.changed).toBe(false);
    expect(preserved.data.acp_sanctioned).toBe(true);
    expect(preserved.data.event_status).toBe('postponed');
    expect(preserved.data.announcement_url).toBe(
      'https://rbel.by/posts/spring-200'
    );
    expect(preserved.data.results_url).toBe('https://example.org/results.pdf');
    expect(preserved.data.date_end).toBe('2027-04-18');
    expect(preserved.data.elevation_m).toBe(1200);

    const legacyShortRide = mergeEventWithExisting(
      {
        club_acp_code: '520001',
        name: 'Лунiнец 100',
        season_year: 2027,
        type: 'brevet',
        acp_sanctioned: false,
        event_status: 'scheduled',
        date_start: '2027-03-20',
        distances_km: ['100'],
      },
      {
        club_acp_code: '520001',
        name: 'Лунiнец 100',
        season_year: 2027,
        type: 'cycling',
        acp_sanctioned: 1,
        event_status: 'scheduled',
        date_start: '2027-03-20',
        distances_km: ['100'],
      }
    );
    expect(legacyShortRide.changed).toBe(true);
    expect(legacyShortRide.data.type).toBe('brevet');
    expect(legacyShortRide.data.acp_sanctioned).toBe(false);

    const overwritten = mergeEventWithExisting(incoming, existing, {
      overwrite: true,
    });
    expect(overwritten.changed).toBe(true);
    expect(overwritten.data.event_status).toBe('scheduled');
    expect(overwritten.data.announcement_url).toBeNull();

    const clubPreserved = mergeClubWithExisting(
      { acp_code: '520001', name: 'Siabry', city: 'Минск', sync_events: true },
      {
        acp_code: '520001',
        name: 'Siabry',
        city: 'Минск',
        external_url: null,
        riders_count: 50,
        season_km: 12000,
        sync_events: 0,
      }
    );
    expect(clubPreserved.changed).toBe(false);
    expect(clubPreserved.data.sync_events).toBe(false);
    expect(clubPreserved.data.riders_count).toBe(50);
  });
});
