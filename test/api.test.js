import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../cms/server/handler.js';
import { fsStore } from '../cms/server/store-fs.js';
import { issueSession, verifySession } from '../cms/server/auth.js';
import { blobSha } from '../cms/server/git-blob.js';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let dir, opts;
const SECRET = 'test-secret';

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cms-test-'));
  for (const p of ['content', 'assets', 'work', 'about', 'index.html', 'sitemap.xml']) {
    await fs.cp(path.join(repo, p), path.join(dir, p), { recursive: true });
  }
  opts = { store: fsStore(dir), password: 'correct horse', secret: SECRET, secure: false };
});
after(() => fs.rm(dir, { recursive: true, force: true }));

const cookie = () => `cms_session=${issueSession(SECRET)}`;
const call = (method, action, body, { auth = true, csrf = true } = {}) =>
  handle(opts, {
    method,
    action,
    body,
    ip: '127.0.0.1',
    headers: { cookie: auth ? cookie() : '', 'x-cms': csrf ? '1' : undefined },
  });
const load = async () => (await call('GET', 'content')).body;

test('sessions: valid, tampered and expired', () => {
  const t = issueSession(SECRET);
  assert.ok(verifySession(SECRET, t));
  assert.ok(!verifySession('other', t));
  assert.ok(!verifySession(SECRET, t.slice(0, -2) + 'xx'));
  assert.ok(!verifySession(SECRET, issueSession(SECRET, Date.now() - 8 * 24 * 3600 * 1000)));
});

test('login sets a cookie only for the right password', async () => {
  const bad = await call('POST', 'login', { password: 'nope' }, { auth: false });
  assert.equal(bad.status, 401);
  assert.equal(bad.cookie, undefined);
  const good = await call('POST', 'login', { password: 'correct horse' }, { auth: false });
  assert.equal(good.status, 200);
  assert.match(good.cookie, /^cms_session=.+; Path=\/api; HttpOnly; SameSite=Strict/);
});

test('content needs a session, and writes need the admin header', async () => {
  assert.equal((await call('GET', 'content', null, { auth: false })).status, 401);
  assert.equal((await call('POST', 'save', {}, { csrf: false })).status, 403);
});

test('not configured -> 503', async () => {
  const r = await handle({ ...opts, password: '' }, { method: 'GET', action: 'session', headers: {} });
  assert.equal(r.status, 503);
});

test('saving an edit rewrites the content file and every page that shows it', async () => {
  const { content, versions } = await load();
  const site = structuredClone(content.site);
  site.availability.text = 'Booked until March';
  const r = await call('POST', 'save', { docs: { site }, versions });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  for (const page of ['index.html', 'about/index.html', 'work/bmw-dubai/index.html']) {
    assert.match(await fs.readFile(path.join(dir, page), 'utf8'), /Booked until March/);
  }
  const onDisk = await fs.readFile(path.join(dir, 'content/site.json'));
  assert.equal(r.body.versions['content/site.json'], blobSha(onDisk));
});

test('a stale version is refused with 409', async () => {
  const { content, versions } = await load();
  const stale = { ...versions, 'content/home.json': 'deadbeef' };
  const r = await call('POST', 'save', { docs: { home: content.home }, versions: stale });
  assert.equal(r.status, 409);
  assert.deepEqual(r.body.conflicts, ['home']);
});

test('invalid content is refused with the problems listed', async () => {
  const { content, versions } = await load();
  const home = structuredClone(content.home);
  home.hero.titleLines = [];
  home.work.projects.push('does-not-exist');
  const r = await call('POST', 'save', { docs: { home }, versions });
  assert.equal(r.status, 422);
  assert.ok(r.body.problems.some((p) => p.includes('home.hero.titleLines')));
  assert.ok(r.body.problems.some((p) => p.includes('does-not-exist')));
});

test('a new case study needs its images uploaded first, then publishes a page', async () => {
  const { content, versions } = await load();
  const p = structuredClone(content.projects['bmw-dubai']);
  p.card.title = 'New Thing';
  p.heroImage.src = 'assets/img/new-thing-1600.jpg';
  const home = structuredClone(content.home);
  home.work.projects.push('new-thing');
  let r = await call('POST', 'save', { docs: { 'project:new-thing': p, home }, versions });
  assert.equal(r.status, 422);
  assert.ok(r.body.problems.some((x) => x.includes('assets/img/new-thing-1600.jpg')));

  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
  r = await call('POST', 'upload', { files: [{ path: 'assets/img/new-thing-1600.jpg', data: jpeg }] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call('POST', 'save', { docs: { 'project:new-thing': p, home }, versions: (await load()).versions });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.match(await fs.readFile(path.join(dir, 'work/new-thing/index.html'), 'utf8'), /New Thing|new-thing-1600/);
  assert.match(await fs.readFile(path.join(dir, 'sitemap.xml'), 'utf8'), /work\/new-thing\//);
});

test('deleting a case study removes its page, file and home listing', async () => {
  const { versions } = await load();
  const r = await call('POST', 'save', { docs: {}, versions, deleteProjects: ['new-thing'] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await assert.rejects(fs.stat(path.join(dir, 'work/new-thing/index.html')));
  await assert.rejects(fs.stat(path.join(dir, 'content/projects/new-thing.json')));
  assert.ok(!(await load()).content.home.work.projects.includes('new-thing'));
});

test('uploads: only real images/PDFs with safe names', async () => {
  const png = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64');
  for (const bad of ['../evil.jpg', 'assets/img/../../x.jpg', 'assets/img/a.svg', 'assets/css/main.css', 'index.html']) {
    assert.equal((await call('POST', 'upload', { files: [{ path: bad, data: png }] })).status, 400, bad);
  }
  assert.equal((await call('POST', 'upload', { files: [{ path: 'assets/img/fake.jpg', data: png }] })).status, 400);
  assert.equal((await call('POST', 'upload', { files: [{ path: 'assets/img/ok.png', data: png }] })).status, 200);
});

test('media in use cannot be deleted; unused media can', async () => {
  let r = await call('POST', 'delete-media', { paths: ['assets/img/bmw-cover-800.jpg'] });
  assert.equal(r.status, 409);
  r = await call('POST', 'delete-media', { paths: ['assets/img/ok.png'] });
  assert.equal(r.status, 200);
  await assert.rejects(fs.stat(path.join(dir, 'assets/img/ok.png')));
});
