import { createHash } from 'node:crypto';

const MAX_ASSET_BYTES = 32 * 1024 * 1024;
const MAX_MANIFEST_BYTES = 8 * 1024 * 1024;
const MAX_ASSETS = 20_000;
const PLUGIN_NAME = 'BiccWebpackArtifactPlugin';

export class BiccWebpackArtifactPlugin {
  constructor({ baseUrl, token, compilerName }) {
    let parsedUrl;
    try {
      parsedUrl = new URL(baseUrl);
    } catch (cause) {
      throw new Error('BICC Webpack cache URL must be a valid HTTP(S) origin', { cause });
    }

    if (
      !['http:', 'https:'].includes(parsedUrl.protocol) ||
      parsedUrl.username ||
      parsedUrl.password ||
      parsedUrl.pathname !== '/' ||
      parsedUrl.search ||
      parsedUrl.hash
    ) {
      throw new Error('BICC Webpack cache URL must be an HTTP(S) origin without credentials or a path');
    }

    const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(parsedUrl.hostname);
    if (!isLoopback && parsedUrl.protocol !== 'https:') {
      throw new Error('BICC Webpack cache URL must use HTTPS unless it points to loopback');
    }
    if (!isLoopback && !token) {
      throw new Error('BICC_CACHE_TOKEN is required for a non-loopback BICC cache service');
    }

    this.baseUrl = parsedUrl;
    this.token = token;
    this.compilerName = compilerName;
  }

  apply(compiler) {
    compiler.hooks.thisCompilation.tap(PLUGIN_NAME, (compilation) => {
      compilation.hooks.processAssets.tapPromise(
        {
          name: PLUGIN_NAME,
          stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT,
        },
        () => this.storeCompilation(compiler, compilation),
      );
    });
  }

  async storeCompilation(compiler, compilation) {
    const buildHash = compilation.fullHash ?? compilation.hash;
    if (!buildHash) {
      throw new Error('Webpack compilation did not provide a build hash for BICC artifact storage');
    }

    const assets = [];
    const storedDigests = new Set();
    for (const name of Object.keys(compilation.assets).sort()) {
      let source;
      try {
        source = compilation.assets[name].source();
      } catch (cause) {
        compiler.getInfrastructureLogger(PLUGIN_NAME).warn(
          `Skipping BICC storage for unreadable Webpack asset ${name}: ${cause.message}`,
        );
        continue;
      }
      const bytes = Buffer.isBuffer(source) ? source : Buffer.from(source);
      if (bytes.byteLength > MAX_ASSET_BYTES) {
        compiler.getInfrastructureLogger(PLUGIN_NAME).warn(
          `Skipping BICC storage for oversized Webpack asset: ${name}`,
        );
        continue;
      }

      const digest = createHash('sha256').update(bytes).digest('hex');
      const contentKey = `bicc-webpack-content:${digest}`;
      if (!storedDigests.has(digest)) {
        await this.storeContent(contentKey, bytes);
        storedDigests.add(digest);
      }
      assets.push({ name, contentKey, sizeBytes: bytes.byteLength });
      if (assets.length > MAX_ASSETS) {
        throw new Error(`Webpack compilation exceeds the BICC asset-count limit of ${MAX_ASSETS}`);
      }
    }

    const manifest = Buffer.from(JSON.stringify({
      version: 1,
      compiler: this.compilerName,
      buildHash,
      assets,
    }));
    if (manifest.byteLength > MAX_MANIFEST_BYTES) {
      throw new Error('Webpack artifact manifest exceeds the BICC size limit');
    }

    const buildKey = createHash('sha256')
      .update(`${this.compilerName}\0${buildHash}`)
      .digest('hex');
    await this.storeContent(`bicc-webpack-build:${buildKey}`, manifest);
  }

  async storeContent(key, bytes) {
    const url = new URL(`/v1/cache/${encodeURIComponent(key)}`, this.baseUrl);
    const headers = new Headers();
    if (this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }

    const cached = await fetch(url, { headers });
    if (cached.status === 200) {
      const existing = Buffer.from(await cached.arrayBuffer());
      if (createHash('sha256').update(existing).digest().equals(createHash('sha256').update(bytes).digest())) {
        return;
      }
    } else if (cached.status !== 404) {
      throw new Error(`BICC Webpack cache read failed with HTTP ${cached.status}`);
    }

    const tags = Buffer.from('[]');
    const body = Buffer.allocUnsafe(4 + tags.byteLength + bytes.byteLength);
    body.writeUInt32BE(tags.byteLength, 0);
    tags.copy(body, 4);
    bytes.copy(body, 4 + tags.byteLength);
    const stored = await fetch(url, {
      method: 'PUT',
      headers: {
        ...Object.fromEntries(headers),
        'Content-Type': 'application/octet-stream',
      },
      body,
    });
    if (stored.status !== 204) {
      throw new Error(`BICC Webpack cache write failed with HTTP ${stored.status}`);
    }
  }
}
