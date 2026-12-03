import type { DirectoryClub, DirectoryEvent } from '../../lib/directory/types';
import { getEventStartPlace } from '../common/event-helpers';
import type { LearnIcon, LearnLocale } from '../learn/learn-helpers';

export type SearchTab = 'all' | 'events' | 'clubs' | 'guide';

export const ALL_GROUP_LIMIT = 5;
export const MAX_QUERY_LENGTH = 120;
export const DEFAULT_EXCERPT_LENGTH = 140;

const VALID_TABS = new Set<SearchTab>(['all', 'events', 'clubs', 'guide']);

const EVENT_TYPE_ALIASES: Record<DirectoryEvent['type'], readonly string[]> = {
  brevet: [
    'brevet',
    'brevets',
    'brm',
    'бревет',
    'бреветы',
    'брэвет',
    'брэветы',
    'брм',
  ],
  fleche: ['fleche', 'флеш', 'флэш'],
  fest: [
    'fest',
    'fests',
    'фест',
    'фесты',
    'фэст',
    'фэсты',
    'permanent',
    'permanents',
    'перманент',
    'перманенты',
  ],
};

// Trilingual Belarusian town/place synonym groups so localized chips and queries
// match fixture and live entries across RU, BE, and EN names.
const TOWN_ALIAS_GROUPS: ReadonlyArray<readonly string[]> = [
  ['minsk', 'минск', 'мінск', 'минская', 'мінская'],
  ['brest', 'брест', 'брэст', 'берасце', 'брестская', 'брэсцкая'],
  ['hrodna', 'grodno', 'гродно', 'гродна', 'гародня'],
  ['homel', 'gomel', 'гомель'],
  ['vitebsk', 'vitsebsk', 'витебск', 'віцебск'],
  ['mahiliou', 'mogilev', 'могилев', 'магілеў'],
  ['polotsk', 'polatsk', 'полоцк', 'полацк'],
  ['naliboki', 'налибоки', 'налібокі'],
  ['lida', 'лида', 'ліда'],
  ['pinsk', 'пинск', 'пінск'],
  ['babruisk', 'bobruisk', 'бобруйск', 'бабруйск'],
  ['baranovichi', 'baranavichy', 'барановичи', 'баранавічы'],
];

const DISTANCE_UNIT_TOKENS = new Set(['km', 'км']);
const PURE_DIGITS_RE = /^\d+$/;
const DISTANCE_TOKEN_RE = /^(\d+)(?:km|км)$/;

export interface SearchableGuideEntryData {
  title: string;
  description: string;
  summary?: string;
  order: number;
  icon: LearnIcon;
}

export interface SearchableGuideItem {
  slug: string;
  locale: LearnLocale;
  entry: {
    id: string;
    body?: string;
    data: SearchableGuideEntryData;
  };
}

export interface MatchedGuide<
  T extends SearchableGuideItem = SearchableGuideItem,
> {
  item: T;
  excerpt: string;
}

export interface SiteSearchResults<
  TGuide extends SearchableGuideItem = SearchableGuideItem,
> {
  query: string;
  tab: SearchTab;
  tokens: string[];
  events: DirectoryEvent[];
  clubs: DirectoryClub[];
  guide: Array<MatchedGuide<TGuide>>;
  eventsTotal: number;
  clubsTotal: number;
  guideTotal: number;
  totalCount: number;
  displayedEvents: DirectoryEvent[];
  displayedClubs: DirectoryClub[];
  displayedGuide: Array<MatchedGuide<TGuide>>;
}

function foldSearchText(value: string): string {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/è/g, 'e');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function expandTownAliases(values: Array<string | undefined>): string[] {
  const expanded: string[] = [];
  for (const raw of values) {
    if (!raw) continue;
    const folded = foldSearchText(raw);
    expanded.push(folded);
    for (const group of TOWN_ALIAS_GROUPS) {
      if (group.some((alias) => folded.includes(alias))) {
        expanded.push(...group);
      }
    }
  }
  return expanded;
}

function textMatchesToken(foldedText: string, token: string): boolean {
  if (!foldedText || !token) return false;
  if (PURE_DIGITS_RE.test(token)) {
    const pattern = new RegExp(`(?<!\\d)${escapeRegExp(token)}(?!\\d)`);
    return pattern.test(foldedText);
  }
  return foldedText.includes(token);
}

/** Parses `?tab=` query parameter into a valid `SearchTab`, defaulting to `'all'`. */
export function parseSearchTab(raw: string | null | undefined): SearchTab {
  const normalized = raw?.trim().toLowerCase() ?? '';
  if (VALID_TABS.has(normalized as SearchTab)) {
    return normalized as SearchTab;
  }
  return 'all';
}

/** Trims, collapses internal whitespace, and caps a search query at 120 characters. */
export function normalizeQuery(raw: string | null | undefined): string {
  if (!raw) return '';
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';
  const codePoints = Array.from(collapsed);
  if (codePoints.length <= MAX_QUERY_LENGTH) {
    return collapsed;
  }
  return codePoints.slice(0, MAX_QUERY_LENGTH).join('').trimEnd();
}

/** Splits a normalized query into unique lowercase Unicode tokens. */
export function tokenizeQuery(query: string): string[] {
  const normalized = normalizeQuery(query);
  if (!normalized) return [];
  const seen = new Set<string>();
  for (const part of foldSearchText(normalized).split(' ')) {
    if (part) seen.add(part);
  }
  return [...seen];
}

/** Strips frontmatter, headings, links, tables, directives, and emphasis from Markdown. */
export function stripMarkdown(markdown: string): string {
  if (!markdown) return '';
  let text = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  text = text.replace(/^\s*:::[a-z-]*\s*$/gim, ' ');
  text = text.replace(/^\s*```[^\n]*$/gm, ' ');
  text = text.replace(
    /^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/gm,
    ' '
  );
  text = text.replace(/^\s*#{1,6}\s+/gm, '');
  text = text.replace(/^\s*>\s?/gm, '');
  text = text.replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, '');
  text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1');
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  text = text.replace(/`([^`]*)`/g, '$1');
  text = text.replace(/\*\*|__|~~/g, '');
  text = text.replace(/(^|\s)\*(?=\S)|(?<=\S)\*(?=\s|$|[.,!?;:])/g, '$1');
  text = text.replace(/(^|\s)_(?=\S)|(?<=\S)_(?=\s|$|[.,!?;:])/g, '$1');
  text = text.replace(/\|/g, ' ');
  return text.replace(/\s+/g, ' ').trim();
}

function truncateCleanly(text: string, maxLength: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  const slice = trimmed.slice(0, maxLength);
  const lastSpace = slice.lastIndexOf(' ');
  const cutoff =
    lastSpace >= Math.floor(maxLength * 0.55) ? lastSpace : maxLength;
  return `${slice
    .slice(0, cutoff)
    .replace(/[.,;:!?—–-]+$/, '')
    .trimEnd()}…`;
}

function findFirstTokenMatchInText(
  text: string,
  tokens: readonly string[]
): { index: number; length: number } | undefined {
  const folded = foldSearchText(text);
  let earliest: { index: number; length: number } | undefined;

  for (const token of tokens) {
    let matchIndex = -1;
    let matchLength = token.length;

    if (PURE_DIGITS_RE.test(token)) {
      const match = new RegExp(`(?<!\\d)${escapeRegExp(token)}(?!\\d)`).exec(
        folded
      );
      if (match) {
        matchIndex = match.index;
        matchLength = match[0].length;
      }
    } else {
      const distMatch = DISTANCE_TOKEN_RE.exec(token);
      if (distMatch) {
        const directIdx = folded.indexOf(token);
        if (directIdx !== -1) {
          matchIndex = directIdx;
        } else {
          const spaced = new RegExp(
            `(?<!\\d)${escapeRegExp(distMatch[1])}\\s*(?:km|км)`,
            'i'
          ).exec(folded);
          if (spaced) {
            matchIndex = spaced.index;
            matchLength = spaced[0].length;
          }
        }
      } else {
        matchIndex = folded.indexOf(token);
      }
    }

    if (matchIndex !== -1 && (!earliest || matchIndex < earliest.index)) {
      earliest = { index: matchIndex, length: matchLength };
    }
  }

  return earliest;
}

/**
 * Builds a ~140-char plain-text excerpt centered around the first body match,
 * falling back to the page description when no token appears in the body.
 */
export function buildGuideExcerpt(
  plainBody: string,
  tokens: readonly string[],
  fallbackDescription: string,
  maxLength = DEFAULT_EXCERPT_LENGTH
): string {
  const body = plainBody.trim();
  if (!body) {
    return truncateCleanly(fallbackDescription, maxLength);
  }

  const hit = findFirstTokenMatchInText(body, tokens);
  if (!hit) {
    return truncateCleanly(fallbackDescription, maxLength);
  }

  if (body.length <= maxLength) {
    return body;
  }

  const hitEnd = hit.index + hit.length;
  const hitCenter = Math.floor((hit.index + hitEnd) / 2);
  let start = Math.max(0, hitCenter - Math.floor(maxLength / 2));
  let end = Math.min(body.length, start + maxLength);

  if (end - start < maxLength) {
    start = Math.max(0, end - maxLength);
  }

  if (start > 0) {
    const nextSpace = body.indexOf(' ', start);
    if (nextSpace !== -1 && nextSpace < hit.index) {
      start = nextSpace + 1;
      end = Math.min(body.length, start + maxLength);
    }
  }

  if (end < body.length) {
    const prevSpace = body.lastIndexOf(' ', end);
    if (prevSpace > hitEnd && prevSpace > start) {
      end = prevSpace;
    }
  }

  let snippet = body.slice(start, end).trim();
  if (start > 0) {
    snippet = `…${snippet.replace(/^[.,;:!?—–-]+/, '').trimStart()}`;
  }
  if (end < body.length) {
    snippet = `${snippet.replace(/[.,;:!?—–-]+$/, '').trimEnd()}…`;
  }
  return snippet;
}

function eventMatchesToken(ev: DirectoryEvent, token: string): boolean {
  const place = getEventStartPlace(ev);
  const textFields = expandTownAliases([ev.name, ev.clubName, place]);
  if (textFields.some((field) => textMatchesToken(field, token))) {
    return true;
  }

  if (ev.distancesKm.length > 0 && DISTANCE_UNIT_TOKENS.has(token)) {
    return true;
  }

  const distMatch = DISTANCE_TOKEN_RE.exec(token);
  const numericDistance = distMatch
    ? distMatch[1]
    : PURE_DIGITS_RE.test(token)
      ? token
      : undefined;
  if (
    numericDistance &&
    ev.distancesKm.some((km) => String(km) === numericDistance)
  ) {
    return true;
  }

  const typeAliases = EVENT_TYPE_ALIASES[ev.type] ?? [];
  return typeAliases.some((alias) => alias.includes(token));
}

/** Matches directory events against all query tokens, preserving input order. */
export function matchDirectoryEvents(
  events: readonly DirectoryEvent[],
  tokens: readonly string[]
): DirectoryEvent[] {
  if (tokens.length === 0) return [];
  return events.filter((ev) =>
    tokens.every((token) => eventMatchesToken(ev, token))
  );
}

function clubMatchesToken(club: DirectoryClub, token: string): boolean {
  const city = club.source === 'external' ? club.city : undefined;
  const textFields = expandTownAliases([club.name, city]);
  if (textFields.some((field) => textMatchesToken(field, token))) {
    return true;
  }

  const code = club.acpCode?.trim();
  if (!code) return false;
  const foldedCode = foldSearchText(code);

  if (token === 'acp' || token === 'by') {
    return true;
  }
  if (token === `acp${foldedCode}` || token === `by${foldedCode}`) {
    return true;
  }
  if (PURE_DIGITS_RE.test(token)) {
    return (
      foldedCode === token ||
      (token.length >= 3 && foldedCode.startsWith(token))
    );
  }
  return (
    foldedCode.includes(token) ||
    `acp${foldedCode}`.includes(token) ||
    `by${foldedCode}`.includes(token)
  );
}

/** Matches directory clubs against all query tokens, preserving directory order. */
export function matchDirectoryClubs(
  clubs: readonly DirectoryClub[],
  tokens: readonly string[]
): DirectoryClub[] {
  if (tokens.length === 0) return [];
  return clubs.filter((club) =>
    tokens.every((token) => clubMatchesToken(club, token))
  );
}

function guideTextMatchesToken(foldedText: string, token: string): boolean {
  if (textMatchesToken(foldedText, token)) return true;
  const distMatch = DISTANCE_TOKEN_RE.exec(token);
  if (!distMatch) return false;
  return new RegExp(
    `(?<!\\d)${escapeRegExp(distMatch[1])}\\s*(?:km|км)`,
    'i'
  ).test(foldedText);
}

/** Matches localized Learn guide entries and generates plain-text context excerpts. */
export function matchGuideEntries<T extends SearchableGuideItem>(
  pages: readonly T[],
  tokens: readonly string[]
): Array<MatchedGuide<T>> {
  if (tokens.length === 0) return [];
  const matches: Array<MatchedGuide<T>> = [];

  for (const page of pages) {
    const plainBody = stripMarkdown(page.entry.body ?? '');
    const fields = [
      foldSearchText(page.slug),
      foldSearchText(page.entry.data.title),
      foldSearchText(page.entry.data.description),
      foldSearchText(page.entry.data.summary ?? ''),
      foldSearchText(plainBody),
    ];

    const matchedAll = tokens.every((token) =>
      fields.some((field) => guideTextMatchesToken(field, token))
    );
    if (!matchedAll) continue;

    matches.push({
      item: page,
      excerpt: buildGuideExcerpt(
        plainBody,
        tokens,
        page.entry.data.description
      ),
    });
  }

  return matches;
}

/** Executes unified search across events, clubs, and guide pages for the active tab. */
export function searchSite<TGuide extends SearchableGuideItem>(input: {
  query: string | null | undefined;
  tab?: string | null | undefined;
  events: readonly DirectoryEvent[];
  clubs: readonly DirectoryClub[];
  guide: readonly TGuide[];
}): SiteSearchResults<TGuide> {
  const query = normalizeQuery(input.query);
  const tab = parseSearchTab(input.tab);
  const tokens = tokenizeQuery(query);

  if (tokens.length === 0) {
    return {
      query,
      tab,
      tokens,
      events: [],
      clubs: [],
      guide: [],
      eventsTotal: 0,
      clubsTotal: 0,
      guideTotal: 0,
      totalCount: 0,
      displayedEvents: [],
      displayedClubs: [],
      displayedGuide: [],
    };
  }

  const events = matchDirectoryEvents(input.events, tokens);
  const clubs = matchDirectoryClubs(input.clubs, tokens);
  const guide = matchGuideEntries(input.guide, tokens);

  const eventsTotal = events.length;
  const clubsTotal = clubs.length;
  const guideTotal = guide.length;
  const totalCount = eventsTotal + clubsTotal + guideTotal;

  const displayedEvents =
    tab === 'all'
      ? events.slice(0, ALL_GROUP_LIMIT)
      : tab === 'events'
        ? events
        : [];
  const displayedClubs =
    tab === 'all'
      ? clubs.slice(0, ALL_GROUP_LIMIT)
      : tab === 'clubs'
        ? clubs
        : [];
  const displayedGuide =
    tab === 'all'
      ? guide.slice(0, ALL_GROUP_LIMIT)
      : tab === 'guide'
        ? guide
        : [];

  return {
    query,
    tab,
    tokens,
    events,
    clubs,
    guide,
    eventsTotal,
    clubsTotal,
    guideTotal,
    totalCount,
    displayedEvents,
    displayedClubs,
    displayedGuide,
  };
}

/** Builds a clean `/search` URL, omitting empty `q` and default `'all'` tab. */
export function buildSearchHref(
  baseSearchPath: string,
  params: { q?: string | null; tab?: SearchTab }
): string {
  const searchParams = new URLSearchParams();
  const normalized = normalizeQuery(params.q);
  if (normalized) {
    searchParams.set('q', normalized);
  }
  if (params.tab && params.tab !== 'all') {
    searchParams.set('tab', params.tab);
  }
  const qs = searchParams.toString();
  return qs ? `${baseSearchPath}?${qs}` : baseSearchPath;
}
