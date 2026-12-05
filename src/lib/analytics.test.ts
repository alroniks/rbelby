import { describe, expect, it, vi } from 'vitest';
import {
  captureCopyShare,
  captureGlassEvent,
  glassEventAttrs,
} from './analytics';

describe('glassEventAttrs', () => {
  it('builds data-glass-event and hyphenated data-glass-prop-* attributes', () => {
    expect(
      glassEventAttrs('registration_clicked', {
        event_id: '4695977307963',
        event_type: 'brevet',
        source: 'action_card',
        locale: 'ru',
      })
    ).toEqual({
      'data-glass-event': 'registration_clicked',
      'data-glass-prop-event-id': '4695977307963',
      'data-glass-prop-event-type': 'brevet',
      'data-glass-prop-source': 'action_card',
      'data-glass-prop-locale': 'ru',
    });
  });

  it('omits empty, null, and undefined properties and stringifies numbers', () => {
    expect(
      glassEventAttrs('gpx_downloaded', {
        track_id: 'trk-1',
        distance_km: 200,
        empty: '',
        missing: undefined,
        nothing: null,
      })
    ).toEqual({
      'data-glass-event': 'gpx_downloaded',
      'data-glass-prop-track-id': 'trk-1',
      'data-glass-prop-distance-km': '200',
    });
  });
});

describe('captureGlassEvent', () => {
  it('returns false when window.glass.capture is unavailable', () => {
    expect(captureGlassEvent('search_submitted', { source: 'form' }, {})).toBe(
      false
    );
    expect(
      captureGlassEvent('search_submitted', { source: 'form' }, undefined)
    ).toBe(false);
  });

  it('forwards normalized string props to window.glass.capture', () => {
    const capture = vi.fn();
    const win = { glass: { capture } };

    expect(
      captureGlassEvent(
        'search_submitted',
        { source: 'form', tab: 'events', empty: '' },
        win
      )
    ).toBe(true);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith('search_submitted', {
      source: 'form',
      tab: 'events',
    });
  });
});

describe('captureCopyShare', () => {
  it('captures content_shared with copy_link metadata from dataset', () => {
    const capture = vi.fn();
    const win = { glass: { capture } };

    expect(
      captureCopyShare(
        {
          dataset: {
            shareTarget: 'event',
            shareEventId: '4695977307963',
            shareClubId: '2100000000001',
            shareLocale: 'ru',
          },
        },
        win
      )
    ).toBe(true);
    expect(capture).toHaveBeenCalledWith('content_shared', {
      target: 'event',
      method: 'copy_link',
      event_id: '4695977307963',
      club_id: '2100000000001',
      locale: 'ru',
    });
  });
});
