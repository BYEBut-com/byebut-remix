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
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`BICC cache read failed with HTTP ${response.status}`);
    }

    const { deserialize } = await getV8();
    const entry = deserialize(Buffer.from(await response.arrayBuffer()));
    if (!entry || typeof entry !== 'object' || !('value' in entry)) {
      throw new Error('BICC cache returned an invalid Next.js cache entry');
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
    if (!response.ok) {
      throw new Error(`BICC cache write failed with HTTP ${response.status}`);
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
    if (!response.ok) {
      throw new Error(`BICC tag invalidation failed with HTTP ${response.status}`);
    }
  }

  resetRequestCache() {}

  async delete(cacheKey) {
    const key = await hashCacheKey(cacheKey);
    const response = await this.request(`/v1/cache/${key}`, {
      method: 'DELETE',
    });
    if (!response.ok) {
      throw new Error(`BICC cache delete failed with HTTP ${response.status}`);
    }
  }

  async request(path, init) {
    const headers = new Headers(init.headers);
    if (this.token) {
      headers.set('authorization', `Bearer ${this.token}`);
    }

    let response;
    try {
      response = await fetch(new URL(path, this.baseUrl), { ...init, headers });
    } catch (cause) {
      throw new Error(`Could not reach the configured BICC cache service at ${this.baseUrl.origin}`, {
        cause,
      });
    }
    return response;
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
