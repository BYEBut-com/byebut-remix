import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const landingNextRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
type WorkerResponseOptions = {
  status?: number;
  headers?: Record<string, string>;
};

class WorkerResponse {
  readonly ok: boolean;
  readonly status: number;

  constructor(
    readonly body: string,
    options: WorkerResponseOptions = {}
  ) {
    this.status = options.status ?? 200;
    this.ok = this.status >= 200 && this.status < 300;
  }

  clone() {
    return new WorkerResponse(this.body, { status: this.status });
  }

  async text() {
    return this.body;
  }
}

type WorkerEvent = {
  request?: Request;
  respondWith?: (response: Promise<WorkerResponse>) => void;
  waitUntil?: (promise: Promise<unknown>) => void;
};

function createWorkerHarness(
  fetchImplementation: typeof fetch,
  cachedRequests: Request[] = [],
  workerPath = 'public/sw.js'
) {
  const handlers = new Map<string, (event: WorkerEvent) => void>();
  const removedRequests: Request[] = [];
  const staleResponse = new WorkerResponse('stale private data');

  const cache = {
    addAll: vi.fn(async (_urls?: string[]) => undefined),
    keys: vi.fn(async () => cachedRequests),
    put: vi.fn(async () => undefined),
    delete: vi.fn(async (request: Request) => {
      removedRequests.push(request);
      return true;
    }),
  };
  const cachesApi = {
    keys: vi.fn(async () => ['byebut-v2']),
    open: vi.fn(async () => cache),
    delete: vi.fn(async () => true),
    match: vi.fn(
      async (_request?: Request | string) => staleResponse as WorkerResponse | undefined
    ),
  };
  const self = {
    addEventListener: (type: string, handler: (event: WorkerEvent) => void) => {
      handlers.set(type, handler);
    },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(async () => undefined) },
    location: { origin: 'https://byebut.test' },
    registration: { unregister: vi.fn(async () => true) },
  };

  const source = readFileSync(resolve(landingNextRoot, workerPath), 'utf8');
  const cacheNameMatch = source.match(/const CACHE_NAME = '([^']+)'/);
  const currentCacheName = cacheNameMatch?.[1] ?? 'byebut-v3';
  const outdatedCacheName = currentCacheName.replace(/v(\d+)$/, (_m, n) => `v${Number(n) - 1}`);
  runInNewContext(source, {
    self,
    caches: cachesApi,
    fetch: fetchImplementation,
    URL,
    Response: WorkerResponse,
    console: { log: vi.fn(), warn: vi.fn() },
  });

  return { handlers, cache, cachesApi, self, removedRequests, currentCacheName, outdatedCacheName };
}

async function dispatchFetchRequest(
  handlers: Map<string, (event: WorkerEvent) => void>,
  request: Request
): Promise<WorkerResponse> {
  let response: Promise<WorkerResponse> | undefined;
  handlers.get('fetch')?.({
    request,
    respondWith: (result) => {
      response = result;
    },
  });

  if (!response) {
    throw new Error('The service worker did not handle the API request');
  }

  return response;
}

describe('active PWA service worker API caching', () => {
  it.each(['GET', 'POST'])('does not cache successful API %s responses', async (method) => {
    const fetchImplementation = vi.fn(async () => new WorkerResponse('ok'));
    const { handlers, cache } = createWorkerHarness(fetchImplementation);
    const request = new Request('https://byebut.test/api/v1/profile', {
      method,
      ...(method === 'POST' ? { body: '{}' } : {}),
    });

    const response = await dispatchFetchRequest(handlers, request);

    expect(response.status).toBe(200);
    expect(fetchImplementation).toHaveBeenCalledWith(request);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('does not replay a cached API response when the network is unavailable', async () => {
    const fetchImplementation = vi.fn(async () => {
      throw new Error('offline');
    });
    const { handlers, cachesApi } = createWorkerHarness(fetchImplementation);

    const response = await dispatchFetchRequest(
      handlers,
      new Request('https://byebut.test/api/v1/profile')
    );

    expect(response.status).toBe(503);
    expect(await response.text()).toContain('"error":"offline"');
    expect(cachesApi.match).not.toHaveBeenCalled();
  });

  it('does not cache successful authenticated HTML responses', async () => {
    const fetchImplementation = vi.fn(async () => new WorkerResponse('dashboard'));
    const { handlers, cache } = createWorkerHarness(fetchImplementation);
    const request = {
      url: 'https://byebut.test/dashboard',
      method: 'GET',
      destination: 'document',
    } as Request;

    const response = await dispatchFetchRequest(handlers, request);

    expect(response.status).toBe(200);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('does not intercept or cache cross-origin resources', async () => {
    const fetchImplementation = vi.fn(async () => new WorkerResponse('private image'));
    const { handlers, cache } = createWorkerHarness(fetchImplementation);
    const request = new Request('https://storage.example/private-image.png');

    handlers.get('fetch')?.({ request });

    expect(fetchImplementation).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('does not serve cached assets for non-GET requests', async () => {
    const fetchImplementation = vi.fn(async () => new WorkerResponse('response'));
    const { handlers, cache } = createWorkerHarness(fetchImplementation);
    const request = new Request('https://byebut.test/assets/logo.svg', {
      method: 'POST',
      body: 'payload',
    });

    handlers.get('fetch')?.({ request });

    expect(fetchImplementation).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('uses the generated offline response when the offline page is not cached', async () => {
    const fetchImplementation = vi.fn(async () => {
      throw new Error('offline');
    });
    const { handlers, cachesApi } = createWorkerHarness(fetchImplementation);
    cachesApi.match.mockResolvedValue(undefined);
    const request = {
      url: 'https://byebut.test/dashboard',
      method: 'GET',
      destination: 'document',
    } as Request;

    const response = await dispatchFetchRequest(handlers, request);

    expect(response.status).toBe(503);
    expect(await response.text()).toContain("You're offline");
    expect(cachesApi.match).toHaveBeenCalledWith('/offline');
    expect(cachesApi.match).not.toHaveBeenCalledWith(request);
  });

  it('does not precache a route that is not mounted', async () => {
    const { handlers, cache } = createWorkerHarness(vi.fn());
    let installation: Promise<unknown> | undefined;
    handlers.get('install')?.({
      waitUntil: (promise) => {
        installation = promise;
      },
    });

    await installation;

    const precacheUrls = cache.addAll.mock.calls[0]?.[0] ?? [];
    expect(precacheUrls).not.toContain('/mobile/dashboard');
    expect(precacheUrls).toContain('/mobile');
    expect(precacheUrls).toContain('/offline');
  });

  it('purges previously cached API entries when the worker activates', async () => {
    const apiRequest = new Request('https://byebut.test/api/v1/profile');
    const staticRequest = new Request('https://byebut.test/_next/static/app.js');
    const { handlers, removedRequests } = createWorkerHarness(vi.fn(), [apiRequest, staticRequest]);

    let activation: Promise<unknown> | undefined;
    handlers.get('activate')?.({
      waitUntil: (promise) => {
        activation = promise;
      },
    });

    await activation;

    expect(removedRequests).toEqual([apiRequest]);
  });

  it('does not delete cache storage owned by another app on the same origin', async () => {
    const { handlers, cachesApi, currentCacheName } = createWorkerHarness(vi.fn());
    cachesApi.keys.mockResolvedValue([currentCacheName, 'another-app-cache']);

    let activation: Promise<unknown> | undefined;
    handlers.get('activate')?.({
      waitUntil: (promise) => {
        activation = promise;
      },
    });

    await activation;

    expect(cachesApi.delete).toHaveBeenCalledTimes(0);
  });

  it('only removes outdated caches owned by this service worker', async () => {
    const { handlers, cachesApi, currentCacheName, outdatedCacheName } = createWorkerHarness(
      vi.fn()
    );
    cachesApi.keys.mockResolvedValue([currentCacheName, outdatedCacheName, 'another-app-cache']);

    let activation: Promise<unknown> | undefined;
    handlers.get('activate')?.({
      waitUntil: (promise) => {
        activation = promise;
      },
    });

    await activation;

    expect(cachesApi.delete).toHaveBeenCalledTimes(1);
    expect(cachesApi.delete).toHaveBeenCalledWith(outdatedCacheName);
  });

  it('retires the unused legacy worker and purges its old caches', async () => {
    const { handlers, cachesApi, self } = createWorkerHarness(
      vi.fn(),
      [],
      'public/service-worker.js'
    );
    cachesApi.keys.mockResolvedValue(['byebut-html-v3', 'byebut-api-v3', 'another-app-cache']);

    let activation: Promise<unknown> | undefined;
    handlers.get('activate')?.({
      waitUntil: (promise) => {
        activation = promise;
      },
    });

    await activation;

    expect(cachesApi.delete).toHaveBeenCalledTimes(2);
    expect(cachesApi.delete).toHaveBeenCalledWith('byebut-html-v3');
    expect(cachesApi.delete).toHaveBeenCalledWith('byebut-api-v3');
    expect(cachesApi.delete).not.toHaveBeenCalledWith('another-app-cache');
    expect(self.registration.unregister).toHaveBeenCalledOnce();
    expect(handlers.has('fetch')).toBe(false);
  });
});
