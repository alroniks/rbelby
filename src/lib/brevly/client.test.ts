import { create } from '@bufbuild/protobuf';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ConnectCode,
  GetClubResponseSchema,
  GetEventResponseSchema,
  GetRegionResponseSchema,
  GetRegionShowcaseResponseSchema,
  GetRegionalRiderResponseSchema,
  GetRideResultResponseSchema,
  ListClubsResponseSchema,
  ListEventResultsResponseSchema,
  ListEventStartlistResponseSchema,
  ListEventsResponseSchema,
  PublicClubSchema,
  PublicClubSummarySchema,
  PublicEventSchema,
  PublicRegionSchema,
  PublicRegionalRiderSchema,
  PublicResultEntrySchema,
  PublicRideResultSchema,
  REGION_CODE,
  StartlistGroupSchema,
  createBrevlyClient,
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
  type PublicServiceCaller,
} from './index';

describe('Brevly client — constants & production/disabled guards', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('pins REGION_CODE to "by"', () => {
    expect(REGION_CODE).toBe('by');
  });

  it('returns unavailable for all 10 RPCs when fixtures are disabled', async () => {
    vi.stubEnv('BREVLY_FIXTURES', '');
    const client = createBrevlyClient({ isProd: false, brevlyFixtures: '' });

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

    const results = await Promise.all([
      getRegion({ locale: 'ru' }, { isProd: true, brevlyFixtures: '1' }),
      listEvents({ locale: 'ru' }, { isProd: true, brevlyFixtures: '1' }),
      getEvent({ id: '4100000000001' }, { isProd: true, brevlyFixtures: '1' }),
      listEventStartlist(
        { id: '4100000000001' },
        { isProd: true, brevlyFixtures: '1' }
      ),
      listClubs({ locale: 'ru' }, { isProd: true, brevlyFixtures: '1' }),
      getClub({ id: '2100000000001' }, { isProd: true, brevlyFixtures: '1' }),
      listEventResults(
        { eventId: '4100000000001' },
        { isProd: true, brevlyFixtures: '1' }
      ),
      getRideResult(
        { id: '6100000000001' },
        { isProd: true, brevlyFixtures: '1' }
      ),
      getRegionalRider(
        { riderId: '8100000000001' },
        { isProd: true, brevlyFixtures: '1' }
      ),
      getRegionShowcase(
        { locale: 'ru' },
        { isProd: true, brevlyFixtures: '1' }
      ),
    ]);

    for (const res of results) {
      expect(res.status).toBe('unavailable');
    }
  });
});

describe('Brevly client — injected caller, locale, IDs & error mapping', () => {
  it('pins regionCode="by", forwards locale, and preserves 13-digit string IDs across all 10 RPCs', async () => {
    const sampleClub = create(PublicClubSchema, {
      id: '2100000000009',
      name: 'Minsk Club',
      regionCode: 'by',
      createdAt: '2026-01-01T00:00:00Z',
      publicUrl: 'https://brevly.app/by/clubs/2100000000009',
    });
    const sampleClubSummary = create(PublicClubSummarySchema, {
      id: '2100000000009',
      name: 'Minsk Club',
      regionCode: 'by',
      eventsCount: 1,
      publicUrl: 'https://brevly.app/by/clubs/2100000000009',
    });
    const sampleEvent = create(PublicEventSchema, {
      id: '4100000000009',
      name: 'Test Brevet 200',
      type: 'brevet',
      status: 'scheduled',
      regionCode: 'by',
      publicUrl: 'https://brevly.app/by/events/4100000000009',
      registerUrl: 'https://brevly.app/events/4100000000009/register',
    });
    const sampleEntry = create(PublicResultEntrySchema, {
      resultId: '6100000000009',
      riderId: '8100000000009',
      riderName: 'Ivan Ivanov',
      trackId: 'trk-200',
      distanceKm: 200,
      status: 'finished',
    });

    const caller: PublicServiceCaller = {
      getRegion: vi.fn(async () =>
        create(GetRegionResponseSchema, {
          region: create(PublicRegionSchema, {
            code: 'by',
            name: 'Belarus',
            seasonYear: 2027,
            clubsCount: 1,
            upcomingEventsCount: 1,
            activeEventsCount: 1,
            publicUrl: 'https://brevly.app/by',
          }),
        })
      ),
      listEvents: vi.fn(async () =>
        create(ListEventsResponseSchema, { events: [sampleEvent] })
      ),
      getEvent: vi.fn(async () =>
        create(GetEventResponseSchema, { event: sampleEvent })
      ),
      listEventStartlist: vi.fn(async () =>
        create(ListEventStartlistResponseSchema, {
          groups: [
            create(StartlistGroupSchema, {
              plannedDate: '2027-04-17',
              riderNames: ['Ivan Ivanov'],
            }),
          ],
        })
      ),
      listClubs: vi.fn(async () =>
        create(ListClubsResponseSchema, { clubs: [sampleClubSummary] })
      ),
      getClub: vi.fn(async () =>
        create(GetClubResponseSchema, {
          club: sampleClub,
          upcomingEvents: [sampleEvent],
          pastEvents: [],
        })
      ),
      listEventResults: vi.fn(async () =>
        create(ListEventResultsResponseSchema, {
          eventId: '4100000000009',
          published: true,
          entries: [sampleEntry],
          flecheTeams: [],
        })
      ),
      getRideResult: vi.fn(async () =>
        create(GetRideResultResponseSchema, {
          result: create(PublicRideResultSchema, {
            id: '6100000000009',
            event: sampleEvent,
            entry: sampleEntry,
          }),
        })
      ),
      getRegionalRider: vi.fn(async () =>
        create(GetRegionalRiderResponseSchema, {
          rider: create(PublicRegionalRiderSchema, {
            id: '8100000000009',
            displayName: 'Ivan Ivanov',
            regionCode: 'by',
            completedRidesCount: 1,
            totalDistanceKm: 200,
            awards: [],
            rides: [],
            globalProfileUrl: 'https://brevly.app/riders/8100000000009',
          }),
        })
      ),
      getRegionShowcase: vi.fn(async () =>
        create(GetRegionShowcaseResponseSchema, {
          regionCode: 'by',
          featuredEvents: [sampleEvent],
          featuredClubs: [sampleClubSummary],
          editorialNote: 'Season 2027',
        })
      ),
    };

    const client = createBrevlyClient({ isProd: true, caller });

    const regionRes = await client.getRegion({ locale: 'be' });
    expect(regionRes).toMatchObject({
      status: 'ok',
      data: { code: 'by', seasonYear: 2027 },
    });
    expect(caller.getRegion).toHaveBeenCalledWith({
      regionCode: 'by',
      locale: 'be',
    });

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
    expect(caller.listEvents).toHaveBeenCalledWith({
      regionCode: 'by',
      clubId: '2100000000009',
      type: 'brevet',
      month: '2027-04',
      minDistanceKm: 200,
      maxDistanceKm: 400,
      activeOnly: true,
      locale: 'en',
    });

    const eventRes = await client.getEvent({
      id: '4100000000009',
      locale: 'ru',
    });
    expect(eventRes.status).toBe('ok');
    expect(caller.getEvent).toHaveBeenCalledWith({
      id: '4100000000009',
      locale: 'ru',
    });

    const startlistRes = await client.listEventStartlist({
      id: '4100000000009',
    });
    expect(startlistRes.status).toBe('ok');
    expect(caller.listEventStartlist).toHaveBeenCalledWith({
      id: '4100000000009',
    });

    const clubsRes = await client.listClubs({ locale: 'be' });
    expect(clubsRes.status).toBe('ok');
    expect(caller.listClubs).toHaveBeenCalledWith({
      regionCode: 'by',
      locale: 'be',
    });

    const clubRes = await client.getClub({
      id: '2100000000009',
      locale: 'en',
    });
    expect(clubRes.status).toBe('ok');
    if (clubRes.status === 'ok') {
      expect(clubRes.data.club.id).toBe('2100000000009');
      expect(typeof clubRes.data.club.id).toBe('string');
    }
    expect(caller.getClub).toHaveBeenCalledWith({
      id: '2100000000009',
      regionCode: 'by',
      locale: 'en',
    });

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
    expect(caller.listEventResults).toHaveBeenCalledWith({
      eventId: '4100000000009',
      trackId: 'trk-200',
      locale: 'ru',
    });

    const rideRes = await client.getRideResult({
      id: '6100000000009',
      locale: 'be',
    });
    expect(rideRes.status).toBe('ok');
    if (rideRes.status === 'ok') {
      expect(rideRes.data.id).toBe('6100000000009');
      expect(typeof rideRes.data.id).toBe('string');
    }
    expect(caller.getRideResult).toHaveBeenCalledWith({
      id: '6100000000009',
      locale: 'be',
    });

    const riderRes = await client.getRegionalRider({
      riderId: '8100000000009',
      locale: 'en',
    });
    expect(riderRes.status).toBe('ok');
    if (riderRes.status === 'ok') {
      expect(riderRes.data.id).toBe('8100000000009');
      expect(typeof riderRes.data.id).toBe('string');
    }
    expect(caller.getRegionalRider).toHaveBeenCalledWith({
      regionCode: 'by',
      riderId: '8100000000009',
      locale: 'en',
    });

    const showcaseRes = await client.getRegionShowcase({ locale: 'ru' });
    expect(showcaseRes.status).toBe('ok');
    expect(caller.getRegionShowcase).toHaveBeenCalledWith({
      regionCode: 'by',
      locale: 'ru',
    });
  });

  it('maps ConnectRPC Code.NotFound, missing singular responses, and non-numeric IDs to not_found', async () => {
    const notFoundErr = Object.assign(new Error('[not_found] Missing entity'), {
      code: ConnectCode.NotFound,
    });

    const client = createBrevlyClient({
      caller: {
        getEvent: vi.fn(async () => {
          throw notFoundErr;
        }),
        getClub: vi.fn(async () => create(GetClubResponseSchema, {})),
        getRegion: vi.fn(async () => create(GetRegionResponseSchema, {})),
        getRideResult: vi.fn(async () =>
          create(GetRideResultResponseSchema, {})
        ),
        getRegionalRider: vi.fn(async () =>
          create(GetRegionalRiderResponseSchema, {})
        ),
        listEventStartlist: vi.fn(async () => {
          throw notFoundErr;
        }),
      },
    });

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

  it('maps unexpected RPC and network errors to unavailable without throwing', async () => {
    const unavailableErr = Object.assign(
      new Error('[unavailable] Upstream down'),
      { code: ConnectCode.Unavailable }
    );

    const client = createBrevlyClient({
      caller: {
        getRegion: vi.fn(async () => {
          throw unavailableErr;
        }),
        listEvents: vi.fn(async () => {
          throw new TypeError('fetch failed');
        }),
        listClubs: vi.fn(async () => {
          throw 'socket hang up';
        }),
      },
    });

    expect(await client.getRegion()).toEqual({
      status: 'unavailable',
      reason: '[unavailable] Upstream down',
    });
    expect(await client.listEvents()).toEqual({
      status: 'unavailable',
      reason: 'fetch failed',
    });
    expect(await client.listClubs()).toEqual({
      status: 'unavailable',
      reason: 'socket hang up',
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
});
