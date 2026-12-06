import { Code, ConnectError, createRouterTransport } from '@connectrpc/connect';
import seedData from '../../../.emdash/seed.json';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublicService } from '../brevly';
import { useTranslations } from '../../i18n/utils';
import {
  filterDirectoryEvents,
  isFestOpenNow,
  listDirectoryClubs,
  listDirectoryEvents,
  listExternalDirectoryClubs,
  listExternalDirectoryEvents,
  parseEmDashExternalClubs,
  parseEmDashExternalEvents,
  parseExternalClubsArray,
  parseExternalEventsArray,
  resolveDirectoryEventPresentation,
  type DirectoryEvent,
  type ExternalClub,
  type ExternalEvent,
} from './index';

function buildTestTransport(options?: {
  clubs?: Array<{
    id: string;
    name: string;
    code?: string;
    eventsCount: number;
    nextStartDate?: string;
  }>;
  events?: Array<{
    id: string;
    name: string;
    type: string;
    status: string;
    dateStart: string;
    dateEnd?: string;
    distanceKm?: number;
    tracks?: Array<{
      name?: string;
      distanceKm: number;
      startPlace?: string;
    }>;
    clubId: string;
    clubName: string;
    clubCode?: string;
    registrationOpensAt?: string;
    registrationClosesAt?: string;
  }>;
  region?: {
    seasonYear: number;
    clubsCount: number;
    upcomingEventsCount: number;
    activeEventsCount: number;
  };
}) {
  const clubs = options?.clubs ?? [];
  const events = options?.events ?? [];
  const region = options?.region ?? {
    seasonYear: 2027,
    clubsCount: clubs.length,
    upcomingEventsCount: 1,
    activeEventsCount: 1,
  };

  return createRouterTransport(({ service }) => {
    service(PublicService, {
      getRegion() {
        return {
          region: {
            code: 'by',
            name: 'Randonneurs Belarus',
            seasonYear: region.seasonYear,
            clubsCount: region.clubsCount,
            upcomingEventsCount: region.upcomingEventsCount,
            activeEventsCount: region.activeEventsCount,
            publicUrl: 'https://brevly.app/by',
          },
        };
      },
      listClubs() {
        return {
          clubs: clubs.map((c) => ({
            id: c.id,
            name: c.name,
            regionCode: 'by',
            eventsCount: c.eventsCount,
            ...(c.nextStartDate ? { nextStartDate: c.nextStartDate } : {}),
            publicUrl: `https://brevly.app/by/clubs/${c.id}`,
          })),
        };
      },
      getClub(req) {
        const match = clubs.find((c) => c.id === req.id);
        return {
          club: match
            ? {
                id: match.id,
                name: match.name,
                ...(match.code ? { code: match.code } : {}),
                regionCode: 'by',
                createdAt: '2022-01-01T00:00:00Z',
                publicUrl: `https://brevly.app/by/clubs/${match.id}`,
              }
            : undefined,
          upcomingEvents: [],
          pastEvents: [],
        };
      },
      listEvents() {
        return {
          events: events.map((ev) => ({
            id: ev.id,
            name: ev.name,
            type: ev.type,
            status: ev.status,
            regionCode: 'by',
            window: {
              dateStart: ev.dateStart,
              dateEnd: ev.dateEnd ?? ev.dateStart,
            },
            tracks: ev.tracks
              ? ev.tracks.map((track, index) => ({
                  id: `trk-${ev.id}-${index}`,
                  name: track.name ?? ev.name,
                  distanceKm: track.distanceKm,
                  controls: track.startPlace
                    ? [{ name: track.startPlace, distanceKm: 0 }]
                    : [],
                }))
              : [
                  {
                    id: `trk-${ev.id}`,
                    name: ev.name,
                    distanceKm: ev.distanceKm ?? 200,
                    controls: [],
                  },
                ],
            club: ev.clubName,
            clubInfo: {
              id: ev.clubId,
              name: ev.clubName,
              ...(ev.clubCode ? { code: ev.clubCode } : {}),
              regionCode: 'by',
              createdAt: '2022-01-01T00:00:00Z',
              publicUrl: `https://brevly.app/by/clubs/${ev.clubId}`,
            },
            ...(ev.registrationOpensAt
              ? { registrationOpensAt: ev.registrationOpensAt }
              : {}),
            ...(ev.registrationClosesAt
              ? { registrationClosesAt: ev.registrationClosesAt }
              : {}),
            publicUrl: `https://brevly.app/by/events/${ev.id}`,
            registerUrl: `https://brevly.app/events/${ev.id}/register`,
          })),
        };
      },
    });
  });
}

describe('Directory schemas & EmDash parsers', () => {
  it('validates external clubs and events and parses EmDash entries', () => {
    const seededClubs = parseEmDashExternalClubs(
      seedData.content.external_clubs
    );
    expect(seededClubs.length).toBe(11);
    expect(seededClubs[0]).toEqual({
      acpCode: '520001',
      name: 'Siabry Randonneurs',
      city: 'Минск',
      ridersCount: 92,
      seasonKm: 78100,
      syncEvents: true,
    });
    expect(
      seededClubs.reduce((sum, club) => sum + (club.seasonKm ?? 0), 0)
    ).toBe(176500);
    for (const code of ['520003', '520005']) {
      const inactive = seededClubs.find((club) => club.acpCode === code);
      expect(inactive?.ridersCount).toBeUndefined();
      expect(inactive?.seasonKm).toBeUndefined();
    }

    const coercedClubs = parseEmDashExternalClubs([
      {
        id: 'club-1',
        slug: 'club-520002',
        data: {
          acp_code: '520002',
          name: 'Siabry Randonneurs',
          city: 'Minsk',
          riders_count: '128',
          season_km: 61000,
          external_url: 'https://forum.poehali.net/',
          sync_events: 0,
        },
      },
      {
        id: 'club-bad',
        slug: 'club-invalid',
        data: { acp_code: 'invalid', name: 'Broken' },
      },
    ]);
    expect(coercedClubs).toEqual([
      {
        acpCode: '520002',
        name: 'Siabry Randonneurs',
        city: 'Minsk',
        ridersCount: 128,
        seasonKm: 61000,
        externalUrl: 'https://forum.poehali.net/',
        syncEvents: false,
      },
    ]);

    expect(() =>
      parseExternalClubsArray([
        { acpCode: '520002', name: 'Club A', ridersCount: -1 },
      ])
    ).toThrow();
    expect(() =>
      parseExternalClubsArray([
        { acpCode: '520002', name: 'Club A', seasonKm: 12.5 },
      ])
    ).toThrow();

    const events = parseEmDashExternalEvents([
      {
        id: 'ev-1',
        slug: '2027-spring-200',
        data: {
          club_acp_code: '520002',
          name: 'Весенний 200',
          name_en: 'Spring 200',
          season_year: '2027',
          type: 'brevet',
          date_start: '2027-04-17',
          date_end: '',
          distances_km: ['200', '300'],
          announcement_url: null,
          track_url: 'https://nakarte.me/#m=10/53.9/27.5',
        },
      },
      {
        id: 'ev-invalid',
        slug: '2027-bad',
        data: { club_acp_code: '520002', name: 'Bad Date' },
      },
      {
        id: 'ev-2',
        slug: '2027-vkatka-100',
        data: {
          club_acp_code: '520001',
          name: 'Вкатка 100',
          season_year: 2027,
          type: 'brevet',
          acp_sanctioned: 0,
          date_start: '2027-04-10',
          distances_km: ['100'],
        },
      },
      {
        id: 'ev-3',
        slug: '2027-naliboki',
        data: {
          organizer: 'ARF',
          name: 'Налибоки',
          name_en: 'Naliboki',
          season_year: 2027,
          type: 'cycling',
          date_start: '2027-06-12',
          distances_km: ['200'],
        },
      },
      {
        id: 'ev-bad-no-club',
        slug: 'bad-brevet-without-club',
        data: {
          name: 'Broken Brevet',
          season_year: 2027,
          type: 'brevet',
          date_start: '2027-05-01',
          distances_km: ['200'],
        },
      },
    ]);
    expect(events).toEqual([
      {
        slug: '2027-spring-200',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'Весенний 200',
        nameEn: 'Spring 200',
        type: 'brevet',
        dateStart: '2027-04-17',
        distancesKm: [200, 300],
        status: 'scheduled',
        trackUrl: 'https://nakarte.me/#m=10/53.9/27.5',
      },
      {
        slug: '2027-vkatka-100',
        seasonYear: 2027,
        clubAcpCode: '520001',
        name: 'Вкатка 100',
        type: 'brevet',
        acpSanctioned: false,
        dateStart: '2027-04-10',
        distancesKm: [100],
        status: 'scheduled',
      },
      {
        slug: '2027-naliboki',
        seasonYear: 2027,
        organizer: 'ARF',
        name: 'Налибоки',
        nameEn: 'Naliboki',
        type: 'cycling',
        dateStart: '2027-06-12',
        distancesKm: [200],
        status: 'scheduled',
      },
    ]);
  });

  it('rejects duplicate acpCodes, duplicate slugs, invalid calendar dates, reversed windows, and non-http URLs', () => {
    expect(() =>
      parseExternalClubsArray([
        { acpCode: '520002', name: 'Club A' },
        { acpCode: '520002', name: 'Club B' },
      ])
    ).toThrow(/Duplicate external club acpCode/);

    expect(() =>
      parseExternalClubsArray([
        {
          acpCode: '520002',
          name: 'Club A',
          externalUrl: 'javascript:alert(1)',
        },
      ])
    ).toThrow();

    expect(() =>
      parseExternalEventsArray([
        {
          slug: 'bad-date',
          seasonYear: 2027,
          clubAcpCode: '520002',
          name: 'Feb 30',
          type: 'brevet',
          dateStart: '2027-02-30',
          distancesKm: [200],
        },
      ])
    ).toThrow();

    expect(() =>
      parseExternalEventsArray([
        {
          slug: 'bad-range',
          seasonYear: 2027,
          clubAcpCode: '520002',
          name: 'Backwards Fest',
          type: 'fest',
          dateStart: '2027-06-10',
          dateEnd: '2027-06-05',
          distancesKm: [200],
        },
      ])
    ).toThrow();

    expect(() =>
      parseExternalEventsArray([
        {
          slug: 'dup-slug',
          seasonYear: 2027,
          clubAcpCode: '520002',
          name: 'First',
          type: 'brevet',
          dateStart: '2027-05-01',
          distancesKm: [200],
        },
        {
          slug: 'dup-slug',
          seasonYear: 2027,
          clubAcpCode: '520002',
          name: 'Second',
          type: 'brevet',
          dateStart: '2027-05-02',
          distancesKm: [300],
        },
      ])
    ).toThrow(/Duplicate external event slug/);
  });
});

describe('Directory clubs merger — sorting, deduplication & auto-derived stats', () => {
  it('sorts strictly by ACP code with zero Brevly ranking bias and deduplicates in favor of Brevly', async () => {
    const transport = buildTestTransport({
      clubs: [
        {
          id: '2100000000010',
          name: 'Polesie Randonneurs',
          code: '520010',
          eventsCount: 4,
          nextStartDate: '2027-05-22',
        },
        {
          id: '2100000000001',
          name: 'Eight Cycling Club',
          code: '520001',
          eventsCount: 6,
          nextStartDate: '2027-04-10',
        },
      ],
    });

    const externalClubs: ExternalClub[] = [
      {
        acpCode: '520002',
        name: 'Siabry Randonneurs',
        city: 'Minsk',
        externalUrl: 'https://forum.poehali.net/siabry',
      },
      {
        acpCode: '520010',
        name: 'Polesie Legacy Entry',
        city: 'Gomel',
      },
      {
        acpCode: '520015',
        name: 'Brest Randonneurs',
        city: 'Brest',
      },
    ];

    const externalEvents: ExternalEvent[] = [
      {
        slug: '2027-siabry-finished',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'Autumn 200',
        type: 'brevet',
        dateStart: '2026-11-15',
        distancesKm: [200],
        status: 'scheduled',
        resultsUrl: 'https://forum.poehali.net/results',
      },
      {
        slug: '2027-siabry-upcoming',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'Spring 200',
        type: 'brevet',
        dateStart: '2027-04-17',
        distancesKm: [200],
        status: 'scheduled',
      },
      {
        slug: '2027-siabry-cancelled',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'Winter 200',
        type: 'brevet',
        dateStart: '2027-03-01',
        distancesKm: [200],
        status: 'cancelled',
      },
      {
        slug: '2027-polesie-early-external',
        seasonYear: 2027,
        clubAcpCode: '520010',
        name: 'Early Polesie 200',
        type: 'brevet',
        dateStart: '2027-03-20',
        distancesKm: [200],
        status: 'scheduled',
      },
    ];

    const result = await listDirectoryClubs(
      { locale: 'en', now: new Date('2027-04-01T10:00:00Z') },
      {
        isProd: true,
        transport,
        externalClubs,
        externalEvents,
      }
    );

    expect(result.brevlyAvailable).toBe(true);
    expect(
      result.data.map((c) => `${c.acpCode}:${c.source}:${c.name}`)
    ).toEqual([
      '520001:brevly:Eight Cycling Club',
      '520002:external:Siabry Randonneurs',
      '520010:brevly:Polesie Randonneurs',
      '520015:external:Brest Randonneurs',
    ]);

    const siabry = result.data[1];
    expect(siabry.eventsCount).toBe(3);
    expect(siabry.nextStartDate).toBe('2027-04-17');

    // Migrated club event stays visible in listDirectoryEvents with Brevly club's current name.
    const eventsResult = await listDirectoryEvents(
      { locale: 'en', now: new Date('2027-04-01T10:00:00Z') },
      { isProd: true, transport, externalClubs, externalEvents }
    );
    const earlyPolesie = eventsResult.data.find(
      (ev) => ev.key === 'event-ext-2027-polesie-early-external'
    );
    expect(earlyPolesie?.clubName).toBe('Polesie Randonneurs');
  });

  it('uses Europe/Minsk day boundaries when computing active external nextStartDate', async () => {
    // 2027-04-16T22:00:00Z is already 2027-04-17T01:00+03:00 in Europe/Minsk.
    const nowMinskApril17 = new Date('2027-04-16T22:00:00Z');
    const result = await listDirectoryClubs(
      { now: nowMinskApril17 },
      {
        isProd: true,
        apiUrl: '',
        externalClubs: [{ acpCode: '520002', name: 'Siabry Randonneurs' }],
        externalEvents: [
          {
            slug: '2027-april-16',
            seasonYear: 2027,
            clubAcpCode: '520002',
            name: 'Yesterday Minsk Time',
            type: 'brevet',
            dateStart: '2027-04-16',
            distancesKm: [200],
            status: 'scheduled',
          },
          {
            slug: '2027-april-17',
            seasonYear: 2027,
            clubAcpCode: '520002',
            name: 'Today Minsk Time',
            type: 'brevet',
            dateStart: '2027-04-17',
            distancesKm: [200],
            status: 'scheduled',
          },
        ],
      }
    );

    expect(result.brevlyAvailable).toBe(false);
    expect(result.data[0].nextStartDate).toBe('2027-04-17');
  });

  it('degrades to external-only clubs when getClub hydration fails with unavailable, preventing duplicate counts', async () => {
    const now = new Date('2027-04-01T10:00:00Z');
    const transport = createRouterTransport(({ service }) => {
      service(PublicService, {
        getRegion() {
          return {
            region: {
              code: 'by',
              name: 'Randonneurs Belarus',
              seasonYear: 2027,
              clubsCount: 1,
              upcomingEventsCount: 1,
              activeEventsCount: 1,
              publicUrl: 'https://brevly.app/by',
            },
          };
        },
        listClubs() {
          return {
            clubs: [
              {
                id: '2100000000010',
                name: 'Polesie Randonneurs',
                regionCode: 'by',
                eventsCount: 4,
                publicUrl: 'https://brevly.app/by/clubs/2100000000010',
              },
            ],
          };
        },
        getClub() {
          throw new ConnectError(
            'getClub cache expired during outage',
            Code.Unavailable
          );
        },
        listEvents() {
          return {
            events: [
              {
                id: '4100000000010',
                name: 'Polesie Brevet 200',
                type: 'brevet',
                status: 'scheduled',
                regionCode: 'by',
                window: { dateStart: '2027-04-17', dateEnd: '2027-04-17' },
                tracks: [
                  {
                    id: 'trk-1',
                    name: '200',
                    distanceKm: 200,
                    controls: [],
                  },
                ],
                club: 'Polesie Randonneurs',
                clubInfo: {
                  id: '2100000000010',
                  name: 'Polesie Randonneurs',
                  code: '520010',
                  regionCode: 'by',
                  createdAt: '2022-01-01T00:00:00Z',
                  publicUrl: 'https://brevly.app/by/clubs/2100000000010',
                },
                publicUrl: 'https://brevly.app/by/events/4100000000010',
                registerUrl: 'https://brevly.app/events/4100000000010/register',
              },
            ],
          };
        },
      });
    });

    const externalClubs: ExternalClub[] = [
      { acpCode: '520002', name: 'Siabry Randonneurs' },
      { acpCode: '520010', name: 'Polesie Legacy Entry' },
    ];
    const externalEvents: ExternalEvent[] = [
      {
        slug: '2027-polesie-external',
        seasonYear: 2027,
        clubAcpCode: '520010',
        name: 'Early Polesie 200',
        type: 'brevet',
        dateStart: '2027-03-20',
        distancesKm: [200],
        status: 'scheduled',
      },
    ];

    const clubsResult = await listDirectoryClubs(
      { locale: 'en', now },
      { isProd: true, transport, externalClubs, externalEvents }
    );
    expect(clubsResult.brevlyAvailable).toBe(false);
    expect(clubsResult.reason).toContain('getClub cache expired');
    expect(clubsResult.data.map((c) => `${c.acpCode}:${c.source}`)).toEqual([
      '520002:external',
      '520010:external',
    ]);

    // Degraded club hydration must not overwrite canonical clubInfo.name learned from ListEvents.
    const eventsResult = await listDirectoryEvents(
      { locale: 'en', now },
      { isProd: true, transport, externalClubs, externalEvents }
    );
    const earlyPolesie = eventsResult.data.find(
      (ev) => ev.key === 'event-ext-2027-polesie-external'
    );
    expect(earlyPolesie?.clubName).toBe('Polesie Randonneurs');
  });

  it('omits clubs whose getClub lookup returns not_found while keeping healthy Brevly clubs', async () => {
    const now = new Date('2027-04-01T10:00:00Z');
    const transport = createRouterTransport(({ service }) => {
      service(PublicService, {
        listClubs() {
          return {
            clubs: [
              {
                id: '2100000000001',
                name: 'Eight Cycling Club',
                regionCode: 'by',
                eventsCount: 3,
                publicUrl: 'https://brevly.app/by/clubs/2100000000001',
              },
              {
                id: '2100000000099',
                name: 'Removed Club',
                regionCode: 'by',
                eventsCount: 1,
                publicUrl: 'https://brevly.app/by/clubs/2100000000099',
              },
            ],
          };
        },
        getClub(req) {
          if (req.id === '2100000000099') {
            throw new ConnectError('Club not found', Code.NotFound);
          }
          return {
            club: {
              id: '2100000000001',
              name: 'Eight Cycling Club',
              code: '520001',
              regionCode: 'by',
              createdAt: '2021-01-15T00:00:00Z',
              publicUrl: 'https://brevly.app/by/clubs/2100000000001',
            },
            upcomingEvents: [],
            pastEvents: [],
          };
        },
      });
    });

    const result = await listDirectoryClubs(
      { locale: 'en', now },
      {
        isProd: true,
        transport,
        externalClubs: [{ acpCode: '520002', name: 'Siabry Randonneurs' }],
        externalEvents: [],
      }
    );

    expect(result.brevlyAvailable).toBe(true);
    expect(result.data.map((c) => `${c.acpCode}:${c.name}`)).toEqual([
      '520001:Eight Cycling Club',
      '520002:Siabry Randonneurs',
    ]);
  });
});

describe('Directory events — 5-step priority state, filtering & cold outage', () => {
  const t = useTranslations('en');

  it('covers all 5 external event priority states without ever emitting an external status badge', async () => {
    const now = new Date('2027-04-05T09:00:00Z');
    const externalClubs: ExternalClub[] = [
      { acpCode: '520002', name: 'Siabry Randonneurs' },
    ];
    const externalEvents: ExternalEvent[] = [
      {
        slug: 'cancelled-linked',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'Cancelled Linked',
        type: 'brevet',
        dateStart: '2027-04-10',
        distancesKm: [200],
        status: 'cancelled',
        announcementUrl: 'https://forum.poehali.net/cancel',
      },
      {
        slug: 'cancelled-static',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'Cancelled Static',
        type: 'brevet',
        dateStart: '2027-04-11',
        distancesKm: [200],
        status: 'postponed',
      },
      {
        slug: 'with-protocol',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'With Protocol',
        type: 'brevet',
        dateStart: '2027-04-04',
        distancesKm: [200],
        status: 'scheduled',
        announcementUrl: 'https://forum.poehali.net/announce',
        resultsUrl: 'https://forum.poehali.net/results',
      },
      {
        slug: 'past-no-results',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'Past Without Protocol',
        type: 'brevet',
        dateStart: '2027-04-03',
        distancesKm: [200],
        status: 'scheduled',
        announcementUrl: 'https://forum.poehali.net/past-topic',
      },
      {
        slug: 'upcoming-linked',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'Upcoming Linked',
        type: 'brevet',
        dateStart: '2027-04-17',
        distancesKm: [200],
        status: 'scheduled',
        announcementUrl: 'https://forum.poehali.net/upcoming',
      },
      {
        slug: 'upcoming-static',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'Upcoming Static',
        type: 'brevet',
        dateStart: '2027-04-24',
        distancesKm: [300],
        status: 'scheduled',
      },
    ];

    const merged = await listDirectoryEvents(
      { locale: 'en', now },
      {
        isProd: true,
        apiUrl: '',
        externalClubs,
        externalEvents,
      }
    );

    expect(merged.brevlyAvailable).toBe(false);
    const bySlug = new Map(
      merged.data.filter((e) => e.source === 'external').map((e) => [e.slug, e])
    );

    expect(
      resolveDirectoryEventPresentation(
        bySlug.get('cancelled-linked')!,
        now,
        'en',
        t
      )
    ).toEqual({
      status: 'cancelled',
      actionKind: 'external',
      href: 'https://forum.poehali.net/cancel',
    });

    expect(
      resolveDirectoryEventPresentation(
        bySlug.get('cancelled-static')!,
        now,
        'en',
        t
      )
    ).toEqual({
      status: 'postponed',
      actionKind: 'none',
    });

    expect(
      resolveDirectoryEventPresentation(
        bySlug.get('with-protocol')!,
        now,
        'en',
        t
      )
    ).toEqual({
      status: 'finished',
      subLabel: 'Results',
      actionKind: 'external',
      href: 'https://forum.poehali.net/results',
    });

    expect(
      resolveDirectoryEventPresentation(
        bySlug.get('past-no-results')!,
        now,
        'en',
        t
      )
    ).toEqual({
      status: 'finished',
      actionKind: 'external',
      href: 'https://forum.poehali.net/past-topic',
    });

    const upcomingLinked = resolveDirectoryEventPresentation(
      bySlug.get('upcoming-linked')!,
      now,
      'en',
      t
    );
    expect(upcomingLinked.status).toBeUndefined();
    expect(upcomingLinked.actionKind).toBe('external');
    expect(upcomingLinked.href).toBe('https://forum.poehali.net/upcoming');
    expect(upcomingLinked.subLabel).toBe('in 12 days');

    const upcomingStatic = resolveDirectoryEventPresentation(
      bySlug.get('upcoming-static')!,
      now,
      'en',
      t
    );
    expect(upcomingStatic.status).toBe('no_announcement');
    expect(upcomingStatic.actionKind).toBe('none');
    expect(upcomingStatic.href).toBeUndefined();
    expect(upcomingStatic.subLabel).toBe('in 19 days');
  });

  it('detects whether a fest window is open now with an active link or Brevly page', () => {
    const now = new Date('2027-06-15T10:00:00Z');
    const externalOpenLinked: DirectoryEvent = {
      source: 'external',
      key: 'event-ext-open-fest',
      slug: 'open-fest',
      seasonYear: 2027,
      name: 'Open Linked Fest',
      type: 'fest',
      dateStart: '2027-06-01',
      dateEnd: '2027-06-30',
      distancesKm: [200],
      clubName: 'MCC',
      clubAcpCode: '520003',
      status: 'scheduled',
      announcementUrl: 'https://example.com/fest',
    };
    const externalNoLink: DirectoryEvent = {
      ...externalOpenLinked,
      key: 'event-ext-unlinked-fest',
      slug: 'unlinked-fest',
      announcementUrl: undefined,
    };
    const externalFutureLinked: DirectoryEvent = {
      ...externalOpenLinked,
      key: 'event-ext-future-fest',
      slug: 'future-fest',
      dateStart: '2027-07-01',
      dateEnd: '2027-07-31',
    };

    expect(isFestOpenNow(externalOpenLinked, now)).toBe(true);
    expect(isFestOpenNow(externalNoLink, now)).toBe(false);
    expect(isFestOpenNow(externalFutureLinked, now)).toBe(false);
  });

  it('filters in memory across Brevly and external events and limits ?open=1 to Brevly open rides', async () => {
    const now = new Date('2027-04-05T10:00:00Z');
    const transport = buildTestTransport({
      clubs: [
        { id: '2100000000001', name: 'ECC', code: '520001', eventsCount: 1 },
      ],
      events: [
        {
          id: '4100000000001',
          name: 'ECC Open 200',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-04-10', // Saturday
          distanceKm: 200,
          clubId: '2100000000001',
          clubName: 'ECC',
          clubCode: '520001',
          registrationOpensAt: '2027-03-01T00:00:00Z',
          registrationClosesAt: '2027-04-09T20:59:00Z',
        },
        {
          id: '4100000000002',
          name: 'ECC Soon 300',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-05-19', // Wednesday
          distanceKm: 300,
          clubId: '2100000000001',
          clubName: 'ECC',
          clubCode: '520001',
          registrationOpensAt: '2027-05-01T00:00:00Z',
          registrationClosesAt: '2027-05-18T20:59:00Z',
        },
      ],
    });

    const externalClubs: ExternalClub[] = [
      { acpCode: '520002', name: 'Siabry Randonneurs' },
    ];
    const externalEvents: ExternalEvent[] = [
      {
        slug: 'ext-april-200',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'External Sat 200',
        type: 'brevet',
        dateStart: '2027-04-17', // Saturday
        distancesKm: [200],
        status: 'scheduled',
      },
      {
        slug: 'ext-summer-fest',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'External Fest',
        type: 'fest',
        dateStart: '2027-05-01',
        dateEnd: '2027-06-30',
        distancesKm: [200, 300],
        status: 'scheduled',
      },
    ];

    const all = await listDirectoryEvents(
      { locale: 'en', now },
      { isProd: true, transport, externalClubs, externalEvents }
    );

    expect(
      filterDirectoryEvents(all.data, { month: '2027-05' }, now, 'en', t).map(
        (e) => e.name
      )
    ).toEqual(['External Fest', 'ECC Soon 300']);

    expect(
      filterDirectoryEvents(all.data, { distance: '300' }, now, 'en', t).map(
        (e) => e.name
      )
    ).toEqual(['External Fest', 'ECC Soon 300']);

    expect(
      filterDirectoryEvents(all.data, { weekends: true }, now, 'en', t).map(
        (e) => e.name
      )
    ).toEqual(['ECC Open 200', 'External Sat 200', 'External Fest']);

    expect(
      filterDirectoryEvents(all.data, { open: true }, now, 'en', t).map(
        (e) => e.name
      )
    ).toEqual(['ECC Open 200']);
  });

  it('includes 1000+ km rides in distance=600plus and 600+/1000+/fleche rides in big=1', async () => {
    const now = new Date('2027-04-05T10:00:00Z');
    const transport = buildTestTransport({
      clubs: [
        { id: '2100000000001', name: 'ECC', code: '520001', eventsCount: 4 },
      ],
      events: [
        {
          id: '4100000000011',
          name: 'Spring 300',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-05-01',
          distanceKm: 300,
          clubId: '2100000000001',
          clubName: 'ECC',
          clubCode: '520001',
        },
        {
          id: '4100000000012',
          name: 'Summer 600',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-06-12',
          distanceKm: 600,
          clubId: '2100000000001',
          clubName: 'ECC',
          clubCode: '520001',
        },
        {
          id: '4100000000013',
          name: 'Polesie 1000',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-08-07',
          distanceKm: 1000,
          clubId: '2100000000001',
          clubName: 'ECC',
          clubCode: '520001',
        },
        {
          id: '4100000000014',
          name: 'Belarus Fleche',
          type: 'fleche',
          status: 'scheduled',
          dateStart: '2027-05-22',
          distanceKm: 360,
          clubId: '2100000000001',
          clubName: 'ECC',
          clubCode: '520001',
        },
      ],
    });

    const all = await listDirectoryEvents(
      { locale: 'en', now },
      { isProd: true, transport, externalClubs: [], externalEvents: [] }
    );

    expect(
      filterDirectoryEvents(
        all.data,
        { distance: '600plus' },
        now,
        'en',
        t
      ).map((e) => e.name)
    ).toEqual(['Summer 600', 'Polesie 1000']);

    expect(
      filterDirectoryEvents(all.data, { big: true }, now, 'en', t).map(
        (e) => e.name
      )
    ).toEqual(['Belarus Fleche', 'Summer 600', 'Polesie 1000']);
  });
});

describe('Directory sample fixtures & production guard', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('includes sample external clubs/events when BREVLY_FIXTURES=1 in non-prod and ignores them in prod', async () => {
    vi.stubEnv('BREVLY_FIXTURES', '1');
    vi.stubEnv('BREVLY_API_URL', '');

    const fixtureClubs = await listDirectoryClubs(
      { locale: 'en', now: new Date('2027-04-01T10:00:00Z') },
      { isProd: false, brevlyFixtures: '1', apiUrl: '' }
    );
    expect(fixtureClubs.brevlyAvailable).toBe(true);
    expect(fixtureClubs.data.map((c) => `${c.acpCode}:${c.source}`)).toEqual([
      '520001:brevly',
      '520002:external',
      '520004:external',
      '520010:brevly',
      '520016:brevly',
      '520017:brevly', // deduplicated over SAMPLE_EXTERNAL_CLUBS' 520017 legacy entry
    ]);

    const prodClubs = await listDirectoryClubs(
      { locale: 'en' },
      { isProd: true, brevlyFixtures: '1', apiUrl: '' }
    );
    expect(prodClubs.brevlyAvailable).toBe(false);
    expect(prodClubs.data).toEqual([]);
  });

  it('propagates external ridersCount/seasonKm and backfills city onto ACP-matched Brevly clubs without copying stats', async () => {
    const transport = buildTestTransport({
      clubs: [
        {
          id: '2100000000001',
          name: 'Eight Cycling Club',
          code: '520001',
          eventsCount: 4,
          nextStartDate: '2027-05-02',
        },
      ],
    });
    const externalClubs: ExternalClub[] = [
      {
        acpCode: '520001',
        name: 'ECC Legacy',
        city: 'Minsk',
        ridersCount: 999,
        seasonKm: 99000,
      },
      {
        acpCode: '520002',
        name: 'Siabry Randonneurs',
        city: 'Gomel',
        ridersCount: 128,
        seasonKm: 61000,
      },
    ];
    const result = await listDirectoryClubs(
      { locale: 'en', now: new Date('2027-04-01T10:00:00Z') },
      { isProd: true, transport, externalClubs, externalEvents: [] }
    );

    const brevlyClub = result.data.find((c) => c.acpCode === '520001');
    const externalClub = result.data.find((c) => c.acpCode === '520002');
    expect(brevlyClub?.city).toBe('Minsk');
    expect(brevlyClub?.ridersCount).toBeUndefined();
    expect(brevlyClub?.seasonKm).toBeUndefined();
    expect(externalClub?.city).toBe('Gomel');
    expect(externalClub?.ridersCount).toBe(128);
    expect(externalClub?.seasonKm).toBe(61000);
  });

  it('reads sorted external clubs and events asynchronously without Brevly RPC calls and resolves nameEn on English locale', async () => {
    const clubs = await listExternalDirectoryClubs(
      {
        seasonYear: 2027,
        now: new Date('2027-01-01T00:00:00Z'),
      },
      { isProd: false, brevlyFixtures: '1', apiUrl: '' }
    );
    const eventsRu = await listExternalDirectoryEvents(
      2027,
      { locale: 'ru' },
      {
        isProd: true,
        apiUrl: '',
        externalClubs: [{ acpCode: '520002', name: 'Siabry Randonneurs' }],
        externalEvents: [
          {
            slug: '2027-spring-200',
            seasonYear: 2027,
            clubAcpCode: '520002',
            name: 'Весенний экспресс',
            nameEn: 'Spring Express',
            type: 'brevet',
            dateStart: '2027-04-17',
            distancesKm: [200],
            status: 'scheduled',
          },
        ],
      }
    );
    const eventsEn = await listExternalDirectoryEvents(
      2027,
      { locale: 'en' },
      {
        isProd: true,
        apiUrl: '',
        externalClubs: [{ acpCode: '520002', name: 'Siabry Randonneurs' }],
        externalEvents: [
          {
            slug: '2027-spring-200',
            seasonYear: 2027,
            clubAcpCode: '520002',
            name: 'Весенний экспресс',
            nameEn: 'Spring Express',
            type: 'brevet',
            dateStart: '2027-04-17',
            distancesKm: [200],
            status: 'scheduled',
          },
        ],
      }
    );
    expect(clubs.length).toBeGreaterThan(0);
    expect(eventsRu[0].name).toBe('Весенний экспресс');
    expect(eventsEn[0].name).toBe('Spring Express');
    expect(clubs.every((club) => club.source === 'external')).toBe(true);
    expect(eventsEn.every((event) => event.source === 'external')).toBe(true);
    expect(clubs.map((club) => club.acpCode)).toEqual(
      [...clubs.map((club) => club.acpCode)].sort()
    );
  });

  it('suppresses duplicate external events when Brevly already hosts the same club, date, and distance', async () => {
    const transport = buildTestTransport({
      clubs: [
        { id: '2100000000001', name: 'Siabry', code: '520001', eventsCount: 1 },
      ],
      events: [
        {
          id: '4100000000099',
          name: 'Spring 200 (Brevly)',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-04-17',
          distanceKm: 200,
          clubId: '2100000000001',
          clubName: 'Siabry',
          clubCode: '520001',
        },
      ],
    });
    const externalClubs: ExternalClub[] = [
      { acpCode: '520001', name: 'Siabry' },
      { acpCode: '520002', name: 'Minsk' },
    ];
    const externalEvents: ExternalEvent[] = [
      {
        slug: '2027-siabry-dup',
        seasonYear: 2027,
        clubAcpCode: '520001',
        name: 'Spring 200 (External Copy)',
        type: 'brevet',
        dateStart: '2027-04-17',
        distancesKm: [200],
        status: 'scheduled',
      },
      {
        slug: '2027-minsk-same-day',
        seasonYear: 2027,
        clubAcpCode: '520002',
        name: 'Minsk 200',
        type: 'brevet',
        dateStart: '2027-04-17',
        distancesKm: [200],
        status: 'scheduled',
      },
    ];

    const merged = await listDirectoryEvents(
      { locale: 'en', now: new Date('2027-04-01T00:00:00Z') },
      { isProd: true, transport, externalClubs, externalEvents }
    );

    expect(merged.data.map((ev) => ev.name)).toEqual([
      'Minsk 200',
      'Spring 200 (Brevly)',
    ]);
  });

  it('keeps distinct same-club same-date brevets when only another distance is in Brevly', async () => {
    const transport = buildTestTransport({
      clubs: [
        { id: '2100000000001', name: 'Siabry', code: '520001', eventsCount: 1 },
      ],
      events: [
        {
          id: '4100000000101',
          name: 'По Полесью',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-06-26',
          distanceKm: 600,
          clubId: '2100000000001',
          clubName: 'Siabry',
          clubCode: '520001',
        },
      ],
    });
    const externalClubs: ExternalClub[] = [
      { acpCode: '520001', name: 'Siabry' },
    ];
    const externalEvents: ExternalEvent[] = [
      {
        slug: '2027-520001-po-polesyu-600-0626',
        seasonYear: 2027,
        clubAcpCode: '520001',
        name: 'По Полесью',
        type: 'brevet',
        dateStart: '2027-06-26',
        distancesKm: [600],
        startPlace: 'Лунинец',
        status: 'scheduled',
      },
      {
        slug: '2027-520001-pekalinskij-200-0626',
        seasonYear: 2027,
        clubAcpCode: '520001',
        name: 'Пекалинский',
        type: 'brevet',
        dateStart: '2027-06-26',
        distancesKm: [200],
        startPlace: 'Минск',
        status: 'scheduled',
      },
    ];

    const merged = await listDirectoryEvents(
      { locale: 'ru', now: new Date('2027-06-01T00:00:00Z') },
      { isProd: true, transport, externalClubs, externalEvents }
    );

    expect(merged.data.map((ev) => `${ev.source}:${ev.name}`)).toEqual([
      'external:Пекалинский',
      'brevly:По Полесью',
    ]);
  });

  it('disambiguates same-club same-date same-distance brevets without false suppression', async () => {
    const externalClubs: ExternalClub[] = [
      { acpCode: '520001', name: 'Siabry' },
    ];
    const twoSameDayExternal: ExternalEvent[] = [
      {
        slug: '2027-520001-smilovichskij-200-0417',
        seasonYear: 2027,
        clubAcpCode: '520001',
        name: 'Смиловичский',
        nameEn: 'Smilovichi 200',
        type: 'brevet',
        dateStart: '2027-04-17',
        distancesKm: [200],
        startPlace: 'Минск',
        status: 'scheduled',
      },
      {
        slug: '2027-520001-cherez-pripyat-200-0417',
        seasonYear: 2027,
        clubAcpCode: '520001',
        name: 'Через Припять к фонтану Любви',
        type: 'brevet',
        dateStart: '2027-04-17',
        distancesKm: [200],
        startPlace: 'Лунинец',
        status: 'scheduled',
      },
    ];

    // 1. One Brevly event with two 200 km variant tracks matching one ride suppresses only that ride.
    const variantTransport = buildTestTransport({
      clubs: [
        { id: '2100000000001', name: 'Siabry', code: '520001', eventsCount: 1 },
      ],
      events: [
        {
          id: '4100000000102',
          name: 'Смиловичский 200',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-04-17',
          clubId: '2100000000001',
          clubName: 'Siabry',
          clubCode: '520001',
          tracks: [
            {
              name: 'Смиловичский основной',
              distanceKm: 200,
              startPlace: 'Минск (старт)',
            },
            {
              name: 'Смиловичский резервный',
              distanceKm: 203,
              startPlace: 'Минск (старт)',
            },
          ],
        },
      ],
    });
    const matchedOne = await listDirectoryEvents(
      { locale: 'ru', now: new Date('2027-04-01T00:00:00Z') },
      {
        isProd: true,
        transport: variantTransport,
        externalClubs,
        externalEvents: twoSameDayExternal,
      }
    );
    expect(matchedOne.data.map((ev) => `${ev.source}:${ev.name}`)).toEqual([
      'brevly:Смиловичский 200',
      'external:Через Припять к фонтану Любви',
    ]);

    // 2. Start-place match (Minsk alias) also disambiguates when titles differ.
    const placeTransport = buildTestTransport({
      clubs: [
        { id: '2100000000001', name: 'Siabry', code: '520001', eventsCount: 1 },
      ],
      events: [
        {
          id: '4100000000103',
          name: 'Весенний выезд 200',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-04-17',
          clubId: '2100000000001',
          clubName: 'Siabry',
          clubCode: '520001',
          tracks: [{ distanceKm: 200, startPlace: 'Minsk (Start)' }],
        },
      ],
    });
    const matchedByPlace = await listDirectoryEvents(
      { locale: 'en', now: new Date('2027-04-01T00:00:00Z') },
      {
        isProd: true,
        transport: placeTransport,
        externalClubs,
        externalEvents: twoSameDayExternal,
      }
    );
    expect(matchedByPlace.data.map((ev) => `${ev.source}:${ev.name}`)).toEqual([
      'brevly:Весенний выезд 200',
      'external:Через Припять к фонтану Любви',
    ]);

    // 3. One generic Brevly 200 km ride with zero title/place match leaves both external rides intact.
    const ambiguousTransport = buildTestTransport({
      clubs: [
        { id: '2100000000001', name: 'Siabry', code: '520001', eventsCount: 1 },
      ],
      events: [
        {
          id: '4100000000104',
          name: 'Клубная двухсотка',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-04-17',
          distanceKm: 200,
          clubId: '2100000000001',
          clubName: 'Siabry',
          clubCode: '520001',
        },
      ],
    });
    const ambiguous = await listDirectoryEvents(
      { locale: 'ru', now: new Date('2027-04-01T00:00:00Z') },
      {
        isProd: true,
        transport: ambiguousTransport,
        externalClubs,
        externalEvents: twoSameDayExternal,
      }
    );
    expect(ambiguous.data.map((ev) => `${ev.source}:${ev.name}`)).toEqual([
      'brevly:Клубная двухсотка',
      'external:Смиловичский',
      'external:Через Припять к фонтану Любви',
    ]);

    // 4. Two Brevly 200 km events suppress both external 200 km rides even without title/place match.
    const pairedTransport = buildTestTransport({
      clubs: [
        { id: '2100000000001', name: 'Siabry', code: '520001', eventsCount: 2 },
      ],
      events: [
        {
          id: '4100000000105',
          name: 'Первый старт 200',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-04-17',
          distanceKm: 200,
          clubId: '2100000000001',
          clubName: 'Siabry',
          clubCode: '520001',
        },
        {
          id: '4100000000106',
          name: 'Второй старт 200',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-04-17',
          distanceKm: 200,
          clubId: '2100000000001',
          clubName: 'Siabry',
          clubCode: '520001',
        },
      ],
    });
    const bothSuppressed = await listDirectoryEvents(
      { locale: 'ru', now: new Date('2027-04-01T00:00:00Z') },
      {
        isProd: true,
        transport: pairedTransport,
        externalClubs,
        externalEvents: twoSameDayExternal,
      }
    );
    expect(bothSuppressed.data.map((ev) => `${ev.source}:${ev.name}`)).toEqual([
      'brevly:Второй старт 200',
      'brevly:Первый старт 200',
    ]);

    // 5. With activeOnly: true, a cancelled sibling on the same day still guards against wrong suppression.
    const activeOnlyWithCancelledSibling: ExternalEvent[] = [
      { ...twoSameDayExternal[0], status: 'cancelled' },
      twoSameDayExternal[1],
    ];
    const activeOnlyResult = await listDirectoryEvents(
      {
        locale: 'ru',
        activeOnly: true,
        now: new Date('2027-04-01T00:00:00Z'),
      },
      {
        isProd: true,
        transport: variantTransport,
        externalClubs,
        externalEvents: activeOnlyWithCancelledSibling,
      }
    );
    expect(
      activeOnlyResult.data.map((ev) => `${ev.source}:${ev.name}`)
    ).toEqual([
      'brevly:Смиловичский 200',
      'external:Через Припять к фонтану Любви',
    ]);
  });

  it('matches multi-track GPX variance and fleches while isolating event types', async () => {
    const transport = buildTestTransport({
      clubs: [
        { id: '2100000000001', name: 'Siabry', code: '520001', eventsCount: 2 },
      ],
      events: [
        {
          id: '4100000000110',
          name: 'Весенний двойной 200 / 300',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-05-08',
          clubId: '2100000000001',
          clubName: 'Siabry',
          clubCode: '520001',
          tracks: [
            { name: 'Кольцо 200', distanceKm: 203 },
            { name: 'Кольцо 300', distanceKm: 304 },
          ],
        },
        {
          id: '4100000000111',
          name: 'Весенний флеш',
          type: 'fleche',
          status: 'scheduled',
          dateStart: '2027-05-29',
          clubId: '2100000000001',
          clubName: 'Siabry',
          clubCode: '520001',
          tracks: [{ name: 'Команда Минск', distanceKm: 385 }],
        },
      ],
    });
    const externalClubs: ExternalClub[] = [
      { acpCode: '520001', name: 'Siabry' },
    ];
    const externalEvents: ExternalEvent[] = [
      {
        slug: '2027-520001-ext-200-0508',
        seasonYear: 2027,
        clubAcpCode: '520001',
        name: 'Бревет 200',
        type: 'brevet',
        dateStart: '2027-05-08',
        distancesKm: [200],
        status: 'scheduled',
      },
      {
        slug: '2027-520001-ext-300-0508',
        seasonYear: 2027,
        clubAcpCode: '520001',
        name: 'Бревет 300',
        type: 'brevet',
        dateStart: '2027-05-08',
        distancesKm: [300],
        status: 'scheduled',
      },
      {
        slug: '2027-520001-ext-400-0508',
        seasonYear: 2027,
        clubAcpCode: '520001',
        name: 'Дальний 400',
        type: 'brevet',
        dateStart: '2027-05-08',
        distancesKm: [400],
        status: 'scheduled',
      },
      {
        slug: '2027-520001-ext-fest-200-0508',
        seasonYear: 2027,
        clubAcpCode: '520001',
        name: 'Майский фест 200',
        type: 'fest',
        dateStart: '2027-05-08',
        distancesKm: [200],
        status: 'scheduled',
      },
      {
        slug: '2027-520001-ext-fleche-0529',
        seasonYear: 2027,
        clubAcpCode: '520001',
        name: 'Флеш',
        type: 'fleche',
        dateStart: '2027-05-29',
        distancesKm: [360],
        status: 'scheduled',
      },
      {
        slug: '2027-520001-ext-brevet-0529',
        seasonYear: 2027,
        clubAcpCode: '520001',
        name: 'Ошмянская петля',
        type: 'brevet',
        dateStart: '2027-05-29',
        distancesKm: [400],
        status: 'scheduled',
      },
    ];

    const merged = await listDirectoryEvents(
      { locale: 'ru', now: new Date('2027-05-01T00:00:00Z') },
      { isProd: true, transport, externalClubs, externalEvents }
    );

    expect(
      merged.data.map((ev) => `${ev.source}:${ev.type}:${ev.name}`)
    ).toEqual([
      'brevly:brevet:Весенний двойной 200 / 300',
      'external:brevet:Дальний 400',
      'external:fest:Майский фест 200',
      'brevly:fleche:Весенний флеш',
      'external:brevet:Ошмянская петля',
    ]);
  });

  it('respects Belarusian workday transfers and public holidays in weekends=1 filter', async () => {
    const now = new Date('2027-04-05T10:00:00Z');
    const t = useTranslations('en');
    const transport = buildTestTransport({
      clubs: [
        { id: '2100000000001', name: 'ECC', code: '520001', eventsCount: 1 },
      ],
      events: [
        {
          id: '4100000000021',
          name: 'May 8 Workday Brevet',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-05-08',
          distanceKm: 200,
          clubId: '2100000000001',
          clubName: 'ECC',
          clubCode: '520001',
        },
        {
          id: '4100000000022',
          name: 'Radunitsa Holiday Brevet',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-05-11',
          distanceKm: 200,
          clubId: '2100000000001',
          clubName: 'ECC',
          clubCode: '520001',
        },
      ],
    });
    const externalClubs: ExternalClub[] = [
      { acpCode: '520011', name: 'Slonim Randonneurs' },
    ];
    const externalEvents: ExternalEvent[] = [
      {
        slug: '2027-zhirovichskij',
        seasonYear: 2027,
        clubAcpCode: '520011',
        name: 'Жировичский',
        type: 'brevet',
        dateStart: '2027-05-10',
        distancesKm: [200],
        status: 'scheduled',
      },
    ];

    const all = await listDirectoryEvents(
      { locale: 'en', now },
      { isProd: true, transport, externalClubs, externalEvents }
    );

    expect(
      filterDirectoryEvents(all.data, { weekends: true }, now, 'en', t).map(
        (e) => e.name
      )
    ).toEqual(['Жировичский', 'Radunitsa Holiday Brevet']);
  });

  it('includes all events of ACP-coded Brevly clubs (including <200 km non-ACP brevets) and excludes uncoded clubs', async () => {
    const now = new Date('2027-04-01T10:00:00Z');
    const transport = buildTestTransport({
      clubs: [
        { id: '2100000000001', name: 'ECC', code: '520001', eventsCount: 2 },
        { id: '2100000000090', name: 'ARF Cycling', eventsCount: 1 },
      ],
      events: [
        {
          id: '4100000000031',
          name: 'ECC Spring 100',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-04-03',
          distanceKm: 100,
          clubId: '2100000000001',
          clubName: 'ECC',
          clubCode: '520001',
        },
        {
          id: '4100000000032',
          name: 'ECC Brest 200',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-04-17',
          distanceKm: 200,
          clubId: '2100000000001',
          clubName: 'ECC',
          clubCode: '520001',
        },
        {
          id: '4100000000091',
          name: 'ARF Uncoded Gravel',
          type: 'brevet',
          status: 'scheduled',
          dateStart: '2027-06-12',
          distanceKm: 120,
          clubId: '2100000000090',
          clubName: 'ARF Cycling',
        },
      ],
    });
    const externalEvents: ExternalEvent[] = [
      {
        slug: '2027-arf-naliboki',
        seasonYear: 2027,
        organizer: 'ARF',
        name: 'Налибоки',
        nameEn: 'Naliboki Cycling Marathon',
        type: 'cycling',
        dateStart: '2027-06-12',
        distancesKm: [200],
        status: 'scheduled',
      },
    ];

    const clubsResult = await listDirectoryClubs(
      { locale: 'en', now },
      { isProd: true, transport, externalClubs: [], externalEvents }
    );
    expect(clubsResult.data.map((club) => club.name)).toEqual(['ECC']);

    const eventsResult = await listDirectoryEvents(
      { locale: 'en', now },
      { isProd: true, transport, externalClubs: [], externalEvents }
    );
    expect(eventsResult.data.map((ev) => ev.name)).toEqual([
      'ECC Spring 100',
      'ECC Brest 200',
      'Naliboki Cycling Marathon',
    ]);
    expect(eventsResult.data[0].type).toBe('brevet');
    expect(eventsResult.data[0].acpSanctioned).toBe(false);
    expect(eventsResult.data[1].acpSanctioned).toBe(true);
    expect(eventsResult.data[2].type).toBe('cycling');
    expect(eventsResult.data[2].clubName).toBe('ARF');
    expect(eventsResult.data[2].acpSanctioned).toBe(false);
  });
});
