import { describe, expect, it, vi } from 'vitest';
import {
  installViewTransitionGuard,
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
