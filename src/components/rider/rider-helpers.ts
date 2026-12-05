import type { PublicRegionalRider, PublicRiderRide } from '../../lib/brevly';
import {
  DISTANCE_BAND_ORDER,
  getAcpSeasonForDate,
  getDistanceBand,
  getInitials,
  parseIsoDateUtc,
  type DistanceBand,
} from '../../lib/format';

export interface RiderSeasonGroup {
  season: number;
  rides: PublicRiderRide[];
  totalKm: number;
  count: number;
}

export interface DistanceBreakdownItem {
  band: DistanceBand;
  count: number;
  totalKm: number;
  sharePercent: number;
}

export type SuperRandonneurTarget = 200 | 300 | 400 | 600;

export interface SuperRandonneurStep {
  distanceKm: SuperRandonneurTarget;
  completed: boolean;
}

export interface SuperRandonneurStatus {
  steps: SuperRandonneurStep[];
  completed: Record<SuperRandonneurTarget, boolean>;
  counts: Record<SuperRandonneurTarget, number>;
  doneCount: number;
  seriesCount: number;
  state: 'earned' | 'partial' | 'empty';
  remainingTargets: SuperRandonneurTarget[];
  isSuperRandonneur: boolean;
}

export interface RiderCareerStats {
  earliestYear?: number;
  activeSeasonsCount: number;
  longestRide?: {
    distanceKm: number;
    eventName: string;
  };
  srSeasons: number[];
}

export type AwardTier = 'gold' | 'silver' | 'bronze' | 'prime';

export interface ParsedRiderAward {
  title: string;
  year?: string;
  tier: AwardTier;
  badgeLabel: string;
}

const SUPER_RANDONNEUR_TARGETS: readonly SuperRandonneurTarget[] = [
  200, 300, 400, 600,
];

/** Groups a rider's completed rides by ACP season descending, sorting rides within a season descending by date. */
export function groupRidesByAcpSeason(
  rides: readonly PublicRiderRide[]
): RiderSeasonGroup[] {
  const groups = new Map<number, PublicRiderRide[]>();

  for (const ride of rides) {
    const season = getAcpSeasonForDate(ride.date);
    if (season === undefined) continue;
    const list = groups.get(season);
    if (list) {
      list.push(ride);
    } else {
      groups.set(season, [ride]);
    }
  }

  return [...groups.entries()]
    .sort(([a], [b]) => b - a)
    .map(([season, seasonRides]) => {
      const sorted = [...seasonRides].sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.eventId.localeCompare(a.eventId);
      });
      const totalKm = sorted.reduce((sum, r) => sum + r.distanceKm, 0);
      return {
        season,
        rides: sorted,
        totalKm,
        count: sorted.length,
      };
    });
}

/** Computes a season's distance-band breakdown (`200`, `300`, `400`, `600`, `1000+`). */
export function computeSeasonDistanceBreakdown(
  rides: readonly PublicRiderRide[]
): DistanceBreakdownItem[] {
  const totals = new Map<DistanceBand, { count: number; totalKm: number }>();
  for (const band of DISTANCE_BAND_ORDER) {
    totals.set(band, { count: 0, totalKm: 0 });
  }

  let seasonTotalKm = 0;
  for (const ride of rides) {
    if (ride.distanceKm <= 0) continue;
    const band = getDistanceBand(ride.distanceKm);
    const bucket = totals.get(band)!;
    bucket.count++;
    bucket.totalKm += ride.distanceKm;
    seasonTotalKm += ride.distanceKm;
  }

  return DISTANCE_BAND_ORDER.map((band) => {
    const bucket = totals.get(band)!;
    const sharePercent =
      seasonTotalKm > 0
        ? Math.round((bucket.totalKm / seasonTotalKm) * 100)
        : 0;
    return {
      band,
      count: bucket.count,
      totalKm: bucket.totalKm,
      sharePercent,
    };
  });
}

/**
 * Evaluates a rider's personal Super Randonneur (`200 / 300 / 400 / 600`) completion
 * for a single ACP season. Strictly individual — never compares riders.
 */
export function computeSuperRandonneurStatus(
  rides: readonly PublicRiderRide[]
): SuperRandonneurStatus {
  const counts: Record<SuperRandonneurTarget, number> = {
    200: 0,
    300: 0,
    400: 0,
    600: 0,
  };

  for (const ride of rides) {
    const band = getDistanceBand(ride.distanceKm);
    if (band === '200') counts[200]++;
    else if (band === '300') counts[300]++;
    else if (band === '400') counts[400]++;
    else if (ride.distanceKm >= 600) counts[600]++;
  }

  const completed: Record<SuperRandonneurTarget, boolean> = {
    200: counts[200] > 0,
    300: counts[300] > 0,
    400: counts[400] > 0,
    600: counts[600] > 0,
  };

  const steps: SuperRandonneurStep[] = SUPER_RANDONNEUR_TARGETS.map(
    (distanceKm) => ({
      distanceKm,
      completed: completed[distanceKm],
    })
  );
  const remainingTargets = SUPER_RANDONNEUR_TARGETS.filter(
    (target) => !completed[target]
  );
  const doneCount = SUPER_RANDONNEUR_TARGETS.length - remainingTargets.length;
  const seriesCount = Math.min(
    counts[200],
    counts[300],
    counts[400],
    counts[600]
  );
  const state: 'earned' | 'partial' | 'empty' =
    doneCount === SUPER_RANDONNEUR_TARGETS.length
      ? 'earned'
      : doneCount > 0
        ? 'partial'
        : 'empty';

  return {
    steps,
    completed,
    counts,
    doneCount,
    seriesCount,
    state,
    remainingTargets,
    isSuperRandonneur: doneCount === SUPER_RANDONNEUR_TARGETS.length,
  };
}

/** Derives career totals, earliest year, longest finish, and earned SR years from rider data. */
export function computeRiderCareerStats(
  rider: Pick<PublicRegionalRider, 'rides' | 'awards'>
): RiderCareerStats {
  const seasons = groupRidesByAcpSeason(rider.rides);
  const yearCandidates: number[] = [];

  for (const ride of rider.rides) {
    const parsed = parseIsoDateUtc(ride.date);
    if (parsed) {
      yearCandidates.push(parsed.getUTCFullYear());
    }
  }

  const srYearsSet = new Set<number>();
  for (const group of seasons) {
    if (computeSuperRandonneurStatus(group.rides).isSuperRandonneur) {
      srYearsSet.add(group.season);
    }
  }

  for (const award of rider.awards) {
    const yearMatch = /\b(19\d{2}|20\d{2})\b/.exec(award);
    if (yearMatch) {
      const yr = Number(yearMatch[1]);
      yearCandidates.push(yr);
      if (/super\s+randonneur|\bsr\b|суперрандон/i.test(award)) {
        srYearsSet.add(yr);
      }
    }
  }

  let longestRide: { distanceKm: number; eventName: string } | undefined;
  for (const ride of rider.rides) {
    if (ride.distanceKm <= 0) continue;
    if (!longestRide || ride.distanceKm > longestRide.distanceKm) {
      longestRide = {
        distanceKm: ride.distanceKm,
        eventName: ride.eventName,
      };
    }
  }

  return {
    ...(yearCandidates.length > 0
      ? { earliestYear: Math.min(...yearCandidates) }
      : {}),
    activeSeasonsCount: seasons.length,
    ...(longestRide ? { longestRide } : {}),
    srSeasons: [...srYearsSet].sort((a, b) => b - a),
  };
}

/** Parses a raw ACP/Brevly award label into a medal tier, compact emblem text, title, and year. */
export function parseRiderAward(raw: string): ParsedRiderAward {
  const trimmed = raw.trim();
  const yearMatch = /(.*?)(?:[\s,–—-]+)?\b(19\d{2}|20\d{2})\b\s*$/.exec(
    trimmed
  );
  const title = (yearMatch?.[1]?.trim() || trimmed).replace(/[,\s-]+$/, '');
  const year = yearMatch?.[2];
  const lower = title.toLowerCase();

  let tier: AwardTier = 'silver';
  let badgeLabel = getInitials(title);

  if (/10000|10\s*000/.test(lower)) {
    tier = 'prime';
    badgeLabel = '10K';
  } else if (/5000|5\s*000/.test(lower)) {
    tier = 'gold';
    badgeLabel = '5K';
  } else if (/super\s+randonneur|\bsr\b|суперрандон/.test(lower)) {
    tier = 'gold';
    badgeLabel = 'SR';
  } else if (/paris[-\s]?brest[-\s]?paris|\bpbp\b|пбп/.test(lower)) {
    tier = 'gold';
    badgeLabel = 'PBP';
  } else if (/1200|1000|lrm/.test(lower)) {
    tier = 'prime';
    badgeLabel = lower.includes('1200') ? '1200' : '1K';
  } else if (/fl[eè]che|флеш|флэш/.test(lower)) {
    tier = 'bronze';
    badgeLabel = 'FL';
  } else if (/600/.test(lower)) {
    badgeLabel = '600';
  } else if (/400/.test(lower)) {
    badgeLabel = '400';
  } else if (/300/.test(lower)) {
    badgeLabel = '300';
  } else if (/200/.test(lower)) {
    tier = 'bronze';
    badgeLabel = '200';
  }

  return {
    title: title || trimmed,
    ...(year ? { year } : {}),
    tier,
    badgeLabel,
  };
}
