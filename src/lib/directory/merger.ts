import externalClubsJson from '../../../rbelby/data/external-clubs.json';
import externalEventsJson from '../../../rbelby/data/external-events.json';
import {
  distanceBandToRange,
  getDefaultSeasonYear,
  type CalendarFilters,
} from '../../components/calendar/calendar-helpers';
import {
  LOCALE_TAGS,
  getEventDistances,
  parseIsoDateUtc,
  resolveEventState,
} from '../../components/common/event-helpers';
import {
  createBrevlyClient,
  type BrevlyLocale,
  type PublicEvent,
} from '../brevly';
import { SAMPLE_EXTERNAL_CLUBS, SAMPLE_EXTERNAL_EVENTS } from './fixtures';
import {
  parseExternalClubsArray,
  parseExternalEventsArray,
  type ExternalClub,
  type ExternalEvent,
} from './schemas';
import type {
  BrevlyDirectoryEvent,
  DirectoryClub,
  DirectoryEvent,
  DirectoryEventFilterOptions,
  DirectoryResult,
  DirectoryRuntimeConfig,
  DirectorySeasonStats,
  ExternalDirectoryClub,
  ExternalDirectoryEvent,
  ResolvedDirectoryEventPresentation,
} from './types';

const MS_PER_DAY = 86_400_000;
const MINSK_TIME_ZONE = 'Europe/Minsk';

let cachedRepoClubs: ExternalClub[] | undefined;
let cachedRepoEvents: ExternalEvent[] | undefined;

function getMinskIsoDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: MINSK_TIME_ZONE,
  }).format(now);
}

function getMinskTodayUtcMs(now: Date): number {
  return (
    parseIsoDateUtc(getMinskIsoDate(now))?.getTime() ??
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

function resolveIsProd(config?: DirectoryRuntimeConfig): boolean {
  if (config?.isProd !== undefined) return config.isProd;
  const metaEnv = (import.meta as { env?: Record<string, unknown> }).env;
  if (typeof metaEnv?.PROD === 'boolean') return metaEnv.PROD;
  return process.env?.NODE_ENV === 'production';
}

function resolveUseFixtures(config?: DirectoryRuntimeConfig): boolean {
  if (resolveIsProd(config)) return false;
  const flag =
    config?.brevlyFixtures ??
    process.env?.BREVLY_FIXTURES ??
    ((import.meta as { env?: Record<string, unknown> }).env?.BREVLY_FIXTURES as
      string | undefined);
  return flag === '1';
}

function loadRepoExternalData(): {
  clubs: ExternalClub[];
  events: ExternalEvent[];
} {
  if (!cachedRepoClubs) {
    cachedRepoClubs = parseExternalClubsArray(externalClubsJson);
  }
  if (!cachedRepoEvents) {
    cachedRepoEvents = parseExternalEventsArray(externalEventsJson);
  }
  return { clubs: cachedRepoClubs, events: cachedRepoEvents };
}

function resolveExternalSources(config?: DirectoryRuntimeConfig): {
  clubs: ExternalClub[];
  events: ExternalEvent[];
} {
  const useFixtures = resolveUseFixtures(config);
  const repo =
    config?.externalClubs === undefined || config?.externalEvents === undefined
      ? useFixtures
        ? { clubs: SAMPLE_EXTERNAL_CLUBS, events: SAMPLE_EXTERNAL_EVENTS }
        : loadRepoExternalData()
      : { clubs: [], events: [] };

  return {
    clubs:
      config?.externalClubs !== undefined
        ? parseExternalClubsArray(config.externalClubs)
        : repo.clubs,
    events:
      config?.externalEvents !== undefined
        ? parseExternalEventsArray(config.externalEvents)
        : repo.events,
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

function isExternalEventUpcoming(
  ev: Pick<ExternalEvent, 'status' | 'resultsUrl' | 'dateStart'>,
  minskTodayIso: string
): boolean {
  return (
    ev.status === 'scheduled' && !ev.resultsUrl && ev.dateStart > minskTodayIso
  );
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
    dateStart,
    dateEnd,
    distancesKm: getEventDistances(ev),
    ...(clubName ? { clubName } : {}),
    ...(clubAcpCode ? { clubAcpCode } : {}),
    event: ev,
  };
}

function normalizeExternalEvent(
  ev: ExternalEvent,
  clubNameByAcpCode: ReadonlyMap<string, string>
): ExternalDirectoryEvent {
  const distancesKm = [
    ...new Set(
      ev.distancesKm.map((km) => Math.round(km)).filter((km) => km > 0)
    ),
  ].sort((a, b) => a - b);

  return {
    source: 'external',
    key: `event-ext-${ev.slug}`,
    slug: ev.slug,
    seasonYear: ev.seasonYear,
    name: ev.name,
    type: ev.type,
    dateStart: ev.dateStart,
    dateEnd: ev.dateEnd ?? ev.dateStart,
    distancesKm,
    ...(ev.startPlace ? { startPlace: ev.startPlace } : {}),
    ...(ev.elevationM !== undefined ? { elevationM: ev.elevationM } : {}),
    clubName: clubNameByAcpCode.get(ev.clubAcpCode) ?? `ACP ${ev.clubAcpCode}`,
    clubAcpCode: ev.clubAcpCode,
    status: ev.status,
    ...(ev.announcementUrl ? { announcementUrl: ev.announcementUrl } : {}),
    ...(ev.resultsUrl ? { resultsUrl: ev.resultsUrl } : {}),
  };
}

/**
 * Lists Belarusian ACP clubs sorted strictly ascending by `acpCode`, hydrating Brevly
 * `PublicClub.code` via cached `getClub` calls and deduplicating by `acpCode` (Brevly wins).
 */
export async function listDirectoryClubs(
  params?: { locale?: BrevlyLocale; seasonYear?: number; now?: Date },
  config?: DirectoryRuntimeConfig
): Promise<DirectoryResult<DirectoryClub[]>> {
  const now = params?.now ?? new Date();
  const minskTodayIso = getMinskIsoDate(now);
  const { clubs: externalClubDefs, events: externalEventDefs } =
    resolveExternalSources(config);
  const client = createBrevlyClient(config);

  const listResult = await client.listClubs(
    params?.locale !== undefined ? { locale: params.locale } : undefined
  );

  const externalSummaries = buildExternalClubSummaries(
    externalClubDefs,
    externalEventDefs,
    minskTodayIso,
    params?.seasonYear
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
    .map(({ summary, detailResult }) => {
      const acpCode =
        detailResult.status === 'ok'
          ? detailResult.data.club.code?.trim() || undefined
          : undefined;
      const matchedExternal = acpCode
        ? externalClubByAcpCode.get(acpCode)
        : undefined;
      return {
        source: 'brevly',
        ...(acpCode ? { acpCode } : {}),
        name: summary.name,
        ...(matchedExternal?.city ? { city: matchedExternal.city } : {}),
        eventsCount: summary.eventsCount,
        ...(summary.nextStartDate
          ? { nextStartDate: summary.nextStartDate }
          : {}),
        club: summary,
      };
    });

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
  },
  config?: DirectoryRuntimeConfig
): Promise<DirectoryResult<DirectoryEvent[]>> {
  const now = params?.now ?? new Date();
  const minskTodayIso = getMinskIsoDate(now);
  const { clubs: externalClubDefs, events: externalEventDefs } =
    resolveExternalSources(config);
  const client = createBrevlyClient(config);

  const listResult = await client.listEvents({
    ...(params?.activeOnly ? { activeOnly: true } : {}),
    ...(params?.locale !== undefined ? { locale: params.locale } : {}),
  });

  const clubNameByAcpCode = new Map<string, string>();
  for (const club of externalClubDefs) {
    clubNameByAcpCode.set(club.acpCode, club.name);
  }

  const brevlyAvailable = listResult.status === 'ok';
  const brevlyEvents = brevlyAvailable
    ? listResult.data.map(normalizeBrevlyEvent)
    : [];

  for (const ev of brevlyEvents) {
    if (ev.clubAcpCode && ev.clubName) {
      clubNameByAcpCode.set(ev.clubAcpCode, ev.clubName);
    }
  }

  const filteredExternal = externalEventDefs.filter((ev) => {
    if (params?.seasonYear !== undefined && ev.seasonYear !== params.seasonYear)
      return false;
    if (params?.activeOnly && !isExternalEventActive(ev, minskTodayIso)) {
      return false;
    }
    return true;
  });

  if (brevlyAvailable && filteredExternal.length > 0) {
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

  const externalEvents = filteredExternal.map((ev) =>
    normalizeExternalEvent(ev, clubNameByAcpCode)
  );

  return {
    data: [...brevlyEvents, ...externalEvents].sort(compareDirectoryEvents),
    brevlyAvailable,
    reason: listResult.status === 'unavailable' ? listResult.reason : undefined,
  };
}

/**
 * Returns combined regional headline counts across Brevly and external directory data.
 * Degrades cleanly to external-only counts on a cold Brevly outage.
 */
export async function getDirectorySeasonStats(
  params?: { locale?: BrevlyLocale; now?: Date },
  config?: DirectoryRuntimeConfig
): Promise<DirectoryResult<DirectorySeasonStats>> {
  const now = params?.now ?? new Date();
  const minskTodayIso = getMinskIsoDate(now);
  const { events: externalEventDefs } = resolveExternalSources(config);
  const client = createBrevlyClient(config);

  const [regionResult, clubsResult] = await Promise.all([
    client.getRegion(
      params?.locale !== undefined ? { locale: params.locale } : undefined
    ),
    listDirectoryClubs({ locale: params?.locale, now }, config),
  ]);

  const brevlyAvailable =
    regionResult.status === 'ok' && clubsResult.brevlyAvailable;

  const seasonYear =
    regionResult.status === 'ok' && regionResult.data.seasonYear > 0
      ? regionResult.data.seasonYear
      : getDefaultSeasonYear(now);

  const seasonExternalEvents = externalEventDefs.filter(
    (ev) => ev.type !== 'cycling' && ev.seasonYear === seasonYear
  );
  const externalActiveCount = seasonExternalEvents.filter((ev) =>
    isExternalEventActive(ev, minskTodayIso)
  ).length;
  const externalUpcomingCount = seasonExternalEvents.filter((ev) =>
    isExternalEventUpcoming(ev, minskTodayIso)
  ).length;

  const brevlyActiveCount =
    regionResult.status === 'ok' ? regionResult.data.activeEventsCount : 0;
  const brevlyUpcomingCount =
    regionResult.status === 'ok' ? regionResult.data.upcomingEventsCount : 0;

  return {
    data: {
      seasonYear,
      activeEventsCount: brevlyActiveCount + externalActiveCount,
      upcomingEventsCount: brevlyUpcomingCount + externalUpcomingCount,
      clubsCount: clubsResult.data.length,
    },
    brevlyAvailable,
    reason:
      regionResult.status === 'unavailable'
        ? regionResult.reason
        : clubsResult.reason,
  };
}

function isUtcWeekendDay(utcDay: number): boolean {
  return utcDay === 0 || utcDay === 6;
}

function isDirectoryWeekendEvent(ev: DirectoryEvent): boolean {
  if (!ev.dateStart) return false;
  const start = parseIsoDateUtc(ev.dateStart);
  if (!start) return false;
  if (ev.type !== 'fest') {
    return isUtcWeekendDay(start.getUTCDay());
  }
  const end = ev.dateEnd ? parseIsoDateUtc(ev.dateEnd) : start;
  if (!end || end.getTime() < start.getTime()) {
    return isUtcWeekendDay(start.getUTCDay());
  }
  const spanDays = Math.min(
    7,
    Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1
  );
  const startDay = start.getUTCDay();
  for (let i = 0; i < spanDays; i++) {
    if (isUtcWeekendDay((startDay + i) % 7)) return true;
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
  t: (key: string) => string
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

function resolveResultsSubLabel(t: (key: string) => string): string {
  const translated = t('calendar.row.results');
  return translated === 'calendar.row.results' ? 'Results' : translated;
}

/**
 * Resolves row/tile status pill, sublabel, link behavior, and href across Brevly and external events.
 * External active/upcoming rides intentionally omit any `StatusChip` (`status: undefined`).
 */
export function resolveDirectoryEventPresentation(
  ev: DirectoryEvent,
  now: Date,
  lang: BrevlyLocale,
  t: (key: string) => string,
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
      ? new Intl.RelativeTimeFormat(LOCALE_TAGS[lang], {
          numeric: 'auto',
        }).format(
          Math.round((startDate.getTime() - todayUtc) / MS_PER_DAY),
          'day'
        )
      : t('calendar.row.happening_now');

  return {
    subLabel,
    actionKind: ev.announcementUrl ? 'external' : 'none',
    ...(ev.announcementUrl ? { href: ev.announcementUrl } : {}),
  };
}
