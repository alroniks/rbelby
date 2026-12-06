import type { RpcCache, RpcCacheStorage } from './types';

export const BREVLY_RPC_CACHE_NAME = 'brevly-rpc-v1' as const;

const BREVLY_CACHE_ORIGIN = 'https://rbel.by/__brevly_rpc_cache';
const CACHED_AT_HEADER = 'x-brevly-cached-at';
const PUBLIC_SERVICE_RPC_RE =
  /\/brevly\.public\.v1\.PublicService\/([A-Za-z0-9]+)$/;

export interface RpcCachePolicy {
  freshMs: number;
  staleMs: number;
  staleSeconds: number;
}

const CLUB_DIRECTORY_RPC_POLICY: RpcCachePolicy = {
  freshMs: 3_600_000, // 1 hour
  staleMs: 86_400_000, // 24 hours
  staleSeconds: 86_400,
};

const LIST_RPC_POLICY: RpcCachePolicy = {
  freshMs: 900_000, // 15 minutes
  staleMs: 86_400_000, // 24 hours
  staleSeconds: 86_400,
};

const DETAIL_RPC_POLICY: RpcCachePolicy = {
  freshMs: 120_000, // 2 minutes
  staleMs: 3_600_000, // 1 hour
  staleSeconds: 3_600,
};

const RPC_CACHE_POLICIES: Record<string, RpcCachePolicy> = {
  GetRegion: CLUB_DIRECTORY_RPC_POLICY,
  ListClubs: CLUB_DIRECTORY_RPC_POLICY,
  GetClub: CLUB_DIRECTORY_RPC_POLICY,
  ListEvents: LIST_RPC_POLICY,
  GetEvent: DETAIL_RPC_POLICY,
  ListEventStartlist: DETAIL_RPC_POLICY,
  ListEventResults: DETAIL_RPC_POLICY,
  GetRideResult: DETAIL_RPC_POLICY,
  GetRegionalRider: DETAIL_RPC_POLICY,
  GetRegionShowcase: DETAIL_RPC_POLICY,
};

interface BufferedCachedResponse {
  status: number;
  statusText: string;
  headers: Array<[string, string]>;
  body: Uint8Array;
}

/** Creates a bounded isolate-local in-memory `RpcCacheStorage` with FIFO eviction. */
export function createInMemoryRpcCacheStorage(
  maxEntries = 256
): RpcCacheStorage {
  const buckets = new Map<string, Map<string, BufferedCachedResponse>>();

  const getBucket = (
    cacheName: string
  ): Map<string, BufferedCachedResponse> => {
    let bucket = buckets.get(cacheName);
    if (!bucket) {
      bucket = new Map();
      buckets.set(cacheName, bucket);
    }
    return bucket;
  };

  return {
    async open(cacheName: string): Promise<RpcCache> {
      const bucket = getBucket(cacheName);
      return {
        async match(request: Request): Promise<Response | undefined> {
          const entry = bucket.get(request.url);
          if (!entry) return undefined;
          return new Response(new Uint8Array(entry.body), {
            status: entry.status,
            statusText: entry.statusText,
            headers: new Headers(entry.headers),
          });
        },
        async put(request: Request, response: Response): Promise<void> {
          const body = new Uint8Array(await response.arrayBuffer());
          const headers = Array.from(response.headers.entries());
          if (!bucket.has(request.url) && bucket.size >= maxEntries) {
            const oldestKey = bucket.keys().next().value;
            if (oldestKey !== undefined) {
              bucket.delete(oldestKey);
            }
          }
          bucket.set(request.url, {
            status: response.status,
            statusText: response.statusText,
            headers,
            body,
          });
        },
        async delete(request: Request): Promise<boolean> {
          return bucket.delete(request.url);
        },
      };
    },
  };
}

/** Chains a fast primary `RpcCacheStorage` (L1) in front of an optional secondary cache (L2). */
export function createTieredRpcCacheStorage(
  primary: RpcCacheStorage,
  secondary?: RpcCacheStorage
): RpcCacheStorage {
  if (!secondary) return primary;

  return {
    async open(cacheName: string): Promise<RpcCache> {
      const [primaryCache, secondaryCache] = await Promise.all([
        primary.open(cacheName),
        secondary.open(cacheName).catch(() => undefined),
      ]);

      return {
        async match(request: Request): Promise<Response | undefined> {
          const primaryHit = await primaryCache.match(request);
          if (primaryHit) return primaryHit;
          if (!secondaryCache) return undefined;

          const secondaryHit = await secondaryCache.match(request);
          if (!secondaryHit) return undefined;

          await primaryCache.put(request, secondaryHit.clone()).catch(() => {});
          return secondaryHit;
        },
        async put(request: Request, response: Response): Promise<void> {
          await primaryCache.put(request, response.clone());
          if (secondaryCache) {
            await secondaryCache.put(request, response).catch(() => {});
          }
        },
        async delete(request: Request): Promise<boolean> {
          const [primaryDeleted, secondaryDeleted] = await Promise.all([
            primaryCache.delete(request),
            secondaryCache
              ? secondaryCache.delete(request).catch(() => false)
              : Promise.resolve(false),
          ]);
          return primaryDeleted || secondaryDeleted;
        },
      };
    },
  };
}

const defaultMemoryCacheStorage = createInMemoryRpcCacheStorage();

/** Returns the default L1+L2 cache storage for runtime Brevly RPC calls. */
export function getDefaultRpcCacheStorage(
  edgeCache?: RpcCacheStorage
): RpcCacheStorage {
  return createTieredRpcCacheStorage(defaultMemoryCacheStorage, edgeCache);
}

/** Returns the cache freshness/stale policy for a `brevly.public.v1.PublicService` RPC URL, if cacheable. */
export function resolveRpcCachePolicy(url: URL): RpcCachePolicy | undefined {
  const match = PUBLIC_SERVICE_RPC_RE.exec(url.pathname);
  if (!match) return undefined;
  return RPC_CACHE_POLICIES[match[1]];
}

/** Builds a deterministic synthetic URL on `rbel.by`'s own origin so Workers Cache keys work across zones. */
export function buildRpcCacheKeyUrl(upstreamUrl: URL): string {
  const sortedParams = [...upstreamUrl.searchParams.entries()].sort((a, b) =>
    a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])
  );
  const canonical = new URLSearchParams(sortedParams).toString();
  const query = canonical ? `?${canonical}` : '';
  return `${BREVLY_CACHE_ORIGIN}/${encodeURIComponent(upstreamUrl.host)}${upstreamUrl.pathname}${query}`;
}

function resolveRequestMethod(
  input: string | URL | Request,
  init?: RequestInit
): string {
  if (init?.method) return init.method.toUpperCase();
  if (typeof Request !== 'undefined' && input instanceof Request) {
    return input.method.toUpperCase();
  }
  return 'GET';
}

function resolveRequestUrl(input: string | URL | Request): URL | undefined {
  try {
    if (typeof input === 'string') return new URL(input);
    if (input instanceof URL) return input;
    return new URL(input.url);
  } catch {
    return undefined;
  }
}

async function storeCachedResponse(
  cache: Awaited<ReturnType<RpcCacheStorage['open']>>,
  cacheRequest: Request,
  response: Response,
  policy: RpcCachePolicy,
  cachedAtMs: number
): Promise<void> {
  try {
    const cloned = response.clone();
    const headers = new Headers(cloned.headers);
    headers.delete('set-cookie');
    headers.set('cache-control', `public, max-age=${policy.staleSeconds}`);
    headers.set(CACHED_AT_HEADER, String(cachedAtMs));
    await cache.put(
      cacheRequest,
      new Response(cloned.body, {
        status: 200,
        statusText: cloned.statusText,
        headers,
      })
    );
  } catch {
    // Cache writes must never fail live API responses.
  }
}

/**
 * Wraps `fetch` for ConnectRPC GET calls with Workers Cache API freshness + stale-if-error fallback.
 * Never caches non-200 responses and evicts stale entries on 404.
 */
export function createCachedFetch(options: {
  fetch: typeof globalThis.fetch;
  cacheStorage?: RpcCacheStorage;
  now?: () => number;
}): typeof globalThis.fetch {
  const { fetch: upstreamFetch, cacheStorage, now = Date.now } = options;

  return async (input, init) => {
    if (!cacheStorage || resolveRequestMethod(input, init) !== 'GET') {
      return upstreamFetch(input, init);
    }

    const upstreamUrl = resolveRequestUrl(input);
    const policy = upstreamUrl ? resolveRpcCachePolicy(upstreamUrl) : undefined;
    if (!upstreamUrl || !policy) {
      return upstreamFetch(input, init);
    }

    const cacheKey = buildRpcCacheKeyUrl(upstreamUrl);
    const cacheRequest = new Request(cacheKey, { method: 'GET' });

    let cache: Awaited<ReturnType<RpcCacheStorage['open']>> | undefined;
    let cached: Response | undefined;
    let staleCandidate: Response | undefined;

    try {
      cache = await cacheStorage.open(BREVLY_RPC_CACHE_NAME);
      cached = await cache.match(cacheRequest);
      if (cached) {
        const cachedAt = Number(cached.headers.get(CACHED_AT_HEADER));
        if (Number.isFinite(cachedAt)) {
          const ageMs = now() - cachedAt;
          if (ageMs >= 0 && ageMs < policy.freshMs) {
            return cached.clone();
          }
          if (ageMs >= 0 && ageMs < policy.staleMs) {
            staleCandidate = cached;
          }
        }
      }
    } catch {
      cache = undefined;
    }

    let response: Response;
    try {
      response = await upstreamFetch(input, init);
    } catch (err) {
      if (staleCandidate) {
        return staleCandidate.clone();
      }
      throw err;
    }

    if (response.status === 200) {
      if (cache) {
        await storeCachedResponse(cache, cacheRequest, response, policy, now());
      }
      return response;
    }

    if (response.status >= 500 || response.status === 429) {
      if (staleCandidate) {
        return staleCandidate.clone();
      }
      return response;
    }

    if (cache && cached && response.status === 404) {
      await cache.delete(cacheRequest).catch(() => {});
    }

    return response;
  };
}
