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
