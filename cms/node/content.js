// Reading and writing content/*.json on disk (Node only).
import fs from 'node:fs/promises';
import path from 'node:path';

export const CONTENT_DIR = 'content';

export async function loadContent(root) {
  const dir = path.join(root, CONTENT_DIR);
  const read = async (p) => JSON.parse(await fs.readFile(path.join(dir, p), 'utf8'));
  const projects = {};
  for (const f of (await fs.readdir(path.join(dir, 'projects'))).sort()) {
    if (f.endsWith('.json')) projects[f.slice(0, -5)] = await read(`projects/${f}`);
  }
  return { site: await read('site.json'), home: await read('home.json'), about: await read('about.json'), projects };
}

/** Repo path of each content document. */
export function contentPaths(content) {
  const paths = { site: 'content/site.json', home: 'content/home.json', about: 'content/about.json' };
  for (const slug of Object.keys(content.projects)) paths[`project:${slug}`] = `content/projects/${slug}.json`;
  return paths;
}

export const serialize = (doc) => JSON.stringify(doc, null, 2) + '\n';
