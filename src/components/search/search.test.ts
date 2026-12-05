import { describe, expect, it } from 'vitest';
import type { PublicEvent } from '../../lib/brevly';
import type { DirectoryClub, DirectoryEvent } from '../../lib/directory/types';
import {
  ALL_GROUP_LIMIT,
  MAX_QUERY_LENGTH,
  buildGuideExcerpt,
  buildSearchHref,
  matchDirectoryClubs,
  matchDirectoryEvents,
  matchGuideEntries,
  normalizeQuery,
  parseSearchTab,
  searchSite,
  stripMarkdown,
  tokenizeQuery,
  type SearchableGuideItem,
} from './search';

function makeBrevlyEvent(
  id: string,
  name: string,
  options: {
    type?: 'brevet' | 'fleche' | 'fest';
    dateStart?: string;
    distancesKm?: number[];
    clubName?: string;
    startPlace?: string;
  } = {}
): DirectoryEvent {
  const distancesKm = options.distancesKm ?? [200];
  const type = options.type ?? 'brevet';
  const dateStart = options.dateStart ?? '2027-04-17';
  const clubName = options.clubName ?? 'Eight Cycling Club';
  const startPlace = options.startPlace ?? 'Минск (старт)';

  const publicEvent = {
    id,
    name,
    type,
    club: clubName,
    description: '',
    tracks: distancesKm.map((km, idx) => ({
      id: `trk-${id}-${km}`,
      name: `${name} ${km}`,
      distanceKm: km,
      gpxUrl: '',
      elevationM: 1000,
      controls:
        idx === 0
          ? [
              {
                name: startPlace,
                distanceKm: 0,
                openTimeOffset: '',
                closeTimeOffset: '',
              },
            ]
          : [],
    })),
    window: { dateStart, dateEnd: dateStart },
    registrationOpensAt: '',
    registrationClosesAt: '',
    registrationCount: 10,
    status: 'scheduled',
    regionCode: 'by',
    publicUrl: `https://brevly.app/by/events/${id}`,
    registerUrl: `https://brevly.app/events/${id}/register`,
    announcements: [],
  } as unknown as PublicEvent;

  return {
    source: 'brevly',
    key: `event-${id}`,
    id,
    name,
    type,
    dateStart,
    dateEnd: dateStart,
    distancesKm,
    clubName,
    clubAcpCode: '520001',
    event: publicEvent,
  };
}

function makeExternalEvent(
  slug: string,
  name: string,
  options: {
    type?: 'brevet' | 'fleche' | 'fest';
    dateStart?: string;
    distancesKm?: number[];
    clubName?: string;
    startPlace?: string;
  } = {}
): DirectoryEvent {
  return {
    source: 'external',
    key: `event-ext-${slug}`,
    slug,
    seasonYear: 2027,
    name,
    type: options.type ?? 'brevet',
    dateStart: options.dateStart ?? '2027-05-08',
    dateEnd: options.dateStart ?? '2027-05-08',
    distancesKm: options.distancesKm ?? [300],
    startPlace: options.startPlace ?? 'Гродно',
    clubName: options.clubName ?? 'Hrodna Audax',
    clubAcpCode: '520004',
    status: 'scheduled',
  };
}

function makeGuideItem(
  slug: string,
  title: string,
  description: string,
  body: string,
  order = 1
): SearchableGuideItem {
  return {
    slug,
    locale: 'ru',
    entry: {
      id: slug,
      body,
      data: {
        title,
        description,
        order,
        icon: 'compass',
      },
    },
  };
}

describe('parseSearchTab', () => {
  it('parses known tabs case-insensitively and defaults to all', () => {
    expect(parseSearchTab('events')).toBe('events');
    expect(parseSearchTab(' CLUBS ')).toBe('clubs');
    expect(parseSearchTab('Guide')).toBe('guide');
    expect(parseSearchTab('all')).toBe('all');
    expect(parseSearchTab('riders')).toBe('all');
    expect(parseSearchTab('')).toBe('all');
    expect(parseSearchTab(null)).toBe('all');
    expect(parseSearchTab(undefined)).toBe('all');
  });
});

describe('normalizeQuery & tokenizeQuery', () => {
  it('trims, collapses whitespace, and caps at MAX_QUERY_LENGTH', () => {
    expect(normalizeQuery('   ')).toBe('');
    expect(normalizeQuery(null)).toBe('');
    expect(normalizeQuery('  Minsk   200\t\nkm  ')).toBe('Minsk 200 km');

    const long = 'а'.repeat(MAX_QUERY_LENGTH + 25);
    expect(Array.from(normalizeQuery(long)).length).toBe(MAX_QUERY_LENGTH);
  });

  it('tokenizes Unicode queries into unique folded lowercase tokens', () => {
    expect(tokenizeQuery('  Брэвет  Мінск  200  брэвет ')).toEqual([
      'брэвет',
      'мінск',
      '200',
    ]);
    expect(tokenizeQuery('Flèche Ёж ўзор')).toEqual(['fleche', 'еж', 'ўзор']);
  });
});

describe('stripMarkdown & buildGuideExcerpt', () => {
  it('removes markdown syntax, frontmatter, callouts, links, and tables', () => {
    const md = `---
title: Rules
order: 2
---

## Self-sufficiency

Brevets are **not races**. Check [the calendar](/calendar) or \`GPX\` tracks.

:::tip
Carry *lights* and a vest.
:::

| Distance | Limit |
| -------- | ----- |
| 200 km   | 13h30 |

> Help a rider in trouble.
`;

    const plain = stripMarkdown(md);
    expect(plain).not.toContain('title: Rules');
    expect(plain).not.toContain('##');
    expect(plain).not.toContain(':::tip');
    expect(plain).not.toContain('/calendar');
    expect(plain).not.toContain('|');
    expect(plain).toContain(
      'Self-sufficiency Brevets are not races. Check the calendar or GPX tracks. Carry lights and a vest.'
    );
    expect(plain).toContain('200 km 13h30');
    expect(plain).toContain('Help a rider in trouble.');
  });

  it('builds a ~140-char excerpt centered on the first body match and falls back to description', () => {
    const longBody =
      'Randonneuring began in France more than a century ago with non-competitive endurance rides. Today, riders follow self-sufficiency rules across control points and finish within generous ACP time limits without podium rankings.';

    const excerpt = buildGuideExcerpt(
      longBody,
      ['self-sufficiency'],
      'Fallback description'
    );
    expect(excerpt.length).toBeLessThanOrEqual(145);
    expect(excerpt).toContain('self-sufficiency');
    expect(excerpt.startsWith('…')).toBe(true);
    expect(excerpt.endsWith('…')).toBe(true);

    expect(
      buildGuideExcerpt(longBody, ['nonexistent'], 'Fallback description')
    ).toBe('Fallback description');
  });

  it('skips 1200km and centers excerpt on 200km or falls back when only 1200km exists', () => {
    const longDistanceBody =
      'Super randonnees often cover 1200km or 1200 km across multiple days with mountain passes, sleep stops, and baggage drop points along the route. Most beginners start with a 200km ride in spring before attempting longer ACP qualifiers.';

    const excerptKm = buildGuideExcerpt(
      longDistanceBody,
      ['200km'],
      'Fallback description'
    );
    expect(excerptKm).toContain('200km');
    expect(excerptKm).not.toContain('1200km');

    const excerptCyrillic = buildGuideExcerpt(
      longDistanceBody,
      ['200км'],
      'Fallback description'
    );
    expect(excerptCyrillic).toContain('200km');

    const only1200Body =
      'This guide only discusses 1200km and 1200 km grand randonnees across Europe.';
    expect(
      buildGuideExcerpt(only1200Body, ['200km'], 'Fallback description')
    ).toBe('Fallback description');
    expect(
      buildGuideExcerpt(only1200Body, ['200км'], 'Fallback description')
    ).toBe('Fallback description');
  });
});

describe('matchDirectoryEvents', () => {
  const events: DirectoryEvent[] = [
    makeBrevlyEvent('101', 'Минская кругосветка 200', {
      dateStart: '2027-04-17',
      distancesKm: [200],
      clubName: 'Eight Cycling Club',
      startPlace: 'Минск (старт)',
    }),
    makeExternalEvent('2027-hrodna-300', 'Неманская петля 300', {
      dateStart: '2027-05-08',
      distancesKm: [300],
      clubName: 'Hrodna Audax',
      startPlace: 'Гродно',
    }),
    makeExternalEvent('2027-siabry-fest', 'Летний фест Сябры', {
      type: 'fest',
      dateStart: '2027-06-01',
      distancesKm: [200, 300],
      clubName: 'Siabry Randonneurs',
      startPlace: 'Минск',
    }),
    makeBrevlyEvent('102', 'Белорусский флеш 24ч', {
      type: 'fleche',
      dateStart: '2027-05-22',
      distancesKm: [360],
      clubName: 'Brest Randonneurs',
      startPlace: 'Брест (старт)',
    }),
    makeBrevlyEvent('103', 'Большая петля 1200', {
      dateStart: '2027-07-10',
      distancesKm: [1200],
      clubName: 'Polotsk Randonneurs',
      startPlace: 'Полоцк (старт)',
    }),
  ];

  it('matches distances precisely without confusing 200 with 1200', () => {
    const match200 = matchDirectoryEvents(events, ['200']);
    expect(match200.map((e) => e.key)).toEqual([
      'event-101',
      'event-ext-2027-siabry-fest',
    ]);

    expect(matchDirectoryEvents(events, ['200km']).map((e) => e.key)).toEqual([
      'event-101',
      'event-ext-2027-siabry-fest',
    ]);

    expect(
      matchDirectoryEvents(events, ['200', 'км']).map((e) => e.key)
    ).toEqual(['event-101', 'event-ext-2027-siabry-fest']);

    expect(matchDirectoryEvents(events, ['1200']).map((e) => e.key)).toEqual([
      'event-103',
    ]);
  });

  it('does not match 1200km, 1200 km, 1200км, or 200kmh events when searching 200km or 200км', () => {
    const compactEvents: DirectoryEvent[] = [
      makeBrevlyEvent('201', 'Трансбеларусь 1200km', {
        distancesKm: [1200],
        clubName: 'Polotsk Randonneurs',
        startPlace: 'Полоцк',
      }),
      makeExternalEvent('2027-sr-1200', 'Суперрандонне 1200км', {
        distancesKm: [1200],
        clubName: 'Hrodna Audax',
        startPlace: 'Гродно',
      }),
      makeExternalEvent('2027-spaced-1200', 'Марафон 1200 km', {
        distancesKm: [1200],
        clubName: 'Brest Randonneurs',
        startPlace: 'Брест',
      }),
      makeBrevlyEvent('202', 'Ветер 200kmh тест', {
        distancesKm: [300],
        clubName: 'Eight Cycling Club',
        startPlace: 'Минск',
      }),
      makeBrevlyEvent('203', 'Весенний 200km', {
        distancesKm: [200],
        clubName: 'Eight Cycling Club',
        startPlace: 'Минск',
      }),
      makeExternalEvent('2027-autumn-200', 'Осенний 200 км', {
        distancesKm: [300],
        clubName: 'Siabry Randonneurs',
        startPlace: 'Минск',
      }),
      makeExternalEvent('2027-winter-200', 'Зимний 200км', {
        distancesKm: [300],
        clubName: 'Siabry Randonneurs',
        startPlace: 'Минск',
      }),
    ];

    expect(
      matchDirectoryEvents(compactEvents, ['200km']).map((e) => e.key)
    ).toEqual([
      'event-203',
      'event-ext-2027-autumn-200',
      'event-ext-2027-winter-200',
    ]);

    expect(
      matchDirectoryEvents(compactEvents, ['200км']).map((e) => e.key)
    ).toEqual([
      'event-203',
      'event-ext-2027-autumn-200',
      'event-ext-2027-winter-200',
    ]);
  });

  it('matches trilingual town synonyms and localized event type aliases while preserving order', () => {
    expect(matchDirectoryEvents(events, ['мінск']).map((e) => e.key)).toEqual([
      'event-101',
      'event-ext-2027-siabry-fest',
    ]);

    expect(
      matchDirectoryEvents(events, ['minsk', 'фест']).map((e) => e.key)
    ).toEqual(['event-ext-2027-siabry-fest']);

    expect(matchDirectoryEvents(events, ['fleche']).map((e) => e.key)).toEqual([
      'event-102',
    ]);

    expect(matchDirectoryEvents(events, ['флэш']).map((e) => e.key)).toEqual([
      'event-102',
    ]);

    expect(
      matchDirectoryEvents(events, ['брэвет', 'гродно']).map((e) => e.key)
    ).toEqual(['event-ext-2027-hrodna-300']);
  });
});

describe('matchDirectoryClubs', () => {
  const clubs: DirectoryClub[] = [
    {
      source: 'brevly',
      acpCode: '520001',
      name: 'Eight Cycling Club',
      eventsCount: 4,
      club: {
        id: '2100000000001',
        name: 'Eight Cycling Club',
        regionCode: 'by',
        eventsCount: 4,
        publicUrl: 'https://brevly.app/by/clubs/2100000000001',
      } as DirectoryClub extends { source: 'brevly'; club: infer C }
        ? C
        : never,
    },
    {
      source: 'external',
      acpCode: '520002',
      name: 'Siabry Randonneurs',
      city: 'Minsk',
      eventsCount: 3,
      externalUrl: 'https://forum.poehali.net/',
    },
    {
      source: 'external',
      acpCode: '520004',
      name: 'Hrodna Audax',
      city: 'Hrodna',
      eventsCount: 2,
    },
  ];

  it('matches by name, city, and ACP code without matching 200 inside 520001', () => {
    expect(
      matchDirectoryClubs(clubs, ['520001']).map((c) => c.acpCode)
    ).toEqual(['520001']);
    expect(
      matchDirectoryClubs(clubs, ['acp', '520001']).map((c) => c.acpCode)
    ).toEqual(['520001']);
    expect(
      matchDirectoryClubs(clubs, ['by520002']).map((c) => c.acpCode)
    ).toEqual(['520002']);
    expect(matchDirectoryClubs(clubs, ['мінск']).map((c) => c.acpCode)).toEqual(
      ['520002']
    );
    expect(matchDirectoryClubs(clubs, ['200'])).toEqual([]);
    expect(
      matchDirectoryClubs(
        [
          {
            source: 'external',
            acpCode: '520099',
            name: 'Viciebsk Club',
            city: 'Віцебск',
            eventsCount: 1,
          },
        ],
        ['viciebsk']
      ).map((c) => c.acpCode)
    ).toEqual(['520099']);
  });
});

describe('matchGuideEntries & searchSite', () => {
  const guideItems: SearchableGuideItem[] = [
    makeGuideItem(
      'what-is-a-brevet',
      'What is a brevet',
      'Distances and time limits.',
      'Brevets are 200 km to 1200 km rides registered with ACP.',
      1
    ),
    makeGuideItem(
      'rules',
      'Rules',
      'ACP rules summary.',
      'Self-sufficiency is required between controls. Lights are mandatory.',
      2
    ),
  ];

  const manyEvents: DirectoryEvent[] = Array.from({ length: 7 }, (_, i) =>
    makeBrevlyEvent(String(200 + i), `Minsk Brevet ${i + 1}`, {
      dateStart: `2027-04-0${i + 1}`,
      distancesKm: [200],
      startPlace: 'Минск (старт)',
    })
  );

  it('matches Guide items by title, description, and stripped body', () => {
    const hits = matchGuideEntries(guideItems, ['self-sufficiency']);
    expect(hits.map((h) => h.item.slug)).toEqual(['rules']);
    expect(hits[0].excerpt).toContain('Self-sufficiency');
  });

  it('does not match 1200km or 1200 km guides when searching 200km or 200км', () => {
    const distanceGuides: SearchableGuideItem[] = [
      makeGuideItem(
        'grand-randonnees',
        'Grand Randonnees 1200km',
        'Qualifying for 1200 km events.',
        'Riders prepare for 1200km and 1200км rides across Europe.'
      ),
      makeGuideItem(
        'wind-speed',
        'Wind speed 200kmh',
        'Weather guide.',
        'Gusts up to 200kmh are rare.'
      ),
      makeGuideItem(
        'starter-compact',
        'Starter 200km',
        'First brevet.',
        'Your first 200km brevet builds confidence.'
      ),
      makeGuideItem(
        'starter-spaced',
        'Starter spaced',
        'Distance intro.',
        'Standard opener is 200 km or 200км.'
      ),
    ];

    expect(
      matchGuideEntries(distanceGuides, ['200km']).map((h) => h.item.slug)
    ).toEqual(['starter-compact', 'starter-spaced']);

    expect(
      matchGuideEntries(distanceGuides, ['200км']).map((h) => h.item.slug)
    ).toEqual(['starter-compact', 'starter-spaced']);

    const siteResKm = searchSite({
      query: '200km',
      tab: 'all',
      events: [
        makeBrevlyEvent('301', 'Grand 1200km', { distancesKm: [1200] }),
        makeBrevlyEvent('302', 'Spring 200km', { distancesKm: [200] }),
      ],
      clubs: [],
      guide: distanceGuides,
    });
    expect(siteResKm.events.map((e) => e.key)).toEqual(['event-302']);
    expect(siteResKm.guide.map((g) => g.item.slug)).toEqual([
      'starter-compact',
      'starter-spaced',
    ]);

    const siteResCyrillic = searchSite({
      query: '200км',
      tab: 'all',
      events: [
        makeBrevlyEvent('301', 'Grand 1200км', { distancesKm: [1200] }),
        makeBrevlyEvent('302', 'Spring 200 км', { distancesKm: [200] }),
      ],
      clubs: [],
      guide: distanceGuides,
    });
    expect(siteResCyrillic.events.map((e) => e.key)).toEqual(['event-302']);
    expect(siteResCyrillic.guide.map((g) => g.item.slug)).toEqual([
      'starter-compact',
      'starter-spaced',
    ]);
  });

  it('caps ALL results at ALL_GROUP_LIMIT while keeping full counts and uncapped dedicated tabs', () => {
    const allRes = searchSite({
      query: 'minsk',
      tab: 'all',
      events: manyEvents,
      clubs: [],
      guide: guideItems,
    });
    expect(allRes.eventsTotal).toBe(7);
    expect(allRes.totalCount).toBe(7);
    expect(allRes.displayedEvents).toHaveLength(ALL_GROUP_LIMIT);

    const eventsTabRes = searchSite({
      query: 'minsk',
      tab: 'events',
      events: manyEvents,
      clubs: [],
      guide: guideItems,
    });
    expect(eventsTabRes.displayedEvents).toHaveLength(7);
    expect(eventsTabRes.displayedClubs).toHaveLength(0);
    expect(eventsTabRes.displayedGuide).toHaveLength(0);

    const emptyRes = searchSite({
      query: '   ',
      tab: 'all',
      events: manyEvents,
      clubs: [],
      guide: guideItems,
    });
    expect(emptyRes.totalCount).toBe(0);
    expect(emptyRes.displayedEvents).toHaveLength(0);
  });
});

describe('buildSearchHref', () => {
  it('omits empty q and default all tab', () => {
    expect(buildSearchHref('/search', {})).toBe('/search');
    expect(buildSearchHref('/search', { q: '  ', tab: 'all' })).toBe('/search');
    expect(buildSearchHref('/en/search', { q: 'minsk', tab: 'all' })).toBe(
      '/en/search?q=minsk'
    );
    expect(buildSearchHref('/be/search', { q: '200', tab: 'events' })).toBe(
      '/be/search?q=200&tab=events'
    );
  });
});
