import { createHmac } from 'crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

const KEY = 'test-sidecar-key';

async function load() {
  vi.resetModules();
  process.env.SIDECAR_API_KEY = KEY;
  return await import('./sidecarAuth.js');
}

afterEach(() => {
  delete process.env.SIDECAR_API_KEY;
  vi.unstubAllGlobals();
});

describe('sidecarSignatureHeaders', () => {
  it('firma METHOD\\nPATH\\nTS con HMAC-SHA256 (espejo del canonical Rust)', async () => {
    const { sidecarSignatureHeaders } = await load();
    const headers = sidecarSignatureHeaders('post', 'http://127.0.0.1:8084/api/v1/thing?x=1');
    expect(headers['x-sidecar-ts']).toMatch(/^\d+$/);
    const expected = createHmac('sha256', KEY)
      .update(`POST\n/api/v1/thing\n${headers['x-sidecar-ts']}`)
      .digest('hex');
    expect(headers['x-sidecar-sig']).toBe(expected);
  });

  it('sin SIDECAR_API_KEY devuelve {} (guard no-op)', async () => {
    delete process.env.SIDECAR_API_KEY;
    vi.resetModules();
    const { sidecarSignatureHeaders, signedSidecarHeaders } = await import('./sidecarAuth.js');
    expect(sidecarSignatureHeaders('GET', '/x')).toEqual({});
    expect(signedSidecarHeaders('GET', '/x')).toEqual({});
  });

  it('signedSidecarHeaders incluye key + ts + sig', async () => {
    const { signedSidecarHeaders } = await load();
    const h = signedSidecarHeaders('GET', '/api/v1/health');
    expect(h['x-sidecar-key']).toBe(KEY);
    expect(h['x-sidecar-ts']).toBeTruthy();
    expect(h['x-sidecar-sig']).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('installSidecarAxiosInterceptor', () => {
  it('auto-firma requests axios que ya lleven x-sidecar-key', async () => {
    const axios = (await import('axios')).default;
    const { installSidecarAxiosInterceptor } = await load();
    installSidecarAxiosInterceptor();

    const seen: any[] = [];
    // Intercepta en la capa adapter para no hacer HTTP real.
    const origAdapter = axios.defaults.adapter;
    axios.defaults.adapter = async (config: any) => {
      seen.push(config.headers);
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
    };
    try {
      await axios.post(
        'http://127.0.0.1:8084/api/v1/probe',
        { a: 1 },
        {
          headers: { 'x-sidecar-key': KEY },
        }
      );
      const h = seen[0];
      const get = (n: string) => h[n] ?? h[n.toLowerCase()] ?? h.get?.(n);
      expect(get('x-sidecar-sig')).toMatch(/^[0-9a-f]{64}$/);
      expect(get('x-sidecar-ts')).toMatch(/^\d+$/);
      const expected = createHmac('sha256', KEY)
        .update(`POST\n/api/v1/probe\n${get('x-sidecar-ts')}`)
        .digest('hex');
      expect(get('x-sidecar-sig')).toBe(expected);
    } finally {
      axios.defaults.adapter = origAdapter;
    }
  });

  it('no firma requests sin x-sidecar-key ni los ya firmados', async () => {
    const axios = (await import('axios')).default;
    const { installSidecarAxiosInterceptor } = await load();
    installSidecarAxiosInterceptor();

    const seen: any[] = [];
    const origAdapter = axios.defaults.adapter;
    axios.defaults.adapter = async (config: any) => {
      seen.push(config.headers);
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
    };
    try {
      await axios.get('http://127.0.0.1:3102/api/v1/other');
      await axios.get('http://127.0.0.1:8084/x', {
        headers: { 'x-sidecar-key': KEY, 'x-sidecar-sig': 'preset' },
      });
      const get = (h: any, n: string) => h[n] ?? h[n.toLowerCase()] ?? h.get?.(n);
      expect(get(seen[0], 'x-sidecar-sig')).toBeUndefined();
      expect(get(seen[1], 'x-sidecar-sig')).toBe('preset');
    } finally {
      axios.defaults.adapter = origAdapter;
    }
  });
});

describe('fetch signer (wrapper global)', () => {
  it('firma fetch() con x-sidecar-key y respeta firma previa', async () => {
    const calls: { url: any; init?: RequestInit }[] = [];
    const realFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: any, init?: RequestInit) => {
      calls.push({ url: input, init });
      return new Response('{}', { status: 200 });
    });
    // Stub ANTES de instalar: el wrapper envuelve al stub y firma encima.
    const { installSidecarAxiosInterceptor } = await load();
    installSidecarAxiosInterceptor();
    try {
      await fetch('http://127.0.0.1:8084/api/v1/fetchprobe', {
        method: 'POST',
        headers: { 'x-sidecar-key': KEY },
      });
      const headers = new Headers(calls[0].init?.headers);
      expect(headers.get('x-sidecar-sig')).toMatch(/^[0-9a-f]{64}$/);
      const expected = createHmac('sha256', KEY)
        .update(`POST\n/api/v1/fetchprobe\n${headers.get('x-sidecar-ts')}`)
        .digest('hex');
      expect(headers.get('x-sidecar-sig')).toBe(expected);

      calls.length = 0;
      await fetch('http://127.0.0.1:8084/y', {
        headers: { 'x-sidecar-key': KEY, 'x-sidecar-sig': 'ya-firmado' },
      });
      expect(new Headers(calls[0].init?.headers).get('x-sidecar-sig')).toBe('ya-firmado');
    } finally {
      vi.stubGlobal('fetch', realFetch);
    }
  });
});
