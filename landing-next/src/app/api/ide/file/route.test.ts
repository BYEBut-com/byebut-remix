import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  cookies: vi.fn(),
}));

vi.mock('@/lib/ide-access', () => ({
  authorizeIDEAccess: mocks.authorize,
}));

vi.mock('next/headers', () => ({
  cookies: mocks.cookies,
}));

import { GET, POST } from './route';

const testFilePath = 'landing-next/src/app/api/ide/file/.ide-save-route-test.txt';
const repoRoot =
  path.basename(process.cwd()).toLowerCase() === 'landing-next'
    ? path.resolve(process.cwd(), '..')
    : process.cwd();
const testFile = path.resolve(repoRoot, testFilePath);
const originalSidecarUrl = process.env.RUST_SIDECAR_URL;
const originalApiKey = process.env.SIDECAR_API_KEY;

describe('/api/ide/file route', () => {
  beforeEach(() => {
    mocks.authorize.mockResolvedValue({ allowed: true, status: 200 });
    mocks.cookies.mockResolvedValue({ get: () => undefined });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ status: 'ok', decisions: [{ kind: 'admit' }] })))
    );
    process.env.RUST_SIDECAR_URL = 'http://127.0.0.1:8080';
    process.env.SIDECAR_API_KEY = 'test-key';
    fs.rmSync(testFile, { force: true });
  });

  afterEach(() => {
    fs.rmSync(testFile, { force: true });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (originalSidecarUrl === undefined) delete process.env.RUST_SIDECAR_URL;
    else process.env.RUST_SIDECAR_URL = originalSidecarUrl;
    if (originalApiKey === undefined) delete process.env.SIDECAR_API_KEY;
    else process.env.SIDECAR_API_KEY = originalApiKey;
  });

  it('records a Nervio intent before persisting a workspace file', async () => {
    const response = await POST(
      new NextRequest('http://localhost/api/ide/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: testFilePath, content: 'saved by IDE test' }),
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      nervio_intent_recorded: true,
    });
    expect(fs.readFileSync(testFile, 'utf-8')).toBe('saved by IDE test');
    expect(fetch).toHaveBeenCalledOnce();
    const [, options] = vi.mocked(fetch).mock.calls[0];
    expect(JSON.parse(String(options?.body))).toMatchObject({
      from: 'web',
      kind: 'write_intent',
      paths: [testFilePath],
    });
  });

  it('does not save when Nervio rejects the write intent', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ status: 'ok', decisions: [{ kind: 'reject' }] })))
    );

    const response = await POST(
      new NextRequest('http://localhost/api/ide/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: testFilePath, content: 'must not be saved' }),
      })
    );

    expect(response.status).toBe(409);
    expect(fs.existsSync(testFile)).toBe(false);
  });

  it('reads workspace files and refuses paths outside the repository', async () => {
    const validResponse = await GET(
      new NextRequest('http://localhost/api/ide/file?path=server%2Fpackage.json')
    );
    expect(validResponse.status).toBe(200);
    expect((await validResponse.json()).content).toContain('"name"');

    const traversalResponse = await GET(
      new NextRequest('http://localhost/api/ide/file?path=..%2Foutside.txt')
    );
    expect(traversalResponse.status).toBe(403);
  });
});
