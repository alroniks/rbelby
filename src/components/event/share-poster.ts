export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1920;

const SAFE_PAD_X = 88;
const SAFE_TOP = 148;
const SAFE_BOTTOM = 1772;
const CONTENT_WIDTH = POSTER_WIDTH - SAFE_PAD_X * 2;
const SUMMARY_PAD_X = 44;

const COLOR_TOP = '#014c9e';
const COLOR_MID = '#1b3f33';
const COLOR_DEEP = '#12352a';
const COLOR_LIME = '#ceef79';
const COLOR_WHITE = '#ffffff';

export interface EventPosterData {
  title: string;
  typeBadge: string;
  dateText?: string;
  distancesText: string;
  distanceLabel?: string;
  clubName: string;
  clubCode?: string;
  canonicalUrl: string;
  brandName?: string;
  poweredByLabel?: string;
  headingFont?: string;
  bodyFont?: string;
}

export interface DrawPosterOptions {
  icon?: CanvasImageSource | null;
}

export interface RenderPosterBlobOptions {
  iconUrl?: string;
  timeoutMs?: number;
}

/** Builds a clean PNG filename for the exported event story poster. */
export function buildPosterFilename(
  canonicalUrl: string,
  title: string
): string {
  const idMatch = /\/events\/(\d+)/.exec(canonicalUrl);
  if (idMatch?.[1]) {
    return `rbel-event-${idMatch[1]}.png`;
  }

  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  return `rbel-event-${slug || 'poster'}.png`;
}

/** Strips scheme, www prefix, query, hash, and trailing slash for poster footers. */
export function formatShortShareUrl(canonicalUrl: string): string {
  const stripped = canonicalUrl
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split(/[?#]/)[0]
    .replace(/\/+$/, '');

  return stripped || 'rbel.by';
}

function truncateLineToWidth(
  measureWidth: (text: string) => number,
  text: string,
  maxWidth: number
): string {
  const ellipsis = '…';
  let candidate = text.trimEnd();
  while (
    candidate.length > 0 &&
    measureWidth(`${candidate}${ellipsis}`) > maxWidth
  ) {
    candidate = candidate.slice(0, -1).trimEnd();
  }
  return candidate ? `${candidate}${ellipsis}` : ellipsis;
}

/** Wraps text into lines within maxWidth, truncating cleanly at maxLines if set. */
export function wrapCanvasText(
  measureWidth: (text: string) => number,
  text: string,
  maxWidth: number,
  maxLines?: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = '';

  const pushChunkedWord = (word: string) => {
    let chunk = '';
    for (const ch of word) {
      const next = chunk + ch;
      if (chunk && measureWidth(next) > maxWidth) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk = next;
      }
    }
    current = chunk;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (measureWidth(candidate) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      current = '';
    }

    if (measureWidth(word) <= maxWidth) {
      current = word;
    } else {
      pushChunkedWord(word);
    }
  }

  if (current) {
    lines.push(current);
  }

  if (maxLines && lines.length > maxLines) {
    const clipped = lines.slice(0, maxLines);
    const tail = clipped[maxLines - 1] ?? '';
    clipped[maxLines - 1] = truncateLineToWidth(measureWidth, tail, maxWidth);
    return clipped;
  }

  return lines;
}

/** Picks the largest heading font size (96 down to 56) that fits within maxLines. */
export function fitPosterTitle(
  measureWidth: (text: string, fontSize: number) => number,
  title: string,
  maxWidth: number,
  maxLines = 4
): { fontSize: number; lines: string[] } {
  const normalized = title.trim();
  const minSize = 56;
  const maxSize = 96;

  for (let size = maxSize; size >= minSize; size -= 4) {
    const lines = wrapCanvasText(
      (text) => measureWidth(text, size),
      normalized,
      maxWidth
    );
    if (lines.length <= maxLines) {
      return { fontSize: size, lines };
    }
  }

  return {
    fontSize: minSize,
    lines: wrapCanvasText(
      (text) => measureWidth(text, minSize),
      normalized,
      maxWidth,
      maxLines
    ),
  };
}

export function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }
}

function drawBackground(ctx: CanvasRenderingContext2D): void {
  const baseGradient = ctx.createLinearGradient(
    0,
    0,
    POSTER_WIDTH,
    POSTER_HEIGHT
  );
  baseGradient.addColorStop(0, COLOR_TOP);
  baseGradient.addColorStop(0.55, COLOR_MID);
  baseGradient.addColorStop(1, COLOR_DEEP);
  ctx.fillStyle = baseGradient;
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

  const glow = ctx.createRadialGradient(930, 210, 20, 930, 210, 640);
  glow.addColorStop(0, 'rgba(206, 239, 121, 0.22)');
  glow.addColorStop(1, 'rgba(206, 239, 121, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);

  const bottomShade = ctx.createLinearGradient(0, 1180, 0, POSTER_HEIGHT);
  bottomShade.addColorStop(0, 'rgba(18, 53, 42, 0)');
  bottomShade.addColorStop(1, 'rgba(18, 53, 42, 0.62)');
  ctx.fillStyle = bottomShade;
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
}

function drawTopBar(
  ctx: CanvasRenderingContext2D,
  brandName: string,
  headingFont: string,
  bodyFont: string,
  icon?: CanvasImageSource | null
): void {
  const badgeSize = 72;

  if (icon) {
    ctx.save();
    drawRoundedRectPath(ctx, SAFE_PAD_X, SAFE_TOP, badgeSize, badgeSize, 16);
    ctx.clip();
    ctx.drawImage(icon, SAFE_PAD_X, SAFE_TOP, badgeSize, badgeSize);
    ctx.restore();
  } else {
    drawRoundedRectPath(ctx, SAFE_PAD_X, SAFE_TOP, badgeSize, badgeSize, 16);
    ctx.fillStyle = COLOR_LIME;
    ctx.fill();

    ctx.fillStyle = COLOR_DEEP;
    ctx.font = `900 28px ${headingFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RB', SAFE_PAD_X + badgeSize / 2, SAFE_TOP + badgeSize / 2);
  }

  ctx.fillStyle = COLOR_WHITE;
  ctx.font = `700 24px ${bodyFont}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    brandName.toUpperCase(),
    SAFE_PAD_X + badgeSize + 24,
    SAFE_TOP + badgeSize / 2
  );

  const domainText = 'RBEL.BY';
  ctx.font = `800 22px ${headingFont}`;
  const pillW = Math.ceil(ctx.measureText(domainText).width) + 44;
  const pillH = 52;
  const pillX = POSTER_WIDTH - SAFE_PAD_X - pillW;
  const pillY = SAFE_TOP + (badgeSize - pillH) / 2;

  drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 999);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = COLOR_WHITE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(domainText, pillX + pillW / 2, pillY + pillH / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawSummaryCard(
  ctx: CanvasRenderingContext2D,
  cardTop: number,
  cardHeight: number,
  data: EventPosterData,
  headingFont: string,
  bodyFont: string,
  distanceLines: string[]
): void {
  const padCardX = SUMMARY_PAD_X;
  const padCardY = 40;
  const innerW = CONTENT_WIDTH - padCardX * 2;

  drawRoundedRectPath(ctx, SAFE_PAD_X, cardTop, CONTENT_WIDTH, cardHeight, 28);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  let cursorY = cardTop + padCardY;

  if (data.distanceLabel) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.font = `700 20px ${bodyFont}`;
    ctx.textBaseline = 'top';
    ctx.fillText(
      data.distanceLabel.toUpperCase(),
      SAFE_PAD_X + padCardX,
      cursorY
    );
    cursorY += 34;
  }

  ctx.fillStyle = COLOR_LIME;
  ctx.font = `900 44px ${headingFont}`;
  ctx.textBaseline = 'top';
  for (const line of distanceLines) {
    ctx.fillText(line, SAFE_PAD_X + padCardX, cursorY);
    cursorY += 54;
  }

  cursorY += 18;
  ctx.beginPath();
  ctx.moveTo(SAFE_PAD_X + padCardX, cursorY);
  ctx.lineTo(SAFE_PAD_X + CONTENT_WIDTH - padCardX, cursorY);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const rowY = cursorY + 26;
  let codePillW = 0;

  if (data.clubCode) {
    ctx.font = `800 22px ${headingFont}`;
    codePillW = Math.ceil(ctx.measureText(data.clubCode).width) + 32;
    const pillH = 44;
    const pillX = SAFE_PAD_X + CONTENT_WIDTH - padCardX - codePillW;

    drawRoundedRectPath(ctx, pillX, rowY - 4, codePillW, pillH, 999);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = COLOR_WHITE;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.clubCode, pillX + codePillW / 2, rowY - 4 + pillH / 2);
    ctx.textAlign = 'left';
  }

  if (data.clubName) {
    ctx.font = `700 28px ${bodyFont}`;
    const maxClubW = codePillW > 0 ? innerW - codePillW - 24 : innerW;
    const clubLine =
      wrapCanvasText(
        (text) => ctx.measureText(text).width,
        data.clubName,
        maxClubW,
        1
      )[0] ?? data.clubName;

    ctx.fillStyle = COLOR_WHITE;
    ctx.textBaseline = 'top';
    ctx.fillText(clubLine, SAFE_PAD_X + padCardX, rowY + 2);
  }
}

/** Draws the complete 1080x1920 vertical Story poster onto a 2D canvas context. */
export function drawEventStoryPoster(
  ctx: CanvasRenderingContext2D,
  data: EventPosterData,
  options: DrawPosterOptions = {}
): void {
  const headingFont = data.headingFont || 'Overpass, sans-serif';
  const bodyFont = data.bodyFont || 'Montserrat, sans-serif';

  drawBackground(ctx);
  drawTopBar(
    ctx,
    data.brandName || 'RBEL.BY',
    headingFont,
    bodyFont,
    options.icon
  );

  // Measure footer & summary card first so hero layout adapts cleanly.
  const footerDividerY = SAFE_BOTTOM - 64;
  const cardBottom = footerDividerY - 48;
  const distanceText = data.distancesText || '—';

  ctx.font = `900 44px ${headingFont}`;
  const distanceLines = wrapCanvasText(
    (text) => ctx.measureText(text).width,
    distanceText,
    CONTENT_WIDTH - SUMMARY_PAD_X * 2,
    2
  );
  const cardHeight =
    40 +
    (data.distanceLabel ? 34 : 0) +
    distanceLines.length * 54 +
    18 +
    26 +
    46 +
    40;
  const cardTop = cardBottom - cardHeight;

  ctx.font = `900 26px ${headingFont}`;
  const badgeText =
    wrapCanvasText(
      (text) => ctx.measureText(text).width,
      data.typeBadge.trim().toUpperCase(),
      CONTENT_WIDTH - 48,
      1
    )[0] ?? '';
  const badgeW = Math.min(
    CONTENT_WIDTH,
    Math.ceil(ctx.measureText(badgeText).width) + 48
  );
  const badgeH = 54;

  const titleFit = fitPosterTitle(
    (text, fontSize) => {
      ctx.font = `900 ${fontSize}px ${headingFont}`;
      return ctx.measureText(text).width;
    },
    data.title.toUpperCase(),
    CONTENT_WIDTH,
    4
  );

  const titleLineHeight = Math.round(titleFit.fontSize * 1.08);
  const dateLineH = data.dateText ? 64 : 0;
  const accentBarH = 34;
  const heroHeight =
    badgeH +
    32 +
    dateLineH +
    titleFit.lines.length * titleLineHeight +
    accentBarH;

  const heroZoneTop = SAFE_TOP + 132;
  const heroZoneBottom = cardTop - 52;
  let y = Math.max(
    heroZoneTop,
    Math.round(heroZoneTop + (heroZoneBottom - heroZoneTop - heroHeight) * 0.45)
  );

  // Type badge pill
  drawRoundedRectPath(ctx, SAFE_PAD_X, y, badgeW, badgeH, 999);
  ctx.fillStyle = COLOR_LIME;
  ctx.fill();
  ctx.fillStyle = COLOR_DEEP;
  ctx.font = `900 26px ${headingFont}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, SAFE_PAD_X + 24, y + badgeH / 2 + 1);
  y += badgeH + 34;

  // Date row
  if (data.dateText) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.font = `700 30px ${bodyFont}`;
    ctx.textBaseline = 'top';
    ctx.fillText(data.dateText.toUpperCase(), SAFE_PAD_X, y);
    y += dateLineH;
  }

  // Hero title lines
  ctx.fillStyle = COLOR_WHITE;
  ctx.font = `900 ${titleFit.fontSize}px ${headingFont}`;
  ctx.textBaseline = 'top';
  for (const line of titleFit.lines) {
    ctx.fillText(line, SAFE_PAD_X, y);
    y += titleLineHeight;
  }

  // Lime accent bar
  drawRoundedRectPath(ctx, SAFE_PAD_X, y + 22, 132, 8, 999);
  ctx.fillStyle = COLOR_LIME;
  ctx.fill();

  drawSummaryCard(
    ctx,
    cardTop,
    cardHeight,
    data,
    headingFont,
    bodyFont,
    distanceLines
  );

  // Footer
  ctx.beginPath();
  ctx.moveTo(SAFE_PAD_X, footerDividerY);
  ctx.lineTo(POSTER_WIDTH - SAFE_PAD_X, footerDividerY);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const poweredBy = data.poweredByLabel
    ? `${data.poweredByLabel} Brevly`
    : 'Brevly';

  ctx.font = `600 24px ${bodyFont}`;
  ctx.textBaseline = 'top';
  const poweredByWidth = Math.ceil(ctx.measureText(poweredBy).width);
  const shortUrl =
    wrapCanvasText(
      (text) => ctx.measureText(text).width,
      formatShortShareUrl(data.canonicalUrl),
      Math.max(200, CONTENT_WIDTH - poweredByWidth - 32),
      1
    )[0] ?? 'rbel.by';

  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fillText(shortUrl, SAFE_PAD_X, footerDividerY + 26);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.textAlign = 'right';
  ctx.fillText(poweredBy, POSTER_WIDTH - SAFE_PAD_X, footerDividerY + 26);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/** Triggers a browser download for a generated PNG Blob and revokes the temporary object URL. */
export function triggerPngDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export function loadImageWithTimeout(
  url: string,
  timeoutMs: number,
  crossOrigin?: string
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    let settled = false;
    const done = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };

    const timer = window.setTimeout(() => done(null), timeoutMs);
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = url;
  });
}

export async function ensureCanvasFonts(
  headingFont?: string,
  bodyFont?: string
): Promise<void> {
  if (!('fonts' in document)) return;
  try {
    await document.fonts.ready;
    const h = headingFont || 'Overpass, sans-serif';
    const b = bodyFont || 'Montserrat, sans-serif';
    await Promise.allSettled([
      document.fonts.load(`900 96px ${h}`),
      document.fonts.load(`800 44px ${h}`),
      document.fonts.load(`700 30px ${b}`),
      document.fonts.load(`600 24px ${b}`),
    ]);
  } catch {
    // FontFaceSet loading is best-effort; canvas falls back cleanly if unavailable.
  }
}

/** Renders the 1080x1920 Story poster in the browser and returns a PNG Blob. */
export async function renderEventPosterBlob(
  data: EventPosterData,
  options: RenderPosterBlobOptions = {}
): Promise<Blob> {
  const iconPromise = loadImageWithTimeout(
    options.iconUrl ?? '/rbel-icon.png',
    options.timeoutMs ?? 1500
  );

  await ensureCanvasFonts(data.headingFont, data.bodyFont);
  const icon = await iconPromise;

  const canvas = document.createElement('canvas');
  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }

  drawEventStoryPoster(ctx, data, { icon });

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to export PNG poster blob'));
      }
    }, 'image/png');
  });
}

export interface PreparedEventPoster {
  blob: Blob;
  file: File;
  filename: string;
  posterData: EventPosterData;
}

export interface PosterStore {
  getReady: () => PreparedEventPoster | null;
  prepare: () => Promise<PreparedEventPoster>;
}

/** Synchronously checks whether the browser supports sharing PNG files via Web Share. */
export function canSharePosterFiles(
  nav:
    | Pick<Partial<Navigator>, 'share' | 'canShare'>
    | undefined = typeof navigator !== 'undefined' ? navigator : undefined
): boolean {
  if (
    !nav ||
    typeof nav.share !== 'function' ||
    typeof nav.canShare !== 'function'
  ) {
    return false;
  }
  try {
    const probeFile = new File([], 'poster.png', { type: 'image/png' });
    return nav.canShare({ files: [probeFile] });
  } catch {
    return false;
  }
}

/** Pre-renders and caches a single PNG poster so Web Share can invoke synchronously on tap. */
export function createPosterStore(
  getData: () => EventPosterData,
  renderBlob: (data: EventPosterData) => Promise<Blob> = renderEventPosterBlob
): PosterStore {
  let cached: PreparedEventPoster | null = null;
  let pending: Promise<PreparedEventPoster> | null = null;

  return {
    getReady: () => cached,
    prepare: () => {
      if (cached) return Promise.resolve(cached);
      if (pending) return pending;

      pending = (async () => {
        const posterData = getData();
        const blob = await renderBlob(posterData);
        const filename = buildPosterFilename(
          posterData.canonicalUrl,
          posterData.title
        );
        const file = new File([blob], filename, { type: 'image/png' });
        const prepared: PreparedEventPoster = {
          blob,
          file,
          filename,
          posterData,
        };
        cached = prepared;
        return prepared;
      })().finally(() => {
        pending = null;
      });

      return pending;
    },
  };
}
