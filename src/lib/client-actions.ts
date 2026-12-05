import { navigate } from 'astro:transitions/client';
import { captureCopyShare } from './analytics';
import { showStackedButtonFeedback } from './button-feedback';

/**
 * Registers document-level delegated handlers for `[data-copy-url]` buttons and
 * `select[data-season-select]` pickers so individual components avoid redundant scripts.
 */
export function initGlobalClientActions(): void {
  const win = window as unknown as Record<string, unknown>;
  if (win.__rbelClientActionsBound) {
    return;
  }
  win.__rbelClientActionsBound = true;

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const btn = target.closest<HTMLElement>('[data-copy-url]');
    if (!btn) return;

    if (
      btn.hasAttribute('data-copy-require-nonempty') &&
      !btn.dataset.copyUrl
    ) {
      return;
    }

    const url = btn.dataset.copyUrl || window.location.href;
    void (async () => {
      try {
        await navigator.clipboard.writeText(url);
        if (btn.dataset.shareTarget) {
          captureCopyShare(btn);
        }
        showStackedButtonFeedback(btn);
      } catch {
        const fallbackSelector = btn.dataset.copyFallbackSelector;
        if (fallbackSelector) {
          const input = btn
            .closest('dialog, section, div')
            ?.querySelector<HTMLInputElement>(fallbackSelector);
          input?.focus();
          input?.select();
        }
      }
    })();
  });

  document.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    if (!target.matches('select[data-season-select]')) return;

    const href = target.selectedOptions[0]?.dataset.href;
    if (href) {
      void navigate(href, { sourceElement: target });
    }
  });
}
