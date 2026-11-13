const TAGS_PREFIX_BYTES = 4;

// Use JSON serialization for both Node.js and Edge Runtime compatibility
// This avoids Node.js-specific v8 module which is not available in Edge Runtime
async function getV8() {
  return {
    serialize: (data) => {
      const jsonString = JSON.stringify(data);
      return Buffer.from(jsonString, 'utf-8');
    },
    deserialize: (buffer) => {
      const jsonString = buffer.toString('utf-8');
      return JSON.parse(jsonString);
    },
  };
}

export default class BiccCacheHandler {
  constructor(context) {
    const configuredUrl = process.env.BICC_CACHE_URL;
    if (!configuredUrl) {
      throw new Error('BICC_CACHE_URL is required when the BICC Next.js cache handler is enabled');
    }

    let baseUrl;
    try {
      baseUrl = new URL(configuredUrl);
    } catch (cause) {
      throw new Error('BICC_CACHE_URL must be a valid HTTP(S) URL', { cause });
    }
    if (
      !['http:', 'https:'].includes(baseUrl.protocol) ||
      baseUrl.pathname !== '/' ||
      baseUrl.search ||
      baseUrl.hash ||
      baseUrl.username ||
      baseUrl.password
    ) {
      throw new Error('BICC_CACHE_URL must be an HTTP(S) origin without path, query, fragment, or credentials');
    }

    this.baseUrl = baseUrl;
    this._warned = false;
    this.token = process.env.BICC_CACHE_TOKEN;
    const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(baseUrl.hostname);
    if (!isLoopback && baseUrl.protocol !== 'https:') {
      throw new Error('BICC_CACHE_URL must use HTTPS unless it points to loopback');
    }
    if (!isLoopback && !this.token) {
      throw new Error('BICC_CACHE_TOKEN is required for a non-loopback BICC cache service');
    }
    this.revalidatedTags = new Set(context?.revalidatedTags ?? []);
  }

  async get(cacheKey) {
    const key = await hashCacheKey(cacheKey);
    const response = await this.request(`/v1/cache/${key}`, { method: 'GET' });
    // BICC is an optimization: any failure degrades to a cache miss so the
    // site keeps working when the service is down or returns an error.
    if (!response || response.status === 404 || !response.ok) {
      return null;
    }

    const { deserialize } = await getV8();
    const entry = deserialize(Buffer.from(await response.arrayBuffer()));
    if (!entry || typeof entry !== 'object' || !('value' in entry)) {
      await this.delete(cacheKey);
      return null;
    }

    if (entry.tags?.some((tag) => this.revalidatedTags.has(tag))) {
      await this.delete(cacheKey);
      return null;
    }
    return {
      value: entry.value,
      lastModified: entry.lastModified,
      cacheControl: entry.cacheControl,
    };
  }

  async set(cacheKey, value, context) {
    if (value === null) {
      await this.delete(cacheKey);
      return;
    }

    try {
      const { serialize } = await getV8();
      const tags = [...new Set([...(context?.tags ?? []), ...(value?.tags ?? [])])];
      const entry = serialize({
        value,
        lastModified: Date.now(),
        cacheControl: context?.cacheControl,
        tags,
      });
      const encodedTags = Buffer.from(JSON.stringify(tags));
      const body = Buffer.allocUnsafe(TAGS_PREFIX_BYTES + encodedTags.length + entry.length);
      body.writeUInt32BE(encodedTags.length, 0);
      encodedTags.copy(body, TAGS_PREFIX_BYTES);
      entry.copy(body, TAGS_PREFIX_BYTES + encodedTags.length);

      const key = await hashCacheKey(cacheKey);
      const response = await this.request(`/v1/cache/${key}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/octet-stream' },
        body,
      });
      if (!response?.ok) {
        this.warnOnce(`BICC cache write failed (HTTP ${response?.status ?? 'unreachable'})`);
      }
    } catch (error) {
      this.warnOnce('BICC cache write failed', error);
    }
  }

  async revalidateTag(tags) {
    const values = Array.isArray(tags) ? tags : [tags];
    for (const tag of values) {
      this.revalidatedTags.add(tag);
    }

    const response = await this.request('/v1/tags/revalidate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tags: values }),
    });
    if (!response?.ok) {
      this.warnOnce(`BICC tag invalidation failed (HTTP ${response?.status ?? 'unreachable'})`);
    }
  }

  resetRequestCache() {}

  async delete(cacheKey) {
    const key = await hashCacheKey(cacheKey);
    const response = await this.request(`/v1/cache/${key}`, {
      method: 'DELETE',
    });
    if (!response?.ok && response?.status !== 404) {
      this.warnOnce(`BICC cache delete failed (HTTP ${response?.status ?? 'unreachable'})`);
    }
  }

  warnOnce(message, error) {
    if (this._warned) {
      return;
    }
    this._warned = true;
    console.warn(
      `[bicc-cache-handler] ${message} at ${this.baseUrl.origin}; continuing without BICC cache.`,
      error?.message ?? ''
    );
  }

  async request(path, init) {
    const headers = new Headers(init.headers);
    if (this.token) {
      headers.set('authorization', `Bearer ${this.token}`);
    }

    try {
      return await fetch(new URL(path, this.baseUrl), { ...init, headers });
    } catch {
      return null;
    }
  }
}

async function hashCacheKey(cacheKey) {
  // Use Web Crypto API (available in both Node.js and Edge Runtime)
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API is not available in this environment');
  }
  const encoder = new TextEncoder();
  const data = encoder.encode(cacheKey);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
