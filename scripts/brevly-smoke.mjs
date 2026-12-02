#!/usr/bin/env node
/**
 * Live smoke test for Brevly's public ConnectRPC API (`brevly.public.v1.PublicService`).
 *
 * Usage:
 *   node scripts/brevly-smoke.mjs [api-url]
 *
 * Defaults to `process.env.BREVLY_API_URL || 'https://brevly.app/api'`.
 */
import { Code, ConnectError, createClient } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-web';
import { PublicService } from '@buf/brevlylabs_public.bufbuild_es/brevly/public/v1/public_pb.js';

const REGION_CODE = 'by';
const FALLBACK_PROBE_ID = '1';

const rawArg = process.argv[2]?.trim();
const apiUrl = (
  rawArg ||
  process.env.BREVLY_API_URL ||
  'https://brevly.app/api'
).replace(/\/+$/, '');

const client = createClient(
  PublicService,
  createConnectTransport({
    baseUrl: apiUrl,
    useHttpGet: true,
  })
);

let sampleEventId = FALLBACK_PROBE_ID;
let sampleEventIsProbe = true;
let sampleClubId = FALLBACK_PROBE_ID;
let sampleClubIsProbe = true;
let sampleResultId = FALLBACK_PROBE_ID;
let sampleResultIsProbe = true;
let sampleRiderId = FALLBACK_PROBE_ID;
let sampleRiderIsProbe = true;

console.log(
  `Probing Brevly PublicService at ${apiUrl} (region=${REGION_CODE})`
);

const checks = [
  {
    name: 'GetRegion',
    isProbeId: () => false,
    run: () => client.getRegion({ regionCode: REGION_CODE }),
    format: (res) =>
      res.region
        ? `OK region=${res.region.code} (${res.region.name}), season=${res.region.seasonYear}, clubs=${res.region.clubsCount}, upcoming=${res.region.upcomingEventsCount}`
        : 'OK region=empty',
  },
  {
    name: 'ListEvents',
    isProbeId: () => false,
    run: async () => {
      const res = await client.listEvents({ regionCode: REGION_CODE });
      if (res.events[0]?.id) {
        sampleEventId = res.events[0].id;
        sampleEventIsProbe = false;
      }
      return res;
    },
    format: (res) =>
      `OK count=${res.events.length}${res.events[0]?.id ? `, firstId=${res.events[0].id}` : ''}`,
  },
  {
    name: 'GetEvent',
    isProbeId: () => sampleEventIsProbe,
    run: () => client.getEvent({ id: sampleEventId }),
    format: (res) =>
      res.event
        ? `OK id=${res.event.id} (${res.event.name}), tracks=${res.event.tracks.length}`
        : 'OK event=empty',
  },
  {
    name: 'ListEventStartlist',
    isProbeId: () => sampleEventIsProbe,
    run: () => client.listEventStartlist({ id: sampleEventId }),
    format: (res) => `OK groups=${res.groups.length}`,
  },
  {
    name: 'ListClubs',
    isProbeId: () => false,
    run: async () => {
      const res = await client.listClubs({ regionCode: REGION_CODE });
      if (res.clubs[0]?.id) {
        sampleClubId = res.clubs[0].id;
        sampleClubIsProbe = false;
      }
      return res;
    },
    format: (res) =>
      `OK count=${res.clubs.length}${res.clubs[0]?.id ? `, firstId=${res.clubs[0].id}` : ''}`,
  },
  {
    name: 'GetClub',
    isProbeId: () => sampleClubIsProbe,
    run: () => client.getClub({ id: sampleClubId, regionCode: REGION_CODE }),
    format: (res) =>
      res.club
        ? `OK id=${res.club.id} (${res.club.name}), upcoming=${res.upcomingEvents.length}, past=${res.pastEvents.length}`
        : 'OK club=empty',
  },
  {
    name: 'ListEventResults',
    isProbeId: () => sampleEventIsProbe,
    run: async () => {
      const res = await client.listEventResults({ eventId: sampleEventId });
      const firstEntry = res.entries[0];
      if (firstEntry?.resultId) {
        sampleResultId = firstEntry.resultId;
        sampleResultIsProbe = false;
      }
      if (firstEntry?.riderId) {
        sampleRiderId = firstEntry.riderId;
        sampleRiderIsProbe = false;
      }
      return res;
    },
    format: (res) =>
      `OK published=${res.published}, entries=${res.entries.length}, flecheTeams=${res.flecheTeams.length}`,
  },
  {
    name: 'GetRideResult',
    isProbeId: () => sampleResultIsProbe,
    run: () => client.getRideResult({ id: sampleResultId }),
    format: (res) =>
      res.result ? `OK id=${res.result.id}` : 'OK result=empty',
  },
  {
    name: 'GetRegionalRider',
    isProbeId: () => sampleRiderIsProbe,
    run: () =>
      client.getRegionalRider({
        regionCode: REGION_CODE,
        riderId: sampleRiderId,
      }),
    format: (res) =>
      res.rider
        ? `OK id=${res.rider.id} (${res.rider.displayName}), rides=${res.rider.rides.length}`
        : 'OK rider=empty',
  },
  {
    name: 'GetRegionShowcase',
    isProbeId: () => false,
    run: () => client.getRegionShowcase({ regionCode: REGION_CODE }),
    format: (res) =>
      `OK featuredEvents=${res.featuredEvents.length}, featuredClubs=${res.featuredClubs.length}`,
  },
];

let failed = false;

for (const check of checks) {
  try {
    const res = await check.run();
    console.log(`  [PASS] ${check.name}: ${check.format(res)}`);
  } catch (err) {
    const connectErr = ConnectError.from(err);
    if (connectErr.code === Code.NotFound && check.isProbeId()) {
      console.log(
        `  [PASS] ${check.name}: NOT_FOUND (endpoint live, no sample record)`
      );
      continue;
    }
    failed = true;
    console.error(`  [FAIL] ${check.name}: ${connectErr.message}`);
  }
}

if (failed) {
  process.exit(1);
}
