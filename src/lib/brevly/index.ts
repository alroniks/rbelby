export {
  Code,
  ConnectError,
  createClient,
  type Client,
  type Transport,
} from '@connectrpc/connect';

export {
  ControlPointSchema,
  DateWindowSchema,
  PublicClubSchema,
  PublicClubSummarySchema,
  PublicControlSplitSchema,
  PublicEventAnnouncementSchema,
  PublicEventClubSchema,
  PublicEventResultsSummarySchema,
  PublicEventSchema,
  PublicFlecheTeamResultSchema,
  PublicRegionSchema,
  PublicRegionalRiderSchema,
  PublicResultEntrySchema,
  PublicRideResultSchema,
  PublicRiderRideSchema,
  PublicService,
  StartlistGroupSchema,
  TrackSchema,
} from '@buf/brevlylabs_public.bufbuild_es/brevly/public/v1/public_pb.js';

export type {
  ControlPoint,
  DateWindow,
  PublicClub,
  PublicClubSummary,
  PublicControlSplit,
  PublicEvent,
  PublicEventAnnouncement,
  PublicEventClub,
  PublicEventResultsSummary,
  PublicFlecheTeamResult,
  PublicRegion,
  PublicRegionalRider,
  PublicResultEntry,
  PublicRideResult,
  PublicRiderRide,
  StartlistGroup,
  Track,
} from '@buf/brevlylabs_public.bufbuild_es/brevly/public/v1/public_pb.js';

export { REGION_CODE } from './types';
export type {
  BrevlyClient,
  BrevlyLocale,
  BrevlyResult,
  BrevlyRuntimeConfig,
  ClubDetail,
  EventResults,
  ListEventsParams,
  RegionShowcase,
  RpcCache,
  RpcCacheStorage,
} from './types';

export {
  BREVLY_RPC_CACHE_NAME,
  buildRpcCacheKeyUrl,
  createCachedFetch,
  createInMemoryRpcCacheStorage,
  createTieredRpcCacheStorage,
  getDefaultRpcCacheStorage,
  resolveRpcCachePolicy,
} from './rpc-cache';

export {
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
} from './client';
