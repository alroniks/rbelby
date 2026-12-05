/**
 * Runs `mount()` immediately, on `astro:page-load`, and whenever a deferred server island
 * injects an element matching `pendingSelector`. Ensures one observer per `key`.
 */
export function observeDeferredMount(
  key: string,
  pendingSelector: string,
  mount: () => void
): void {
  mount();
  document.addEventListener('astro:page-load', mount);

  const win = window as unknown as Record<string, unknown>;
  const guardKey = `__rbelDeferredMount_${key}`;
  if (win[guardKey] || typeof MutationObserver === 'undefined') {
    return;
  }
  win[guardKey] = true;

  const observer = new MutationObserver(() => {
    if (document.querySelector(pendingSelector)) {
      mount();
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
}
