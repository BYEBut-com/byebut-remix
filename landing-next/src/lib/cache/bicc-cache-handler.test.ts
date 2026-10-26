// @vitest-environment node
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import BiccCacheHandler from './bicc-cache-handler.mjs';

type StoredEntry = {
  bytes: Buffer;
  tags: string[];
};

describe('BICC Next.js cache handler', () => {
  const entries = new Map<string, StoredEntry>();
  let server: ReturnType<typeof createServer>;
  let baseUrl: string;
  let originalUrl: string | undefined;
  let originalToken: string | undefined;

  beforeEach(async () => {
    entries.clear();
    originalUrl = process.env.BICC_CACHE_URL;
    originalToken = process.env.BICC_CACHE_TOKEN;
    process.env.BICC_CACHE_TOKEN = 'test-token';

    server = createServer((request, response) => {
      if (request.headers.authorization !== 'Bearer test-token') {
        response.writeHead(401).end();
        return;
      }
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        const body = Buffer.concat(chunks);
        const key = new URL(request.url ?? '/', 'http://localhost').pathname.split('/').at(-1);

        if (request.method === 'GET' && key && entries.has(key)) {
          response.writeHead(200, { 'content-type': 'application/octet-stream' });
          response.end(entries.get(key)?.bytes);
          return;
        }
        if (request.method === 'GET') {
          response.writeHead(404).end();
          return;
        }
        if (request.method === 'PUT' && key) {
          const tagLength = body.readUInt32BE(0);
          const tags = JSON.parse(body.subarray(4, 4 + tagLength).toString()) as string[];
          entries.set(key, { bytes: body.subarray(4 + tagLength), tags });
          response.writeHead(204).end();
          return;
        }
        if (request.method === 'DELETE' && key) {
          entries.delete(key);
          response.writeHead(204).end();
          return;
        }
        if (request.method === 'POST' && request.url === '/v1/tags/revalidate') {
          const { tags } = JSON.parse(body.toString()) as { tags: string[] };
          for (const [entryKey, entry] of entries) {
            if (entry.tags.some((tag) => tags.includes(tag))) {
              entries.delete(entryKey);
            }
          }
          response.writeHead(204).end();
          return;
        }
        response.writeHead(404).end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
    process.env.BICC_CACHE_URL = baseUrl;
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    if (originalUrl === undefined) {
      delete process.env.BICC_CACHE_URL;
    } else {
      process.env.BICC_CACHE_URL = originalUrl;
    }
    if (originalToken === undefined) {
      delete process.env.BICC_CACHE_TOKEN;
    } else {
      process.env.BICC_CACHE_TOKEN = originalToken;
    }
  });

  it('round-trips Next cache entries and tag metadata', async () => {
    const handler = new BiccCacheHandler({ revalidatedTags: [] });
    const entry = {
      kind: 'FETCH',
      data: { body: 'serialized response', headers: {}, url: 'https://example.test' },
      tags: ['post:42'],
      revalidate: 60,
    };

    await handler.set('next-cache-key', entry, { fetchCache: true, tags: ['post:42'] });
    const result = await handler.get('next-cache-key', { kind: 'FETCH', tags: ['post:42'] });

    expect(result?.value).toEqual(entry);
    expect(result?.lastModified).toEqual(expect.any(Number));
    expect(entries.size).toBe(1);
  });

  it('invalidates every entry associated with a tag', async () => {
    const handler = new BiccCacheHandler({ revalidatedTags: [] });
    const entry = { kind: 'FETCH', data: { body: 'value' }, tags: ['post:42'], revalidate: 60 };
    await handler.set('key-a', entry, { fetchCache: true, tags: ['post:42'] });
    await handler.set('key-b', entry, { fetchCache: true, tags: ['post:42'] });

    await handler.revalidateTag('post:42');

    expect(await handler.get('key-a', { kind: 'FETCH' })).toBeNull();
    expect(await handler.get('key-b', { kind: 'FETCH' })).toBeNull();
    expect(entries.size).toBe(0);
  });

  it('deletes cache entries and rejects invalid service configuration', async () => {
    const handler = new BiccCacheHandler({ revalidatedTags: [] });
    await handler.set('key-to-delete', { kind: 'REDIRECT', props: {} }, {});
    await handler.set('key-to-delete', null, {});
    expect(await handler.get('key-to-delete', {})).toBeNull();

    process.env.BICC_CACHE_URL = 'file:///tmp/cache';
    expect(() => new BiccCacheHandler({ revalidatedTags: [] })).toThrow(/HTTP\(S\) origin/);

    process.env.BICC_CACHE_URL = 'http://cache.example.test';
    expect(() => new BiccCacheHandler({ revalidatedTags: [] })).toThrow(/must use HTTPS/);

    process.env.BICC_CACHE_URL = 'https://cache.example.test';
    delete process.env.BICC_CACHE_TOKEN;
    expect(() => new BiccCacheHandler({ revalidatedTags: [] })).toThrow(/TOKEN is required/);

    process.env.BICC_CACHE_TOKEN = 'test-token';
    process.env.BICC_CACHE_URL = 'https://cache.example.test/?query=ignored';
    expect(() => new BiccCacheHandler({ revalidatedTags: [] })).toThrow(/without path/);
  });
});
