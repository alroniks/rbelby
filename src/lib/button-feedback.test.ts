import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  showStackedButtonFeedback,
  type StackedFeedbackButton,
  type StackedFeedbackLayer,
} from './button-feedback';

function createLayer(initialVisible: boolean): StackedFeedbackLayer & {
  classes: Set<string>;
  attrs: Map<string, string>;
} {
  const classes = new Set<string>(initialVisible ? [] : ['invisible']);
  const attrs = new Map<string, string>(
    initialVisible ? [] : [['aria-hidden', 'true']]
  );
  return {
    classes,
    attrs,
    classList: {
      add(token: string) {
        classes.add(token);
      },
      remove(token: string) {
        classes.delete(token);
      },
    },
    setAttribute(name: string, value: string) {
      attrs.set(name, value);
    },
    removeAttribute(name: string) {
      attrs.delete(name);
    },
  };
}

function createStackedButton(prefix = 'copy') {
  const idle = createLayer(true);
  const done = createLayer(false);
  const btn: StackedFeedbackButton = {
    querySelector(selector: string) {
      if (selector === `[data-${prefix}-state="idle"]`) return idle;
      if (selector === `[data-${prefix}-state="done"]`) return done;
      return null;
    },
  };
  return { btn, idle, done };
}

describe('showStackedButtonFeedback', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns false when stacked state layers are missing', () => {
    const emptyBtn: StackedFeedbackButton = {
      querySelector: () => null,
    };
    expect(showStackedButtonFeedback(emptyBtn)).toBe(false);
  });

  it('swaps idle and done layers with invisible and reverts after 2000ms', () => {
    vi.useFakeTimers();
    const { btn, idle, done } = createStackedButton();

    expect(showStackedButtonFeedback(btn)).toBe(true);
    expect(idle.classes.has('invisible')).toBe(true);
    expect(idle.attrs.get('aria-hidden')).toBe('true');
    expect(done.classes.has('invisible')).toBe(false);
    expect(done.attrs.has('aria-hidden')).toBe(false);

    vi.advanceTimersByTime(1999);
    expect(done.classes.has('invisible')).toBe(false);

    vi.advanceTimersByTime(1);
    expect(idle.classes.has('invisible')).toBe(false);
    expect(idle.attrs.has('aria-hidden')).toBe(false);
    expect(done.classes.has('invisible')).toBe(true);
    expect(done.attrs.get('aria-hidden')).toBe('true');
  });

  it('resets the active timer cleanly on rapid repeat triggers', () => {
    vi.useFakeTimers();
    const { btn, idle, done } = createStackedButton();

    expect(showStackedButtonFeedback(btn)).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(showStackedButtonFeedback(btn)).toBe(true);

    vi.advanceTimersByTime(500);
    expect(done.classes.has('invisible')).toBe(false);
    expect(idle.classes.has('invisible')).toBe(true);

    vi.advanceTimersByTime(1499);
    expect(done.classes.has('invisible')).toBe(false);

    vi.advanceTimersByTime(1);
    expect(idle.classes.has('invisible')).toBe(false);
    expect(done.classes.has('invisible')).toBe(true);
  });

  it('supports custom prefixes independently on separate buttons', () => {
    vi.useFakeTimers();
    const story = createStackedButton('story');
    const save = createStackedButton('save');

    expect(showStackedButtonFeedback(story.btn, 'story')).toBe(true);
    expect(story.done.classes.has('invisible')).toBe(false);
    expect(save.done.classes.has('invisible')).toBe(true);

    vi.advanceTimersByTime(1000);
    expect(showStackedButtonFeedback(save.btn, 'save')).toBe(true);
    expect(save.done.classes.has('invisible')).toBe(false);

    vi.advanceTimersByTime(1000);
    expect(story.idle.classes.has('invisible')).toBe(false);
    expect(story.done.classes.has('invisible')).toBe(true);
    expect(save.done.classes.has('invisible')).toBe(false);

    vi.advanceTimersByTime(1000);
    expect(save.idle.classes.has('invisible')).toBe(false);
    expect(save.done.classes.has('invisible')).toBe(true);
  });
});
