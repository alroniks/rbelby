import type { BrevlyLocale } from '../../lib/brevly';
import type { DirectoryClub } from '../../lib/directory/types';

export const INTL_LOCALE: Record<BrevlyLocale, string> = {
  ru: 'ru-RU',
  be: 'be-BY',
  en: 'en-US',
};

export const CLUB_SORT_OPTIONS = ['acp', 'name', 'events', 'next'] as const;
export type ClubsDirectorySort = (typeof CLUB_SORT_OPTIONS)[number];

export interface ClubsDirectoryFilters {
  q?: string;
  city?: string;
  sort: ClubsDirectorySort;
}

const VALID_CLUB_SORTS = new Set<string>(CLUB_SORT_OPTIONS);
const MAX_CLUB_QUERY_LENGTH = 80;

const CITY_ALIAS_GROUPS: ReadonlyArray<
  readonly [key: string, aliases: readonly string[]]
> = [
  ['minsk', ['minsk', 'минск', 'мінск']],
  ['gomel', ['gomel', 'homel', 'гомель']],
  ['hrodna', ['hrodna', 'grodno', 'гродно', 'гродна', 'гародня']],
  ['brest', ['brest', 'брест', 'брэст', 'берасце']],
  ['viciebsk', ['viciebsk', 'vitebsk', 'vitsebsk', 'витебск', 'віцебск']],
  ['mahiliou', ['mahiliou', 'mogilev', 'могилев', 'магілеў']],
  ['polotsk', ['polotsk', 'polatsk', 'полоцк', 'полацк']],
];

const CANONICAL_CITY_ALIASES = new Map<string, readonly string[]>(
  CITY_ALIAS_GROUPS
);

/** Formats an ACP club code with its uppercase region prefix when not already prefixed. */
export function formatAcpCode(
  code: string | undefined,
  regionCode: string
): string | undefined {
  const trimmed = code?.trim();
  if (!trimmed) return undefined;
  if (/^[a-z]{2}/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return `${regionCode.trim().toUpperCase()}${trimmed}`;
}

/** Parses an ISO date (`YYYY-MM-DD`) or timestamp into a UTC Date, returning undefined if invalid. */
export function parseUtcDate(isoOrDate: string | undefined): Date | undefined {
  const value = isoOrDate?.trim();
  if (!value) return undefined;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`)
    : new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

/** Extracts UTC ISO founding date and year from a club's `createdAt` timestamp. */
export function extractFoundingInfo(createdAt: string | undefined): {
  isoDate?: string;
  year?: number;
} {
  const parsed = parseUtcDate(createdAt);
  if (!parsed) return {};
  return {
    year: parsed.getUTCFullYear(),
    isoDate: parsed.toISOString().slice(0, 10),
  };
}

/** Formats a short month + day string in UTC for the given locale without trailing dots. */
export function formatShortDate(
  isoOrDate: string | undefined,
  lang: BrevlyLocale
): string | undefined {
  const parsed = parseUtcDate(isoOrDate);
  if (!parsed) return undefined;
  return new Intl.DateTimeFormat(INTL_LOCALE[lang], {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
    .format(parsed)
    .replace(/\./g, '');
}

/** Formats a short uppercase date badge (e.g. "APR 17") for club cards. */
export function formatShortDateBadge(
  isoOrDate: string | undefined,
  lang: BrevlyLocale
): string | undefined {
  return formatShortDate(isoOrDate, lang)?.toUpperCase();
}

/** Extracts 2-letter uppercase initials for a club monogram badge. */
export function getClubInitials(name: string): string {
  const [first, second] = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!first) return 'RB';
  if (!second) {
    return [...first].slice(0, 2).join('').toUpperCase();
  }
  const firstChar = [...first][0] ?? '';
  const secondChar = [...second][0] ?? '';
  return `${firstChar}${secondChar}`.toUpperCase();
}

/** Formats an integer count using locale grouping separators. */
export function formatClubCount(count: number, lang: BrevlyLocale): string {
  return new Intl.NumberFormat(INTL_LOCALE[lang]).format(count);
}

/** Formats a club's season kilometres concisely (`61K`, `12.5K`, or `850`). */
export function formatCompactClubKm(km: number, lang: BrevlyLocale): string {
  if (km < 1000) {
    return String(Math.round(km));
  }
  const roundedTenths = Math.round((km / 1000) * 10) / 10;
  if (Number.isInteger(roundedTenths)) {
    return `${roundedTenths}K`;
  }
  const fixed = roundedTenths.toFixed(1);
  return lang === 'en' ? `${fixed}K` : `${fixed.replace('.', ',')}K`;
}

/** Folds text for case- and `ё`-insensitive matching across RU/BE/EN queries. */
export function foldClubSearchText(value: string): string {
  return value.normalize('NFC').toLowerCase().replace(/ё/g, 'е');
}

/** Maps a city string or alias (RU/BE/EN) to its canonical key or folded form. */
export function normalizeCityKey(city: string | undefined): string {
  const trimmed = city?.trim();
  if (!trimmed) return '';
  const folded = foldClubSearchText(trimmed);
  for (const [key, aliases] of CITY_ALIAS_GROUPS) {
    if (aliases.includes(folded)) {
      return key;
    }
  }
  return folded;
}

/** Resolves a localized city label for known Belarusian cities, preserving unknown names. */
export function formatClubCity(
  city: string | undefined,
  t: (key: string) => string
): string | undefined {
  const trimmed = city?.trim();
  if (!trimmed) return undefined;
  const key = normalizeCityKey(trimmed);
  if (CANONICAL_CITY_ALIASES.has(key)) {
    const i18nKey = `clubs.city.${key}`;
    const translated = t(i18nKey);
    return translated === i18nKey ? trimmed : translated;
  }
  return trimmed;
}

/** Builds a folded search haystack covering club name, trilingual city aliases, and ACP codes. */
export function buildClubSearchHaystack(
  club: DirectoryClub,
  t: (key: string) => string
): string {
  const parts: string[] = [foldClubSearchText(club.name)];
  const trimmedCity = club.city?.trim();
  if (trimmedCity) {
    const localizedCity = formatClubCity(trimmedCity, t);
    const cityKey = normalizeCityKey(trimmedCity);
    const aliases = CANONICAL_CITY_ALIASES.get(cityKey) ?? [];
    parts.push(foldClubSearchText(trimmedCity));
    if (localizedCity) {
      parts.push(foldClubSearchText(localizedCity));
    }
    for (const alias of aliases) {
      parts.push(foldClubSearchText(alias));
    }
  }
  const acpCode = club.acpCode?.trim();
  if (acpCode) {
    const foldedCode = foldClubSearchText(acpCode);
    parts.push(
      foldedCode,
      `acp ${foldedCode}`,
      `acp${foldedCode}`,
      `by${foldedCode}`
    );
  }
  return parts.join(' ');
}

/** Parses `/clubs` URL query parameters into validated filter and sort state. */
export function parseClubsDirectoryFilters(
  searchParams: URLSearchParams
): ClubsDirectoryFilters {
  const rawQ = searchParams.get('q')?.trim().replace(/\s+/g, ' ') ?? '';
  const q = rawQ ? rawQ.slice(0, MAX_CLUB_QUERY_LENGTH).trimEnd() : undefined;
  const cityKey = normalizeCityKey(searchParams.get('city') ?? undefined);
  const rawSort = searchParams.get('sort')?.trim().toLowerCase() ?? '';
  const sort = VALID_CLUB_SORTS.has(rawSort)
    ? (rawSort as ClubsDirectorySort)
    : 'acp';

  return {
    ...(q ? { q } : {}),
    ...(cityKey ? { city: cityKey } : {}),
    sort,
  };
}

/** Builds a `/clubs` link preserving active filters while omitting default/empty parameters. */
export function buildClubsHref(
  basePath: string,
  filters: Partial<ClubsDirectoryFilters>
): string {
  const params = new URLSearchParams();
  const q = filters.q?.trim();
  const city = normalizeCityKey(filters.city);
  const sort =
    filters.sort && filters.sort !== 'acp' ? filters.sort : undefined;
  if (q) params.set('q', q);
  if (city) params.set('city', city);
  if (sort) params.set('sort', sort);
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

/** Aggregates unique city filter chips sorted by club count descending, then first appearance. */
export function extractCityChipOptions(
  clubs: readonly DirectoryClub[],
  t: (key: string) => string
): Array<{ key: string; label: string; count: number }> {
  const buckets = new Map<
    string,
    { key: string; label: string; count: number; firstIndex: number }
  >();

  clubs.forEach((club, index) => {
    const key = normalizeCityKey(club.city);
    if (!key) return;
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
      return;
    }
    buckets.set(key, {
      key,
      label: formatClubCity(club.city, t) ?? club.city!.trim(),
      count: 1,
      firstIndex: index,
    });
  });

  return [...buckets.values()]
    .sort((a, b) => b.count - a.count || a.firstIndex - b.firstIndex)
    .map(({ key, label, count }) => ({ key, label, count }));
}

/** Computes live `/clubs` PageHeader event and distinct-city totals with city fallback. */
export function computeClubsHeaderStats(
  clubs: readonly DirectoryClub[],
  fallbackCitiesCount: number
): { eventsCount: number; citiesCount: number } {
  const eventsCount = clubs.reduce((sum, club) => sum + club.eventsCount, 0);
  const distinctCities = new Set<string>();
  for (const club of clubs) {
    const key = normalizeCityKey(club.city);
    if (key) {
      distinctCities.add(key);
    }
  }
  const citiesCount =
    clubs.length === 0
      ? 0
      : distinctCities.size > 0
        ? distinctCities.size
        : fallbackCitiesCount;
  return { eventsCount, citiesCount };
}

/** Evaluates whether a club satisfies the active city chip and search tokens. */
export function clubMatchesDirectoryFilters(
  club: DirectoryClub,
  filters: Pick<ClubsDirectoryFilters, 'q' | 'city'>,
  t: (key: string) => string
): boolean {
  if (filters.city) {
    if (normalizeCityKey(club.city) !== filters.city) {
      return false;
    }
  }
  const query = filters.q?.trim();
  if (query) {
    const haystack = buildClubSearchHaystack(club, t);
    const tokens = foldClubSearchText(query).split(/\s+/).filter(Boolean);
    return tokens.every((token) => haystack.includes(token));
  }
  return true;
}

function compareByAcpThenName(
  a: DirectoryClub,
  b: DirectoryClub,
  lang: BrevlyLocale
): number {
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
  return a.name.localeCompare(b.name, INTL_LOCALE[lang]);
}

/** Returns a newly sorted copy of `clubs` using the selected directory sort key. */
export function sortDirectoryClubs(
  clubs: readonly DirectoryClub[],
  sort: ClubsDirectorySort,
  lang: BrevlyLocale
): DirectoryClub[] {
  return [...clubs].sort((a, b) => {
    if (sort === 'name') {
      const nameOrder = a.name.localeCompare(b.name, INTL_LOCALE[lang]);
      if (nameOrder !== 0) return nameOrder;
      return compareByAcpThenName(a, b, lang);
    }
    if (sort === 'events') {
      const eventsOrder = b.eventsCount - a.eventsCount;
      if (eventsOrder !== 0) return eventsOrder;
      return compareByAcpThenName(a, b, lang);
    }
    if (sort === 'next') {
      if (a.nextStartDate && b.nextStartDate) {
        const nextOrder = a.nextStartDate.localeCompare(b.nextStartDate);
        if (nextOrder !== 0) return nextOrder;
      } else if (a.nextStartDate) {
        return -1;
      } else if (b.nextStartDate) {
        return 1;
      }
      return compareByAcpThenName(a, b, lang);
    }
    return compareByAcpThenName(a, b, lang);
  });
}
