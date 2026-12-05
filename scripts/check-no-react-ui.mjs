#!/usr/bin/env node
// Rejects `.tsx`/`.jsx` files and React/framework imports anywhere under `src/` (see docs/adr/0007-emdash-cms-editorial-persistence.md).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const SRC_DIR = 'src';
const FORBIDDEN_EXT = /\.[cm]?[jt]sx$/i;
const CHECKED_EXT = /\.(?:astro|[cm]?[jt]s|mdx?)$/i;
const GAP = '(?:\\s|\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*)*';
const PKG = '((?:react|react-dom|@astrojs\\/react)(?:\\/[^\'"`\\s)]*)?)';
const STATIC_IMPORT_RE = new RegExp(
  `\\b(?:from|import)${GAP}(['"\`])${PKG}\\1`,
  'g'
);
const DYNAMIC_CALL_RE = new RegExp(
  `\\b(?:import|require)${GAP}\\(${GAP}(['"\`])${PKG}\\1${GAP}(?:,|\\))`,
  'g'
);
const CLIENT_REACT_RE = new RegExp(
  `\\bclient:only${GAP}=${GAP}(?:(['"\`])(?:react|@astrojs\\/react)\\1|\\{${GAP}(['"\`])(?:react|@astrojs\\/react)\\2${GAP}\\})`,
  'g'
);

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

function buildLineStarts(source) {
  const starts = [0];
  for (let i = 0; i < source.length; i++) {
    if (source.charCodeAt(i) === 10) {
      starts.push(i + 1);
    }
  }
  return starts;
}

function lineNumberAt(lineStarts, offset) {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lineStarts[mid] <= offset) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return high + 1;
}

export function scanSourceForReactUi(source, relPath) {
  const lineStarts = buildLineStarts(source);
  const findings = [];

  for (const pattern of [STATIC_IMPORT_RE, DYNAMIC_CALL_RE]) {
    pattern.lastIndex = 0;
    for (const match of source.matchAll(pattern)) {
      const line = lineNumberAt(lineStarts, match.index ?? 0);
      findings.push({
        offset: match.index ?? 0,
        message: `${relPath}:${line}: forbidden React import "${match[2]}" in ${SRC_DIR}/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)`,
      });
    }
  }

  CLIENT_REACT_RE.lastIndex = 0;
  for (const match of source.matchAll(CLIENT_REACT_RE)) {
    const line = lineNumberAt(lineStarts, match.index ?? 0);
    const snippet = match[0].replace(/\s+/g, ' ');
    findings.push({
      offset: match.index ?? 0,
      message: `${relPath}:${line}: forbidden React hydration directive "${snippet}" in ${SRC_DIR}/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)`,
    });
  }

  findings.sort((a, b) => a.offset - b.offset);
  return findings.map((entry) => entry.message);
}

export function checkNoReactUi(rootDir = process.cwd()) {
  const srcRoot = join(rootDir, SRC_DIR);
  if (!existsSync(srcRoot)) return [];

  const violations = [];
  for (const file of walk(srcRoot)) {
    const rel = relative(rootDir, file).replaceAll('\\', '/');
    if (FORBIDDEN_EXT.test(rel)) {
      violations.push(
        `${rel}:1: JSX/TSX files are forbidden under ${SRC_DIR}/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)`
      );
      continue;
    }
    if (!CHECKED_EXT.test(rel)) continue;

    violations.push(...scanSourceForReactUi(readFileSync(file, 'utf8'), rel));
  }

  return violations;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const violations = checkNoReactUi();
  if (violations.length > 0) {
    console.error(violations.join('\n'));
    process.exitCode = 1;
  }
}
