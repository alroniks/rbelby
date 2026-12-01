import { createFixtureCaller } from './fixture-caller';
import {
  ConnectCode,
  REGION_CODE,
  type BrevlyClient,
  type BrevlyLocale,
  type BrevlyResult,
  type BrevlyRuntimeConfig,
  type ClubDetail,
  type EventResults,
  type ListEventsParams,
  type PublicServiceCaller,
  type RegionShowcase,
} from './types';
import type {
  PublicClubSummary,
  PublicEvent,
  PublicRegionalRider,
  PublicRegion,
  PublicRideResult,
  StartlistGroup,
} from '@buf/brevlylabs_public.bufbuild_es/brevly/public/v1/public_pb.js';

const NUMERIC_ID = /^\d+$/;

function resolveIsProd(config?: BrevlyRuntimeConfig): boolean {
  if (config?.isProd !== undefined) {
    return config.isProd;
  }
  const metaEnv = (import.meta as { env?: Record<string, unknown> }).env;
  if (typeof metaEnv?.PROD === 'boolean') {
    return metaEnv.PROD;
  }
  return process.env?.NODE_ENV === 'production';
}

function resolveFixturesFlag(config?: BrevlyRuntimeConfig): string | undefined {
  if (config?.brevlyFixtures !== undefined) {
    return config.brevlyFixtures;
  }
  const metaEnv = (import.meta as { env?: Record<string, unknown> }).env;
  if (typeof metaEnv?.BREVLY_FIXTURES === 'string') {
    return metaEnv.BREVLY_FIXTURES;
  }
  return process.env?.BREVLY_FIXTURES;
}

function isNotFoundError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const code = (err as { code?: unknown }).code;
  return (
    code === ConnectCode.NotFound ||
    code === 'not_found' ||
    code === 'NOT_FOUND'
  );
}

function mapError<T>(err: unknown): BrevlyResult<T> {
  if (isNotFoundError(err)) {
    return { status: 'not_found' };
  }
  const reason = err instanceof Error ? err.message : String(err);
  return { status: 'unavailable', reason };
}

function unavailableResult<T>(reason: string): BrevlyResult<T> {
  return { status: 'unavailable', reason };
}

function isNumericId(id: string): boolean {
  return NUMERIC_ID.test(id);
}

/** Creates a typed client for `brevly.public.v1.PublicService` pinned to region `by`. */
export function createBrevlyClient(config?: BrevlyRuntimeConfig): BrevlyClient {
  const isProd = resolveIsProd(config);
  const fixturesFlag = resolveFixturesFlag(config);
  const activeCaller: Partial<PublicServiceCaller> | undefined =
    config?.caller ??
    (!isProd && fixturesFlag === '1' ? createFixtureCaller() : undefined);

  const disabledReason = isProd
    ? 'Live Brevly transport is not configured'
    : 'Brevly fixtures are disabled and live transport is not configured';

  async function callRpc<K extends keyof PublicServiceCaller, T>(
    method: K,
    invoke: (
      fn: NonNullable<PublicServiceCaller[K]>
    ) => Promise<BrevlyResult<T>>
  ): Promise<BrevlyResult<T>> {
    if (!activeCaller) {
      return unavailableResult(disabledReason);
    }

    const fn = activeCaller[method];
    if (!fn) {
      return unavailableResult(`Missing RPC handler for ${String(method)}`);
    }

    try {
      return await invoke(fn);
    } catch (err) {
      return mapError(err);
    }
  }

  return {
    getRegion(params): Promise<BrevlyResult<PublicRegion>> {
      return callRpc<'getRegion', PublicRegion>('getRegion', async (fn) => {
        const res = await fn({
          regionCode: REGION_CODE,
          ...(params?.locale !== undefined ? { locale: params.locale } : {}),
        });
        if (!res.region) return { status: 'not_found' };
        return { status: 'ok', data: res.region };
      });
    },

    listEvents(params): Promise<BrevlyResult<PublicEvent[]>> {
      return callRpc<'listEvents', PublicEvent[]>('listEvents', async (fn) => {
        if (params?.clubId !== undefined && !isNumericId(params.clubId)) {
          return { status: 'ok', data: [] };
        }
        const res = await fn({
          regionCode: REGION_CODE,
          ...(params?.clubId !== undefined ? { clubId: params.clubId } : {}),
          ...(params?.type !== undefined ? { type: params.type } : {}),
          ...(params?.month !== undefined ? { month: params.month } : {}),
          ...(params?.minDistanceKm !== undefined
            ? { minDistanceKm: params.minDistanceKm }
            : {}),
          ...(params?.maxDistanceKm !== undefined
            ? { maxDistanceKm: params.maxDistanceKm }
            : {}),
          ...(params?.activeOnly !== undefined
            ? { activeOnly: params.activeOnly }
            : {}),
          ...(params?.locale !== undefined ? { locale: params.locale } : {}),
        });
        return { status: 'ok', data: res.events };
      });
    },

    getEvent(params): Promise<BrevlyResult<PublicEvent>> {
      return callRpc<'getEvent', PublicEvent>('getEvent', async (fn) => {
        if (!isNumericId(params.id)) return { status: 'not_found' };
        const res = await fn({
          id: params.id,
          ...(params.locale !== undefined ? { locale: params.locale } : {}),
        });
        if (!res.event) return { status: 'not_found' };
        return { status: 'ok', data: res.event };
      });
    },

    listEventStartlist(params): Promise<BrevlyResult<StartlistGroup[]>> {
      return callRpc<'listEventStartlist', StartlistGroup[]>(
        'listEventStartlist',
        async (fn) => {
          if (!isNumericId(params.id)) return { status: 'not_found' };
          const res = await fn({ id: params.id });
          return { status: 'ok', data: res.groups };
        }
      );
    },

    listClubs(params): Promise<BrevlyResult<PublicClubSummary[]>> {
      return callRpc<'listClubs', PublicClubSummary[]>(
        'listClubs',
        async (fn) => {
          const res = await fn({
            regionCode: REGION_CODE,
            ...(params?.locale !== undefined ? { locale: params.locale } : {}),
          });
          return { status: 'ok', data: res.clubs };
        }
      );
    },

    getClub(params): Promise<BrevlyResult<ClubDetail>> {
      return callRpc<'getClub', ClubDetail>('getClub', async (fn) => {
        if (!isNumericId(params.id)) return { status: 'not_found' };
        const res = await fn({
          id: params.id,
          regionCode: REGION_CODE,
          ...(params.locale !== undefined ? { locale: params.locale } : {}),
        });
        if (!res.club) return { status: 'not_found' };
        return {
          status: 'ok',
          data: {
            club: res.club,
            upcomingEvents: res.upcomingEvents,
            pastEvents: res.pastEvents,
          },
        };
      });
    },

    listEventResults(params): Promise<BrevlyResult<EventResults>> {
      return callRpc<'listEventResults', EventResults>(
        'listEventResults',
        async (fn) => {
          if (!isNumericId(params.eventId)) return { status: 'not_found' };
          const res = await fn({
            eventId: params.eventId,
            ...(params.trackId !== undefined
              ? { trackId: params.trackId }
              : {}),
            ...(params.locale !== undefined ? { locale: params.locale } : {}),
          });
          return {
            status: 'ok',
            data: {
              eventId: res.eventId,
              published: res.published,
              entries: res.entries,
              flecheTeams: res.flecheTeams,
            },
          };
        }
      );
    },

    getRideResult(params): Promise<BrevlyResult<PublicRideResult>> {
      return callRpc<'getRideResult', PublicRideResult>(
        'getRideResult',
        async (fn) => {
          if (!isNumericId(params.id)) return { status: 'not_found' };
          const res = await fn({
            id: params.id,
            ...(params.locale !== undefined ? { locale: params.locale } : {}),
          });
          if (!res.result) return { status: 'not_found' };
          return { status: 'ok', data: res.result };
        }
      );
    },

    getRegionalRider(params): Promise<BrevlyResult<PublicRegionalRider>> {
      return callRpc<'getRegionalRider', PublicRegionalRider>(
        'getRegionalRider',
        async (fn) => {
          if (!isNumericId(params.riderId)) return { status: 'not_found' };
          const res = await fn({
            regionCode: REGION_CODE,
            riderId: params.riderId,
            ...(params.locale !== undefined ? { locale: params.locale } : {}),
          });
          if (!res.rider) return { status: 'not_found' };
          return { status: 'ok', data: res.rider };
        }
      );
    },

    getRegionShowcase(params): Promise<BrevlyResult<RegionShowcase>> {
      return callRpc<'getRegionShowcase', RegionShowcase>(
        'getRegionShowcase',
        async (fn) => {
          const res = await fn({
            regionCode: REGION_CODE,
            ...(params?.locale !== undefined ? { locale: params.locale } : {}),
          });
          return {
            status: 'ok',
            data: {
              regionCode: res.regionCode,
              featuredEvents: res.featuredEvents,
              featuredClubs: res.featuredClubs,
              ...(res.editorialNote !== undefined
                ? { editorialNote: res.editorialNote }
                : {}),
            },
          };
        }
      );
    },
  };
}

export function getRegion(
  params?: { locale?: BrevlyLocale },
  config?: BrevlyRuntimeConfig
): Promise<BrevlyResult<PublicRegion>> {
  return createBrevlyClient(config).getRegion(params);
}

export function listEvents(
  params?: ListEventsParams,
  config?: BrevlyRuntimeConfig
): Promise<BrevlyResult<PublicEvent[]>> {
  return createBrevlyClient(config).listEvents(params);
}

export function getEvent(
  params: { id: string; locale?: BrevlyLocale },
  config?: BrevlyRuntimeConfig
): Promise<BrevlyResult<PublicEvent>> {
  return createBrevlyClient(config).getEvent(params);
}

export function listEventStartlist(
  params: { id: string },
  config?: BrevlyRuntimeConfig
): Promise<BrevlyResult<StartlistGroup[]>> {
  return createBrevlyClient(config).listEventStartlist(params);
}

export function listClubs(
  params?: { locale?: BrevlyLocale },
  config?: BrevlyRuntimeConfig
): Promise<BrevlyResult<PublicClubSummary[]>> {
  return createBrevlyClient(config).listClubs(params);
}

export function getClub(
  params: { id: string; locale?: BrevlyLocale },
  config?: BrevlyRuntimeConfig
): Promise<BrevlyResult<ClubDetail>> {
  return createBrevlyClient(config).getClub(params);
}

export function listEventResults(
  params: { eventId: string; trackId?: string; locale?: BrevlyLocale },
  config?: BrevlyRuntimeConfig
): Promise<BrevlyResult<EventResults>> {
  return createBrevlyClient(config).listEventResults(params);
}

export function getRideResult(
  params: { id: string; locale?: BrevlyLocale },
  config?: BrevlyRuntimeConfig
): Promise<BrevlyResult<PublicRideResult>> {
  return createBrevlyClient(config).getRideResult(params);
}

export function getRegionalRider(
  params: { riderId: string; locale?: BrevlyLocale },
  config?: BrevlyRuntimeConfig
): Promise<BrevlyResult<PublicRegionalRider>> {
  return createBrevlyClient(config).getRegionalRider(params);
}

export function getRegionShowcase(
  params?: { locale?: BrevlyLocale },
  config?: BrevlyRuntimeConfig
): Promise<BrevlyResult<RegionShowcase>> {
  return createBrevlyClient(config).getRegionShowcase(params);
}
