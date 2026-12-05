import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';
import { PublicRiderRideSchema } from '../../lib/brevly';
import {
  computeRiderCareerStats,
  computeSeasonDistanceBreakdown,
  computeSuperRandonneurStatus,
  groupRidesByAcpSeason,
  parseRiderAward,
} from './rider-helpers';

function makeRide(
  overrides: Partial<{
    eventId: string;
    eventName: string;
    date: string;
    distanceKm: number;
    elapsedMinutes: number;
    homologationNumber: string;
    resultId: string;
  }>
) {
  return create(PublicRiderRideSchema, {
    eventId: '4100000000001',
    eventName: 'Minsk 200',
    date: '2026-05-16',
    distanceKm: 200,
    ...overrides,
  });
}

describe('rider ACP seasons, distance breakdown & Super Randonneur status', () => {
  it('groups rides by ACP season descending and sorts rides inside a season descending by date', () => {
    const rides = [
      makeRide({ eventId: '1', date: '2025-07-05', distanceKm: 600 }),
      makeRide({ eventId: '2', date: '2025-11-15', distanceKm: 200 }),
      makeRide({ eventId: '3', date: '2026-09-12', distanceKm: 300 }),
      makeRide({ eventId: '4', date: '2025-05-10', distanceKm: 200 }),
    ];

    const grouped = groupRidesByAcpSeason(rides);
    expect(grouped.map((g) => g.season)).toEqual([2026, 2025]);
    expect(grouped[0].totalKm).toBe(500);
    expect(grouped[0].rides.map((r) => r.eventId)).toEqual(['3', '2']);
    expect(grouped[1].totalKm).toBe(800);
    expect(grouped[1].rides.map((r) => r.eventId)).toEqual(['1', '4']);
  });

  it('computes seasonal distance breakdown across bands', () => {
    const breakdown = computeSeasonDistanceBreakdown([
      makeRide({ distanceKm: 200 }),
      makeRide({ distanceKm: 200 }),
      makeRide({ distanceKm: 600 }),
    ]);
    const band200 = breakdown.find((b) => b.band === '200');
    const band600 = breakdown.find((b) => b.band === '600');
    expect(band200).toEqual({
      band: '200',
      count: 2,
      totalKm: 400,
      sharePercent: 40,
    });
    expect(band600).toEqual({
      band: '600',
      count: 1,
      totalKm: 600,
      sharePercent: 60,
    });
  });

  it('computes personal Super Randonneur status across 0/4, 2/4, and 4/4 (including 1000 km satisfying 600+)', () => {
    const empty = computeSuperRandonneurStatus([]);
    expect(empty.doneCount).toBe(0);
    expect(empty.seriesCount).toBe(0);
    expect(empty.state).toBe('empty');
    expect(empty.counts).toEqual({ 200: 0, 300: 0, 400: 0, 600: 0 });
    expect(empty.isSuperRandonneur).toBe(false);
    expect(empty.remainingTargets).toEqual([200, 300, 400, 600]);

    const partial = computeSuperRandonneurStatus([
      makeRide({ distanceKm: 200 }),
      makeRide({ distanceKm: 200 }),
      makeRide({ distanceKm: 300 }),
    ]);
    expect(partial.doneCount).toBe(2);
    expect(partial.seriesCount).toBe(0);
    expect(partial.state).toBe('partial');
    expect(partial.counts).toEqual({ 200: 2, 300: 1, 400: 0, 600: 0 });
    expect(partial.completed).toEqual({
      200: true,
      300: true,
      400: false,
      600: false,
    });
    expect(partial.remainingTargets).toEqual([400, 600]);
    expect(partial.isSuperRandonneur).toBe(false);

    const full = computeSuperRandonneurStatus([
      makeRide({ distanceKm: 200 }),
      makeRide({ distanceKm: 200 }),
      makeRide({ distanceKm: 300 }),
      makeRide({ distanceKm: 300 }),
      makeRide({ distanceKm: 400 }),
      makeRide({ distanceKm: 400 }),
      makeRide({ distanceKm: 600 }),
      makeRide({ distanceKm: 1000 }),
    ]);
    expect(full.doneCount).toBe(4);
    expect(full.seriesCount).toBe(2);
    expect(full.state).toBe('earned');
    expect(full.counts).toEqual({ 200: 2, 300: 2, 400: 2, 600: 2 });
    expect(full.isSuperRandonneur).toBe(true);
    expect(full.remainingTargets).toEqual([]);
  });
});

describe('computeRiderCareerStats & parseRiderAward', () => {
  it('computes rider career stats and parses award medal tiers accurately', () => {
    const career = computeRiderCareerStats({
      awards: ['Super Randonneur 2025', 'Randonneur 5000'],
      rides: [
        makeRide({
          eventName: 'Brest 200',
          date: '2026-05-01',
          distanceKm: 200,
        }),
        makeRide({
          eventName: 'Polesie 300',
          date: '2026-06-01',
          distanceKm: 300,
        }),
        makeRide({
          eventName: 'Neman 400',
          date: '2026-07-01',
          distanceKm: 400,
        }),
        makeRide({
          eventName: 'Belarus 600',
          date: '2026-08-01',
          distanceKm: 600,
        }),
        makeRide({
          eventName: 'Brest 200',
          date: '2024-05-10',
          distanceKm: 200,
        }),
      ],
    });
    expect(career.earliestYear).toBe(2024);
    expect(career.activeSeasonsCount).toBe(2);
    expect(career.longestRide).toEqual({
      distanceKm: 600,
      eventName: 'Belarus 600',
    });
    expect(career.srSeasons).toEqual([2026, 2025]);

    expect(parseRiderAward('Super Randonneur 2026')).toEqual({
      title: 'Super Randonneur',
      year: '2026',
      tier: 'gold',
      badgeLabel: 'SR',
    });
    expect(parseRiderAward('Randonneur 10000 2025')).toEqual({
      title: 'Randonneur 10000',
      year: '2025',
      tier: 'prime',
      badgeLabel: '10K',
    });
    expect(parseRiderAward('Flèche Belarus 2024')).toEqual({
      title: 'Flèche Belarus',
      year: '2024',
      tier: 'bronze',
      badgeLabel: 'FL',
    });
  });
});
