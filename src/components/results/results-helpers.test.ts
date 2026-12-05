import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';
import {
  PublicFlecheTeamResultSchema,
  PublicResultEntrySchema,
  PublicRiderRideSchema,
  TrackSchema,
} from '../../lib/brevly';
import {
  FLECHE_MIN_DISTANCE_KM,
  FLECHE_MIN_FINISHED_RIDERS,
  RESULTS_PAGE_SIZE,
  analyzeFlecheTeam,
  buildControlCheckInSteps,
  buildResultsPageHref,
  computeFlecheStats,
  computeResultsStats,
  computeRiderCareerStats,
  computeSeasonDistanceBreakdown,
  computeSuperRandonneurStatus,
  extractDistinctClubs,
  filterFlecheTeams,
  filterResultEntries,
  formatElapsedMinutes,
  formatMinskTime,
  formatSignedMargin,
  formatUnsignedDuration,
  getAcpSeasonForDate,
  getDistanceBand,
  getInitials,
  groupRidesByAcpSeason,
  normalizeResultStatus,
  paginateItems,
  parseOffsetMinutes,
  parseResultsFilters,
  parseRiderAward,
  resolveRideHistoricalImpact,
  sortFlecheTeamsAlphabetically,
  sortResultEntriesAlphabetically,
} from './results-helpers';

function makeEntry(
  overrides: Partial<{
    resultId: string;
    riderId: string;
    riderName: string;
    clubName: string;
    trackId: string;
    distanceKm: number;
    status: string;
    elapsedMinutes: number;
    homologationNumber: string;
    splits: Array<{
      sequence: number;
      controlName: string;
      distanceKm: number;
      checkedInAt?: string;
    }>;
  }>
) {
  return create(PublicResultEntrySchema, {
    resultId: '1',
    riderName: 'Alena M.',
    trackId: 'trk-200',
    distanceKm: 200,
    status: 'finished',
    splits: [],
    ...overrides,
  });
}

function makeRide(
  overrides: Partial<{
    eventId: string;
    eventName: string;
    date: string;
    distanceKm: number;
    elapsedMinutes: number;
    homologationNumber: string;
    resultId: string;
  }>
) {
  return create(PublicRiderRideSchema, {
    eventId: '4100000000001',
    eventName: 'Minsk 200',
    date: '2026-05-16',
    distanceKm: 200,
    ...overrides,
  });
}

describe('sortResultEntriesAlphabetically & sortFlecheTeamsAlphabetically', () => {
  it('sorts result entries strictly A–Z by riderName regardless of elapsedMinutes', () => {
    const zoyaFast = makeEntry({
      resultId: '10',
      riderName: 'Зоя Быстрая',
      elapsedMinutes: 420,
    });
    const artemSlow = makeEntry({
      resultId: '11',
      riderName: 'Артём Ветрогонов',
      elapsedMinutes: 790,
    });
    const daryaMid = makeEntry({
      resultId: '12',
      riderName: 'Дарья Луговецкая',
      elapsedMinutes: 590,
    });

    const sorted = sortResultEntriesAlphabetically(
      [zoyaFast, daryaMid, artemSlow],
      'ru'
    );
    expect(sorted.map((e) => e.riderName)).toEqual([
      'Артём Ветрогонов',
      'Дарья Луговецкая',
      'Зоя Быстрая',
    ]);
  });

  it('uses resultId as deterministic tie-breaker for identical rider names', () => {
    const second = makeEntry({ resultId: '200', riderName: 'Ivan K.' });
    const first = makeEntry({ resultId: '100', riderName: 'Ivan K.' });
    const sorted = sortResultEntriesAlphabetically([second, first], 'en');
    expect(sorted.map((e) => e.resultId)).toEqual(['100', '200']);
  });

  it('sorts Flèche teams strictly A–Z by teamName', () => {
    const teamB = create(PublicFlecheTeamResultSchema, {
      teamName: 'White Road',
      distanceKm: 410,
      status: 'finished',
      members: [],
    });
    const teamA = create(PublicFlecheTeamResultSchema, {
      teamName: 'Babrujsk Bears',
      distanceKm: 362,
      status: 'finished',
      members: [],
    });

    const sorted = sortFlecheTeamsAlphabetically([teamB, teamA], 'en');
    expect(sorted.map((t) => t.teamName)).toEqual([
      'Babrujsk Bears',
      'White Road',
    ]);
  });
});

describe('status normalization & formatting helpers', () => {
  it('normalizes known statuses and falls back safely for unknown values', () => {
    expect(normalizeResultStatus('FINISHED')).toBe('finished');
    expect(normalizeResultStatus(' otl ')).toBe('otl');
    expect(normalizeResultStatus('DNF')).toBe('dnf');
    expect(normalizeResultStatus('live')).toBe('live');
    expect(normalizeResultStatus('')).toBe('live');
    expect(normalizeResultStatus('unknown')).toBe('live');
  });

  it('formats elapsedMinutes as H:MM or em-dash when absent/non-positive', () => {
    expect(formatElapsedMinutes(542)).toBe('9:02');
    expect(formatElapsedMinutes(815)).toBe('13:35');
    expect(formatElapsedMinutes(60)).toBe('1:00');
    expect(formatElapsedMinutes(0)).toBe('—');
    expect(formatElapsedMinutes(-12)).toBe('—');
    expect(formatElapsedMinutes(undefined)).toBe('—');
  });

  it('formats ISO UTC timestamps in Europe/Minsk (+03:00), including midnight rollover', () => {
    expect(formatMinskTime('2026-09-12T04:00:00Z', 'en')).toBe('07:00');
    expect(formatMinskTime('2026-09-12T22:42:00Z', 'en')).toBe('01:42');
    expect(
      formatMinskTime('2026-09-12T22:42:00Z', 'en', { includeDate: true })
    ).toContain('01:42');
    expect(
      formatMinskTime('2026-09-12T22:42:00Z', 'en', { includeDate: true })
    ).toContain('Sep 13');
    expect(formatMinskTime(undefined, 'ru')).toBe('—');
    expect(formatMinskTime('not-a-date', 'ru')).toBe('—');
  });

  it('extracts up to 2 uppercase initials for Cyrillic and Latin names', () => {
    expect(getInitials('Артём Ветрогонов')).toBe('АВ');
    expect(getInitials('Ivan Klimchuk')).toBe('IK');
    expect(getInitials('Alena')).toBe('AL');
    expect(getInitials('   ')).toBe('?');
  });
});

describe('buildControlCheckInSteps', () => {
  const track = create(TrackSchema, {
    id: 'trk-200',
    name: 'Minsk 200',
    distanceKm: 200,
    controls: [
      {
        name: 'Минск (старт)',
        distanceKm: 0,
        openTimeOffset: '+00:00',
        closeTimeOffset: '+01:00',
      },
      {
        name: 'Логойск',
        distanceKm: 68,
        openTimeOffset: '+02:00',
        closeTimeOffset: '+04:32',
      },
      {
        name: 'Минск (финиш)',
        distanceKm: 200,
        openTimeOffset: '+05:53',
        closeTimeOffset: '+13:30',
      },
    ],
  });

  it('aligns partial live splits onto full track controls and flags the latest check-in', () => {
    const liveEntry = makeEntry({
      status: 'live',
      splits: [
        {
          sequence: 1,
          controlName: 'Минск (старт)',
          distanceKm: 0,
          checkedInAt: '2026-09-12T04:00:00Z',
        },
        {
          sequence: 2,
          controlName: 'Логойск',
          distanceKm: 68,
          checkedInAt: '2026-09-12T06:55:00Z',
        },
      ],
    });

    const steps = buildControlCheckInSteps(liveEntry, track);
    expect(steps).toHaveLength(3);
    expect(steps[0].isStart).toBe(true);
    expect(steps[0].isLatestChecked).toBe(false);
    expect(steps[1].checkedInAt).toBe('2026-09-12T06:55:00Z');
    expect(steps[1].isLatestChecked).toBe(true);
    expect(steps[2].isFinish).toBe(true);
    expect(steps[2].checkedInAt).toBeUndefined();
    expect(steps[2].closeTimeOffset).toBe('+13:30');
  });

  it('falls back cleanly to entry splits when track controls are unavailable', () => {
    const entry = makeEntry({
      status: 'finished',
      splits: [
        {
          sequence: 2,
          controlName: 'Finish',
          distanceKm: 200,
          checkedInAt: '2026-09-12T13:02:00Z',
        },
        {
          sequence: 1,
          controlName: 'Start',
          distanceKm: 0,
          checkedInAt: '2026-09-12T04:00:00Z',
        },
      ],
    });

    const steps = buildControlCheckInSteps(entry);
    expect(steps.map((s) => s.name)).toEqual(['Start', 'Finish']);
    expect(steps.every((s) => !s.isLatestChecked)).toBe(true);
  });

  it('keeps omitted intermediate track controls unchecked without duplicating later splits', () => {
    const entryWithGap = makeEntry({
      status: 'finished',
      splits: [
        {
          sequence: 1,
          controlName: 'Минск (старт)',
          distanceKm: 0,
          checkedInAt: '2026-09-12T04:00:00Z',
        },
        {
          sequence: 3,
          controlName: 'Минск (финиш)',
          distanceKm: 200,
          checkedInAt: '2026-09-12T13:02:00Z',
        },
      ],
    });

    const steps = buildControlCheckInSteps(entryWithGap, track);
    expect(steps).toHaveLength(3);
    expect(steps[0].checkedInAt).toBe('2026-09-12T04:00:00Z');
    expect(steps[1].checkedInAt).toBeUndefined();
    expect(steps[1].name).toBe('Логойск');
    expect(steps[1].distanceKm).toBe(68);
    expect(steps[2].checkedInAt).toBe('2026-09-12T13:02:00Z');
    expect(steps.filter((s) => Boolean(s.checkedInAt))).toHaveLength(2);
  });
});

describe('URL filters, stats, distinct clubs, and pagination', () => {
  const entries = [
    makeEntry({
      resultId: '1',
      riderName: 'Alena M.',
      clubName: 'Siabry',
      trackId: 'trk-200',
      status: 'live',
      homologationNumber: undefined,
    }),
    makeEntry({
      resultId: '2',
      riderName: 'Barys K.',
      clubName: 'Eight Cycling Club',
      trackId: 'trk-300',
      status: 'finished',
      homologationNumber: 'BY-2026-300-014',
    }),
    makeEntry({
      resultId: '3',
      riderName: 'Darya L.',
      clubName: 'Eight Cycling Club',
      trackId: 'trk-200',
      status: 'otl',
    }),
    makeEntry({
      resultId: '4',
      riderName: 'Maksim D.',
      clubName: 'Brest Randonneurs',
      trackId: 'trk-200',
      status: 'dnf',
    }),
  ];

  it('parses URL parameters with track validation and safe page defaults', () => {
    const params = new URLSearchParams(
      'track=trk-200&status=dnf_otl&club=Siabry&q=alena&page=2'
    );
    expect(parseResultsFilters(params, ['trk-200', 'trk-300'])).toEqual({
      track: 'trk-200',
      status: 'dnf_otl',
      club: 'Siabry',
      q: 'alena',
      page: 2,
    });

    const invalid = new URLSearchParams('track=unknown&status=nope&page=-5');
    expect(parseResultsFilters(invalid, ['trk-200'])).toEqual({
      status: 'all',
      page: 1,
    });
  });

  it('drops unknown track parameter when validTrackIds is non-empty and preserves all entries', () => {
    const filters = parseResultsFilters(
      new URLSearchParams('track=nonexistent'),
      ['trk-200', 'trk-300']
    );
    expect(filters.track).toBeUndefined();
    expect(filters).toEqual({ status: 'all', page: 1 });
    expect(
      filterResultEntries(entries, filters).map((e) => e.resultId)
    ).toEqual(['1', '2', '3', '4']);
  });

  it('computes stats and distinct clubs accurately', () => {
    expect(computeResultsStats(entries)).toEqual({
      started: 4,
      live: 1,
      finished: 1,
      dnf: 1,
      otl: 1,
      dnfOtl: 2,
    });
    expect(extractDistinctClubs(entries, 'en')).toEqual([
      'Brest Randonneurs',
      'Eight Cycling Club',
      'Siabry',
    ]);
  });

  it('filters entries by track, status, club, and search query', () => {
    expect(
      filterResultEntries(entries, {
        status: 'dnf_otl',
        track: 'trk-200',
      }).map((e) => e.resultId)
    ).toEqual(['3', '4']);

    expect(
      filterResultEntries(entries, {
        status: 'all',
        q: 'BY-2026-300-014',
      }).map((e) => e.resultId)
    ).toEqual(['2']);
  });

  it('filters and computes stats for Flèche teams', () => {
    const teams = [
      create(PublicFlecheTeamResultSchema, {
        teamName: 'Babrujsk Bears',
        clubName: 'Eight Cycling Club',
        distanceKm: 362,
        status: 'finished',
        members: [
          makeEntry({
            resultId: '1',
            riderName: 'Ivan K.',
            distanceKm: 362,
            status: 'finished',
          }),
          makeEntry({
            resultId: '2',
            riderName: 'Alena M.',
            distanceKm: 362,
            status: 'finished',
          }),
          makeEntry({
            resultId: '3',
            riderName: 'Maksim D.',
            distanceKm: 362,
            status: 'finished',
          }),
        ],
      }),
      create(PublicFlecheTeamResultSchema, {
        teamName: 'Polesie Wind',
        clubName: 'Polesie Randonneurs',
        distanceKm: 240,
        status: 'dnf',
        members: [
          makeEntry({
            resultId: '4',
            riderName: 'Darya L.',
            distanceKm: 240,
            status: 'dnf',
          }),
        ],
      }),
      create(PublicFlecheTeamResultSchema, {
        teamName: 'Night Shift',
        clubName: 'Edelweiss',
        distanceKm: 372,
        status: 'finished',
        members: [
          makeEntry({ resultId: '5', riderName: 'A', status: 'finished' }),
          makeEntry({ resultId: '6', riderName: 'B', status: 'finished' }),
          makeEntry({ resultId: '7', riderName: 'C', status: 'dnf' }),
        ],
      }),
    ];

    expect(computeFlecheStats(teams)).toEqual({
      teamsCount: 3,
      ridersCount: 7,
      live: 0,
      teamsFinished: 1,
      short: 1,
      otl: 0,
      dnf: 1,
      dnfOtl: 1,
      notQualified: 2,
      kmRidden: 1086,
    });
    expect(
      filterFlecheTeams(teams, { status: 'finished', q: 'alena' }).map(
        (t) => t.teamName
      )
    ).toEqual(['Babrujsk Bears']);
    expect(
      filterFlecheTeams(teams, { status: 'dnf_otl' }).map((t) => t.teamName)
    ).toEqual(['Polesie Wind', 'Night Shift']);
  });

  it('paginates with PAGE_SIZE = 25 and builds clean URLs', () => {
    expect(RESULTS_PAGE_SIZE).toBe(25);
    const items = Array.from({ length: 55 }, (_, i) => i + 1);
    const page2 = paginateItems(items, 2);
    expect(page2.totalPages).toBe(3);
    expect(page2.items).toHaveLength(25);
    expect(page2.items[0]).toBe(26);

    const clamped = paginateItems(items, 99);
    expect(clamped.page).toBe(3);
    expect(clamped.items).toHaveLength(5);

    expect(
      buildResultsPageHref('/events/1/results', {
        status: 'all',
        page: 1,
        q: 'artem',
      })
    ).toBe('/events/1/results?q=artem');
  });
});

describe('rider ACP seasons, distance breakdown & Super Randonneur status', () => {
  it('applies ACP Nov 1 season rollover boundary accurately', () => {
    expect(getAcpSeasonForDate('2025-10-31')).toBe(2025);
    expect(getAcpSeasonForDate('2025-11-01')).toBe(2026);
    expect(getAcpSeasonForDate('2026-09-12')).toBe(2026);
    expect(getAcpSeasonForDate('invalid')).toBeUndefined();
  });

  it('groups rides by ACP season descending and sorts rides inside a season descending by date', () => {
    const rides = [
      makeRide({ eventId: '1', date: '2025-07-05', distanceKm: 600 }),
      makeRide({ eventId: '2', date: '2025-11-15', distanceKm: 200 }),
      makeRide({ eventId: '3', date: '2026-09-12', distanceKm: 300 }),
      makeRide({ eventId: '4', date: '2025-05-10', distanceKm: 200 }),
    ];

    const grouped = groupRidesByAcpSeason(rides);
    expect(grouped.map((g) => g.season)).toEqual([2026, 2025]);
    expect(grouped[0].totalKm).toBe(500);
    expect(grouped[0].rides.map((r) => r.eventId)).toEqual(['3', '2']);
    expect(grouped[1].totalKm).toBe(800);
    expect(grouped[1].rides.map((r) => r.eventId)).toEqual(['1', '4']);
  });

  it('maps distance bands and computes seasonal distance breakdown', () => {
    expect(getDistanceBand(200)).toBe('200');
    expect(getDistanceBand(360)).toBe('300');
    expect(getDistanceBand(400)).toBe('400');
    expect(getDistanceBand(600)).toBe('600');
    expect(getDistanceBand(1200)).toBe('1000');

    const breakdown = computeSeasonDistanceBreakdown([
      makeRide({ distanceKm: 200 }),
      makeRide({ distanceKm: 200 }),
      makeRide({ distanceKm: 600 }),
    ]);
    const band200 = breakdown.find((b) => b.band === '200');
    const band600 = breakdown.find((b) => b.band === '600');
    expect(band200).toEqual({
      band: '200',
      count: 2,
      totalKm: 400,
      sharePercent: 40,
    });
    expect(band600).toEqual({
      band: '600',
      count: 1,
      totalKm: 600,
      sharePercent: 60,
    });
  });

  it('computes personal Super Randonneur status across 0/4, 2/4, and 4/4 (including 1000 km satisfying 600+)', () => {
    const empty = computeSuperRandonneurStatus([]);
    expect(empty.doneCount).toBe(0);
    expect(empty.seriesCount).toBe(0);
    expect(empty.state).toBe('empty');
    expect(empty.counts).toEqual({ 200: 0, 300: 0, 400: 0, 600: 0 });
    expect(empty.isSuperRandonneur).toBe(false);
    expect(empty.remainingTargets).toEqual([200, 300, 400, 600]);

    const partial = computeSuperRandonneurStatus([
      makeRide({ distanceKm: 200 }),
      makeRide({ distanceKm: 200 }),
      makeRide({ distanceKm: 300 }),
    ]);
    expect(partial.doneCount).toBe(2);
    expect(partial.seriesCount).toBe(0);
    expect(partial.state).toBe('partial');
    expect(partial.counts).toEqual({ 200: 2, 300: 1, 400: 0, 600: 0 });
    expect(partial.completed).toEqual({
      200: true,
      300: true,
      400: false,
      600: false,
    });
    expect(partial.remainingTargets).toEqual([400, 600]);
    expect(partial.isSuperRandonneur).toBe(false);

    const full = computeSuperRandonneurStatus([
      makeRide({ distanceKm: 200 }),
      makeRide({ distanceKm: 200 }),
      makeRide({ distanceKm: 300 }),
      makeRide({ distanceKm: 300 }),
      makeRide({ distanceKm: 400 }),
      makeRide({ distanceKm: 400 }),
      makeRide({ distanceKm: 600 }),
      makeRide({ distanceKm: 1000 }),
    ]);
    expect(full.doneCount).toBe(4);
    expect(full.seriesCount).toBe(2);
    expect(full.state).toBe('earned');
    expect(full.counts).toEqual({ 200: 2, 300: 2, 400: 2, 600: 2 });
    expect(full.isSuperRandonneur).toBe(true);
    expect(full.remainingTargets).toEqual([]);
  });

  it('parses offsets and formats signed margins and unsigned durations', () => {
    expect(parseOffsetMinutes('+00:00')).toBe(0);
    expect(parseOffsetMinutes('+13:30')).toBe(810);
    expect(parseOffsetMinutes('20:00')).toBe(1200);
    expect(parseOffsetMinutes('invalid')).toBeUndefined();

    expect(formatUnsignedDuration(170, 'en', 'compact')).toBe('2h 50m');
    expect(formatUnsignedDuration(170, 'en', 'long')).toBe('2 h 50 min');
    expect(formatUnsignedDuration(170, 'ru', 'long')).toBe('2 ч 50 мин');
    expect(formatUnsignedDuration(170, 'be', 'long')).toBe('2 г 50 хв');

    expect(formatSignedMargin(78, 'en')).toBe('+1h 18m');
    expect(formatSignedMargin(-16, 'en')).toBe('-16m');
    expect(formatSignedMargin(0, 'en')).toBe('+0m');
  });

  it('computes leg deltas, durations, margins, OTL step, and DNF next stop in buildControlCheckInSteps', () => {
    const otlTrack = create(TrackSchema, {
      controls: [
        {
          name: 'Start',
          distanceKm: 0,
          openTimeOffset: '+00:00',
          closeTimeOffset: '+01:00',
        },
        {
          name: 'CP1',
          distanceKm: 62,
          openTimeOffset: '+01:49',
          closeTimeOffset: '+04:08',
        },
        {
          name: 'Finish',
          distanceKm: 200,
          openTimeOffset: '+05:53',
          closeTimeOffset: '+13:30',
        },
      ],
    });

    const otlSteps = buildControlCheckInSteps(
      makeEntry({
        status: 'otl',
        splits: [
          {
            sequence: 1,
            controlName: 'Start',
            distanceKm: 0,
            checkedInAt: '2026-05-01T04:00:00Z',
          },
          {
            sequence: 2,
            controlName: 'CP1',
            distanceKm: 62,
            checkedInAt: '2026-05-01T06:50:00Z',
          },
          {
            sequence: 3,
            controlName: 'Finish',
            distanceKm: 200,
            checkedInAt: '2026-05-01T17:46:00Z',
          },
        ],
      }),
      otlTrack
    );
    expect(otlSteps[1].legDeltaKm).toBe(62);
    expect(otlSteps[1].legMinutes).toBe(170);
    expect(otlSteps[1].marginMinutes).toBe(78);
    expect(otlSteps[2].marginMinutes).toBe(-16);
    expect(otlSteps[2].isOtlStep).toBe(true);
    expect(otlSteps[2].isDnfStopNext).toBe(false);

    const dnfSteps = buildControlCheckInSteps(
      makeEntry({
        status: 'dnf',
        splits: [
          {
            sequence: 1,
            controlName: 'Start',
            distanceKm: 0,
            checkedInAt: '2026-05-01T04:00:00Z',
          },
        ],
      }),
      otlTrack
    );
    expect(dnfSteps[1].isDnfStopNext).toBe(true);
    expect(dnfSteps[2].isDnfStopNext).toBe(false);
  });

  it('computes historical ride impact as of the selected result without leaking later rides', () => {
    const rider = {
      completedRidesCount: 3,
      rides: [
        makeRide({
          eventId: '4100000000001',
          eventName: 'Minsk 200',
          date: '2026-09-12',
          distanceKm: 200,
          resultId: '6100000000001',
        }),
        makeRide({
          eventId: '4100000000002',
          eventName: 'Brest 300',
          date: '2026-10-03',
          distanceKm: 300,
          resultId: '6100000000005',
        }),
        makeRide({
          eventId: '4100000000001',
          eventName: 'Polesie 400',
          date: '2025-08-16',
          distanceKm: 400,
        }),
      ],
    };

    const earlierImpact = resolveRideHistoricalImpact({
      rider,
      entry: makeEntry({
        resultId: '6100000000001',
        distanceKm: 200,
      }),
      eventId: '4100000000001',
      eventType: 'brevet',
      eventDateStart: '2026-09-12',
    });

    expect(earlierImpact.careerFinishOrdinal).toBe(2);
    expect(earlierImpact.earliestYear).toBe(2025);
    expect(earlierImpact.seasonYear).toBe(2026);
    expect(earlierImpact.seasonTotalKm).toBe(200);
    expect(earlierImpact.prevSeasonKm).toBe(0);
    expect(earlierImpact.srStatus?.doneCount).toBe(1);
    expect(earlierImpact.srStatus?.remainingTargets).toEqual([300, 400, 600]);

    const laterImpact = resolveRideHistoricalImpact({
      rider,
      entry: makeEntry({
        resultId: '6100000000005',
        distanceKm: 300,
      }),
      eventId: '4100000000002',
      eventType: 'brevet',
      eventDateStart: '2026-10-03',
    });

    expect(laterImpact.careerFinishOrdinal).toBe(3);
    expect(laterImpact.seasonYear).toBe(2026);
    expect(laterImpact.seasonTotalKm).toBe(500);
    expect(laterImpact.prevSeasonKm).toBe(200);
    expect(laterImpact.srStatus?.doneCount).toBe(2);
    expect(laterImpact.srStatus?.remainingTargets).toEqual([400, 600]);
  });

  it('omits historical claims when the selected result is unmatched or rider history is truncated', () => {
    const partialWithEarlierSeason = {
      completedRidesCount: 10,
      rides: [
        makeRide({
          eventId: '4100000000001',
          date: '2025-08-16',
          distanceKm: 400,
        }),
        makeRide({
          eventId: '4100000000002',
          date: '2026-09-12',
          distanceKm: 200,
          resultId: '6100000000001',
        }),
      ],
    };

    expect(
      resolveRideHistoricalImpact({
        rider: partialWithEarlierSeason,
        entry: makeEntry({ resultId: '999999', distanceKm: 200 }),
        eventId: '4100000000002',
        eventType: 'brevet',
      })
    ).toEqual({});

    const seasonOnlyImpact = resolveRideHistoricalImpact({
      rider: partialWithEarlierSeason,
      entry: makeEntry({ resultId: '6100000000001', distanceKm: 200 }),
      eventId: '4100000000002',
      eventType: 'brevet',
    });
    expect(seasonOnlyImpact.careerFinishOrdinal).toBeUndefined();
    expect(seasonOnlyImpact.seasonYear).toBe(2026);
    expect(seasonOnlyImpact.seasonTotalKm).toBe(200);
    expect(seasonOnlyImpact.srStatus?.doneCount).toBe(1);

    const truncatedSameSeasonOnly = {
      completedRidesCount: 10,
      rides: [
        makeRide({
          eventId: '4100000000002',
          date: '2026-09-12',
          distanceKm: 200,
          resultId: '6100000000001',
        }),
      ],
    };
    expect(
      resolveRideHistoricalImpact({
        rider: truncatedSameSeasonOnly,
        entry: makeEntry({ resultId: '6100000000001', distanceKm: 200 }),
        eventId: '4100000000002',
        eventType: 'brevet',
      })
    ).toEqual({});
  });
});

describe('analyzeFlecheTeam, computeRiderCareerStats & parseRiderAward', () => {
  it('evaluates Flèche team states (qualified, short by riders, short by distance, dnf) with pips, route, and arrival', () => {
    expect(FLECHE_MIN_DISTANCE_KM).toBe(360);
    expect(FLECHE_MIN_FINISHED_RIDERS).toBe(3);

    const qualified = analyzeFlecheTeam(
      create(PublicFlecheTeamResultSchema, {
        teamName: 'Polesie Express',
        distanceKm: 412,
        status: 'finished',
        members: [
          makeEntry({
            resultId: '1',
            status: 'finished',
            splits: [
              {
                sequence: 1,
                controlName: 'Brest',
                distanceKm: 0,
                checkedInAt: '2027-05-29T04:48:00Z',
              },
              {
                sequence: 2,
                controlName: 'Pinsk',
                distanceKm: 245,
                checkedInAt: '2027-05-29T19:00:00Z',
              },
              {
                sequence: 3,
                controlName: 'Turov',
                distanceKm: 412,
                checkedInAt: '2027-05-30T04:48:00Z',
              },
            ],
          }),
          makeEntry({ resultId: '2', status: 'finished' }),
          makeEntry({ resultId: '3', status: 'finished' }),
          makeEntry({ resultId: '4', status: 'dnf' }),
        ],
      }),
      'en'
    );
    expect(qualified.state).toBe('qualified');
    expect(qualified.finishedRiders).toBe(3);
    expect(qualified.totalRiders).toBe(4);
    expect(qualified.deltaKm).toBe(52);
    expect(qualified.pips).toEqual([
      'qualified',
      'qualified',
      'qualified',
      'dnf',
    ]);
    expect(qualified.routeChain).toEqual(['Brest', 'Pinsk', 'Turov']);
    expect(qualified.arrival?.time).toBe('07:48');

    const shortRiders = analyzeFlecheTeam(
      create(PublicFlecheTeamResultSchema, {
        teamName: 'Night Shift',
        distanceKm: 372,
        status: 'finished',
        members: [
          makeEntry({ resultId: '1', status: 'finished' }),
          makeEntry({ resultId: '2', status: 'finished' }),
          makeEntry({ resultId: '3', status: 'dnf' }),
        ],
      }),
      'en'
    );
    expect(shortRiders.state).toBe('short');
    expect(shortRiders.shortReason).toBe('riders');
    expect(shortRiders.pips).toEqual(['short', 'short', 'dnf']);

    const shortDist = analyzeFlecheTeam(
      create(PublicFlecheTeamResultSchema, {
        teamName: 'Short Distance',
        distanceKm: 340,
        status: 'finished',
        members: [
          makeEntry({ resultId: '1', status: 'finished' }),
          makeEntry({ resultId: '2', status: 'finished' }),
          makeEntry({ resultId: '3', status: 'finished' }),
        ],
      }),
      'en'
    );
    expect(shortDist.state).toBe('short');
    expect(shortDist.shortReason).toBe('distance');
    expect(shortDist.deltaKm).toBe(-20);

    const dnfTeam = analyzeFlecheTeam(
      create(PublicFlecheTeamResultSchema, {
        teamName: 'North Wind',
        distanceKm: 240,
        status: 'dnf',
        members: [makeEntry({ resultId: '1', status: 'dnf' })],
      }),
      'en'
    );
    expect(dnfTeam.state).toBe('dnf');
    expect(dnfTeam.arrival).toBeUndefined();

    // Preserves API 'otl' even when 3+ finishers and >= 360 km exist.
    const otlTeam = analyzeFlecheTeam(
      create(PublicFlecheTeamResultSchema, {
        teamName: 'Late Owls',
        distanceKm: 365,
        status: 'otl',
        members: [
          makeEntry({ resultId: '1', status: 'finished' }),
          makeEntry({ resultId: '2', status: 'finished' }),
          makeEntry({ resultId: '3', status: 'finished' }),
        ],
      }),
      'en'
    );
    expect(otlTeam.state).toBe('otl');

    // Never qualifies a team with an empty member roster.
    const emptyTeam = analyzeFlecheTeam(
      create(PublicFlecheTeamResultSchema, {
        teamName: 'Ghost Squad',
        distanceKm: 360,
        status: 'finished',
        members: [],
      }),
      'en'
    );
    expect(emptyTeam.state).toBe('short');
    expect(emptyTeam.shortReason).toBe('riders');

    // Preserves live teams in stats & filters without counting them as notQualified/DNF.
    const liveTeam = create(PublicFlecheTeamResultSchema, {
      teamName: 'Live Arrow',
      distanceKm: 210,
      status: 'live',
      members: [
        makeEntry({
          resultId: '1',
          distanceKm: 210,
          status: 'live',
          splits: [
            {
              sequence: 1,
              controlName: 'Minsk',
              distanceKm: 0,
              checkedInAt: '2027-05-29T05:00:00Z',
            },
            {
              sequence: 2,
              controlName: 'Brest',
              distanceKm: 210,
              checkedInAt: '2027-05-29T18:00:00Z',
            },
            {
              sequence: 3,
              controlName: 'Minsk',
              distanceKm: 372,
            },
          ],
        }),
      ],
    });
    const liveAnalysis = analyzeFlecheTeam(liveTeam, 'en');
    expect(liveAnalysis.state).toBe('live');
    expect(liveAnalysis.routeChain).toEqual(['Minsk', 'Brest', 'Minsk']);
    expect(liveAnalysis.arrival).toBeUndefined();
    expect(
      computeFlecheStats([
        liveTeam,
        ...[
          create(PublicFlecheTeamResultSchema, {
            teamName: 'Late Owls',
            distanceKm: 365,
            status: 'otl',
            members: [],
          }),
        ],
      ])
    ).toMatchObject({
      teamsCount: 2,
      live: 1,
      otl: 1,
      dnfOtl: 1,
      notQualified: 1,
    });
    expect(
      filterFlecheTeams([liveTeam], { status: 'live' }).map((t) => t.teamName)
    ).toEqual(['Live Arrow']);
    expect(filterFlecheTeams([liveTeam], { status: 'dnf_otl' })).toEqual([]);

    // Loop route preserves repeated end node A -> B -> A while collapsing adjacent B -> B,
    // and intermediate split must not be shown as Finish arrival.
    const loopNoFinishCheckIn = analyzeFlecheTeam(
      create(PublicFlecheTeamResultSchema, {
        teamName: 'Loop Team',
        distanceKm: 372,
        status: 'finished',
        members: [
          makeEntry({
            resultId: '1',
            distanceKm: 372,
            status: 'finished',
            splits: [
              {
                sequence: 1,
                controlName: 'Minsk',
                distanceKm: 0,
                checkedInAt: '2027-05-29T05:00:00Z',
              },
              {
                sequence: 2,
                controlName: 'Lida',
                distanceKm: 210,
                checkedInAt: '2027-05-29T18:10:00Z',
              },
              {
                sequence: 3,
                controlName: 'Lida',
                distanceKm: 210,
              },
              {
                sequence: 4,
                controlName: 'Minsk',
                distanceKm: 372,
              },
            ],
          }),
          makeEntry({ resultId: '2', distanceKm: 372, status: 'finished' }),
          makeEntry({ resultId: '3', distanceKm: 372, status: 'finished' }),
        ],
      }),
      'en'
    );
    expect(loopNoFinishCheckIn.state).toBe('qualified');
    expect(loopNoFinishCheckIn.routeChain).toEqual(['Minsk', 'Lida', 'Minsk']);
    expect(loopNoFinishCheckIn.arrival).toBeUndefined();

    // Empty-roster team below 360 km with finished status degrades consistently to Short/riders,
    // while explicit DNF/OTL/live statuses stay preserved.
    const emptyBelowMin = analyzeFlecheTeam(
      create(PublicFlecheTeamResultSchema, {
        teamName: 'Empty Roster 359',
        distanceKm: 359,
        status: 'finished',
        members: [],
      }),
      'en'
    );
    expect(emptyBelowMin.state).toBe('short');
    expect(emptyBelowMin.shortReason).toBe('riders');
    expect(emptyBelowMin.arrival).toBeUndefined();

    expect(
      analyzeFlecheTeam(
        create(PublicFlecheTeamResultSchema, {
          teamName: 'Explicit DNF 359',
          distanceKm: 359,
          status: 'dnf',
          members: [],
        }),
        'en'
      ).state
    ).toBe('dnf');

    expect(
      analyzeFlecheTeam(
        create(PublicFlecheTeamResultSchema, {
          teamName: 'Explicit OTL 359',
          distanceKm: 359,
          status: 'otl',
          members: [],
        }),
        'en'
      ).state
    ).toBe('otl');

    // Mixed live roster tracks liveRiders separately from totalRiders.
    const mixedLive = analyzeFlecheTeam(
      create(PublicFlecheTeamResultSchema, {
        teamName: 'Mixed Live',
        distanceKm: 280,
        status: 'live',
        members: [
          makeEntry({ resultId: '1', status: 'live' }),
          makeEntry({ resultId: '2', status: 'live' }),
          makeEntry({ resultId: '3', status: 'dnf' }),
        ],
      }),
      'en'
    );
    expect(mixedLive.state).toBe('live');
    expect(mixedLive.liveRiders).toBe(2);
    expect(mixedLive.totalRiders).toBe(3);
    expect(mixedLive.pips).toEqual(['live', 'live', 'dnf']);

    // Counts only explicit live statuses and keeps finished and unknown pips distinct.
    const liveMixedAll = analyzeFlecheTeam(
      create(PublicFlecheTeamResultSchema, {
        teamName: 'Live Quartet',
        distanceKm: 280,
        status: 'live',
        members: [
          makeEntry({ resultId: '1', status: 'live' }),
          makeEntry({ resultId: '2', status: 'dnf' }),
          makeEntry({ resultId: '3', status: 'finished' }),
          makeEntry({ resultId: '4', status: '' }),
        ],
      }),
      'en'
    );
    expect(liveMixedAll.state).toBe('live');
    expect(liveMixedAll.liveRiders).toBe(1);
    expect(liveMixedAll.finishedRiders).toBe(1);
    expect(liveMixedAll.totalRiders).toBe(4);
    expect(liveMixedAll.pips).toEqual(['live', 'dnf', 'finished', 'unknown']);
  });

  it('computes rider career stats and parses award medal tiers accurately', () => {
    const career = computeRiderCareerStats({
      awards: ['Super Randonneur 2025', 'Randonneur 5000'],
      rides: [
        makeRide({
          eventName: 'Brest 200',
          date: '2026-05-01',
          distanceKm: 200,
        }),
        makeRide({
          eventName: 'Polesie 300',
          date: '2026-06-01',
          distanceKm: 300,
        }),
        makeRide({
          eventName: 'Neman 400',
          date: '2026-07-01',
          distanceKm: 400,
        }),
        makeRide({
          eventName: 'Belarus 600',
          date: '2026-08-01',
          distanceKm: 600,
        }),
        makeRide({
          eventName: 'Brest 200',
          date: '2024-05-10',
          distanceKm: 200,
        }),
      ],
    });
    expect(career.earliestYear).toBe(2024);
    expect(career.activeSeasonsCount).toBe(2);
    expect(career.longestRide).toEqual({
      distanceKm: 600,
      eventName: 'Belarus 600',
    });
    expect(career.srSeasons).toEqual([2026, 2025]);

    expect(parseRiderAward('Super Randonneur 2026')).toEqual({
      title: 'Super Randonneur',
      year: '2026',
      tier: 'gold',
      badgeLabel: 'SR',
    });
    expect(parseRiderAward('Randonneur 10000 2025')).toEqual({
      title: 'Randonneur 10000',
      year: '2025',
      tier: 'prime',
      badgeLabel: '10K',
    });
    expect(parseRiderAward('Flèche Belarus 2024')).toEqual({
      title: 'Flèche Belarus',
      year: '2024',
      tier: 'bronze',
      badgeLabel: 'FL',
    });
  });
});
