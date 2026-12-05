#!/usr/bin/env node
// Rejects raw `rb-*` palette tokens outside `src/styles/global.css` (see DESIGN.md).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC_DIR = 'src';
const ALLOWED_FILE = 'src/styles/global.css';
const CHECKED_EXT = /\.(?:astro|m?ts|m?js|css)$/;
const RAW_RB_TOKEN =
  /\b(?:rb-pine|rb-cornflower|rb-lime|rb-sand|rb-mist|rb-ink(?:-muted)?|rb-paper|rb-rust|rb-sign-green)\b/g;

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (CHECKED_EXT.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const violations = [];
for (const file of walk(SRC_DIR)) {
  const rel = relative(process.cwd(), file).replaceAll('\\', '/');
  if (rel === ALLOWED_FILE) continue;
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, index) => {
    for (const match of line.matchAll(RAW_RB_TOKEN)) {
      violations.push(
        `${rel}:${index + 1}: raw palette token "${match[0]}" is forbidden outside ${ALLOWED_FILE} (use a semantic token; see DESIGN.md)`
      );
    }
  });
}

if (violations.length > 0) {
  console.error(violations.join('\n'));
  process.exitCode = 1;
}
