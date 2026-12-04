export interface StackedFeedbackLayer {
  classList: {
    add(token: string): void;
    remove(token: string): void;
  };
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

export interface StackedFeedbackButton {
  querySelector(selector: string): StackedFeedbackLayer | null;
}

const feedbackTimers = new WeakMap<
  StackedFeedbackButton,
  ReturnType<typeof setTimeout>
>();

/**
 * Temporarily switches a CSS-grid stacked feedback button from its idle layer
 * (`data-<prefix>-state="idle"`) to its confirmation layer (`data-<prefix>-state="done"`)
 * using `visibility: hidden` (`invisible`) so intrinsic button dimensions remain constant.
 */
export function showStackedButtonFeedback(
  btn: StackedFeedbackButton,
  prefix = 'copy',
  durationMs = 2000
): boolean {
  const idleLayer = btn.querySelector(`[data-${prefix}-state="idle"]`);
  const doneLayer = btn.querySelector(`[data-${prefix}-state="done"]`);
  if (!idleLayer || !doneLayer) return false;

  const prevTimer = feedbackTimers.get(btn);
  if (prevTimer !== undefined) clearTimeout(prevTimer);

  idleLayer.classList.add('invisible');
  idleLayer.setAttribute('aria-hidden', 'true');
  doneLayer.classList.remove('invisible');
  doneLayer.removeAttribute('aria-hidden');

  const timer = setTimeout(() => {
    doneLayer.classList.add('invisible');
    doneLayer.setAttribute('aria-hidden', 'true');
    idleLayer.classList.remove('invisible');
    idleLayer.removeAttribute('aria-hidden');
    feedbackTimers.delete(btn);
  }, durationMs);
  feedbackTimers.set(btn, timer);
  return true;
}
