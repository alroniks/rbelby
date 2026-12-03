import { describe, expect, it } from 'vitest';
import {
  buildLearnAlternates,
  getMoreInLearn,
  parseLearnEntryId,
  resolveLearnPage,
  resolveLearnPages,
  type LearnEntryLike,
} from './learn-helpers';
import { remarkTipCallout } from '../../plugins/remark-tip-callout.mjs';
import { remarkScrollableTables } from '../../plugins/remark-scrollable-tables.mjs';

function makeEntry(id: string, order: number, title = id): LearnEntryLike {
  return {
    id,
    data: {
      order,
      title,
      description: `Desc for ${title}`,
      icon: 'compass',
    },
  };
}

describe('parseLearnEntryId', () => {
  it('parses default RU, BE, and EN entry IDs', () => {
    expect(parseLearnEntryId('what-is-a-brevet')).toEqual({
      locale: 'ru',
      slug: 'what-is-a-brevet',
    });
    expect(parseLearnEntryId('be/rules.md')).toEqual({
      locale: 'be',
      slug: 'rules',
    });
    expect(parseLearnEntryId('en/awards')).toEqual({
      locale: 'en',
      slug: 'awards',
    });
  });
});

describe('resolveLearnPages & resolveLearnPage', () => {
  const entries = [
    makeEntry('rules', 2, 'Правила'),
    makeEntry('what-is-a-brevet', 1, 'Что такое бревет'),
    makeEntry('be/what-is-a-brevet', 1, 'Што такое брэвет'),
    makeEntry('en/what-is-a-brevet', 1, 'What is a brevet'),
    makeEntry('en/rules', 2, 'Rules'),
    makeEntry('awards', 3, 'Награды'),
  ];

  it('sorts resolved pages by order and falls back to ru when translation is missing', () => {
    const bePages = resolveLearnPages(entries, 'be');
    expect(bePages.map((p) => [p.slug, p.locale, p.entry.data.title])).toEqual([
      ['what-is-a-brevet', 'be', 'Што такое брэвет'],
      ['rules', 'ru', 'Правила'],
      ['awards', 'ru', 'Награды'],
    ]);

    const enPages = resolveLearnPages(entries, 'en');
    expect(enPages.map((p) => [p.slug, p.locale])).toEqual([
      ['what-is-a-brevet', 'en'],
      ['rules', 'en'],
      ['awards', 'ru'],
    ]);
  });

  it('resolves a single page with ru fallback', () => {
    const resolved = resolveLearnPage(entries, 'be', 'rules');
    expect(resolved?.entry.data.title).toBe('Правила');
    expect(resolved?.locale).toBe('ru');
    expect(resolveLearnPage(entries, 'en', 'missing')).toBeUndefined();
  });

  it('returns first N other pages in order for More in Learn', () => {
    const ruEntries = [
      makeEntry('what-is-a-brevet', 1),
      makeEntry('rules', 2),
      makeEntry('awards', 3),
      makeEntry('faq', 4),
      makeEntry('about', 5),
    ];
    const resolved = resolveLearnPages(ruEntries, 'ru');
    expect(getMoreInLearn(resolved, 'rules', 3).map((p) => p.slug)).toEqual([
      'what-is-a-brevet',
      'awards',
      'faq',
    ]);
  });
});

describe('buildLearnAlternates', () => {
  it('builds localized hreflang links and x-default pointing to ru', () => {
    const alternates = buildLearnAlternates(
      '/learn/rules',
      'https://rbel.by',
      (path, lang = 'ru') => (lang === 'ru' ? path : `/${lang}${path}`)
    );
    expect(alternates).toEqual([
      { hreflang: 'ru', href: 'https://rbel.by/learn/rules' },
      { hreflang: 'be', href: 'https://rbel.by/be/learn/rules' },
      { hreflang: 'en', href: 'https://rbel.by/en/learn/rules' },
      { hreflang: 'x-default', href: 'https://rbel.by/learn/rules' },
    ]);
  });
});

describe('remarkTipCallout', () => {
  it('transforms single-paragraph :::tip blocks while keeping inline children', () => {
    const tree = {
      type: 'root',
      children: [
        {
          type: 'paragraph',
          children: [
            { type: 'text', value: ':::tip\nSelf-sufficiency is the ' },
            {
              type: 'strong',
              children: [{ type: 'text', value: 'golden rule' }],
            },
            { type: 'text', value: '.\n:::' },
          ],
        },
        {
          type: 'paragraph',
          children: [{ type: 'text', value: 'Normal paragraph.' }],
        },
      ],
    };

    remarkTipCallout()(tree);

    expect(tree.children).toHaveLength(2);
    const callout = tree.children[0] as any;
    expect(callout.data.hName).toBe('aside');
    expect(callout.data.hProperties.className).toContain('learn-callout');
    expect(callout.children[0].type).toBe('html');
    expect(callout.children[0].value).toContain('<svg');
    expect(callout.children[1].data.hName).toBe('div');
    expect(callout.children[1].children[0].children).toEqual([
      { type: 'text', value: 'Self-sufficiency is the ' },
      { type: 'strong', children: [{ type: 'text', value: 'golden rule' }] },
      { type: 'text', value: '.' },
    ]);
    expect((tree.children[1] as any).type).toBe('paragraph');
  });

  it('transforms multi-block :::tip ... ::: containers', () => {
    const tree = {
      type: 'root',
      children: [
        {
          type: 'paragraph',
          children: [{ type: 'text', value: ':::tip' }],
        },
        {
          type: 'paragraph',
          children: [{ type: 'text', value: 'First block.' }],
        },
        {
          type: 'paragraph',
          children: [{ type: 'text', value: 'Second block.' }],
        },
        {
          type: 'paragraph',
          children: [{ type: 'text', value: ':::' }],
        },
      ],
    };

    remarkTipCallout()(tree);

    expect(tree.children).toHaveLength(1);
    const callout = tree.children[0] as any;
    expect(callout.data.hName).toBe('aside');
    expect(callout.children[1].children).toHaveLength(2);
    expect(callout.children[1].children[0].children[0].value).toBe(
      'First block.'
    );
    expect(callout.children[1].children[1].children[0].value).toBe(
      'Second block.'
    );
  });
});

describe('remarkScrollableTables', () => {
  it('wraps top-level and nested table nodes in a learn-table-scroll div while leaving non-tables untouched', () => {
    const topTable = {
      type: 'table',
      children: [{ type: 'tableRow', children: [] }],
    };
    const nestedTable = {
      type: 'table',
      children: [{ type: 'tableRow', children: [] }],
    };
    const tree = {
      type: 'root',
      children: [
        { type: 'paragraph', children: [{ type: 'text', value: 'Intro.' }] },
        topTable,
        {
          type: 'blockquote',
          children: [nestedTable],
        },
      ],
    };

    remarkScrollableTables()(tree);

    expect(tree.children).toHaveLength(3);
    expect((tree.children[0] as any).type).toBe('paragraph');

    const wrappedTop = tree.children[1] as any;
    expect(wrappedTop.type).toBe('learnTableScroll');
    expect(wrappedTop.data).toEqual({
      hName: 'div',
      hProperties: { className: ['learn-table-scroll'] },
    });
    expect(wrappedTop.children).toEqual([topTable]);

    const blockquote = tree.children[2] as any;
    expect(blockquote.type).toBe('blockquote');
    expect(blockquote.children[0].type).toBe('learnTableScroll');
    expect(blockquote.children[0].children).toEqual([nestedTable]);
  });

  it('is idempotent when a table is already wrapped inside learnTableScroll', () => {
    const table = {
      type: 'table',
      children: [],
    };
    const tree = {
      type: 'root',
      children: [table],
    };

    const transform = remarkScrollableTables();
    transform(tree);
    transform(tree);

    expect(tree.children).toHaveLength(1);
    const wrapped = tree.children[0] as any;
    expect(wrapped.type).toBe('learnTableScroll');
    expect(wrapped.children).toHaveLength(1);
    expect(wrapped.children[0]).toBe(table);
  });
});
