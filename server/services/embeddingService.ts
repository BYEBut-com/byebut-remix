/**
 * Embedding Service — nomic-embed-text integration
 *
 * Calls Rust Prediction Sidecar (:8087) to embed text with nomic-embed-text.
 * Returns 384-dim vectors for pgvector storage.
 *
 * Fallback: if sidecar unavailable, returns null (search will degrade to full-text).
 */

import { logger } from './logger.js';

const EMBEDDING_SIDECAR_URL =
  process.env.EMBEDDING_SIDECAR_URL ||
  process.env.RUST_PREDICTION_SIDECAR_URL ||
  'http://localhost:8087';
const EMBEDDING_TIMEOUT_MS = 5000;
const EMBEDDING_DIMENSION = 384;

interface EmbeddingResponse {
  embedding: number[];
  model: string;
  tokens: number;
}

/**
 * Embed text using nomic-embed-text model.
 *
 * Returns:
 *   - Array of 384 floats on success
 *   - null if sidecar unavailable
 *   - Throws on validation error
 */
export async function embedText(text: string): Promise<number[] | null> {
  if (!text || text.trim().length === 0) {
    throw new Error('Cannot embed empty text');
  }

  try {
    const payload = {
      text: text.trim(),
      model: 'nomic-embed-text',
    };

    const response = await fetch(`${EMBEDDING_SIDECAR_URL}/api/v1/embedding`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'ByeBut-Backend/2.0',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(EMBEDDING_TIMEOUT_MS),
    });

    if (!response.ok) {
      logger.warn('[Embedding] Sidecar returned non-OK status', {
        status: response.status,
        statusText: response.statusText,
      });
      return null;
    }

    const data = (await response.json()) as EmbeddingResponse;

    // Validate response
    if (!Array.isArray(data.embedding)) {
      logger.error('[Embedding] Invalid response: missing embedding array', { data });
      return null;
    }

    if (data.embedding.length !== EMBEDDING_DIMENSION) {
      logger.error('[Embedding] Invalid embedding dimension', {
        expected: EMBEDDING_DIMENSION,
        got: data.embedding.length,
      });
      return null;
    }

    // Validate all values are numbers
    if (!data.embedding.every((v) => typeof v === 'number' && !isNaN(v) && isFinite(v))) {
      logger.error('[Embedding] Invalid embedding values (NaN or non-finite)');
      return null;
    }

    return data.embedding;
  } catch (error) {
    // Timeout or network error
    if (error instanceof Error && error.name === 'AbortError') {
      logger.warn('[Embedding] Request timed out', {
        timeoutMs: EMBEDDING_TIMEOUT_MS,
      });
      return null;
    }

    logger.warn('[Embedding] Request failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

/**
 * Embed multiple texts in batch.
 *
 * Returns array of embeddings in same order as input, with nulls for failed items.
 */
export async function embedBatch(texts: string[]): Promise<(number[] | null)[]> {
  if (!Array.isArray(texts) || texts.length === 0) {
    return [];
  }

  // Para ahora, embedear secuencial (futuro: batch endpoint en sidecar)
  const results: (number[] | null)[] = [];
  for (const text of texts) {
    try {
      const emb = await embedText(text);
      results.push(emb);
    } catch (error) {
      logger.warn('[Embedding] Batch item failed', { error });
      results.push(null);
    }
  }

  return results;
}

/**
 * Embed app metadata for semantic search.
 *
 * Combines app_name, gallery_description, domain, and capabilities into a single text.
 */
export async function embedAppMetadata(metadata: {
  app_name: string;
  gallery_description?: string;
  domain?: string;
  capabilities?: string[];
}): Promise<number[] | null> {
  const parts: string[] = [];

  if (metadata.app_name) {
    parts.push(metadata.app_name);
  }
  if (metadata.gallery_description) {
    parts.push(metadata.gallery_description);
  }
  if (metadata.domain) {
    parts.push(`domain: ${metadata.domain}`);
  }
  if (Array.isArray(metadata.capabilities) && metadata.capabilities.length > 0) {
    parts.push(`capabilities: ${metadata.capabilities.join(', ')}`);
  }

  const combined = parts.join(' | ');
  return embedText(combined);
}

/**
 * Health check: test embedding endpoint connectivity.
 */
export async function checkEmbeddingHealth(): Promise<{
  status: 'up' | 'down';
  latencyMs: number;
}> {
  const startTime = Date.now();
  try {
    const response = await fetch(`${EMBEDDING_SIDECAR_URL}/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(2000),
    });
    const latencyMs = Date.now() - startTime;
    return {
      status: response.ok ? 'up' : 'down',
      latencyMs,
    };
  } catch (error) {
    return {
      status: 'down',
      latencyMs: Date.now() - startTime,
    };
  }
}
