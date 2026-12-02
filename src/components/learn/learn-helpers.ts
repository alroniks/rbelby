export type LearnLocale = 'ru' | 'be' | 'en';

export type LearnIcon =
  'compass' | 'scroll-text' | 'award' | 'life-buoy' | 'heart';

export const OG_LOCALE: Record<LearnLocale, string> = {
  ru: 'ru_RU',
  be: 'be_BY',
  en: 'en_US',
};

export interface LearnEntryLike {
  id: string;
  data: {
    order: number;
    title: string;
    description: string;
    summary?: string;
    icon: LearnIcon;
  };
}

export interface ResolvedLearnPage<
  T extends { id: string; data: { order: number } },
> {
  slug: string;
  locale: LearnLocale;
  entry: T;
}

export function parseLearnEntryId(id: string): {
  locale: LearnLocale;
  slug: string;
} {
  const clean = id.replace(/\\/g, '/').replace(/\.md$/i, '');
  if (clean.startsWith('be/')) {
    return { locale: 'be', slug: clean.slice(3) };
  }
  if (clean.startsWith('en/')) {
    return { locale: 'en', slug: clean.slice(3) };
  }
  return { locale: 'ru', slug: clean };
}

export function resolveLearnPages<
  T extends { id: string; data: { order: number } },
>(entries: T[], lang: LearnLocale): Array<ResolvedLearnPage<T>> {
  const bySlug = new Map<string, Partial<Record<LearnLocale, T>>>();

  for (const entry of entries) {
    const { locale, slug } = parseLearnEntryId(entry.id);
    const group = bySlug.get(slug) ?? {};
    group[locale] = entry;
    bySlug.set(slug, group);
  }

  const resolved: Array<ResolvedLearnPage<T>> = [];
  for (const [slug, group] of bySlug.entries()) {
    const entry = group[lang] ?? group.ru;
    if (!entry) continue;
    const resolvedLocale: LearnLocale = group[lang] ? lang : 'ru';
    resolved.push({ slug, locale: resolvedLocale, entry });
  }

  resolved.sort(
    (a, b) =>
      a.entry.data.order - b.entry.data.order || a.slug.localeCompare(b.slug)
  );
  return resolved;
}

export function resolveLearnPage<
  T extends { id: string; data: { order: number } },
>(
  entries: T[],
  lang: LearnLocale,
  slug: string
): ResolvedLearnPage<T> | undefined {
  return resolveLearnPages(entries, lang).find((item) => item.slug === slug);
}

export function getMoreInLearn<
  T extends { id: string; data: { order: number } },
>(
  pages: Array<ResolvedLearnPage<T>>,
  currentSlug: string,
  limit = 3
): Array<ResolvedLearnPage<T>> {
  return pages.filter((page) => page.slug !== currentSlug).slice(0, limit);
}

export function buildLearnAlternates(
  canonicalPath: string,
  origin: string,
  translatePath: (path: string, l?: string) => string
): Array<{ hreflang: string; href: string }> {
  return [
    {
      hreflang: 'ru',
      href: new URL(translatePath(canonicalPath, 'ru'), origin).href,
    },
    {
      hreflang: 'be',
      href: new URL(translatePath(canonicalPath, 'be'), origin).href,
    },
    {
      hreflang: 'en',
      href: new URL(translatePath(canonicalPath, 'en'), origin).href,
    },
    {
      hreflang: 'x-default',
      href: new URL(translatePath(canonicalPath, 'ru'), origin).href,
    },
  ];
}

export function escapeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
