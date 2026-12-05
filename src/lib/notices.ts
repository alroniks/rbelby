export const NOTICE_LINK_PATTERN = /\[([^\][]+)\]\(([^()\s]+)\)/;
export const NOTICE_STORAGE_PREFIX = 'rbel-notice-dismissed:';

export type SiteNoticeKind = 'announcement' | 'alert';

export interface SiteNoticeItem {
  id: string;
  kind: SiteNoticeKind;
  startsAt: string;
  endsAt?: string;
  dismissible: boolean;
  text: string;
}

export interface ParsedNotice {
  before: string;
  link?: { label: string; href: string };
  after: string;
}

/** Returns the localStorage key used to remember dismissal of a specific notice ID. */
export function getNoticeStorageKey(id: string): string {
  return `${NOTICE_STORAGE_PREFIX}${id}`;
}

/** Parses at most one inline `[label](href)` markdown link from a notice string. */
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

/**
 * Selects the single active notice for `todayIso` (`YYYY-MM-DD` in `Europe/Minsk`).
 * Among entries whose `startsAt <= todayIso`, the latest `startsAt` (and later array
 * position on ties) wins; if that winning notice has `endsAt < todayIso`, nothing shows.
 */
export function selectActiveSiteNotice<
  T extends Pick<SiteNoticeItem, 'startsAt' | 'endsAt'>,
>(notices: ReadonlyArray<T>, todayIso: string): T | undefined {
  let best: T | undefined;
  for (const item of notices) {
    if (item.startsAt > todayIso) continue;
    if (!best || item.startsAt >= best.startsAt) {
      best = item;
    }
  }
  if (!best) return undefined;
  if (best.endsAt !== undefined && todayIso > best.endsAt) {
    return undefined;
  }
  return best;
}

/**
 * Keeps only the currently active notice (if any) and future-dated scheduled notices
 * so superseded or expired entries are omitted from rendered HTML.
 */
export function filterCandidateSiteNotices<
  T extends Pick<SiteNoticeItem, 'id' | 'startsAt' | 'endsAt'>,
>(notices: ReadonlyArray<T>, serverTodayIso: string): T[] {
  const active = selectActiveSiteNotice(notices, serverTodayIso);
  return notices.filter(
    (item) => item.id === active?.id || item.startsAt > serverTodayIso
  );
}
