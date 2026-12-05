export type GlassEventName =
  | 'registration_clicked'
  | 'club_join_clicked'
  | 'telegram_alerts_clicked'
  | 'sign_in_clicked'
  | 'gpx_downloaded'
  | 'content_shared'
  | 'search_submitted';

export type GlassPropValue = string | number | boolean | undefined | null;
export type GlassProps = Record<string, GlassPropValue>;

declare global {
  interface Window {
    glass?: {
      capture?: (event: string, props?: Record<string, string>) => void;
    };
  }
}

function normalizeProps(props?: GlassProps): Record<string, string> {
  const normalized: Record<string, string> = {};
  if (!props) return normalized;

  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === '') continue;
    normalized[key] = String(value);
  }
  return normalized;
}

/**
 * Builds `data-glass-event` and `data-glass-prop-*` attributes for Dataflare's
 * declarative click capture (`s.js` converts hyphens in prop names to underscores).
 */
export function glassEventAttrs(
  event: GlassEventName,
  props?: GlassProps
): Record<string, string> {
  const attrs: Record<string, string> = {
    'data-glass-event': event,
  };

  for (const [key, value] of Object.entries(normalizeProps(props))) {
    const attrKey = `data-glass-prop-${key.replaceAll('_', '-')}`;
    attrs[attrKey] = value;
  }

  return attrs;
}

/**
 * Captures a custom Dataflare event programmatically when `window.glass` is loaded.
 */
export function captureGlassEvent(
  event: GlassEventName,
  props?: GlassProps,
  win: Pick<Window, 'glass'> | undefined = typeof window !== 'undefined'
    ? window
    : undefined
): boolean {
  const glass = win?.glass;
  if (!glass || typeof glass.capture !== 'function') {
    return false;
  }

  glass.capture(event, normalizeProps(props));
  return true;
}

/**
 * Captures a `content_shared` (`method: 'copy_link'`) event from a copy button's
 * `data-share-*` attributes after a clipboard write has succeeded.
 */
export function captureCopyShare(
  el: { dataset: Record<string, string | undefined> },
  win: Pick<Window, 'glass'> | undefined = typeof window !== 'undefined'
    ? window
    : undefined
): boolean {
  return captureGlassEvent(
    'content_shared',
    {
      target: el.dataset.shareTarget,
      method: 'copy_link',
      event_id: el.dataset.shareEventId,
      club_id: el.dataset.shareClubId,
      rider_id: el.dataset.shareRiderId,
      locale: el.dataset.shareLocale,
    },
    win
  );
}
