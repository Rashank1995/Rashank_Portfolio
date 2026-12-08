// Store backed by the GitHub repository: used on Vercel. Every save becomes
// one commit on the branch, which Vercel then deploys.
//
// Needs a fine-grained personal access token limited to this one repository
// with "Contents: Read and write" permission.

import { blobSha } from './git-blob.js';

const API = 'https://api.github.com';

export function githubStore({ token, repo, branch = 'main', fetchImpl = fetch }) {
  if (!token || !repo) throw new Error('GITHUB_TOKEN and GITHUB_REPO must be set');

  async function gh(method, path, body) {
    const res = await fetchImpl(`${API}/repos/${repo}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'portfolio-cms',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(`GitHub ${method} ${path} failed: ${res.status} ${text.slice(0, 200)}`);
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : res.json();
  }

  const head = async () => (await gh('GET', `/git/ref/heads/${encodeURIComponent(branch)}`)).object.sha;

  // A commit's tree never changes, so cache it for the life of this store.
  const trees = new Map();
  async function tree(commitSha) {
    if (!trees.has(commitSha)) trees.set(commitSha, loadTree(commitSha));
    return trees.get(commitSha);
  }
  async function loadTree(commitSha) {
    const commit = await gh('GET', `/git/commits/${commitSha}`);
    const t = await gh('GET', `/git/trees/${commit.tree.sha}?recursive=1`);
    if (t.truncated) throw new Error('Repository tree too large to list');
    return { treeSha: commit.tree.sha, entries: t.tree.filter((e) => e.type === 'blob') };
  }

  return {
    mode: 'github',
    repo,
    branch,

    async list(dirs) {
      const { entries } = await tree(await head());
      return entries
        .filter((e) => dirs.some((d) => e.path.startsWith(`${d}/`)))
        .map((e) => ({ path: e.path, sha: e.sha, size: e.size }));
    },

    async read(paths) {
      const { entries } = await tree(await head());
      const byPath = new Map(entries.map((e) => [e.path, e.sha]));
      const out = {};
      await Promise.all(
        paths.map(async (p) => {
          const sha = byPath.get(p);
          if (!sha) throw Object.assign(new Error(`Not found: ${p}`), { status: 404 });
          const blob = await gh('GET', `/git/blobs/${sha}`);
          out[p] = Buffer.from(blob.content, 'base64');
        }),
      );
      return out;
    },

    /** files: { path: Buffer | string | null (delete) } — all in one commit. */
    async commit({ files, message }) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const parent = await head();
        const { treeSha, entries } = await tree(parent);
        const existing = new Map(entries.map((e) => [e.path, e.sha]));
        const items = [];
        for (const [path, data] of Object.entries(files)) {
          if (data === null) {
            if (existing.has(path)) items.push({ path, mode: '100644', type: 'blob', sha: null });
            continue;
          }
          if (existing.get(path) === blobSha(Buffer.from(data))) continue; // unchanged
          const blob = await gh('POST', '/git/blobs', { content: Buffer.from(data).toString('base64'), encoding: 'base64' });
          items.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
        }
        if (!items.length) return { commit: parent, url: null, unchanged: true };
        const newTree = await gh('POST', '/git/trees', { base_tree: treeSha, tree: items });
        if (newTree.sha === treeSha) return { commit: parent, url: null, unchanged: true };
        const commit = await gh('POST', '/git/commits', { message, tree: newTree.sha, parents: [parent] });
        try {
          await gh('PATCH', `/git/refs/heads/${encodeURIComponent(branch)}`, { sha: commit.sha, force: false });
          return { commit: commit.sha, url: `https://github.com/${repo}/commit/${commit.sha}` };
        } catch (e) {
          // Someone pushed in between: rebuild on the new head once.
          if (e.status !== 422 || attempt) throw e;
        }
      }
      throw new Error('Could not update the branch');
    },

    async history() {
      const commits = await gh('GET', `/commits?sha=${encodeURIComponent(branch)}&per_page=15`);
      return commits.map((c) => ({
        sha: c.sha,
        message: c.commit.message.split('\n')[0],
        date: c.commit.author?.date,
        author: c.commit.author?.name,
        url: c.html_url,
      }));
    },
  };
}
