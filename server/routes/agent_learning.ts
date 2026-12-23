/**
 * Agent Learning Routes - Endpoints y Sistema de Aprendizaje Neural Continuo
 *
 * Este módulo implementa la integración real con DeepSeek Local vía Rust Sidecar (Candle)
 * y un loop de aprendizaje auto-sustentable activo con retención en memoria y persistencia SQLite.
 *
 * Características:
 * - Integración DeepSeek Local (Rust sidecar Candle / endpoint local)
 * - Fallback inteligente y offline-first si Rust sidecar / DeepSeek no está disponible
 * - Loop de aprendizaje activo (Smart retrieval + similarity match > 0.7)
 * - Caché inteligente que reusa respuestas con alta confianza (> 0.85)
 * - Endpoint de feedback continuo (1-5 estrellas + re-entrenamiento)
 * - Persistencia local persistente con SQLite (`better-sqlite3`)
 * - Envío de métricas de telemetría hacia Rust sidecar (`/api/v1/learning/metrics`)
 */

import express from 'express';
import { randomUUID } from 'crypto';
import path from 'path';
import fs from 'fs';
import Database from 'better-sqlite3';

const router = express.Router();

// ============================================================================
// TYPES & ENUMS
// ============================================================================

export enum LearningDomain {
  RoadmapBlockchain = 'roadmap_blockchain',
  RoadmapCO2 = 'roadmap_co2',
  RoadmapEcosystem = 'roadmap_ecosystem',
  CodebasePatterns = 'codebase_patterns',
  TechnicalKnowledge = 'technical_knowledge',
  SystemOptimization = 'system_optimization',
  Security = 'security',
  Performance = 'performance',
  BusinessLogic = 'business_logic',
  UserBehavior = 'user_behavior',
}

export enum UrgencyLevel {
  Critical = 'critical',
  High = 'high',
  Medium = 'medium',
  Low = 'low',
}

export enum Modality {
  WebSocket = 'websocket',
  Http = 'http',
  Queue = 'queue',
  LocalScraper = 'local_scraper',
}

export enum ResponseType {
  Guidance = 'guidance',
  CodeSnippet = 'code_snippet',
  StepByStep = 'step_by_step',
  Explanation = 'explanation',
  Validation = 'validation',
  Recommendation = 'recommendation',
}

export interface LearningRequest {
  request_id: string;
  domain: LearningDomain;
  question: string;
  context?: LearningContext;
  urgency?: UrgencyLevel;
  modalities_allowed?: Modality[];
  expected_response_type?: ResponseType;
  metadata?: Record<string, string>;
  created_at?: string;
}

export interface LearningContext {
  current_file?: string;
  current_function?: string;
  code_snippet?: string;
  execution_state?: string;
  roadmap_id?: string;
  roadmap_step?: string;
  error_message?: string;
  related_files?: string[];
  metrics?: Record<string, number>;
}

export interface Source {
  name: string;
  url?: string;
  relevance: number;
}

export interface ActionItem {
  description: string;
  priority: UrgencyLevel;
  estimated_effort?: string;
}

export interface LearningResponse {
  request_id: string;
  answer: string;
  confidence: number;
  sources: Source[];
  reasoning: string[];
  action_items: ActionItem[];
  learned_at: string;
  modality_used: Modality;
  latency_ms: number;
  metadata: Record<string, string>;
  cached?: boolean;
  simulated?: boolean;
  fallback_used?: boolean;
}

export interface LearningRecord {
  id: string;
  learningKey: string;
  question: string;
  answer: string;
  confidence: number;
  domain: LearningDomain;
  context?: LearningContext;
  timestamp: Date;
  feedback?: number; // 1-5 stars
  feedbackComment?: string;
  usedCount: number;
  sources: Source[];
  reasoning: string[];
  action_items: ActionItem[];
  needsRetraining?: boolean;
}

// ============================================================================
// SQLITE PERSISTENCE LAYER
// ============================================================================

let sqliteDb: Database.Database | null = null;

try {
  const dataDir = process.cwd().endsWith('server')
    ? path.resolve(process.cwd(), 'data')
    : path.resolve(process.cwd(), 'server', 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, 'agent_learning.sqlite');
  sqliteDb = new Database(dbPath);
  sqliteDb.exec('PRAGMA journal_mode = WAL;');

  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS learning_records (
      id TEXT PRIMARY KEY,
      learning_key TEXT UNIQUE,
      domain TEXT NOT NULL,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      confidence REAL NOT NULL,
      sources TEXT,
      reasoning TEXT,
      action_items TEXT,
      context TEXT,
      feedback INTEGER,
      feedback_comment TEXT,
      used_count INTEGER NOT NULL DEFAULT 0,
      needs_retraining INTEGER NOT NULL DEFAULT 0,
      timestamp TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_lr_domain ON learning_records(domain);
    CREATE INDEX IF NOT EXISTS idx_lr_used_count ON learning_records(used_count DESC);
  `);
  console.log('[AgentLearning] SQLite database initialized at', dbPath);
} catch (error) {
  console.warn(
    '[AgentLearning] SQLite initialization note: using in-memory store:',
    error instanceof Error ? error.message : error
  );
}

// ============================================================================
// CONTINUOUS LEARNING STORAGE & RETRIEVAL
// ============================================================================

export const learningStorage = new Map<string, LearningRecord>();

// Hydrate from SQLite if available
if (sqliteDb) {
  try {
    const rows = sqliteDb.prepare('SELECT * FROM learning_records').all() as any[];
    for (const row of rows) {
      learningStorage.set(row.learning_key, {
        id: row.id,
        learningKey: row.learning_key,
        question: row.question,
        answer: row.answer,
        confidence: row.confidence,
        domain: row.domain as LearningDomain,
        context: row.context ? JSON.parse(row.context) : undefined,
        timestamp: new Date(row.timestamp),
        feedback: row.feedback ?? undefined,
        feedbackComment: row.feedback_comment ?? undefined,
        usedCount: row.used_count || 0,
        sources: row.sources ? JSON.parse(row.sources) : [],
        reasoning: row.reasoning ? JSON.parse(row.reasoning) : [],
        action_items: row.action_items ? JSON.parse(row.action_items) : [],
        needsRetraining: Boolean(row.needs_retraining),
      });
    }
    if (rows.length > 0) {
      console.log(`[AgentLearning] Hydrated ${rows.length} learning records from SQLite.`);
    }
  } catch (err) {
    console.warn('[AgentLearning] Could not hydrate records from SQLite:', err);
  }
}

/**
 * Generar clave canónica de aprendizaje normalizada
 */
export function generateLearningKey(request: { prompt: string; domain?: LearningDomain }): string {
  const domainPrefix = request.domain || 'general';
  const normalized = request.prompt
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .trim()
    .replace(/\s+/g, ' ');
  return `${domainPrefix}::${normalized}`;
}

/**
 * Calcular similitud semántica y léxica entre dos frases (Jaccard + Substring)
 */
export function calculateSimilarity(str1: string, str2: string): number {
  if (!str1 || !str2) return 0;
  if (str1 === str2) return 1.0;

  const s1 = str1.toLowerCase().trim();
  const s2 = str2.toLowerCase().trim();
  if (s1 === s2) return 1.0;

  // Substring match
  if (s1.includes(s2) || s2.includes(s1)) {
    return 0.85;
  }

  // Token-based Jaccard similarity
  const words1 = new Set(s1.split(/\s+/).filter((w) => w.length > 2));
  const words2 = new Set(s2.split(/\s+/).filter((w) => w.length > 2));

  if (words1.size === 0 || words2.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const word of words1) {
    if (words2.has(word)) {
      intersection++;
    }
  }

  const union = new Set([...words1, ...words2]).size;
  return union > 0 ? intersection / union : 0;
}

/**
 * Buscar aprendizajes previos similares
 */
export async function findSimilarLearning(request: {
  prompt: string;
  domain?: LearningDomain;
}): Promise<LearningRecord | null> {
  const targetDomain = request.domain;
  const records = Array.from(learningStorage.values());

  const matchingRecords = records
    .filter((record) => !targetDomain || record.domain === targetDomain)
    .map((record) => ({
      record,
      similarity: calculateSimilarity(record.question, request.prompt),
    }))
    .filter(({ similarity }) => similarity >= 0.7)
    .sort((a, b) => {
      // Priorizar similitud combinada con confianza
      const scoreA = a.similarity * 0.6 + a.record.confidence * 0.4;
      const scoreB = b.similarity * 0.6 + b.record.confidence * 0.4;
      return scoreB - scoreA;
    });

  return matchingRecords[0]?.record || null;
}

/**
 * Persistir un registro de aprendizaje en SQLite
 */
export async function persistLearningRecord(record: LearningRecord): Promise<void> {
  if (!sqliteDb) return;
  try {
    const stmt = sqliteDb.prepare(`
      INSERT INTO learning_records (
        id, learning_key, domain, question, answer, confidence,
        sources, reasoning, action_items, context, feedback,
        feedback_comment, used_count, needs_retraining, timestamp
      ) VALUES (
        @id, @learning_key, @domain, @question, @answer, @confidence,
        @sources, @reasoning, @action_items, @context, @feedback,
        @feedback_comment, @used_count, @needs_retraining, @timestamp
      )
      ON CONFLICT(learning_key) DO UPDATE SET
        answer = excluded.answer,
        confidence = excluded.confidence,
        sources = excluded.sources,
        reasoning = excluded.reasoning,
        action_items = excluded.action_items,
        used_count = learning_records.used_count + 1,
        timestamp = excluded.timestamp
    `);

    stmt.run({
      id: record.id,
      learning_key: record.learningKey,
      domain: record.domain,
      question: record.question,
      answer: record.answer,
      confidence: record.confidence,
      sources: JSON.stringify(record.sources),
      reasoning: JSON.stringify(record.reasoning),
      action_items: JSON.stringify(record.action_items),
      context: record.context ? JSON.stringify(record.context) : null,
      feedback: record.feedback ?? null,
      feedback_comment: record.feedbackComment ?? null,
      used_count: record.usedCount,
      needs_retraining: record.needsRetraining ? 1 : 0,
      timestamp: record.timestamp.toISOString(),
    });
  } catch (error) {
    console.warn('[AgentLearning] SQLite persist error:', error);
  }
}

/**
 * Guardar aprendizaje después de cada respuesta del agente
 */
export async function recordLearning(
  request: { prompt: string; domain?: LearningDomain; context?: LearningContext },
  response: {
    text: string;
    confidence: number;
    sources: Source[];
    reasoning: string[];
    action_items: ActionItem[];
  }
): Promise<LearningRecord> {
  const key = generateLearningKey(request);
  const existing = learningStorage.get(key);

  const record: LearningRecord = {
    id: existing ? existing.id : randomUUID(),
    learningKey: key,
    question: request.prompt,
    answer: response.text,
    confidence: response.confidence,
    domain: request.domain || LearningDomain.TechnicalKnowledge,
    context: request.context,
    timestamp: new Date(),
    usedCount: existing ? existing.usedCount + 1 : 1,
    sources: response.sources,
    reasoning: response.reasoning,
    action_items: response.action_items,
    needsRetraining: false,
  };

  learningStorage.set(key, record);
  await persistLearningRecord(record);
  return record;
}

/**
 * Enviar métricas al Rust Sidecar para entrenar el ModalityMLModel
 */
export async function sendMetricsToRust(metrics: {
  latency: number;
  confidence: number;
  domain: LearningDomain;
  modality: Modality;
  success: boolean;
}): Promise<void> {
  try {
    const rustPort = process.env.RUST_SIDECAR_PORT || '8080';
    const rustHost = process.env.RUST_SIDECAR_HOST || '127.0.0.1';
    const url = `http://${rustHost}:${rustPort}/api/v1/learning/metrics`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1500);

    await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Telemetría = fondo, no demanda: no despertar :8080 si duerme.
        'x-byebut-power-bg': '1',
      },
      body: JSON.stringify(metrics),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
  } catch {
    // Non-fatal telemetry: Rust sidecar might be offline or starting up
  }
}

/**
 * Marcar registro para reentrenamiento tras feedback negativo
 */
export async function markForRetraining(identifier: string): Promise<void> {
  // Buscar por id o por clave
  for (const [key, record] of learningStorage.entries()) {
    if (record.id === identifier || key === identifier || record.learningKey === identifier) {
      record.needsRetraining = true;
      record.confidence = Math.max(0.4, record.confidence - 0.25);
      if (sqliteDb) {
        try {
          sqliteDb
            .prepare(
              'UPDATE learning_records SET needs_retraining = 1, confidence = ? WHERE id = ?'
            )
            .run(record.confidence, record.id);
        } catch (err) {
          console.warn('[AgentLearning] Update retraining in SQLite failed:', err);
        }
      }
      console.log(`[AgentLearning] Record ${identifier} marked for retraining.`);
      break;
    }
  }
}

// ============================================================================
// DEEPSEEK LOCAL (RUST SIDECAR CANDLE) INTEGRATION (100% Local & Offline-First)
// ============================================================================

export interface DeepSeekLocalConfig {
  endpoint: string;
  timeoutMs: number;
  temperature: number;
  maxTokens: number;
}

export function getDeepSeekLocalConfig(): DeepSeekLocalConfig {
  return {
    endpoint:
      (process.env.RUST_SIDECAR_URL || 'http://localhost:8080').replace(/\/+$/, '') +
      '/api/v1/llm/generate',
    timeoutMs: parseInt(process.env.DEEPSEEK_TIMEOUT_MS || '8000', 10),
    temperature: 0.3,
    maxTokens: 2000,
  };
}

/**
 * Construir prompt completo y contextual para DeepSeek Local
 */
export function buildFullPrompt(
  prompt: string,
  context?: LearningContext,
  domain?: LearningDomain
): string {
  let fullPrompt = prompt;

  if (context) {
    fullPrompt += `\n\nContexto:\n`;
    if (context.current_file) {
      fullPrompt += `- Archivo actual: ${context.current_file}\n`;
    }
    if (context.current_function) {
      fullPrompt += `- Función actual: ${context.current_function}\n`;
    }
    if (context.code_snippet) {
      fullPrompt += `- Código:\n\`\`\`rust\n${context.code_snippet}\n\`\`\`\n`;
    }
    if (context.roadmap_id) {
      fullPrompt += `- Roadmap: ${context.roadmap_id}\n`;
      fullPrompt += `- Paso actual: ${context.roadmap_step || 'no especificado'}\n`;
    }
    if (context.error_message) {
      fullPrompt += `- Error detectado: ${context.error_message}\n`;
    }
    if (context.execution_state) {
      fullPrompt += `- Estado de ejecución: ${context.execution_state}\n`;
    }
    if (context.related_files && context.related_files.length > 0) {
      fullPrompt += `- Archivos relacionados: ${context.related_files.join(', ')}\n`;
    }
  }

  if (domain) {
    fullPrompt += `\n\nDominio: ${domain}\n`;
  }

  return fullPrompt;
}

export function extractReasoning(response: any): string[] {
  if (Array.isArray(response?.reasoning)) return response.reasoning;
  if (Array.isArray(response?.thought)) return response.thought;
  if (typeof response?.thought === 'string') return [response.thought];
  if (Array.isArray(response?.choices?.[0]?.message?.reasoning)) {
    return response.choices[0].message.reasoning;
  }
  return [
    'Análisis contextual del motor DeepSeek Local (Candle Rust)',
    'Evaluación de requerimientos de ByeBut Chain L1 y roadmaps',
  ];
}

export function extractActionItems(response: any): ActionItem[] {
  if (Array.isArray(response?.action_items)) return response.action_items;
  if (Array.isArray(response?.actionItems)) return response.actionItems;
  if (Array.isArray(response?.steps)) {
    return response.steps.map((s: any) => ({
      description: typeof s === 'string' ? s : s.description || JSON.stringify(s),
      priority: UrgencyLevel.High,
    }));
  }
  return [
    {
      description: 'Implementar el siguiente paso según la guía del agente',
      priority: UrgencyLevel.High,
      estimated_effort: '1-2h',
    },
  ];
}

export function extractSources(response: any): Source[] {
  if (Array.isArray(response?.sources)) return response.sources;
  return [
    { name: 'DeepSeek Local (Candle Rust Engine)', relevance: 0.95 },
    { name: 'AGENTS.md', relevance: 0.9 },
    { name: 'ByeBut Codebase', relevance: 0.85 },
  ];
}

export function calculateConfidence(response: any): number | null {
  if (typeof response?.confidence === 'number') {
    return Math.min(Math.max(response.confidence, 0), 1.0);
  }
  if (typeof response?.score === 'number') {
    return Math.min(Math.max(response.score, 0), 1.0);
  }
  // Sin señal de confianza del modelo: null honesto (el caller decide el default).
  return null;
}

// ============================================================================
// CONTEXTUAL MOCK FALLBACKS (Offline-first & Resilient)
// ============================================================================

export function fallbackToMockResponse(request: {
  prompt: string;
  context?: LearningContext;
  domain?: LearningDomain;
  metadata?: Record<string, string>;
}): {
  text: string;
  confidence: number;
  sources: Source[];
  reasoning: string[];
  action_items: ActionItem[];
  simulated: true;
  source: 'fallback';
} {
  const { prompt, domain, context } = request;
  let answer = '';

  if (domain === LearningDomain.RoadmapBlockchain) {
    answer = generateBlockchainGuidance(prompt, context);
  } else if (domain === LearningDomain.RoadmapCO2) {
    answer = generateCO2Guidance(prompt, context);
  } else if (domain === LearningDomain.RoadmapEcosystem) {
    answer = generateEcosystemGuidance(prompt, context);
  } else {
    answer = `Para la pregunta "${prompt}", recomiendo: revisar AGENTS.md para contexto del dominio, analizar código existente en rust-sidecar/src/, y seguir las convenciones de ByeBut Chain L1.`;
  }

  return {
    text: answer,
    // Confianza baja y honesta: es una guía estática, no un análisis del modelo.
    confidence: 0.3,
    simulated: true,
    source: 'fallback',
    sources: [
      { name: 'AGENTS.md (referencia estática)', relevance: 0.5 },
      { name: 'rust-sidecar/src/modules/blockchain (referencia estática)', relevance: 0.4 },
      { name: 'Offline Fallback Guidance', relevance: 0.3 },
    ],
    reasoning: [
      'DeepSeek Local / Rust sidecar no disponible: respuesta generada por fallback offline',
      'NO es un análisis del modelo — es orientación estática basada en templates del codebase',
    ],
    action_items: [
      {
        description: 'Implementar el siguiente paso según la guía contextual',
        priority: UrgencyLevel.High,
        estimated_effort: '1-2h',
      },
    ],
  };
}

function generateBlockchainGuidance(prompt: string, context?: LearningContext): string {
  const step = context?.roadmap_step || 'desconocido';

  const guidance: Record<string, string> & { default: string } = {
    'consensus-engine':
      'Para implementar el Consensus Engine Proof-of-Impact: 1) En rust-sidecar/src/modules/blockchain/consensus_engine.rs implementa ProofOfImpactConsensus con cálculo de las 5 dimensiones (carbono 30%, ESG 25%, energía 20%, wellness 15%, screen_time 10%), 2) Aplica anti-Sybil con fingerprinting SHA256(device_id || owner_id || date), 3) Integra con libp2p gossipsub para propagación de bloques, 4) Agrega pruebas en tests/consensus_test.rs.',
    'p2p-network':
      'Para implementar la red P2P: 1) Usa libp2p ya configurado en Cargo.toml, 2) En rust-sidecar/src/modules/blockchain/p2p_network.rs estructura el Swarm con Gossipsub y Kademlia DHT, 3) Implementa discovery y handshake seguro con noise protocol, 4) Conecta con el canal mpsc de propagación de bloques.',
    'block-structure':
      'Para definir la estructura de bloques: 1) En rust-sidecar/src/modules/blockchain/block.rs utiliza Block struct con BlockHeader, ImpactProof y MerklePatriciaTrie, 2) Incluye hash, parent_hash, impact_score, timestamp, 3) Implementa BlockBuilder pattern, 4) Agrega validación criptográfica de state root.',
    default: `Para el paso "${step}" del roadmap Blockchain: revisa docs/BYEBUT_BLOCKCHAIN_L1_ARCHITECTURE_2026-10-14.md para arquitectura detallada, sigue el diseño de Proof-of-Impact, y usa las dependencias libp2p ya configuradas.`,
  };

  return guidance[step] ?? guidance.default;
}

function generateCO2Guidance(prompt: string, context?: LearningContext): string {
  const step = context?.roadmap_step || 'desconocido';

  const guidance: Record<string, string> & { default: string } = {
    'emissions-tracking':
      'Para tracking de emisiones: 1) Usa rust-sidecar/src/modules/co2_tracker.rs ya existente, 2) Integra con ESG Reporting Engine en esg_reporting_engine.rs, 3) Agrega endpoints en server/routes/carbon.ts, 4) Persiste en Supabase tabla billing_ledger.',
    'carbon-credits':
      'Para créditos de carbono: 1) Implementa cálculo de créditos basado en impacto real, 2) Integra con $BYE token engine, 3) Carga certificados merkle en Supabase, 4) Agrega dashboard en Next.js /dashboard/carbon.',
    default: `Para el paso "${step}" del roadmap CO2: usa el CO2 Tracker existente, integra con ESG Reporting Engine, y sigue las migraciones en supabase/migrations/ para schema.`,
  };

  return guidance[step] ?? guidance.default;
}

function generateEcosystemGuidance(prompt: string, context?: LearningContext): string {
  const step = context?.roadmap_step || 'desconocido';

  const guidance: Record<string, string> & { default: string } = {
    'wellness-features':
      'Para features de bienestar: 1) Usa wellness_engine.rs consolidado, 2) Agrega nuevos hábitos en la configuración, 3) Integra con gamificación en xp_calculator.rs, 4) Agrega dashboard en Next.js /dashboard/family.',
    'energy-integration':
      'Para integración de energía: 1) Usa energy_discovery_v2.rs, 2) Conecta con CO2 tracker para impacto ambiental, 3) Agrega visualización en dashboard, 4) Integra con ESG reporting.',
    default: `Para el paso "${step}" del roadmap Ecosystem: usa los módulos consolidados (wellness_engine, energy_discovery_v2), integra con gamificación, y sigue los patrones establecidos en AGENTS.md.`,
  };

  return guidance[step] ?? guidance.default;
}

// ============================================================================
// CORE INVOCATION & CONTINUOUS LEARNING FLOW
// ============================================================================

/**
 * Invocación interna a DeepSeek Local vía Rust Sidecar con fallback automático
 */
async function invokeAgentCore(request: {
  prompt: string;
  context?: LearningContext;
  domain?: LearningDomain;
  metadata?: Record<string, string>;
}): Promise<{
  text: string;
  confidence: number;
  sources: Source[];
  reasoning: string[];
  action_items: ActionItem[];
  simulated?: boolean;
  source?: string;
}> {
  const config = getDeepSeekLocalConfig();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const fullPrompt = buildFullPrompt(request.prompt, request.context, request.domain);

    const sidecarApiKey = process.env.SIDECAR_API_KEY;
    const response = await fetch(config.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(sidecarApiKey ? { 'x-sidecar-key': sidecarApiKey } : {}),
      },
      body: JSON.stringify({
        prompt: fullPrompt,
        context: request.context,
        domain: request.domain,
        temperature: config.temperature,
        max_tokens: config.maxTokens,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `Rust sidecar LLM service responded with status ${response.status}: ${errorText}`
      );
    }

    const data: any = await response.json();

    const text =
      data.text ||
      data.content ||
      data.response ||
      data.message?.content ||
      (typeof data === 'string' ? data : '');

    if (!text) {
      throw new Error('Respuesta vacía recibida desde DeepSeek Local / Rust Sidecar');
    }

    const reasoning = extractReasoning(data);
    const action_items = extractActionItems(data);
    const sources = extractSources(data);
    // null = el modelo no reportó confianza → 0 honesto ("sin señal")
    const confidence = calculateConfidence(data) ?? 0;

    return {
      text,
      confidence,
      sources,
      reasoning,
      action_items,
    };
  } catch (error) {
    console.warn(
      '[DeepSeek Local] Fallback al sistema mock activo (Offline-first):',
      error instanceof Error ? error.message : error
    );
    return fallbackToMockResponse(request);
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Invocar al agente integrando el loop de aprendizaje continuo
 */
export async function invokeAgentWithLearning(request: {
  prompt: string;
  context?: LearningContext;
  domain?: LearningDomain;
  metadata?: Record<string, string>;
}): Promise<{
  text: string;
  confidence: number;
  sources: Source[];
  reasoning: string[];
  action_items: ActionItem[];
  cached?: boolean;
  simulated?: boolean;
  source?: string;
}> {
  const startTime = Date.now();

  // 1. Buscar si ya tenemos una respuesta similar aprendida con confianza > 0.85
  const similar = await findSimilarLearning(request);

  if (similar && similar.confidence >= 0.85 && !similar.needsRetraining) {
    similar.usedCount = (similar.usedCount || 0) + 1;
    if (sqliteDb) {
      try {
        sqliteDb
          .prepare('UPDATE learning_records SET used_count = used_count + 1 WHERE id = ?')
          .run(similar.id);
      } catch {}
    }

    const latency = Date.now() - startTime;
    sendMetricsToRust({
      latency,
      confidence: similar.confidence,
      domain: similar.domain,
      modality: Modality.Http,
      success: true,
    }).catch(() => {});

    return {
      text: similar.answer,
      confidence: similar.confidence,
      sources: similar.sources || [],
      reasoning: [
        'Respuesta reusada de aprendizaje previo (caché inteligente)',
        ...(similar.reasoning || []),
      ],
      action_items: similar.action_items || [],
      cached: true,
    };
  }

  // 2. Si no hay respuesta similar o confianza baja, invocar a DeepSeek Local (con fallback mock)
  const response = await invokeAgentCore(request);
  const latency = Date.now() - startTime;

  // 3. Guardar para aprendizaje futuro — SOLO respuestas reales del modelo.
  //    Los fallbacks simulados no deben contaminar la memoria de aprendizaje
  //    ni ser reusados después como si fueran análisis reales.
  if (!response.simulated) {
    await recordLearning(request, response);
  }

  // 4. Enviar métricas al Rust sidecar para entrenamiento del ML Model
  sendMetricsToRust({
    latency,
    confidence: response.confidence,
    domain: request.domain || LearningDomain.TechnicalKnowledge,
    modality: Modality.Http,
    success: !response.simulated,
  }).catch(() => {});

  return response;
}

/**
 * Función pública canónica de invocación (mantiene compatibilidad completa con WebSocket y REST)
 */
export async function invokeAgent(request: {
  prompt: string;
  context?: LearningContext;
  domain?: LearningDomain;
  metadata?: Record<string, string>;
}): Promise<{
  text: string;
  confidence: number;
  sources: Source[];
  reasoning: string[];
  action_items: ActionItem[];
  cached?: boolean;
  simulated?: boolean;
  source?: string;
}> {
  return invokeAgentWithLearning(request);
}

// ============================================================================
// EXPRESS ROUTES
// ============================================================================

/**
 * POST /api/v1/agent/learn - Pregunta individual (HTTP)
 */
router.post('/learn', async (req, res) => {
  const { request_id, domain, question, context, urgency, metadata } = req.body as LearningRequest;

  try {
    const startTime = Date.now();

    // Invocar agente con loop de aprendizaje
    const agentResponse = await invokeAgentWithLearning({
      prompt: question,
      context,
      domain,
      metadata,
    });

    const latency = Date.now() - startTime;

    const response: LearningResponse = {
      request_id: request_id || randomUUID(),
      answer: agentResponse.text,
      confidence: agentResponse.confidence,
      sources: agentResponse.sources,
      reasoning: agentResponse.reasoning,
      action_items: agentResponse.action_items,
      learned_at: new Date().toISOString(),
      modality_used: Modality.Http,
      latency_ms: latency,
      metadata: metadata || {},
      cached: agentResponse.cached,
      // simulated/fallback_used solo aparecen cuando la respuesta NO es análisis real
      ...(agentResponse.simulated ? { simulated: true, fallback_used: true } : {}),
    };

    console.log(
      `[AgentLearning] Request ${response.request_id} completed in ${latency}ms (cached: ${Boolean(agentResponse.cached)}, simulated: ${Boolean(agentResponse.simulated)})`
    );

    res.json(response);
  } catch (error) {
    console.error('[AgentLearning] Error processing request:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
  }
});

/**
 * POST /api/v1/agent/learn-batch - Batch de preguntas
 */
router.post('/learn-batch', async (req, res) => {
  const requests = req.body as LearningRequest[];

  try {
    const startTime = Date.now();

    const responses = await Promise.all(
      requests.map(async (request) => {
        const itemStartTime = Date.now();
        const agentResponse = await invokeAgentWithLearning({
          prompt: request.question,
          context: request.context,
          domain: request.domain,
          metadata: request.metadata,
        });

        return {
          request_id: request.request_id || randomUUID(),
          answer: agentResponse.text,
          confidence: agentResponse.confidence,
          sources: agentResponse.sources,
          reasoning: agentResponse.reasoning,
          action_items: agentResponse.action_items,
          learned_at: new Date().toISOString(),
          modality_used: Modality.Http,
          latency_ms: Date.now() - itemStartTime,
          metadata: request.metadata || {},
          cached: agentResponse.cached,
          ...(agentResponse.simulated ? { simulated: true, fallback_used: true } : {}),
        } as LearningResponse;
      })
    );

    const totalLatency = Date.now() - startTime;
    console.log(
      `[AgentLearning] Batch of ${requests.length} requests completed in ${totalLatency}ms`
    );

    res.json(responses);
  } catch (error) {
    console.error('[AgentLearning] Error processing batch:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
  }
});

/**
 * POST /api/v1/agent/feedback - Feedback Loop continuo del usuario o sistema
 */
router.post('/feedback', async (req, res) => {
  const { requestId, rating, comment } = req.body;

  if (!requestId || typeof rating !== 'number') {
    return res.status(400).json({ error: 'requestId and numeric rating (1-5) are required' });
  }

  // Buscar el learning record por id o learningKey
  let foundRecord: LearningRecord | null = null;
  for (const record of learningStorage.values()) {
    if (record.id === requestId || record.learningKey === requestId) {
      foundRecord = record;
      break;
    }
  }

  if (foundRecord) {
    foundRecord.feedback = rating;
    if (comment) {
      foundRecord.feedbackComment = comment;
    }

    if (sqliteDb) {
      try {
        sqliteDb
          .prepare('UPDATE learning_records SET feedback = ?, feedback_comment = ? WHERE id = ?')
          .run(rating, comment || null, foundRecord.id);
      } catch (err) {
        console.warn('[AgentLearning] Update feedback in SQLite failed:', err);
      }
    }

    // Si el feedback es bajo (menor a 3 estrellas), marcar para re-entrenamiento
    if (rating < 3) {
      await markForRetraining(foundRecord.id);
    }

    console.log(`[AgentLearning] Feedback recorded for ${requestId}: ${rating} stars`);
    res.json({
      success: true,
      message: 'Feedback recorded successfully',
      rating,
      retrain: rating < 3,
    });
  } else {
    res.status(404).json({ error: 'Learning record not found' });
  }

  return;
});

/**
 * GET /api/v1/agent/health - Health check
 */
router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    storage_records: learningStorage.size,
    sqlite_available: sqliteDb !== null,
    deepseek_local_configured:
      process.env.DEEPSEEK_LOCAL_ENABLED === 'true' ||
      Boolean(process.env.DEEPSEEK_LOCAL_MODEL_PATH),
    timestamp: new Date().toISOString(),
  });
});

/**
 * GET /api/v1/agent/stats - Estadísticas reales del sistema de aprendizaje
 */
router.get('/stats', (_req, res) => {
  const records = Array.from(learningStorage.values());
  const total = records.length;
  const totalReuses = records.reduce((acc, r) => acc + (r.usedCount > 1 ? r.usedCount - 1 : 0), 0);
  const avgConfidence = total > 0 ? records.reduce((acc, r) => acc + r.confidence, 0) / total : 0;

  const domainDist: Record<string, number> = {};
  for (const r of records) {
    domainDist[r.domain] = (domainDist[r.domain] || 0) + 1;
  }

  res.json({
    total_insights_learned: total,
    total_cache_reuses: totalReuses,
    reuse_rate: total > 0 ? totalReuses / (total + totalReuses) : 0,
    avg_confidence: Number(avgConfidence.toFixed(3)),
    domain_distribution: domainDist,
    modality_distribution: {
      http: total,
      websocket: 0,
      queue: 0,
      local_scraper: 0,
    },
  });
});

/**
 * GET /api/v1/agent/records - Inspección de aprendizajes almacenados
 */
router.get('/records', (req, res) => {
  const { domain, limit = '50' } = req.query;
  let records = Array.from(learningStorage.values());

  if (domain && typeof domain === 'string') {
    records = records.filter((r) => r.domain === domain);
  }

  const max = Math.min(parseInt(limit as string, 10) || 50, 100);
  const result = records.slice(0, max).map((r) => ({
    id: r.id,
    domain: r.domain,
    question: r.question,
    answer: r.answer.substring(0, 200) + (r.answer.length > 200 ? '...' : ''),
    confidence: r.confidence,
    usedCount: r.usedCount,
    feedback: r.feedback,
    needsRetraining: r.needsRetraining,
    timestamp: r.timestamp,
  }));

  res.json({ count: result.length, total: records.length, records: result });
});

export default router;
