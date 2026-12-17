/**
 * Asset Sync Service
 * Integra múltiples fuentes para calcular completitud de activos:
 * - Portfolio estratégico (.harness/strategy/portfolio.json)
 * - Vertical status endpoint
 * - Health checks de sidecars
 * - Agent capacity metrics
 * - Billing/revenue status
 */

import { promises as fs } from 'fs';
import * as path from 'path';
import { supabaseAdmin } from './supabaseClient.js';
import axios from 'axios';
import { resolveAutonomousSidecarUrl } from './activeSidecar.js';

const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080';
const EXPRESS_URL = process.env.EXPRESS_URL || 'http://127.0.0.1:3102';

interface AssetCompleteness {
  dev_completeness_pct: number;
  prod_completeness_pct: number;
  agent_maturity_pct: number;
  monetization_pct: number;
}

interface VerticalStatusResponse {
  verticals: Array<{
    key: string;
    completeness: number;
    status: string;
    checks: Array<{ key: string; label: string; kind: string; ok: boolean }>;
  }>;
}

interface AgentCapacityResponse {
  agents: Array<{
    agent_id: string;
    total_tasks: number;
    successful_tasks: number;
    failed_tasks: number;
    avg_execution_time_ms?: number;
  }>;
}

/**
 * Cargar portfolio estratégico desde .harness/strategy/portfolio.json
 */
async function loadPortfolio(): Promise<any> {
  try {
    const portfolioPath = path.join(process.cwd(), '.harness', 'strategy', 'portfolio.json');
    const content = await fs.readFile(portfolioPath, 'utf-8');
    return JSON.parse(content);
  } catch (error) {
    console.error('[AssetSync] Error loading portfolio.json:', error);
    return null;
  }
}

/**
 * Obtener status de verticals desde Express
 */
async function getVerticalStatus(): Promise<VerticalStatusResponse | null> {
  try {
    const response = await axios.get(`${EXPRESS_URL}/api/v1/verticals/status`, {
      timeout: 5000,
    } as any);
    return response.data;
  } catch (error) {
    console.error('[AssetSync] Error fetching vertical status:', error);
    return null;
  }
}

/**
 * Obtener métricas de agentes desde autonomous sidecar
 */
async function getAgentCapacity(): Promise<AgentCapacityResponse | null> {
  try {
    const response = await axios.get(`${resolveAutonomousSidecarUrl()}/api/v1/subagents/capacity`, {
      timeout: 5000,
    });
    return response.data;
  } catch (error) {
    console.error('[AssetSync] Error fetching agent capacity:', error);
    return null;
  }
}

/**
 * Health check de un sidecar específico
 */
async function checkSidecarHealth(url: string): Promise<boolean> {
  try {
    const response = await axios.get(`${url}/health`, { timeout: 3000 });
    return response.status === 200;
  } catch {
    return false;
  }
}

/**
 * Calcular completitud de un activo específico
 */
export async function calculateAssetCompleteness(assetId: string): Promise<AssetCompleteness> {
  const { data: asset } = await supabaseAdmin
    .from('asset_inventory')
    .select('*')
    .eq('id', assetId)
    .single();

  if (!asset) {
    throw new Error('Asset not found');
  }

  let dev_pct = 0;
  let prod_pct = 0;
  let agent_pct = 0;
  let monetization_pct = 0;

  // Calcular según tipo de activo
  switch (asset.asset_type) {
    case 'vertical':
      dev_pct = await calculateVerticalDevCompleteness(asset.asset_key);
      prod_pct = await calculateVerticalProdCompleteness(asset.asset_key);
      agent_pct = await calculateVerticalAgentCompleteness(asset.asset_key);
      monetization_pct = await calculateVerticalMonetizationCompleteness(asset.asset_key);
      break;

    case 'sidecar':
      dev_pct = await calculateSidecarDevCompleteness(asset.asset_key);
      prod_pct = await calculateSidecarProdCompleteness(asset.asset_key);
      agent_pct = await calculateSidecarAgentCompleteness(asset.asset_key);
      monetization_pct = 0; // Sidecars no monetizan directamente
      break;

    case 'product':
      dev_pct = await calculateProductDevCompleteness(asset.asset_key);
      prod_pct = await calculateProductProdCompleteness(asset.asset_key);
      agent_pct = await calculateProductAgentCompleteness(asset.asset_key);
      monetization_pct = await calculateProductMonetizationCompleteness(asset.asset_key);
      break;

    case 'component':
      dev_pct = await calculateComponentDevCompleteness(asset.asset_key);
      prod_pct = await calculateComponentProdCompleteness(asset.asset_key);
      agent_pct = await calculateComponentAgentCompleteness(asset.asset_key);
      monetization_pct = 0;
      break;
  }

  return {
    dev_completeness_pct: dev_pct,
    prod_completeness_pct: prod_pct,
    agent_maturity_pct: agent_pct,
    monetization_pct: monetization_pct,
  };
}

/**
 * Helpers de cálculo por tipo
 */
async function calculateVerticalDevCompleteness(key: string): Promise<number> {
  const verticalStatus = await getVerticalStatus();
  if (!verticalStatus) return 0;

  const vertical = verticalStatus.verticals.find((v) => v.key === key);
  if (!vertical) return 0;

  // Dev completeness = checks de tipo 'code' que están ok
  const codeChecks = vertical.checks.filter((c) => c.kind === 'code');
  if (codeChecks.length === 0) return 0;

  const passed = codeChecks.filter((c) => c.ok).length;
  return Math.round((passed / codeChecks.length) * 100);
}

async function calculateVerticalProdCompleteness(key: string): Promise<number> {
  const verticalStatus = await getVerticalStatus();
  if (!verticalStatus) return 0;

  const vertical = verticalStatus.verticals.find((v) => v.key === key);
  if (!vertical) return 0;

  // Prod completeness = checks de tipo 'data' que están ok (filas en DB)
  const dataChecks = vertical.checks.filter((c) => c.kind === 'data');
  if (dataChecks.length === 0) return 0;

  const passed = dataChecks.filter((c) => c.ok).length;
  return Math.round((passed / dataChecks.length) * 100);
}

async function calculateVerticalAgentCompleteness(key: string): Promise<number> {
  // Verticals usan varios agentes, hardcoded por ahora
  const agentMapping: Record<string, string[]> = {
    family: ['FamilySafetyAgent', 'DRPAgent'],
    casino: ['CasinoGameAgent', 'GameDesignAgent'],
    video_studio: ['MediaGenerationAgent'],
  };

  const relatedAgents = agentMapping[key] || [];
  if (relatedAgents.length === 0) return 0;

  const capacity = await getAgentCapacity();
  if (!capacity) return 0;

  let totalSuccessRate = 0;
  let count = 0;

  for (const agentId of relatedAgents) {
    const agent = capacity.agents.find((a) => a.agent_id === agentId);
    if (agent && agent.total_tasks > 0) {
      const successRate = (agent.successful_tasks / agent.total_tasks) * 100;
      totalSuccessRate += successRate;
      count++;
    }
  }

  return count > 0 ? Math.round(totalSuccessRate / count) : 0;
}

// Vertical → export de pricing en el SSOT (packages/pricing/src/constants.ts).
const VERTICAL_PRICING_EXPORT: Record<string, string> = {
  family: 'FAMILY_PRICING',
  enterprise: 'CORPORATE_PRICING',
  school: 'SCHOOL_PRICING',
  esg: 'ESG_PRICING',
  'tv-fleet': 'TV_SCREEN_PRICING',
  tv_fleet: 'TV_SCREEN_PRICING',
  video_studio: 'TV_SCREEN_PRICING',
  consulting: 'CONSULTING_PRICING',
  data_analytics: 'DATA_PRICING',
  performance: 'PERFORMANCE_PRICING',
};

interface MonetizationSignals {
  at: number;
  pricingSrc: string;
  billingSources: string[];
}

let monetizationSignalsCache: MonetizationSignals | null = null;
const MONETIZATION_CACHE_MS = 60_000;

async function getMonetizationSignals(): Promise<MonetizationSignals> {
  const now = Date.now();
  if (monetizationSignalsCache && now - monetizationSignalsCache.at < MONETIZATION_CACHE_MS) {
    return monetizationSignalsCache;
  }
  const root = process.cwd();
  const [pricingSrc, ...dirEntries] = await Promise.all([
    fs
      .readFile(path.join(root, 'packages', 'pricing', 'src', 'constants.ts'), 'utf-8')
      .catch(() => ''),
    fs.readdir(path.join(root, 'server', 'routes'), { withFileTypes: true }).catch(() => []),
    fs.readdir(path.join(root, 'server', 'services'), { withFileTypes: true }).catch(() => []),
  ]);
  const moneyFileRe = /payment|subscription|billing|checkout|pricing|monetiz/i;
  const billingPaths: string[] = [];
  const dirs = [
    { dir: path.join(root, 'server', 'routes'), entries: dirEntries[0] },
    { dir: path.join(root, 'server', 'services'), entries: dirEntries[1] },
  ];
  for (const { dir, entries } of dirs) {
    for (const e of entries) {
      if (!e.isFile() || !/\.ts$/.test(e.name) || e.name.includes('.test.')) continue;
      if (moneyFileRe.test(e.name)) billingPaths.push(path.join(dir, e.name));
    }
  }
  const billingSources = await Promise.all(
    billingPaths.map((f) => fs.readFile(f, 'utf-8').catch(() => ''))
  );
  monetizationSignalsCache = { at: now, pricingSrc, billingSources };
  return monetizationSignalsCache;
}

async function calculateVerticalMonetizationCompleteness(key: string): Promise<number> {
  // Medido, no hardcodeado (antes era una tabla fija family:80/enterprise:50…).
  // Dos señales reales de wiring de monetización:
  //   A) existe config de pricing de la vertical en packages/pricing (SSOT) → 50%
  //   B) existe código de billing/checkout en server/ que referencia la vertical → 50%
  // No mide revenue real (no hay columna vertical en subscriptions); mide wiring.
  const { pricingSrc, billingSources } = await getMonetizationSignals();
  let signals = 0;
  const pricingExport = VERTICAL_PRICING_EXPORT[key];
  if (pricingExport && pricingSrc.includes(`export const ${pricingExport}`)) signals += 1;
  const keyRe = new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
  if (billingSources.some((src) => keyRe.test(src))) signals += 1;
  return signals * 50;
}

async function calculateSidecarDevCompleteness(key: string): Promise<number> {
  // Check si el sidecar compila y tiene health endpoint
  const sidecarUrls: Record<string, string> = {
    'rust-sidecar': RUST_SIDECAR_URL,
    'rust-autonomous-sidecar': resolveAutonomousSidecarUrl(),
    'rust-game-dev-sidecar': 'http://127.0.0.1:8090',
    'rust-prediction-sidecar': 'http://127.0.0.1:8087',
    'rust-media-sidecar': 'http://127.0.0.1:8083',
    'rust-sidecar-core': 'http://127.0.0.1:8091',
  };

  const url = sidecarUrls[key];
  if (!url) return 0;

  const healthy = await checkSidecarHealth(url);
  return healthy ? 90 : 0; // 90 si responde health, 0 si no
}

async function calculateSidecarProdCompleteness(key: string): Promise<number> {
  // Check si corre en PM2 (asumimos que si responde health, está en prod)
  const sidecarUrls: Record<string, string> = {
    'rust-sidecar': RUST_SIDECAR_URL,
    'rust-autonomous-sidecar': resolveAutonomousSidecarUrl(),
    'rust-game-dev-sidecar': 'http://127.0.0.1:8090',
    'rust-prediction-sidecar': 'http://127.0.0.1:8087',
    'rust-media-sidecar': 'http://127.0.0.1:8083',
    'rust-sidecar-core': 'http://127.0.0.1:8091',
  };

  const url = sidecarUrls[key];
  if (!url) return 0;

  const healthy = await checkSidecarHealth(url);
  return healthy ? 85 : 0; // 85 si está corriendo, 0 si no
}

async function calculateSidecarAgentCompleteness(key: string): Promise<number> {
  // Sidecars que tienen agentes (autonomous, game-dev)
  if (key === 'rust-autonomous-sidecar') {
    const capacity = await getAgentCapacity();
    if (!capacity) return 0;

    const totalAgents = capacity.agents.length;
    const activeAgents = capacity.agents.filter((a) => a.total_tasks > 0).length;

    return totalAgents > 0 ? Math.round((activeAgents / totalAgents) * 100) : 0;
  }

  if (key === 'rust-game-dev-sidecar') {
    // Game-dev sidecar tiene assets API
    const healthy = await checkSidecarHealth('http://127.0.0.1:8090');
    return healthy ? 70 : 0;
  }

  return 0;
}

async function calculateProductDevCompleteness(key: string): Promise<number> {
  // Productos: factcheck-api, research-api, carbon-api
  const RUST_PREDICTION_URL = process.env.RUST_PREDICTION_URL || 'http://127.0.0.1:8087';
  const productEndpoints: Record<string, { url: string; hasPage: boolean }> = {
    'factcheck-api': { url: `${RUST_PREDICTION_URL}/api/v1/factcheck`, hasPage: true },
    'research-api': { url: `${RUST_PREDICTION_URL}/api/v1/predictions/research`, hasPage: true },
    'carbon-api': { url: `${RUST_SIDECAR_URL}/api/v1/carbon`, hasPage: true },
  };

  const product = productEndpoints[key];
  if (!product) return 0;

  try {
    await axios.get(product.url, { timeout: 3000 });
    return product.hasPage ? 90 : 70; // 90 si tiene landing page, 70 si solo API
  } catch {
    return 0;
  }
}

async function calculateProductProdCompleteness(key: string): Promise<number> {
  // Check si tiene billing wireado
  const productBilling: Record<string, number> = {
    'factcheck-api': 70, // Tiene billing tiers, checkout MP, pero no revenue verificado
    'research-api': 50, // Tiene pricing pero sin checkout
    'carbon-api': 60, // Tiene metering por API key
  };

  return productBilling[key] || 0;
}

async function calculateProductAgentCompleteness(key: string): Promise<number> {
  // Productos que usan agentes
  const productAgents: Record<string, string[]> = {
    'factcheck-api': ['FactCheckAgent'],
    'research-api': ['WebSearchAgent', 'DocumentationAgent'],
    'carbon-api': ['CarbonAgent'],
  };

  const relatedAgents = productAgents[key] || [];
  if (relatedAgents.length === 0) return 0;

  const capacity = await getAgentCapacity();
  if (!capacity) return 0;

  let totalSuccessRate = 0;
  let count = 0;

  for (const agentId of relatedAgents) {
    const agent = capacity.agents.find((a) => a.agent_id === agentId);
    if (agent && agent.total_tasks > 0) {
      const successRate = (agent.successful_tasks / agent.total_tasks) * 100;
      totalSuccessRate += successRate;
      count++;
    }
  }

  return count > 0 ? Math.round(totalSuccessRate / count) : 0;
}

async function calculateProductMonetizationCompleteness(key: string): Promise<number> {
  const productMonetization: Record<string, number> = {
    'factcheck-api': 70, // Pricing tiers + checkout MP
    'research-api': 40, // Solo pricing
    'carbon-api': 50, // Metering por API key
  };

  return productMonetization[key] || 0;
}

async function calculateComponentDevCompleteness(key: string): Promise<number> {
  // Componentes internos (DIANA, SPARK, etc.)
  const componentStatus: Record<string, number> = {
    'diana-engine': 85, // Implementado en InnovationHubPanel
    'spark-engine': 85,
    'omni-test-engine': 85,
    'nexus-router': 85,
    'chronos-resolver': 85,
    'guardian-auditor': 85,
    compass: 90, // Panel en admin internal
    escuadra: 90,
    pulso: 90,
  };

  return componentStatus[key] || 0;
}

async function calculateComponentProdCompleteness(key: string): Promise<number> {
  // Componentes no son productos, pero mido si están en uso
  const componentUsage: Record<string, number> = {
    'diana-engine': 70,
    'spark-engine': 70,
    'omni-test-engine': 70,
    'nexus-router': 70,
    'chronos-resolver': 70,
    'guardian-auditor': 70,
    compass: 85,
    escuadra: 85,
    pulso: 85,
  };

  return componentUsage[key] || 0;
}

async function calculateComponentAgentCompleteness(key: string): Promise<number> {
  // Componentes que son agentes
  const componentAgents: Record<string, string[]> = {
    'diana-engine': ['DIANA'],
    'spark-engine': ['SPARK'],
    'omni-test-engine': ['OMNI_TEST'],
    'nexus-router': ['NEXUS'],
    'chronos-resolver': ['CHRONOS'],
    'guardian-auditor': ['GUARDIAN'],
  };

  const relatedAgents = componentAgents[key] || [];
  if (relatedAgents.length === 0) return 0;

  const capacity = await getAgentCapacity();
  if (!capacity) return 0;

  let totalSuccessRate = 0;
  let count = 0;

  for (const agentId of relatedAgents) {
    const agent = capacity.agents.find((a) => a.agent_id === agentId);
    if (agent && agent.total_tasks > 0) {
      const successRate = (agent.successful_tasks / agent.total_tasks) * 100;
      totalSuccessRate += successRate;
      count++;
    }
  }

  return count > 0 ? Math.round(totalSuccessRate / count) : 0;
}

/**
 * Sync completo: sincroniza todos los activos con fuentes externas
 */
export async function syncAllAssets(): Promise<void> {
  console.log('[AssetSync] Starting full sync...');

  // Sync verticals desde vertical status
  const verticalStatus = await getVerticalStatus();
  if (verticalStatus) {
    for (const vertical of verticalStatus.verticals) {
      const { data: existing } = await supabaseAdmin
        .from('asset_inventory')
        .select('id')
        .eq('asset_type', 'vertical')
        .eq('asset_key', vertical.key)
        .single();

      const completeness = await calculateAssetCompleteness(existing?.id || '');

      if (existing) {
        await supabaseAdmin
          .from('asset_inventory')
          .update({
            dev_completeness_pct: completeness.dev_completeness_pct,
            prod_completeness_pct: completeness.prod_completeness_pct,
            agent_maturity_pct: completeness.agent_maturity_pct,
            monetization_pct: completeness.monetization_pct,
            status: vertical.status as any,
          })
          .eq('id', existing.id);
      }
    }
  }

  // Sync sidecars
  const sidecars = [
    'rust-sidecar',
    'rust-autonomous-sidecar',
    'rust-game-dev-sidecar',
    'rust-prediction-sidecar',
    'rust-media-sidecar',
    'rust-sidecar-core',
  ];

  for (const sidecar of sidecars) {
    const { data: existing } = await supabaseAdmin
      .from('asset_inventory')
      .select('id')
      .eq('asset_type', 'sidecar')
      .eq('asset_key', sidecar)
      .single();

    if (existing) {
      const completeness = await calculateAssetCompleteness(existing.id);
      await supabaseAdmin
        .from('asset_inventory')
        .update({
          dev_completeness_pct: completeness.dev_completeness_pct,
          prod_completeness_pct: completeness.prod_completeness_pct,
          agent_maturity_pct: completeness.agent_maturity_pct,
          monetization_pct: completeness.monetization_pct,
        })
        .eq('id', existing.id);
    }
  }

  console.log('[AssetSync] Full sync completed');
}
