import { afterEach, describe, expect, it, vi } from 'vitest';
import { BiccWebpackArtifactPlugin } from './bicc-webpack-artifact-plugin.mjs';

function createWebpackCompiler(
  assets: Record<string, string | Uint8Array | (() => string | Uint8Array)>,
  buildHash = 'build-hash',
) {
  let processAssets:
    | ((compilation: {
        fullHash: string;
        assets: Record<string, { source(): string | Uint8Array }>;
      }) => Promise<void>)
    | undefined;
  let thisCompilation:
    | ((compilation: {
        fullHash: string;
        assets: Record<string, { source(): string | Uint8Array }>;
        hooks: {
          processAssets: {
            tapPromise: (
              options: { name: string; stage: number },
              callback: () => Promise<void>,
            ) => void;
          };
        };
      }) => void)
    | undefined;
  const warnings: string[] = [];
  const compiler = {
    hooks: {
      thisCompilation: {
        tap: vi.fn((_name: string, callback: typeof thisCompilation) => {
          thisCompilation = callback;
        }),
      },
    },
    webpack: { Compilation: { PROCESS_ASSETS_STAGE_REPORT: 5000 } },
    getInfrastructureLogger: vi.fn(() => ({
      warn: (message: string) => warnings.push(message),
    })),
  };
  const compilation = {
    fullHash: buildHash,
    assets: Object.fromEntries(
      Object.entries(assets).map(([name, source]) => [
        name,
        { source: typeof source === 'function' ? source : () => source },
      ]),
    ),
    hooks: {
      processAssets: {
        tapPromise: vi.fn((_options: { name: string; stage: number }, callback: typeof processAssets) => {
          processAssets = async () => callback?.(compilation);
        }),
      },
    },
  };

  return {
    compiler,
    compilation,
    warnings,
    async emit() {
      if (!thisCompilation) {
        throw new Error('Webpack plugin was not applied');
      }
      thisCompilation(compilation);
      if (!processAssets) {
        throw new Error('Webpack plugin did not register a processAssets hook');
      }
      await processAssets(compilation);
    },
  };
}

describe('BiccWebpackArtifactPlugin', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stores content-addressed assets and a build manifest, deduplicating identical assets', async () => {
    const entries = new Map<string, Buffer>();
    const fetchMock = vi.fn(async (input: URL | RequestInfo, init?: RequestInit) => {
      const key = new URL(String(input)).pathname.split('/').at(-1)!;
      if (init?.method === 'PUT') {
        const body = Buffer.from(init.body as Uint8Array);
        const tagsLength = body.readUInt32BE(0);
        expect(body.subarray(4, 4 + tagsLength).toString()).toBe('[]');
        entries.set(decodeURIComponent(key), body.subarray(4 + tagsLength));
        return new Response(null, { status: 204 });
      }
      const content = entries.get(decodeURIComponent(key));
      return content
        ? new Response(content, { status: 200 })
        : new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const webpack = createWebpackCompiler({
      'one.js': 'shared bundle',
      'two.js': 'shared bundle',
      'three.css': '.page { color: red; }',
    });

    new BiccWebpackArtifactPlugin({
      baseUrl: 'http://127.0.0.1:8088',
      compilerName: 'client',
    }).apply(webpack.compiler);
    await webpack.emit();

    const puts = fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT');
    expect(puts).toHaveLength(3);
    expect(entries.size).toBe(3);
    const manifest = [...entries.entries()].find(([key]) => key.startsWith('bicc-webpack-build:'));
    expect(manifest).toBeDefined();
    expect(JSON.parse(manifest![1].toString()).assets).toHaveLength(3);
  });

  it('rejects a failed BICC write instead of reporting a successful cache operation', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: URL | RequestInfo, init?: RequestInit) =>
        init?.method === 'PUT'
          ? new Response(null, { status: 502 })
          : new Response(null, { status: 404 }),
      ),
    );
    const webpack = createWebpackCompiler({ 'bundle.js': 'bundle' });
    new BiccWebpackArtifactPlugin({
      baseUrl: 'http://127.0.0.1:8088',
      compilerName: 'server',
    }).apply(webpack.compiler);

    await expect(webpack.emit()).rejects.toThrow('HTTP 502');
  });

  it('skips unreadable SizeOnlySource assets with a warning', async () => {
    const entries = new Map<string, Buffer>();
    vi.stubGlobal('fetch', vi.fn(async (input: URL | RequestInfo, init?: RequestInit) => {
      const key = decodeURIComponent(new URL(String(input)).pathname.split('/').at(-1)!);
      if (init?.method === 'PUT') {
        const body = Buffer.from(init.body as Uint8Array);
        const tagsLength = body.readUInt32BE(0);
        entries.set(key, body.subarray(4 + tagsLength));
        return new Response(null, { status: 204 });
      }
      const content = entries.get(key);
      return content
        ? new Response(content, { status: 200 })
        : new Response(null, { status: 404 });
    }));
    const webpack = createWebpackCompiler({
      'unreadable.js': () => {
        throw new Error('Content and Map of this Source is not available');
      },
      'readable.js': 'bundle',
    });
    new BiccWebpackArtifactPlugin({
      baseUrl: 'http://127.0.0.1:8088',
      compilerName: 'client',
    }).apply(webpack.compiler);

    await webpack.emit();

    expect(webpack.warnings).toEqual([
      expect.stringContaining('Skipping BICC storage for unreadable Webpack asset unreadable.js'),
    ]);
    const manifest = [...entries.entries()].find(([key]) => key.startsWith('bicc-webpack-build:'));
    expect(JSON.parse(manifest![1].toString()).assets).toEqual([
      { name: 'readable.js', contentKey: expect.stringMatching(/^bicc-webpack-content:/), sizeBytes: 6 },
    ]);
  });

  it('requires HTTPS and bearer auth for a non-loopback cache endpoint', () => {
    expect(
      () =>
        new BiccWebpackArtifactPlugin({
          baseUrl: 'http://cache.example.test',
          compilerName: 'client',
        }),
    ).toThrow(/HTTPS/);
    expect(
      () =>
        new BiccWebpackArtifactPlugin({
          baseUrl: 'https://cache.example.test',
          compilerName: 'client',
        }),
    ).toThrow(/TOKEN is required/);
  });
});
