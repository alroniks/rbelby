import { describe, expect, it, vi } from 'vitest';
import {
  buildResultPosterFilename,
  drawResultPoster,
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

  it('draws Story and Post layouts within bounds', () => {
    const baseData: ResultPosterData = {
      format: 'story',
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
    expect(story.textCalls.some((c) => c.text === '9:02')).toBe(true);
    expect(story.textCalls.some((c) => c.text === 'BY-2026-200-001')).toBe(
      true
    );

    const post = createMockContext();
    drawResultPoster(post.ctx, { ...baseData, format: 'post' });
    expect(post.mocks.fillRect).toHaveBeenCalledWith(0, 0, 1080, 1350);
    expect(
      post.textCalls.some((c) => c.text === 'rbel.by/results/6100000000001')
    ).toBe(true);
  });
});
