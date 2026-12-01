import type { MessageInitShape } from '@bufbuild/protobuf';
import type {
  GetClubRequestSchema,
  GetClubResponse,
  GetEventRequestSchema,
  GetEventResponse,
  GetRegionRequestSchema,
  GetRegionResponse,
  GetRegionShowcaseRequestSchema,
  GetRegionShowcaseResponse,
  GetRegionalRiderRequestSchema,
  GetRegionalRiderResponse,
  GetRideResultRequestSchema,
  GetRideResultResponse,
  ListClubsRequestSchema,
  ListClubsResponse,
  ListEventResultsRequestSchema,
  ListEventResultsResponse,
  ListEventStartlistRequestSchema,
  ListEventStartlistResponse,
  ListEventsRequestSchema,
  ListEventsResponse,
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

/**
 * ConnectRPC / gRPC canonical status codes used for error mapping.
 * Kept aligned with `@connectrpc/connect` `Code` until spec 0031 adds the live transport.
 */
export const ConnectCode = {
  Canceled: 1,
  Unknown: 2,
  InvalidArgument: 3,
  DeadlineExceeded: 4,
  NotFound: 5,
  Unavailable: 14,
} as const;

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

export interface PublicServiceCaller {
  getRegion(
    req: MessageInitShape<typeof GetRegionRequestSchema>
  ): Promise<GetRegionResponse>;
  listEvents(
    req: MessageInitShape<typeof ListEventsRequestSchema>
  ): Promise<ListEventsResponse>;
  getEvent(
    req: MessageInitShape<typeof GetEventRequestSchema>
  ): Promise<GetEventResponse>;
  listEventStartlist(
    req: MessageInitShape<typeof ListEventStartlistRequestSchema>
  ): Promise<ListEventStartlistResponse>;
  listClubs(
    req: MessageInitShape<typeof ListClubsRequestSchema>
  ): Promise<ListClubsResponse>;
  getClub(
    req: MessageInitShape<typeof GetClubRequestSchema>
  ): Promise<GetClubResponse>;
  listEventResults(
    req: MessageInitShape<typeof ListEventResultsRequestSchema>
  ): Promise<ListEventResultsResponse>;
  getRideResult(
    req: MessageInitShape<typeof GetRideResultRequestSchema>
  ): Promise<GetRideResultResponse>;
  getRegionalRider(
    req: MessageInitShape<typeof GetRegionalRiderRequestSchema>
  ): Promise<GetRegionalRiderResponse>;
  getRegionShowcase(
    req: MessageInitShape<typeof GetRegionShowcaseRequestSchema>
  ): Promise<GetRegionShowcaseResponse>;
}

export interface BrevlyRuntimeConfig {
  isProd?: boolean;
  brevlyFixtures?: string;
  caller?: Partial<PublicServiceCaller>;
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
