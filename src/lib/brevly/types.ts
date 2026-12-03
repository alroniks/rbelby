import type { Transport } from '@connectrpc/connect';
import type {
  PublicClub,
  PublicClubSummary,
  PublicEvent,
  PublicFlecheTeamResult,
  PublicRegionalRider,
  PublicRegion,
  PublicResultEntry,
  PublicRideResult,
  StartlistGroup,
} from '@buf/brevlylabs_public.bufbuild_es/brevly/public/v1/public_pb.js';

export const REGION_CODE = 'by' as const;
export type RegionCode = typeof REGION_CODE;
export type BrevlyLocale = 'ru' | 'be' | 'en';

export type BrevlyResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'not_found' }
  | { status: 'unavailable'; reason?: string };

export interface ClubDetail {
  club: PublicClub;
  upcomingEvents: PublicEvent[];
  pastEvents: PublicEvent[];
}

export interface EventResults {
  eventId: string;
  published: boolean;
  entries: PublicResultEntry[];
  flecheTeams: PublicFlecheTeamResult[];
}

export interface RegionShowcase {
  regionCode: string;
  featuredEvents: PublicEvent[];
  featuredClubs: PublicClubSummary[];
  editorialNote?: string;
}

export interface ListEventsParams {
  clubId?: string;
  type?: string;
  month?: string;
  minDistanceKm?: number;
  maxDistanceKm?: number;
  activeOnly?: boolean;
  locale?: BrevlyLocale;
}

export interface RpcCache {
  match(request: Request | string): Promise<Response | undefined>;
  put(request: Request | string, response: Response): Promise<void>;
  delete(request: Request | string): Promise<boolean>;
}

export interface RpcCacheStorage {
  open(cacheName: string): Promise<RpcCache>;
}

export interface BrevlyRuntimeConfig {
  isProd?: boolean;
  brevlyFixtures?: string;
  apiUrl?: string;
  fetch?: typeof globalThis.fetch;
  transport?: Transport;
  cache?: RpcCacheStorage;
  now?: () => number;
}

export interface BrevlyClient {
  getRegion(params?: {
    locale?: BrevlyLocale;
  }): Promise<BrevlyResult<PublicRegion>>;
  listEvents(params?: ListEventsParams): Promise<BrevlyResult<PublicEvent[]>>;
  getEvent(params: {
    id: string;
    locale?: BrevlyLocale;
  }): Promise<BrevlyResult<PublicEvent>>;
  listEventStartlist(params: {
    id: string;
  }): Promise<BrevlyResult<StartlistGroup[]>>;
  listClubs(params?: {
    locale?: BrevlyLocale;
  }): Promise<BrevlyResult<PublicClubSummary[]>>;
  getClub(params: {
    id: string;
    locale?: BrevlyLocale;
  }): Promise<BrevlyResult<ClubDetail>>;
  listEventResults(params: {
    eventId: string;
    trackId?: string;
    locale?: BrevlyLocale;
  }): Promise<BrevlyResult<EventResults>>;
  getRideResult(params: {
    id: string;
    locale?: BrevlyLocale;
  }): Promise<BrevlyResult<PublicRideResult>>;
  getRegionalRider(params: {
    riderId: string;
    locale?: BrevlyLocale;
  }): Promise<BrevlyResult<PublicRegionalRider>>;
  getRegionShowcase(params?: {
    locale?: BrevlyLocale;
  }): Promise<BrevlyResult<RegionShowcase>>;
}
