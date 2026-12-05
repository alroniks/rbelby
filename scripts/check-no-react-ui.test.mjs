import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkNoReactUi, scanSourceForReactUi } from './check-no-react-ui.mjs';

describe('check-no-react-ui', () => {
  it('flags multiline dynamic import of react with accurate line number', () => {
    const source = [
      'const header = true;',
      'const React = await import(',
      "  'react'",
      ');',
    ].join('\n');

    expect(scanSourceForReactUi(source, 'src/lib/bad.js')).toEqual([
      'src/lib/bad.js:2: forbidden React import "react" in src/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)',
    ]);
  });

  it('flags multiline static imports, commented dynamic calls, require, and client:only', () => {
    const source = [
      'import {',
      '  useState,',
      '} from',
      "  'react';",
      'import',
      "  '@astrojs/react';",
      'const client = await import(/* @vite-ignore */',
      '  `react-dom/client`,',
      '  {}',
      ');',
      'const req = require(',
      "  'react'",
      ');',
      '<Island client:only={',
      "  'react'",
      '} />',
      '<Other client:only="@astrojs/react" />',
    ].join('\n');

    expect(scanSourceForReactUi(source, 'src/components/Bad.astro')).toEqual([
      'src/components/Bad.astro:3: forbidden React import "react" in src/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)',
      'src/components/Bad.astro:5: forbidden React import "@astrojs/react" in src/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)',
      'src/components/Bad.astro:7: forbidden React import "react-dom/client" in src/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)',
      'src/components/Bad.astro:11: forbidden React import "react" in src/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)',
      'src/components/Bad.astro:14: forbidden React hydration directive "client:only={ \'react\' }" in src/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)',
      'src/components/Bad.astro:17: forbidden React hydration directive "client:only="@astrojs/react"" in src/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)',
    ]);
  });

  it('allows non-React modules and rejects .tsx/.jsx files under src/', () => {
    expect(
      scanSourceForReactUi(
        [
          "import { signal } from './reactive';",
          "import { h } from 'preact';",
          "const m = await import('@scope/react-like');",
        ].join('\n'),
        'src/lib/ok.ts'
      )
    ).toEqual([]);

    const root = mkdtempSync(join(tmpdir(), 'rbelby-react-guard-'));
    try {
      mkdirSync(join(root, 'src', 'components'), { recursive: true });
      writeFileSync(
        join(root, 'src', 'components', 'Counter.tsx'),
        'export const Counter = () => null;\n'
      );
      writeFileSync(
        join(root, 'src', 'components', 'Legacy.jsx'),
        'export const Legacy = () => null;\n'
      );
      writeFileSync(
        join(root, 'src', 'components', 'sneaky.ts'),
        "export const load = () => import(\n  'react-dom'\n);\n"
      );

      const violations = checkNoReactUi(root);
      expect(violations).toHaveLength(3);
      expect(
        violations.some((v) => v.startsWith('src/components/Counter.tsx:1:'))
      ).toBe(true);
      expect(
        violations.some((v) => v.startsWith('src/components/Legacy.jsx:1:'))
      ).toBe(true);
      expect(
        violations.some((v) => v.startsWith('src/components/sneaky.ts:1:'))
      ).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('passes cleanly on the repository src/ tree', () => {
    expect(checkNoReactUi()).toEqual([]);
  });
});
