import { describe, expect, it } from 'vitest';
import {
  filterCandidateSiteNotices,
  getNoticeStorageKey,
  parseNoticeText,
  selectActiveSiteNotice,
  type SiteNoticeItem,
} from './notices';

const SAMPLE_NOTICES: SiteNoticeItem[] = [
  {
    id: 'season-open',
    kind: 'announcement',
    startsAt: '2026-12-01',
    dismissible: true,
    text: '2027 season is open.',
  },
  {
    id: 'may-transfer',
    kind: 'alert',
    startsAt: '2027-05-01',
    endsAt: '2027-05-10',
    dismissible: true,
    text: 'Workday moved. [May calendar](/calendar?month=2027-05)',
  },
  {
    id: 'summer-fest',
    kind: 'announcement',
    startsAt: '2027-06-01',
    dismissible: true,
    text: 'Summer fest started.',
  },
];

describe('notices', () => {
  it('parses plain text and inline markdown links and builds storage keys', () => {
    expect(getNoticeStorageKey('may-transfer')).toBe(
      'rbel-notice-dismissed:may-transfer'
    );
    expect(parseNoticeText('Simple announcement')).toEqual({
      before: 'Simple announcement',
      after: '',
    });
    expect(parseNoticeText('See [calendar](/calendar) now.')).toEqual({
      before: 'See ',
      link: { label: 'calendar', href: '/calendar' },
      after: ' now.',
    });
  });

  it('selects active notice by schedule and expires without resurrecting older open-ended notices', () => {
    expect(
      selectActiveSiteNotice(SAMPLE_NOTICES, '2026-11-30')
    ).toBeUndefined();
    expect(selectActiveSiteNotice(SAMPLE_NOTICES, '2026-12-01')?.id).toBe(
      'season-open'
    );
    expect(selectActiveSiteNotice(SAMPLE_NOTICES, '2027-04-30')?.id).toBe(
      'season-open'
    );
    expect(selectActiveSiteNotice(SAMPLE_NOTICES, '2027-05-01')?.id).toBe(
      'may-transfer'
    );
    expect(selectActiveSiteNotice(SAMPLE_NOTICES, '2027-05-10')?.id).toBe(
      'may-transfer'
    );
    expect(
      selectActiveSiteNotice(SAMPLE_NOTICES, '2027-05-11')
    ).toBeUndefined();
    expect(selectActiveSiteNotice(SAMPLE_NOTICES, '2027-06-01')?.id).toBe(
      'summer-fest'
    );
  });

  it('prefers the later array item when two notices share the same startsAt date', () => {
    const tied: SiteNoticeItem[] = [
      {
        id: 'first',
        kind: 'announcement',
        startsAt: '2027-04-01',
        dismissible: true,
        text: 'First',
      },
      {
        id: 'second',
        kind: 'alert',
        startsAt: '2027-04-01',
        dismissible: false,
        text: 'Second',
      },
    ];
    expect(selectActiveSiteNotice(tied, '2027-04-01')?.id).toBe('second');
  });

  it('filters out superseded past notices while keeping active and future candidates', () => {
    expect(
      filterCandidateSiteNotices(SAMPLE_NOTICES, '2027-05-05').map((n) => n.id)
    ).toEqual(['may-transfer', 'summer-fest']);
    expect(
      filterCandidateSiteNotices(SAMPLE_NOTICES, '2027-05-12').map((n) => n.id)
    ).toEqual(['summer-fest']);
  });
});
