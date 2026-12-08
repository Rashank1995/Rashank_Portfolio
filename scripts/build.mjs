#!/usr/bin/env node
// Regenerate the site's HTML (and sitemap) from content/*.json.
//   node scripts/build.mjs          write the files
//   node scripts/build.mjs --check  exit 1 if any generated file is out of date
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContent } from '../cms/node/content.js';
import { renderSite } from '../cms/site.js';
import { validateContent } from '../cms/schema.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');

const content = await loadContent(root);
const problems = validateContent(content);
if (problems.length) {
  console.error('Content has problems:\n' + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}

const files = renderSite(content);
const stale = [];
for (const [rel, html] of Object.entries(files)) {
  const file = path.join(root, rel);
  const current = await fs.readFile(file, 'utf8').catch(() => null);
  if (current === html) continue;
  stale.push(rel);
  if (!check) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, html);
  }
}

if (check) {
  if (stale.length) {
    console.error(`Out of date — run "npm run build":\n${stale.map((f) => `  - ${f}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`All ${Object.keys(files).length} generated files are up to date.`);
} else {
  console.log(stale.length ? `Updated ${stale.length} file(s):\n${stale.map((f) => `  - ${f}`).join('\n')}` : 'Nothing to update.');
}
