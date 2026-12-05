import {
  fromJson,
  type JsonValue,
  type MessageInitShape,
} from '@bufbuild/protobuf';
import {
  Code,
  ConnectError,
  createRouterTransport,
  type Transport,
} from '@connectrpc/connect';
import {
  ListEventResultsResponseSchema,
  ListEventStartlistResponseSchema,
  ListEventsResponseSchema,
  PublicClubSchema,
  PublicClubSummarySchema,
  PublicRegionSchema,
  PublicRegionalRiderSchema,
  PublicRideResultSchema,
  PublicService,
  type ListEventResultsResponse,
  type ListEventStartlistResponse,
  type PublicClub,
  type PublicClubSummary,
  type PublicEvent,
  type PublicRegion,
  type PublicRegionalRider,
  type PublicRideResult,
} from '@buf/brevlylabs_public.bufbuild_es/brevly/public/v1/public_pb.js';
import clubsJson from './fixtures/clubs.json';
import eventsJson from './fixtures/events.json';
import regionJson from './fixtures/region.json';
import resultsJson from './fixtures/results.json';
import ridersJson from './fixtures/riders.json';
import showcaseJson from './fixtures/showcase.json';
import startlistsJson from './fixtures/startlists.json';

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
    const summary: MessageInitShape<typeof PublicClubSummarySchema> = {
      id: club.id,
      name: club.name,
      regionCode: club.regionCode,
      eventsCount: clubEvents.length,
      ...(nextActive?.window?.dateStart
        ? { nextStartDate: nextActive.window.dateStart }
        : {}),
      publicUrl: club.publicUrl,
    };
    return fromJson(PublicClubSummarySchema, summary as unknown as JsonValue);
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
        rideResults.set(entry.resultId, {
          ...fromJson(PublicRideResultSchema, {
            id: entry.resultId,
          }),
          event: ev,
          entry,
        });
      }
      for (const team of parsed.flecheTeams) {
        for (const member of team.members) {
          if (member.resultId && !rideResults.has(member.resultId)) {
            rideResults.set(member.resultId, {
              ...fromJson(PublicRideResultSchema, {
                id: member.resultId,
              }),
              event: ev,
              entry: member,
            });
          }
        }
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
 * In-memory ConnectRPC transport backed by schema-validated JSON fixtures in `./fixtures/`.
 * Serialization over `createRouterTransport` guarantees isolation between calls.
 */
export function createFixtureTransport(): Transport {
  return createRouterTransport(({ service }) => {
    service(PublicService, {
      getRegion(req) {
        const store = loadFixtureStore();
        if (req.regionCode !== store.region.code) {
          throw new ConnectError(
            `Unknown region "${req.regionCode}"`,
            Code.NotFound
          );
        }
        return { region: store.region };
      },

      listEvents(req) {
        const store = loadFixtureStore();
        const events = store.events.filter((ev) => {
          if (
            req.regionCode !== undefined &&
            ev.regionCode !== req.regionCode
          ) {
            return false;
          }
          if (req.clubId !== undefined && ev.clubInfo?.id !== req.clubId) {
            return false;
          }
          if (
            req.type !== undefined &&
            req.type !== '' &&
            ev.type !== req.type
          ) {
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

        return { events };
      },

      getEvent(req) {
        const store = loadFixtureStore();
        const found = store.events.find((ev) => ev.id === req.id);
        if (!found) {
          throw new ConnectError(`Event "${req.id}" not found`, Code.NotFound);
        }
        return { event: found };
      },

      listEventStartlist(req) {
        const store = loadFixtureStore();
        const eventId = req.id ?? '';
        const eventExists = store.events.some((ev) => ev.id === eventId);
        if (!eventExists) {
          throw new ConnectError(`Event "${eventId}" not found`, Code.NotFound);
        }
        const list = store.startlists.get(eventId);
        return { groups: list?.groups ?? [] };
      },

      listClubs(req) {
        const store = loadFixtureStore();
        const clubs = store.clubSummaries.filter(
          (c) => req.regionCode === undefined || c.regionCode === req.regionCode
        );
        return { clubs };
      },

      getClub(req) {
        const store = loadFixtureStore();
        const club = store.clubs.find(
          (c) =>
            c.id === req.id &&
            (req.regionCode === undefined || c.regionCode === req.regionCode)
        );
        if (!club) {
          throw new ConnectError(`Club "${req.id}" not found`, Code.NotFound);
        }
        const clubEvents = store.events.filter(
          (e) => e.clubInfo?.id === club.id
        );
        return {
          club,
          upcomingEvents: clubEvents.filter((e) => e.status !== 'finished'),
          pastEvents: clubEvents.filter((e) => e.status === 'finished'),
        };
      },

      listEventResults(req) {
        const store = loadFixtureStore();
        const eventId = req.eventId ?? '';
        const eventExists = store.events.some((ev) => ev.id === eventId);
        if (!eventExists) {
          throw new ConnectError(`Event "${eventId}" not found`, Code.NotFound);
        }
        const raw = store.eventResults.get(eventId);
        if (!raw) {
          return {
            eventId,
            published: false,
            entries: [],
            flecheTeams: [],
          };
        }
        const entries =
          req.trackId !== undefined && req.trackId !== ''
            ? raw.entries.filter((entry) => entry.trackId === req.trackId)
            : raw.entries;
        return {
          eventId: raw.eventId,
          published: raw.published,
          entries,
          flecheTeams: raw.flecheTeams,
        };
      },

      getRideResult(req) {
        const store = loadFixtureStore();
        const resultId = req.id ?? '';
        const result = store.rideResults.get(resultId);
        if (!result) {
          throw new ConnectError(
            `Ride result "${resultId}" not found`,
            Code.NotFound
          );
        }
        return { result };
      },

      getRegionalRider(req) {
        const store = loadFixtureStore();
        const rider = store.riders.find(
          (r) => r.id === req.riderId && r.regionCode === req.regionCode
        );
        if (!rider) {
          throw new ConnectError(
            `Rider "${req.riderId}" not found`,
            Code.NotFound
          );
        }
        return { rider };
      },

      getRegionShowcase(req) {
        const store = loadFixtureStore();
        if (req.regionCode !== store.region.code) {
          throw new ConnectError(
            `Unknown region "${req.regionCode}"`,
            Code.NotFound
          );
        }
        const featuredEvents = store.featuredEventIds
          .map((id) => store.events.find((e) => e.id === id))
          .filter((e): e is PublicEvent => e !== undefined);
        const featuredClubs = store.featuredClubIds
          .map((id) => store.clubSummaries.find((c) => c.id === id))
          .filter((c): c is PublicClubSummary => c !== undefined);

        return {
          regionCode: store.region.code,
          featuredEvents,
          featuredClubs,
          ...(store.editorialNote !== undefined
            ? { editorialNote: store.editorialNote }
            : {}),
        };
      },
    });
  });
}
