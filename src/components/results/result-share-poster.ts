import {
  drawRoundedRectPath,
  ensureCanvasFonts,
  formatShortShareUrl,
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
  riderName: string;
  eventName: string;
  clubName?: string;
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
  headingFont?: string;
  bodyFont?: string;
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

/** Draws a 1080x1920 (`story`) or 1080x1350 (`post`) ride-result poster onto a 2D canvas. */
export function drawResultPoster(
  ctx: CanvasRenderingContext2D,
  data: ResultPosterData,
  options: DrawPosterOptions = {}
): void {
  const { width, height } = RESULT_POSTER_DIMENSIONS[data.format];
  const isStory = data.format === 'story';
  const headingFont = data.headingFont || 'Overpass, sans-serif';
  const bodyFont = data.bodyFont || 'Montserrat, sans-serif';
  const padX = 88;
  const topY = isStory ? 140 : 96;
  const bottomY = isStory ? height - 140 : height - 92;
  const contentW = width - padX * 2;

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

  // Header brand + homologation pill
  const badgeSize = 68;
  if (options.icon) {
    ctx.save();
    drawRoundedRectPath(ctx, padX, topY, badgeSize, badgeSize, 16);
    ctx.clip();
    ctx.drawImage(options.icon, padX, topY, badgeSize, badgeSize);
    ctx.restore();
  } else {
    drawRoundedRectPath(ctx, padX, topY, badgeSize, badgeSize, 16);
    ctx.fillStyle = COLOR_LIME;
    ctx.fill();
    ctx.fillStyle = COLOR_DEEP;
    ctx.font = `900 26px ${headingFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RB', padX + badgeSize / 2, topY + badgeSize / 2);
  }

  ctx.fillStyle = COLOR_WHITE;
  ctx.font = `700 22px ${bodyFont}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    (data.brandName || 'Randonneurs Belarus').toUpperCase(),
    padX + badgeSize + 22,
    topY + badgeSize / 2
  );

  if (data.homologationNumber) {
    ctx.font = `800 20px ${headingFont}`;
    const pillW =
      Math.ceil(ctx.measureText(data.homologationNumber).width) + 40;
    const pillH = 48;
    const pillX = width - padX - pillW;
    const pillY = topY + (badgeSize - pillH) / 2;
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 999);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = COLOR_LIME;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      data.homologationNumber,
      pillX + pillW / 2,
      pillY + pillH / 2 + 1
    );
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  let cursorY = topY + (isStory ? 180 : 128);

  if (data.dateText) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = `700 22px ${bodyFont}`;
    ctx.fillText(data.dateText.toUpperCase(), padX, cursorY);
    cursorY += 42;
  }

  ctx.font = `900 48px ${headingFont}`;
  ctx.fillStyle = COLOR_WHITE;
  const riderLines = wrapCanvasText(
    (t) => ctx.measureText(t).width,
    data.riderName.toUpperCase(),
    contentW,
    2
  );
  for (const line of riderLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += 56;
  }

  cursorY += 12;
  ctx.font = `800 58px ${headingFont}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  const eventLines = wrapCanvasText(
    (t) => ctx.measureText(t).width,
    data.eventName.toUpperCase(),
    contentW,
    3
  );
  for (const line of eventLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += 66;
  }

  // Official time hero block
  const statsBoxHeight = 200;
  const statsBoxY = bottomY - 96 - statsBoxHeight;
  const heroTimeBlockY = isStory
    ? Math.max(cursorY + 64, (cursorY + statsBoxY) / 2 - 140)
    : Math.max(cursorY + 36, statsBoxY - 260);

  ctx.fillStyle = COLOR_LIME;
  ctx.font = `900 ${isStory ? 168 : 148}px ${headingFont}`;
  ctx.fillText(data.officialTime, padX, heroTimeBlockY);

  const subLabel = data.marginText
    ? `${data.officialTimeLabel} — ${data.marginText}`
    : data.officialTimeLabel;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
  ctx.font = `700 26px ${bodyFont}`;
  ctx.fillText(
    subLabel.toUpperCase(),
    padX,
    heroTimeBlockY + (isStory ? 176 : 154)
  );

  // Summary card
  drawRoundedRectPath(ctx, padX, statsBoxY, contentW, statsBoxHeight, 26);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const stats = [
    data.distanceText,
    data.elevationText,
    data.controlsText,
    data.clubName,
  ].filter((v): v is string => Boolean(v && v.trim()));

  const colW = contentW / Math.max(1, Math.min(stats.length, 3));
  stats.slice(0, 3).forEach((stat, idx) => {
    const x = padX + 40 + idx * colW;
    ctx.fillStyle = idx === 0 ? COLOR_LIME : COLOR_WHITE;
    ctx.font = `900 38px ${headingFont}`;
    const line =
      wrapCanvasText((t) => ctx.measureText(t).width, stat, colW - 48, 1)[0] ??
      stat;
    ctx.fillText(line, x, statsBoxY + 46);
  });

  if (data.clubName) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = `600 24px ${bodyFont}`;
    ctx.fillText(
      wrapCanvasText(
        (t) => ctx.measureText(t).width,
        data.clubName,
        contentW - 80,
        1
      )[0] ?? data.clubName,
      padX + 40,
      statsBoxY + 124
    );
  }

  // Footer
  const footerDividerY = bottomY - 56;
  ctx.beginPath();
  ctx.moveTo(padX, footerDividerY);
  ctx.lineTo(width - padX, footerDividerY);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.font = `600 24px ${bodyFont}`;
  ctx.fillText(
    formatShortShareUrl(data.canonicalUrl),
    padX,
    footerDividerY + 22
  );

  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.textAlign = 'right';
  ctx.fillText('Brevly', width - padX, footerDividerY + 22);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/** Renders a 1080x1920 (`story`) or 1080x1350 (`post`) result poster as a PNG Blob. */
export async function renderResultPosterBlob(
  data: ResultPosterData,
  options: RenderPosterBlobOptions = {}
): Promise<Blob> {
  const { width, height } = RESULT_POSTER_DIMENSIONS[data.format];
  const iconPromise = loadImageWithTimeout(
    options.iconUrl ?? '/rbel-icon.png',
    options.timeoutMs ?? 1500
  );

  await ensureCanvasFonts(data.headingFont, data.bodyFont);
  const icon = await iconPromise;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }

  drawResultPoster(ctx, data, { icon });

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to export PNG poster blob'));
    }, 'image/png');
  });
}
