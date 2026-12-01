import { clone, create, fromJson, type JsonValue } from '@bufbuild/protobuf';
import {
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
  PublicRideResultSchema,
  type ListEventResultsResponse,
  type ListEventStartlistResponse,
  type PublicClub,
  type PublicClubSummary,
  type PublicEvent,
  type PublicRegion,
  type PublicRegionalRider,
  type PublicRideResult,
} from '@buf/brevlylabs_public.bufbuild_es/brevly/public/v1/public_pb.js';
import { ConnectCode, type PublicServiceCaller } from './types';
import clubsJson from './fixtures/clubs.json';
import eventsJson from './fixtures/events.json';
import regionJson from './fixtures/region.json';
import resultsJson from './fixtures/results.json';
import ridersJson from './fixtures/riders.json';
import showcaseJson from './fixtures/showcase.json';
import startlistsJson from './fixtures/startlists.json';

function notFoundError(message: string): Error {
  return Object.assign(new Error(`[not_found] ${message}`), {
    code: ConnectCode.NotFound,
  });
}

function sortByStartDate(events: PublicEvent[]): PublicEvent[] {
  return [...events].sort((a, b) => {
    const da = a.window?.dateStart ?? '';
    const db = b.window?.dateStart ?? '';
    if (da !== db) return da.localeCompare(db);
    return a.id.localeCompare(b.id);
  });
}

function isActiveStatus(status: string): boolean {
  return status === 'scheduled' || status === 'live';
}

interface FixtureStore {
  region: PublicRegion;
  clubs: PublicClub[];
  clubSummaries: PublicClubSummary[];
  events: PublicEvent[];
  startlists: Map<string, ListEventStartlistResponse>;
  eventResults: Map<string, ListEventResultsResponse>;
  rideResults: Map<string, PublicRideResult>;
  riders: PublicRegionalRider[];
  featuredEventIds: string[];
  featuredClubIds: string[];
  editorialNote?: string;
}

let cachedStore: FixtureStore | undefined;

function loadFixtureStore(): FixtureStore {
  if (cachedStore) return cachedStore;

  const region = fromJson(PublicRegionSchema, regionJson as JsonValue);
  const clubs = (clubsJson as JsonValue[]).map((item) =>
    fromJson(PublicClubSchema, item)
  );
  const eventsList = fromJson(
    ListEventsResponseSchema,
    eventsJson as unknown as JsonValue
  );
  const events = sortByStartDate(eventsList.events);
  const eventsById = new Map(events.map((e) => [e.id, e]));

  const clubSummaries = clubs.map((club) => {
    const clubEvents = events.filter((e) => e.clubInfo?.id === club.id);
    const nextActive = clubEvents.find((e) => isActiveStatus(e.status));
    return create(PublicClubSummarySchema, {
      id: club.id,
      name: club.name,
      regionCode: club.regionCode,
      eventsCount: clubEvents.length,
      ...(nextActive?.window?.dateStart
        ? { nextStartDate: nextActive.window.dateStart }
        : {}),
      publicUrl: club.publicUrl,
    });
  });

  const startlists = new Map<string, ListEventStartlistResponse>();
  for (const [eventId, raw] of Object.entries(
    startlistsJson as Record<string, JsonValue>
  )) {
    startlists.set(eventId, fromJson(ListEventStartlistResponseSchema, raw));
  }

  const eventResults = new Map<string, ListEventResultsResponse>();
  const rideResults = new Map<string, PublicRideResult>();
  const rawEventResults = (
    resultsJson as { eventResults: Record<string, JsonValue> }
  ).eventResults;

  for (const [eventId, raw] of Object.entries(rawEventResults)) {
    const parsed = fromJson(ListEventResultsResponseSchema, raw);
    eventResults.set(eventId, parsed);
    const ev = eventsById.get(eventId);
    if (ev) {
      for (const entry of parsed.entries) {
        rideResults.set(
          entry.resultId,
          create(PublicRideResultSchema, {
            id: entry.resultId,
            event: clone(PublicEventSchema, ev),
            entry,
          })
        );
      }
    }
  }

  const riders = (ridersJson as JsonValue[]).map((item) =>
    fromJson(PublicRegionalRiderSchema, item)
  );

  const showcaseRaw = showcaseJson as {
    regionCode: string;
    featuredEventIds: string[];
    featuredClubIds: string[];
    editorialNote?: string;
  };

  cachedStore = {
    region,
    clubs,
    clubSummaries,
    events,
    startlists,
    eventResults,
    rideResults,
    riders,
    featuredEventIds: showcaseRaw.featuredEventIds,
    featuredClubIds: showcaseRaw.featuredClubIds,
    editorialNote: showcaseRaw.editorialNote,
  };
  return cachedStore;
}

/**
 * In-process caller backed by schema-validated JSON fixtures in `./fixtures/`.
 * Returns cloned proto messages so caller mutations never leak across calls.
 */
export function createFixtureCaller(): PublicServiceCaller {
  return {
    async getRegion(req) {
      const store = loadFixtureStore();
      if (req.regionCode !== store.region.code) {
        throw notFoundError(`Unknown region "${req.regionCode}"`);
      }
      return create(GetRegionResponseSchema, {
        region: clone(PublicRegionSchema, store.region),
      });
    },

    async listEvents(req) {
      const store = loadFixtureStore();
      const filtered = store.events.filter((ev) => {
        if (req.regionCode !== undefined && ev.regionCode !== req.regionCode) {
          return false;
        }
        if (req.clubId !== undefined && ev.clubInfo?.id !== req.clubId) {
          return false;
        }
        if (req.type !== undefined && req.type !== '' && ev.type !== req.type) {
          return false;
        }
        if (req.month !== undefined && req.month !== '') {
          if (!ev.window) return false;
          const startMonth = ev.window.dateStart.slice(0, 7);
          const endMonth = ev.window.dateEnd.slice(0, 7);
          if (req.month < startMonth || req.month > endMonth) return false;
        }
        if (
          req.minDistanceKm !== undefined ||
          req.maxDistanceKm !== undefined
        ) {
          const matchesTrack = ev.tracks.some(
            (t) =>
              (req.minDistanceKm === undefined ||
                t.distanceKm >= req.minDistanceKm) &&
              (req.maxDistanceKm === undefined ||
                t.distanceKm <= req.maxDistanceKm)
          );
          if (!matchesTrack) return false;
        }
        if (req.activeOnly === true && !isActiveStatus(ev.status)) {
          return false;
        }
        return true;
      });

      return create(ListEventsResponseSchema, {
        events: filtered.map((ev) => clone(PublicEventSchema, ev)),
      });
    },

    async getEvent(req) {
      const store = loadFixtureStore();
      const found = store.events.find((ev) => ev.id === req.id);
      if (!found) {
        throw notFoundError(`Event "${req.id}" not found`);
      }
      return create(GetEventResponseSchema, {
        event: clone(PublicEventSchema, found),
      });
    },

    async listEventStartlist(req) {
      const store = loadFixtureStore();
      const eventId = req.id ?? '';
      const eventExists = store.events.some((ev) => ev.id === eventId);
      if (!eventExists) {
        throw notFoundError(`Event "${eventId}" not found`);
      }
      const list = store.startlists.get(eventId);
      return list
        ? clone(ListEventStartlistResponseSchema, list)
        : create(ListEventStartlistResponseSchema, { groups: [] });
    },

    async listClubs(req) {
      const store = loadFixtureStore();
      const clubs = store.clubSummaries.filter(
        (c) => req.regionCode === undefined || c.regionCode === req.regionCode
      );
      return create(ListClubsResponseSchema, {
        clubs: clubs.map((c) => clone(PublicClubSummarySchema, c)),
      });
    },

    async getClub(req) {
      const store = loadFixtureStore();
      const club = store.clubs.find(
        (c) =>
          c.id === req.id &&
          (req.regionCode === undefined || c.regionCode === req.regionCode)
      );
      if (!club) {
        throw notFoundError(`Club "${req.id}" not found`);
      }
      const clubEvents = store.events.filter((e) => e.clubInfo?.id === club.id);
      const upcomingEvents = clubEvents
        .filter((e) => e.status !== 'finished')
        .map((e) => clone(PublicEventSchema, e));
      const pastEvents = clubEvents
        .filter((e) => e.status === 'finished')
        .map((e) => clone(PublicEventSchema, e));

      return create(GetClubResponseSchema, {
        club: clone(PublicClubSchema, club),
        upcomingEvents,
        pastEvents,
      });
    },

    async listEventResults(req) {
      const store = loadFixtureStore();
      const eventId = req.eventId ?? '';
      const eventExists = store.events.some((ev) => ev.id === eventId);
      if (!eventExists) {
        throw notFoundError(`Event "${eventId}" not found`);
      }
      const raw = store.eventResults.get(eventId);
      if (!raw) {
        return create(ListEventResultsResponseSchema, {
          eventId,
          published: false,
          entries: [],
          flecheTeams: [],
        });
      }
      const cloned = clone(ListEventResultsResponseSchema, raw);
      if (req.trackId !== undefined && req.trackId !== '') {
        cloned.entries = cloned.entries.filter(
          (entry) => entry.trackId === req.trackId
        );
      }
      return cloned;
    },

    async getRideResult(req) {
      const store = loadFixtureStore();
      const resultId = req.id ?? '';
      const result = store.rideResults.get(resultId);
      if (!result) {
        throw notFoundError(`Ride result "${resultId}" not found`);
      }
      return create(GetRideResultResponseSchema, {
        result: clone(PublicRideResultSchema, result),
      });
    },

    async getRegionalRider(req) {
      const store = loadFixtureStore();
      const rider = store.riders.find(
        (r) => r.id === req.riderId && r.regionCode === req.regionCode
      );
      if (!rider) {
        throw notFoundError(`Rider "${req.riderId}" not found`);
      }
      return create(GetRegionalRiderResponseSchema, {
        rider: clone(PublicRegionalRiderSchema, rider),
      });
    },

    async getRegionShowcase(req) {
      const store = loadFixtureStore();
      if (req.regionCode !== store.region.code) {
        throw notFoundError(`Unknown region "${req.regionCode}"`);
      }
      const featuredEvents = store.featuredEventIds
        .map((id) => store.events.find((e) => e.id === id))
        .filter((e): e is PublicEvent => e !== undefined)
        .map((e) => clone(PublicEventSchema, e));
      const featuredClubs = store.featuredClubIds
        .map((id) => store.clubSummaries.find((c) => c.id === id))
        .filter((c): c is PublicClubSummary => c !== undefined)
        .map((c) => clone(PublicClubSummarySchema, c));

      return create(GetRegionShowcaseResponseSchema, {
        regionCode: store.region.code,
        featuredEvents,
        featuredClubs,
        ...(store.editorialNote !== undefined
          ? { editorialNote: store.editorialNote }
          : {}),
      });
    },
  };
}
