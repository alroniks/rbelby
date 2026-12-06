import type { Translator } from '../../i18n/utils';
import { isBelarusNonWorkingDay } from '../belarus-calendar';
import {
  createBrevlyClient,
  type BrevlyLocale,
  type PublicEvent,
} from '../brevly';
import {
  CITY_ALIAS_GROUPS,
  INTL_LOCALE,
  MS_PER_DAY,
  distanceBandToRange,
  foldSearchText,
  getMinskIsoDate,
  getMinskTodayUtcMs,
  parseIsoDateUtc,
} from '../format';
import { getEventDistances, resolveEventState } from './event-presentation';
import { SAMPLE_EXTERNAL_CLUBS, SAMPLE_EXTERNAL_EVENTS } from './fixtures';
import {
  parseEmDashExternalClubs,
  parseEmDashExternalEvents,
  parseExternalClubsArray,
  parseExternalEventsArray,
  type EmDashEntryLike,
  type ExternalClub,
  type ExternalEvent,
} from './schemas';
import type {
  BrevlyDirectoryClub,
  BrevlyDirectoryEvent,
  CalendarFilters,
  DirectoryClub,
  DirectoryEvent,
  DirectoryEventFilterOptions,
  DirectoryResult,
  DirectoryRuntimeConfig,
  ExternalDirectoryClub,
  ExternalDirectoryEvent,
  ResolvedDirectoryEventPresentation,
} from './types';

function resolveIsProd(config?: DirectoryRuntimeConfig): boolean {
  if (config?.isProd !== undefined) return config.isProd;
  const metaEnv = (import.meta as { env?: Record<string, unknown> }).env;
  if (typeof metaEnv?.PROD === 'boolean') return metaEnv.PROD;
  return process.env?.NODE_ENV === 'production';
}

function resolveUseFixtures(config?: DirectoryRuntimeConfig): boolean {
  if (import.meta.env.PROD || resolveIsProd(config)) return false;
  const flag =
    config?.brevlyFixtures ??
    process.env?.BREVLY_FIXTURES ??
    ((import.meta as { env?: Record<string, unknown> }).env?.BREVLY_FIXTURES as
      string | undefined);
  return flag === '1';
}

function isDevDeployRuntime(): boolean {
  if (process.env?.CLOUDFLARE_ENV === 'dev') return true;
  const metaEnv = (import.meta as { env?: Record<string, unknown> }).env;
  return metaEnv?.CLOUDFLARE_ENV === 'dev';
}

const EMDASH_MEMO_TTL_MS = 15_000;

interface EmDashSourceSnapshot {
  clubs: ExternalClub[];
  events: ExternalEvent[];
  expiresAt: number;
}

let emdashMemoSnapshot: EmDashSourceSnapshot | undefined;
let emdashInflightLoad:
  Promise<{ clubs: ExternalClub[]; events: ExternalEvent[] }> | undefined;

async function fetchEmDashEntries(
  collection: 'external_clubs' | 'external_events'
): Promise<{ entries: EmDashEntryLike[]; ok: boolean }> {
  try {
    const { getEmDashCollection } = await import('emdash');
    const entries: EmDashEntryLike[] = [];
    const pageSize = collection === 'external_clubs' ? 200 : 500;
    let cursor: string | undefined;

    for (;;) {
      const result = await getEmDashCollection(collection, {
        status: 'published',
        locale: 'ru',
        limit: pageSize,
        ...(cursor ? { cursor } : {}),
      });
      if (result.error) {
        console.warn(
          `[directory] Failed to load EmDash ${collection}: ${result.error.message}`
        );
        return { entries: [], ok: false };
      }
      for (const entry of result.entries) {
        const data = (entry.data ?? {}) as unknown as Record<string, unknown>;
        entries.push({
          id: entry.id,
          slug: typeof data.slug === 'string' ? data.slug : undefined,
          data,
        });
      }
      if (!result.hasMore || !result.nextCursor) break;
      cursor = result.nextCursor;
    }

    return { entries, ok: true };
  } catch (error) {
    console.warn(
      `[directory] EmDash unavailable for ${collection}: ${error instanceof Error ? error.message : String(error)}`
    );
    return { entries: [], ok: false };
  }
}

async function resolveEmDashParsedSources(): Promise<{
  clubs: ExternalClub[];
  events: ExternalEvent[];
}> {
  const nowMs = Date.now();
  if (emdashMemoSnapshot && nowMs < emdashMemoSnapshot.expiresAt) {
    return {
      clubs: emdashMemoSnapshot.clubs,
      events: emdashMemoSnapshot.events,
    };
  }
  if (emdashInflightLoad) {
    return emdashInflightLoad;
  }

  emdashInflightLoad = (async () => {
    const [clubsRes, eventsRes] = await Promise.all([
      fetchEmDashEntries('external_clubs'),
      fetchEmDashEntries('external_events'),
    ]);
    const clubs = clubsRes.ok ? parseEmDashExternalClubs(clubsRes.entries) : [];
    const events = eventsRes.ok
      ? parseEmDashExternalEvents(eventsRes.entries)
      : [];
    if (clubsRes.ok && eventsRes.ok) {
      emdashMemoSnapshot = {
        clubs,
        events,
        expiresAt: Date.now() + EMDASH_MEMO_TTL_MS,
      };
    }
    return { clubs, events };
  })().finally(() => {
    emdashInflightLoad = undefined;
  });

  return emdashInflightLoad;
}

async function resolveExternalSources(
  config?: DirectoryRuntimeConfig
): Promise<{
  clubs: ExternalClub[];
  events: ExternalEvent[];
}> {
  const useFixtures = resolveUseFixtures(config);
  const needsClubs = config?.externalClubs === undefined;
  const needsEvents = config?.externalEvents === undefined;

  let emdashClubs: ExternalClub[] = [];
  let emdashEvents: ExternalEvent[] = [];

  if ((needsClubs || needsEvents) && !useFixtures && !isDevDeployRuntime()) {
    const loaded = await resolveEmDashParsedSources();
    if (needsClubs) emdashClubs = loaded.clubs;
    if (needsEvents) emdashEvents = loaded.events;
  }

  return {
    clubs:
      config?.externalClubs !== undefined
        ? parseExternalClubsArray(config.externalClubs)
        : useFixtures
          ? SAMPLE_EXTERNAL_CLUBS
          : emdashClubs,
    events:
      config?.externalEvents !== undefined
        ? parseExternalEventsArray(config.externalEvents)
        : useFixtures
          ? SAMPLE_EXTERNAL_EVENTS
          : emdashEvents,
  };
}

function isExternalEventActive(
  ev: Pick<ExternalEvent, 'status' | 'resultsUrl' | 'dateStart' | 'dateEnd'>,
  minskTodayIso: string
): boolean {
  if (ev.status !== 'scheduled' || ev.resultsUrl) return false;
  const effectiveEnd = ev.dateEnd ?? ev.dateStart;
  return effectiveEnd >= minskTodayIso;
}

function compareDirectoryClubs(a: DirectoryClub, b: DirectoryClub): number {
  if (a.acpCode && b.acpCode) {
    const codeOrder = a.acpCode.localeCompare(b.acpCode, 'en', {
      numeric: true,
    });
    if (codeOrder !== 0) return codeOrder;
  } else if (a.acpCode) {
    return -1;
  } else if (b.acpCode) {
    return 1;
  }
  return a.name.localeCompare(b.name);
}

function compareDirectoryEvents(a: DirectoryEvent, b: DirectoryEvent): number {
  if (a.dateStart !== b.dateStart)
    return a.dateStart.localeCompare(b.dateStart);
  if (a.dateEnd !== b.dateEnd) return a.dateEnd.localeCompare(b.dateEnd);
  const nameOrder = a.name.localeCompare(b.name);
  if (nameOrder !== 0) return nameOrder;
  return a.key.localeCompare(b.key);
}

function buildExternalClubSummaries(
  clubs: ExternalClub[],
  events: ExternalEvent[],
  minskTodayIso: string,
  seasonYear?: number
): ExternalDirectoryClub[] {
  return clubs.map((club) => {
    const clubEvents = events.filter(
      (ev) =>
        ev.type !== 'cycling' &&
        ev.clubAcpCode === club.acpCode &&
        (seasonYear === undefined || ev.seasonYear === seasonYear)
    );
    const activeDates = clubEvents
      .filter((ev) => isExternalEventActive(ev, minskTodayIso))
      .map((ev) => ev.dateStart)
      .sort();

    return {
      source: 'external',
      acpCode: club.acpCode,
      name: club.name,
      ...(club.city ? { city: club.city } : {}),
      eventsCount: clubEvents.length,
      ...(club.ridersCount !== undefined
        ? { ridersCount: club.ridersCount }
        : {}),
      ...(club.seasonKm !== undefined ? { seasonKm: club.seasonKm } : {}),
      ...(activeDates[0] ? { nextStartDate: activeDates[0] } : {}),
      ...(club.externalUrl ? { externalUrl: club.externalUrl } : {}),
    };
  });
}

function normalizeBrevlyEvent(ev: PublicEvent): BrevlyDirectoryEvent {
  const type =
    ev.type === 'fest' || ev.type === 'fleche' || ev.type === 'brevet'
      ? ev.type
      : 'brevet';
  const distancesKm = getEventDistances(ev);
  const dateStart = ev.window?.dateStart ?? '';
  const dateEnd = ev.window?.dateEnd || dateStart;
  const clubName = ev.clubInfo?.name ?? (ev.club || undefined);
  const clubAcpCode = ev.clubInfo?.code?.trim() || undefined;
  return {
    source: 'brevly',
    key: `event-${ev.id}`,
    id: ev.id,
    name: ev.name,
    type,
    acpSanctioned: type === 'fleche' || distancesKm.some((km) => km >= 200),
    dateStart,
    dateEnd,
    distancesKm,
    ...(clubName ? { clubName } : {}),
    ...(clubAcpCode ? { clubAcpCode } : {}),
    event: ev,
  };
}

function normalizeExternalEvent(
  ev: ExternalEvent,
  clubNameByAcpCode: ReadonlyMap<string, string>,
  locale?: BrevlyLocale
): ExternalDirectoryEvent {
  const distancesKm = [
    ...new Set(
      ev.distancesKm.map((km) => Math.round(km)).filter((km) => km > 0)
    ),
  ].sort((a, b) => a - b);
  const acpSanctioned =
    ev.type === 'cycling'
      ? false
      : (ev.acpSanctioned ??
        (ev.type === 'fleche' || distancesKm.some((km) => km >= 200)));
  const clubName =
    ev.organizer ??
    (ev.clubAcpCode
      ? (clubNameByAcpCode.get(ev.clubAcpCode) ?? `ACP ${ev.clubAcpCode}`)
      : undefined);

  return {
    source: 'external',
    key: `event-ext-${ev.slug}`,
    slug: ev.slug,
    seasonYear: ev.seasonYear,
    name: locale === 'en' && ev.nameEn ? ev.nameEn : ev.name,
    ...(ev.nameEn ? { nameEn: ev.nameEn } : {}),
    type: ev.type,
    acpSanctioned,
    dateStart: ev.dateStart,
    dateEnd: ev.dateEnd ?? ev.dateStart,
    distancesKm,
    ...(ev.startPlace ? { startPlace: ev.startPlace } : {}),
    ...(ev.elevationM !== undefined ? { elevationM: ev.elevationM } : {}),
    ...(clubName ? { clubName } : {}),
    ...(ev.clubAcpCode ? { clubAcpCode: ev.clubAcpCode } : {}),
    ...(ev.organizer ? { organizer: ev.organizer } : {}),
    status: ev.status,
    ...(ev.announcementUrl ? { announcementUrl: ev.announcementUrl } : {}),
    ...(ev.resultsUrl ? { resultsUrl: ev.resultsUrl } : {}),
    ...(ev.trackUrl ? { trackUrl: ev.trackUrl } : {}),
  };
}

/** Reads the external supplement for the initial calendar without Brevly requests. */
export async function listExternalDirectoryEvents(
  seasonYear: number,
  options?: { locale?: BrevlyLocale },
  config?: DirectoryRuntimeConfig
): Promise<ExternalDirectoryEvent[]> {
  const { clubs, events } = await resolveExternalSources(config);
  const clubNames = new Map(clubs.map((club) => [club.acpCode, club.name]));
  return events
    .filter((event) => event.seasonYear === seasonYear)
    .map((event) => normalizeExternalEvent(event, clubNames, options?.locale))
    .sort(compareDirectoryEvents);
}

/** Reads external Belarusian ACP clubs for initial `/clubs` HTML without Brevly requests. */
export async function listExternalDirectoryClubs(
  params?: {
    seasonYear?: number;
    now?: Date;
  },
  config?: DirectoryRuntimeConfig
): Promise<DirectoryClub[]> {
  const now = params?.now ?? new Date();
  const minskTodayIso = getMinskIsoDate(now);
  const { clubs, events } = await resolveExternalSources(config);
  return [
    ...buildExternalClubSummaries(
      clubs,
      events,
      minskTodayIso,
      params?.seasonYear
    ),
  ].sort(compareDirectoryClubs);
}

/**
 * Lists Belarusian ACP clubs sorted strictly ascending by `acpCode`, hydrating Brevly
 * `PublicClub.code` via cached `getClub` calls and deduplicating by `acpCode` (Brevly wins).
 */
export async function listDirectoryClubs(
  params?: {
    locale?: BrevlyLocale;
    seasonYear?: number | Promise<number | undefined>;
    now?: Date;
  },
  config?: DirectoryRuntimeConfig
): Promise<DirectoryResult<DirectoryClub[]>> {
  const now = params?.now ?? new Date();
  const minskTodayIso = getMinskIsoDate(now);
  const client = createBrevlyClient(config);

  const [
    { clubs: externalClubDefs, events: externalEventDefs },
    listResult,
    resolvedSeasonYear,
  ] = await Promise.all([
    resolveExternalSources(config),
    client.listClubs(
      params?.locale !== undefined ? { locale: params.locale } : undefined
    ),
    Promise.resolve(params?.seasonYear),
  ]);

  const externalSummaries = buildExternalClubSummaries(
    externalClubDefs,
    externalEventDefs,
    minskTodayIso,
    resolvedSeasonYear
  );

  if (listResult.status !== 'ok') {
    return {
      data: [...externalSummaries].sort(compareDirectoryClubs),
      brevlyAvailable: false,
      reason:
        listResult.status === 'unavailable' ? listResult.reason : undefined,
    };
  }

  const hydrations = await Promise.all(
    listResult.data.map(async (summary) => ({
      summary,
      detailResult: await client.getClub({
        id: summary.id,
        ...(params?.locale !== undefined ? { locale: params.locale } : {}),
      }),
    }))
  );

  const unavailableDetail = hydrations.find(
    ({ detailResult }) => detailResult.status === 'unavailable'
  );
  if (unavailableDetail) {
    return {
      data: [...externalSummaries].sort(compareDirectoryClubs),
      brevlyAvailable: false,
      reason:
        unavailableDetail.detailResult.status === 'unavailable'
          ? unavailableDetail.detailResult.reason
          : undefined,
    };
  }

  const externalClubByAcpCode = new Map(
    externalClubDefs.map((club) => [club.acpCode, club])
  );

  const hydratedBrevlyClubs: DirectoryClub[] = hydrations
    .filter(({ detailResult }) => detailResult.status === 'ok')
    .map(({ summary, detailResult }): BrevlyDirectoryClub | null => {
      const acpCode =
        detailResult.status === 'ok'
          ? detailResult.data.club.code?.trim() || undefined
          : undefined;
      if (!acpCode) return null;
      const matchedExternal = externalClubByAcpCode.get(acpCode);
      return {
        source: 'brevly',
        acpCode,
        name: summary.name,
        ...(matchedExternal?.city ? { city: matchedExternal.city } : {}),
        eventsCount: summary.eventsCount,
        ...(summary.nextStartDate
          ? { nextStartDate: summary.nextStartDate }
          : {}),
        club: summary,
      };
    })
    .filter((club): club is BrevlyDirectoryClub => club !== null);

  const brevlyCodes = new Set(
    hydratedBrevlyClubs
      .map((c) => c.acpCode)
      .filter((code): code is string => Boolean(code))
  );

  const deduplicatedExternal = externalSummaries.filter(
    (c) => !brevlyCodes.has(c.acpCode)
  );

  return {
    data: [...hydratedBrevlyClubs, ...deduplicatedExternal].sort(
      compareDirectoryClubs
    ),
    brevlyAvailable: true,
  };
}

const GENERIC_RIDE_TITLE_TOKENS = new Set([
  'brevet',
  'бревет',
  'брэвет',
  'brm',
  'lrm',
  'acp',
  'audax',
  'fest',
  'фест',
  'фэст',
  'fleche',
  'флеш',
  'флэш',
  'km',
  'км',
  'k',
  'copy',
  'external',
  'brevly',
]);

const GENERIC_PLACE_TOKENS = new Set([
  'старт',
  'start',
  'финиш',
  'finish',
  'команд',
  'команды',
  'кп',
  'cp',
]);

function toRideDistanceBucket(km: number): string | undefined {
  const rounded = Math.round(km);
  if (!Number.isFinite(rounded) || rounded <= 0) return undefined;
  if (rounded >= 1550) return `lrm-${Math.floor((rounded + 50) / 200) * 200}`;
  if (rounded >= 1350) return 'lrm-1400';
  if (rounded >= 1195) return 'lrm-1200';
  if (rounded >= 995) return 'brm-1000';
  if (rounded >= 595) return 'brm-600';
  if (rounded >= 395) return 'brm-400';
  if (rounded >= 295) return 'brm-300';
  if (rounded >= 195) return 'brm-200';
  return `sub-${rounded}`;
}

function areDistanceBucketsCompatible(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.startsWith('sub-') && b.startsWith('sub-')) {
    return Math.abs(Number(a.slice(4)) - Number(b.slice(4))) <= 9;
  }
  return false;
}

function extractRideTitleTokens(raw?: string): string[] {
  if (!raw) return [];
  const words = foldSearchText(raw).match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.filter(
    (word) =>
      word.length >= 2 &&
      !/^\d+$/.test(word) &&
      !/^[bб]\d+$/.test(word) &&
      !GENERIC_RIDE_TITLE_TOKENS.has(word)
  );
}

function doRideTitlesMatch(
  brevlyTitles: readonly (string | undefined)[],
  externalTitles: readonly (string | undefined)[]
): boolean {
  const bSets = brevlyTitles
    .map((title) => new Set(extractRideTitleTokens(title)))
    .filter((set) => set.size > 0);
  const eSets = externalTitles
    .map((title) => new Set(extractRideTitleTokens(title)))
    .filter((set) => set.size > 0);
  if (bSets.length === 0 || eSets.length === 0) return false;

  for (const bSet of bSets) {
    for (const eSet of eSets) {
      const shared = [...bSet].filter((token) => eSet.has(token));
      if (
        shared.some((token) => token.length >= 3) &&
        shared.length / Math.min(bSet.size, eSet.size) >= 0.6
      ) {
        return true;
      }
    }
  }
  return false;
}

function normalizePlaceKey(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = foldSearchText(raw).replace(/\(.*?\)/g, ' ');
  const tokens = (cleaned.match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    (token) => token.length >= 2 && !GENERIC_PLACE_TOKENS.has(token)
  );
  if (tokens.length === 0) return undefined;

  for (const token of tokens) {
    for (const [cityKey, aliases] of CITY_ALIAS_GROUPS) {
      if (aliases.some((alias) => foldSearchText(alias) === token)) {
        return `city:${cityKey}`;
      }
    }
  }
  return tokens[0];
}

function doStartPlacesMatch(
  brevlyPlaces: readonly (string | undefined)[],
  externalPlace?: string
): boolean {
  const extKey = normalizePlaceKey(externalPlace);
  if (!extKey) return false;
  return brevlyPlaces.some((place) => normalizePlaceKey(place) === extKey);
}

interface BrevlyRideSlot {
  key: string;
  bucket: string;
  titles: string[];
  startPlaces: string[];
}

interface SlotAssignment {
  slotKeys: string[];
  totalScore: number;
}

function findBestSlotAssignment(
  ext: ExternalEvent,
  requiredBuckets: readonly string[],
  availableSlots: readonly BrevlyRideSlot[]
): SlotAssignment | undefined {
  if (requiredBuckets.length === 0) return undefined;

  const candidatesPerBucket = requiredBuckets.map((reqBucket) =>
    availableSlots
      .filter((slot) => areDistanceBucketsCompatible(slot.bucket, reqBucket))
      .map((slot) => ({
        slot,
        score:
          (doRideTitlesMatch(slot.titles, [ext.name, ext.nameEn]) ? 4 : 0) +
          (doStartPlacesMatch(slot.startPlaces, ext.startPlace) ? 2 : 0),
      }))
      .sort((a, b) => b.score - a.score || a.slot.key.localeCompare(b.slot.key))
  );

  if (candidatesPerBucket.some((list) => list.length === 0)) {
    return undefined;
  }

  let best: SlotAssignment | undefined;
  const usedKeys = new Set<string>();
  const chosenKeys: string[] = [];

  function search(idx: number, scoreSum: number): void {
    if (idx === candidatesPerBucket.length) {
      if (!best || scoreSum > best.totalScore) {
        best = { slotKeys: [...chosenKeys], totalScore: scoreSum };
      }
      return;
    }
    for (const candidate of candidatesPerBucket[idx]) {
      if (usedKeys.has(candidate.slot.key)) continue;
      usedKeys.add(candidate.slot.key);
      chosenKeys.push(candidate.slot.key);
      search(idx + 1, scoreSum + candidate.score);
      chosenKeys.pop();
      usedKeys.delete(candidate.slot.key);
    }
  }

  search(0, 0);
  return best;
}

function collectSuppressedExternalSlugs(
  brevlyEvents: readonly BrevlyDirectoryEvent[],
  externalEvents: readonly ExternalEvent[]
): Set<string> {
  const suppressed = new Set<string>();
  const brevlyGroups = new Map<string, BrevlyDirectoryEvent[]>();
  const externalGroups = new Map<string, ExternalEvent[]>();

  for (const be of brevlyEvents) {
    if (!be.clubAcpCode || !be.dateStart || be.type === 'cycling') continue;
    const key = `${be.clubAcpCode}|${be.dateStart}|${be.type}`;
    const list = brevlyGroups.get(key);
    if (list) list.push(be);
    else brevlyGroups.set(key, [be]);
  }

  for (const ev of externalEvents) {
    if (!ev.clubAcpCode || ev.type === 'cycling') continue;
    const key = `${ev.clubAcpCode}|${ev.dateStart}|${ev.type}`;
    const list = externalGroups.get(key);
    if (list) list.push(ev);
    else externalGroups.set(key, [ev]);
  }

  for (const [key, groupBrevly] of brevlyGroups) {
    const groupExternal = externalGroups.get(key);
    if (!groupExternal || groupExternal.length === 0) continue;

    const groupType = groupBrevly[0].type;

    if (groupType === 'fleche') {
      const bItems = groupBrevly.map((be) => ({
        be,
        titles: [be.name, ...be.event.tracks.map((t) => t.name)],
        startPlaces: be.event.tracks.map((t) =>
          t.controls[0]?.distanceKm === 0 ? t.controls[0]?.name : undefined
        ),
      }));
      const claimedBrevly = new Set<string>();
      const claimedExternal = new Set<string>();

      const scoredPairs = bItems
        .flatMap((bItem) =>
          groupExternal.map((ext) => ({
            bId: bItem.be.id,
            extSlug: ext.slug,
            score:
              (doRideTitlesMatch(bItem.titles, [ext.name, ext.nameEn])
                ? 4
                : 0) +
              (doStartPlacesMatch(bItem.startPlaces, ext.startPlace) ? 2 : 0),
          }))
        )
        .filter((pair) => pair.score > 0)
        .sort(
          (a, b) =>
            b.score - a.score ||
            a.bId.localeCompare(b.bId) ||
            a.extSlug.localeCompare(b.extSlug)
        );

      for (const pair of scoredPairs) {
        if (claimedBrevly.has(pair.bId) || claimedExternal.has(pair.extSlug)) {
          continue;
        }
        claimedBrevly.add(pair.bId);
        claimedExternal.add(pair.extSlug);
        suppressed.add(pair.extSlug);
      }

      const remainingBrevlyCount = bItems.length - claimedBrevly.size;
      const remainingExternal = groupExternal.filter(
        (ext) => !claimedExternal.has(ext.slug)
      );
      if (remainingBrevlyCount >= remainingExternal.length) {
        for (const ext of remainingExternal) {
          suppressed.add(ext.slug);
        }
      }
      continue;
    }

    // Group type is 'brevet' or 'fest'.
    const claimedExternal = new Set<string>();
    const zeroTrackBrevly: BrevlyDirectoryEvent[] = [];
    const trackedBrevly: BrevlyDirectoryEvent[] = [];

    for (const be of groupBrevly) {
      const hasBucket = be.event.tracks.some(
        (track) => toRideDistanceBucket(track.distanceKm) !== undefined
      );
      if (hasBucket) trackedBrevly.push(be);
      else zeroTrackBrevly.push(be);
    }

    // Pass 0: zero-track Brevly events can only suppress an external ride with matching title.
    if (zeroTrackBrevly.length > 0) {
      const claimedZeroBrevly = new Set<string>();
      const zeroPairs = zeroTrackBrevly
        .flatMap((be) =>
          groupExternal
            .filter((ext) =>
              doRideTitlesMatch([be.name], [ext.name, ext.nameEn])
            )
            .map((ext) => ({
              bId: be.id,
              extSlug: ext.slug,
              score: 4,
            }))
        )
        .sort(
          (a, b) =>
            b.score - a.score ||
            a.bId.localeCompare(b.bId) ||
            a.extSlug.localeCompare(b.extSlug)
        );

      for (const pair of zeroPairs) {
        if (
          claimedZeroBrevly.has(pair.bId) ||
          claimedExternal.has(pair.extSlug)
        ) {
          continue;
        }
        claimedZeroBrevly.add(pair.bId);
        claimedExternal.add(pair.extSlug);
        suppressed.add(pair.extSlug);
      }
    }

    // Build deduplicated (be.id, distanceBucket) slots so multiple variant tracks of the same
    // distance on one Brevly event cannot spill over to suppress a second unrelated club ride.
    const slotMap = new Map<
      string,
      {
        key: string;
        bucket: string;
        titles: Set<string>;
        startPlaces: Set<string>;
      }
    >();
    for (const be of trackedBrevly) {
      for (const track of be.event.tracks) {
        const bucket = toRideDistanceBucket(track.distanceKm);
        if (!bucket) continue;
        const slotKey = `${be.id}|${bucket}`;
        let entry = slotMap.get(slotKey);
        if (!entry) {
          entry = {
            key: slotKey,
            bucket,
            titles: new Set<string>([be.name]),
            startPlaces: new Set<string>(),
          };
          slotMap.set(slotKey, entry);
        }
        if (track.name) entry.titles.add(track.name);
        if (track.controls[0]?.distanceKm === 0 && track.controls[0]?.name) {
          entry.startPlaces.add(track.controls[0].name);
        }
      }
    }

    const unclaimedSlots = new Map<string, BrevlyRideSlot>(
      [...slotMap.values()].map((entry) => [
        entry.key,
        {
          key: entry.key,
          bucket: entry.bucket,
          titles: [...entry.titles],
          startPlaces: [...entry.startPlaces],
        },
      ])
    );

    const extCandidates = groupExternal
      .filter((ext) => !claimedExternal.has(ext.slug))
      .map((ext) => ({
        ext,
        requiredBuckets: [
          ...new Set(
            ext.distancesKm
              .map(toRideDistanceBucket)
              .filter((bucket): bucket is string => Boolean(bucket))
          ),
        ],
      }))
      .filter((item) => item.requiredBuckets.length > 0);

    // Pass 1: match by positive title/place affinity across required distance buckets.
    const affinityRanked = extCandidates
      .map((item) => ({
        item,
        assignment: findBestSlotAssignment(item.ext, item.requiredBuckets, [
          ...unclaimedSlots.values(),
        ]),
      }))
      .filter(
        (
          entry
        ): entry is {
          item: (typeof extCandidates)[number];
          assignment: SlotAssignment;
        } => Boolean(entry.assignment && entry.assignment.totalScore > 0)
      )
      .sort(
        (a, b) =>
          b.assignment.totalScore - a.assignment.totalScore ||
          a.item.ext.slug.localeCompare(b.item.ext.slug)
      );

    for (const { item } of affinityRanked) {
      if (claimedExternal.has(item.ext.slug)) continue;
      const freshAssignment = findBestSlotAssignment(
        item.ext,
        item.requiredBuckets,
        [...unclaimedSlots.values()]
      );
      if (!freshAssignment || freshAssignment.totalScore <= 0) continue;
      for (const slotKey of freshAssignment.slotKeys) {
        unclaimedSlots.delete(slotKey);
      }
      claimedExternal.add(item.ext.slug);
      suppressed.add(item.ext.slug);
    }

    // Pass 2: unambiguous bucket-count fallback when remaining slots outnumber or match
    // all remaining satisfiable external candidates for every required bucket.
    let satisfiable = extCandidates
      .filter(
        (item) =>
          !claimedExternal.has(item.ext.slug) &&
          findBestSlotAssignment(item.ext, item.requiredBuckets, [
            ...unclaimedSlots.values(),
          ]) !== undefined
      )
      .sort((a, b) => a.ext.slug.localeCompare(b.ext.slug));

    for (const item of [...satisfiable]) {
      if (claimedExternal.has(item.ext.slug)) continue;
      const currentSlots = [...unclaimedSlots.values()];
      const isUnambiguous = item.requiredBuckets.every((reqBucket) => {
        const compatibleSlots = currentSlots.filter((slot) =>
          areDistanceBucketsCompatible(slot.bucket, reqBucket)
        );
        const competingExternals = satisfiable.filter(
          (other) =>
            !claimedExternal.has(other.ext.slug) &&
            other.requiredBuckets.some((otherBucket) =>
              compatibleSlots.some((slot) =>
                areDistanceBucketsCompatible(slot.bucket, otherBucket)
              )
            )
        );
        return compatibleSlots.length >= competingExternals.length;
      });
      if (!isUnambiguous) continue;

      const assignment = findBestSlotAssignment(
        item.ext,
        item.requiredBuckets,
        currentSlots
      );
      if (!assignment) continue;
      for (const slotKey of assignment.slotKeys) {
        unclaimedSlots.delete(slotKey);
      }
      claimedExternal.add(item.ext.slug);
      suppressed.add(item.ext.slug);
      satisfiable = satisfiable.filter(
        (other) =>
          !claimedExternal.has(other.ext.slug) &&
          findBestSlotAssignment(other.ext, other.requiredBuckets, [
            ...unclaimedSlots.values(),
          ]) !== undefined
      );
    }
  }

  return suppressed;
}

/**
 * Lists merged Brevly + external events sorted chronologically by `dateStart`.
 * Uses one region-wide `listEvents` RPC so `/calendar` filters execute in memory.
 */
export async function listDirectoryEvents(
  params?: {
    locale?: BrevlyLocale;
    seasonYear?: number;
    activeOnly?: boolean;
    now?: Date;
    clubs?: readonly DirectoryClub[];
  },
  config?: DirectoryRuntimeConfig
): Promise<DirectoryResult<DirectoryEvent[]>> {
  const now = params?.now ?? new Date();
  const minskTodayIso = getMinskIsoDate(now);
  const client = createBrevlyClient(config);

  const [{ clubs: externalClubDefs, events: externalEventDefs }, listResult] =
    await Promise.all([
      resolveExternalSources(config),
      client.listEvents({
        ...(params?.activeOnly ? { activeOnly: true } : {}),
        ...(params?.locale !== undefined ? { locale: params.locale } : {}),
      }),
    ]);

  const clubNameByAcpCode = new Map<string, string>();
  for (const club of externalClubDefs) {
    clubNameByAcpCode.set(club.acpCode, club.name);
  }

  const brevlyAvailable = listResult.status === 'ok';
  const brevlyEvents = brevlyAvailable
    ? listResult.data
        .filter((ev) => Boolean(ev.clubInfo?.code?.trim()))
        .map(normalizeBrevlyEvent)
    : [];

  for (const ev of brevlyEvents) {
    if (ev.clubAcpCode && ev.clubName) {
      clubNameByAcpCode.set(ev.clubAcpCode, ev.clubName);
    }
  }

  // Disambiguate against the full external list before season/activeOnly filtering so
  // completed/cancelled same-day rides still prevent false suppression of active siblings.
  const suppressedExternalSlugs = collectSuppressedExternalSlugs(
    brevlyEvents,
    externalEventDefs
  );

  const filteredExternal = externalEventDefs.filter((ev) => {
    if (params?.seasonYear !== undefined && ev.seasonYear !== params.seasonYear)
      return false;
    if (params?.activeOnly && !isExternalEventActive(ev, minskTodayIso)) {
      return false;
    }
    if (suppressedExternalSlugs.has(ev.slug)) {
      return false;
    }
    return true;
  });

  if (filteredExternal.length > 0) {
    if (params?.clubs) {
      for (const club of params.clubs) {
        if (club.acpCode) {
          clubNameByAcpCode.set(club.acpCode, club.name);
        }
      }
    } else if (brevlyAvailable) {
      const clubsResult = await listDirectoryClubs(
        { locale: params?.locale, now },
        config
      );
      if (clubsResult.brevlyAvailable) {
        for (const club of clubsResult.data) {
          if (club.acpCode) {
            clubNameByAcpCode.set(club.acpCode, club.name);
          }
        }
      }
    }
  }

  const externalEvents = filteredExternal.map((ev) =>
    normalizeExternalEvent(ev, clubNameByAcpCode, params?.locale)
  );

  return {
    data: [...brevlyEvents, ...externalEvents].sort(compareDirectoryEvents),
    brevlyAvailable,
    reason: listResult.status === 'unavailable' ? listResult.reason : undefined,
  };
}

function isDirectoryWeekendEvent(ev: DirectoryEvent): boolean {
  if (!ev.dateStart) return false;
  const start = parseIsoDateUtc(ev.dateStart);
  if (!start) return false;
  if (ev.type !== 'fest') {
    return isBelarusNonWorkingDay(ev.dateStart);
  }
  const end = ev.dateEnd ? parseIsoDateUtc(ev.dateEnd) : start;
  if (!end || end.getTime() < start.getTime()) {
    return isBelarusNonWorkingDay(ev.dateStart);
  }
  const spanDays = Math.min(
    14,
    Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1
  );
  for (let i = 0; i < spanDays; i++) {
    const dayIso = new Date(start.getTime() + i * MS_PER_DAY)
      .toISOString()
      .slice(0, 10);
    if (isBelarusNonWorkingDay(dayIso)) return true;
  }
  return false;
}

/**
 * Applies `/calendar` URL filters in memory against the combined `[Brevly + external]` event list.
 * `filters.open` matches only Brevly events whose registration is currently open.
 */
export function filterDirectoryEvents(
  events: DirectoryEvent[],
  filters: CalendarFilters,
  now: Date,
  lang: BrevlyLocale,
  t: Translator
): DirectoryEvent[] {
  const distanceRange = filters.distance
    ? distanceBandToRange(filters.distance)
    : undefined;

  return events.filter((ev) => {
    if (filters.month) {
      const startMonth = ev.dateStart.slice(0, 7);
      const endMonth = (ev.dateEnd || ev.dateStart).slice(0, 7);
      if (filters.month < startMonth || filters.month > endMonth) return false;
    }
    if (distanceRange) {
      const matchesDistance = ev.distancesKm.some(
        (km) =>
          km >= distanceRange.minDistanceKm &&
          (distanceRange.maxDistanceKm === undefined ||
            km <= distanceRange.maxDistanceKm)
      );
      if (!matchesDistance) return false;
    }
    if (filters.big) {
      const matchesBig =
        ev.type === 'fleche' || ev.distancesKm.some((km) => km >= 600);
      if (!matchesBig) return false;
    }
    if (filters.type && ev.type !== filters.type) {
      return false;
    }
    if (filters.weekends && !isDirectoryWeekendEvent(ev)) {
      return false;
    }
    if (filters.open) {
      if (ev.source !== 'brevly') return false;
      if (resolveEventState(ev.event, now, lang, t).status !== 'open') {
        return false;
      }
    }
    return true;
  });
}

function resolveResultsSubLabel(t: Translator): string {
  const translated = t('calendar.row.results');
  return translated === 'calendar.row.results' ? 'Results' : translated;
}

/** Returns whether a fest window is currently active and backed by a Brevly page or announcement link. */
export function isFestOpenNow(fest: DirectoryEvent, now: Date): boolean {
  const minskTodayIso = getMinskIsoDate(now);
  const dateEnd = fest.dateEnd || fest.dateStart;
  if (
    !fest.dateStart ||
    minskTodayIso < fest.dateStart ||
    minskTodayIso > dateEnd
  ) {
    return false;
  }
  return fest.source === 'brevly' || Boolean(fest.announcementUrl);
}

/**
 * Resolves row/tile status pill, sublabel, link behavior, and href across Brevly and external events.
 * Scheduled active/upcoming external rides show `no_announcement` until an organizer link exists.
 */
export function resolveDirectoryEventPresentation(
  ev: DirectoryEvent,
  now: Date,
  lang: BrevlyLocale,
  t: Translator,
  options?: DirectoryEventFilterOptions
): ResolvedDirectoryEventPresentation {
  if (ev.source === 'brevly') {
    const state = resolveEventState(ev.event, now, lang, t, options);
    return {
      ...state,
      actionKind: 'internal',
      href: `/events/${ev.id}`,
    };
  }

  if (ev.status === 'cancelled' || ev.status === 'postponed') {
    return {
      status: ev.status,
      actionKind: ev.announcementUrl ? 'external' : 'none',
      ...(ev.announcementUrl ? { href: ev.announcementUrl } : {}),
    };
  }

  if (ev.resultsUrl) {
    return {
      status: 'finished',
      subLabel: resolveResultsSubLabel(t),
      actionKind: 'external',
      href: ev.resultsUrl,
    };
  }

  const minskTodayIso = getMinskIsoDate(now);
  if (minskTodayIso > ev.dateEnd) {
    return {
      status: 'finished',
      actionKind: ev.announcementUrl ? 'external' : 'none',
      ...(ev.announcementUrl ? { href: ev.announcementUrl } : {}),
    };
  }

  const todayUtc = getMinskTodayUtcMs(now);
  const startDate = parseIsoDateUtc(ev.dateStart);
  const subLabel =
    ev.dateStart >= minskTodayIso && startDate
      ? new Intl.RelativeTimeFormat(INTL_LOCALE[lang], {
          numeric: 'auto',
        }).format(
          Math.round((startDate.getTime() - todayUtc) / MS_PER_DAY),
          'day'
        )
      : t('calendar.row.happening_now');

  return ev.announcementUrl
    ? {
        subLabel,
        actionKind: 'external',
        href: ev.announcementUrl,
      }
    : {
        status: 'no_announcement',
        subLabel,
        actionKind: 'none',
      };
}
