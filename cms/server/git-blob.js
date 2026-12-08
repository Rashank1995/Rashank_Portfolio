import crypto from 'node:crypto';

/** The id git gives a file's contents. Both stores use it as a document's version. */
export function blobSha(data) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
  return crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
}
