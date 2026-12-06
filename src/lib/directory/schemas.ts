import { z } from 'astro/zod';
import { parseIsoDateUtc } from '../format';

export const ACP_CODE_RE = /^\d{6}$/;
export const EVENT_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const httpUrlSchema = z
  .url()
  .refine((v) => v.startsWith('https://') || v.startsWith('http://'), {
    message: 'URL must start with https:// or http://.',
  });

const isoDateSchema = z
  .string()
  .trim()
  .refine((v) => ISO_DATE_RE.test(v) && parseIsoDateUtc(v) !== undefined, {
    message: 'Date must be a valid YYYY-MM-DD calendar date.',
  });

export const externalClubSchema = z.strictObject({
  acpCode: z.string().trim().regex(ACP_CODE_RE, {
    message: 'acpCode must be a 6-digit ACP club number (e.g. "520002").',
  }),
  name: z.string().trim().min(1),
  city: z.string().trim().min(1).optional(),
  ridersCount: z.number().int().nonnegative().optional(),
  seasonKm: z.number().int().nonnegative().optional(),
  externalUrl: httpUrlSchema.optional(),
  syncEvents: z.boolean().optional(),
});

export const externalEventSchema = z
  .strictObject({
    slug: z.string().trim().regex(EVENT_SLUG_RE, {
      message: 'slug must contain lowercase ASCII letters, digits, or hyphens.',
    }),
    seasonYear: z.number().int().min(2000).max(2100),
    clubAcpCode: z
      .string()
      .trim()
      .regex(ACP_CODE_RE, {
        message: 'clubAcpCode must be a 6-digit ACP club number.',
      })
      .optional(),
    organizer: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1),
    nameEn: z.string().trim().min(1).optional(),
    type: z.enum(['brevet', 'fleche', 'fest', 'cycling']),
    acpSanctioned: z.boolean().optional(),
    dateStart: isoDateSchema,
    dateEnd: isoDateSchema.optional(),
    distancesKm: z.array(z.number().nonnegative()).min(1),
    startPlace: z.string().trim().min(1).optional(),
    elevationM: z.number().int().min(0).optional(),
    status: z
      .enum(['scheduled', 'cancelled', 'postponed'])
      .default('scheduled'),
    announcementUrl: httpUrlSchema.optional(),
    resultsUrl: httpUrlSchema.optional(),
    trackUrl: httpUrlSchema.optional(),
  })
  .superRefine((val, ctx) => {
    if (val.dateEnd && val.dateEnd < val.dateStart) {
      ctx.addIssue({
        code: 'custom',
        message: 'dateEnd must not precede dateStart.',
        path: ['dateEnd'],
      });
    }
    if (val.type !== 'cycling' && !val.clubAcpCode) {
      ctx.addIssue({
        code: 'custom',
        message: 'clubAcpCode is required for brevet, fleche, and fest events.',
        path: ['clubAcpCode'],
      });
    }
  });

export type ExternalClub = z.infer<typeof externalClubSchema>;
export type ExternalEvent = z.infer<typeof externalEventSchema>;

export interface EmDashEntryLike {
  id?: string;
  slug?: string | null;
  data: Record<string, unknown>;
}

function optionalTrimmedString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function optionalInt(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'number') return Number.isFinite(value) ? value : value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : value;
  }
  return value;
}

function optionalBoolean(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (value === 0 || value === '0' || value === 'false') return false;
  if (value === 1 || value === '1' || value === 'true') return true;
  return value;
}

function normalizeDistances(value: unknown): unknown {
  const items = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value
          .split(/[,/]+/)
          .map((part) => part.trim())
          .filter(Boolean)
      : undefined;
  if (!items) return value;
  return items.map((item) =>
    typeof item === 'string' ? Number(item.trim()) : item
  );
}

/** Parses and validates an array of external clubs, enforcing unique `acpCode` values. */
export function parseExternalClubsArray(raw: unknown): ExternalClub[] {
  const clubs = z.array(externalClubSchema).parse(raw);
  const seen = new Set<string>();
  for (const club of clubs) {
    if (seen.has(club.acpCode)) {
      throw new Error(`Duplicate external club acpCode "${club.acpCode}".`);
    }
    seen.add(club.acpCode);
  }
  return clubs;
}

/** Parses and validates an array of external events, enforcing unique `slug` values. */
export function parseExternalEventsArray(raw: unknown): ExternalEvent[] {
  const events = z.array(externalEventSchema).parse(raw);
  const seen = new Set<string>();
  for (const ev of events) {
    if (seen.has(ev.slug)) {
      throw new Error(`Duplicate external event slug "${ev.slug}".`);
    }
    seen.add(ev.slug);
  }
  return events;
}

/**
 * Normalizes published EmDash `external_clubs` entries into validated `ExternalClub`
 * records, logging and skipping malformed or duplicate rows instead of throwing.
 */
export function parseEmDashExternalClubs(
  entries: readonly EmDashEntryLike[]
): ExternalClub[] {
  const clubs: ExternalClub[] = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    const data = entry.data ?? {};
    const raw = {
      acpCode:
        optionalTrimmedString(data.acp_code ?? data.acpCode) ??
        data.acp_code ??
        data.acpCode,
      name: optionalTrimmedString(data.name) ?? data.name,
      city: optionalTrimmedString(data.city),
      ridersCount: optionalInt(data.riders_count ?? data.ridersCount),
      seasonKm: optionalInt(data.season_km ?? data.seasonKm),
      externalUrl: optionalTrimmedString(data.external_url ?? data.externalUrl),
      syncEvents: optionalBoolean(data.sync_events ?? data.syncEvents),
    };

    const parsed = externalClubSchema.safeParse(raw);
    if (!parsed.success) {
      console.warn(
        `[directory] Skipping invalid EmDash external club entry "${entry.slug ?? entry.id ?? 'unknown'}": ${parsed.error.issues[0]?.message ?? 'validation failed'}`
      );
      continue;
    }

    if (seen.has(parsed.data.acpCode)) {
      console.warn(
        `[directory] Skipping duplicate EmDash external club acpCode "${parsed.data.acpCode}".`
      );
      continue;
    }

    seen.add(parsed.data.acpCode);
    clubs.push(parsed.data);
  }

  return clubs;
}

/**
 * Normalizes published EmDash `external_events` entries into validated `ExternalEvent`
 * records, logging and skipping malformed or duplicate rows instead of throwing.
 */
export function parseEmDashExternalEvents(
  entries: readonly EmDashEntryLike[]
): ExternalEvent[] {
  const events: ExternalEvent[] = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    const data = entry.data ?? {};
    const slug =
      optionalTrimmedString(data.slug) ??
      optionalTrimmedString(entry.slug) ??
      optionalTrimmedString(entry.id);

    const rawClubCode = data.club_acp_code ?? data.clubAcpCode;
    const clubAcpCode =
      rawClubCode === undefined || rawClubCode === null || rawClubCode === ''
        ? undefined
        : (optionalTrimmedString(rawClubCode) ?? rawClubCode);

    const raw = {
      slug,
      seasonYear: optionalInt(data.season_year ?? data.seasonYear),
      clubAcpCode,
      organizer: optionalTrimmedString(data.organizer),
      name: optionalTrimmedString(data.name) ?? data.name,
      nameEn: optionalTrimmedString(data.name_en ?? data.nameEn),
      type: optionalTrimmedString(data.type) ?? data.type,
      acpSanctioned: optionalBoolean(data.acp_sanctioned ?? data.acpSanctioned),
      dateStart:
        optionalTrimmedString(data.date_start ?? data.dateStart) ??
        data.date_start ??
        data.dateStart,
      dateEnd: optionalTrimmedString(data.date_end ?? data.dateEnd),
      distancesKm: normalizeDistances(data.distances_km ?? data.distancesKm),
      startPlace: optionalTrimmedString(data.start_place ?? data.startPlace),
      elevationM: optionalInt(data.elevation_m ?? data.elevationM),
      status:
        optionalTrimmedString(data.event_status ?? data.status) ?? 'scheduled',
      announcementUrl: optionalTrimmedString(
        data.announcement_url ?? data.announcementUrl
      ),
      resultsUrl: optionalTrimmedString(data.results_url ?? data.resultsUrl),
      trackUrl: optionalTrimmedString(data.track_url ?? data.trackUrl),
    };

    const parsed = externalEventSchema.safeParse(raw);
    if (!parsed.success) {
      console.warn(
        `[directory] Skipping invalid EmDash external event entry "${slug ?? entry.id ?? 'unknown'}": ${parsed.error.issues[0]?.message ?? 'validation failed'}`
      );
      continue;
    }

    if (seen.has(parsed.data.slug)) {
      console.warn(
        `[directory] Skipping duplicate EmDash external event slug "${parsed.data.slug}".`
      );
      continue;
    }

    seen.add(parsed.data.slug);
    events.push(parsed.data);
  }

  return events;
}
