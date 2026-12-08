// The admin API, independent of the hosting platform. Both the Vercel function
// (api/cms.js) and the local dev server (scripts/dev.mjs) call handle().
//
//   GET  session            -> { authenticated, mode }
//   POST login {password}   -> sets the session cookie
//   POST logout
//   GET  content            -> { content, versions, mode, repo, branch }
//   POST save {docs, versions, deleteProjects, message}
//   GET  media              -> { files: [{ path, size }] }
//   POST upload {files: [{ path, data(base64) }]}
//   POST delete-media {paths}
//   GET  history            -> { commits }

import { renderSite } from '../site.js';
import { validateContent, validateDoc, SLUG } from '../schema.js';
import { serialize } from '../node/content.js';
import * as auth from './auth.js';

const MAX_UPLOAD = 4 * 1024 * 1024; // Vercel caps request bodies at 4.5 MB
const UPLOAD_PATH = /^assets\/(?:img\/|docs\/)?[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.(jpe?g|png|webp|pdf)$/;
const MAGIC = {
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  jpeg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png: (b) => b.subarray(0, 4).toString('hex') === '89504e47',
  webp: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP',
  pdf: (b) => b.subarray(0, 5).toString() === '%PDF-',
};

class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const docPath = (key) => {
  if (key === 'site' || key === 'home' || key === 'about') return `content/${key}.json`;
  const m = /^project:(.+)$/.exec(key);
  if (m && SLUG.test(m[1])) return `content/projects/${m[1]}.json`;
  throw new HttpError(400, `Unknown document "${key}"`);
};

async function loadContent(store) {
  const files = (await store.list(['content'])).filter((f) => f.path.endsWith('.json'));
  const data = await store.read(files.map((f) => f.path));
  const content = { projects: {} };
  const versions = {};
  for (const f of files) {
    versions[f.path] = f.sha;
    const doc = JSON.parse(data[f.path].toString('utf8'));
    const m = /^content\/(site|home|about)\.json$/.exec(f.path);
    if (m) content[m[1]] = doc;
    else {
      const p = /^content\/projects\/([a-z0-9-]+)\.json$/.exec(f.path);
      if (p) content.projects[p[1]] = doc;
    }
  }
  if (!content.site || !content.home || !content.about) throw new HttpError(500, 'Content files are missing from the repository');
  return { content, versions };
}

/** Every assets/ path the content points at, so missing files are caught before publishing. */
function referencedAssets(content) {
  const out = new Set();
  const walk = (v) => {
    if (typeof v === 'string') {
      if (/^assets\/[\w./-]+$/.test(v)) out.add(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(content);
  return out;
}

async function save(store, body) {
  const { docs = {}, versions = {}, deleteProjects = [], message } = body || {};
  if (typeof docs !== 'object' || Array.isArray(docs)) throw new HttpError(400, 'Nothing to save');
  const { content, versions: current } = await loadContent(store);

  // Refuse to overwrite a document someone changed since it was loaded.
  const conflicts = [];
  for (const key of Object.keys(docs)) {
    const path = docPath(key);
    if (current[path] && versions[path] !== current[path]) conflicts.push(key);
    if (!current[path] && versions[path]) conflicts.push(key); // deleted elsewhere
  }
  for (const slug of deleteProjects) {
    const path = docPath(`project:${slug}`);
    if (current[path] && versions[path] && versions[path] !== current[path]) conflicts.push(`project:${slug}`);
  }
  if (conflicts.length)
    throw new HttpError(409, 'These were changed somewhere else since you opened them. Reload to get the latest version.', { conflicts });

  // Merge the edits in.
  const next = { ...content, projects: { ...content.projects } };
  for (const [key, doc] of Object.entries(docs)) {
    if (key.startsWith('project:')) next.projects[key.slice(8)] = doc;
    else next[key] = doc;
  }
  for (const slug of deleteProjects) {
    if (!SLUG.test(slug)) throw new HttpError(400, `Bad case study address "${slug}"`);
    delete next.projects[slug];
    next.home = { ...next.home, work: { ...next.home.work, projects: next.home.work.projects.filter((s) => s !== slug) } };
    docs.home = next.home;
  }

  const problems = validateContent(next);
  const assets = new Set((await store.list(['assets'])).map((f) => f.path));
  for (const a of referencedAssets(next)) if (!assets.has(a)) problems.push(`Missing file: ${a} — upload it in Media first`);
  if (problems.length) throw new HttpError(422, 'Fix these before publishing', { problems });

  // Content documents, regenerated pages, and pages of unpublished case studies removed.
  const files = {};
  for (const [key, doc] of Object.entries(docs)) files[docPath(key)] = serialize(doc);
  for (const slug of deleteProjects) files[docPath(`project:${slug}`)] = null;
  const generated = renderSite(next);
  Object.assign(files, generated);
  for (const f of await store.list(['work'])) {
    if (/^work\/[^/]+\/index\.html$/.test(f.path) && !(f.path in generated)) files[f.path] = null;
  }

  const result = await store.commit({ files, message: (typeof message === 'string' && message.trim().slice(0, 120)) || 'Update site content from the admin' });
  const { versions: after } = await loadContent(store);
  return { ok: true, ...result, versions: after };
}

async function upload(store, body) {
  const list = Array.isArray(body?.files) ? body.files : [];
  if (!list.length) throw new HttpError(400, 'No files');
  const files = {};
  let total = 0;
  for (const f of list) {
    if (typeof f?.path !== 'string' || !UPLOAD_PATH.test(f.path))
      throw new HttpError(400, `Not allowed: ${f?.path}. Use a JPG, PNG, WebP or PDF with a simple file name.`);
    const buf = Buffer.from(String(f.data || ''), 'base64');
    const ext = f.path.split('.').pop().toLowerCase();
    if (!buf.length || !MAGIC[ext](buf)) throw new HttpError(400, `${f.path} isn't a real ${ext.toUpperCase()} file`);
    total += buf.length;
    files[f.path] = buf;
  }
  if (total > MAX_UPLOAD) throw new HttpError(413, 'Upload is over 4 MB. Try a smaller file.');
  const names = Object.keys(files);
  const result = await store.commit({ files, message: `Upload ${names.length === 1 ? names[0] : `${names.length} files`} from the admin` });
  return { ok: true, ...result, paths: names };
}

async function deleteMedia(store, body) {
  const paths = Array.isArray(body?.paths) ? body.paths : [];
  if (!paths.length || paths.some((p) => typeof p !== 'string' || !UPLOAD_PATH.test(p))) throw new HttpError(400, 'Nothing to delete');
  const { content } = await loadContent(store);
  const used = referencedAssets(content);
  const inUse = paths.filter((p) => used.has(p));
  if (inUse.length) throw new HttpError(409, 'Still used on the site — remove it from the page first', { inUse });
  const files = Object.fromEntries(paths.map((p) => [p, null]));
  return { ok: true, ...(await store.commit({ files, message: `Delete ${paths.length === 1 ? paths[0] : `${paths.length} files`} from the admin` })) };
}

async function media(store) {
  const files = (await store.list(['assets']))
    .filter((f) => /\.(jpe?g|png|webp|pdf)$/i.test(f.path))
    .map(({ path, size }) => ({ path, size }))
    .sort((a, b) => a.path.localeCompare(b.path));
  return { files };
}

/**
 * opts = { store, password, secret, secure }
 * req  = { method, action, body, headers: { cookie, 'x-cms' }, ip }
 * returns { status, body, cookie? }
 */
export async function handle(opts, req) {
  const { store, password, secret, secure } = opts;
  const json = (status, body, cookie) => ({ status, body, cookie });
  try {
    if (!password || !secret) return json(503, { error: 'The admin is not set up yet: ADMIN_PASSWORD and SESSION_SECRET must be set.' });

    const signedIn = auth.verifySession(secret, auth.readCookie(req.headers.cookie));
    const write = req.method === 'POST';
    // Writes must come from the admin page itself (custom header + JSON),
    // which a cross-site form or image tag cannot send.
    if (write && req.headers['x-cms'] !== '1') return json(403, { error: 'Forbidden' });

    switch (`${req.method} ${req.action}`) {
      case 'GET session':
        return json(200, { authenticated: signedIn, mode: store.mode });

      case 'POST login': {
        if (auth.tooManyAttempts(req.ip)) return json(429, { error: 'Too many attempts. Try again in 15 minutes.' });
        if (!auth.passwordMatches(req.body?.password, password)) {
          auth.recordFailure(req.ip);
          await new Promise((r) => setTimeout(r, 600));
          return json(401, { error: 'Wrong password' });
        }
        auth.clearFailures(req.ip);
        return json(200, { ok: true }, auth.sessionCookie(auth.issueSession(secret), secure));
      }

      case 'POST logout':
        return json(200, { ok: true }, auth.clearCookie(secure));
    }

    if (!signedIn) return json(401, { error: 'Please sign in' });

    switch (`${req.method} ${req.action}`) {
      case 'GET content': {
        const { content, versions } = await loadContent(store);
        return json(200, { content, versions, mode: store.mode, repo: store.repo, branch: store.branch });
      }
      case 'POST validate': {
        const kind = req.body?.kind;
        if (!['site', 'home', 'about', 'project'].includes(kind)) throw new HttpError(400, 'Unknown kind');
        return json(200, { problems: validateDoc(kind, req.body.doc) });
      }
      case 'POST save':
        return json(200, await save(store, req.body));
      case 'GET media':
        return json(200, await media(store));
      case 'POST upload':
        return json(200, await upload(store, req.body));
      case 'POST delete-media':
        return json(200, await deleteMedia(store, req.body));
      case 'GET history':
        return json(200, { commits: await store.history() });
      default:
        return json(404, { error: 'Not found' });
    }
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message, ...e.extra });
    console.error('[cms]', e);
    return json(e.status === 401 || e.status === 403 ? 502 : 500, {
      error: e.status === 401 || e.status === 403 ? 'GitHub refused the request — check GITHUB_TOKEN' : 'Something went wrong on the server',
    });
  }
}
