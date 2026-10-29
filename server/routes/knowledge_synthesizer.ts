import { Router, Request, Response } from 'express';
import { z } from 'zod';
import axios from 'axios';
import { getRedisClient } from '../lib/redis.js';
import { logger } from '../services/logger.js';
import { optionalAuth } from '../middleware/auth.js';
import { RUST_SIDECAR_URL, SIDECAR_API_PATHS, SIDECAR_TIMEOUTS } from '../config/sidecar.js';

// === Zod Schemas ===
export const RAGProcessSchema = z.object({
  query: z.string().min(1).max(1000),
  user_id: z.string().default('user-123'),
  force_llm: z.boolean().default(false),
  context_limit: z.number().min(1).max(20).default(5),
});

export const IaeaScrapSchema = z.object({
  category: z.enum([
    'climate',
    'water',
    'agriculture',
    'safety',
    'security',
    'environment',
    'health',
    'industry',
    'energy',
  ]),
});

export const IaeaProtocolsSchema = z.object({
  category: z.enum([
    'climate',
    'water',
    'agriculture',
    'safety',
    'security',
    'environment',
    'health',
    'industry',
    'energy',
  ]),
});

export const IaeaSyncSchema = z.object({
  source: z.enum(['ENDF', 'NNDC', 'INIS']),
});

export const LocalQuerySchema = z.object({
  query: z.string().min(1).max(500),
  top_k: z.number().min(1).max(50).default(10),
});

// === Types ===
export interface RAGProcessRequest {
  query: string;
  user_id: string;
  force_llm: boolean;
  context_limit: number;
}

export interface ProcessingSummary {
  total_latency_ms: number;
  local_ai_latency_us: number;
  context_retrieval_us: number;
  llm_call_us: number;
  decision_logic_us: number;
  cost_usd: number;
  savings_usd: number;
  processing_path: string;
}

export interface IaeaPublication {
  publication_id: string;
  title: string;
  authors: string[];
  nuclear_category: string;
  isotopic_data: {
    elements: string[];
    measurement_methods: string[];
    data_quality_score: number;
  } | null;
  protocols: string[];
  confidence_score: number;
}

export interface NuclearProtocol {
  protocol_id: string;
  name: string;
  category: string;
  description: string;
  implementation_steps: string[];
  compliance_standards: string[];
  effectiveness_score: number;
}

export interface LocalSearchResult {
  chunk_id: string;
  content: string;
  similarity: number;
  source_document: string;
  metadata: Record<string, unknown>;
}

export interface KnowledgeMetrics {
  total_queries_processed: number;
  total_cost_usd: number;
  total_savings_usd: number;
  avg_latency_ms: number;
  accuracy_metrics: {
    true_positives: number;
    false_positives: number;
    true_negatives: number;
    false_negatives: number;
    precision: number;
    recall: number;
    f1_score: number;
  };
  path_distribution: {
    local_only: number;
    local_with_context: number;
    local_with_llm: number;
    hybrid_cascade: number;
  };
  cost_efficiency: {
    avg_cost_per_request: number;
    avg_savings_per_request: number;
    cost_percentage_local: number;
    cost_percentage_llm: number;
    roi_multiplier: number;
  };
}

// === Cache Helpers ===
async function getCached<T>(key: string): Promise<T | null> {
  const redis = getRedisClient();
  if (!redis) return null;
  try {
    const cached = await redis.get(key);
    return cached ? JSON.parse(cached) : null;
  } catch (error) {
    logger.error('[KnowledgeCache] Error fetching from cache', error);
    return null;
  }
}

async function setCached<T>(key: string, value: T, ttlSeconds: number = 3600): Promise<void> {
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.setex(key, ttlSeconds, JSON.stringify(value));
  } catch (error) {
    logger.error('[KnowledgeCache] Error writing to cache', error);
  }
}

async function invalidateKeys(pattern: string): Promise<void> {
  const redis = getRedisClient();
  if (!redis) return;
  try {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch (error) {
    logger.error('[KnowledgeCache] Error deleting cache pattern', error);
  }
}

// === Router ===
const router = Router();
router.use(optionalAuth);

// POST /api/v1/knowledge/rag/process
router.post('/rag/process', async (req: Request, res: Response) => {
  try {
    const body = RAGProcessSchema.parse(req.body);

    // Cache key for identical queries (5 min TTL)
    const queryHash = Buffer.from(body.query).toString('base64').slice(0, 32);
    const cacheKey = `byebut:knowledge:rag:${body.user_id}:${queryHash}`;
    const cached = await getCached<unknown>(cacheKey);

    if (cached && !body.force_llm) {
      return res.json(cached);
    }

    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.KNOWLEDGE}/rag/process`,
      body,
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: SIDECAR_TIMEOUTS.DEFAULT,
      }
    );

    const data = response.data;
    await setCached(cacheKey, data, 300);
    return res.json(data);
  } catch (error) {
    logger.error('RAG process error:', error);
    if (axios.isAxiosError(error) && error.response) {
      return res.status(error.response.status).json(error.response.data);
    }
    return res.status(500).json({ error: 'RAG process failed' });
  }
});

// POST /api/v1/knowledge/iaea/scrap
router.post('/iaea/scrap', async (req: Request, res: Response) => {
  try {
    const body = IaeaScrapSchema.parse(req.body);
    const cacheKey = `byebut:knowledge:iaea:scrap:${body.category}`;
    const cached = await getCached<unknown>(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.KNOWLEDGE}/iaea/scrap`,
      body,
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: SIDECAR_TIMEOUTS.DEFAULT,
      }
    );

    const data = response.data;
    await setCached(cacheKey, data, 3600);
    return res.json(data);
  } catch (error) {
    logger.error('IAEA scrap error:', error);
    if (axios.isAxiosError(error) && error.response) {
      return res.status(error.response.status).json(error.response.data);
    }
    return res.status(500).json({ error: 'IAEA scrap failed' });
  }
});

// POST /api/v1/knowledge/iaea/protocols
router.post('/iaea/protocols', async (req: Request, res: Response) => {
  try {
    const body = IaeaProtocolsSchema.parse(req.body);
    const cacheKey = `byebut:knowledge:iaea:protocols:${body.category}`;
    const cached = await getCached<unknown>(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.KNOWLEDGE}/iaea/protocols`,
      body,
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: SIDECAR_TIMEOUTS.DEFAULT,
      }
    );

    const data = response.data;
    await setCached(cacheKey, data, 3600);
    return res.json(data);
  } catch (error) {
    logger.error('IAEA protocols error:', error);
    if (axios.isAxiosError(error) && error.response) {
      return res.status(error.response.status).json(error.response.data);
    }
    return res.status(500).json({ error: 'IAEA protocols extraction failed' });
  }
});

// POST /api/v1/knowledge/iaea/sync
router.post('/iaea/sync', async (req: Request, res: Response) => {
  try {
    const body = IaeaSyncSchema.parse(req.body);
    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.KNOWLEDGE}/iaea/sync`,
      body,
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: SIDECAR_TIMEOUTS.DEFAULT * 1.5,
      }
    );

    const data = response.data;
    // Invalidate caches
    await invalidateKeys('byebut:knowledge:iaea:scrap:*');
    await invalidateKeys('byebut:knowledge:iaea:protocols:*');

    return res.json(data);
  } catch (error) {
    logger.error('IAEA sync error:', error);
    if (axios.isAxiosError(error) && error.response) {
      return res.status(error.response.status).json(error.response.data);
    }
    return res.status(500).json({ error: 'IAEA sync failed' });
  }
});

// POST /api/v1/knowledge/local/query
router.post('/local/query', async (req: Request, res: Response) => {
  try {
    const body = LocalQuerySchema.parse(req.body);
    const response = await axios.post(
      `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.KNOWLEDGE}/local/query`,
      body,
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: SIDECAR_TIMEOUTS.DEFAULT,
      }
    );

    return res.json(response.data);
  } catch (error) {
    logger.error('Local query error:', error);
    if (axios.isAxiosError(error) && error.response) {
      return res.status(error.response.status).json(error.response.data);
    }
    return res.status(500).json({ error: 'Local query failed' });
  }
});

// GET /api/v1/knowledge/metrics
router.get('/metrics', async (_req: Request, res: Response) => {
  try {
    const response = await axios.get(`${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.KNOWLEDGE}/metrics`, {
      timeout: SIDECAR_TIMEOUTS.DEFAULT,
    });

    return res.json(response.data);
  } catch (error) {
    logger.error('Knowledge metrics error:', error);
    if (axios.isAxiosError(error) && error.response) {
      // If 404, return 501 Not Implemented with helpful message
      if (error.response.status === 404) {
        return res.status(501).json({
          error: 'Not Implemented',
          message: 'Knowledge metrics endpoint not implemented on Rust sidecar',
          sidecar_url: RUST_SIDECAR_URL,
        });
      }
      return res.status(error.response.status).json(error.response.data);
    }
    return res.status(500).json({ error: 'Knowledge metrics fetch failed' });
  }
});

// Health check endpoint for this router
router.get('/health', async (_req: Request, res: Response) => {
  res.json({
    service: 'knowledge-synthesizer-proxy',
    status: 'operational',
    sidecar_url: RUST_SIDECAR_URL,
    note: 'Knowledge Synthesizer endpoints are experimental and may not be implemented on the sidecar',
  });
});

export default router;
