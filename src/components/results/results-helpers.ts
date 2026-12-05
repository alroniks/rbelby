import type {
  BrevlyLocale,
  ControlPoint,
  PublicControlSplit,
  PublicFlecheTeamResult,
  PublicRegionalRider,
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
  live: number;
  teamsFinished: number;
  short: number;
  otl: number;
  dnf: number;
  dnfOtl: number;
  notQualified: number;
  kmRidden: number;
}

export interface ControlCheckInStep {
  sequence: number;
  name: string;
  distanceKm: number;
  checkedInAt?: string;
  openTimeOffset?: string;
  closeTimeOffset?: string;
  legDeltaKm?: number;
  legMinutes?: number;
  marginMinutes?: number;
  isOtlStep: boolean;
  isDnfStopNext: boolean;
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
  counts: Record<SuperRandonneurTarget, number>;
  doneCount: number;
  seriesCount: number;
  state: 'earned' | 'partial' | 'empty';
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

/** Parses control open/close offset (`"+13:30"` or `"06:30"`) into total minutes, or `undefined`. */
export function parseOffsetMinutes(offset?: string): number | undefined {
  const trimmed = offset?.trim();
  if (!trimmed) return undefined;
  const match = /^\+?(\d+):(\d{2})$/.exec(trimmed);
  if (!match) return undefined;
  const hours = Number.parseInt(match[1], 10);
  const mins = Number.parseInt(match[2], 10);
  if (!Number.isFinite(hours) || !Number.isFinite(mins) || mins >= 60) {
    return undefined;
  }
  return hours * 60 + mins;
}

const DURATION_UNITS: Record<
  BrevlyLocale,
  { h: string; mCompact: string; mLong: string }
> = {
  en: { h: 'h', mCompact: 'm', mLong: 'min' },
  ru: { h: 'ч', mCompact: 'м', mLong: 'мин' },
  be: { h: 'г', mCompact: 'хв', mLong: 'хв' },
};

/** Formats unsigned minute duration (`170` -> `'2h 50m'` compact or `'2 h 50 min'` long). */
export function formatUnsignedDuration(
  minutes?: number,
  locale: BrevlyLocale = 'ru',
  style: 'compact' | 'long' = 'compact'
): string | undefined {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 0) {
    return undefined;
  }
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  const units = DURATION_UNITS[locale];
  const mUnit = style === 'long' ? units.mLong : units.mCompact;

  if (style === 'long') {
    if (hours === 0) return `${mins} ${mUnit}`;
    if (mins === 0) return `${hours} ${units.h}`;
    return `${hours} ${units.h} ${String(mins).padStart(2, '0')} ${mUnit}`;
  }
  if (hours === 0) return `${mins}${mUnit}`;
  return `${hours}${units.h} ${String(mins).padStart(2, '0')}${mUnit}`;
}

/** Formats signed margin in minutes relative to close limit (`+1h 18m`, `-16m`, `+0m`). */
export function formatSignedMargin(
  minutes?: number,
  locale: BrevlyLocale = 'ru'
): string | undefined {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes)) {
    return undefined;
  }
  const rounded = Math.round(minutes);
  const sign = rounded < 0 ? '-' : '+';
  const compact = formatUnsignedDuration(Math.abs(rounded), locale, 'compact');
  return compact ? `${sign}${compact}` : undefined;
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

/** Formats an ISO UTC timestamp in `Europe/Minsk` as `HH:MM` (or `Date, HH:MM` when `includeDate`). */
export function formatMinskTime(
  iso?: string,
  locale: BrevlyLocale = 'ru',
  options?: { includeDate?: boolean }
): string {
  const parts = formatMinskCheckInParts(iso, locale);
  if (!parts) return '—';
  if (options?.includeDate) {
    return `${parts.shortDate}, ${parts.time}`;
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
    Omit<
      ControlCheckInStep,
      'isStart' | 'isFinish' | 'isLatestChecked' | 'isOtlStep' | 'isDnfStopNext'
    >
  >;

  const trackControls: readonly ControlPoint[] = track?.controls ?? [];
  if (trackControls.length > 0) {
    rawSteps = trackControls.map((ctrl, idx) => {
      const sequence = idx + 1;
      const split = splitBySequence.get(sequence);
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

  const startMs = rawSteps[0]?.checkedInAt
    ? Date.parse(rawSteps[0].checkedInAt)
    : Number.NaN;

  const enriched = rawSteps.map((step, idx) => {
    const prev = idx > 0 ? rawSteps[idx - 1] : undefined;
    const legDeltaKm =
      prev !== undefined
        ? Math.max(0, Math.round((step.distanceKm - prev.distanceKm) * 10) / 10)
        : undefined;

    const currMs = step.checkedInAt ? Date.parse(step.checkedInAt) : Number.NaN;
    const prevMs = prev?.checkedInAt
      ? Date.parse(prev.checkedInAt)
      : Number.NaN;
    const legMinutes =
      Number.isFinite(currMs) && Number.isFinite(prevMs) && currMs >= prevMs
        ? Math.round((currMs - prevMs) / 60000)
        : undefined;

    const closeOffsetMin = parseOffsetMinutes(step.closeTimeOffset);
    const marginMinutes =
      idx > 0 &&
      Number.isFinite(startMs) &&
      Number.isFinite(currMs) &&
      closeOffsetMin !== undefined
        ? closeOffsetMin - Math.round((currMs - startMs) / 60000)
        : undefined;

    return {
      ...step,
      ...(legDeltaKm !== undefined ? { legDeltaKm } : {}),
      ...(legMinutes !== undefined ? { legMinutes } : {}),
      ...(marginMinutes !== undefined ? { marginMinutes } : {}),
      isStart: idx === 0,
      isFinish: idx === rawSteps.length - 1,
      isLatestChecked: normalizedStatus === 'live' && idx === lastCheckedIdx,
      isOtlStep: false,
      isDnfStopNext: normalizedStatus === 'dnf' && idx === lastCheckedIdx + 1,
    };
  });

  if (normalizedStatus === 'otl') {
    const firstNegativeIdx = enriched.findIndex(
      (s) => s.marginMinutes !== undefined && s.marginMinutes < 0
    );
    const otlIdx = firstNegativeIdx >= 0 ? firstNegativeIdx : lastCheckedIdx;
    if (otlIdx >= 0 && enriched[otlIdx]) {
      enriched[otlIdx] = { ...enriched[otlIdx], isOtlStep: true };
    }
  }

  return enriched;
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
  let live = 0;
  let teamsFinished = 0;
  let short = 0;
  let otl = 0;
  let dnf = 0;
  let kmRidden = 0;

  for (const team of teams) {
    ridersCount += team.members.length;
    const analysis = analyzeFlecheTeam(team);
    if (analysis.state === 'live') {
      live++;
      continue;
    }

    if (analysis.state === 'qualified') {
      teamsFinished++;
      const finishedMembers = team.members.filter(
        (m) => parseFlecheMemberStatus(m.status) === 'finished'
      );
      if (finishedMembers.length > 0) {
        for (const m of finishedMembers) {
          kmRidden += m.distanceKm > 0 ? m.distanceKm : team.distanceKm;
        }
      } else {
        kmRidden += team.distanceKm;
      }
    } else if (analysis.state === 'short') {
      short++;
    } else if (analysis.state === 'otl') {
      otl++;
    } else {
      dnf++;
    }
  }

  return {
    teamsCount: teams.length,
    ridersCount,
    live,
    teamsFinished,
    short,
    otl,
    dnf,
    dnfOtl: dnf + otl,
    notQualified: short + otl + dnf,
    kmRidden,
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
    const analysis = analyzeFlecheTeam(team);
    const matchesStatus =
      filters.status === 'all'
        ? true
        : filters.status === 'live'
          ? analysis.state === 'live'
          : filters.status === 'finished'
            ? analysis.state === 'qualified'
            : analysis.state === 'short' ||
              analysis.state === 'otl' ||
              analysis.state === 'dnf';
    if (!matchesStatus) {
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

export interface RideHistoricalImpact {
  careerFinishOrdinal?: number;
  earliestYear?: number;
  seasonYear?: number;
  seasonTotalKm?: number;
  prevSeasonKm?: number;
  srStatus?: SuperRandonneurStatus;
}

function compareRideIds(a?: string, b?: string): number {
  const ta = a?.trim() ?? '';
  const tb = b?.trim() ?? '';
  if (ta === tb) return 0;
  if (/^\d+$/.test(ta) && /^\d+$/.test(tb)) {
    if (ta.length !== tb.length) return ta.length - tb.length;
    return ta < tb ? -1 : 1;
  }
  return ta.localeCompare(tb);
}

/**
 * Resolves a rider's career ordinal, season kilometre totals, and Super Randonneur
 * status strictly as of the selected ride result, omitting claims that cannot be
 * established from the returned ride list.
 */
export function resolveRideHistoricalImpact(params: {
  rider?: Pick<PublicRegionalRider, 'completedRidesCount' | 'rides'>;
  entry: Pick<
    PublicResultEntry,
    'resultId' | 'distanceKm' | 'homologationNumber'
  >;
  eventId: string;
  eventType?: string;
  eventDateStart?: string;
}): RideHistoricalImpact {
  const { rider, entry, eventId, eventType, eventDateStart } = params;
  if (!rider || rider.rides.length === 0) return {};

  const validRides = rider.rides.filter((r) =>
    Boolean(parseIsoDateUtc(r.date))
  );
  if (validRides.length === 0) return {};

  let targetRide = entry.resultId
    ? validRides.find(
        (r) => Boolean(r.resultId) && r.resultId === entry.resultId
      )
    : undefined;

  if (!targetRide && entry.homologationNumber) {
    targetRide = validRides.find(
      (r) => !r.resultId && r.homologationNumber === entry.homologationNumber
    );
  }

  if (
    !targetRide &&
    eventDateStart &&
    Boolean(parseIsoDateUtc(eventDateStart))
  ) {
    const startDay = eventDateStart.slice(0, 10);
    const candidates = validRides.filter(
      (r) =>
        !r.resultId &&
        r.eventId === eventId &&
        r.distanceKm === entry.distanceKm &&
        r.date.slice(0, 10) === startDay
    );
    if (candidates.length === 1) {
      targetRide = candidates[0];
    }
  }

  if (!targetRide) return {};

  const targetDay = targetRide.date.slice(0, 10);
  const hasAmbiguousSameDayRide = validRides.some(
    (other) =>
      other !== targetRide &&
      other.date.slice(0, 10) === targetDay &&
      !(other.resultId && targetRide.resultId)
  );
  if (hasAmbiguousSameDayRide) return {};

  const sortedAsc = [...validRides].sort((a, b) => {
    const da = a.date.slice(0, 10);
    const db = b.date.slice(0, 10);
    if (da !== db) return da < db ? -1 : 1;
    const byResultId = compareRideIds(a.resultId, b.resultId);
    if (byResultId !== 0) return byResultId;
    return compareRideIds(a.eventId, b.eventId);
  });

  const targetIndex = sortedAsc.indexOf(targetRide);
  if (targetIndex < 0) return {};

  const ridesThroughTarget = sortedAsc.slice(0, targetIndex + 1);
  const hasCompleteCareerHistory =
    rider.completedRidesCount <= validRides.length &&
    validRides.length === rider.rides.length;

  const result: RideHistoricalImpact = {};

  if (hasCompleteCareerHistory) {
    result.careerFinishOrdinal = ridesThroughTarget.length;
    const firstYear = Number.parseInt(sortedAsc[0].date.slice(0, 4), 10);
    if (Number.isFinite(firstYear)) {
      result.earliestYear = firstYear;
    }
  }

  const targetSeason = getAcpSeasonForDate(targetRide.date);
  const firstSeason = getAcpSeasonForDate(sortedAsc[0].date);
  const hasCompleteTargetSeason =
    targetSeason !== undefined &&
    (hasCompleteCareerHistory ||
      (firstSeason !== undefined && firstSeason < targetSeason));

  if (hasCompleteTargetSeason && targetSeason !== undefined) {
    const seasonRides = ridesThroughTarget.filter(
      (r) => getAcpSeasonForDate(r.date) === targetSeason
    );
    const seasonTotalKm = seasonRides.reduce((sum, r) => sum + r.distanceKm, 0);
    result.seasonYear = targetSeason;
    result.seasonTotalKm = seasonTotalKm;
    result.prevSeasonKm = Math.max(0, seasonTotalKm - targetRide.distanceKm);
    if (eventType === 'brevet') {
      result.srStatus = computeSuperRandonneurStatus(seasonRides);
    }
  }

  return result;
}

/** Replaces `{key}` placeholders in localized copy templates. */
export const interpolateMessage = formatMessage;

export const FLECHE_MIN_DISTANCE_KM = 360;
export const FLECHE_MIN_FINISHED_RIDERS = 3;

export type FlecheTeamState = 'qualified' | 'short' | 'otl' | 'dnf' | 'live';

export type FlechePipState =
  'qualified' | 'finished' | 'short' | 'otl' | 'dnf' | 'live' | 'unknown';

type RawFlecheMemberStatus = 'finished' | 'live' | 'otl' | 'dnf' | 'unknown';

function parseFlecheMemberStatus(status?: string): RawFlecheMemberStatus {
  const normalized = status?.trim().toLowerCase() ?? '';
  if (normalized === 'finished') return 'finished';
  if (normalized === 'live') return 'live';
  if (normalized === 'otl') return 'otl';
  if (normalized === 'dnf') return 'dnf';
  return 'unknown';
}

export interface FlecheTeamAnalysis {
  state: FlecheTeamState;
  shortReason?: 'riders' | 'distance';
  totalRiders: number;
  finishedRiders: number;
  liveRiders: number;
  deltaKm: number;
  pips: FlechePipState[];
  routeChain: string[];
  arrival?: { time: string; shortDate: string; iso: string };
}

/** Evaluates a Flèche team against ACP rules (≥ 360 km and ≥ 3 finished riders) while preserving API states. */
export function analyzeFlecheTeam(
  team: Pick<PublicFlecheTeamResult, 'distanceKm' | 'status' | 'members'>,
  locale: BrevlyLocale = 'ru'
): FlecheTeamAnalysis {
  const totalRiders = team.members.length;
  const memberStatuses = team.members.map((m) =>
    parseFlecheMemberStatus(m.status)
  );
  const finishedRiders = memberStatuses.filter(
    (status) => status === 'finished'
  ).length;
  const liveRiders = memberStatuses.filter(
    (status) => status === 'live'
  ).length;
  const otlRiders = memberStatuses.filter((status) => status === 'otl').length;
  const dnfRiders = memberStatuses.filter((status) => status === 'dnf').length;
  const rawStatus = team.status?.trim().toLowerCase() ?? '';

  let state: FlecheTeamState;
  let shortReason: 'riders' | 'distance' | undefined;

  if (
    rawStatus === 'live' ||
    (rawStatus === '' && liveRiders > 0 && finishedRiders === 0)
  ) {
    state = 'live';
  } else if (
    rawStatus === 'otl' ||
    (rawStatus !== 'dnf' &&
      totalRiders > 0 &&
      finishedRiders === 0 &&
      otlRiders > 0)
  ) {
    state = 'otl';
  } else if (rawStatus === 'dnf') {
    state = 'dnf';
  } else if (rawStatus === 'short') {
    state = 'short';
    shortReason =
      finishedRiders < FLECHE_MIN_FINISHED_RIDERS ? 'riders' : 'distance';
  } else if (
    totalRiders > 0 &&
    finishedRiders >= FLECHE_MIN_FINISHED_RIDERS &&
    team.distanceKm >= FLECHE_MIN_DISTANCE_KM
  ) {
    state = 'qualified';
  } else if (
    totalRiders > 0 &&
    finishedRiders === 0 &&
    dnfRiders + otlRiders > 0
  ) {
    state = 'dnf';
  } else {
    state = 'short';
    shortReason =
      finishedRiders < FLECHE_MIN_FINISHED_RIDERS ? 'riders' : 'distance';
  }

  const pips: FlechePipState[] = memberStatuses.map((status) => {
    if (status === 'live') return 'live';
    if (status === 'otl') return 'otl';
    if (status === 'dnf') return 'dnf';
    if (status === 'unknown') return 'unknown';
    if (state === 'qualified') return 'qualified';
    if (state === 'live') return 'finished';
    return 'short';
  });

  // Extract the ordered control chain from whichever member carries the fullest split names,
  // collapsing only adjacent duplicates so loop routes (A -> B -> A) remain intact.
  let bestSplits: PublicControlSplit[] = [];
  let bestIsFinished = false;
  for (let i = 0; i < team.members.length; i++) {
    const member = team.members[i];
    const isFinishedMember = memberStatuses[i] === 'finished';
    const named = [...member.splits]
      .filter((s) => Boolean(s.controlName?.trim()))
      .sort((a, b) => a.sequence - b.sequence);
    if (
      named.length > bestSplits.length ||
      (named.length === bestSplits.length &&
        isFinishedMember &&
        !bestIsFinished)
    ) {
      bestSplits = named;
      bestIsFinished = isFinishedMember;
    }
  }
  const routeChain: string[] = [];
  for (const split of bestSplits) {
    const name = split.controlName.trim();
    if (name && routeChain[routeChain.length - 1] !== name) {
      routeChain.push(name);
    }
  }

  // Only treat the terminal split as an arrival when it reaches the expected finish distance
  // for a non-DNF, non-live finished/OTL team member.
  let latestArrivalIso: string | undefined;
  let latestArrivalMs = Number.NEGATIVE_INFINITY;
  if (state !== 'dnf' && state !== 'live') {
    for (let i = 0; i < team.members.length; i++) {
      const status = memberStatuses[i];
      if (status !== 'finished' && status !== 'otl') continue;
      const member = team.members[i];
      const allSplits = [...member.splits].sort(
        (a, b) => a.sequence - b.sequence
      );
      if (allSplits.length === 0) continue;
      const finalSplit = allSplits[allSplits.length - 1];
      const checkedAt = finalSplit?.checkedInAt?.trim();
      const expectedFinishKm = Math.max(member.distanceKm, team.distanceKm);
      if (
        !checkedAt ||
        expectedFinishKm <= 0 ||
        finalSplit.distanceKm < expectedFinishKm ||
        (allSplits.length < 2 && finalSplit.distanceKm <= 0)
      ) {
        continue;
      }
      const ms = Date.parse(checkedAt);
      if (Number.isFinite(ms) && ms > latestArrivalMs) {
        latestArrivalMs = ms;
        latestArrivalIso = checkedAt;
      }
    }
  }

  const arrivalParts = latestArrivalIso
    ? formatMinskCheckInParts(latestArrivalIso, locale)
    : undefined;

  return {
    state,
    ...(shortReason ? { shortReason } : {}),
    totalRiders,
    finishedRiders,
    liveRiders,
    deltaKm: team.distanceKm - FLECHE_MIN_DISTANCE_KM,
    pips,
    routeChain: routeChain.length >= 2 ? routeChain : [],
    ...(arrivalParts && latestArrivalIso
      ? { arrival: { ...arrivalParts, iso: latestArrivalIso } }
      : {}),
  };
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

/** Derives career totals, earliest year, longest finish, and earned SR years from rider data. */
export function computeRiderCareerStats(
  rider: Pick<PublicRegionalRider, 'rides' | 'awards'>
): RiderCareerStats {
  const seasons = groupRidesByAcpSeason(rider.rides);
  const yearCandidates: number[] = [];

  for (const ride of rider.rides) {
    const match = ISO_DATE_PREFIX_RE.exec(ride.date.trim());
    if (match) {
      yearCandidates.push(Number(match[1]));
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

export type AwardTier = 'gold' | 'silver' | 'bronze' | 'prime';

export interface ParsedRiderAward {
  title: string;
  year?: string;
  tier: AwardTier;
  badgeLabel: string;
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
