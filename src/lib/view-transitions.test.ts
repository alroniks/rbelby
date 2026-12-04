import { describe, expect, it, vi } from 'vitest';
import {
  installFilterScrollPreservation,
  installViewTransitionGuard,
  prehydrateServerIslands,
  shouldPreserveFilterScroll,
  type FilterScrollDocument,
  type FilterScrollFetch,
  type FilterScrollNode,
  type FilterScrollObserverConstructor,
  type FilterScrollSourceElement,
  type FilterScrollWindow,
  type ViewTransitionDocument,
} from './view-transitions';

function createDomException(name: string, message: string): Error {
  const err = new Error(message);
  err.name = name;
  return err;
}

describe('installViewTransitionGuard', () => {
  it('returns false when document or startViewTransition is unavailable', () => {
    expect(installViewTransitionGuard(undefined)).toBe(false);
    expect(installViewTransitionGuard({})).toBe(false);
  });

  it('installs once and preserves native this binding and arguments', () => {
    const spy = vi.fn(function (this: unknown) {
      expect(this).toBe(doc);
      return {
        ready: Promise.resolve(),
        finished: Promise.resolve(),
      };
    });
    const doc: ViewTransitionDocument = { startViewTransition: spy };

    expect(installViewTransitionGuard(doc)).toBe(true);
    expect(installViewTransitionGuard(doc)).toBe(false);

    const arg = () => {};
    doc.startViewTransition?.(arg);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(arg);
  });

  it('swallows InvalidStateError rejections on ready and finished', async () => {
    const doc: ViewTransitionDocument = {
      startViewTransition: () => ({
        ready: Promise.reject(
          createDomException(
            'InvalidStateError',
            'Transition was aborted because of invalid state. Viewport size changed'
          )
        ),
        finished: Promise.reject(
          createDomException(
            'InvalidStateError',
            'Transition was aborted because of invalid state. Viewport size changed'
          )
        ),
      }),
    };

    installViewTransitionGuard(doc);
    const transition = doc.startViewTransition?.(() => {});

    await expect(transition?.ready).resolves.toBeUndefined();
    await expect(transition?.finished).resolves.toBeUndefined();
    await expect(
      transition?.finished?.finally(() => {})
    ).resolves.toBeUndefined();
  });

  it('rethrows non-InvalidStateError rejections such as AbortError or callback errors', async () => {
    const doc: ViewTransitionDocument = {
      startViewTransition: () => ({
        ready: Promise.reject(createDomException('AbortError', 'Skipped')),
        finished: Promise.reject(new TypeError('DOM swap failed')),
      }),
    };

    installViewTransitionGuard(doc);
    const transition = doc.startViewTransition?.(() => {});

    await expect(transition?.ready).rejects.toMatchObject({
      name: 'AbortError',
      message: 'Skipped',
    });
    await expect(transition?.finished).rejects.toThrow('DOM swap failed');
  });

  it('handles non-configurable ready/finished properties without throwing', async () => {
    const ready = Promise.reject(
      createDomException(
        'InvalidStateError',
        'Transition was aborted because of invalid state. Viewport size changed'
      )
    );
    const transition = {};
    Object.defineProperty(transition, 'ready', {
      configurable: false,
      value: ready,
    });

    const doc: ViewTransitionDocument = {
      startViewTransition: () => transition,
    };

    installViewTransitionGuard(doc);
    expect(() => doc.startViewTransition?.(() => {})).not.toThrow();
    // Flush microtasks to verify no unhandled rejection occurs.
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});

describe('shouldPreserveFilterScroll', () => {
  const url = (path: string) => new URL(path, 'https://rbel.by');

  it('returns true when query filters change on the same path', () => {
    expect(
      shouldPreserveFilterScroll({
        from: url('/be/events/1/results?status=finished'),
        to: url('/be/events/1/results'),
        navigationType: 'push',
      })
    ).toBe(true);
    expect(
      shouldPreserveFilterScroll({
        from: url('/be/events/1/results?status=finished&page=2'),
        to: url('/be/events/1/results?status=finished&club=ECC'),
        navigationType: 'push',
      })
    ).toBe(true);
  });

  it('returns false when only the pagination page parameter changes', () => {
    expect(
      shouldPreserveFilterScroll({
        from: url('/be/events/1/results?status=finished'),
        to: url('/be/events/1/results?status=finished&page=2'),
        navigationType: 'push',
      })
    ).toBe(false);
    expect(
      shouldPreserveFilterScroll({
        from: url('/be/events/1/results?page=2&status=finished'),
        to: url('/be/events/1/results?status=finished'),
        navigationType: 'push',
      })
    ).toBe(false);
  });

  it('returns false for traverse, hashes, cross-page transitions, and chrome links', () => {
    expect(
      shouldPreserveFilterScroll({
        from: url('/be/events/1/results?status=finished'),
        to: url('/be/events/1/results'),
        navigationType: 'traverse',
      })
    ).toBe(false);
    expect(
      shouldPreserveFilterScroll({
        from: url('/be/events/1/results?status=finished'),
        to: url('/be/events/1/results#top'),
        navigationType: 'push',
      })
    ).toBe(false);
    expect(
      shouldPreserveFilterScroll({
        from: url('/be/events/1/results?status=finished'),
        to: url('/be/events/1'),
        navigationType: 'push',
      })
    ).toBe(false);
    expect(
      shouldPreserveFilterScroll({
        from: url('/be/events/1/results?status=finished'),
        to: url('/be/events/1/results'),
        navigationType: 'push',
        sourceElement: {
          closest: (selector) => selector.includes('[data-navbar]'),
        },
      })
    ).toBe(false);
  });
});

describe('installFilterScrollPreservation', () => {
  it('installs once, captures scroll before swap, and restores it after swap', () => {
    const handlers = new Map<string, Array<(event: any) => void>>();
    const doc: FilterScrollDocument = {
      addEventListener: (type, listener) => {
        const list = handlers.get(type) ?? [];
        list.push(listener);
        handlers.set(type, list);
      },
    };
    const replaceState = vi.fn();
    const scrollTo = vi.fn(({ left, top }) => {
      win.scrollX = left;
      win.scrollY = top;
    });
    const win: FilterScrollWindow = {
      scrollX: 0,
      scrollY: 320,
      scrollTo,
      history: {
        state: { index: 2, scrollX: 0, scrollY: 0 },
        replaceState,
      },
    };

    expect(installFilterScrollPreservation(doc, win)).toBe(true);
    expect(installFilterScrollPreservation(doc, win)).toBe(false);

    handlers.get('astro:before-swap')?.forEach((fn) =>
      fn({
        from: new URL('https://rbel.by/be/events/1/results?status=finished'),
        to: new URL('https://rbel.by/be/events/1/results'),
        navigationType: 'push',
      })
    );

    // Simulate Astro's moveToLocation resetting scroll before astro:after-swap.
    win.scrollY = 0;
    handlers.get('astro:after-swap')?.forEach((fn) => fn({}));

    expect(scrollTo).toHaveBeenCalledWith({
      left: 0,
      top: 320,
      behavior: 'instant',
    });
    expect(win.scrollY).toBe(320);
    expect(replaceState).toHaveBeenCalledWith(
      { index: 2, scrollX: 0, scrollY: 320 },
      ''
    );

    // Non-filter swaps (cross-path) must not reuse stale scroll positions.
    scrollTo.mockClear();
    replaceState.mockClear();
    handlers.get('astro:before-swap')?.forEach((fn) =>
      fn({
        from: new URL('https://rbel.by/be/events/1/results'),
        to: new URL('https://rbel.by/be/events/1'),
        navigationType: 'push',
      })
    );
    handlers.get('astro:after-swap')?.forEach((fn) => fn({}));
    expect(scrollTo).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('adjusts scroll by viewport anchor delta, restores focus only when appropriate, and falls back to container', () => {
    const handlers = new Map<string, Array<(event: any) => void>>();
    const selectFocus = vi.fn();
    const chipFocus = vi.fn();

    let finderTop = 300;
    let chipTop = 340;
    let resetPresent = true;

    const finderEl: FilterScrollSourceElement = {
      tagName: 'FORM',
      hasAttribute: (name) => name === 'data-calendar-finder',
      closest: (sel) =>
        sel.includes('[data-calendar-finder]') ? finderEl : null,
      getBoundingClientRect: () => ({ top: finderTop }),
      querySelector: () => null,
    };

    const selectEl: FilterScrollSourceElement = {
      tagName: 'SELECT',
      getAttribute: (name) =>
        name === 'data-filter-control'
          ? 'type'
          : name === 'name'
            ? 'type'
            : null,
      hasAttribute: () => false,
      closest: (sel) => {
        if (sel.includes('[data-filter-control]')) return selectEl;
        if (sel.includes('[data-calendar-finder]')) return finderEl;
        return null;
      },
      getBoundingClientRect: () => ({ top: chipTop }),
      focus: selectFocus,
    };

    const chipEl: FilterScrollSourceElement = {
      tagName: 'A',
      getAttribute: (name) =>
        name === 'data-filter-control' ? 'distance:200' : null,
      hasAttribute: () => false,
      closest: (sel) => {
        if (sel.includes('[data-filter-control]')) return chipEl;
        if (sel.includes('[data-calendar-finder]')) return finderEl;
        return null;
      },
      matches: () => false,
      getBoundingClientRect: () => ({ top: chipTop }),
      focus: chipFocus,
    };

    const resetEl: FilterScrollSourceElement = {
      tagName: 'A',
      getAttribute: (name) => (name === 'data-filter-control' ? 'reset' : null),
      hasAttribute: () => false,
      closest: (sel) => {
        if (sel.includes('[data-filter-control]')) return resetEl;
        if (sel.includes('[data-calendar-finder]')) return finderEl;
        return null;
      },
      matches: () => true,
      getBoundingClientRect: () => ({ top: 350 }),
    };

    const doc: FilterScrollDocument = {
      addEventListener: (type, listener) => {
        const list = handlers.get(type) ?? [];
        list.push(listener);
        handlers.set(type, list);
      },
      querySelector: (selector) => {
        if (selector === '[data-filter-control="type"]') return selectEl;
        if (selector === '[data-filter-control="distance:200"]') return chipEl;
        if (selector === '[data-filter-control="reset"]') {
          return resetPresent ? resetEl : null;
        }
        if (selector === '[data-calendar-finder]') return finderEl;
        return null;
      },
      querySelectorAll: () => [],
    };

    const win: FilterScrollWindow = {
      scrollX: 0,
      scrollY: 1000,
      scrollTo: vi.fn(({ left, top }) => {
        win.scrollX = left;
        win.scrollY = top;
      }),
      history: {
        state: { index: 1, scrollX: 0, scrollY: 0 },
        replaceState: vi.fn(),
      },
    };

    installFilterScrollPreservation(doc, win);

    // 1. <select> control shifts down 12px after swap -> scrollY adjusts +12px and focus is restored.
    handlers.get('astro:before-preparation')?.forEach((fn) =>
      fn({
        from: new URL('https://rbel.by/calendar'),
        to: new URL('https://rbel.by/calendar?type=brevet'),
        navigationType: 'push',
        sourceElement: selectEl,
      })
    );
    handlers.get('astro:before-swap')?.forEach((fn) =>
      fn({
        from: new URL('https://rbel.by/calendar'),
        to: new URL('https://rbel.by/calendar?type=brevet'),
        navigationType: 'push',
        sourceElement: selectEl,
      })
    );
    win.scrollY = 0;
    chipTop = 352;
    handlers.get('astro:after-swap')?.forEach((fn) => fn({}));

    expect(win.scrollY).toBe(1012);
    expect(selectFocus).toHaveBeenCalledWith({ preventScroll: true });

    // 2. Mouse-clicked chip (not :focus-visible) preserves position without stealing focus.
    chipTop = 340;
    handlers.get('astro:before-preparation')?.forEach((fn) =>
      fn({
        from: new URL('https://rbel.by/calendar'),
        to: new URL('https://rbel.by/calendar?distance=200'),
        navigationType: 'push',
        sourceElement: chipEl,
      })
    );
    handlers.get('astro:before-swap')?.forEach((fn) =>
      fn({
        from: new URL('https://rbel.by/calendar'),
        to: new URL('https://rbel.by/calendar?distance=200'),
        navigationType: 'push',
        sourceElement: chipEl,
      })
    );
    win.scrollY = 0;
    chipTop = 340;
    handlers.get('astro:after-swap')?.forEach((fn) => fn({}));
    expect(chipFocus).not.toHaveBeenCalled();

    // 3. Reset link disappears after swap -> falls back to [data-calendar-finder] container anchor.
    win.scrollY = 1000;
    finderTop = 300;
    handlers.get('astro:before-preparation')?.forEach((fn) =>
      fn({
        from: new URL('https://rbel.by/calendar?distance=200'),
        to: new URL('https://rbel.by/calendar'),
        navigationType: 'push',
        sourceElement: resetEl,
      })
    );
    handlers.get('astro:before-swap')?.forEach((fn) =>
      fn({
        from: new URL('https://rbel.by/calendar?distance=200'),
        to: new URL('https://rbel.by/calendar'),
        navigationType: 'push',
        sourceElement: resetEl,
      })
    );
    win.scrollY = 0;
    resetPresent = false;
    finderTop = 286;
    handlers.get('astro:after-swap')?.forEach((fn) => fn({}));
    expect(win.scrollY).toBe(986);
  });

  it('awaits server island prehydration inside wrapped astro:before-preparation loader', async () => {
    const handlers = new Map<string, Array<(event: any) => void>>();
    const doc: FilterScrollDocument = {
      addEventListener: (type, listener) => {
        const list = handlers.get(type) ?? [];
        list.push(listener);
        handlers.set(type, list);
      },
      querySelectorAll: () => [],
    };
    const win: FilterScrollWindow = {
      scrollX: 0,
      scrollY: 500,
      scrollTo: vi.fn(),
    };

    const islandScript: FilterScrollNode = {
      textContent:
        'const headers = new Headers({}); let response = await fetch("/_server-islands/CalendarSchedule?e=1", { headers }); replaceServerIsland("id1", response);',
      parentNode: {},
      previousSibling: {
        nodeType: 8,
        nodeValue: '[if astro]>server-island-start<![endif]',
        remove: vi.fn(),
      },
      before: vi.fn(),
      remove: vi.fn(),
    };

    const newDoc: FilterScrollDocument = {
      querySelectorAll: (sel) =>
        sel === 'script[data-island-id]' ? [islandScript] : [],
      createElement: () => ({ innerHTML: '', content: { node: 'hydrated' } }),
    };

    const fetchMock: FilterScrollFetch = vi.fn(async () => ({
      status: 200,
      headers: { get: () => 'text/html; charset=utf-8' },
      text: async () => '<main>Hydrated</main>',
    }));

    installFilterScrollPreservation(doc, win, fetchMock);

    const originalLoader = vi.fn(async () => {
      prepEvent.newDocument = newDoc;
    });
    const prepEvent: any = {
      from: new URL('https://rbel.by/calendar'),
      to: new URL('https://rbel.by/calendar?distance=200'),
      navigationType: 'push',
      defaultPrevented: false,
      signal: new AbortController().signal,
      loader: originalLoader,
    };

    handlers.get('astro:before-preparation')?.forEach((fn) => fn(prepEvent));
    await prepEvent.loader();

    expect(originalLoader).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/_server-islands/CalendarSchedule?e=1',
      {
        headers: {},
        signal: prepEvent.signal,
      }
    );
    expect(islandScript.before).toHaveBeenCalledWith({ node: 'hydrated' });
    expect(islandScript.remove).toHaveBeenCalledTimes(1);
  });

  it('locks body minHeight and overflowAnchor until post-swap fallback island resolves', () => {
    const handlers = new Map<string, Array<(event: any) => void>>();
    let pendingIslands = [{ textContent: 'island' }];
    const observerState: { callback?: () => void } = {};
    const disconnect = vi.fn();

    class MockObserver {
      constructor(cb: () => void) {
        observerState.callback = cb;
      }
      observe() {}
      disconnect() {
        disconnect();
      }
    }

    const focusSpy = vi.fn();
    let selectTop = 310;
    const selectEl: FilterScrollSourceElement = {
      tagName: 'SELECT',
      getAttribute: (name) => (name === 'data-filter-control' ? 'month' : null),
      hasAttribute: () => false,
      closest: (sel) =>
        sel.includes('[data-filter-control]') ? selectEl : null,
      getBoundingClientRect: () => ({ top: selectTop }),
      focus: focusSpy,
    };

    const doc: FilterScrollDocument = {
      body: { style: { minHeight: '' } },
      documentElement: {
        scrollHeight: 3800,
        style: { overflowAnchor: 'auto' },
      },
      addEventListener: (type, listener) => {
        const list = handlers.get(type) ?? [];
        list.push(listener);
        handlers.set(type, list);
      },
      querySelector: (sel) =>
        sel === '[data-filter-control="month"]' ? selectEl : null,
      querySelectorAll: (sel) =>
        sel === 'script[data-island-id]' ? pendingIslands : [],
    };

    const win: FilterScrollWindow = {
      scrollX: 0,
      scrollY: 1100,
      innerHeight: 750,
      scrollTo: vi.fn(({ left, top }) => {
        win.scrollX = left;
        win.scrollY = top;
      }),
      history: {
        state: { index: 2, scrollX: 0, scrollY: 0 },
        replaceState: vi.fn(),
      },
    };

    installFilterScrollPreservation(
      doc,
      win,
      undefined,
      MockObserver as unknown as FilterScrollObserverConstructor
    );

    handlers.get('astro:before-swap')?.forEach((fn) =>
      fn({
        from: new URL('https://rbel.by/calendar'),
        to: new URL('https://rbel.by/calendar?month=2027-05'),
        navigationType: 'push',
        sourceElement: selectEl,
      })
    );

    win.scrollY = 0;
    handlers.get('astro:after-swap')?.forEach((fn) => fn({}));

    expect(doc.body?.style?.minHeight).toBe('3800px');
    expect(doc.documentElement?.style?.overflowAnchor).toBe('none');
    expect(win.scrollY).toBe(1100);
    expect(focusSpy).not.toHaveBeenCalled();

    // Island hydrates and removes script[data-island-id]
    pendingIslands = [];
    selectTop = 325;
    observerState.callback?.();

    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(doc.body?.style?.minHeight).toBe('');
    expect(doc.documentElement?.style?.overflowAnchor).toBe('auto');
    expect(win.scrollY).toBe(1115);
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(win.history?.replaceState).toHaveBeenCalledWith(
      { index: 2, scrollX: 0, scrollY: 1115 },
      ''
    );
  });
});

describe('prehydrateServerIslands', () => {
  it('inlines GET island HTML, removes fallback and matching preload link, and skips POST or failed fetches', async () => {
    const getIslandUrl = '/_server-islands/CalendarSchedule?e=abc&p=def&s=';
    const postIslandUrl = '/_server-islands/Other?e=1';

    const fallbackText: FilterScrollNode = {
      nodeType: 3,
      remove: vi.fn(),
    };
    const startComment: FilterScrollNode = {
      nodeType: 8,
      nodeValue: '[if astro]>server-island-start<![endif]',
      remove: vi.fn(),
    };
    fallbackText.previousSibling = startComment;

    const getScript: FilterScrollNode = {
      textContent: `const headers = new Headers({"X-Test":"1"}); let response = await fetch("${getIslandUrl}", { headers });`,
      parentNode: {},
      previousSibling: fallbackText,
      before: vi.fn(),
      remove: vi.fn(),
    };

    const postScript: FilterScrollNode = {
      textContent: `let response = await fetch("${postIslandUrl}", { method: 'POST', body: '{}' });`,
      parentNode: {},
      previousSibling: {
        nodeType: 8,
        nodeValue: '[if astro]>server-island-start<![endif]',
        remove: vi.fn(),
      },
      before: vi.fn(),
      remove: vi.fn(),
    };

    const failingScript: FilterScrollNode = {
      textContent: `let response = await fetch("/_server-islands/Fail?e=1");`,
      parentNode: {},
      previousSibling: {
        nodeType: 8,
        nodeValue: '[if astro]>server-island-start<![endif]',
        remove: vi.fn(),
      },
      before: vi.fn(),
      remove: vi.fn(),
    };

    const matchingPreload: FilterScrollNode = {
      getAttribute: (name) => (name === 'href' ? getIslandUrl : null),
      remove: vi.fn(),
    };
    const otherPreload: FilterScrollNode = {
      getAttribute: (name) =>
        name === 'href' ? '/_server-islands/Other?e=1' : null,
      remove: vi.fn(),
    };

    const templateObj = { innerHTML: '', content: { ok: true } };
    const doc: FilterScrollDocument = {
      head: {
        querySelectorAll: () => [matchingPreload, otherPreload],
      },
      querySelectorAll: (sel) =>
        sel === 'script[data-island-id]'
          ? [getScript, postScript, failingScript]
          : [],
      createElement: () => templateObj,
    };

    const fetchMock: FilterScrollFetch = vi.fn(async (url) => {
      if (url === getIslandUrl) {
        return {
          status: 200,
          headers: { get: () => 'text/html' },
          text: async () => '<section>Calendar</section>',
        };
      }
      return {
        status: 500,
        headers: { get: () => 'text/plain' },
        text: async () => 'err',
      };
    });

    await prehydrateServerIslands(doc, fetchMock);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith(getIslandUrl, {
      headers: { 'X-Test': '1' },
    });
    expect(startComment.remove).toHaveBeenCalledTimes(1);
    expect(fallbackText.remove).toHaveBeenCalledTimes(1);
    expect(templateObj.innerHTML).toBe('<section>Calendar</section>');
    expect(getScript.before).toHaveBeenCalledWith(templateObj.content);
    expect(getScript.remove).toHaveBeenCalledTimes(1);
    expect(matchingPreload.remove).toHaveBeenCalledTimes(1);
    expect(otherPreload.remove).not.toHaveBeenCalled();

    expect(postScript.remove).not.toHaveBeenCalled();
    expect(failingScript.remove).not.toHaveBeenCalled();
  });
});
