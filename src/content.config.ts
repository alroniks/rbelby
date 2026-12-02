import { defineCollection, getEntry } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';

const seoSchema = z.object({
  seoTitle: z.string().optional().catch(undefined),
  seoDescription: z.string().optional().catch(undefined),
  ogImage: z.string().optional().catch(undefined),
});

const events = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './rbelby/events' }),
  schema: z
    .object({
      name: z.string().catch('Unnamed Event'),
      date: z.coerce.date().catch(() => new Date(0)),
      distance: z.number().catch(0),
      type: z.string().optional().catch(undefined),
      club: z.string().optional().catch(undefined),
      startLocation: z.string().optional().catch(undefined),
      organizer: z.string().optional().catch(undefined),
      routeId: z.string().optional().catch(undefined),
    })
    .extend(seoSchema.shape),
});

const routes = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './rbelby/routes' }),
  schema: z
    .object({
      name: z.string().catch('Unnamed Route'),
      distance: z.number().catch(0),
      startLocation: z.string().optional().catch(undefined),
      endLocation: z.string().optional().catch(undefined),
      type: z.string().optional().catch(undefined),
      club: z.string().optional().catch(undefined),
    })
    .extend(seoSchema.shape),
});

const clubs = defineCollection({
  loader: file('./rbelby/data/clubs.json'),
  schema: z.object({
    id: z.string().catch('unknown'),
    name: z.string().catch('Unnamed Club'),
    description: z.string().optional().catch(undefined),
    createdAt: z.string().optional().catch(undefined),
    updatedAt: z.string().optional().catch(undefined),
    city: z.string().optional().catch(undefined),
    site: z.string().optional().catch(undefined),
    email: z.string().optional().catch(undefined),
  }),
});

const authors = defineCollection({
  loader: file('./rbelby/data/authors.json'),
  schema: z.object({
    id: z.string().catch('unknown'),
    name: z.string().catch('Unnamed Author'),
    email: z.string().optional().catch(undefined),
  }),
});

const riders = defineCollection({
  loader: file('./rbelby/data/riders.json'),
  schema: z.object({
    id: z.string().catch('unknown'),
    name: z.string().catch('Unknown Rider'),
    clubId: z.string().optional().catch(undefined),
    city: z.string().optional().catch(undefined),
  }),
});

const journal = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './rbelby/journal' }),
  schema: z
    .object({
      title: z.string().catch('Untitled Post'),
      date: z.coerce.date().catch(() => new Date(0)),
      author: z.string().optional().catch(undefined),
      tags: z.array(z.string()).optional().catch(undefined),
    })
    .extend(seoSchema.shape),
});

const NOTICE_LINK_PATTERN = /\[([^\][]+)\]\(([^()\s]+)\)/;

const siteHrefSchema = z
  .string()
  .trim()
  .min(1)
  .refine(
    (v) =>
      v.startsWith('/') ||
      v.startsWith('https://') ||
      v.startsWith('http://') ||
      v.startsWith('mailto:'),
    {
      message: 'Link href must start with /, http(s)://, or mailto:.',
    }
  );

const siteLinkItemSchema = z.union([
  z.strictObject({
    label: z.string().trim().min(1),
    href: siteHrefSchema,
  }),
  z.strictObject({
    label: z.string().trim().min(1),
    soon: z.literal(true),
  }),
]);

const noticeSchema = z.string().superRefine((val, ctx) => {
  if (/<[a-z!/]/i.test(val)) {
    ctx.addIssue({
      code: 'custom',
      message: 'Notice must not contain raw HTML.',
    });
    return;
  }

  const globalPattern = new RegExp(NOTICE_LINK_PATTERN, 'g');
  const matches = [...val.matchAll(globalPattern)];
  if (matches.length > 1) {
    ctx.addIssue({
      code: 'custom',
      message: 'Notice may contain at most one [label](href) link.',
    });
    return;
  }

  const stripped = val.replace(globalPattern, '');
  if (/[[\]]/.test(stripped)) {
    ctx.addIssue({
      code: 'custom',
      message: 'Notice contains malformed markdown link syntax.',
    });
    return;
  }

  if (matches[0]) {
    const href = matches[0][2];
    if (!siteHrefSchema.safeParse(href).success) {
      ctx.addIssue({
        code: 'custom',
        message: 'Notice link href must start with /, http(s)://, or mailto:.',
      });
    }
  }
});

const siteLinksSchema = z.strictObject({
  noticeEnabled: z.boolean(),
  email: z.email(),
  chat: z.url(),
  tribute: z.url(),
  socials: z.strictObject({
    telegram: z.url(),
    instagram: z.url(),
    strava: z.url(),
  }),
});

const siteShellSchema = z.strictObject({
  notice: noticeSchema,
  mission: z.string().trim().min(1),
  rideTitle: z.string().trim().min(1),
  rideLinks: z.array(siteLinkItemSchema).min(1),
  learnTitle: z.string().trim().min(1),
  learnLinks: z.array(siteLinkItemSchema).min(1),
  aboutTitle: z.string().trim().min(1),
  aboutLinks: z.array(siteLinkItemSchema).min(1),
});

const clubsWhyJoinIconSchema = z.enum([
  'users',
  'map',
  'calendar-check',
  'compass',
  'shield-check',
  'award',
  'flag',
  'heart',
]);

const siteClubsWhyJoinReasonSchema = z.strictObject({
  icon: clubsWhyJoinIconSchema,
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
});

const siteClubsWhyJoinSchema = z.strictObject({
  eyebrow: z.string().trim().min(1),
  title: z.string().trim().min(1),
  note: z.string().trim().min(1),
  reasons: z.array(siteClubsWhyJoinReasonSchema).min(1),
});

// Use glob() (not file()) for single-object JSON files in rbelby/site/:
// file() splits top-level object keys into separate entries and swallows parse errors.
const siteLinks = defineCollection({
  loader: glob({ pattern: 'links.json', base: './rbelby/site' }),
  schema: siteLinksSchema,
});

const siteShell = defineCollection({
  loader: glob({
    pattern: '*/shell.json',
    base: './rbelby/site',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: siteShellSchema,
});

const siteClubsWhyJoin = defineCollection({
  loader: glob({
    pattern: '*/clubs-why-join.json',
    base: './rbelby/site',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: siteClubsWhyJoinSchema,
});

export type SiteLinks = z.infer<typeof siteLinksSchema>;
export type SiteShell = z.infer<typeof siteShellSchema>;
export type SiteLinkItem = z.infer<typeof siteLinkItemSchema>;
export type ClubsWhyJoinIcon = z.infer<typeof clubsWhyJoinIconSchema>;
export type SiteClubsWhyJoinReason = z.infer<
  typeof siteClubsWhyJoinReasonSchema
>;
export type SiteClubsWhyJoin = z.infer<typeof siteClubsWhyJoinSchema>;

export async function getSiteLinks(): Promise<SiteLinks> {
  const entry = await getEntry('siteLinks', 'links');
  if (!entry) {
    throw new Error('Missing rbelby/site/links.json entry in siteLinks.');
  }
  return entry.data;
}

export async function getSiteShell(
  lang: 'ru' | 'be' | 'en'
): Promise<SiteShell> {
  const entry =
    (await getEntry('siteShell', lang)) ?? (await getEntry('siteShell', 'ru'));
  if (!entry) {
    throw new Error('Missing rbelby/site/ru/shell.json entry in siteShell.');
  }
  return entry.data;
}

export async function getSiteClubsWhyJoin(
  lang: 'ru' | 'be' | 'en'
): Promise<SiteClubsWhyJoin> {
  const entry =
    (await getEntry('siteClubsWhyJoin', lang)) ??
    (await getEntry('siteClubsWhyJoin', 'ru'));
  if (!entry) {
    throw new Error(
      'Missing rbelby/site/ru/clubs-why-join.json entry in siteClubsWhyJoin.'
    );
  }
  return entry.data;
}

export interface ResolvedSiteLink {
  href: string;
  target?: '_blank';
  rel?: 'noopener noreferrer';
}

export function resolveSiteHref(
  href: string,
  translatePath: (path: string) => string
): ResolvedSiteLink {
  if (href.startsWith('http://') || href.startsWith('https://')) {
    return { href, target: '_blank', rel: 'noopener noreferrer' };
  }
  if (href.startsWith('mailto:')) {
    return { href };
  }
  const splitIndex = href.search(/[?#]/);
  const pathname = splitIndex === -1 ? href : href.slice(0, splitIndex);
  const suffix = splitIndex === -1 ? '' : href.slice(splitIndex);
  return {
    href: translatePath(pathname || '/') + suffix,
  };
}

export interface ParsedNotice {
  before: string;
  link?: { label: string; href: string };
  after: string;
}

export function parseNoticeText(notice: string): ParsedNotice {
  const match = NOTICE_LINK_PATTERN.exec(notice);
  if (!match || match.index === undefined) {
    return { before: notice, after: '' };
  }
  return {
    before: notice.slice(0, match.index),
    link: { label: match[1], href: match[2] },
    after: notice.slice(match.index + match[0].length),
  };
}

export function hashNoticeText(canonicalText: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonicalText.length; i++) {
    hash ^= canonicalText.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `rbel-notice-dismissed:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export const collections = {
  events,
  routes,
  clubs,
  authors,
  journal,
  riders,
  siteLinks,
  siteShell,
  siteClubsWhyJoin,
};
