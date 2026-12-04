import { z } from 'astro/zod';
import { parseIsoDateUtc } from '../../components/common/event-helpers';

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
});

export const externalEventSchema = z
  .strictObject({
    slug: z.string().trim().regex(EVENT_SLUG_RE, {
      message: 'slug must contain lowercase ASCII letters, digits, or hyphens.',
    }),
    seasonYear: z.number().int().min(2026).max(2100),
    clubAcpCode: z.string().trim().regex(ACP_CODE_RE, {
      message: 'clubAcpCode must be a 6-digit ACP club number.',
    }),
    name: z.string().trim().min(1),
    type: z.enum(['brevet', 'fleche', 'fest', 'cycling']),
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
  })
  .superRefine((val, ctx) => {
    if (val.dateEnd && val.dateEnd < val.dateStart) {
      ctx.addIssue({
        code: 'custom',
        message: 'dateEnd must not precede dateStart.',
        path: ['dateEnd'],
      });
    }
  });

export type ExternalClub = z.infer<typeof externalClubSchema>;
export type ExternalEvent = z.infer<typeof externalEventSchema>;

export const externalClubEntrySchema = externalClubSchema.extend({
  id: z.string(),
});

export const externalEventEntrySchema = externalEventSchema.safeExtend({
  id: z.string(),
});

export type ExternalClubEntry = z.infer<typeof externalClubEntrySchema>;
export type ExternalEventEntry = z.infer<typeof externalEventEntrySchema>;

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

/** Parser for Astro's `file()` loader on `rbelby/data/external-clubs.json`. */
export function parseExternalClubsFile(text: string): ExternalClubEntry[] {
  const clubs = parseExternalClubsArray(JSON.parse(text));
  return clubs.map((club) => ({
    ...club,
    id: club.acpCode,
  }));
}

/** Parser for Astro's `file()` loader on `rbelby/data/external-events.json`. */
export function parseExternalEventsFile(text: string): ExternalEventEntry[] {
  const events = parseExternalEventsArray(JSON.parse(text));
  return events.map((ev) => ({
    ...ev,
    id: ev.slug,
  }));
}
