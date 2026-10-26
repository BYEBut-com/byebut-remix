/**
 * Rust Sidecar API Client - Integración con 7 motores de predicción
 *
 * Endpoints disponibles:
 * - ImperialIntelligence: scan, vulnerabilities, opportunities, predictions
 * - Agent: insights, status, capabilities
 * - UI Optimization: predict
 */

import type {
  CodeScanResult,
  Vulnerability,
  OptimizationOpportunity,
  OptimizationPrediction,
  ComprehensiveInsight,
  FrontendAnalysisResponse,
  AgentStatusResponse,
  AgentCapabilities,
} from '@/components/ide/types';

// Internal dev tooling must stay behind the authenticated API gateway.
// Browsers are never allowed to call the loopback Rust sidecar directly.
const RUST_SIDECAR_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_RUST_SIDECAR_URL ||
  'http://localhost:3002';
const DEFAULT_TIMEOUT_MS = 30000; // 30 segundos timeout default
const LONG_OPERATION_TIMEOUT_MS = 120000; // 2 minutos para operaciones pesadas (scan, predictions)

/**
 * Fetch helper con timeout y retry automático
 */
async function fetchWithRetry(
  url: string,
  options?: RequestInit,
  retries = 1,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }

    return res;
  } catch (error) {
    clearTimeout(timeoutId);
    if (retries > 0 && (error as Error).name === 'AbortError') {
      console.warn(`[RustAPI] Timeout (${timeoutMs}ms), retrying... (${retries} attempts left)`);
      return fetchWithRetry(url, options, retries - 1, timeoutMs);
    }
    throw error;
  }
}

/**
 * Parse response JSON con manejo de errores
 */
async function parseJSON<T>(response: Response): Promise<T> {
  try {
    return await response.json();
  } catch (error) {
    throw new Error(
      `Failed to parse JSON: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

async function parseCollection<T>(response: Response, fields: string[]): Promise<T[]> {
  const payload = await parseJSON<unknown>(response);
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if (record.success === false) {
      throw new Error(typeof record.error === 'string' ? record.error : 'Rust API request failed');
    }
    for (const field of fields) {
      if (Array.isArray(record[field])) return record[field] as T[];
    }
  }
  throw new Error('Rust API returned an unexpected collection response');
}

// ============ CODE ANALYSIS (ImperialIntelligence) ============

/**
 * Escanear codebase completo
 */
export async function scanCodebase(forceRescan: boolean = false): Promise<CodeScanResult> {
  try {
    const res = await fetchWithRetry(
      `${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/scan`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ force_rescan: forceRescan }),
      },
      2, // 2 retries
      LONG_OPERATION_TIMEOUT_MS // 2 minutos timeout para escaneo pesado
    );
    const data = await parseJSON<{
      success: boolean;
      scan_result?: CodeScanResult;
      error?: string;
    }>(res);
    if (!data.success || !data.scan_result) {
      throw new Error(data.error || 'Scan failed');
    }
    console.log('[RustAPI] Codebase scan completed:', data.scan_result.scan_id);
    return data.scan_result;
  } catch (error) {
    console.error('[RustAPI] Error scanning codebase:', error);
    throw new Error(
      `Internal IDE gateway unavailable at ${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/scan: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

/**
 * Obtener vulnerabilidades recientes
 */
export async function getVulnerabilities(limit: number = 10): Promise<Vulnerability[]> {
  try {
    const res = await fetchWithRetry(
      `${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/vulnerabilities?limit=${limit}`
    );
    return await parseCollection<Vulnerability>(res, ['items']);
  } catch (error) {
    console.error('[RustAPI] Error fetching vulnerabilities:', error);
    throw new Error(
      `Internal IDE gateway unavailable at ${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/vulnerabilities: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

/**
 * Obtener oportunidades de optimización
 */
export async function getOpportunities(limit: number = 10): Promise<OptimizationOpportunity[]> {
  try {
    const res = await fetchWithRetry(
      `${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/opportunities?limit=${limit}`
    );
    return await parseCollection<OptimizationOpportunity>(res, ['items']);
  } catch (error) {
    console.error('[RustAPI] Error fetching opportunities:', error);
    throw new Error(
      `Internal IDE gateway unavailable at ${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/opportunities: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

// ============ PREDICTIONS (PredictionEngine) ============

/**
 * Generar predicciones
 */
export async function generatePredictions(
  source: 'code' | 'market',
  limit?: number
): Promise<OptimizationPrediction[]> {
  try {
    const res = await fetchWithRetry(
      `${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/predictions/generate`,
      {
        method: 'POST',
        body: JSON.stringify({ source, limit }),
      },
      2, // 2 retries
      LONG_OPERATION_TIMEOUT_MS // 2 minutos timeout para predicciones
    );
    return await parseCollection<OptimizationPrediction>(res, ['predictions', 'items']);
  } catch (error) {
    console.error('[RustAPI] Error generating predictions:', error);
    throw new Error(
      `Internal IDE gateway unavailable at ${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/predictions/generate: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

/**
 * Generar predicciones comprehensivas
 */
export async function generateComprehensivePredictions(
  scope: 'code' | 'code_knowledge' | 'domain' | 'comprehensive',
  segment?: string,
  limit?: number
): Promise<any> {
  try {
    const res = await fetchWithRetry(
      `${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/predictions/comprehensive`,
      {
        method: 'POST',
        body: JSON.stringify({ scope, segment, limit }),
      },
      2, // 2 retries
      LONG_OPERATION_TIMEOUT_MS // 2 minutos timeout
    );
    const data = await parseJSON<{ success: boolean; batch?: any; error?: string }>(res);
    if (!data.success || !data.batch) {
      throw new Error(data.error || 'Comprehensive predictions failed');
    }
    console.log('[RustAPI] Comprehensive predictions generated:', data.batch.metadata);
    return data.batch;
  } catch (error) {
    console.error('[RustAPI] Error generating comprehensive predictions:', error);
    throw new Error(
      `Internal IDE gateway unavailable at ${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/predictions/comprehensive: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

/**
 * Obtener predicciones por prioridad
 */
export async function getPredictionsByPriority(
  limit: number = 10
): Promise<OptimizationPrediction[]> {
  try {
    const res = await fetchWithRetry(
      `${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/predictions/priority?limit=${limit}`
    );
    return await parseCollection<OptimizationPrediction>(res, ['items', 'predictions']);
  } catch (error) {
    console.error('[RustAPI] Error fetching predictions by priority:', error);
    throw new Error(
      `Internal IDE gateway unavailable at ${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/predictions/priority: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

// ============ INSIGHTS (IntelligenceCore) ============

/**
 * Obtener insights comprehensivos
 */
export async function getInsights(
  context: string,
  insightType?: string
): Promise<ComprehensiveInsight[]> {
  try {
    const res = await fetchWithRetry(
      `${RUST_SIDECAR_URL}/api/agent/insights`,
      {
        method: 'POST',
        body: JSON.stringify({ context, insight_type: insightType }),
      },
      2, // 2 retries
      LONG_OPERATION_TIMEOUT_MS // 2 minutos timeout para insights
    );
    return await parseCollection<ComprehensiveInsight>(res, ['items', 'insights']);
  } catch (error) {
    console.error('[RustAPI] Error fetching insights:', error);
    throw new Error(
      `Internal IDE gateway unavailable at ${RUST_SIDECAR_URL}/api/agent/insights: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

// ============ FRONTEND ANALYSIS ============

/**
 * Analizar frontend específico
 */
export async function analyzeFrontend(
  frontendPath: string,
  analysisType: string
): Promise<FrontendAnalysisResponse> {
  try {
    const res = await fetchWithRetry(
      `${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/frontend/analyze`,
      {
        method: 'POST',
        body: JSON.stringify({ frontend_path: frontendPath, analysis_type: analysisType }),
      }
    );
    const data = await parseJSON<FrontendAnalysisResponse>(res);
    return data;
  } catch (error) {
    console.error('[RustAPI] Error analyzing frontend:', error);
    throw new Error(
      `Internal IDE gateway unavailable at ${RUST_SIDECAR_URL}/api/agent/imperial-intelligence/frontend/analyze: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

// ============ AGENT STATUS & CAPABILITIES ============

/**
 * Obtener estado del agente
 */
export async function getAgentStatus(): Promise<AgentStatusResponse> {
  try {
    const res = await fetchWithRetry(`${RUST_SIDECAR_URL}/api/agent/status`);
    const data = await parseJSON<AgentStatusResponse>(res);
    return data;
  } catch (error) {
    console.error('[RustAPI] Error fetching agent status:', error);
    throw new Error(
      `Internal IDE gateway unavailable at ${RUST_SIDECAR_URL}/api/agent/status: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

/**
 * Obtener capacidades del agente
 */
export async function getAgentCapabilities(): Promise<AgentCapabilities> {
  try {
    const res = await fetchWithRetry(`${RUST_SIDECAR_URL}/api/agent/capabilities`);
    const data = await parseJSON<AgentCapabilities>(res);
    return data;
  } catch (error) {
    console.error('[RustAPI] Error fetching agent capabilities:', error);
    throw new Error(
      `Internal IDE gateway unavailable at ${RUST_SIDECAR_URL}/api/agent/capabilities: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

// ============ UTILITY ============

/**
 * Verificar conectividad con Rust Sidecar
 */
export async function checkConnection(): Promise<boolean> {
  try {
    await fetchWithRetry(`${RUST_SIDECAR_URL}/api/agent/status`, {
      method: 'GET',
    });
    return true;
  } catch {
    return false;
  }
}

// ============ PREDICTION ENGINES (7 MOTORES) ============

export interface EngineAnalyzePayload {
  app_id?: string;
  blueprint?: unknown;
  generated_files?: Record<string, string>;
}

export interface EngineAnalyzeOutput {
  engine: string;
  confidence: number;
  insights: string[];
  suggestions: string[];
  warnings: string[];
  metrics: Record<string, number>;
}

/**
 * Ejecutar análisis para cualquiera de los 7 motores del sidecar de predicciones
 */
export async function analyzeEngine(
  engine:
    | 'code_analysis'
    | 'predictions'
    | 'insights'
    | 'workflow'
    | 'creativity'
    | 'technology'
    | 'market',
  payload: EngineAnalyzePayload = {}
): Promise<EngineAnalyzeOutput> {
  try {
    const res = await fetchWithRetry(
      `${RUST_SIDECAR_URL}/api/v1/predictions/${engine}/analyze`,
      {
        method: 'POST',
        body: JSON.stringify({
          app_id: payload.app_id || 'ide-session',
          blueprint: payload.blueprint || {},
          generated_files: payload.generated_files || {},
        }),
      },
      1,
      15000
    );
    return await parseJSON<EngineAnalyzeOutput>(res);
  } catch (error) {
    console.error(`[RustAPI] Error analyzing engine ${engine}:`, error);
    throw new Error(
      `Engine '${engine}' unavailable at ${RUST_SIDECAR_URL}/api/v1/predictions/${engine}/analyze: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

/**
 * Obtener métricas de aprendizaje del prediction engine
 */
export async function getPredictionMetrics(): Promise<{
  overall_accuracy: number | null;
  has_sufficient_data: boolean;
  total_sample_count: number;
  domains: Array<{
    domain: string;
    samples: number;
    avg_accuracy: number;
    avg_error: number;
    last_updated: string;
  }>;
  thresholds: Record<string, number>;
}> {
  try {
    const res = await fetchWithRetry(`${RUST_SIDECAR_URL}/api/v1/predictions/metrics`);
    return await parseJSON(res);
  } catch (error) {
    console.error('[RustAPI] Error fetching prediction metrics:', error);
    throw new Error(
      `Prediction metrics unavailable: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Disparar auto-tuning de umbrales
 */
export async function tunePredictionThresholds(): Promise<{
  updated: boolean;
  thresholds: Record<string, number>;
  sample_count?: number;
  weighted_accuracy?: number;
}> {
  try {
    const res = await fetchWithRetry(`${RUST_SIDECAR_URL}/api/v1/predictions/tune`, {
      method: 'POST',
    });
    return await parseJSON(res);
  } catch (error) {
    console.error('[RustAPI] Error tuning prediction thresholds:', error);
    throw new Error(
      `Prediction tuning failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

// ============ AUTONOMOUS ============

/**
 * Autonomous App Generation via Rust Sidecar
 */
export async function generateAutonomousApp(prompt: string): Promise<any> {
  return fetchWithRetry(`${RUST_SIDECAR_URL}/api/v1/autonomous/create-app`, {
    method: 'POST',
    body: JSON.stringify({ prompt, template: 'dashboard_section' }),
  });
}

