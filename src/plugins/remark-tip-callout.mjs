const LIGHTBULB_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="learn-callout-icon text-brand-accent mt-0.5 size-[19px] shrink-0"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"></path><path d="M9 18h6"></path><path d="M10 22h4"></path></svg>';

const OPENING_INLINE_RE = /^:::tip(?:[ \t]*\r?\n|[ \t]+)/;
const CLOSING_INLINE_RE = /(?:\r?\n[ \t]*|[ \t]+):::[ \t]*$/;
const OPENING_BLOCK_RE = /^:::tip[ \t]*$/;
const CLOSING_BLOCK_RE = /^:::[ \t]*$/;

function createCalloutNode(bodyChildren) {
  return {
    type: 'learnCallout',
    data: {
      hName: 'aside',
      hProperties: {
        className: [
          'learn-callout',
          'bg-surface-muted',
          'flex',
          'items-start',
          'gap-3.5',
          'rounded-md',
          'p-[18px]',
        ],
      },
    },
    children: [
      { type: 'html', value: LIGHTBULB_SVG },
      {
        type: 'learnCalloutBody',
        data: {
          hName: 'div',
          hProperties: {
            className: [
              'learn-callout-body',
              'font-body',
              'text-text',
              'min-w-0',
              'flex-1',
              'text-[15px]',
              'leading-[1.6]',
              'font-semibold',
            ],
          },
        },
        children: bodyChildren,
      },
    ],
  };
}

function isExactParagraphMarker(node, pattern) {
  if (!node || node.type !== 'paragraph' || node.children.length !== 1) {
    return false;
  }
  const child = node.children[0];
  return child.type === 'text' && pattern.test(child.value.trim());
}

function tryTransformInlineParagraph(node) {
  if (!node || node.type !== 'paragraph' || node.children.length === 0) {
    return null;
  }
  const first = node.children[0];
  const last = node.children[node.children.length - 1];
  if (first.type !== 'text' || last.type !== 'text') {
    return null;
  }
  if (
    !OPENING_INLINE_RE.test(first.value) ||
    !CLOSING_INLINE_RE.test(last.value)
  ) {
    return null;
  }

  const clonedChildren = node.children.map((child) => ({ ...child }));
  clonedChildren[0].value = clonedChildren[0].value.replace(
    OPENING_INLINE_RE,
    ''
  );
  const lastIndex = clonedChildren.length - 1;
  clonedChildren[lastIndex].value = clonedChildren[lastIndex].value.replace(
    CLOSING_INLINE_RE,
    ''
  );

  const filteredChildren = clonedChildren.filter(
    (child) => child.type !== 'text' || child.value.length > 0
  );
  if (filteredChildren.length === 0) {
    return null;
  }

  return createCalloutNode([
    {
      type: 'paragraph',
      children: filteredChildren,
    },
  ]);
}

function transformContainer(parent) {
  if (!parent || !Array.isArray(parent.children)) {
    return;
  }

  const nextChildren = [];
  const { children } = parent;

  for (let i = 0; i < children.length; i += 1) {
    const node = children[i];

    if (isExactParagraphMarker(node, OPENING_BLOCK_RE)) {
      let closingIndex = -1;
      for (let j = i + 1; j < children.length; j += 1) {
        if (isExactParagraphMarker(children[j], CLOSING_BLOCK_RE)) {
          closingIndex = j;
          break;
        }
      }

      if (closingIndex > i + 1) {
        const inner = children.slice(i + 1, closingIndex);
        for (const innerNode of inner) {
          transformContainer(innerNode);
        }
        nextChildren.push(createCalloutNode(inner));
        i = closingIndex;
        continue;
      }
    }

    const inlineCallout = tryTransformInlineParagraph(node);
    if (inlineCallout) {
      nextChildren.push(inlineCallout);
      continue;
    }

    transformContainer(node);
    nextChildren.push(node);
  }

  parent.children = nextChildren;
}

export function remarkTipCallout() {
  return function (tree) {
    transformContainer(tree);
  };
}
