import type {
  BrevlyLocale,
  ControlPoint,
  PublicControlSplit,
  PublicFlecheTeamResult,
  PublicResultEntry,
  PublicRiderRide,
  Track,
} from '../../lib/brevly';
import type { DistanceBand } from '../calendar/calendar-helpers';
import { formatMessage, parseIsoDateUtc } from '../common/event-helpers';

export const RESULTS_PAGE_SIZE = 25;

export type ResultStatus = 'live' | 'finished' | 'otl' | 'dnf';

export type ResultsStatusFilter = 'all' | 'live' | 'finished' | 'dnf_otl';

export const INTL_LOCALE: Record<BrevlyLocale, string> = {
  ru: 'ru-BY',
  be: 'be-BY',
  en: 'en-US',
};

export const OG_LOCALE: Record<BrevlyLocale, string> = {
  ru: 'ru_BY',
  be: 'be_BY',
  en: 'en_US',
};

export const MINSK_TIME_ZONE = 'Europe/Minsk';

export interface ResultsFilters {
  track?: string;
  status: ResultsStatusFilter;
  club?: string;
  q?: string;
  page: number;
}

export interface ResultsStats {
  started: number;
  live: number;
  finished: number;
  dnf: number;
  otl: number;
  dnfOtl: number;
}

export interface FlecheStats {
  teamsCount: number;
  ridersCount: number;
  teamsFinished: number;
  kmRidden: number;
  dnfOtl: number;
}

export interface ControlCheckInStep {
  sequence: number;
  name: string;
  distanceKm: number;
  checkedInAt?: string;
  openTimeOffset?: string;
  closeTimeOffset?: string;
  isStart: boolean;
  isFinish: boolean;
  isLatestChecked: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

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
  doneCount: number;
  remainingTargets: SuperRandonneurTarget[];
  isSuperRandonneur: boolean;
}

const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/;
const SUPER_RANDONNEUR_TARGETS: readonly SuperRandonneurTarget[] = [
  200, 300, 400, 600,
];
const DISTANCE_BAND_ORDER: readonly DistanceBand[] = [
  '200',
  '300',
  '400',
  '600',
  '1000',
];

/**
 * Sorts result entries strictly A–Z by `riderName` (Decision 01: brevets are not a race).
 * Uses `resultId` only as a deterministic tie-breaker for identical names.
 */
export function sortResultEntriesAlphabetically(
  entries: readonly PublicResultEntry[],
  locale: BrevlyLocale = 'ru'
): PublicResultEntry[] {
  const tag = INTL_LOCALE[locale];
  return [...entries].sort((a, b) => {
    const byName = a.riderName
      .trim()
      .localeCompare(b.riderName.trim(), tag, { sensitivity: 'base' });
    if (byName !== 0) return byName;
    return a.resultId.localeCompare(b.resultId);
  });
}

/**
 * Sorts Flèche teams strictly A–Z by `teamName` (Decision 01: a Flèche is not a race).
 */
export function sortFlecheTeamsAlphabetically(
  teams: readonly PublicFlecheTeamResult[],
  locale: BrevlyLocale = 'ru'
): PublicFlecheTeamResult[] {
  const tag = INTL_LOCALE[locale];
  return [...teams].sort((a, b) =>
    a.teamName
      .trim()
      .localeCompare(b.teamName.trim(), tag, { sensitivity: 'base' })
  );
}

/** Normalizes raw API status strings to a known `ResultStatus`. */
export function normalizeResultStatus(status?: string): ResultStatus {
  const normalized = status?.trim().toLowerCase() ?? '';
  if (normalized === 'finished') return 'finished';
  if (normalized === 'otl') return 'otl';
  if (normalized === 'dnf') return 'dnf';
  if (normalized === 'live') return 'live';
  return 'live';
}

/** Formats elapsed minutes as `H:MM` (e.g. `542` -> `'9:02'`), or `'—'` when missing/non-positive. */
export function formatElapsedMinutes(minutes?: number): string {
  if (
    typeof minutes !== 'number' ||
    !Number.isFinite(minutes) ||
    minutes <= 0
  ) {
    return '—';
  }
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return `${hours}:${String(mins).padStart(2, '0')}`;
}

function stripTrailingDots(value: string): string {
  return value.replace(/\.+$/, '');
}

/** Extracts `HH:MM` and short localized date in `Europe/Minsk`, or `undefined` if invalid. */
export function formatMinskCheckInParts(
  iso?: string,
  locale: BrevlyLocale = 'ru'
): { time: string; shortDate: string } | undefined {
  const trimmed = iso?.trim();
  if (!trimmed) return undefined;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return undefined;

  const tag = INTL_LOCALE[locale];
  const time = new Intl.DateTimeFormat(tag, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: MINSK_TIME_ZONE,
  }).format(date);

  const shortDate = stripTrailingDots(
    new Intl.DateTimeFormat(tag, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: MINSK_TIME_ZONE,
    }).format(date)
  );

  return { time, shortDate };
}

/** Formats an ISO UTC timestamp in `Europe/Minsk` as `HH:MM` (or `Date · HH:MM` when `includeDate`). */
export function formatMinskTime(
  iso?: string,
  locale: BrevlyLocale = 'ru',
  options?: { includeDate?: boolean }
): string {
  const parts = formatMinskCheckInParts(iso, locale);
  if (!parts) return '—';
  if (options?.includeDate) {
    return `${parts.shortDate} · ${parts.time}`;
  }
  return parts.time;
}

/** Extracts 1–2 uppercase initials from a rider or club name. */
export function getInitials(name: string): string {
  const [firstWord, secondWord] = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!firstWord) return '?';
  if (!secondWord) {
    return [...firstWord].slice(0, 2).join('').toUpperCase();
  }
  const first = [...firstWord][0] ?? '';
  const second = [...secondWord][0] ?? '';
  return `${first}${second}`.toUpperCase();
}

/**
 * Aligns a rider's `splits` onto the matching track's `controls` when available,
 * preserving unchecked future controls for live or DNF rides.
 */
export function buildControlCheckInSteps(
  entry: Pick<PublicResultEntry, 'splits' | 'status'>,
  track?: Pick<Track, 'controls'>
): ControlCheckInStep[] {
  const sortedSplits: PublicControlSplit[] = [...entry.splits].sort(
    (a, b) => a.sequence - b.sequence
  );
  const splitBySequence = new Map<number, PublicControlSplit>();
  for (const split of sortedSplits) {
    splitBySequence.set(split.sequence, split);
  }

  let rawSteps: Array<
    Omit<ControlCheckInStep, 'isStart' | 'isFinish' | 'isLatestChecked'>
  >;

  const trackControls: readonly ControlPoint[] = track?.controls ?? [];
  if (trackControls.length > 0) {
    rawSteps = trackControls.map((ctrl, idx) => {
      const sequence = idx + 1;
      const split = splitBySequence.get(sequence) ?? sortedSplits[idx];
      return {
        sequence,
        name: split?.controlName || ctrl.name,
        distanceKm:
          typeof split?.distanceKm === 'number'
            ? split.distanceKm
            : ctrl.distanceKm,
        ...(split?.checkedInAt ? { checkedInAt: split.checkedInAt } : {}),
        openTimeOffset: ctrl.openTimeOffset,
        closeTimeOffset: ctrl.closeTimeOffset,
      };
    });
  } else {
    rawSteps = sortedSplits.map((split, idx) => ({
      sequence: split.sequence || idx + 1,
      name: split.controlName,
      distanceKm: split.distanceKm,
      ...(split.checkedInAt ? { checkedInAt: split.checkedInAt } : {}),
    }));
  }

  const normalizedStatus = normalizeResultStatus(entry.status);
  let lastCheckedIdx = -1;
  rawSteps.forEach((step, idx) => {
    if (step.checkedInAt) lastCheckedIdx = idx;
  });

  return rawSteps.map((step, idx) => ({
    ...step,
    isStart: idx === 0,
    isFinish: idx === rawSteps.length - 1,
    isLatestChecked: normalizedStatus === 'live' && idx === lastCheckedIdx,
  }));
}

/** Parses URL query filters (`?track=`, `?status=`, `?club=`, `?q=`, `?page=`) safely. */
export function parseResultsFilters(
  searchParams: URLSearchParams,
  validTrackIds?: readonly string[]
): ResultsFilters {
  const rawTrack = searchParams.get('track')?.trim() ?? '';
  const rawStatus = searchParams.get('status')?.trim().toLowerCase() ?? '';
  const rawClub = searchParams.get('club')?.trim() ?? '';
  const rawQuery = searchParams.get('q')?.trim() ?? '';
  const rawPage = Number.parseInt(searchParams.get('page') ?? '1', 10);

  let status: ResultsStatusFilter = 'all';
  if (
    rawStatus === 'live' ||
    rawStatus === 'finished' ||
    rawStatus === 'dnf_otl'
  ) {
    status = rawStatus;
  }

  const track =
    rawTrack &&
    (!validTrackIds ||
      validTrackIds.length === 0 ||
      validTrackIds.includes(rawTrack))
      ? rawTrack
      : undefined;

  return {
    ...(track ? { track } : {}),
    status,
    ...(rawClub ? { club: rawClub } : {}),
    ...(rawQuery ? { q: rawQuery } : {}),
    page: Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1,
  };
}

/** Extracts sorted unique non-empty club names from result entries or Flèche teams. */
export function extractDistinctClubs(
  entries: readonly Pick<PublicResultEntry, 'clubName'>[],
  locale: BrevlyLocale = 'ru'
): string[] {
  const unique = new Set<string>();
  for (const entry of entries) {
    const club = entry.clubName?.trim();
    if (club) unique.add(club);
  }
  const tag = INTL_LOCALE[locale];
  return [...unique].sort((a, b) =>
    a.localeCompare(b, tag, { sensitivity: 'base' })
  );
}

/** Computes aggregate status counts across individual result entries. */
export function computeResultsStats(
  entries: readonly PublicResultEntry[]
): ResultsStats {
  let live = 0;
  let finished = 0;
  let dnf = 0;
  let otl = 0;

  for (const entry of entries) {
    const state = normalizeResultStatus(entry.status);
    if (state === 'live') live++;
    else if (state === 'finished') finished++;
    else if (state === 'dnf') dnf++;
    else if (state === 'otl') otl++;
  }

  return {
    started: entries.length,
    live,
    finished,
    dnf,
    otl,
    dnfOtl: dnf + otl,
  };
}

/** Computes aggregate Flèche team statistics without ranking teams by speed. */
export function computeFlecheStats(
  teams: readonly PublicFlecheTeamResult[]
): FlecheStats {
  let ridersCount = 0;
  let teamsFinished = 0;
  let kmRidden = 0;
  let dnfOtl = 0;

  for (const team of teams) {
    ridersCount += team.members.length;
    const teamStatus = normalizeResultStatus(team.status);
    if (teamStatus === 'finished') {
      teamsFinished++;
      const finishedMembers = team.members.filter(
        (m) => normalizeResultStatus(m.status) === 'finished'
      );
      if (finishedMembers.length > 0) {
        for (const m of finishedMembers) {
          kmRidden += m.distanceKm > 0 ? m.distanceKm : team.distanceKm;
        }
      } else {
        kmRidden += team.distanceKm;
      }
    } else if (teamStatus === 'dnf' || teamStatus === 'otl') {
      dnfOtl++;
    }
  }

  return {
    teamsCount: teams.length,
    ridersCount,
    teamsFinished,
    kmRidden,
    dnfOtl,
  };
}

function matchesStatusFilter(
  status: ResultStatus,
  filter: ResultsStatusFilter
): boolean {
  if (filter === 'all') return true;
  if (filter === 'live') return status === 'live';
  if (filter === 'finished') return status === 'finished';
  return status === 'dnf' || status === 'otl';
}

/** Filters result entries by track, status, club, and search query (`riderName`, `clubName`, `homologationNumber`). */
export function filterResultEntries(
  entries: readonly PublicResultEntry[],
  filters: Pick<ResultsFilters, 'track' | 'status' | 'club' | 'q'>
): PublicResultEntry[] {
  const query = filters.q?.trim().toLowerCase() ?? '';
  return entries.filter((entry) => {
    if (filters.track && entry.trackId !== filters.track) {
      return false;
    }
    const status = normalizeResultStatus(entry.status);
    if (!matchesStatusFilter(status, filters.status)) {
      return false;
    }
    if (filters.club && (entry.clubName?.trim() ?? '') !== filters.club) {
      return false;
    }
    if (query) {
      const haystacks = [
        entry.riderName,
        entry.clubName ?? '',
        entry.homologationNumber ?? '',
      ];
      if (!haystacks.some((val) => val.toLowerCase().includes(query))) {
        return false;
      }
    }
    return true;
  });
}

/** Filters Flèche teams by status, club, and search query (`teamName`, `clubName`, member `riderName`). */
export function filterFlecheTeams(
  teams: readonly PublicFlecheTeamResult[],
  filters: Pick<ResultsFilters, 'status' | 'club' | 'q'>
): PublicFlecheTeamResult[] {
  const query = filters.q?.trim().toLowerCase() ?? '';
  return teams.filter((team) => {
    const status = normalizeResultStatus(team.status);
    if (!matchesStatusFilter(status, filters.status)) {
      return false;
    }
    if (filters.club && (team.clubName?.trim() ?? '') !== filters.club) {
      return false;
    }
    if (query) {
      const haystacks = [
        team.teamName,
        team.clubName ?? '',
        ...team.members.map((m) => m.riderName),
        ...team.members.map((m) => m.homologationNumber ?? ''),
      ];
      if (!haystacks.some((val) => val.toLowerCase().includes(query))) {
        return false;
      }
    }
    return true;
  });
}

/** Paginates a pre-sorted list cleanly with clamped page bounds. */
export function paginateItems<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize: number = RESULTS_PAGE_SIZE
): PaginatedResult<T> {
  const safeSize = Math.max(1, pageSize);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const start = (page - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    page,
    pageSize: safeSize,
    totalItems,
    totalPages,
  };
}

/** Builds a clean results URL preserving active filters while omitting defaults. */
export function buildResultsPageHref(
  basePath: string,
  filters: Partial<ResultsFilters>
): string {
  const params = new URLSearchParams();
  if (filters.track) params.set('track', filters.track);
  if (filters.status && filters.status !== 'all') {
    params.set('status', filters.status);
  }
  if (filters.club) params.set('club', filters.club);
  if (filters.q) params.set('q', filters.q);
  if (filters.page && filters.page > 1)
    params.set('page', String(filters.page));
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

/**
 * Returns the ACP season year for a `YYYY-MM-DD` ride date.
 * ACP seasons run Nov 1 (year - 1) to Oct 31 (year), so Nov/Dec belong to `year + 1`.
 */
export function getAcpSeasonForDate(isoDate: string): number | undefined {
  const parsed = parseIsoDateUtc(isoDate);
  if (!parsed) return undefined;
  const match = ISO_DATE_PREFIX_RE.exec(isoDate.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return month >= 11 ? year + 1 : year;
}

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

/** Maps a ride distance in kilometres to the same semantic band as `DistanceBadge.astro`. */
export function getDistanceBand(distanceKm: number): DistanceBand {
  if (distanceKm >= 1000) return '1000';
  if (distanceKm >= 600) return '600';
  if (distanceKm >= 400) return '400';
  if (distanceKm >= 300) return '300';
  return '200';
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
  const completed: Record<SuperRandonneurTarget, boolean> = {
    200: false,
    300: false,
    400: false,
    600: false,
  };

  for (const ride of rides) {
    const band = getDistanceBand(ride.distanceKm);
    if (band === '200') completed[200] = true;
    else if (band === '300') completed[300] = true;
    else if (band === '400') completed[400] = true;
    else if (ride.distanceKm >= 600) completed[600] = true;
  }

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

  return {
    steps,
    completed,
    doneCount,
    remainingTargets,
    isSuperRandonneur: doneCount === SUPER_RANDONNEUR_TARGETS.length,
  };
}

/** Replaces `{key}` placeholders in localized copy templates. */
export const interpolateMessage = formatMessage;
