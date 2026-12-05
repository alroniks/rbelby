import type { Translator } from '../../i18n/utils';
import { isBelarusNonWorkingDay } from '../belarus-calendar';
import {
  createBrevlyClient,
  type BrevlyLocale,
  type PublicEvent,
} from '../brevly';
import {
  INTL_LOCALE,
  MS_PER_DAY,
  distanceBandToRange,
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

async function fetchEmDashEntries(
  collection: 'external_clubs' | 'external_events'
): Promise<EmDashEntryLike[]> {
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
        return [];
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

    return entries;
  } catch (error) {
    console.warn(
      `[directory] EmDash unavailable for ${collection}: ${error instanceof Error ? error.message : String(error)}`
    );
    return [];
  }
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
    const [clubRows, eventRows] = await Promise.all([
      needsClubs ? fetchEmDashEntries('external_clubs') : Promise.resolve([]),
      needsEvents ? fetchEmDashEntries('external_events') : Promise.resolve([]),
    ]);
    if (needsClubs) emdashClubs = parseEmDashExternalClubs(clubRows);
    if (needsEvents) emdashEvents = parseEmDashExternalEvents(eventRows);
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

  const hasBrevlyDuplicate = (ev: ExternalEvent): boolean => {
    if (!ev.clubAcpCode) return false;
    return brevlyEvents.some((be) => {
      if (!be.clubAcpCode || be.clubAcpCode !== ev.clubAcpCode) return false;
      if (be.dateStart !== ev.dateStart) return false;
      if (be.type === ev.type) return true;
      const extDistances = ev.distancesKm.map((km) => Math.round(km));
      return extDistances.some((km) => be.distancesKm.includes(km));
    });
  };

  const filteredExternal = externalEventDefs.filter((ev) => {
    if (params?.seasonYear !== undefined && ev.seasonYear !== params.seasonYear)
      return false;
    if (params?.activeOnly && !isExternalEventActive(ev, minskTodayIso)) {
      return false;
    }
    if (hasBrevlyDuplicate(ev)) {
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
