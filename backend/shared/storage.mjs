// Storage layer: Amazon S3 in AWS, a local folder for development and tests.
// Both drivers expose the same small interface and support conditional writes,
// which the index updates rely on (optimistic concurrency via ETags).
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';

export class PreconditionFailed extends Error {
  constructor(key) { super(`Precondition failed for ${key}`); this.name = 'PreconditionFailed'; }
}

/**
 * @typedef {object} Storage
 * @property {(key: string) => Promise<{ data: any, etag: string } | null>} getJson
 * @property {(key: string, data: any, opts?: { ifMatch?: string, ifNoneMatch?: '*' }) => Promise<string>} putJson
 * @property {(key: string) => Promise<void>} delete
 * @property {(prefix: string) => Promise<string[]>} list
 */

// ---------- S3 ----------
export function s3Storage({ bucket, client }) {
  let sdk;
  const lib = async () => (sdk ??= await import('@aws-sdk/client-s3'));
  const s3 = async () => client ?? (client = new (await lib()).S3Client({}));

  return {
    async getJson(key) {
      const { GetObjectCommand } = await lib();
      try {
        const res = await (await s3()).send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        return { data: JSON.parse(await res.Body.transformToString()), etag: res.ETag };
      } catch (err) {
        if (err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) return null;
        throw err;
      }
    },
    async putJson(key, data, { ifMatch, ifNoneMatch } = {}) {
      const { PutObjectCommand } = await lib();
      try {
        const res = await (await s3()).send(new PutObjectCommand({
          Bucket: bucket, Key: key, Body: JSON.stringify(data, null, 2),
          ContentType: 'application/json', IfMatch: ifMatch, IfNoneMatch: ifNoneMatch,
        }));
        return res.ETag;
      } catch (err) {
        if (err.$metadata?.httpStatusCode === 412 || err.name === 'PreconditionFailed') throw new PreconditionFailed(key);
        throw err;
      }
    },
    async delete(key) {
      const { DeleteObjectCommand } = await lib();
      await (await s3()).send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
    async list(prefix) {
      const { ListObjectsV2Command } = await lib();
      const keys = [];
      let token;
      do {
        const res = await (await s3()).send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }));
        for (const o of res.Contents ?? []) keys.push(o.Key);
        token = res.IsTruncated ? res.NextContinuationToken : undefined;
      } while (token);
      return keys;
    },
  };
}

// ---------- Local folder (dev + tests) ----------
export function localStorage({ dir }) {
  const path = (key) => join(dir, ...key.split('/'));
  const etagOf = (buf) => `"${createHash('md5').update(buf).digest('hex')}"`;

  async function readRaw(key) {
    try { return await readFile(path(key)); } catch (err) { if (err.code === 'ENOENT') return null; throw err; }
  }

  // S3 evaluates If-Match / If-None-Match atomically. Emulate that with a per-key queue so
  // the precondition check and the write can't interleave with another writer.
  const locks = new Map();
  function withLock(key, fn) {
    const prev = locks.get(key) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    const tail = run.catch(() => {});
    locks.set(key, tail);
    tail.then(() => { if (locks.get(key) === tail) locks.delete(key); });
    return run;
  }

  return {
    async getJson(key) {
      const buf = await readRaw(key);
      return buf ? { data: JSON.parse(buf.toString('utf8')), etag: etagOf(buf) } : null;
    },
    putJson(key, data, { ifMatch, ifNoneMatch } = {}) {
      return withLock(key, async () => {
        const current = await readRaw(key);
        if (ifNoneMatch === '*' && current) throw new PreconditionFailed(key);
        if (ifMatch && (!current || etagOf(current) !== ifMatch)) throw new PreconditionFailed(key);
        const buf = Buffer.from(JSON.stringify(data, null, 2));
        await mkdir(dirname(path(key)), { recursive: true });
        await writeFile(path(key), buf);
        return etagOf(buf);
      });
    },
    async delete(key) {
      await rm(path(key), { force: true });
    },
    async list(prefix) {
      const out = [];
      async function walk(d) {
        let entries;
        try { entries = await readdir(d, { withFileTypes: true }); } catch (err) { if (err.code === 'ENOENT') return; throw err; }
        for (const e of entries) {
          const p = join(d, e.name);
          if (e.isDirectory()) await walk(p);
          else out.push(relative(dir, p).split(sep).join('/'));
        }
      }
      await walk(dir);
      return out.filter((k) => k.startsWith(prefix)).sort();
    },
  };
}

let cached;
/** Storage chosen from env: STORAGE_DRIVER=local uses DATA_DIR, otherwise S3 SUBMISSIONS_BUCKET. */
export function storageFromEnv(env = process.env) {
  if (cached) return cached;
  if (env.STORAGE_DRIVER === 'local') return (cached = localStorage({ dir: env.DATA_DIR ?? '.local-data' }));
  if (!env.SUBMISSIONS_BUCKET) throw new Error('SUBMISSIONS_BUCKET is not set');
  return (cached = s3Storage({ bucket: env.SUBMISSIONS_BUCKET }));
}
