export interface ViewTransitionLike {
  ready?: Promise<unknown>;
  finished?: Promise<unknown>;
}

export interface ViewTransitionDocument {
  startViewTransition?: (
    ...args: unknown[]
  ) => ViewTransitionLike | null | undefined;
}

const GUARDED_MARKER = Symbol.for('rbel.viewTransitionGuarded');
const SCROLL_PRESERVATION_MARKER = Symbol.for('rbel.filterScrollPreserved');

export interface FilterScrollSourceElement {
  tagName?: string;
  isConnected?: boolean;
  getAttribute?: (name: string) => string | null;
  hasAttribute?: (name: string) => boolean;
  closest?: (selector: string) => any;
  querySelector?: (selector: string) => FilterScrollSourceElement | null;
  matches?: (selector: string) => boolean;
  getBoundingClientRect?: () => { top: number };
  focus?: (options?: { preventScroll?: boolean }) => void;
}

export interface FilterScrollCheckParams {
  from: URL;
  to: URL;
  navigationType: string;
  sourceElement?: FilterScrollSourceElement | null;
}

export interface FilterScrollNode {
  nodeType?: number;
  nodeValue?: string | null;
  data?: string;
  textContent?: string | null;
  parentNode?: FilterScrollNode | null;
  previousSibling?: FilterScrollNode | null;
  getAttribute?: (name: string) => string | null;
  before?: (...nodes: unknown[]) => void;
  remove?: () => void;
}

export interface FilterScrollDocument {
  activeElement?: FilterScrollSourceElement | null;
  body?:
    | (FilterScrollSourceElement & {
        style?: { minHeight?: string };
      })
    | null;
  documentElement?:
    | (FilterScrollSourceElement & {
        scrollHeight?: number;
        style?: { overflowAnchor?: string };
      })
    | null;
  head?: {
    querySelectorAll?: (selector: string) => ArrayLike<FilterScrollNode>;
  } | null;
  addEventListener?: (type: string, listener: (event: any) => void) => void;
  querySelector?: (selector: string) => FilterScrollSourceElement | null;
  querySelectorAll?: (selector: string) => ArrayLike<FilterScrollNode>;
  createElement?: (tagName: string) => {
    innerHTML: string;
    content: unknown;
  };
  [SCROLL_PRESERVATION_MARKER]?: boolean;
}

export interface FilterScrollWindow {
  scrollX: number;
  scrollY: number;
  innerHeight?: number;
  scrollTo: (options: {
    left: number;
    top: number;
    behavior?: ScrollBehavior;
  }) => void;
  history?: {
    state: unknown;
    replaceState?: (
      data: unknown,
      unused: string,
      url?: string | URL | null
    ) => void;
  };
}

export type FilterScrollFetch = (
  input: string,
  init?: { headers?: Record<string, string>; signal?: AbortSignal }
) => Promise<{
  status: number;
  headers: { get: (name: string) => string | null };
  text: () => Promise<string>;
}>;

export interface FilterScrollObserver {
  observe: (
    target: unknown,
    options?: { childList?: boolean; subtree?: boolean }
  ) => void;
  disconnect: () => void;
}

export type FilterScrollObserverConstructor = new (
  callback: () => void
) => FilterScrollObserver;

const SERVER_ISLAND_START_COMMENT = '[if astro]>server-island-start<![endif]';
const FILTER_CONTAINER_SELECTOR =
  '[data-calendar-finder], [data-year-overview], [data-results-filter-form], [data-season-picker], [data-search-form]';
const SINGLETON_CONTROL_ATTRS = [
  'data-calendar-season-select',
  'data-season-select',
  'data-season-prev',
  'data-season-next',
] as const;

function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function getTagName(el: FilterScrollSourceElement | null | undefined): string {
  return typeof el?.tagName === 'string' ? el.tagName.toLowerCase() : '';
}

function isBodyOrRoot(
  el: FilterScrollSourceElement | null | undefined
): boolean {
  const tag = getTagName(el);
  return tag === 'body' || tag === 'html';
}

function findFormPrefix(el: FilterScrollSourceElement): string {
  const form = el.closest?.('form');
  if (!form) return '';
  if (form.hasAttribute?.('data-calendar-finder')) {
    return '[data-calendar-finder] ';
  }
  if (form.hasAttribute?.('data-results-filter-form')) {
    return '[data-results-filter-form] ';
  }
  if (form.hasAttribute?.('data-search-form')) {
    return '[data-search-form] ';
  }
  const action = form.getAttribute?.('action');
  if (action) {
    return `form[action="${escapeAttrValue(action)}"] `;
  }
  return '';
}

function resolveControlElement(
  sourceElement: FilterScrollSourceElement | null | undefined,
  doc: FilterScrollDocument
): FilterScrollSourceElement | null {
  const candidate =
    sourceElement ??
    (doc.activeElement && !isBodyOrRoot(doc.activeElement)
      ? doc.activeElement
      : null);
  if (!candidate) return null;

  const tagged = candidate.closest?.('[data-filter-control]');
  if (tagged) return tagged;

  const interactive = candidate.closest?.('select, input, textarea, button, a');
  return interactive ?? candidate;
}

function buildFocusSelector(
  el: FilterScrollSourceElement | null
): string | null {
  if (!el) return null;

  const filterControl = el.getAttribute?.('data-filter-control');
  if (filterControl) {
    return `[data-filter-control="${escapeAttrValue(filterControl)}"]`;
  }

  const id = el.getAttribute?.('id');
  if (id) {
    return `[id="${escapeAttrValue(id)}"]`;
  }

  const tag = getTagName(el);
  if (
    tag === 'select' ||
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'button'
  ) {
    const name = el.getAttribute?.('name');
    if (name) {
      return `${findFormPrefix(el)}${tag}[name="${escapeAttrValue(name)}"]`;
    }
  }

  for (const attr of SINGLETON_CONTROL_ATTRS) {
    if (el.hasAttribute?.(attr)) {
      return `[${attr}]`;
    }
  }

  if (tag === 'a') {
    const href = el.getAttribute?.('href');
    if (href) {
      return `a[href="${escapeAttrValue(href)}"]`;
    }
  }

  return null;
}

function buildContainerSelector(el: FilterScrollSourceElement | null): {
  selector: string | null;
  element: FilterScrollSourceElement | null;
} {
  const container = el?.closest?.(FILTER_CONTAINER_SELECTOR) ?? null;
  if (!container) return { selector: null, element: null };

  if (container.hasAttribute?.('data-calendar-finder')) {
    return { selector: '[data-calendar-finder]', element: container };
  }
  if (container.hasAttribute?.('data-year-overview')) {
    return { selector: '[data-year-overview]', element: container };
  }
  if (container.hasAttribute?.('data-results-filter-form')) {
    return { selector: '[data-results-filter-form]', element: container };
  }
  if (container.hasAttribute?.('data-season-picker')) {
    return { selector: '[data-season-picker]', element: container };
  }
  if (container.hasAttribute?.('data-search-form')) {
    return { selector: '[data-search-form]', element: container };
  }
  return { selector: null, element: null };
}

function isFocusVisible(
  el: FilterScrollSourceElement | null | undefined
): boolean {
  if (!el || typeof el.matches !== 'function') return false;
  try {
    return el.matches(':focus-visible');
  } catch {
    return false;
  }
}

function shouldRestoreFocus(
  controlEl: FilterScrollSourceElement | null,
  sourceElement: FilterScrollSourceElement | null | undefined
): boolean {
  if (!controlEl) return false;
  const tag = getTagName(controlEl);
  if (tag === 'select' || tag === 'input' || tag === 'textarea') {
    return true;
  }
  return isFocusVisible(controlEl) || isFocusVisible(sourceElement);
}

function measureTop(
  el: FilterScrollSourceElement | null | undefined
): number | undefined {
  if (
    !el ||
    el.isConnected === false ||
    typeof el.getBoundingClientRect !== 'function'
  ) {
    return undefined;
  }
  const top = el.getBoundingClientRect().top;
  return Number.isFinite(top) ? top : undefined;
}

interface PendingFilterSwapState {
  x: number;
  y: number;
  docHeight: number;
  focusSelector: string | null;
  restoreFocus: boolean;
  anchorTop: number | undefined;
  containerSelector: string | null;
  containerTop: number | undefined;
}

function capturePendingState(
  doc: FilterScrollDocument,
  win: FilterScrollWindow,
  sourceElement: FilterScrollSourceElement | null | undefined,
  previous?: PendingFilterSwapState | null
): PendingFilterSwapState {
  const controlEl = resolveControlElement(sourceElement, doc);
  const focusSelector =
    previous?.focusSelector ?? buildFocusSelector(controlEl);
  const restoreFocus =
    previous?.restoreFocus ?? shouldRestoreFocus(controlEl, sourceElement);

  const liveAnchorEl =
    controlEl && controlEl.isConnected !== false
      ? controlEl
      : focusSelector
        ? (doc.querySelector?.(focusSelector) ?? null)
        : null;

  const containerInfo = buildContainerSelector(liveAnchorEl ?? controlEl);
  const containerSelector =
    previous?.containerSelector ?? containerInfo.selector;
  const liveContainerEl =
    containerInfo.element && containerInfo.element.isConnected !== false
      ? containerInfo.element
      : containerSelector
        ? (doc.querySelector?.(containerSelector) ?? null)
        : null;

  return {
    x: win.scrollX,
    y: win.scrollY,
    docHeight: doc.documentElement?.scrollHeight ?? 0,
    focusSelector,
    restoreFocus,
    anchorTop: measureTop(liveAnchorEl) ?? previous?.anchorTop,
    containerSelector,
    containerTop: measureTop(liveContainerEl) ?? previous?.containerTop,
  };
}

function finalizeFilterSwap(
  doc: FilterScrollDocument,
  win: FilterScrollWindow,
  state: PendingFilterSwapState
): void {
  win.scrollTo({
    left: state.x,
    top: state.y,
    behavior: 'instant',
  });

  const anchorEl = state.focusSelector
    ? (doc.querySelector?.(state.focusSelector) ?? null)
    : null;
  const containerEl = state.containerSelector
    ? (doc.querySelector?.(state.containerSelector) ?? null)
    : null;

  let deltaY = 0;
  if (
    anchorEl &&
    state.anchorTop !== undefined &&
    typeof anchorEl.getBoundingClientRect === 'function'
  ) {
    const newTop = anchorEl.getBoundingClientRect().top;
    if (Number.isFinite(newTop)) {
      deltaY = newTop - state.anchorTop;
    }
  } else if (
    containerEl &&
    state.containerTop !== undefined &&
    typeof containerEl.getBoundingClientRect === 'function'
  ) {
    const newTop = containerEl.getBoundingClientRect().top;
    if (Number.isFinite(newTop)) {
      deltaY = newTop - state.containerTop;
    }
  }

  if (Number.isFinite(deltaY) && Math.abs(deltaY) >= 0.5) {
    win.scrollTo({
      left: win.scrollX,
      top: Math.max(0, win.scrollY + deltaY),
      behavior: 'instant',
    });
  }

  if (state.restoreFocus) {
    const focusEl =
      anchorEl ??
      containerEl?.querySelector?.(
        'select, input:not([type="hidden"]), textarea, button:not([disabled]), a[href]'
      ) ??
      null;
    focusEl?.focus?.({ preventScroll: true });
  }

  if (
    win.history?.state &&
    typeof win.history.state === 'object' &&
    typeof win.history.replaceState === 'function'
  ) {
    win.history.replaceState(
      {
        ...(win.history.state as Record<string, unknown>),
        scrollX: win.scrollX,
        scrollY: win.scrollY,
      },
      ''
    );
  }
}

function findIslandStartMarker(
  script: FilterScrollNode
): FilterScrollNode[] | null {
  if (!script.parentNode) return null;
  const nodesToRemove: FilterScrollNode[] = [];
  let cursor = script.previousSibling ?? null;
  while (cursor) {
    nodesToRemove.push(cursor);
    const commentText = cursor.nodeValue ?? cursor.data;
    if (cursor.nodeType === 8 && commentText === SERVER_ISLAND_START_COMMENT) {
      return nodesToRemove;
    }
    cursor = cursor.previousSibling ?? null;
  }
  return null;
}

function parseIslandFetchConfig(
  scriptText: string
): { url: string; headers: Record<string, string> } | null {
  if (/\bmethod\s*:\s*['"]POST['"]/i.test(scriptText)) {
    return null;
  }
  const urlMatch = scriptText.match(/\bfetch\(\s*("(?:[^"\\]|\\.)*")/);
  if (!urlMatch) return null;

  let url: string;
  try {
    const parsed = JSON.parse(urlMatch[1]);
    if (typeof parsed !== 'string' || !parsed.includes('_server-islands/')) {
      return null;
    }
    url = parsed;
  } catch {
    return null;
  }

  let headers: Record<string, string> = {};
  const headersMatch = scriptText.match(
    /\bnew\s+Headers\(\s*(\{[\s\S]*?\})\s*\)/
  );
  if (headersMatch) {
    try {
      const parsedHeaders = JSON.parse(headersMatch[1]);
      if (parsedHeaders && typeof parsedHeaders === 'object') {
        headers = parsedHeaders as Record<string, string>;
      }
    } catch {
      headers = {};
    }
  }

  return { url, headers };
}

/**
 * Fetches and inlines GET `server:defer` islands into `newDoc` before Astro
 * swaps the document, preventing fallback-height scroll clamping and footer jumps.
 */
export async function prehydrateServerIslands(
  newDoc: FilterScrollDocument | null | undefined,
  fetchFn: FilterScrollFetch | undefined = typeof fetch !== 'undefined'
    ? (fetch as unknown as FilterScrollFetch)
    : undefined,
  signal?: AbortSignal
): Promise<void> {
  if (
    !newDoc ||
    typeof newDoc.querySelectorAll !== 'function' ||
    typeof newDoc.createElement !== 'function' ||
    typeof fetchFn !== 'function'
  ) {
    return;
  }

  const scripts = Array.from(newDoc.querySelectorAll('script[data-island-id]'));
  if (scripts.length === 0) return;

  await Promise.all(
    scripts.map(async (script) => {
      if (signal?.aborted) return;
      const config = parseIslandFetchConfig(script.textContent ?? '');
      if (!config) return;

      const nodesToRemove = findIslandStartMarker(script);
      if (!nodesToRemove) return;

      try {
        const response = await fetchFn(config.url, {
          headers: config.headers,
          ...(signal ? { signal } : {}),
        });
        if (signal?.aborted || !response || response.status !== 200) return;
        const contentType = response.headers.get('content-type') ?? '';
        const mediaType = contentType.split(';', 1)[0].trim().toLowerCase();
        if (mediaType !== 'text/html') return;

        const html = await response.text();
        if (signal?.aborted) return;

        for (const node of nodesToRemove) {
          node.remove?.();
        }
        const template = newDoc.createElement?.('template');
        if (!template) return;
        template.innerHTML = html;
        script.before?.(template.content);
        script.remove?.();

        const preloadLinks = newDoc.head?.querySelectorAll?.(
          'link[rel="preload"][as="fetch"]'
        );
        if (preloadLinks) {
          for (const link of Array.from(preloadLinks)) {
            if (link.getAttribute?.('href') === config.url) {
              link.remove?.();
            }
          }
        }
      } catch {
        // Leave the island script intact so post-swap runtime + Layer 2 fallback handle it.
      }
    })
  );
}

function normalizePathname(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith('/')
    ? pathname.slice(0, -1)
    : pathname;
}

function serializeParamsWithoutPage(url: URL): string {
  const entries = [...url.searchParams.entries()]
    .filter(([key]) => key !== 'page')
    .sort(([aKey, aVal], [bKey, bVal]) =>
      aKey === bKey ? aVal.localeCompare(bVal) : aKey.localeCompare(bKey)
    );
  return JSON.stringify(entries);
}

/**
 * Returns `true` when an Astro `<ClientRouter />` swap stays on the same path
 * to update filter query parameters (not Back/Forward traverse, `#hash` jumps,
 * navbar/footer navigation, or pure `page` pagination).
 */
export function shouldPreserveFilterScroll({
  from,
  to,
  navigationType,
  sourceElement,
}: FilterScrollCheckParams): boolean {
  if (navigationType === 'traverse') return false;
  if (Boolean(to.hash)) return false;
  if (
    from.origin !== to.origin ||
    normalizePathname(from.pathname) !== normalizePathname(to.pathname)
  ) {
    return false;
  }
  if (sourceElement?.closest?.('[data-navbar], footer')) {
    return false;
  }
  const fromPage = from.searchParams.get('page') ?? '1';
  const toPage = to.searchParams.get('page') ?? '1';
  if (
    fromPage !== toPage &&
    serializeParamsWithoutPage(from) === serializeParamsWithoutPage(to)
  ) {
    return false;
  }
  return true;
}

/**
 * Preserves scroll position across same-page filter query swaps triggered via
 * Astro's `<ClientRouter />` so selecting filter tabs or dropdowns does not
 * jump the viewport back to the top of the page.
 */
export function installFilterScrollPreservation(
  doc: FilterScrollDocument | undefined = typeof document !== 'undefined'
    ? (document as unknown as FilterScrollDocument)
    : undefined,
  win: FilterScrollWindow | undefined = typeof window !== 'undefined'
    ? (window as unknown as FilterScrollWindow)
    : undefined,
  fetchImpl: FilterScrollFetch | undefined = typeof fetch !== 'undefined'
    ? (fetch as unknown as FilterScrollFetch)
    : undefined,
  ObserverClass:
    FilterScrollObserverConstructor | undefined = typeof MutationObserver !==
  'undefined'
    ? (MutationObserver as unknown as FilterScrollObserverConstructor)
    : undefined
): boolean {
  if (!doc || !win || typeof doc.addEventListener !== 'function') {
    return false;
  }
  if (doc[SCROLL_PRESERVATION_MARKER]) {
    return false;
  }

  let pendingState: PendingFilterSwapState | null = null;
  let activeCleanup: (() => void) | null = null;

  const cancelPendingIslandWatch = () => {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
  };

  doc.addEventListener('astro:before-preparation', (event) => {
    cancelPendingIslandWatch();

    if (
      !event?.from ||
      !event?.to ||
      !shouldPreserveFilterScroll({
        from: event.from,
        to: event.to,
        navigationType: event.navigationType ?? 'push',
        sourceElement: event.sourceElement,
      })
    ) {
      pendingState = null;
      return;
    }

    pendingState = capturePendingState(doc, win, event.sourceElement);

    if (typeof event.loader === 'function') {
      const originalLoader = event.loader as () => Promise<void>;
      event.loader = async () => {
        await originalLoader();
        if (
          event.defaultPrevented ||
          event.signal?.aborted ||
          !event.newDocument
        ) {
          return;
        }
        await prehydrateServerIslands(
          event.newDocument as FilterScrollDocument,
          fetchImpl,
          event.signal as AbortSignal | undefined
        );
      };
    }
  });

  doc.addEventListener('astro:before-swap', (event) => {
    cancelPendingIslandWatch();

    if (
      event?.from &&
      event?.to &&
      shouldPreserveFilterScroll({
        from: event.from,
        to: event.to,
        navigationType: event.navigationType ?? 'push',
        sourceElement: event.sourceElement,
      })
    ) {
      pendingState = capturePendingState(
        doc,
        win,
        event.sourceElement,
        pendingState
      );
    } else {
      pendingState = null;
    }
  });

  doc.addEventListener('astro:after-swap', () => {
    cancelPendingIslandWatch();
    if (!pendingState) return;

    const state = pendingState;
    pendingState = null;

    const hasPendingIslands =
      (doc.querySelectorAll?.('script[data-island-id]')?.length ?? 0) > 0;
    if (!hasPendingIslands) {
      finalizeFilterSwap(doc, win, state);
      return;
    }

    const bodyStyle = doc.body?.style;
    const rootStyle = doc.documentElement?.style;
    const prevMinHeight = bodyStyle?.minHeight;
    const prevOverflowAnchor = rootStyle?.overflowAnchor;
    const lockedHeight = Math.max(
      state.docHeight,
      state.y + (win.innerHeight ?? 0)
    );

    if (bodyStyle && lockedHeight > 0) {
      bodyStyle.minHeight = `${lockedHeight}px`;
    }
    if (rootStyle) {
      rootStyle.overflowAnchor = 'none';
    }

    win.scrollTo({
      left: state.x,
      top: state.y,
      behavior: 'instant',
    });

    const observeTarget = doc.body ?? doc.documentElement;
    if (typeof ObserverClass !== 'function' || !observeTarget) {
      if (bodyStyle) bodyStyle.minHeight = prevMinHeight ?? '';
      if (rootStyle) rootStyle.overflowAnchor = prevOverflowAnchor ?? '';
      finalizeFilterSwap(doc, win, state);
      return;
    }

    let settled = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let observer: FilterScrollObserver | null = null;

    const restoreStyles = () => {
      if (bodyStyle) bodyStyle.minHeight = prevMinHeight ?? '';
      if (rootStyle) rootStyle.overflowAnchor = prevOverflowAnchor ?? '';
    };

    const cleanup = () => {
      if (settled) return;
      settled = true;
      observer?.disconnect();
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
        timeoutId = undefined;
      }
      restoreStyles();
      if (activeCleanup === cleanup) {
        activeCleanup = null;
      }
    };

    const complete = () => {
      if (settled) return;
      cleanup();
      finalizeFilterSwap(doc, win, state);
    };

    activeCleanup = cleanup;
    observer = new ObserverClass(() => {
      if (
        (doc.querySelectorAll?.('script[data-island-id]')?.length ?? 0) === 0
      ) {
        complete();
      }
    });
    observer.observe(observeTarget, { childList: true, subtree: true });

    if (typeof setTimeout === 'function') {
      timeoutId = setTimeout(complete, 5000);
    }
  });

  doc[SCROLL_PRESERVATION_MARKER] = true;
  return true;
}

type GuardedStartViewTransition = NonNullable<
  ViewTransitionDocument['startViewTransition']
> & {
  [GUARDED_MARKER]?: boolean;
};

function ignoreInvalidStateError(error: unknown): void {
  if (
    error &&
    typeof error === 'object' &&
    'name' in error &&
    (error as { name?: unknown }).name === 'InvalidStateError'
  ) {
    return;
  }
  throw error;
}

/**
 * Wraps `document.startViewTransition` so browser-initiated `InvalidStateError`
 * aborts (such as `"Viewport size changed"` on mobile toolbars during Astro's
 * `<ClientRouter />` swap) do not surface as unhandled promise rejections.
 */
export function installViewTransitionGuard(
  doc: ViewTransitionDocument | undefined = typeof document !== 'undefined'
    ? (document as unknown as ViewTransitionDocument)
    : undefined
): boolean {
  if (!doc || typeof doc.startViewTransition !== 'function') {
    return false;
  }

  const current = doc.startViewTransition as GuardedStartViewTransition;
  if (current[GUARDED_MARKER]) {
    return false;
  }

  const nativeStartViewTransition = current.bind(doc);

  const guardedStartViewTransition: GuardedStartViewTransition = function (
    ...args: unknown[]
  ) {
    const transition = nativeStartViewTransition(...args);
    if (!transition) {
      return transition;
    }

    const safeReady =
      typeof transition.ready?.catch === 'function'
        ? transition.ready.catch(ignoreInvalidStateError)
        : undefined;
    const safeFinished =
      typeof transition.finished?.catch === 'function'
        ? transition.finished.catch(ignoreInvalidStateError)
        : undefined;

    try {
      if (safeReady) {
        Object.defineProperty(transition, 'ready', {
          configurable: true,
          value: safeReady,
        });
      }
      if (safeFinished) {
        Object.defineProperty(transition, 'finished', {
          configurable: true,
          value: safeFinished,
        });
      }
    } catch {
      // Direct .catch() calls above already mark native promises as handled.
    }

    return transition;
  };

  guardedStartViewTransition[GUARDED_MARKER] = true;
  doc.startViewTransition = guardedStartViewTransition;
  return true;
}
