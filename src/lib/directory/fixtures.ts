import type { ExternalClub, ExternalEvent } from './schemas';

/**
 * Sample external clubs used only when `!isProd && BREVLY_FIXTURES === '1'`.
 * Notice `520017` intentionally collides with `src/lib/brevly/fixtures/clubs.json`
 * so Brevly-wins deduplication is exercised in local development.
 */
export const SAMPLE_EXTERNAL_CLUBS: ExternalClub[] = [
  {
    acpCode: '520002',
    name: 'Siabry Randonneurs',
    city: 'Minsk',
    externalUrl: 'https://forum.poehali.net/',
  },
  {
    acpCode: '520004',
    name: 'Hrodna Audax',
    city: 'Hrodna',
  },
  {
    acpCode: '520017',
    name: 'Polesie Randonneurs (Legacy)',
    city: 'Gomel',
    externalUrl: 'https://forum.poehali.net/',
  },
];

export const SAMPLE_EXTERNAL_EVENTS: ExternalEvent[] = [
  {
    slug: '2027-polesie-opener-200',
    seasonYear: 2027,
    clubAcpCode: '520002',
    name: 'Весенний старт 200',
    type: 'brevet',
    dateStart: '2026-11-14',
    dateEnd: '2026-11-14',
    distancesKm: [200],
    startPlace: 'Минск',
    elevationM: 1180,
    status: 'scheduled',
    announcementUrl: 'https://forum.poehali.net/thread/vesenniy-start-200',
    resultsUrl: 'https://forum.poehali.net/results/vesenniy-start-200',
  },
  {
    slug: '2027-siabry-spring-200',
    seasonYear: 2027,
    clubAcpCode: '520002',
    name: 'Весенний бревет Сябры 200',
    type: 'brevet',
    dateStart: '2027-04-17',
    dateEnd: '2027-04-17',
    distancesKm: [200],
    startPlace: 'Минск',
    elevationM: 1320,
    status: 'scheduled',
    announcementUrl: 'https://forum.poehali.net/thread/siabry-spring-200',
  },
  {
    slug: '2027-hrodna-neman-300',
    seasonYear: 2027,
    clubAcpCode: '520004',
    name: 'Неманская петля 300',
    type: 'brevet',
    dateStart: '2027-05-08',
    dateEnd: '2027-05-08',
    distancesKm: [300],
    startPlace: 'Гродно',
    status: 'scheduled',
  },
  {
    slug: '2027-hrodna-winter-test-200',
    seasonYear: 2027,
    clubAcpCode: '520004',
    name: 'Зимний выезд Гродно 200',
    type: 'brevet',
    dateStart: '2027-02-20',
    dateEnd: '2027-02-20',
    distancesKm: [200],
    startPlace: 'Гродно',
    status: 'cancelled',
  },
  {
    slug: '2027-siabry-summer-fest',
    seasonYear: 2027,
    clubAcpCode: '520002',
    name: 'Летний перманент Сябры',
    type: 'fest',
    dateStart: '2027-06-01',
    dateEnd: '2027-08-31',
    distancesKm: [200, 300],
    startPlace: 'Минск',
    status: 'scheduled',
    announcementUrl: 'https://forum.poehali.net/thread/siabry-summer-fest',
  },
];
