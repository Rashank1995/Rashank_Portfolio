// Vercel serverless function for the admin dashboard: /api/cms?action=…
// Environment variables (set in Vercel → Project → Settings → Environment Variables):
//   ADMIN_PASSWORD   the dashboard password (use a long random one)
//   SESSION_SECRET   any long random string; changing it signs everyone out
//   GITHUB_TOKEN     fine-grained token for this repo with Contents: read & write
//   GITHUB_REPO      e.g. Rashank1995/Rashank_Portfolio
//   GITHUB_BRANCH    optional, defaults to main
import { handle } from '../cms/server/handler.js';
import { githubStore } from '../cms/server/store-github.js';

export const config = { maxDuration: 30 };

export default async function cms(req, res) {
  const env = process.env;
  let store;
  try {
    store = env.GITHUB_TOKEN && env.GITHUB_REPO ? githubStore({ token: env.GITHUB_TOKEN, repo: env.GITHUB_REPO, branch: env.GITHUB_BRANCH || 'main' }) : null;
  } catch {
    store = null;
  }
  const result = store
    ? await handle(
        { store, password: env.ADMIN_PASSWORD, secret: env.SESSION_SECRET, secure: true },
        {
          method: req.method,
          action: String(req.query?.action || ''),
          body: typeof req.body === 'string' ? safeJson(req.body) : req.body,
          headers: { cookie: req.headers.cookie, 'x-cms': req.headers['x-cms'] },
          ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown',
        },
      )
    : { status: 503, body: { error: 'The admin is not set up yet: GITHUB_TOKEN and GITHUB_REPO must be set.' } };

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (result.cookie) res.setHeader('Set-Cookie', result.cookie);
  res.status(result.status).json(result.body);
}

function safeJson(s) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
