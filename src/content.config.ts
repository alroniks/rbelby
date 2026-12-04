import {
  defineCollection,
  getCollection,
  getEntry,
  type CollectionEntry,
} from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';
import {
  externalClubEntrySchema,
  externalEventEntrySchema,
  parseExternalClubsFile,
  parseExternalEventsFile,
  type ExternalClub,
  type ExternalEvent,
} from './lib/directory/schemas';

const authors = defineCollection({
  loader: file('./rbelby/data/authors.json'),
  schema: z.object({
    id: z.string().catch('unknown'),
    name: z.string().catch('Unnamed Author'),
    email: z.string().optional().catch(undefined),
  }),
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
  previewMode: z.boolean(),
  noticeEnabled: z.boolean(),
  signInEnabled: z.boolean().default(false),
  email: z.email(),
  chat: z.url(),
  channel: z.url(),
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
  aboutLink: z.strictObject({
    label: z.string().trim().min(1),
    href: z.string().trim().min(1),
  }),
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

const clubsInNumbersTileIconSchema = z.enum(['user-plus', 'sparkles', 'award']);

const siteClubsInNumbersSchema = z.strictObject({
  statsYear: z.number().int().min(2020).max(2100),
  ridersCount: z.string().trim().min(1),
  citiesCountFallback: z.number().int().nonnegative(),
  kilometres: z.strictObject({
    title: z.string().trim().min(1),
    subtitle: z.string().trim().min(1),
    clubs: z
      .array(
        z.strictObject({
          name: z.string().trim().min(1),
          km: z.number().nonnegative(),
          kmLabel: z.string().trim().min(1),
        })
      )
      .min(1),
  }),
  tiles: z
    .array(
      z.strictObject({
        icon: clubsInNumbersTileIconSchema,
        value: z.string().trim().min(1),
        label: z.string().trim().min(1),
      })
    )
    .length(3),
});

const whyPeopleRideIconSchema = z.enum(['flag', 'trophy', 'users']);
const whyPeopleRideProofIconSchema = z.enum([
  'award',
  'users',
  'route',
  'shield',
]);
const proofSpreadBandKeySchema = z.enum(['200', '300', '400', '600', '1000+']);
const howItWorksIconSchema = z.enum(['calendar', 'send', 'map-pin', 'award']);

const siteHomeSchema = z.strictObject({
  seasonLabel: z.string().trim().min(1),
  seasonState: z.string().trim().min(1).optional(),
  seasonNote: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1),
  lead: z.string().trim().min(1),
  primaryLabel: z.string().trim().min(1),
  primaryHref: siteHrefSchema,
  secondaryLabel: z.string().trim().min(1),
  secondaryHref: siteHrefSchema,
  ctaTitle: z.string().trim().min(1),
  ctaDescription: z.string().trim().min(1),
  ctaLabel: z.string().trim().min(1),
  ctaHref: siteHrefSchema,
});

const siteWhyPeopleRideProofSchema = z.strictObject({
  eyebrow: z.string().trim().min(1),
  heroValue: z.string().trim().min(1),
  heroUnit: z.string().trim().min(1),
  heroContext: z.string().trim().min(1),
  tiles: z
    .array(
      z.strictObject({
        value: z.string().trim().min(1),
        label: z.string().trim().min(1),
        icon: whyPeopleRideProofIconSchema,
      })
    )
    .length(4),
  spread: z.strictObject({
    bands: z
      .array(
        z.strictObject({
          band: proofSpreadBandKeySchema,
          label: z.string().trim().min(1),
          count: z.number().int().nonnegative(),
        })
      )
      .min(1),
    summary: z.string().trim().min(1),
  }),
});

const siteWhyPeopleRideSchema = z.strictObject({
  eyebrow: z.string().trim().min(1),
  title: z.string().trim().min(1),
  lead: z.string().trim().min(1),
  reasons: z
    .array(
      z.strictObject({
        icon: whyPeopleRideIconSchema,
        title: z.string().trim().min(1),
        description: z.string().trim().min(1),
      })
    )
    .min(1),
  proof: siteWhyPeopleRideProofSchema,
});

const siteHowItWorksSchema = z.strictObject({
  eyebrow: z.string().trim().min(1),
  title: z.string().trim().min(1),
  lead: z.string().trim().min(1),
  steps: z
    .array(
      z.strictObject({
        icon: howItWorksIconSchema,
        title: z.string().trim().min(1),
        description: z.string().trim().min(1),
      })
    )
    .min(1),
});

const siteEventRulesSchema = z.strictObject({
  title: z.string().trim().min(1),
  items: z.array(z.string().trim().min(1)).min(1),
  fullRulesLabel: z.string().trim().min(1),
  fullRulesHref: siteHrefSchema,
});

const siteFlagshipSlideSchema = z
  .strictObject({
    badge: z.string().trim().min(1),
    location: z.string().trim().min(1).optional(),
    title: z.string().trim().min(1),
    meta: z.string().trim().min(1),
    lead: z.string().trim().min(1),
    primaryLabel: z.string().trim().min(1),
    primaryHref: siteHrefSchema,
    secondaryLabel: z.string().trim().min(1).optional(),
    secondaryHref: siteHrefSchema.optional(),
    shortLabel: z.string().trim().min(1).optional(),
    image: siteHrefSchema.optional(),
  })
  .superRefine((slide, ctx) => {
    const hasSecondaryLabel = slide.secondaryLabel !== undefined;
    const hasSecondaryHref = slide.secondaryHref !== undefined;
    if (hasSecondaryLabel !== hasSecondaryHref) {
      ctx.addIssue({
        code: 'custom',
        message:
          'secondaryLabel and secondaryHref must both be provided or both omitted.',
      });
    }
  });

const siteFlagshipsSchema = z.strictObject({
  slides: z.array(siteFlagshipSlideSchema),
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

const siteClubsInNumbers = defineCollection({
  loader: glob({
    pattern: '*/clubs-in-numbers.json',
    base: './rbelby/site',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: siteClubsInNumbersSchema,
});

const siteHome = defineCollection({
  loader: glob({
    pattern: '*/home.json',
    base: './rbelby/site',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: siteHomeSchema,
});

const siteWhyPeopleRide = defineCollection({
  loader: glob({
    pattern: '*/why-people-ride.json',
    base: './rbelby/site',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: siteWhyPeopleRideSchema,
});

const siteHowItWorks = defineCollection({
  loader: glob({
    pattern: '*/how-it-works.json',
    base: './rbelby/site',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: siteHowItWorksSchema,
});

const siteEventRules = defineCollection({
  loader: glob({
    pattern: '*/event-rules.json',
    base: './rbelby/site',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: siteEventRulesSchema,
});

const siteFlagships = defineCollection({
  loader: glob({
    pattern: '*/flagships.json',
    base: './rbelby/site',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: siteFlagshipsSchema,
});

export type SiteLinks = z.infer<typeof siteLinksSchema>;
export type SiteShell = z.infer<typeof siteShellSchema>;
export type SiteLinkItem = z.infer<typeof siteLinkItemSchema>;
export type ClubsWhyJoinIcon = z.infer<typeof clubsWhyJoinIconSchema>;
export type SiteClubsWhyJoinReason = z.infer<
  typeof siteClubsWhyJoinReasonSchema
>;
export type SiteClubsWhyJoin = z.infer<typeof siteClubsWhyJoinSchema>;
export type ClubsInNumbersTileIcon = z.infer<
  typeof clubsInNumbersTileIconSchema
>;
export type SiteClubsInNumbers = z.infer<typeof siteClubsInNumbersSchema>;
export type WhyPeopleRideIcon = z.infer<typeof whyPeopleRideIconSchema>;
export type WhyPeopleRideProofIcon = z.infer<
  typeof whyPeopleRideProofIconSchema
>;
export type ProofSpreadBandKey = z.infer<typeof proofSpreadBandKeySchema>;
export type SiteWhyPeopleRideProof = z.infer<
  typeof siteWhyPeopleRideProofSchema
>;
export type HowItWorksIcon = z.infer<typeof howItWorksIconSchema>;
export type SiteHome = z.infer<typeof siteHomeSchema>;
export type SiteWhyPeopleRide = z.infer<typeof siteWhyPeopleRideSchema>;
export type SiteHowItWorks = z.infer<typeof siteHowItWorksSchema>;
export type SiteEventRules = z.infer<typeof siteEventRulesSchema>;
export type SiteFlagshipSlide = z.infer<typeof siteFlagshipSlideSchema>;
export type SiteFlagships = z.infer<typeof siteFlagshipsSchema>;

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

export async function getSiteClubsInNumbers(
  lang: 'ru' | 'be' | 'en'
): Promise<SiteClubsInNumbers> {
  const entry =
    (await getEntry('siteClubsInNumbers', lang)) ??
    (await getEntry('siteClubsInNumbers', 'ru'));
  if (!entry) {
    throw new Error(
      'Missing rbelby/site/ru/clubs-in-numbers.json entry in siteClubsInNumbers.'
    );
  }
  return entry.data;
}

export async function getSiteHome(lang: 'ru' | 'be' | 'en'): Promise<SiteHome> {
  const entry =
    (await getEntry('siteHome', lang)) ?? (await getEntry('siteHome', 'ru'));
  if (!entry) {
    throw new Error('Missing rbelby/site/ru/home.json entry in siteHome.');
  }
  return entry.data;
}

export async function getSiteWhyPeopleRide(
  lang: 'ru' | 'be' | 'en'
): Promise<SiteWhyPeopleRide> {
  const entry =
    (await getEntry('siteWhyPeopleRide', lang)) ??
    (await getEntry('siteWhyPeopleRide', 'ru'));
  if (!entry) {
    throw new Error(
      'Missing rbelby/site/ru/why-people-ride.json entry in siteWhyPeopleRide.'
    );
  }
  return entry.data;
}

export async function getSiteHowItWorks(
  lang: 'ru' | 'be' | 'en'
): Promise<SiteHowItWorks> {
  const entry =
    (await getEntry('siteHowItWorks', lang)) ??
    (await getEntry('siteHowItWorks', 'ru'));
  if (!entry) {
    throw new Error(
      'Missing rbelby/site/ru/how-it-works.json entry in siteHowItWorks.'
    );
  }
  return entry.data;
}

export async function getSiteEventRules(
  lang: 'ru' | 'be' | 'en'
): Promise<SiteEventRules> {
  const entry =
    (await getEntry('siteEventRules', lang)) ??
    (await getEntry('siteEventRules', 'ru'));
  if (!entry) {
    throw new Error(
      'Missing rbelby/site/ru/event-rules.json entry in siteEventRules.'
    );
  }
  return entry.data;
}

export async function getSiteFlagships(
  lang: 'ru' | 'be' | 'en'
): Promise<SiteFlagships> {
  const entry =
    (await getEntry('siteFlagships', lang)) ??
    (await getEntry('siteFlagships', 'ru'));
  if (!entry) {
    throw new Error(
      'Missing rbelby/site/ru/flagships.json entry in siteFlagships.'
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

import {
  resolveLearnPage,
  resolveLearnPages,
  type LearnLocale,
} from './components/learn/learn-helpers';

const learnIconSchema = z.enum([
  'compass',
  'scroll-text',
  'award',
  'life-buoy',
  'heart',
]);

const learnSchema = z.strictObject({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  summary: z.string().trim().min(1).optional(),
  order: z.number().int().min(1),
  icon: learnIconSchema,
});

const siteLearnSchema = z.strictObject({
  lead: z.string().trim().min(1),
  ctaTitle: z.string().trim().min(1),
  ctaDescription: z.string().trim().min(1),
  ctaLabel: z.string().trim().min(1),
  ctaHref: siteHrefSchema,
});

const learn = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './rbelby/learn',
    generateId: ({ entry }) => entry.replace(/\\/g, '/').replace(/\.md$/i, ''),
  }),
  schema: learnSchema,
});

const siteLearn = defineCollection({
  loader: glob({
    pattern: '*/learn.json',
    base: './rbelby/site',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: siteLearnSchema,
});

export type LearnIcon = z.infer<typeof learnIconSchema>;
export type LearnFrontmatter = z.infer<typeof learnSchema>;
export type SiteLearn = z.infer<typeof siteLearnSchema>;
export type LearnEntry = CollectionEntry<'learn'>;
export type ResolvedLearnEntry = {
  slug: string;
  locale: LearnLocale;
  entry: LearnEntry;
};

export async function getSiteLearn(lang: LearnLocale): Promise<SiteLearn> {
  const entry =
    (await getEntry('siteLearn', lang)) ?? (await getEntry('siteLearn', 'ru'));
  if (!entry) {
    throw new Error('Missing rbelby/site/ru/learn.json entry in siteLearn.');
  }
  return entry.data;
}

export async function getLearnPages(
  lang: LearnLocale
): Promise<ResolvedLearnEntry[]> {
  const entries = await getCollection('learn');
  return resolveLearnPages(entries, lang);
}

export async function getLearnPage(
  lang: LearnLocale,
  slug: string
): Promise<ResolvedLearnEntry | undefined> {
  const entries = await getCollection('learn');
  return resolveLearnPage(entries, lang, slug);
}

const externalClubs = defineCollection({
  loader: file('./rbelby/data/external-clubs.json', {
    parser: parseExternalClubsFile,
  }),
  schema: externalClubEntrySchema,
});

const externalEvents = defineCollection({
  loader: file('./rbelby/data/external-events.json', {
    parser: parseExternalEventsFile,
  }),
  schema: externalEventEntrySchema,
});

export async function getExternalClubs(): Promise<ExternalClub[]> {
  const entries = await getCollection('externalClubs');
  return entries.map(({ data }) => {
    const { id: _id, ...club } = data;
    return club;
  });
}

export async function getExternalEvents(): Promise<ExternalEvent[]> {
  const entries = await getCollection('externalEvents');
  return entries.map(({ data }) => {
    const { id: _id, ...ev } = data;
    return ev;
  });
}

export type { ExternalClub, ExternalEvent };

export const collections = {
  authors,
  externalClubs,
  externalEvents,
  learn,
  siteLinks,
  siteShell,
  siteClubsWhyJoin,
  siteClubsInNumbers,
  siteHome,
  siteWhyPeopleRide,
  siteHowItWorks,
  siteEventRules,
  siteFlagships,
  siteLearn,
};
