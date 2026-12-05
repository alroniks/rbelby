import { describe, expect, it, vi } from 'vitest';
import {
  buildResultPosterCopy,
  buildResultPosterFilename,
  drawResultPoster,
  resolveCoverCorsMode,
  RESULT_POSTER_DIMENSIONS,
  type ResultPosterData,
} from './result-share-poster';

function createMockContext() {
  const textCalls: Array<{ text: string; x: number; y: number }> = [];
  const gradient = { addColorStop: vi.fn() };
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
    measureText: vi.fn((text: string) => ({ width: text.length * 16 })),
    fillText: vi.fn((text: string, x: number, y: number) => {
      textCalls.push({ text, x, y });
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
    },
    strokeStyle: '#ffffff',
    lineWidth: 1,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
    textAlign: 'left' as CanvasTextAlign,
  };

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    textCalls,
    mocks: ctx,
  };
}

describe('result-share-poster helpers', () => {
  it('defines Story 1080x1920 and Post 1080x1350 dimensions', () => {
    expect(RESULT_POSTER_DIMENSIONS.story).toEqual({
      width: 1080,
      height: 1920,
    });
    expect(RESULT_POSTER_DIMENSIONS.post).toEqual({
      width: 1080,
      height: 1350,
    });
  });

  it('builds deterministic filenames per format', () => {
    expect(
      buildResultPosterFilename(
        'https://rbel.by/results/6100000000001',
        'story'
      )
    ).toBe('rbel-result-6100000000001-story.png');
    expect(
      buildResultPosterFilename(
        'https://rbel.by/en/results/6100000000005/',
        'post'
      )
    ).toBe('rbel-result-6100000000005-post.png');
  });

  it('draws Story and Post previews faithfully including status pill and optional cover photo', () => {
    const baseData: ResultPosterData = {
      format: 'story',
      statusLabel: 'Finished',
      riderName: 'Артём Ветрогонов',
      eventName: 'Минская кругосветка 200',
      clubName: 'Eight Cycling Club',
      distanceText: '200 km',
      elevationText: '1,420 m',
      controlsText: '4/4 CP',
      officialTime: '9:02',
      officialTimeLabel: 'official time',
      marginText: '4h 28m in hand',
      homologationNumber: 'BY-2026-200-001',
      dateText: 'Sep 12, 2026',
      canonicalUrl: 'https://rbel.by/results/6100000000001',
    };

    const story = createMockContext();
    drawResultPoster(story.ctx, baseData);
    expect(story.mocks.fillRect).toHaveBeenCalledWith(0, 0, 1080, 1920);
    expect(story.textCalls.some((c) => c.text === 'FINISHED')).toBe(true);
    expect(story.textCalls.some((c) => c.text === '9:02')).toBe(true);
    expect(story.textCalls.some((c) => c.text === 'rbel.by')).toBe(true);

    const fakeCover = {
      width: 1600,
      height: 900,
    } as unknown as CanvasImageSource;
    const post = createMockContext();
    drawResultPoster(
      post.ctx,
      {
        ...baseData,
        format: 'post',
        statusLabel: 'Live',
        officialTime: '7:45',
      },
      { cover: fakeCover }
    );
    expect(post.mocks.fillRect).toHaveBeenCalledWith(0, 0, 1080, 1350);
    expect(post.mocks.drawImage).toHaveBeenCalled();
    expect(post.textCalls.some((c) => c.text === 'LIVE')).toBe(true);
    expect(post.textCalls.some((c) => c.text === '7:45')).toBe(true);
    expect(story.textCalls.some((c) => c.text === 'Sep 12, 2026, 200 km')).toBe(
      true
    );
    expect(
      story.textCalls.some(
        (c) => c.text === 'Eight Cycling Club, Powered by Brevly'
      )
    ).toBe(true);
    expect(
      story.textCalls.some(
        (c) => c.text.includes('1,420 m') || c.text.includes('BY-2026-200-001')
      )
    ).toBe(false);
    expect(post.textCalls.some((c) => c.text === 'Sep 12, 2026, 200 km')).toBe(
      true
    );
  });

  it('derives unified preview/export copy and resolves CORS mode for protocol-relative and cross-origin URLs', () => {
    expect(
      buildResultPosterCopy({
        statusLabel: 'Finished',
        dateText: 'Sep 12, 2026',
        distanceText: '200 km',
        officialTimeLabel: 'official time',
        marginText: '4h 28m in hand',
        clubName: 'Eight Cycling Club',
        poweredByLabel: 'Powered by',
      })
    ).toEqual({
      statusText: 'FINISHED',
      metaLine: 'Sep 12, 2026, 200 km',
      timeSubLine: 'official time, 4h 28m in hand',
      footerMeta: 'Eight Cycling Club, Powered by Brevly',
    });

    expect(
      resolveCoverCorsMode(
        '//127.0.0.1:4322/cover.jpg',
        'http://localhost:4321'
      )
    ).toBe('anonymous');
    expect(
      resolveCoverCorsMode(
        'https://cdn.brevly.app/cover.jpg',
        'https://rbel.by'
      )
    ).toBe('anonymous');
    expect(
      resolveCoverCorsMode('/images/cover.jpg', 'http://localhost:4321')
    ).toBeUndefined();
    expect(
      resolveCoverCorsMode('data:image/png;base64,AAAA', 'https://rbel.by')
    ).toBeUndefined();
  });
});
