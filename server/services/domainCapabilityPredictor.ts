/**
 * Domain Capability Predictor — predice capabilities a partir del prompt y dominio
 *
 * Pipeline (arquitectura RAG + ByeMind fallback):
 *   1. Embeber el prompt con nomic-embed-text (via rust-llm-sidecar :8092)
 *   2. Buscar en `domain_capability_pairs` los 5 dominios más similares (pgvector)
 *   3. Si confidence > 0.7, usar capabilities del top-1
 *   4. Si confidence baja, llamar a ByeMind para clasificación por keywords
 *   5. Fallback determinista: keywords hardcodeados → capabilities
 *
 * Config por env:
 *   BYEMIND_URL            (default = OLLAMA_URL o http://localhost:11434)
 *   DATABASE_URL           (Postgres con pgvector)
 *   PREDICTOR_CONFIDENCE   (default 0.7)
 */

import { z } from 'zod';
import { logger } from './logger.js';
import { Pool } from 'pg';

const BYEMIND_URL = process.env.BYEMIND_URL || process.env.OLLAMA_URL || 'http://localhost:11434';
const DATABASE_URL = process.env.DATABASE_URL || '';
const CONFIDENCE_THRESHOLD = Number(process.env.PREDICTOR_CONFIDENCE || 0.7);
const EMBEDDING_MODEL = 'nomic-embed-text';

// Capability IDs must match GeneratorEngine.getSupportedCapabilityIds()
const ALL_CAPABILITIES = [
  'sentiment_tracking',
  'screen_time_analytics',
  'data_visualization',
  'auth_system',
  'crud_api',
  'realtime',
  'search',
  'notifications',
  'export_reports',
  'rule_engine',
  'co2_tracking',
  'media_generation',
  'crypto_wallet',
  'landing_only',
  'reservation_public',
  'booking_system',
] as const;

type CapabilityId = (typeof ALL_CAPABILITIES)[number];

const pool = new Pool({ connectionString: DATABASE_URL, max: 5 });

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface PredictionResult {
  capabilities: string[];
  source: 'rag' | 'llm' | 'keyword_fallback';
  confidence: number;
  debug?: {
    top_matches?: Array<{ domain: string; capabilities: string[]; similarity: number }>;
    llm_response?: string;
  };
}

/**
 * Predice capabilities a partir de un prompt y dominio.
 * El dominio puede ser '' si aún no se extrajo (el RAG busca por prompt solo).
 */
export async function predictCapabilities(
  prompt: string,
  domain: string = ''
): Promise<PredictionResult> {
  if (!prompt || prompt.trim().length < 5) {
    return keywordFallback(prompt);
  }

  // 1. Try RAG path (semantic search en domain_capability_pairs)
  try {
    const textToEmbed = prompt + (domain ? ` ${domain}` : '');
    const embedding = await embedText(textToEmbed);
    if (!embedding || embedding.length === 0) {
      throw new Error('empty embedding from embedText');
    }
    const matches = await semanticSearch(embedding, 5);

    if (matches && matches.length > 0 && matches[0]) {
      const topMatch = matches[0];
      if (topMatch.similarity >= CONFIDENCE_THRESHOLD) {
        logger.info('[Predictor] RAG hit', {
          similarity: topMatch.similarity,
          domain: topMatch.domain,
          capabilities: topMatch.capabilities,
        });
        return {
          capabilities: topMatch.capabilities,
          source: 'rag',
          confidence: topMatch.similarity,
          debug: { top_matches: matches },
        };
      }

      logger.info('[Predictor] RAG low confidence, falling back to LLM', {
        top_similarity: topMatch.similarity,
      });
    } else {
      logger.warn('[Predictor] RAG no matches found');
    }
  } catch (error) {
    logger.warn('[Predictor] RAG path failed, falling back to LLM', {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  // 2. Try ByeMind path (clasificación por keywords con LLM)
  try {
    const llmResult = await callByeMindForCapabilities(prompt, domain);
    if (llmResult.capabilities.length > 0) {
      logger.info('[Predictor] LLM success', {
        capabilities: llmResult.capabilities,
      });
      return {
        capabilities: llmResult.capabilities,
        source: 'llm',
        confidence: 0.6, // LLM confidence es más baja que RAG
        debug: { llm_response: llmResult.raw },
      };
    }
  } catch (error) {
    logger.warn('[Predictor] LLM path failed, falling back to keywords', {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  // 3. Fallback determinista: keywords hardcodeados
  return keywordFallback(prompt);
}

/**
 * Guarda un par (prompt, domain, capabilities) en la DB después de una generación exitosa.
 * El embedding se calcula y se guarda para futuros lookups RAG.
 */
export async function recordSuccessfulGeneration(
  promptText: string,
  domain: string,
  capabilities: string[],
  appId?: string
): Promise<void> {
  try {
    const embedding = await embedText(promptText + (domain ? ` ${domain}` : ''));
    const embeddingStr = `[${embedding.join(',')}]`;

    await pool.query(
      `INSERT INTO domain_capability_pairs (prompt_text, domain, capabilities, app_id, embedding)
       VALUES ($1, $2, $3, $4, $5::vector)`,
      [promptText, domain, capabilities, appId || null, embeddingStr]
    );

    logger.info('[Predictor] Recorded training pair', {
      domain,
      capabilities: capabilities.length,
    });
  } catch (error) {
    logger.error('[Predictor] Failed to record training pair', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

// ---------------------------------------------------------------------------
// RAG: Embedding + Semantic Search
// ---------------------------------------------------------------------------

async function embedText(text: string): Promise<number[]> {
  const res = await fetch(`${BYEMIND_URL}/api/embeddings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: EMBEDDING_MODEL,
      prompt: text,
    }),
  });

  if (!res.ok) {
    throw new Error(`byemind embeddings http ${res.status}`);
  }

  const data = (await res.json()) as { embedding?: number[] };
  if (!data.embedding || data.embedding.length === 0) {
    throw new Error('empty embedding from byemind');
  }

  return data.embedding;
}

interface SemanticMatch {
  domain: string;
  capabilities: string[];
  similarity: number;
}

async function semanticSearch(embedding: number[], topK: number): Promise<SemanticMatch[]> {
  const embeddingStr = `[${embedding.join(',')}]`;

  const result = await pool.query<{
    domain: string;
    capabilities: string[];
    similarity: number;
  }>(
    `SELECT 
       domain, 
       capabilities, 
       1 - (embedding <=> $1::vector) AS similarity
     FROM domain_capability_pairs
     ORDER BY embedding <=> $1::vector
     LIMIT $2`,
    [embeddingStr, topK]
  );

  return result.rows;
}

// ---------------------------------------------------------------------------
// ByeMind: Clasificación por LLM
// ---------------------------------------------------------------------------

const CapabilitiesSchema = z.object({
  capabilities: z.array(z.string()).max(12),
});

async function callByeMindForCapabilities(
  prompt: string,
  domain: string
): Promise<{ capabilities: string[]; raw: string }> {
  const systemPrompt = `You are a capability classifier for an app generator. Given a user prompt, output ONLY a JSON array of capability IDs.

AVAILABLE CAPABILITIES:
${ALL_CAPABILITIES.join(', ')}

RULES:
- Output ONLY valid JSON: {"capabilities": ["id1", "id2", ...]}
- 1 to 6 capabilities max
- Match keywords:
  - "wallet" | "crypto" | "web3" → crypto_wallet
  - "landing" | "contacto" | "marketing" → landing_only
  - "turnos" | "reservas" | "booking" (sin auth) → reservation_public
  - "reservas" + "dashboard" | "gestión" → booking_system
  - "auth" | "login" | "usuarios" → auth_system
  - "búsqueda" | "search" → search
  - "notificaciones" → notifications
  - "reportes" | "export" → export_reports
  - "visualización" | "gráficos" → data_visualization
  - Always include crud_api for data apps

USER PROMPT: ${prompt}
${domain ? `DOMAIN: ${domain}` : ''}

JSON:`;

  const res = await fetch(`${BYEMIND_URL}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'qwen3.5:4b',
      prompt: systemPrompt,
      stream: false,
      format: 'json',
      options: { temperature: 0.1, num_predict: 300 },
    }),
  });

  if (!res.ok) {
    throw new Error(`byemind http ${res.status}`);
  }

  const data = (await res.json()) as { response?: string };
  if (!data.response) {
    throw new Error('empty byemind response');
  }

  const cleaned = data.response.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) {
    throw new Error('no json in response');
  }

  const json = JSON.parse(cleaned.slice(start, end + 1));
  const parsed = CapabilitiesSchema.safeParse(json);

  if (!parsed.success) {
    throw new Error('invalid capabilities schema');
  }

  // Filter out unsupported capabilities
  const valid = parsed.data.capabilities.filter((cap) =>
    ALL_CAPABILITIES.includes(cap as CapabilityId)
  );

  return { capabilities: valid, raw: data.response };
}

// ---------------------------------------------------------------------------
// Fallback determinista: keywords hardcodeados
// ---------------------------------------------------------------------------

function keywordFallback(prompt: string): PredictionResult {
  const lower = prompt.toLowerCase();
  const capabilities: string[] = [];

  // Crypto/Web3
  if (/wallet|crypto|web3|blockchain|ethereum|token/i.test(lower)) {
    capabilities.push('crypto_wallet');
  }

  // Landing simple
  if (/landing|contacto|marketing|página|sitio web/i.test(lower)) {
    capabilities.push('landing_only');
  }

  // Reservas
  if (/turnos|reservas|booking|citas|appointments/i.test(lower)) {
    if (/dashboard|gestión|admin|panel/i.test(lower)) {
      capabilities.push('booking_system');
      capabilities.push('auth_system');
    } else {
      capabilities.push('reservation_public');
    }
  }

  // Auth
  if (/login|usuarios|auth|registro|signup/i.test(lower)) {
    capabilities.push('auth_system');
  }

  // Search
  if (/búsqueda|search|buscar|filtro/i.test(lower)) {
    capabilities.push('search');
  }

  // Notifications
  if (/notificaciones|notifications|alertas/i.test(lower)) {
    capabilities.push('notifications');
  }

  // Export
  if (/reportes|export|csv|pdf|descargar/i.test(lower)) {
    capabilities.push('export_reports');
  }

  // Visualization
  if (/gráficos|visualización|dashboard|analytics|métricas/i.test(lower)) {
    capabilities.push('data_visualization');
  }

  // Default: crud_api (always for data apps unless landing_only)
  if (!capabilities.includes('landing_only')) {
    capabilities.push('crud_api');
  }

  // Si encontramos crypto_wallet pero no crud_api (y no es landing), agregarlo
  if (capabilities.includes('crypto_wallet') && !capabilities.includes('crud_api')) {
    capabilities.push('crud_api');
  }

  // Dedupe
  const unique = Array.from(new Set(capabilities));

  logger.info('[Predictor] Keyword fallback', { capabilities: unique });

  return {
    capabilities: unique,
    source: 'keyword_fallback',
    confidence: 0.5,
  };
}
