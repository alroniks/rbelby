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
  reconcileSheetEvents,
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
    expect(buildEventSlug(base, used)).toBe(
      '2027-520001-spring-brevet-200-0417'
    );
    expect(buildEventSlug(base, used)).toBe(
      '2027-520001-spring-brevet-200-0417-2'
    );
  });

  it('produces club-scoped, row-order-independent slugs and source_keys without swapping clubs', () => {
    const header =
      'День,Месяц,Дата,КМ,Клуб,Город,Инициатор,е-адрес,Наименование,Анонс,Омологации,Трек,Комментарий,,,,';
    const vitebskRow =
      'Сб,04,17.04.2027,200,BY520006,Витебск,,,Весенний экспресс,https://example.org/vitebsk,,,,,,,Spring Express';
    const polotskRow =
      'Сб,04,17.04.2027,200,BY520010,Новополоцк,,,Весенний экспресс,https://example.org/polotsk,,,,,,,Spring Express';
    const siabryMorningRow =
      'Сб,04,17.04.2027,200,BY520001,Минск,,,Открытие,,,,,,,,Season Opener';
    const siabryEveningRow =
      'Сб,04,17.04.2027,200,BY520001,Раков,,,Открытие,,,,,,,,Season Opener';

    const forward = parseSheetRows(
      parseCsvText(
        [
          header,
          vitebskRow,
          polotskRow,
          siabryMorningRow,
          siabryEveningRow,
        ].join('\n')
      )
    );
    const reversed = parseSheetRows(
      parseCsvText(
        [
          header,
          siabryEveningRow,
          siabryMorningRow,
          polotskRow,
          vitebskRow,
        ].join('\n')
      )
    );

    const byClubAndPlace = (list) =>
      Object.fromEntries(
        list.map((ev) => [
          `${ev.club_acp_code}:${ev.start_place}`,
          { slug: ev.slug, source_key: ev.source_key },
        ])
      );

    expect(forward.find((ev) => ev.club_acp_code === '520006')?.slug).toBe(
      '2027-520006-spring-express-200-0417'
    );
    expect(forward.find((ev) => ev.club_acp_code === '520010')?.slug).toBe(
      '2027-520010-spring-express-200-0417'
    );
    expect(byClubAndPlace(reversed)).toEqual(byClubAndPlace(forward));

    const existingEntries = [
      {
        id: 'evt-vitebsk',
        slug: '2027-520006-spring-express-200-0417',
        data: {
          club_acp_code: '520006',
          name: 'Весенний экспресс',
          season_year: 2027,
          type: 'brevet',
          distances_km: ['200'],
          date_start: '2027-04-17',
          announcement_url: 'https://example.org/manual-vitebsk',
        },
      },
      {
        id: 'evt-polotsk',
        slug: '2027-520010-spring-express-200-0417',
        data: {
          club_acp_code: '520010',
          name: 'Весенний экспресс',
          season_year: 2027,
          type: 'brevet',
          distances_km: ['200'],
          date_start: '2027-04-17',
          announcement_url: 'https://example.org/manual-polotsk',
        },
      },
    ];

    const matched = reconcileSheetEvents(reversed, existingEntries);
    const vitebskEvent = reversed.find((ev) => ev.club_acp_code === '520006');
    const polotskEvent = reversed.find((ev) => ev.club_acp_code === '520010');
    expect(matched.get(vitebskEvent)?.id).toBe('evt-vitebsk');
    expect(matched.get(polotskEvent)?.id).toBe('evt-polotsk');
  });

  it('reconciles rescheduled rides in place by source_key and legacy base identity', () => {
    const header =
      'День,Месяц,Дата,КМ,Клуб,Город,Инициатор,е-адрес,Наименование,Анонс,Омологации,Трек,Комментарий,,,,';
    // Previously April 10 ride got rescheduled to June 10, while May 10 stay-put ride stays on May 10.
    const sheetEvents = parseSheetRows(
      parseCsvText(
        [
          header,
          'Сб,05,10.05.2027,200,BY520001,Минск,,,Весенний,,,,,,,,Spring 200',
          'Чт,06,10.06.2027,200,BY520001,Минск,,,Весенний,,,,,,,,Spring 200',
          'Сб,07,24.07.2027,200,BY520015,Гомель,,,Полесье,,,,,,,,Polesie 200',
        ].join('\n')
      )
    );

    const existingEntries = [
      {
        id: 'evt-siabry-1-rescheduled',
        slug: '2027-520001-spring-200-200-0410',
        data: {
          club_acp_code: '520001',
          name: 'Весенний',
          season_year: 2027,
          type: 'brevet',
          distances_km: ['200'],
          date_start: '2027-04-10',
          date_end: '2027-04-11',
          source_key: '2027|520001|brevet|200|vesennij#1',
          announcement_url: 'https://rbel.by/posts/spring-1',
        },
      },
      {
        id: 'evt-siabry-2-unchanged',
        slug: '2027-520001-spring-200-200-0510',
        data: {
          club_acp_code: '520001',
          name: 'Весенний',
          season_year: 2027,
          type: 'brevet',
          distances_km: ['200'],
          date_start: '2027-05-10',
          source_key: '2027|520001|brevet|200|vesennij#2',
          announcement_url: 'https://rbel.by/posts/spring-2',
        },
      },
      {
        id: 'evt-gomel-legacy',
        slug: '2027-polesie-200-200-0710',
        data: {
          club_acp_code: '520015',
          name: 'Полесье',
          season_year: 2027,
          type: 'brevet',
          distances_km: ['200'],
          date_start: '2027-07-10',
          results_url: 'https://vk.com/legacy-polesie',
        },
      },
      {
        id: 'evt-external-cycling',
        slug: '2027-arf-naliboki',
        data: {
          club_acp_code: '520015',
          type: 'cycling',
          name: 'Полесье',
          season_year: 2027,
          distances_km: ['200'],
          date_start: '2027-07-24',
        },
      },
    ];

    const matched = reconcileSheetEvents(sheetEvents, existingEntries);
    const mayEvent = sheetEvents.find((ev) => ev.date_start === '2027-05-10');
    const juneEvent = sheetEvents.find((ev) => ev.date_start === '2027-06-10');
    const gomelEvent = sheetEvents.find((ev) => ev.club_acp_code === '520015');

    expect(matched.get(mayEvent)?.id).toBe('evt-siabry-2-unchanged');
    expect(matched.get(juneEvent)?.id).toBe('evt-siabry-1-rescheduled');
    expect(matched.get(gomelEvent)?.id).toBe('evt-gomel-legacy');

    const rescheduledMerge = mergeEventWithExisting(
      juneEvent,
      matched.get(juneEvent).data,
      { overwrite: false }
    );
    expect(rescheduledMerge.changed).toBe(true);
    expect(rescheduledMerge.data.date_start).toBe('2027-06-10');
    expect(rescheduledMerge.data.date_end).toBe('2027-06-11');
    expect(rescheduledMerge.data.announcement_url).toBe(
      'https://rbel.by/posts/spring-1'
    );
    expect(rescheduledMerge.data.source_key).toBe(juneEvent.source_key);
  });

  it('prefers ride identity over shared announcement URLs and requires unambiguous ride-level URL matches', () => {
    const header =
      'День,Месяц,Дата,КМ,Клуб,Город,Инициатор,е-адрес,Наименование,Анонс,Омологации,Трек,Комментарий,,,,';
    const sharedExisting = [
      {
        id: 'evt-versta-600',
        slug: '2027-poezdka-po-oblasti',
        data: {
          club_acp_code: '520010',
          name: 'Поездка по области',
          season_year: 2027,
          type: 'brevet',
          distances_km: ['600'],
          date_start: '2027-06-19',
          announcement_url: 'http://versta.by/brevets.html',
          track_url: 'https://nakarte.me/#600',
        },
      },
      {
        id: 'evt-versta-200',
        slug: '2027-osvejskij',
        data: {
          club_acp_code: '520010',
          name: 'Освейский',
          season_year: 2027,
          type: 'brevet',
          distances_km: ['200'],
          date_start: '2027-07-31',
          announcement_url: 'http://versta.by/brevets.html',
          track_url: 'https://nakarte.me/#200',
        },
      },
    ];

    // 1. Both rides move by 1 day without source_key while sharing versta.by URL:
    // strong ride identity matches each ride to its own record (no 200 <-> 600 cross-match).
    const movedSheet = parseSheetRows(
      parseCsvText(
        [
          header,
          'Вс,06,20.06.2027,600,BY520010,Новополоцк,,,Поездка по области,http://versta.by/brevets.html,,,,,,,',
          'Вс,08,01.08.2027,200,BY520010,Новополоцк,,,Освейский,http://versta.by/brevets.html,,,,,,,',
        ].join('\n')
      )
    );
    const movedMatches = reconcileSheetEvents(movedSheet, sharedExisting);
    const moved600 = movedSheet.find((ev) => ev.distances_km.includes('600'));
    const moved200 = movedSheet.find((ev) => ev.distances_km.includes('200'));
    expect(movedMatches.get(moved600)?.id).toBe('evt-versta-600');
    expect(movedMatches.get(moved200)?.id).toBe('evt-versta-200');

    // 2. When shared-URL rides are both moved and renamed, neither falsely claims via the shared URL.
    const renamedMovedSheet = parseSheetRows(
      parseCsvText(
        [
          header,
          'Вс,06,20.06.2027,600,BY520010,Новополоцк,,,Новый маршрут 600,http://versta.by/brevets.html,,,,,,,',
          'Вс,08,01.08.2027,200,BY520010,Новополоцк,,,Новый маршрут 200,http://versta.by/brevets.html,,,,,,,',
        ].join('\n')
      )
    );
    const renamedMovedMatches = reconcileSheetEvents(
      renamedMovedSheet,
      sharedExisting
    );
    expect(renamedMovedMatches.size).toBe(0);

    // 3. A unique ride-specific URL matches when rescheduled & renamed only if type and distances also match.
    const uniqueExisting = [
      {
        id: 'evt-unique-200',
        slug: '2027-poehali-200',
        data: {
          club_acp_code: '520001',
          name: 'Старое название',
          season_year: 2027,
          type: 'brevet',
          distances_km: ['200'],
          date_start: '2027-04-10',
          announcement_url: 'https://poehali.net/event/1111/',
        },
      },
    ];
    const matchingDistSheet = parseSheetRows(
      parseCsvText(
        [
          header,
          'Сб,04,17.04.2027,200,BY520001,Минск,,,Новое название,https://poehali.net/event/1111/,,,,,,,',
        ].join('\n')
      )
    );
    expect(
      reconcileSheetEvents(matchingDistSheet, uniqueExisting).get(
        matchingDistSheet[0]
      )?.id
    ).toBe('evt-unique-200');

    const mismatchedDistSheet = parseSheetRows(
      parseCsvText(
        [
          header,
          'Сб,04,17.04.2027,600,BY520001,Минск,,,Новое название,https://poehali.net/event/1111/,,,,,,,',
        ].join('\n')
      )
    );
    expect(reconcileSheetEvents(mismatchedDistSheet, uniqueExisting).size).toBe(
      0
    );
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
      source_key: '2027|520001|brevet|200|spring-200#1',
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
      source_key: '2027|520001|brevet|200|spring-200#1',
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
