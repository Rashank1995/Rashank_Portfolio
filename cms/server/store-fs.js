// Store backed by the local checkout: used by `npm run admin`. Saving writes
// the files to disk; committing and pushing is left to you.
import fs from 'node:fs/promises';
import path from 'node:path';
import { blobSha } from './git-blob.js';

export function fsStore(root) {
  const abs = (p) => {
    const full = path.resolve(root, p);
    if (!full.startsWith(path.resolve(root) + path.sep)) throw new Error(`Path outside the site: ${p}`);
    return full;
  };

  async function walk(dir, out) {
    let entries;
    try {
      entries = await fs.readdir(abs(dir), { withFileTypes: true });
    } catch {
      return out;
    }
    for (const e of entries) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) await walk(rel, out);
      else if (e.isFile()) {
        const buf = await fs.readFile(abs(rel));
        out.push({ path: rel, sha: blobSha(buf), size: buf.length });
      }
    }
    return out;
  }

  return {
    mode: 'local',

    async list(dirs) {
      const out = [];
      for (const d of dirs) await walk(d, out);
      return out;
    },

    async read(paths) {
      const out = {};
      for (const p of paths) out[p] = await fs.readFile(abs(p));
      return out;
    },

    async commit({ files }) {
      for (const [p, data] of Object.entries(files)) {
        const file = abs(p);
        if (data === null) {
          await fs.rm(file, { force: true });
          // Remove the page's folder too once it is empty (e.g. work/<slug>/).
          await fs.rmdir(path.dirname(file)).catch(() => {});
        } else {
          await fs.mkdir(path.dirname(file), { recursive: true });
          await fs.writeFile(file, data);
        }
      }
      return { commit: null, url: null };
    },

    async history() {
      return [];
    },
  };
}
