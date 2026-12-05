#!/usr/bin/env node
// Rejects `.tsx`/`.jsx` files and React/framework imports anywhere under `src/` (see docs/adr/0007-emdash-cms-editorial-persistence.md).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC_DIR = 'src';
const FORBIDDEN_EXT = /\.[cm]?[jt]sx$/i;
const CHECKED_EXT = /\.(?:astro|[cm]?[jt]s|mdx?)$/i;
const STATIC_IMPORT_RE =
  /\b(?:from|import)\s*['"]((?:react|react-dom|@astrojs\/react)(?:\/[^'"]*)?)['"]/g;
const DYNAMIC_CALL_RE =
  /\b(?:import|require)\s*\(\s*['"]((?:react|react-dom|@astrojs\/react)(?:\/[^'"]*)?)['"]\s*\)/g;
const CLIENT_REACT_RE =
  /\bclient:only\s*=\s*(?:['"]react['"]|\{\s*['"]react['"]\s*\})/g;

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

const violations = [];
for (const file of walk(SRC_DIR)) {
  const rel = relative(process.cwd(), file).replaceAll('\\', '/');
  if (FORBIDDEN_EXT.test(rel)) {
    violations.push(
      `${rel}:1: JSX/TSX files are forbidden under ${SRC_DIR}/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)`
    );
    continue;
  }
  if (!CHECKED_EXT.test(rel)) continue;

  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, index) => {
    for (const pattern of [STATIC_IMPORT_RE, DYNAMIC_CALL_RE]) {
      pattern.lastIndex = 0;
      for (const match of line.matchAll(pattern)) {
        violations.push(
          `${rel}:${index + 1}: forbidden React import "${match[1]}" in ${SRC_DIR}/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)`
        );
      }
    }
    CLIENT_REACT_RE.lastIndex = 0;
    for (const match of line.matchAll(CLIENT_REACT_RE)) {
      violations.push(
        `${rel}:${index + 1}: forbidden React hydration directive "${match[0]}" in ${SRC_DIR}/ (see docs/adr/0007-emdash-cms-editorial-persistence.md)`
      );
    }
  });
}

if (violations.length > 0) {
  console.error(violations.join('\n'));
  process.exitCode = 1;
}
