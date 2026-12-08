#!/usr/bin/env node
// Run the site and the admin dashboard locally:  npm run admin
// Saving in the dashboard writes content/*.json and the regenerated pages to
// this folder; commit and push them to publish.
//   PORT=4400            port to listen on (localhost only)
//   ADMIN_PASSWORD=…     password to use (otherwise a random one is printed)
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { handle } from '../cms/server/handler.js';
import { fsStore } from '../cms/server/store-fs.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 4400;
const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(6).toString('base64url');
const opts = { store: fsStore(root), password, secret: crypto.randomBytes(32).toString('hex'), secure: false };

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
};

async function readBody(req, limit = 6 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw Object.assign(new Error('Too large'), { status: 413 });
    chunks.push(c);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : null;
}

async function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.resolve(root, '.' + rel);
  if (!file.startsWith(root + path.sep) || /\/(\.git|node_modules)(\/|$)/.test(file)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  try {
    const stat = await fs.stat(file);
    if (stat.isDirectory()) {
      res.writeHead(301, { Location: url.pathname + '/' }).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await fs.readFile(file));
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (url.pathname !== '/api/cms') return serveStatic(req, res, url);
  let body = null;
  try {
    if (req.method === 'POST') body = await readBody(req);
  } catch (e) {
    res.writeHead(e.status || 400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Bad request' }));
    return;
  }
  const result = await handle(opts, {
    method: req.method,
    action: url.searchParams.get('action') || '',
    body,
    headers: { cookie: req.headers.cookie, 'x-cms': req.headers['x-cms'] },
    ip: req.socket.remoteAddress,
  });
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (result.cookie) headers['Set-Cookie'] = result.cookie;
  res.writeHead(result.status, headers).end(JSON.stringify(result.body));
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Site:   http://localhost:${port}/`);
  console.log(`Admin:  http://localhost:${port}/admin/`);
  if (!process.env.ADMIN_PASSWORD) console.log(`Password for this session: ${password}`);
  console.log('Saving writes files here; commit and push to publish.');
});
