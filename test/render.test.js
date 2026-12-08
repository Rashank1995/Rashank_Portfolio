import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContent } from '../cms/node/content.js';
import { renderSite } from '../cms/site.js';
import { validateContent } from '../cms/schema.js';
import { esc, inline, safeUrl } from '../cms/lib/html.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('committed pages match what the content generates', async () => {
  const files = renderSite(await loadContent(root));
  for (const [rel, html] of Object.entries(files)) {
    assert.equal(await fs.readFile(path.join(root, rel), 'utf8'), html, `${rel} is stale — run npm run build:site`);
  }
});

test('the committed content is valid', async () => {
  assert.deepEqual(validateContent(await loadContent(root)), []);
});

test('only listed projects are published, in order, with wrap-around next links', async () => {
  const c = await loadContent(root);
  c.projects['draft-one'] = structuredClone(c.projects['bmw-dubai']);
  c.home.work.projects = ['fujifilm-instax', 'bmw-dubai'];
  const files = renderSite(c);
  assert.deepEqual(Object.keys(files).filter((f) => f.startsWith('work/')).sort(), ['work/bmw-dubai/index.html', 'work/fujifilm-instax/index.html']);
  assert.match(files['work/bmw-dubai/index.html'], /class="next-proj" href="\.\.\/\.\.\/work\/fujifilm-instax\/"/);
  assert.match(files['index.html'], /Selected work — 001 \/ 002/);
  assert.match(files['work/fujifilm-instax/index.html'], /<p class="meta">01 — /);
  assert.ok(!files['sitemap.xml'].includes('draft-one'));
});

test('text is escaped and markup is limited to the light syntax', () => {
  assert.equal(esc('<b>"A & B"</b> '), '&lt;b&gt;&quot;A &amp; B&quot;&lt;/b&gt;&nbsp;');
  assert.equal(inline('feel *simple*.'), 'feel <em class="em">simple</em>.');
  assert.equal(inline('a **bold** move'), 'a <strong>bold</strong> move');
  assert.equal(inline('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(inline('[x](javascript:void)'), '<a class="tlink" href="#">x</a>');
  assert.equal(inline('[site](https://a.com/?q=1&r=2)'), '<a class="tlink" href="https://a.com/?q=1&amp;r=2" target="_blank" rel="noopener">site</a>');
  assert.equal(safeUrl('JavaScript:alert(1)'), '#');
  assert.equal(safeUrl('data:text/html,hi'), '#');
});
