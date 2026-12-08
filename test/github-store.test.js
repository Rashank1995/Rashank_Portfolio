import { test } from 'node:test';
import assert from 'node:assert/strict';
import { githubStore } from '../cms/server/store-github.js';
import { blobSha } from '../cms/server/git-blob.js';

// A tiny fake of the GitHub git-data API: one branch, flat trees.
function fakeGitHub(files) {
  const blobs = new Map();
  const trees = new Map();
  const commits = new Map();
  let n = 0;
  const id = (p) => `${p}${++n}`.padEnd(40, '0');
  const putTree = (entries) => {
    const sha = id('t');
    trees.set(sha, entries);
    return sha;
  };
  const initial = Object.entries(files).map(([path, text]) => {
    const sha = blobSha(Buffer.from(text));
    blobs.set(sha, Buffer.from(text));
    return { path, sha, type: 'blob', size: text.length };
  });
  let head = id('c');
  commits.set(head, { tree: putTree(initial) });
  const calls = [];

  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    const p = u.pathname.replace('/repos/me/site', '');
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push(`${init.method} ${p}`);
    const ok = (o, status = 200) => ({ ok: true, status, json: async () => o, text: async () => '' });
    if (p === '/git/ref/heads/main') return ok({ object: { sha: head } });
    if (p.startsWith('/git/commits/')) return ok({ tree: { sha: commits.get(p.split('/').pop()).tree } });
    if (p.startsWith('/git/trees/') && init.method === 'GET') return ok({ tree: trees.get(p.split('/').pop()), truncated: false });
    if (p.startsWith('/git/blobs/')) return ok({ content: blobs.get(p.split('/').pop()).toString('base64') });
    if (p === '/git/blobs') {
      const buf = Buffer.from(body.content, 'base64');
      const sha = blobSha(buf);
      blobs.set(sha, buf);
      return ok({ sha }, 201);
    }
    if (p === '/git/trees') {
      const base = new Map(trees.get(body.base_tree).map((e) => [e.path, e]));
      for (const e of body.tree) e.sha === null ? base.delete(e.path) : base.set(e.path, { path: e.path, sha: e.sha, type: 'blob', size: 1 });
      return ok({ sha: putTree([...base.values()]) }, 201);
    }
    if (p === '/git/commits') {
      const sha = id('c');
      commits.set(sha, { tree: body.tree, parent: body.parents[0], message: body.message });
      return ok({ sha }, 201);
    }
    if (p === '/git/refs/heads/main') {
      head = body.sha;
      return ok({});
    }
    throw new Error(`unexpected ${init.method} ${p}`);
  };
  return { fetchImpl, calls, read: () => new Map(trees.get(commits.get(head).tree).map((e) => [e.path, blobs.get(e.sha).toString()])) };
}

test('github store lists, reads and commits in one commit, skipping unchanged files', async () => {
  const gh = fakeGitHub({ 'content/site.json': '{"a":1}\n', 'work/x/index.html': '<p>x</p>', 'index.html': '<p>home</p>' });
  const store = githubStore({ token: 't', repo: 'me/site', fetchImpl: gh.fetchImpl });

  assert.deepEqual((await store.list(['content'])).map((f) => f.path), ['content/site.json']);
  assert.equal((await store.read(['content/site.json']))['content/site.json'].toString(), '{"a":1}\n');

  gh.calls.length = 0;
  const r = await store.commit({ files: { 'content/site.json': '{"a":2}\n', 'index.html': '<p>home</p>', 'work/x/index.html': null }, message: 'm' });
  assert.ok(r.commit);
  assert.equal(gh.calls.filter((c) => c === 'POST /git/blobs').length, 1, 'only the changed file is uploaded');
  assert.equal(gh.calls.filter((c) => c === 'POST /git/commits').length, 1);
  const files = gh.read();
  assert.equal(files.get('content/site.json'), '{"a":2}\n');
  assert.ok(!files.has('work/x/index.html'));
});

test('github store makes no commit when nothing changed', async () => {
  const gh = fakeGitHub({ 'index.html': '<p>home</p>' });
  const store = githubStore({ token: 't', repo: 'me/site', fetchImpl: gh.fetchImpl });
  const r = await store.commit({ files: { 'index.html': '<p>home</p>' }, message: 'm' });
  assert.equal(r.unchanged, true);
  assert.ok(!gh.calls.includes('POST /git/commits'));
});
