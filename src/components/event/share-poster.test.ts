import { describe, expect, it, vi } from 'vitest';
import {
  buildPosterFilename,
  canSharePosterFiles,
  createPosterStore,
  drawEventStoryPoster,
  fitPosterTitle,
  formatShortShareUrl,
  POSTER_HEIGHT,
  POSTER_WIDTH,
  wrapCanvasText,
  type EventPosterData,
} from './share-poster';

function createMockCanvasContext() {
  const textCalls: Array<{ text: string; x: number; y: number; font: string }> =
    [];
  const fillStyles: unknown[] = [];

  const gradient = {
    addColorStop: vi.fn(),
  };

  let currentFont = '400 24px sans-serif';
  let currentFillStyle: unknown = '#000000';

  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arcTo: vi.fn(),
    roundRect: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient),
    measureText: vi.fn((text: string) => {
      const sizeMatch = /(\d+(?:\.\d+)?)px/.exec(currentFont);
      const px = sizeMatch ? Number(sizeMatch[1]) : 24;
      return { width: text.length * px * 0.56 };
    }),
    fillText: vi.fn((text: string, x: number, y: number) => {
      textCalls.push({ text, x, y, font: currentFont });
    }),
    get font() {
      return currentFont;
    },
    set font(value: string) {
      currentFont = value;
    },
    get fillStyle() {
      return currentFillStyle;
    },
    set fillStyle(value: unknown) {
      currentFillStyle = value;
      fillStyles.push(value);
    },
    strokeStyle: '#ffffff',
    lineWidth: 1,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
    textAlign: 'left' as CanvasTextAlign,
    globalAlpha: 1,
  };

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    textCalls,
    fillStyles,
    mocks: ctx,
  };
}

describe('share-poster helpers', () => {
  it('defines 1080x1920 9:16 story dimensions', () => {
    expect(POSTER_WIDTH).toBe(1080);
    expect(POSTER_HEIGHT).toBe(1920);
  });

  it('builds deterministic .png filenames from canonical URL or fallback title', () => {
    expect(
      buildPosterFilename('https://rbel.by/events/4100000000001', 'Минский 200')
    ).toBe('rbel-event-4100000000001.png');

    expect(
      buildPosterFilename(
        'https://rbel.by/be/events/4100000000005/',
        'Нёманская сотка'
      )
    ).toBe('rbel-event-4100000000005.png');

    expect(
      buildPosterFilename('https://rbel.by/en/calendar', 'Spring Minsk 200!')
    ).toBe('rbel-event-spring-minsk-200.png');
  });

  it('formats canonical URLs as clean short labels', () => {
    expect(
      formatShortShareUrl('https://www.rbel.by/be/events/4100000000005/?x=1#s')
    ).toBe('rbel.by/be/events/4100000000005');

    expect(formatShortShareUrl('https://rbel.by/events/4100000000001')).toBe(
      'rbel.by/events/4100000000001'
    );
  });

  it('wraps text within maxWidth and truncates cleanly when maxLines is reached', () => {
    const measure = (text: string) => text.length * 10;
    expect(wrapCanvasText(measure, 'Alpha Beta Gamma Delta', 100)).toEqual([
      'Alpha Beta',
      'Gamma',
      'Delta',
    ]);

    const truncated = wrapCanvasText(
      measure,
      'One Two Three Four Five Six',
      90,
      2
    );
    expect(truncated).toHaveLength(2);
    expect(truncated[1]?.endsWith('…')).toBe(true);
    expect(measure(truncated[1] ?? '')).toBeLessThanOrEqual(90);

    const longWord = wrapCanvasText(measure, 'SUPERRANDONNEURBELARUS', 80, 3);
    expect(longWord.length).toBeLessThanOrEqual(3);
    for (const line of longWord) {
      expect(measure(line)).toBeLessThanOrEqual(80);
    }
  });

  it('shrinks poster title font size when a long title exceeds maxLines at 96px', () => {
    const measure = (text: string, fontSize: number) =>
      text.length * fontSize * 0.6;

    const shortFit = fitPosterTitle(measure, 'МИНСКАЯ ВЯСНА 200', 900, 4);
    expect(shortFit.fontSize).toBe(96);
    expect(shortFit.lines.length).toBeLessThanOrEqual(2);

    const longTitle =
      'БОЛЬШОЙ ОСЕННИЙ МАРАФОН ПО ЦЕНТРАЛЬНОЙ БЕЛАРУСИ И НАРОЧАНСКОМУ КРАЮ 600 КМ';
    const longFit = fitPosterTitle(measure, longTitle, 900, 4);
    expect(longFit.fontSize).toBeLessThan(96);
    expect(longFit.fontSize).toBeGreaterThanOrEqual(56);
    expect(longFit.lines.length).toBeLessThanOrEqual(4);
  });

  it('draws every key poster element on the 1080x1920 canvas', () => {
    const { ctx, textCalls, mocks } = createMockCanvasContext();
    const data: EventPosterData = {
      title: 'Минская весна',
      typeBadge: 'BRM · ACP',
      dateText: 'сб, 15 мая',
      distancesText: '200 · 300 км',
      distanceLabel: 'Дистанция',
      clubName: 'Сябры Рандоннёры',
      clubCode: 'ACP 540001',
      canonicalUrl: 'https://rbel.by/events/4100000000001',
      brandName: 'Белорусские Рандоннёры',
      poweredByLabel: 'Работает на',
      headingFont: 'Overpass, sans-serif',
      bodyFont: 'Montserrat, sans-serif',
    };

    drawEventStoryPoster(ctx, data);

    const renderedText = textCalls.map((call) => call.text);
    expect(mocks.fillRect).toHaveBeenCalledWith(0, 0, 1080, 1920);
    expect(renderedText).toContain('RBEL.BY');
    expect(renderedText).toContain('BRM · ACP');
    expect(renderedText).toContain('СБ, 15 МАЯ');
    expect(renderedText.some((t) => t.includes('МИНСКАЯ ВЕСНА'))).toBe(true);
    expect(renderedText).toContain('200 · 300 км');
    expect(renderedText).toContain('Сябры Рандоннёры');
    expect(renderedText).toContain('ACP 540001');
    expect(renderedText).toContain('rbel.by/events/4100000000001');
    expect(renderedText).toContain('Работает на Brevly');
  });

  it('detects native PNG file sharing support safely', () => {
    expect(canSharePosterFiles(undefined)).toBe(false);
    expect(canSharePosterFiles({})).toBe(false);
    expect(
      canSharePosterFiles({
        share: vi.fn(),
        canShare: () => false,
      })
    ).toBe(false);
    expect(
      canSharePosterFiles({
        share: vi.fn(),
        canShare: () => {
          throw new Error('Not supported');
        },
      })
    ).toBe(false);
    expect(
      canSharePosterFiles({
        share: vi.fn(),
        canShare: (data) =>
          Array.isArray(data?.files) &&
          data.files.length === 1 &&
          data.files[0]?.type === 'image/png',
      })
    ).toBe(true);
  });

  it('pre-renders, caches, deduplicates, and retries poster generation', async () => {
    const posterData: EventPosterData = {
      title: 'Минская весна',
      typeBadge: 'BRM',
      distancesText: '200 км',
      clubName: 'Сябры Рандоннёры',
      canonicalUrl: 'https://rbel.by/events/4100000000001',
    };

    const blob = new Blob(['png-bytes'], { type: 'image/png' });
    let failOnce = true;
    let resolveDeferred!: (value: Blob) => void;
    const renderMock = vi.fn(() => {
      if (failOnce) {
        failOnce = false;
        return Promise.reject(new Error('Transient failure'));
      }
      return new Promise<Blob>((resolve) => {
        resolveDeferred = resolve;
      });
    });

    const store = createPosterStore(() => posterData, renderMock);
    expect(store.getReady()).toBeNull();

    // Clears pending state on rejection so callers can retry later
    await expect(store.prepare()).rejects.toThrow('Transient failure');
    expect(store.getReady()).toBeNull();

    // Deduplicates concurrent prepare() calls into one render
    const p1 = store.prepare();
    const p2 = store.prepare();
    expect(renderMock).toHaveBeenCalledTimes(2);
    resolveDeferred(blob);

    const [ready1, ready2] = await Promise.all([p1, p2]);
    expect(ready1).toBe(ready2);
    expect(ready1.filename).toBe('rbel-event-4100000000001.png');
    expect(ready1.file.type).toBe('image/png');
    expect(store.getReady()).toBe(ready1);

    // Subsequent prepare() returns cached poster without re-rendering
    await expect(store.prepare()).resolves.toBe(ready1);
    expect(renderMock).toHaveBeenCalledTimes(2);
  });
});
