#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  EmDashClient,
  createTransport,
  csrfInterceptor,
  devBypassInterceptor,
  tokenInterceptor,
} from 'emdash/client';

export const DEFAULT_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/19bf6K2JTgESsKJkQFDxHE1aOREKmcxzutscPSalSx2k/export?format=csv&gid=1964479680';
const DEFAULT_SEED_PATH = '.emdash/seed.json';

const ACP_CODE_RE = /(?:BY)?(\d{6})/i;
const SHEET_DATE_RE = /^(\d{2})\.(\d{2})\.(\d{4})$/;
const CANCELLED_RE = /отмен[её]н/i;
const URL_IN_TEXT_RE = /https?:\/\/[^\s<>"')]+/gi;
const PLACEHOLDER_ORIGINS = new Set([
  'poehali.net',
  'www.poehali.net',
  'rbel.by',
  'www.rbel.by',
]);

const TRANSLIT_MAP = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'j',
  і: 'i',
  ї: 'yi',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ў: 'u',
  ф: 'f',
  х: 'h',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  "'": '',
  '’': '',
  '`': '',
};

/** Parses RFC-4180 CSV text into rows of string cells. */
export function parseCsvText(text) {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function cyrillicToLatinSlug(value) {
  let out = '';
  for (const ch of String(value ?? '').toLowerCase()) {
    if (Object.hasOwn(TRANSLIT_MAP, ch)) {
      out += TRANSLIT_MAP[ch];
    } else if (/[a-z0-9]/.test(ch)) {
      out += ch;
    } else {
      out += '-';
    }
  }
  return out
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 56)
    .replace(/-$/g, '');
}

function extractFirstHttpUrl(raw) {
  if (typeof raw !== 'string') return undefined;
  const matches = raw.trim().match(URL_IN_TEXT_RE);
  if (!matches) return undefined;
  for (const candidate of matches) {
    const cleaned = candidate.replace(/[.,;]+$/, '');
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      continue;
    }
  }
  return undefined;
}

export function cleanAnnouncementUrl(raw) {
  const urlString = extractFirstHttpUrl(raw);
  if (!urlString) return undefined;
  try {
    const parsed = new URL(urlString);
    if (
      PLACEHOLDER_ORIGINS.has(parsed.hostname.toLowerCase()) &&
      (parsed.pathname === '' || parsed.pathname === '/') &&
      !parsed.search &&
      !parsed.hash
    ) {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function parseSheetDate(rawDate) {
  const match = String(rawDate ?? '')
    .trim()
    .match(SHEET_DATE_RE);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  const dateStart = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const seasonYear = month >= 11 ? year + 1 : year;
  return { dateStart, seasonYear };
}

export function parseDistancesAndType(rawKm) {
  const text = String(rawKm ?? '').trim();
  const numbers = [
    ...new Set(
      (text.match(/\d+/g) ?? [])
        .map((n) => Number.parseInt(n, 10))
        .filter((n) => Number.isFinite(n) && n > 0)
    ),
  ].sort((a, b) => a - b);

  if (/флеш|fl[eè]che/i.test(text)) {
    return {
      type: 'fleche',
      distancesKm: numbers.length > 0 ? numbers : [360],
      acpSanctioned: true,
    };
  }
  if (/фест|fest/i.test(text)) {
    const distancesKm = numbers.length > 0 ? numbers : [200];
    const maxDistance = distancesKm[distancesKm.length - 1];
    return {
      type: 'fest',
      distancesKm,
      acpSanctioned: maxDistance >= 200,
    };
  }
  if (numbers.length === 0) return null;
  const maxDistance = numbers[numbers.length - 1];
  return {
    type: 'brevet',
    distancesKm: numbers,
    acpSanctioned: maxDistance >= 200,
  };
}

function compareText(a, b) {
  const left = String(a ?? '');
  const right = String(b ?? '');
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function parseIsoCalendarDate(raw) {
  if (typeof raw !== 'string') return null;
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const probe = new Date(ms);
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

function formatUtcIsoDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function buildEventIdentityBase(event) {
  const seasonYear = Number(event?.season_year ?? 0);
  const clubCode = String(event?.club_acp_code ?? '').trim();
  const type = String(event?.type ?? 'brevet').trim();
  const distTag = sortedNumericStrings(event?.distances_km).join(',');
  const nameKey =
    cyrillicToLatinSlug(event?.name || '') ||
    cyrillicToLatinSlug(event?.name_en || '') ||
    cyrillicToLatinSlug(event?.start_place || '');
  return `${seasonYear}|${clubCode}|${type}|${distTag}|${nameKey}`;
}

function compareSheetEventsDeterministically(a, b) {
  return (
    Number(a.season_year) - Number(b.season_year) ||
    compareText(a.club_acp_code, b.club_acp_code) ||
    compareText(a.type, b.type) ||
    compareText(
      sortedNumericStrings(a.distances_km).join(','),
      sortedNumericStrings(b.distances_km).join(',')
    ) ||
    compareText(cyrillicToLatinSlug(a.name), cyrillicToLatinSlug(b.name)) ||
    compareText(a.date_start, b.date_start) ||
    compareText(a.start_place, b.start_place) ||
    compareText(a.name_en, b.name_en) ||
    compareText(a.announcement_url, b.announcement_url) ||
    compareText(a.track_url, b.track_url) ||
    compareText(a.results_url, b.results_url) ||
    compareText(a.event_status, b.event_status)
  );
}

export function buildEventSlug(event, usedSlugs) {
  const ownerTag = cyrillicToLatinSlug(
    event.club_acp_code || event.organizer || ''
  );
  const prefix = `${event.season_year}-${ownerTag ? `${ownerTag}-` : ''}`;
  const mmdd = String(event.date_start ?? '')
    .slice(5)
    .replace('-', '');
  const distTag = sortedNumericStrings(event.distances_km).join('-');
  const suffix = `${distTag ? `-${distTag}` : ''}${mmdd ? `-${mmdd}` : ''}`;
  const rawTitle =
    cyrillicToLatinSlug(event.name_en || event.name) ||
    cyrillicToLatinSlug(event.start_place || '') ||
    'cycling-event';
  const maxTitleLen = Math.max(8, 72 - prefix.length - suffix.length);
  const trimmedTitle =
    rawTitle.slice(0, maxTitleLen).replace(/-+$/g, '') || 'ride';
  const base = `${prefix}${trimmedTitle}${suffix}`
    .replace(/-+/g, '-')
    .slice(0, 72)
    .replace(/-$/g, '');

  let candidate = base;
  let counter = 2;
  while (usedSlugs.has(candidate)) {
    const disambig = `-${counter}`;
    candidate = `${base.slice(0, 72 - disambig.length).replace(/-+$/g, '')}${disambig}`;
    counter++;
  }
  usedSlugs.add(candidate);
  return candidate;
}

/** Converts parsed CSV matrix rows into normalized EmDash `external_events` records. */
export function parseSheetRows(rows) {
  const events = [];

  for (const row of rows) {
    const parsedDate = parseSheetDate(row[2]);
    if (!parsedDate) continue;

    const acpMatch = String(row[4] ?? '')
      .trim()
      .match(ACP_CODE_RE);
    if (!acpMatch) continue;
    const clubAcpCode = acpMatch[1];

    const distanceAndType = parseDistancesAndType(row[3]);
    if (!distanceAndType) continue;

    const startPlace = String(row[5] ?? '').trim() || undefined;
    const rawName = String(row[8] ?? '').trim();
    const rawNameEn = String(row[16] ?? '').trim() || undefined;
    const name =
      rawName ||
      [
        startPlace || `ACP ${clubAcpCode}`,
        distanceAndType.distancesKm.join('/'),
      ]
        .filter(Boolean)
        .join(' ');

    const announcementUrl = cleanAnnouncementUrl(row[9]);
    const homologationCell = String(row[10] ?? '').trim();
    const eventStatus = CANCELLED_RE.test(homologationCell)
      ? 'cancelled'
      : 'scheduled';

    let trackUrl = extractFirstHttpUrl(row[11]);
    let resultsUrl;
    const homologationUrl = extractFirstHttpUrl(homologationCell);
    if (homologationUrl) {
      const host = new URL(homologationUrl).hostname.toLowerCase();
      if (host.includes('nakarte.me')) {
        trackUrl = trackUrl ?? homologationUrl;
      } else {
        resultsUrl = homologationUrl;
      }
    }

    const record = {
      club_acp_code: clubAcpCode,
      name,
      ...(rawNameEn ? { name_en: rawNameEn } : {}),
      season_year: parsedDate.seasonYear,
      type: distanceAndType.type,
      acp_sanctioned: distanceAndType.acpSanctioned,
      event_status: eventStatus,
      date_start: parsedDate.dateStart,
      distances_km: distanceAndType.distancesKm.map(String),
      ...(startPlace ? { start_place: startPlace } : {}),
      ...(announcementUrl ? { announcement_url: announcementUrl } : {}),
      ...(resultsUrl ? { results_url: resultsUrl } : {}),
      ...(trackUrl ? { track_url: trackUrl } : {}),
    };
    events.push(record);
  }

  const usedSlugs = new Set();
  const baseCounts = new Map();
  const canonical = [...events].sort(compareSheetEventsDeterministically);
  for (const record of canonical) {
    const baseKey = buildEventIdentityBase(record);
    const ordinal = (baseCounts.get(baseKey) ?? 0) + 1;
    baseCounts.set(baseKey, ordinal);
    record.source_key = `${baseKey}#${ordinal}`;
    record.slug = buildEventSlug(record, usedSlugs);
  }

  return events;
}

function cleanOptionalText(value) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function sortedNumericStrings(value) {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value
        .map((item) => String(item ?? '').trim())
        .filter((item) => {
          const n = Number(item);
          return item.length > 0 && Number.isFinite(n) && n > 0;
        })
    ),
  ].sort((a, b) => Number(a) - Number(b) || compareText(a, b));
}

function toNullableBool(value) {
  if (value === undefined || value === null) return null;
  if (value === 0 || value === '0' || value === 'false' || value === false) {
    return false;
  }
  if (value === 1 || value === '1' || value === 'true' || value === true) {
    return true;
  }
  return Boolean(value);
}

function stableFieldEqual(a, b) {
  if (Array.isArray(a) || Array.isArray(b)) {
    const left = sortedNumericStrings(a);
    const right = sortedNumericStrings(b);
    return (
      left.length === right.length && left.every((val, i) => val === right[i])
    );
  }
  if (typeof a === 'boolean' || typeof b === 'boolean') {
    return toNullableBool(a) === toNullableBool(b);
  }
  return (a ?? null) === (b ?? null);
}

export function mergeEventWithExisting(
  incoming,
  existingData = {},
  { overwrite = false } = {}
) {
  const existingAnnouncement = cleanOptionalText(existingData.announcement_url);
  const existingResults = cleanOptionalText(existingData.results_url);
  const existingTrack = cleanOptionalText(existingData.track_url);
  const existingDateStart = cleanOptionalText(existingData.date_start);
  const existingDateEnd = cleanOptionalText(existingData.date_end);
  const existingNameEn = cleanOptionalText(existingData.name_en);
  const existingOrganizer = cleanOptionalText(existingData.organizer);
  const existingClubCode = cleanOptionalText(existingData.club_acp_code);
  const existingStatus = cleanOptionalText(existingData.event_status);
  const existingSourceKey = cleanOptionalText(existingData.source_key);
  const existingElevation =
    typeof existingData.elevation_m === 'number'
      ? existingData.elevation_m
      : undefined;
  const existingSanctioned = toNullableBool(existingData.acp_sanctioned);
  const incomingSanctioned =
    toNullableBool(incoming.acp_sanctioned) ??
    (incoming.type === 'fleche' ||
      (Array.isArray(incoming.distances_km) &&
        incoming.distances_km.some((d) => Number(d) >= 200)));

  const acpSanctioned = overwrite
    ? incomingSanctioned
    : existingData.type === 'cycling' && incoming.type === 'brevet'
      ? incomingSanctioned
      : incomingSanctioned === false
        ? false
        : (existingSanctioned ?? incomingSanctioned);

  const eventStatus =
    !overwrite &&
    incoming.event_status === 'scheduled' &&
    (existingStatus === 'postponed' || existingStatus === 'cancelled')
      ? existingStatus
      : incoming.event_status;

  let mergedDateEnd = existingDateEnd;
  if (
    mergedDateEnd &&
    existingDateStart &&
    incoming.date_start &&
    incoming.date_start !== existingDateStart
  ) {
    const oldStartMs = parseIsoCalendarDate(existingDateStart);
    const newStartMs = parseIsoCalendarDate(incoming.date_start);
    const oldEndMs = parseIsoCalendarDate(mergedDateEnd);
    if (oldStartMs !== null && newStartMs !== null && oldEndMs !== null) {
      mergedDateEnd = formatUtcIsoDate(oldEndMs + (newStartMs - oldStartMs));
    }
  }
  if (
    mergedDateEnd &&
    incoming.date_start &&
    mergedDateEnd < incoming.date_start
  ) {
    mergedDateEnd = undefined;
  }

  const merged = {
    club_acp_code: incoming.club_acp_code ?? existingClubCode ?? null,
    organizer: overwrite
      ? (incoming.organizer ?? null)
      : (incoming.organizer ?? existingOrganizer ?? null),
    name: incoming.name,
    name_en: overwrite
      ? (incoming.name_en ?? null)
      : (incoming.name_en ?? existingNameEn ?? null),
    season_year: incoming.season_year,
    type: incoming.type,
    acp_sanctioned: acpSanctioned,
    event_status: eventStatus,
    date_start: incoming.date_start,
    date_end: mergedDateEnd ?? null,
    distances_km: incoming.distances_km,
    start_place: incoming.start_place ?? null,
    elevation_m: existingElevation ?? null,
    announcement_url: overwrite
      ? (incoming.announcement_url ?? null)
      : (incoming.announcement_url ?? existingAnnouncement ?? null),
    results_url: overwrite
      ? (incoming.results_url ?? null)
      : (incoming.results_url ?? existingResults ?? null),
    track_url: overwrite
      ? (incoming.track_url ?? null)
      : (incoming.track_url ?? existingTrack ?? null),
    source_key:
      cleanOptionalText(incoming.source_key) ?? existingSourceKey ?? null,
  };

  const keys = Object.keys(merged);
  const changed = keys.some(
    (key) => !stableFieldEqual(merged[key], existingData[key])
  );
  return { data: merged, changed };
}

export function mergeClubWithExisting(
  incoming,
  existingData = {},
  { overwrite = false } = {}
) {
  const existingSync = toNullableBool(existingData.sync_events);
  const merged = {
    acp_code: incoming.acp_code,
    name: overwrite
      ? incoming.name
      : (cleanOptionalText(existingData.name) ?? incoming.name),
    city: overwrite
      ? (incoming.city ?? null)
      : (cleanOptionalText(existingData.city) ?? incoming.city ?? null),
    external_url: overwrite
      ? (incoming.external_url ?? null)
      : (cleanOptionalText(existingData.external_url) ??
        incoming.external_url ??
        null),
    riders_count:
      typeof existingData.riders_count === 'number'
        ? existingData.riders_count
        : (incoming.riders_count ?? null),
    season_km:
      typeof existingData.season_km === 'number'
        ? existingData.season_km
        : (incoming.season_km ?? null),
    sync_events:
      !overwrite && existingSync !== null
        ? existingSync
        : (incoming.sync_events ?? true),
  };

  const keys = Object.keys(merged);
  const changed = keys.some((key) => {
    if (key === 'sync_events') {
      return toNullableBool(merged.sync_events) !== existingSync;
    }
    return !stableFieldEqual(merged[key], existingData[key]);
  });
  return { data: merged, changed };
}

function parseCliArgs(argv) {
  const args = {
    url: process.env.EMDASH_URL || 'http://localhost:4321',
    token: process.env.EMDASH_TOKEN || '',
    sheetUrl: DEFAULT_SHEET_CSV_URL,
    file: '',
    seedPath: DEFAULT_SEED_PATH,
    ensureSchema: true,
    dryRun: false,
    overwrite: false,
    exportDir: '',
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') args.help = true;
    else if (token === '--dry-run') args.dryRun = true;
    else if (token === '--overwrite') args.overwrite = true;
    else if (token === '--ensure-schema') args.ensureSchema = true;
    else if (token === '--no-ensure-schema') args.ensureSchema = false;
    else if ((token === '--url' || token === '-u') && argv[i + 1]) {
      args.url = argv[++i];
    } else if ((token === '--token' || token === '-t') && argv[i + 1]) {
      args.token = argv[++i];
    } else if (token === '--sheet-url' && argv[i + 1]) {
      args.sheetUrl = argv[++i];
    } else if ((token === '--file' || token === '-f') && argv[i + 1]) {
      args.file = argv[++i];
    } else if (token === '--seed' && argv[i + 1]) {
      args.seedPath = argv[++i];
    } else if (token === '--export' && argv[i + 1]) {
      args.exportDir = argv[++i];
    }
  }

  return args;
}

function printUsage() {
  console.log(`Usage: npm run sync:external -- [options]

Options:
  --url, -u <url>       EmDash base URL (default: $EMDASH_URL or http://localhost:4321)
  --token, -t <token>   EmDash bearer token (default: $EMDASH_TOKEN or ~/.config/emdash/auth.json)
  --sheet-url <url>     Google Sheet CSV export URL (defaults to Belarusian calendar sheet)
  --file, -f <path>     Read local CSV file instead of fetching the Google Sheet
  --seed <path>         Seed JSON file for schema & baseline clubs (default: .emdash/seed.json)
  --no-ensure-schema    Skip automatic collection/field/relation creation
  --dry-run             Inspect changes without writing to EmDash
  --overwrite           Overwrite existing links/status when CSV cells are blank
  --export <dir>        Export published external_clubs and external_events JSON into <dir>
  --help, -h            Show this help message`);
}

function readStoredToken(baseUrl) {
  const configDir = process.env.XDG_CONFIG_HOME
    ? join(process.env.XDG_CONFIG_HOME, 'emdash')
    : join(homedir(), '.config', 'emdash');
  const authPath = join(configDir, 'auth.json');
  if (!existsSync(authPath)) return undefined;

  try {
    const store = JSON.parse(readFileSync(authPath, 'utf8'));
    const origin = new URL(baseUrl).origin;
    const direct = store[origin];
    if (direct?.accessToken) return direct.accessToken;
    for (const cred of Object.values(store)) {
      if (cred && cred.url === origin && cred.accessToken) {
        return cred.accessToken;
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function buildEmDashApi(baseUrl, explicitToken) {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, '');
  const hostname = new URL(normalizedBaseUrl).hostname;
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
  const token = explicitToken || readStoredToken(normalizedBaseUrl);

  if (!token && !isLocal) {
    throw new Error(
      `No EmDash auth token for ${normalizedBaseUrl}. Run \`npx emdash login --url ${normalizedBaseUrl}\` or pass --token / EMDASH_TOKEN.`
    );
  }

  const interceptors = [csrfInterceptor()];
  if (token) {
    interceptors.push(tokenInterceptor(token));
  } else {
    interceptors.push(devBypassInterceptor());
  }

  const transport = createTransport({ interceptors });
  const client = new EmDashClient({
    baseUrl: normalizedBaseUrl,
    transport,
  });

  async function apiJson(method, path, body) {
    const response = await transport.fetch(
      new Request(`${normalizedBaseUrl}/_emdash/api${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      })
    );
    const text = await response.text();
    const json = text ? JSON.parse(text) : {};
    if (!response.ok) {
      throw new Error(
        `${method} ${path} failed (${response.status}): ${json?.error?.message || text}`
      );
    }
    return json.data;
  }

  return { client, apiJson };
}

async function listAllEntries(client, collection) {
  const entries = [];
  for await (const item of client.listAll(collection, {
    locale: 'ru',
    limit: 200,
  })) {
    entries.push(item);
  }
  return entries;
}

async function ensureSchema(
  client,
  apiJson,
  seed,
  discoveredClubs,
  discoveredDistances
) {
  const targetCollections = (seed.collections ?? []).filter(
    (col) => col.slug === 'external_clubs' || col.slug === 'external_events'
  );
  const existingCollections = await client.collections();
  const existingColSlugs = new Set(existingCollections.map((col) => col.slug));

  for (const col of targetCollections) {
    if (!existingColSlugs.has(col.slug)) {
      await client.createCollection({
        slug: col.slug,
        label: col.label,
        labelSingular: col.labelSingular,
        description: col.description,
        supports: col.supports,
      });
      await apiJson(
        'PUT',
        `/schema/collections/${encodeURIComponent(col.slug)}`,
        {
          routable: col.routable ?? false,
          titleField: col.titleField ?? 'name',
          admin: col.admin,
        }
      );
    }
  }

  const relationList = await apiJson('GET', '/relations');
  const existingRelations = new Set(
    (relationList.relations ?? []).map((rel) => rel.slug)
  );
  for (const rel of seed.relations ?? []) {
    if (!existingRelations.has(rel.slug)) {
      await apiJson('POST', '/relations', rel);
    }
  }

  for (const col of targetCollections) {
    const remoteCol = await client.collection(col.slug);
    const existingFields = new Map(
      remoteCol.fields.map((field) => [field.slug, field])
    );

    for (const [index, field] of col.fields.entries()) {
      const mergedValidation = field.validation
        ? structuredClone(field.validation)
        : undefined;
      if (col.slug === 'external_events' && field.slug === 'club_acp_code') {
        mergedValidation.options = [
          ...new Set([...(mergedValidation.options ?? []), ...discoveredClubs]),
        ].sort();
      }
      if (col.slug === 'external_events' && field.slug === 'distances_km') {
        mergedValidation.options = [
          ...new Set([
            ...(mergedValidation.options ?? []),
            ...discoveredDistances,
          ]),
        ].sort((a, b) => Number(a) - Number(b));
      }

      const existing = existingFields.get(field.slug);
      if (!existing) {
        await apiJson(
          'POST',
          `/schema/collections/${encodeURIComponent(col.slug)}/fields`,
          {
            slug: field.slug,
            label: field.label,
            type: field.type,
            required: field.required,
            unique: field.unique,
            defaultValue: field.defaultValue,
            validation: mergedValidation,
            searchable: field.searchable,
            indexed: field.indexed,
            translatable: field.translatable,
            sortOrder: index,
          }
        );
      } else {
        const fieldPatch = {};
        if (
          mergedValidation?.options &&
          Array.isArray(existing.validation?.options)
        ) {
          const union = [
            ...new Set([
              ...existing.validation.options,
              ...mergedValidation.options,
            ]),
          ];
          if (union.length > existing.validation.options.length) {
            fieldPatch.validation = { ...existing.validation, options: union };
          }
        }
        if (Boolean(existing.required) !== Boolean(field.required)) {
          fieldPatch.required = Boolean(field.required);
        }
        if (Object.keys(fieldPatch).length > 0) {
          await apiJson(
            'PUT',
            `/schema/collections/${encodeURIComponent(col.slug)}/fields/${encodeURIComponent(field.slug)}`,
            fieldPatch
          );
        }
      }
    }
  }
}

async function ensureSettings(apiJson, baseUrl, seed) {
  const current = (await apiJson('GET', '/settings')) ?? {};
  const defaults = seed.settings ?? {};
  const patch = {};

  if (
    !current.title ||
    current.title === 'My Site' ||
    current.title === 'Dev Site'
  ) {
    patch.title = defaults.title || 'Randonneurs Belarus';
  }
  if (!current.tagline && defaults.tagline) {
    patch.tagline = defaults.tagline;
  }
  if (current.timezone !== (defaults.timezone || 'Europe/Minsk')) {
    patch.timezone = defaults.timezone || 'Europe/Minsk';
  }

  let isProductionOrigin = false;
  try {
    isProductionOrigin = new URL(baseUrl).origin === 'https://rbel.by';
  } catch {
    isProductionOrigin = false;
  }

  if (isProductionOrigin) {
    if (current.staging === true) patch.staging = false;
    if (current.url !== 'https://rbel.by') patch.url = 'https://rbel.by';
  }

  if (Object.keys(patch).length > 0) {
    await apiJson('POST', '/settings', patch);
  }
}

async function runExport(client, exportDir) {
  await mkdir(exportDir, { recursive: true });
  const [clubsRaw, eventsRaw] = await Promise.all([
    listAllEntries(client, 'external_clubs'),
    listAllEntries(client, 'external_events'),
  ]);

  const clubs = clubsRaw
    .filter((entry) => entry.status === 'published')
    .map((entry) => ({
      acpCode: entry.data.acp_code,
      name: entry.data.name,
      ...(entry.data.city ? { city: entry.data.city } : {}),
      ...(entry.data.external_url
        ? { externalUrl: entry.data.external_url }
        : {}),
      ...(typeof entry.data.riders_count === 'number'
        ? { ridersCount: entry.data.riders_count }
        : {}),
      ...(typeof entry.data.season_km === 'number'
        ? { seasonKm: entry.data.season_km }
        : {}),
    }))
    .sort((a, b) => String(a.acpCode).localeCompare(String(b.acpCode)));

  const events = eventsRaw
    .filter((entry) => entry.status === 'published')
    .map((entry) => {
      const acpSanctioned = toNullableBool(entry.data.acp_sanctioned);
      return {
        slug: entry.slug ?? entry.id,
        seasonYear: Number(entry.data.season_year),
        ...(entry.data.club_acp_code
          ? { clubAcpCode: entry.data.club_acp_code }
          : {}),
        ...(entry.data.organizer ? { organizer: entry.data.organizer } : {}),
        name: entry.data.name,
        ...(entry.data.name_en ? { nameEn: entry.data.name_en } : {}),
        type: entry.data.type,
        ...(acpSanctioned !== null ? { acpSanctioned } : {}),
        dateStart: entry.data.date_start,
        ...(entry.data.date_end ? { dateEnd: entry.data.date_end } : {}),
        distancesKm: sortedNumericStrings(entry.data.distances_km).map(Number),
        ...(entry.data.start_place
          ? { startPlace: entry.data.start_place }
          : {}),
        ...(typeof entry.data.elevation_m === 'number'
          ? { elevationM: entry.data.elevation_m }
          : {}),
        status: entry.data.event_status ?? 'scheduled',
        ...(entry.data.announcement_url
          ? { announcementUrl: entry.data.announcement_url }
          : {}),
        ...(entry.data.results_url
          ? { resultsUrl: entry.data.results_url }
          : {}),
        ...(entry.data.track_url ? { trackUrl: entry.data.track_url } : {}),
      };
    })
    .sort((a, b) => a.dateStart.localeCompare(b.dateStart));

  await Promise.all([
    writeFile(
      join(exportDir, 'external-clubs.json'),
      `${JSON.stringify(clubs, null, 2)}\n`,
      'utf8'
    ),
    writeFile(
      join(exportDir, 'external-events.json'),
      `${JSON.stringify(events, null, 2)}\n`,
      'utf8'
    ),
  ]);

  console.log(
    `Exported ${clubs.length} clubs and ${events.length} events to ${exportDir}`
  );
}

function getEntryIdentityKey(entry) {
  return entry.id ?? entry.slug ?? entry;
}

function countByKey(items, keyFn) {
  const counts = new Map();
  for (const item of items) {
    const key = keyFn(item);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function getSameDateNameKey(data) {
  const club = cleanOptionalText(data?.club_acp_code);
  const dateStart = cleanOptionalText(data?.date_start);
  const type = cleanOptionalText(data?.type);
  const nameSlug = cyrillicToLatinSlug(data?.name || '');
  if (!club || !dateStart || !type || !nameSlug) return undefined;
  return `${club}|${dateStart}|${type}|${nameSlug}`;
}

function getScopedUrlKey(data, field) {
  const club = cleanOptionalText(data?.club_acp_code);
  const seasonYear = Number(data?.season_year);
  const url = cleanOptionalText(data?.[field]);
  if (!club || !Number.isFinite(seasonYear) || !url) return undefined;
  return `${club}|${seasonYear}|${url}`;
}

export function reconcileSheetEvents(sheetEvents, existingEvents) {
  const eligibleExisting = existingEvents
    .filter((entry) => {
      const data = entry?.data ?? {};
      return (
        data.type !== 'cycling' &&
        Boolean(cleanOptionalText(data.club_acp_code))
      );
    })
    .sort(
      (a, b) =>
        compareText(
          cleanOptionalText(a.data?.date_start),
          cleanOptionalText(b.data?.date_start)
        ) ||
        compareText(a.slug, b.slug) ||
        compareText(a.id, b.id)
    );

  const orderedSheet = [...sheetEvents].sort(
    compareSheetEventsDeterministically
  );
  const matchedByEvent = new Map();
  const claimedIds = new Set();

  const sheetSameDateNameCounts = countByKey(orderedSheet, getSameDateNameKey);
  const existingSameDateNameCounts = countByKey(eligibleExisting, (entry) =>
    getSameDateNameKey(entry?.data)
  );
  const sheetAnnouncementCounts = countByKey(orderedSheet, (ev) =>
    getScopedUrlKey(ev, 'announcement_url')
  );
  const existingAnnouncementCounts = countByKey(eligibleExisting, (entry) =>
    getScopedUrlKey(entry?.data, 'announcement_url')
  );
  const sheetResultsCounts = countByKey(orderedSheet, (ev) =>
    getScopedUrlKey(ev, 'results_url')
  );
  const existingResultsCounts = countByKey(eligibleExisting, (entry) =>
    getScopedUrlKey(entry?.data, 'results_url')
  );

  function runPass(predicate) {
    for (const sheetEv of orderedSheet) {
      if (matchedByEvent.has(sheetEv)) continue;
      const sheetClub = cleanOptionalText(sheetEv.club_acp_code);
      if (!sheetClub) continue;
      const match = eligibleExisting.find((entry) => {
        const key = getEntryIdentityKey(entry);
        if (claimedIds.has(key)) return false;
        const entryClub = cleanOptionalText(entry.data?.club_acp_code);
        if (entryClub !== sheetClub) return false;
        return predicate(sheetEv, entry);
      });
      if (match) {
        claimedIds.add(getEntryIdentityKey(match));
        matchedByEvent.set(sheetEv, match);
      }
    }
  }

  // Pass 1: exact same-date ride identity or exact slug.
  runPass((sheetEv, entry) => {
    const data = entry.data ?? {};
    const entryDate = cleanOptionalText(data.date_start);
    if (
      entryDate === sheetEv.date_start &&
      buildEventIdentityBase(data) === buildEventIdentityBase(sheetEv)
    ) {
      return true;
    }
    return Boolean(sheetEv.slug) && entry.slug === sheetEv.slug;
  });

  // Pass 2: persistent source_key across date/title edits.
  runPass((sheetEv, entry) => {
    const sheetSourceKey = cleanOptionalText(sheetEv.source_key);
    if (!sheetSourceKey) return false;
    return cleanOptionalText(entry.data?.source_key) === sheetSourceKey;
  });

  // Pass 3: date-agnostic ride identity (season, club, type, distances, normalized name).
  runPass(
    (sheetEv, entry) =>
      buildEventIdentityBase(entry.data) === buildEventIdentityBase(sheetEv)
  );

  // Pass 4: unambiguous same-date + same-type + same normalized name (e.g. distance edited in place).
  runPass((sheetEv, entry) => {
    const sheetKey = getSameDateNameKey(sheetEv);
    const entryKey = getSameDateNameKey(entry.data);
    return Boolean(
      sheetKey &&
      entryKey === sheetKey &&
      sheetSameDateNameCounts.get(sheetKey) === 1 &&
      existingSameDateNameCounts.get(entryKey) === 1
    );
  });

  // Pass 5: unambiguous ride-specific URL fallback with matching season, type, and distances.
  runPass((sheetEv, entry) => {
    const data = entry.data ?? {};
    if (Number(data.season_year) !== Number(sheetEv.season_year)) {
      return false;
    }
    if (cleanOptionalText(data.type) !== cleanOptionalText(sheetEv.type)) {
      return false;
    }
    if (!stableFieldEqual(data.distances_km, sheetEv.distances_km)) {
      return false;
    }
    const resKey = getScopedUrlKey(sheetEv, 'results_url');
    if (
      resKey &&
      getScopedUrlKey(data, 'results_url') === resKey &&
      sheetResultsCounts.get(resKey) === 1 &&
      existingResultsCounts.get(resKey) === 1
    ) {
      return true;
    }
    const annKey = getScopedUrlKey(sheetEv, 'announcement_url');
    return Boolean(
      annKey &&
      getScopedUrlKey(data, 'announcement_url') === annKey &&
      sheetAnnouncementCounts.get(annKey) === 1 &&
      existingAnnouncementCounts.get(annKey) === 1
    );
  });

  return matchedByEvent;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    return;
  }

  const { client, apiJson } = buildEmDashApi(args.url, args.token);

  if (args.exportDir) {
    await runExport(client, resolve(args.exportDir));
    return;
  }

  const seed = JSON.parse(await readFile(resolve(args.seedPath), 'utf8'));
  const csvText = args.file
    ? await readFile(resolve(args.file), 'utf8')
    : await fetch(args.sheetUrl).then(async (res) => {
        if (!res.ok) {
          throw new Error(
            `Failed to fetch Google Sheet CSV (${res.status} ${res.statusText})`
          );
        }
        return res.text();
      });

  const sheetEvents = parseSheetRows(parseCsvText(csvText));
  const discoveredClubs = [
    ...new Set(sheetEvents.map((ev) => ev.club_acp_code).filter(Boolean)),
  ];
  const discoveredDistances = [
    ...new Set(sheetEvents.flatMap((ev) => ev.distances_km)),
  ];

  if (args.ensureSchema && !args.dryRun) {
    await ensureSchema(
      client,
      apiJson,
      seed,
      discoveredClubs,
      discoveredDistances
    );
    await ensureSettings(apiJson, args.url, seed);
  }

  const existingCols = await client.collections();
  const hasClubsCol = existingCols.some((c) => c.slug === 'external_clubs');
  const hasEventsCol = existingCols.some((c) => c.slug === 'external_events');

  const existingClubs = hasClubsCol
    ? await listAllEntries(client, 'external_clubs')
    : [];
  const existingEvents = hasEventsCol
    ? await listAllEntries(client, 'external_events')
    : [];

  const clubByCode = new Map();
  for (const entry of existingClubs) {
    const code = String(entry.data?.acp_code ?? '').trim();
    if (code) clubByCode.set(code, entry);
  }

  const summary = {
    clubsCreated: 0,
    clubsUpdated: 0,
    clubsUnchanged: 0,
    eventsCreated: 0,
    eventsUpdated: 0,
    eventsUnchanged: 0,
    eventsSkippedDisabledClub: 0,
  };

  for (const seedClub of seed.content?.external_clubs ?? []) {
    const acpCode = seedClub.data.acp_code;
    const existing = clubByCode.get(acpCode);
    const { data, changed } = mergeClubWithExisting(
      seedClub.data,
      existing?.data ?? {},
      { overwrite: args.overwrite }
    );

    if (!existing) {
      summary.clubsCreated++;
      if (!args.dryRun) {
        const created = await apiJson('POST', '/content/external_clubs', {
          slug: seedClub.slug,
          locale: 'ru',
          data,
        });
        await client.publish('external_clubs', created.item.id, {
          locale: 'ru',
        });
        clubByCode.set(acpCode, created.item);
      }
      continue;
    }

    if (changed || existing.status !== 'published') {
      summary.clubsUpdated++;
      if (!args.dryRun) {
        await apiJson(
          'PUT',
          `/content/external_clubs/${encodeURIComponent(existing.id)}?locale=ru`,
          { data, overrideLock: true }
        );
        if (existing.status !== 'published') {
          await client.publish('external_clubs', existing.id, { locale: 'ru' });
        }
      }
    } else {
      summary.clubsUnchanged++;
    }
  }

  const enabledSheetEvents = [];
  for (const sheetEvent of sheetEvents) {
    const clubEntry = sheetEvent.club_acp_code
      ? clubByCode.get(sheetEvent.club_acp_code)
      : undefined;
    const syncEnabled =
      clubEntry?.data?.sync_events === undefined
        ? true
        : Boolean(clubEntry.data.sync_events) &&
          clubEntry.data.sync_events !== 0;

    if (!syncEnabled) {
      summary.eventsSkippedDisabledClub++;
      continue;
    }
    enabledSheetEvents.push(sheetEvent);
  }

  const matchedByEvent = reconcileSheetEvents(
    enabledSheetEvents,
    existingEvents
  );

  for (const sheetEvent of enabledSheetEvents) {
    const clubEntry = sheetEvent.club_acp_code
      ? clubByCode.get(sheetEvent.club_acp_code)
      : undefined;
    const existing = matchedByEvent.get(sheetEvent);
    const { data, changed } = mergeEventWithExisting(
      sheetEvent,
      existing?.data ?? {},
      { overwrite: args.overwrite }
    );
    const references = clubEntry?.id ? { club: [clubEntry.id] } : undefined;

    if (!existing) {
      summary.eventsCreated++;
      if (!args.dryRun) {
        const created = await apiJson('POST', '/content/external_events', {
          slug: sheetEvent.slug,
          locale: 'ru',
          data,
          ...(references ? { references } : {}),
        });
        await client.publish('external_events', created.item.id, {
          locale: 'ru',
        });
      }
      continue;
    }

    if (changed || existing.status !== 'published') {
      summary.eventsUpdated++;
      if (!args.dryRun) {
        await apiJson(
          'PUT',
          `/content/external_events/${encodeURIComponent(existing.id)}?locale=ru`,
          {
            data,
            ...(references ? { references } : {}),
            overrideLock: true,
          }
        );
        if (existing.status !== 'published') {
          await client.publish('external_events', existing.id, {
            locale: 'ru',
          });
        }
      }
    } else {
      summary.eventsUnchanged++;
    }
  }

  console.log(
    `${args.dryRun ? '[dry-run] ' : ''}Sync complete against ${args.url}:`
  );
  console.log(
    `  Clubs: ${summary.clubsCreated} created, ${summary.clubsUpdated} updated, ${summary.clubsUnchanged} unchanged`
  );
  console.log(
    `  Events: ${summary.eventsCreated} created, ${summary.eventsUpdated} updated, ${summary.eventsUnchanged} unchanged, ${summary.eventsSkippedDisabledClub} skipped (sync disabled)`
  );
}

const isEntrypoint =
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isEntrypoint) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
