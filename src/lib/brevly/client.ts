import {
  Code,
  ConnectError,
  createClient,
  type Transport,
} from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-web';
import {
  PublicService,
  type PublicClubSummary,
  type PublicEvent,
  type PublicRegionalRider,
  type PublicRegion,
  type PublicRideResult,
  type StartlistGroup,
} from '@buf/brevlylabs_public.bufbuild_es/brevly/public/v1/public_pb.js';
import { BREVLY_PROD_API_URL } from '../../config';
import { createFixtureTransport } from './fixture-transport';
import { createCachedFetch } from './rpc-cache';
import {
  REGION_CODE,
  type BrevlyClient,
  type BrevlyLocale,
  type BrevlyResult,
  type BrevlyRuntimeConfig,
  type ClubDetail,
  type EventResults,
  type ListEventsParams,
  type RegionShowcase,
} from './types';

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

function resolveEnvValue(
  explicit: string | undefined,
  key: 'BREVLY_FIXTURES' | 'BREVLY_API_URL'
): string | undefined {
  if (explicit !== undefined) {
    return explicit;
  }
  // Check runtime process.env first (populated from Worker vars via nodejs_compat)
  // before Vite's build-time import.meta.env.
  const processEnvValue = process.env?.[key];
  if (processEnvValue !== undefined) {
    return processEnvValue;
  }
  const metaEnv = (import.meta as { env?: Record<string, unknown> }).env;
  if (typeof metaEnv?.[key] === 'string') {
    return metaEnv[key];
  }
  return undefined;
}

/**
 * Returns `true` when the layout should show the preview-environment banner:
 * explicit CMS `previewMode`, dev fixture transport enabled, or non-prod API URL.
 */
export function isBrevlyPreviewMode(
  previewModeFlag: boolean,
  config?: BrevlyRuntimeConfig
): boolean {
  if (previewModeFlag) {
    return true;
  }
  if (resolveEnvValue(config?.brevlyFixtures, 'BREVLY_FIXTURES') === '1') {
    return true;
  }
  const rawApiUrl = resolveEnvValue(config?.apiUrl, 'BREVLY_API_URL');
  const apiUrl =
    rawApiUrl !== undefined ? rawApiUrl.trim() : BREVLY_PROD_API_URL;
  return apiUrl !== BREVLY_PROD_API_URL;
}

function resolveTransport(
  config: BrevlyRuntimeConfig | undefined,
  isProd: boolean
): Transport | undefined {
  if (config?.transport) {
    return config.transport;
  }
  const fixturesFlag = resolveEnvValue(
    config?.brevlyFixtures,
    'BREVLY_FIXTURES'
  );
  if (!import.meta.env.PROD && !isProd && fixturesFlag === '1') {
    return createFixtureTransport();
  }
  const rawApiUrl = resolveEnvValue(config?.apiUrl, 'BREVLY_API_URL');
  if (rawApiUrl !== undefined && rawApiUrl.trim() === '') {
    return undefined;
  }
  const apiUrl = rawApiUrl?.trim() || BREVLY_PROD_API_URL;
  // @connectrpc/connect-web defaults to `redirect: "error"`, which throws a
  // TypeError on Cloudflare Workers unless the `fetch_redirect_error` compat
  // flag is enabled. Rewrite `redirect: "error"` to `"manual"` so Connect's
  // own status validation handles any unexpected 3xx without rejecting early.
  const baseFetch: typeof globalThis.fetch =
    config?.fetch ??
    ((input, init) => {
      if (init?.redirect === 'error') {
        const { redirect: _redirect, ...rest } = init;
        return globalThis.fetch(input, { ...rest, redirect: 'manual' });
      }
      return globalThis.fetch(input, init);
    });
  const cacheStorage =
    config?.cache ??
    (typeof globalThis.caches !== 'undefined'
      ? (globalThis.caches as BrevlyRuntimeConfig['cache'])
      : undefined);
  const runtimeFetch = createCachedFetch({
    fetch: baseFetch,
    cacheStorage,
    now: config?.now,
  });
  return createConnectTransport({
    baseUrl: apiUrl,
    useHttpGet: true,
    fetch: runtimeFetch,
  });
}

function mapError<T>(err: unknown): BrevlyResult<T> {
  const connectErr = ConnectError.from(err);
  if (connectErr.code === Code.NotFound) {
    return { status: 'not_found' };
  }
  return { status: 'unavailable', reason: connectErr.message };
}

function isNumericId(id: string): boolean {
  return NUMERIC_ID.test(id);
}

/** Creates a typed client for `brevly.public.v1.PublicService` pinned to region `by`. */
export function createBrevlyClient(config?: BrevlyRuntimeConfig): BrevlyClient {
  const isProd = resolveIsProd(config);
  const transport = resolveTransport(config, isProd);
  const rpc = transport ? createClient(PublicService, transport) : undefined;

  const disabledReason = isProd
    ? 'Live Brevly transport is not configured'
    : 'Brevly fixtures are disabled and live transport is not configured';

  async function callRpc<T>(
    invoke: (client: NonNullable<typeof rpc>) => Promise<BrevlyResult<T>>
  ): Promise<BrevlyResult<T>> {
    if (!rpc) {
      return { status: 'unavailable', reason: disabledReason };
    }
    try {
      return await invoke(rpc);
    } catch (err) {
      return mapError(err);
    }
  }

  return {
    getRegion(params): Promise<BrevlyResult<PublicRegion>> {
      return callRpc<PublicRegion>(async (client) => {
        const res = await client.getRegion({
          regionCode: REGION_CODE,
          ...(params?.locale !== undefined ? { locale: params.locale } : {}),
        });
        if (!res.region) return { status: 'not_found' };
        return { status: 'ok', data: res.region };
      });
    },

    listEvents(params): Promise<BrevlyResult<PublicEvent[]>> {
      return callRpc<PublicEvent[]>(async (client) => {
        if (params?.clubId !== undefined && !isNumericId(params.clubId)) {
          return { status: 'ok', data: [] };
        }
        const res = await client.listEvents({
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
      return callRpc<PublicEvent>(async (client) => {
        if (!isNumericId(params.id)) return { status: 'not_found' };
        const res = await client.getEvent({
          id: params.id,
          ...(params.locale !== undefined ? { locale: params.locale } : {}),
        });
        if (!res.event) return { status: 'not_found' };
        return { status: 'ok', data: res.event };
      });
    },

    listEventStartlist(params): Promise<BrevlyResult<StartlistGroup[]>> {
      return callRpc<StartlistGroup[]>(async (client) => {
        if (!isNumericId(params.id)) return { status: 'not_found' };
        const res = await client.listEventStartlist({ id: params.id });
        return { status: 'ok', data: res.groups };
      });
    },

    listClubs(params): Promise<BrevlyResult<PublicClubSummary[]>> {
      return callRpc<PublicClubSummary[]>(async (client) => {
        const res = await client.listClubs({
          regionCode: REGION_CODE,
          ...(params?.locale !== undefined ? { locale: params.locale } : {}),
        });
        return { status: 'ok', data: res.clubs };
      });
    },

    getClub(params): Promise<BrevlyResult<ClubDetail>> {
      return callRpc<ClubDetail>(async (client) => {
        if (!isNumericId(params.id)) return { status: 'not_found' };
        const res = await client.getClub({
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
      return callRpc<EventResults>(async (client) => {
        if (!isNumericId(params.eventId)) return { status: 'not_found' };
        const res = await client.listEventResults({
          eventId: params.eventId,
          ...(params.trackId !== undefined ? { trackId: params.trackId } : {}),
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
      });
    },

    getRideResult(params): Promise<BrevlyResult<PublicRideResult>> {
      return callRpc<PublicRideResult>(async (client) => {
        if (!isNumericId(params.id)) return { status: 'not_found' };
        const res = await client.getRideResult({
          id: params.id,
          ...(params.locale !== undefined ? { locale: params.locale } : {}),
        });
        if (!res.result) return { status: 'not_found' };
        return { status: 'ok', data: res.result };
      });
    },

    getRegionalRider(params): Promise<BrevlyResult<PublicRegionalRider>> {
      return callRpc<PublicRegionalRider>(async (client) => {
        if (!isNumericId(params.riderId)) return { status: 'not_found' };
        const res = await client.getRegionalRider({
          regionCode: REGION_CODE,
          riderId: params.riderId,
          ...(params.locale !== undefined ? { locale: params.locale } : {}),
        });
        if (!res.rider) return { status: 'not_found' };
        return { status: 'ok', data: res.rider };
      });
    },

    getRegionShowcase(params): Promise<BrevlyResult<RegionShowcase>> {
      return callRpc<RegionShowcase>(async (client) => {
        const res = await client.getRegionShowcase({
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
      });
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
