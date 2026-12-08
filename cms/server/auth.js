// Password login with a signed, expiring session cookie. No database: the
// cookie carries its own expiry and an HMAC, so any server instance that
// knows SESSION_SECRET can check it.
import crypto from 'node:crypto';

export const COOKIE = 'cms_session';
const WEEK = 7 * 24 * 60 * 60;

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest();

/** Constant-time password check (hashing first makes the lengths equal). */
export function passwordMatches(given, expected) {
  if (typeof given !== 'string' || !expected) return false;
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function issueSession(secret, now = Date.now()) {
  const payload = b64url(JSON.stringify({ exp: Math.floor(now / 1000) + WEEK, n: crypto.randomBytes(8).toString('hex') }));
  return `${payload}.${b64url(hmac(secret, payload))}`;
}

export function verifySession(secret, token, now = Date.now()) {
  if (!secret || typeof token !== 'string') return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expected = hmac(secret, payload);
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return false;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return typeof exp === 'number' && exp > now / 1000;
  } catch {
    return false;
  }
}

export function sessionCookie(token, secure) {
  return `${COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${WEEK}${secure ? '; Secure' : ''}`;
}

export function clearCookie(secure) {
  return `${COOKIE}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}

export function readCookie(header, name = COOKIE) {
  for (const part of String(header || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

// Best-effort brake on password guessing: per-IP failures within 15 minutes.
// (Serverless instances don't share memory, so this slows an attacker rather
// than stopping one; a long random ADMIN_PASSWORD is the real protection.)
const failures = new Map();
const WINDOW = 15 * 60 * 1000;
const LIMIT = 10;

export function tooManyAttempts(ip, now = Date.now()) {
  const f = failures.get(ip);
  return !!f && now - f.first < WINDOW && f.count >= LIMIT;
}

export function recordFailure(ip, now = Date.now()) {
  const f = failures.get(ip);
  if (!f || now - f.first >= WINDOW) failures.set(ip, { first: now, count: 1 });
  else f.count++;
}

export function clearFailures(ip) {
  failures.delete(ip);
}
