import type { RpcCache, RpcCacheStorage } from './index';
import { createRouterTransport } from '@connectrpc/connect';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BREVLY_RPC_CACHE_NAME,
  Code,
  ConnectError,
  PublicService,
  REGION_CODE,
  createBrevlyClient,
  createInMemoryRpcCacheStorage,
  createTieredRpcCacheStorage,
  getClub,
  getEvent,
  getRegion,
  getRegionShowcase,
  getRegionalRider,
  getRideResult,
  listClubs,
  listEventResults,
  listEventStartlist,
  listEvents,
} from './index';

describe('Brevly client — constants & production/disabled guards', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('pins REGION_CODE to "by"', () => {
    expect(REGION_CODE).toBe('by');
  });

  it('returns unavailable for all 10 RPCs when fixtures and apiUrl are disabled', async () => {
    vi.stubEnv('BREVLY_FIXTURES', '');
    vi.stubEnv('BREVLY_API_URL', '');
    const client = createBrevlyClient({
      isProd: false,
      brevlyFixtures: '',
      apiUrl: '',
    });

    const results = await Promise.all([
      client.getRegion(),
      client.listEvents(),
      client.getEvent({ id: '4100000000001' }),
      client.listEventStartlist({ id: '4100000000001' }),
      client.listClubs(),
      client.getClub({ id: '2100000000001' }),
      client.listEventResults({ eventId: '4100000000001' }),
      client.getRideResult({ id: '6100000000001' }),
      client.getRegionalRider({ riderId: '8100000000001' }),
      client.getRegionShowcase(),
    ]);

    for (const res of results) {
      expect(res.status).toBe('unavailable');
    }
  });

  it('blocks fixtures in production builds even when BREVLY_FIXTURES=1 is set', async () => {
    vi.stubEnv('BREVLY_FIXTURES', '1');
    vi.stubEnv('BREVLY_API_URL', '');

    const results = await Promise.all([
      getRegion(
        { locale: 'ru' },
        { isProd: true, brevlyFixtures: '1', apiUrl: '' }
      ),
      listEvents(
        { locale: 'ru' },
        { isProd: true, brevlyFixtures: '1', apiUrl: '' }
      ),
      getEvent(
        { id: '4100000000001' },
        { isProd: true, brevlyFixtures: '1', apiUrl: '' }
      ),
      listEventStartlist(
        { id: '4100000000001' },
        { isProd: true, brevlyFixtures: '1', apiUrl: '' }
      ),
      listClubs(
        { locale: 'ru' },
        { isProd: true, brevlyFixtures: '1', apiUrl: '' }
      ),
      getClub(
        { id: '2100000000001' },
        { isProd: true, brevlyFixtures: '1', apiUrl: '' }
      ),
      listEventResults(
        { eventId: '4100000000001' },
        { isProd: true, brevlyFixtures: '1', apiUrl: '' }
      ),
      getRideResult(
        { id: '6100000000001' },
        { isProd: true, brevlyFixtures: '1', apiUrl: '' }
      ),
      getRegionalRider(
        { riderId: '8100000000001' },
        { isProd: true, brevlyFixtures: '1', apiUrl: '' }
      ),
      getRegionShowcase(
        { locale: 'ru' },
        { isProd: true, brevlyFixtures: '1', apiUrl: '' }
      ),
    ]);

    for (const res of results) {
      expect(res.status).toBe('unavailable');
    }
  });
});

describe('Brevly client — injected ConnectRPC transport, locale, IDs & error mapping', () => {
  it('pins regionCode="by", forwards locale, and preserves 13-digit string IDs across all 10 RPCs', async () => {
    const sampleClub = {
      id: '2100000000009',
      name: 'Minsk Club',
      regionCode: 'by',
      createdAt: '2026-01-01T00:00:00Z',
      publicUrl: 'https://brevly.app/by/clubs/2100000000009',
    };
    const sampleClubSummary = {
      id: '2100000000009',
      name: 'Minsk Club',
      regionCode: 'by',
      eventsCount: 1,
      publicUrl: 'https://brevly.app/by/clubs/2100000000009',
    };
    const sampleEvent = {
      id: '4100000000009',
      name: 'Test Brevet 200',
      type: 'brevet',
      status: 'scheduled',
      regionCode: 'by',
      publicUrl: 'https://brevly.app/by/events/4100000000009',
      registerUrl: 'https://brevly.app/events/4100000000009/register',
    };
    const sampleEntry = {
      resultId: '6100000000009',
      riderId: '8100000000009',
      riderName: 'Test Rider',
      trackId: 'trk-200',
      distanceKm: 200,
      status: 'finished',
    };

    const recorded = {
      getRegion: [] as Array<{ regionCode: string; locale?: string }>,
      listEvents: [] as Array<Record<string, unknown>>,
      getEvent: [] as Array<{ id: string; locale?: string }>,
      listEventStartlist: [] as Array<{ id: string }>,
      listClubs: [] as Array<{ regionCode?: string; locale?: string }>,
      getClub: [] as Array<{
        id: string;
        regionCode?: string;
        locale?: string;
      }>,
      listEventResults: [] as Array<{
        eventId: string;
        trackId?: string;
        locale?: string;
      }>,
      getRideResult: [] as Array<{ id: string; locale?: string }>,
      getRegionalRider: [] as Array<{
        regionCode: string;
        riderId: string;
        locale?: string;
      }>,
      getRegionShowcase: [] as Array<{ regionCode: string; locale?: string }>,
    };

    const transport = createRouterTransport(({ service }) => {
      service(PublicService, {
        getRegion(req) {
          recorded.getRegion.push({
            regionCode: req.regionCode,
            locale: req.locale,
          });
          return {
            region: {
              code: 'by',
              name: 'Belarus',
              seasonYear: 2027,
              clubsCount: 1,
              upcomingEventsCount: 1,
              activeEventsCount: 1,
              publicUrl: 'https://brevly.app/by',
            },
          };
        },
        listEvents(req) {
          recorded.listEvents.push({
            regionCode: req.regionCode,
            clubId: req.clubId,
            type: req.type,
            month: req.month,
            minDistanceKm: req.minDistanceKm,
            maxDistanceKm: req.maxDistanceKm,
            activeOnly: req.activeOnly,
            locale: req.locale,
          });
          return { events: [sampleEvent] };
        },
        getEvent(req) {
          recorded.getEvent.push({ id: req.id, locale: req.locale });
          return { event: sampleEvent };
        },
        listEventStartlist(req) {
          recorded.listEventStartlist.push({ id: req.id });
          return {
            groups: [{ plannedDate: '2027-04-17', riderNames: ['Test Rider'] }],
          };
        },
        listClubs(req) {
          recorded.listClubs.push({
            regionCode: req.regionCode,
            locale: req.locale,
          });
          return { clubs: [sampleClubSummary] };
        },
        getClub(req) {
          recorded.getClub.push({
            id: req.id,
            regionCode: req.regionCode,
            locale: req.locale,
          });
          return {
            club: sampleClub,
            upcomingEvents: [sampleEvent],
            pastEvents: [],
          };
        },
        listEventResults(req) {
          recorded.listEventResults.push({
            eventId: req.eventId,
            trackId: req.trackId,
            locale: req.locale,
          });
          return {
            eventId: '4100000000009',
            published: true,
            entries: [sampleEntry],
            flecheTeams: [],
          };
        },
        getRideResult(req) {
          recorded.getRideResult.push({ id: req.id, locale: req.locale });
          return {
            result: {
              id: '6100000000009',
              event: sampleEvent,
              entry: sampleEntry,
            },
          };
        },
        getRegionalRider(req) {
          recorded.getRegionalRider.push({
            regionCode: req.regionCode,
            riderId: req.riderId,
            locale: req.locale,
          });
          return {
            rider: {
              id: '8100000000009',
              displayName: 'Test Rider',
              regionCode: 'by',
              completedRidesCount: 1,
              totalDistanceKm: 200,
              awards: [],
              rides: [],
              globalProfileUrl: 'https://brevly.app/riders/8100000000009',
            },
          };
        },
        getRegionShowcase(req) {
          recorded.getRegionShowcase.push({
            regionCode: req.regionCode,
            locale: req.locale,
          });
          return {
            regionCode: 'by',
            featuredEvents: [sampleEvent],
            featuredClubs: [sampleClubSummary],
            editorialNote: 'Season 2027',
          };
        },
      });
    });

    const client = createBrevlyClient({ isProd: true, transport });

    const regionRes = await client.getRegion({ locale: 'be' });
    expect(regionRes).toMatchObject({
      status: 'ok',
      data: { code: 'by', seasonYear: 2027 },
    });
    expect(recorded.getRegion).toEqual([{ regionCode: 'by', locale: 'be' }]);

    const eventsRes = await client.listEvents({
      clubId: '2100000000009',
      type: 'brevet',
      month: '2027-04',
      minDistanceKm: 200,
      maxDistanceKm: 400,
      activeOnly: true,
      locale: 'en',
    });
    expect(eventsRes.status).toBe('ok');
    if (eventsRes.status === 'ok') {
      expect(eventsRes.data[0].id).toBe('4100000000009');
      expect(typeof eventsRes.data[0].id).toBe('string');
    }
    expect(recorded.listEvents).toEqual([
      {
        regionCode: 'by',
        clubId: '2100000000009',
        type: 'brevet',
        month: '2027-04',
        minDistanceKm: 200,
        maxDistanceKm: 400,
        activeOnly: true,
        locale: 'en',
      },
    ]);

    const eventRes = await client.getEvent({
      id: '4100000000009',
      locale: 'ru',
    });
    expect(eventRes.status).toBe('ok');
    expect(recorded.getEvent).toEqual([{ id: '4100000000009', locale: 'ru' }]);

    const startlistRes = await client.listEventStartlist({
      id: '4100000000009',
    });
    expect(startlistRes.status).toBe('ok');
    expect(recorded.listEventStartlist).toEqual([{ id: '4100000000009' }]);

    const clubsRes = await client.listClubs({ locale: 'be' });
    expect(clubsRes.status).toBe('ok');
    expect(recorded.listClubs).toEqual([{ regionCode: 'by', locale: 'be' }]);

    const clubRes = await client.getClub({
      id: '2100000000009',
      locale: 'en',
    });
    expect(clubRes.status).toBe('ok');
    if (clubRes.status === 'ok') {
      expect(clubRes.data.club.id).toBe('2100000000009');
      expect(typeof clubRes.data.club.id).toBe('string');
    }
    expect(recorded.getClub).toEqual([
      { id: '2100000000009', regionCode: 'by', locale: 'en' },
    ]);

    const resultsRes = await client.listEventResults({
      eventId: '4100000000009',
      trackId: 'trk-200',
      locale: 'ru',
    });
    expect(resultsRes.status).toBe('ok');
    if (resultsRes.status === 'ok') {
      expect(resultsRes.data.eventId).toBe('4100000000009');
      expect(typeof resultsRes.data.eventId).toBe('string');
    }
    expect(recorded.listEventResults).toEqual([
      { eventId: '4100000000009', trackId: 'trk-200', locale: 'ru' },
    ]);

    const rideRes = await client.getRideResult({
      id: '6100000000009',
      locale: 'be',
    });
    expect(rideRes.status).toBe('ok');
    if (rideRes.status === 'ok') {
      expect(rideRes.data.id).toBe('6100000000009');
      expect(typeof rideRes.data.id).toBe('string');
    }
    expect(recorded.getRideResult).toEqual([
      { id: '6100000000009', locale: 'be' },
    ]);

    const riderRes = await client.getRegionalRider({
      riderId: '8100000000009',
      locale: 'en',
    });
    expect(riderRes.status).toBe('ok');
    if (riderRes.status === 'ok') {
      expect(riderRes.data.id).toBe('8100000000009');
      expect(typeof riderRes.data.id).toBe('string');
    }
    expect(recorded.getRegionalRider).toEqual([
      { regionCode: 'by', riderId: '8100000000009', locale: 'en' },
    ]);

    const showcaseRes = await client.getRegionShowcase({ locale: 'ru' });
    expect(showcaseRes.status).toBe('ok');
    expect(recorded.getRegionShowcase).toEqual([
      { regionCode: 'by', locale: 'ru' },
    ]);
  });

  it('maps ConnectRPC Code.NotFound, missing singular responses, and non-numeric IDs to not_found', async () => {
    const transport = createRouterTransport(({ service }) => {
      service(PublicService, {
        getEvent() {
          throw new ConnectError('Missing event', Code.NotFound);
        },
        getClub() {
          return {};
        },
        getRegion() {
          return {};
        },
        getRideResult() {
          return {};
        },
        getRegionalRider() {
          return {};
        },
        listEventStartlist() {
          throw new ConnectError('Missing startlist', Code.NotFound);
        },
      });
    });

    const client = createBrevlyClient({ transport });

    expect(await client.getEvent({ id: '4100000000999' })).toEqual({
      status: 'not_found',
    });
    expect(await client.getClub({ id: '2100000000999' })).toEqual({
      status: 'not_found',
    });
    expect(await client.getRegion()).toEqual({ status: 'not_found' });
    expect(await client.getRideResult({ id: '6100000000999' })).toEqual({
      status: 'not_found',
    });
    expect(await client.getRegionalRider({ riderId: '8100000000999' })).toEqual(
      { status: 'not_found' }
    );
    expect(await client.listEventStartlist({ id: 'not-a-numeric-id' })).toEqual(
      { status: 'not_found' }
    );
    expect(await client.getEvent({ id: 'minskaya-krugosvetka' })).toEqual({
      status: 'not_found',
    });
  });

  it('maps ConnectError(Code.Unavailable) and unexpected errors to unavailable without throwing', async () => {
    const transport = createRouterTransport(({ service }) => {
      service(PublicService, {
        getRegion() {
          throw new ConnectError('Upstream down', Code.Unavailable);
        },
        listEvents() {
          throw new TypeError('fetch failed');
        },
        listClubs() {
          throw 'socket hang up';
        },
      });
    });

    const client = createBrevlyClient({ transport });

    expect(await client.getRegion()).toEqual({
      status: 'unavailable',
      reason: '[unavailable] Upstream down',
    });
    expect(await client.listEvents()).toEqual({
      status: 'unavailable',
      reason: '[internal] internal error',
    });
    expect(await client.listClubs()).toEqual({
      status: 'unavailable',
      reason: '[internal] internal error',
    });
  });

  it('wires createConnectTransport with useHttpGet when apiUrl is configured in production', async () => {
    const mockFetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            region: {
              code: 'by',
              name: 'Randonneurs Belarus',
              seasonYear: 2027,
              clubsCount: 4,
              upcomingEventsCount: 7,
              activeEventsCount: 8,
              publicUrl: 'https://brevly.app/by',
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: 'not_found',
            message: 'Event not found',
          }),
          {
            status: 404,
            headers: { 'content-type': 'application/json' },
          }
        )
      )
      .mockRejectedValueOnce(new TypeError('fetch failed'));

    const client = createBrevlyClient({
      isProd: true,
      brevlyFixtures: '1',
      apiUrl: 'https://brevly.app/api',
      fetch: mockFetch,
    });

    const regionRes = await client.getRegion({ locale: 'ru' });
    expect(regionRes).toMatchObject({
      status: 'ok',
      data: { code: 'by', seasonYear: 2027 },
    });

    const [firstUrl, firstInit] = mockFetch.mock.calls[0] ?? [];
    expect(String(firstUrl)).toContain(
      'https://brevly.app/api/brevly.public.v1.PublicService/GetRegion'
    );
    expect(firstInit?.method).toBe('GET');

    const eventRes = await client.getEvent({ id: '4100000000999' });
    expect(eventRes).toEqual({ status: 'not_found' });

    const clubsRes = await client.listClubs();
    expect(clubsRes).toEqual({
      status: 'unavailable',
      reason: '[unknown] fetch failed',
    });
  });
});

describe('Brevly client — fixture mode & filtering', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const ThirteenDigitId = /^\d{13}$/;

  it('loads region, clubs (including zero-event edge state), and showcase via BREVLY_FIXTURES=1', async () => {
    vi.stubEnv('BREVLY_FIXTURES', '1');
    const client = createBrevlyClient({ isProd: false });

    const regionRes = await client.getRegion({ locale: 'ru' });
    expect(regionRes.status).toBe('ok');
    if (regionRes.status === 'ok') {
      expect(regionRes.data.code).toBe('by');
      expect(regionRes.data.seasonYear).toBe(2027);
      expect(regionRes.data.clubsCount).toBeGreaterThanOrEqual(4);
      expect(regionRes.data.upcomingEventsCount).toBeGreaterThan(0);
    }

    const clubsRes = await client.listClubs({ locale: 'be' });
    expect(clubsRes.status).toBe('ok');
    if (clubsRes.status === 'ok') {
      expect(clubsRes.data.length).toBeGreaterThanOrEqual(4);
      for (const club of clubsRes.data) {
        expect(typeof club.id).toBe('string');
        expect(club.id).toMatch(ThirteenDigitId);
        expect(club.regionCode).toBe('by');
      }

      const zeroEventClubSummary = clubsRes.data.find(
        (c) => c.eventsCount === 0
      );
      expect(zeroEventClubSummary).toBeDefined();
      expect(zeroEventClubSummary?.nextStartDate).toBeUndefined();

      if (zeroEventClubSummary) {
        const zeroDetail = await client.getClub({
          id: zeroEventClubSummary.id,
          locale: 'en',
        });
        expect(zeroDetail.status).toBe('ok');
        if (zeroDetail.status === 'ok') {
          expect(zeroDetail.data.upcomingEvents).toEqual([]);
          expect(zeroDetail.data.pastEvents).toEqual([]);
        }
      }

      const activeClubSummary = clubsRes.data.find((c) => c.eventsCount > 0);
      expect(activeClubSummary).toBeDefined();
      if (activeClubSummary) {
        const activeDetail = await client.getClub({ id: activeClubSummary.id });
        expect(activeDetail.status).toBe('ok');
        if (activeDetail.status === 'ok') {
          expect(
            activeDetail.data.upcomingEvents.length +
              activeDetail.data.pastEvents.length
          ).toBeGreaterThan(0);
        }
      }
    }

    expect(await client.getClub({ id: '2999999999999' })).toEqual({
      status: 'not_found',
    });

    const showcaseRes = await client.getRegionShowcase({ locale: 'ru' });
    expect(showcaseRes.status).toBe('ok');
    if (showcaseRes.status === 'ok') {
      expect(showcaseRes.data.regionCode).toBe('by');
      expect(showcaseRes.data.featuredEvents.length).toBeGreaterThan(0);
      expect(showcaseRes.data.featuredClubs.length).toBeGreaterThan(0);
    }
  });

  it('covers distances, event types, statuses, controls, URLs, and server-side listEvents filtering', async () => {
    const client = createBrevlyClient({ isProd: false, brevlyFixtures: '1' });

    const allRes = await client.listEvents({ locale: 'ru' });
    expect(allRes.status).toBe('ok');
    if (allRes.status !== 'ok') return;

    const events = allRes.data;
    expect(events.length).toBeGreaterThanOrEqual(10);

    const distances = new Set(
      events.flatMap((e) => e.tracks.map((t) => t.distanceKm))
    );
    expect(distances).toEqual(new Set([200, 300, 360, 400, 600, 1000]));

    const types = new Set(events.map((e) => e.type));
    expect(types.has('brevet')).toBe(true);
    expect(types.has('fest')).toBe(true);
    expect(types.has('fleche')).toBe(true);

    const statuses = new Set(events.map((e) => e.status));
    expect(statuses.has('scheduled')).toBe(true);
    expect(statuses.has('cancelled')).toBe(true);
    expect(statuses.has('postponed')).toBe(true);
    expect(statuses.has('finished')).toBe(true);

    const cancelled = events.find((e) => e.status === 'cancelled');
    const postponed = events.find((e) => e.status === 'postponed');
    expect(cancelled?.statusReason).toBeTruthy();
    expect(postponed?.statusReason).toBeTruthy();

    for (const ev of events) {
      expect(typeof ev.id).toBe('string');
      expect(ev.id).toMatch(ThirteenDigitId);
      expect(ev.regionCode).toBe('by');
      expect(ev.registerUrl).toMatch(/^https:\/\//);
      expect(ev.tracks.length).toBeGreaterThan(0);
      for (const track of ev.tracks) {
        expect(track.gpxUrl).toMatch(/^https:\/\//);
        expect(track.controls.length).toBeGreaterThan(0);
      }
      if (ev.clubInfo) {
        expect(typeof ev.clubInfo.id).toBe('string');
        expect(ev.clubInfo.id).toMatch(ThirteenDigitId);
      }
    }

    // Filter by month
    const mayRes = await client.listEvents({ month: '2027-05' });
    expect(mayRes.status).toBe('ok');
    if (mayRes.status === 'ok') {
      expect(mayRes.data.length).toBeGreaterThan(0);
      for (const ev of mayRes.data) {
        expect(ev.window).toBeDefined();
        if (ev.window) {
          expect(ev.window.dateStart.slice(0, 7) <= '2027-05').toBe(true);
          expect(ev.window.dateEnd.slice(0, 7) >= '2027-05').toBe(true);
        }
      }
    }

    // Filter by minDistanceKm / maxDistanceKm
    const rangeRes = await client.listEvents({
      minDistanceKm: 400,
      maxDistanceKm: 600,
    });
    expect(rangeRes.status).toBe('ok');
    if (rangeRes.status === 'ok') {
      expect(rangeRes.data.length).toBeGreaterThan(0);
      for (const ev of rangeRes.data) {
        expect(
          ev.tracks.some((t) => t.distanceKm >= 400 && t.distanceKm <= 600)
        ).toBe(true);
      }
    }

    // Filter by type
    const festRes = await client.listEvents({ type: 'fest' });
    expect(festRes.status).toBe('ok');
    if (festRes.status === 'ok') {
      expect(festRes.data.length).toBeGreaterThan(0);
      expect(festRes.data.every((e) => e.type === 'fest')).toBe(true);
    }

    const flecheRes = await client.listEvents({ type: 'fleche' });
    expect(flecheRes.status).toBe('ok');
    if (flecheRes.status === 'ok') {
      expect(flecheRes.data.length).toBeGreaterThan(0);
      expect(flecheRes.data.every((e) => e.type === 'fleche')).toBe(true);
    }

    // Filter by clubId (including zero-event club)
    const clubEventsRes = await client.listEvents({ clubId: '2100000000003' });
    expect(clubEventsRes.status).toBe('ok');
    if (clubEventsRes.status === 'ok') {
      expect(clubEventsRes.data.length).toBeGreaterThan(0);
      expect(
        clubEventsRes.data.every((e) => e.clubInfo?.id === '2100000000003')
      ).toBe(true);
    }
    expect(await client.listEvents({ clubId: '2100000000004' })).toEqual({
      status: 'ok',
      data: [],
    });

    // Filter by activeOnly & combined filters
    const activeMayBrevetRes = await client.listEvents({
      month: '2027-05',
      type: 'brevet',
      activeOnly: true,
    });
    expect(activeMayBrevetRes.status).toBe('ok');
    if (activeMayBrevetRes.status === 'ok') {
      expect(activeMayBrevetRes.data.length).toBeGreaterThan(0);
      for (const ev of activeMayBrevetRes.data) {
        expect(ev.type).toBe('brevet');
        expect(['scheduled', 'live']).toContain(ev.status);
      }
    }
  });

  it('serves getEvent, listEventStartlist, results, and rider fixtures cleanly and prevents mutation leaks', async () => {
    const client = createBrevlyClient({ isProd: false, brevlyFixtures: '1' });

    const allEvents = await client.listEvents();
    expect(allEvents.status).toBe('ok');
    if (allEvents.status !== 'ok') return;

    const firstEvent = allEvents.data[0];
    const eventA = await client.getEvent({ id: firstEvent.id, locale: 'be' });
    expect(eventA.status).toBe('ok');
    if (eventA.status === 'ok') {
      expect(eventA.data.id).toBe(firstEvent.id);
      const originalName = eventA.data.name;
      eventA.data.name = 'MUTATED NAME';

      const eventB = await client.getEvent({ id: firstEvent.id });
      expect(eventB.status).toBe('ok');
      if (eventB.status === 'ok') {
        expect(eventB.data.name).toBe(originalName);
      }
    }

    expect(await client.getEvent({ id: '4999999999999' })).toEqual({
      status: 'not_found',
    });

    // Multi-date fest startlist
    const fest = allEvents.data.find((e) => e.type === 'fest');
    expect(fest).toBeDefined();
    if (fest) {
      const startlistRes = await client.listEventStartlist({ id: fest.id });
      expect(startlistRes.status).toBe('ok');
      if (startlistRes.status === 'ok') {
        expect(startlistRes.data.length).toBeGreaterThanOrEqual(2);
      }
    }
    expect(await client.listEventStartlist({ id: '4999999999999' })).toEqual({
      status: 'not_found',
    });

    // Event results + Ride result
    const finished = allEvents.data.find((e) => e.status === 'finished');
    expect(finished).toBeDefined();
    if (finished) {
      const resultsRes = await client.listEventResults({
        eventId: finished.id,
        locale: 'en',
      });
      expect(resultsRes.status).toBe('ok');
      if (resultsRes.status === 'ok') {
        expect(resultsRes.data.published).toBe(true);
        expect(resultsRes.data.entries.length).toBeGreaterThan(0);
        const firstEntry = resultsRes.data.entries[0];
        expect(typeof firstEntry.resultId).toBe('string');
        expect(firstEntry.resultId).toMatch(ThirteenDigitId);

        const filteredResults = await client.listEventResults({
          eventId: finished.id,
          trackId: 'nonexistent-track',
        });
        expect(filteredResults).toEqual({
          status: 'ok',
          data: {
            eventId: finished.id,
            published: true,
            entries: [],
            flecheTeams: [],
          },
        });

        const rideRes = await client.getRideResult({
          id: firstEntry.resultId,
          locale: 'ru',
        });
        expect(rideRes.status).toBe('ok');
        if (rideRes.status === 'ok') {
          expect(rideRes.data.id).toBe(firstEntry.resultId);
          expect(rideRes.data.entry?.splits.length).toBeGreaterThan(0);
        }

        if (firstEntry.riderId) {
          expect(typeof firstEntry.riderId).toBe('string');
          expect(firstEntry.riderId).toMatch(ThirteenDigitId);

          const riderRes = await client.getRegionalRider({
            riderId: firstEntry.riderId,
            locale: 'be',
          });
          expect(riderRes.status).toBe('ok');
          if (riderRes.status === 'ok') {
            expect(riderRes.data.id).toBe(firstEntry.riderId);
            expect(riderRes.data.regionCode).toBe('by');
            expect(riderRes.data.rides.length).toBeGreaterThan(0);
          }
        }
      }
    }

    expect(await client.getRideResult({ id: '6999999999999' })).toEqual({
      status: 'not_found',
    });
    expect(await client.getRegionalRider({ riderId: '8999999999999' })).toEqual(
      {
        status: 'not_found',
      }
    );
  });

  it('indexes Flèche team member results under GetRideResult in fixture mode', async () => {
    vi.stubEnv('BREVLY_FIXTURES', '1');
    const client = createBrevlyClient({
      isProd: false,
      brevlyFixtures: '1',
      apiUrl: '',
    });

    for (const resultId of ['6100000000013', '6100000000021']) {
      const res = await client.getRideResult({ id: resultId, locale: 'en' });
      expect(res.status).toBe('ok');
      if (res.status === 'ok') {
        expect(res.data.event?.id).toBe('4100000000008');
        expect(res.data.entry?.resultId).toBe(resultId);
      }
    }
  });
});

describe('Brevly client — Connect HTTP GET transport & env resolution', () => {
  const originalApiUrl = process.env.BREVLY_API_URL;
  const originalFixtures = process.env.BREVLY_FIXTURES;

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    if (originalApiUrl === undefined) {
      delete process.env.BREVLY_API_URL;
    } else {
      process.env.BREVLY_API_URL = originalApiUrl;
    }
    if (originalFixtures === undefined) {
      delete process.env.BREVLY_FIXTURES;
    } else {
      process.env.BREVLY_FIXTURES = originalFixtures;
    }
  });

  it('defaults to BREVLY_PROD_API_URL over Connect HTTP GET when BREVLY_API_URL is unset', async () => {
    delete process.env.BREVLY_API_URL;
    delete process.env.BREVLY_FIXTURES;

    const seen: Array<{ url: string; method: string }> = [];
    const mockFetch: typeof globalThis.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      seen.push({ url, method: init?.method ?? 'GET' });
      return new Response(
        JSON.stringify({
          region: {
            code: 'by',
            name: 'Belarus',
            seasonYear: 2027,
            clubsCount: 1,
            upcomingEventsCount: 1,
            publicUrl: 'https://brevly.app/discover/by',
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };

    const client = createBrevlyClient({ isProd: false, fetch: mockFetch });
    const res = await client.getRegion({ locale: 'ru' });

    expect(res.status).toBe('ok');
    if (res.status === 'ok') {
      expect(res.data.code).toBe('by');
      expect(res.data.clubsCount).toBe(1);
    }
    expect(seen).toHaveLength(1);
    expect(seen[0]?.method).toBe('GET');
    const parsed = new URL(seen[0]!.url);
    expect(parsed.origin + parsed.pathname).toBe(
      'https://brevly.app/api/brevly.public.v1.PublicService/GetRegion'
    );
    expect(parsed.searchParams.get('connect')).toBe('v1');
    expect(parsed.searchParams.get('encoding')).toBe('json');
    expect(JSON.parse(parsed.searchParams.get('message') ?? '{}')).toEqual({
      regionCode: 'by',
      locale: 'ru',
    });
  });

  it('uses runtime BREVLY_API_URL override when set', async () => {
    vi.stubEnv('BREVLY_API_URL', 'https://dev.brevly.app/api');
    delete process.env.BREVLY_FIXTURES;

    const urls: string[] = [];
    const mockFetch: typeof globalThis.fetch = async (input) => {
      urls.push(typeof input === 'string' ? input : input.toString());
      return new Response(JSON.stringify({ events: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };

    const client = createBrevlyClient({ isProd: true, fetch: mockFetch });
    const res = await client.listEvents({ activeOnly: true });

    expect(res).toEqual({ status: 'ok', data: [] });
    expect(urls[0]).toMatch(
      /^https:\/\/dev\.brevly\.app\/api\/brevly\.public\.v1\.PublicService\/ListEvents\?/
    );
  });

  it('prefers BREVLY_FIXTURES=1 in non-prod even when BREVLY_API_URL is set, and ignores fixtures in prod', async () => {
    vi.stubEnv('BREVLY_FIXTURES', '1');
    vi.stubEnv('BREVLY_API_URL', 'https://dev.brevly.app/api');

    const calledUrls: string[] = [];
    const mockFetch: typeof globalThis.fetch = async (input) => {
      calledUrls.push(typeof input === 'string' ? input : input.toString());
      return new Response(
        JSON.stringify({
          region: {
            code: 'by',
            name: 'Live Region',
            seasonYear: 2027,
            clubsCount: 2,
            upcomingEventsCount: 4,
            publicUrl: 'https://dev.brevly.app/discover/by',
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };

    const devClient = createBrevlyClient({ isProd: false, fetch: mockFetch });
    const devRes = await devClient.getRegion();
    expect(devRes.status).toBe('ok');
    expect(calledUrls).toHaveLength(0);

    const prodClient = createBrevlyClient({ isProd: true, fetch: mockFetch });
    const prodRes = await prodClient.getRegion();
    expect(prodRes.status).toBe('ok');
    if (prodRes.status === 'ok') {
      expect(prodRes.data.name).toBe('Live Region');
    }
    expect(calledUrls).toHaveLength(1);
    expect(calledUrls[0]).toMatch(/^https:\/\/dev\.brevly\.app\/api\//);
  });

  it('maps HTTP 404 Connect JSON errors to not_found and 503/network errors to unavailable', async () => {
    const notFoundFetch: typeof globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          code: 'not_found',
          message: "Event '4999999999999' not found",
        }),
        { status: 404, headers: { 'content-type': 'application/json' } }
      );

    const client404 = createBrevlyClient({
      isProd: true,
      apiUrl: 'https://brevly.app/api',
      fetch: notFoundFetch,
    });
    expect(await client404.getEvent({ id: '4999999999999' })).toEqual({
      status: 'not_found',
    });

    const serverErrFetch: typeof globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          code: 'unavailable',
          message: 'upstream maintenance',
        }),
        { status: 503, headers: { 'content-type': 'application/json' } }
      );

    const client503 = createBrevlyClient({
      isProd: true,
      apiUrl: 'https://brevly.app/api',
      fetch: serverErrFetch,
    });
    const res503 = await client503.listClubs();
    expect(res503.status).toBe('unavailable');

    const networkErrFetch: typeof globalThis.fetch = async () => {
      throw new TypeError('fetch failed');
    };
    const clientNet = createBrevlyClient({
      isProd: true,
      apiUrl: 'https://brevly.app/api',
      fetch: networkErrFetch,
    });
    const resNet = await clientNet.getRegion();
    expect(resNet.status).toBe('unavailable');
  });

  it('rewrites connect-web redirect="error" to "manual" when using globalThis.fetch', async () => {
    delete process.env.BREVLY_FIXTURES;
    vi.stubEnv('BREVLY_API_URL', 'https://brevly.app/api');

    const seenInits: Array<RequestInit | undefined> = [];
    vi.stubGlobal(
      'fetch',
      async (_input: string | URL | Request, init?: RequestInit) => {
        seenInits.push(init);
        return new Response(JSON.stringify({ events: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
    );

    const client = createBrevlyClient({ isProd: true });
    const res = await client.listEvents();

    expect(res).toEqual({ status: 'ok', data: [] });
    expect(seenInits).toHaveLength(1);
    expect(seenInits[0]?.redirect).toBe('manual');
  });
});

class MemoryCache implements RpcCache {
  readonly entries = new Map<
    string,
    { body: ArrayBuffer; init: ResponseInit }
  >();

  async match(request: Request | string): Promise<Response | undefined> {
    const key = typeof request === 'string' ? request : request.url;
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    return new Response(hit.body.slice(0), hit.init);
  }

  async put(request: Request | string, response: Response): Promise<void> {
    const key = typeof request === 'string' ? request : request.url;
    const body = await response.clone().arrayBuffer();
    this.entries.set(key, {
      body,
      init: {
        status: response.status,
        statusText: response.statusText,
        headers: new Headers(response.headers),
      },
    });
  }

  async delete(request: Request | string): Promise<boolean> {
    const key = typeof request === 'string' ? request : request.url;
    return this.entries.delete(key);
  }
}

class MemoryCacheStorage implements RpcCacheStorage {
  readonly buckets = new Map<string, MemoryCache>();

  async open(cacheName: string): Promise<RpcCache> {
    let bucket = this.buckets.get(cacheName);
    if (!bucket) {
      bucket = new MemoryCache();
      this.buckets.set(cacheName, bucket);
    }
    return bucket;
  }
}

describe('Brevly client — Worker RPC cache & stale-if-error', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('serves list RPCs from cache for 15m, detail RPCs for 2m, and strips Set-Cookie on write', async () => {
    vi.stubEnv('BREVLY_FIXTURES', '');
    let clockMs = 1_700_000_000_000;
    const cache = new MemoryCacheStorage();
    const calls: string[] = [];

    const mockFetch: typeof globalThis.fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      calls.push(url);
      if (url.includes('/ListEvents')) {
        return new Response(
          JSON.stringify({
            events: [
              {
                id: '4100000000001',
                name: 'Cached Ride 200',
                type: 'brevet',
                status: 'scheduled',
                regionCode: 'by',
                publicUrl: 'https://brevly.app/by/events/4100000000001',
                registerUrl: 'https://brevly.app/events/4100000000001/register',
              },
            ],
          }),
          {
            status: 200,
            headers: {
              'content-type': 'application/json',
              'set-cookie': 'session=secret; Path=/',
            },
          }
        );
      }
      return new Response(
        JSON.stringify({
          event: {
            id: '4100000000001',
            name: `Detail @ ${calls.length}`,
            type: 'brevet',
            status: 'scheduled',
            regionCode: 'by',
            publicUrl: 'https://brevly.app/by/events/4100000000001',
            registerUrl: 'https://brevly.app/events/4100000000001/register',
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };

    const client = createBrevlyClient({
      isProd: true,
      apiUrl: 'https://brevly.app/api',
      fetch: mockFetch,
      cache,
      now: () => clockMs,
    });

    const list1 = await client.listEvents({ locale: 'ru' });
    const list2 = await client.listEvents({ locale: 'ru' });
    const detail1 = await client.getEvent({
      id: '4100000000001',
      locale: 'ru',
    });
    const detail2 = await client.getEvent({
      id: '4100000000001',
      locale: 'ru',
    });

    expect(list1.status).toBe('ok');
    expect(list2.status).toBe('ok');
    expect(detail1.status).toBe('ok');
    expect(detail2.status).toBe('ok');
    expect(calls).toHaveLength(2);

    const bucket = cache.buckets.get(BREVLY_RPC_CACHE_NAME)!;
    for (const stored of bucket.entries.values()) {
      expect(new Headers(stored.init.headers).has('set-cookie')).toBe(false);
    }

    // Advance 3 minutes: GetEvent expires (2m TTL) while ListEvents stays fresh (15m TTL).
    clockMs += 180_000;
    const list3 = await client.listEvents({ locale: 'ru' });
    const detail3 = await client.getEvent({
      id: '4100000000001',
      locale: 'ru',
    });
    expect(list3.status).toBe('ok');
    expect(detail3.status).toBe('ok');
    if (detail3.status === 'ok') {
      expect(detail3.data.name).toBe('Detail @ 3');
    }
    expect(calls).toHaveLength(3);
  });

  it('serves stale cached responses on 503/429/network errors within stale window and refreshes on 200', async () => {
    vi.stubEnv('BREVLY_FIXTURES', '');
    let clockMs = 1_700_000_000_000;
    const cache = new MemoryCacheStorage();
    let mode: 'ok' | '503' | '429' | 'throw' | 'ok-v2' = 'ok';

    const mockFetch: typeof globalThis.fetch = async () => {
      if (mode === 'throw') throw new TypeError('fetch failed');
      if (mode === '503') return new Response('down', { status: 503 });
      if (mode === '429') return new Response('rate limit', { status: 429 });
      return new Response(
        JSON.stringify({
          clubs: [
            {
              id: '2100000000001',
              name: mode === 'ok-v2' ? 'Updated Club' : 'Initial Club',
              regionCode: 'by',
              eventsCount: 3,
              publicUrl: 'https://brevly.app/by/clubs/2100000000001',
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };

    const client = createBrevlyClient({
      isProd: true,
      apiUrl: 'https://brevly.app/api',
      fetch: mockFetch,
      cache,
      now: () => clockMs,
    });

    const first = await client.listClubs({ locale: 'ru' });
    expect(first.status).toBe('ok');

    // Within 1h club directory fresh window: 20m still serves fresh cache without upstream call.
    clockMs += 20 * 60_000;
    mode = '503';
    const stillFresh = await client.listClubs({ locale: 'ru' });
    expect(stillFresh.status).toBe('ok');
    if (stillFresh.status === 'ok') {
      expect(stillFresh.data[0].name).toBe('Initial Club');
    }

    // Past 1h fresh window (65m total), within 24h stale window.
    clockMs += 45 * 60_000;
    for (const errMode of ['503', '429', 'throw'] as const) {
      mode = errMode;
      const stale = await client.listClubs({ locale: 'ru' });
      expect(stale.status).toBe('ok');
      if (stale.status === 'ok') {
        expect(stale.data[0].name).toBe('Initial Club');
      }
    }

    // Recovery overwrites stale cache with fresh upstream payload.
    mode = 'ok-v2';
    const refreshed = await client.listClubs({ locale: 'ru' });
    expect(refreshed.status).toBe('ok');
    if (refreshed.status === 'ok') {
      expect(refreshed.data[0].name).toBe('Updated Club');
    }

    // Past 24h stale window: upstream outage surfaces as unavailable.
    clockMs += 25 * 60 * 60_000;
    mode = '503';
    const expired = await client.listClubs({ locale: 'ru' });
    expect(expired.status).toBe('unavailable');
  });

  it('never caches cold 503 or 404 responses and evicts stale cache when upstream turns 404', async () => {
    vi.stubEnv('BREVLY_FIXTURES', '');
    let clockMs = 1_700_000_000_000;
    const cache = new MemoryCacheStorage();
    let calls = 0;
    let statusToReturn: 200 | 404 | 503 = 503;

    const mockFetch: typeof globalThis.fetch = async () => {
      calls++;
      if (statusToReturn === 503) {
        return new Response('unavailable', { status: 503 });
      }
      if (statusToReturn === 404) {
        return new Response(
          JSON.stringify({ code: 'not_found', message: 'Not found' }),
          { status: 404, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          event: {
            id: '4100000000009',
            name: 'Temporary Event',
            type: 'brevet',
            status: 'scheduled',
            regionCode: 'by',
            publicUrl: 'https://brevly.app/by/events/4100000000009',
            registerUrl: 'https://brevly.app/events/4100000000009/register',
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };

    const client = createBrevlyClient({
      isProd: true,
      apiUrl: 'https://brevly.app/api',
      fetch: mockFetch,
      cache,
      now: () => clockMs,
    });

    expect((await client.getEvent({ id: '4100000000009' })).status).toBe(
      'unavailable'
    );
    statusToReturn = 404;
    expect((await client.getEvent({ id: '4100000000009' })).status).toBe(
      'not_found'
    );
    expect((await client.getEvent({ id: '4100000000009' })).status).toBe(
      'not_found'
    );
    expect(calls).toBe(3);

    statusToReturn = 200;
    expect((await client.getEvent({ id: '4100000000009' })).status).toBe('ok');
    expect(calls).toBe(4);

    // After 2m TTL expires, 404 deletes cached entry instead of serving stale 200.
    clockMs += 180_000;
    statusToReturn = 404;
    expect((await client.getEvent({ id: '4100000000009' })).status).toBe(
      'not_found'
    );
    const bucket = cache.buckets.get(BREVLY_RPC_CACHE_NAME)!;
    expect(bucket.entries.size).toBe(0);
  });

  it('caches GetRegion/ListClubs/GetClub for 1h and tiers bounded in-memory L1 over L2 storage', async () => {
    vi.stubEnv('BREVLY_FIXTURES', '');
    let clockMs = 1_700_000_000_000;
    const l1 = createInMemoryRpcCacheStorage(2);
    const l2 = new MemoryCacheStorage();
    const tiered = createTieredRpcCacheStorage(l1, l2);
    const calls: string[] = [];

    const mockFetch: typeof globalThis.fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      calls.push(url);
      if (url.includes('/GetRegion')) {
        return new Response(
          JSON.stringify({
            region: {
              code: 'by',
              name: 'Belarus',
              seasonYear: 2027,
              clubsCount: 4,
              upcomingEventsCount: 10,
              activeEventsCount: 10,
              publicUrl: 'https://brevly.app/by',
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('/GetClub')) {
        return new Response(
          JSON.stringify({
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
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          clubs: [
            {
              id: '2100000000001',
              name: 'Eight Cycling Club',
              regionCode: 'by',
              eventsCount: 3,
              publicUrl: 'https://brevly.app/by/clubs/2100000000001',
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };

    const client = createBrevlyClient({
      isProd: true,
      apiUrl: 'https://brevly.app/api',
      fetch: mockFetch,
      cache: tiered,
      now: () => clockMs,
    });

    expect((await client.getRegion({ locale: 'ru' })).status).toBe('ok');
    expect((await client.listClubs({ locale: 'ru' })).status).toBe('ok');
    expect(
      (await client.getClub({ id: '2100000000001', locale: 'ru' })).status
    ).toBe('ok');
    expect(calls).toHaveLength(3);

    // After 45 minutes all 3 directory RPCs are still within their 1h TTL.
    clockMs += 45 * 60_000;
    expect((await client.getRegion({ locale: 'ru' })).status).toBe('ok');
    expect((await client.listClubs({ locale: 'ru' })).status).toBe('ok');
    expect(
      (await client.getClub({ id: '2100000000001', locale: 'ru' })).status
    ).toBe('ok');
    expect(calls).toHaveLength(3);

    // Fresh L1 over populated L2 hits L2 and backfills L1 without calling upstream fetch.
    const coldL1Client = createBrevlyClient({
      isProd: true,
      apiUrl: 'https://brevly.app/api',
      fetch: mockFetch,
      cache: createTieredRpcCacheStorage(createInMemoryRpcCacheStorage(2), l2),
      now: () => clockMs,
    });
    expect((await coldL1Client.getRegion({ locale: 'ru' })).status).toBe('ok');
    expect((await coldL1Client.listClubs({ locale: 'ru' })).status).toBe('ok');
    expect(calls).toHaveLength(3);
  });
});
