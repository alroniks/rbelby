import {
  drawRoundedRectPath,
  ensureCanvasFonts,
  loadImageWithTimeout,
  wrapCanvasText,
  type DrawPosterOptions,
  type RenderPosterBlobOptions,
} from '../event/share-poster';

export type ResultPosterFormat = 'story' | 'post';

export const RESULT_POSTER_DIMENSIONS: Record<
  ResultPosterFormat,
  { width: number; height: number }
> = {
  story: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
};

const COLOR_TOP = '#014c9e';
const COLOR_MID = '#1b3f33';
const COLOR_DEEP = '#12352a';
const COLOR_LIME = '#ceef79';
const COLOR_WHITE = '#ffffff';

export interface ResultPosterData {
  format: ResultPosterFormat;
  statusLabel: string;
  riderName: string;
  eventName: string;
  clubName?: string;
  coverImageUrl?: string;
  distanceText: string;
  elevationText?: string;
  controlsText?: string;
  officialTime: string;
  officialTimeLabel: string;
  marginText?: string;
  homologationNumber?: string;
  dateText?: string;
  canonicalUrl: string;
  brandName?: string;
  poweredByLabel?: string;
  headingFont?: string;
  bodyFont?: string;
}

export interface DrawResultPosterOptions extends DrawPosterOptions {
  cover?: CanvasImageSource | null;
  coverWidth?: number;
  coverHeight?: number;
}

export interface ResultPosterCopy {
  statusText: string;
  metaLine: string;
  timeSubLine: string;
  footerMeta: string;
}

/** Derives shared localized copy lines used by both ShareStudio live previews and Canvas exports. */
export function buildResultPosterCopy(
  data: Pick<
    ResultPosterData,
    | 'statusLabel'
    | 'dateText'
    | 'distanceText'
    | 'officialTimeLabel'
    | 'marginText'
    | 'clubName'
    | 'poweredByLabel'
  >
): ResultPosterCopy {
  const powered = `${(data.poweredByLabel || 'Powered by').trim()} Brevly`;
  return {
    statusText: (data.statusLabel || '').trim().toUpperCase(),
    metaLine: [data.dateText, data.distanceText]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(', '),
    timeSubLine: [data.officialTimeLabel, data.marginText]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(', '),
    footerMeta: [data.clubName, powered]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(', '),
  };
}

/**
 * Resolves the required `crossOrigin` attribute after resolving relative/protocol-relative URLs
 * against `currentOrigin`, so cross-origin covers never load opaquely and taint the export canvas.
 */
export function resolveCoverCorsMode(
  url: string,
  currentOrigin: string = typeof window !== 'undefined' &&
  window.location?.origin
    ? window.location.origin
    : 'https://rbel.by'
): 'anonymous' | undefined {
  try {
    const resolved = new URL(url, currentOrigin);
    if (
      resolved.protocol === 'data:' ||
      resolved.protocol === 'blob:' ||
      resolved.origin === currentOrigin
    ) {
      return undefined;
    }
    return 'anonymous';
  } catch {
    return 'anonymous';
  }
}

function loadCoverImageWithTimeout(
  url: string,
  timeoutMs: number
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const corsMode = resolveCoverCorsMode(url);
    if (corsMode) {
      img.crossOrigin = corsMode;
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

function getSourceDimensions(
  img: CanvasImageSource,
  fallbackW?: number,
  fallbackH?: number
): { width: number; height: number } {
  const candidate = img as {
    naturalWidth?: number;
    naturalHeight?: number;
    videoWidth?: number;
    videoHeight?: number;
    width?: number;
    height?: number;
  };
  const width =
    candidate.naturalWidth ||
    candidate.videoWidth ||
    candidate.width ||
    fallbackW ||
    0;
  const height =
    candidate.naturalHeight ||
    candidate.videoHeight ||
    candidate.height ||
    fallbackH ||
    0;
  return { width, height };
}

/** Builds a clean PNG filename for an exported ride-result Story or Post poster. */
export function buildResultPosterFilename(
  canonicalUrl: string,
  format: ResultPosterFormat
): string {
  const idMatch = /\/results\/(\d+)/.exec(canonicalUrl);
  const id = idMatch?.[1] ?? 'finish';
  return `rbel-result-${id}-${format}.png`;
}

/**
 * Draws a 1080x1920 (`story`) or 1080x1350 (`post`) ride-result poster onto a 2D canvas,
 * matching the live Pencil `oTBjH` / `G7cFJi` previews (optional cover photo + pine-deep scrim,
 * `rbel.by` header, lime status pill, event name, date/distance metadata, hero time, and rider footer).
 */
export function drawResultPoster(
  ctx: CanvasRenderingContext2D,
  data: ResultPosterData,
  options: DrawResultPosterOptions = {}
): void {
  const { width, height } = RESULT_POSTER_DIMENSIONS[data.format];
  const isStory = data.format === 'story';
  const headingFont = data.headingFont || 'Overpass, sans-serif';
  const bodyFont = data.bodyFont || 'Montserrat, sans-serif';
  const padX = isStory ? 80 : 72;
  const padTop = isStory ? 96 : 72;
  const padBottom = isStory ? 96 : 72;
  const contentW = width - padX * 2;

  ctx.fillStyle = COLOR_DEEP;
  ctx.fillRect(0, 0, width, height);

  if (options.cover) {
    const dims = getSourceDimensions(
      options.cover,
      options.coverWidth,
      options.coverHeight
    );
    if (dims.width > 0 && dims.height > 0) {
      const scale = Math.max(width / dims.width, height / dims.height);
      const drawW = dims.width * scale;
      const drawH = dims.height * scale;
      const drawX = (width - drawW) / 2;
      const drawY = (height - drawH) / 2;
      ctx.drawImage(options.cover, drawX, drawY, drawW, drawH);
    } else {
      ctx.drawImage(options.cover, 0, 0, width, height);
    }

    const scrim = ctx.createLinearGradient(0, 0, 0, height);
    scrim.addColorStop(0, 'rgba(18, 53, 42, 0.22)');
    scrim.addColorStop(0.48, 'rgba(18, 53, 42, 0.58)');
    scrim.addColorStop(0.76, 'rgba(18, 53, 42, 0.94)');
    scrim.addColorStop(1, 'rgba(18, 53, 42, 0.96)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
  } else {
    const baseGradient = ctx.createLinearGradient(0, 0, width, height);
    baseGradient.addColorStop(0, COLOR_TOP);
    baseGradient.addColorStop(0.55, COLOR_MID);
    baseGradient.addColorStop(1, COLOR_DEEP);
    ctx.fillStyle = baseGradient;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(
      width - 150,
      210,
      20,
      width - 150,
      210,
      620
    );
    glow.addColorStop(0, 'rgba(206, 239, 121, 0.22)');
    glow.addColorStop(1, 'rgba(206, 239, 121, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  // Top bar: rbel-icon plate + `rbel.by`
  const plateW = isStory ? 136 : 114;
  const plateH = isStory ? 104 : 88;
  if (options.icon) {
    const iconDims = getSourceDimensions(options.icon, plateW, plateH);
    if (iconDims.width > 0 && iconDims.height > 0) {
      const ratio = Math.min(plateW / iconDims.width, plateH / iconDims.height);
      const iconW = iconDims.width * ratio;
      const iconH = iconDims.height * ratio;
      ctx.drawImage(
        options.icon,
        padX,
        padTop + (plateH - iconH) / 2,
        iconW,
        iconH
      );
    } else {
      ctx.drawImage(options.icon, padX, padTop, plateW, plateH);
    }
  } else {
    drawRoundedRectPath(ctx, padX, padTop, plateW, plateH, 16);
    ctx.fillStyle = COLOR_LIME;
    ctx.fill();
    ctx.fillStyle = COLOR_DEEP;
    ctx.font = `900 ${isStory ? 44 : 36}px ${headingFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RB', padX + plateW / 2, padTop + plateH / 2 + 2);
  }

  ctx.fillStyle = COLOR_WHITE;
  ctx.font = `700 ${isStory ? 44 : 38}px ${bodyFont}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('rbel.by', width - padX, padTop + plateH / 2);

  const { statusText, metaLine, timeSubLine, footerMeta } =
    buildResultPosterCopy(data);

  // Bottom bar layout first so middle block centers cleanly between top and bottom
  const riderFontSize = isStory ? 60 : 52;
  ctx.font = `900 ${riderFontSize}px ${headingFont}`;
  const riderLines = wrapCanvasText(
    (t) => ctx.measureText(t).width,
    data.riderName.toUpperCase(),
    contentW,
    2
  );
  const riderLineH = Math.round(riderFontSize * 1.15);
  const footerMetaH = footerMeta ? (isStory ? 44 : 38) : 0;
  const bottomTopPad = isStory ? 44 : 36;
  const bottomBlockH =
    bottomTopPad +
    riderLines.length * riderLineH +
    (footerMeta ? 14 + footerMetaH : 0);
  const bottomDividerY = height - padBottom - bottomBlockH;

  ctx.beginPath();
  ctx.moveTo(padX, bottomDividerY);
  ctx.lineTo(width - padX, bottomDividerY);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = isStory ? 3 : 2.5;
  ctx.stroke();

  let bottomCursorY = bottomDividerY + bottomTopPad;
  ctx.fillStyle = COLOR_WHITE;
  ctx.font = `900 ${riderFontSize}px ${headingFont}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const line of riderLines) {
    ctx.fillText(line, padX, bottomCursorY);
    bottomCursorY += riderLineH;
  }

  if (footerMeta) {
    bottomCursorY += 12;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.font = `500 ${isStory ? 36 : 32}px ${bodyFont}`;
    const footerLine =
      wrapCanvasText(
        (t) => ctx.measureText(t).width,
        footerMeta,
        contentW,
        1
      )[0] ?? footerMeta;
    ctx.fillText(footerLine, padX, bottomCursorY);
  }

  // Middle block: Status pill -> Event name -> Meta -> Hero time -> Time label
  const statusFontSize = isStory ? 36 : 32;
  ctx.font = `800 ${statusFontSize}px ${bodyFont}`;
  const pillPadX = isStory ? 36 : 30;
  const pillH = isStory ? 68 : 60;
  const pillW = Math.min(
    contentW,
    Math.ceil(ctx.measureText(statusText).width) + pillPadX * 2
  );

  const eventFontSize = isStory ? 104 : 88;
  ctx.font = `900 ${eventFontSize}px ${headingFont}`;
  const eventLines = wrapCanvasText(
    (t) => ctx.measureText(t).width,
    data.eventName.toUpperCase(),
    contentW,
    3
  );
  const eventLineH = Math.round(eventFontSize * 1.02);

  const metaFontSize = isStory ? 44 : 38;
  ctx.font = `600 ${metaFontSize}px ${bodyFont}`;
  const metaLines = metaLine
    ? wrapCanvasText((t) => ctx.measureText(t).width, metaLine, contentW, 2)
    : [];
  const metaLineH = Math.round(metaFontSize * 1.3);

  let heroFontSize = isStory ? 248 : 204;
  while (heroFontSize > 110) {
    ctx.font = `900 ${heroFontSize}px ${headingFont}`;
    if (ctx.measureText(data.officialTime).width <= contentW) break;
    heroFontSize -= 12;
  }
  const heroLineH = Math.round(heroFontSize * 0.96);

  const subFontSize = isStory ? 40 : 34;
  ctx.font = `600 ${subFontSize}px ${bodyFont}`;
  const subLines = timeSubLine
    ? wrapCanvasText((t) => ctx.measureText(t).width, timeSubLine, contentW, 2)
    : [];
  const subLineH = Math.round(subFontSize * 1.3);

  const gapAfterPill = isStory ? 36 : 28;
  const gapAfterEvent = isStory ? 28 : 22;
  const gapBeforeHero =
    metaLines.length > 0 ? (isStory ? 44 : 32) : isStory ? 32 : 24;
  const gapAfterHero = isStory ? 24 : 18;

  const middleHeight =
    (statusText ? pillH + gapAfterPill : 0) +
    eventLines.length * eventLineH +
    gapAfterEvent +
    metaLines.length * metaLineH +
    gapBeforeHero +
    heroLineH +
    (subLines.length > 0 ? gapAfterHero + subLines.length * subLineH : 0);

  const zoneTop = padTop + plateH + (isStory ? 72 : 48);
  const zoneBottom = bottomDividerY - (isStory ? 64 : 44);
  let y = Math.max(
    zoneTop,
    Math.round(zoneTop + (zoneBottom - zoneTop - middleHeight) * 0.52)
  );

  if (statusText) {
    drawRoundedRectPath(ctx, padX, y, pillW, pillH, 999);
    ctx.fillStyle = COLOR_LIME;
    ctx.fill();
    ctx.fillStyle = COLOR_MID;
    ctx.font = `800 ${statusFontSize}px ${bodyFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const clippedStatus =
      wrapCanvasText(
        (t) => ctx.measureText(t).width,
        statusText,
        pillW - pillPadX,
        1
      )[0] ?? statusText;
    ctx.fillText(clippedStatus, padX + pillW / 2, y + pillH / 2 + 1);
    y += pillH + gapAfterPill;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = COLOR_WHITE;
  ctx.font = `900 ${eventFontSize}px ${headingFont}`;
  for (const line of eventLines) {
    ctx.fillText(line, padX, y);
    y += eventLineH;
  }
  y += gapAfterEvent;

  if (metaLines.length > 0) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = `600 ${metaFontSize}px ${bodyFont}`;
    for (const line of metaLines) {
      ctx.fillText(line, padX, y);
      y += metaLineH;
    }
  }
  y += gapBeforeHero;

  ctx.fillStyle = COLOR_LIME;
  ctx.font = `900 ${heroFontSize}px ${headingFont}`;
  ctx.fillText(data.officialTime, padX, y);
  y += heroLineH;

  if (subLines.length > 0) {
    y += gapAfterHero;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = `600 ${subFontSize}px ${bodyFont}`;
    for (const line of subLines) {
      ctx.fillText(line, padX, y);
      y += subLineH;
    }
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/** Renders a 1080x1920 (`story`) or 1080x1350 (`post`) result poster as a PNG Blob. */
export async function renderResultPosterBlob(
  data: ResultPosterData,
  options: RenderPosterBlobOptions = {}
): Promise<Blob> {
  const { width, height } = RESULT_POSTER_DIMENSIONS[data.format];
  const timeoutMs = options.timeoutMs ?? 1500;
  const iconPromise = loadImageWithTimeout(
    options.iconUrl ?? '/rbel-icon.png',
    timeoutMs
  );
  const coverPromise = data.coverImageUrl
    ? loadCoverImageWithTimeout(data.coverImageUrl, timeoutMs)
    : Promise.resolve(null);

  await ensureCanvasFonts(data.headingFont, data.bodyFont);
  const [icon, cover] = await Promise.all([iconPromise, coverPromise]);

  const renderCanvasBlob = (coverSource: CanvasImageSource | null) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return Promise.reject(new Error('Could not acquire 2D canvas context'));
    }

    drawResultPoster(ctx, data, { icon, cover: coverSource });

    if (typeof ctx.getImageData === 'function') {
      // Probe 1px before exporting so any cross-origin taint triggers the safe fallback background.
      ctx.getImageData(0, 0, 1, 1);
    }

    return new Promise<Blob>((resolve, reject) => {
      try {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Failed to export PNG poster blob'));
        }, 'image/png');
      } catch (err) {
        reject(err);
      }
    });
  };

  if (cover) {
    try {
      return await renderCanvasBlob(cover);
    } catch {
      return renderCanvasBlob(null);
    }
  }

  return renderCanvasBlob(null);
}
