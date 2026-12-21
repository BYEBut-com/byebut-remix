import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withNervioWrite } from '../nervio/emit-intent.mjs';
import { resolveAutonomousSidecarBaseUrl } from '../setup/active-sidecar-url.mjs';

try {
  process.loadEnvFile?.('.env');
} catch {}

/**
 * @typedef {Object} Signal
 * @property {string} name
 * @property {number} value
 * @property {number} weight
 * @property {string} source
 * @property {string} observed_at
 */

/**
 * @typedef {Object} Capability
 * @property {string} id
 * @property {'agent' | 'system'} kind
 * @property {string} title
 * @property {number} score
 * @property {number} rank
 * @property {'high' | 'medium' | 'low'} priority
 * @property {Signal[]} signals
 * @property {string[]} missing_signals
 * @property {string[]} [agents]
 * @property {string[]} [improve_with]
 * @property {boolean} [agent_stats_available]
 * @property {string[]} [agents_without_stats]
 * @property {string[]} [agents_with_zero_executions]
 */

/**
 * @typedef {Object} LedgerData
 * @property {string} schema
 * @property {string} generated_at
 * @property {string[]} sources
 * @property {Capability[]} capabilities
 */

export class CapabilityLedger {
  /**
   * @param {string} [seedPath]
   */
  constructor(seedPath = 'config/capabilities.seed.json') {
    this.seedPath = path.resolve(seedPath);
    /** @type {LedgerData | null} */
    this.data = null;
  }

  async load() {
    try {
      const content = await fs.readFile(this.seedPath, 'utf8');
      const parsed = JSON.parse(content);
      this.data = {
        schema: 'capability-ledger/v1',
        generated_at: new Date().toISOString(),
        sources: [],
        capabilities: parsed.capabilities || parsed.system_capabilities || []
      };
    } catch (error) {
      this.data = {
        schema: 'capability-ledger/v1',
        generated_at: new Date().toISOString(),
        sources: [],
        capabilities: []
      };
    }
    return this.data;
  }

  async save() {
    if (!this.data) return;
    await fs.mkdir(path.dirname(this.seedPath), { recursive: true });
    await fs.writeFile(this.seedPath, JSON.stringify(this.data, null, 2), 'utf8');
  }

  /**
   * @returns {Capability[]}
   */
  listCapabilities() {
    return this.data?.capabilities || [];
  }

  /**
   * @param {string} id
   * @returns {Capability | undefined}
   */
  getCapability(id) {
    return this.listCapabilities().find(c => c.id === id);
  }

  /**
   * @param {Capability} capability
   */
  async upsertCapability(capability) {
    if (!this.data) await this.load();
    if (!this.data) return;

    const index = this.data.capabilities.findIndex(c => c.id === capability.id);
    if (index >= 0) {
      this.data.capabilities[index] = { ...this.data.capabilities[index], ...capability };
    } else {
      this.data.capabilities.push(capability);
    }
    await this.save();
  }
}

function boundedRate(value) {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : null;
}

export function scoreAgentLeaderboard({ agentErrorRate, capacityPct, latencyScore }) {
  const rate = boundedRate(agentErrorRate);
  const agentHealth = rate === null ? 0.5 : 1 - rate;
  const score = (agentHealth * 0.5) + (capacityPct * 0.3) + (latencyScore * 0.2);
  return Math.round(score * 100) / 100;
}

export function summarizeAgentExecutionCoverage(agents) {
  if (!Array.isArray(agents)) {
    return {
      available: false,
      agents_without_stats: [],
      agents_with_zero_executions: [],
    };
  }
  const agentsWithoutStats = [];
  const agentsWithZeroExecutions = [];
  for (const agent of agents) {
    const name = agent?.agent || agent?.name || 'unknown';
    const executions = agent?.stats?.executions;
    if (!Number.isFinite(executions)) agentsWithoutStats.push(name);
    else if (executions <= 0) agentsWithZeroExecutions.push(name);
  }
  return {
    available: true,
    agents_without_stats: agentsWithoutStats,
    agents_with_zero_executions: agentsWithZeroExecutions,
  };
}

/**
 * Encuentra el archivo más reciente que coincida con un patrón glob/prefijo en un directorio.
 * @param {string} dir
 * @param {string} prefix
 * @returns {Promise<string | null>}
 */
async function findLatestFile(dir, prefix) {
  try {
    const files = await fs.readdir(dir);
    const matches = files.filter(f => f.startsWith(prefix) && f.endsWith('.json'));
    if (matches.length === 0) return null;
    matches.sort();
    return path.join(dir, matches[matches.length - 1]);
  } catch {
    return null;
  }
}

/**
 * Lee un archivo JSON de forma segura.
 * @param {string} filePath
 * @returns {Promise<any | null>}
 */
async function readJsonSafe(filePath) {
  try {
    const content = await fs.readFile(filePath, 'utf8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

/**
 * Realiza una petición HTTP con timeout.
 * @param {string} url
 * @param {Object} headers
 * @param {number} timeoutMs
 * @returns {Promise<any>}
 */
async function fetchWithTimeout(url, headers = {}, timeoutMs = 2000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    return await res.json();
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

/**
 * Ejecuta la generación completa del ledger y los reportes en disco.
 * @param {boolean} quiet
 */
export async function generateCapabilityLedger(quiet = false) {
  const baseUrl = resolveAutonomousSidecarBaseUrl({
    root: process.cwd(),
    explicitUrl: process.env.BYEBUT_SIDECAR_URL,
    envUrl: process.env.RUST_AUTONOMOUS_SIDECAR_URL,
  });
  const apiKey = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
  const agentVc = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';

  const headers = {};
  if (apiKey) headers['X-Sidecar-Key'] = apiKey;
  if (agentVc) headers['x-agent-vc'] = agentVc;

  const sourcesUsed = [];
  const nowIso = new Date().toISOString();

  // 1. Obtener contratos de subagentes
  let subagentsData = null;
  try {
    // 12s abortaba bajo carga (sidecar ocupado con missions → contracts
    // tarda >30s). 60s da margen sin colgar el cron entero.
    subagentsData = await fetchWithTimeout(`${baseUrl}/api/v1/subagents/contracts`, headers, 60000);
    sourcesUsed.push(`${baseUrl}/api/v1/subagents/contracts`);
  } catch {}

  // 2. Wiring audit más reciente
  const wiringPath = await findLatestFile('reports', 'wiring-audit-');
  let wiringData = null;
  if (wiringPath) {
    wiringData = await readJsonSafe(wiringPath);
    sourcesUsed.push(wiringPath);
  }

  // 3. Patrones de mejora
  const improvementPath = path.resolve('reports/improvement-pattern-stats.json');
  const improvementData = await readJsonSafe(improvementPath);
  if (improvementData) sourcesUsed.push('reports/improvement-pattern-stats.json');

  // 4. Frescura de documentación más reciente
  const docFreshnessPath = await findLatestFile('reports', 'doc-freshness-');
  const docFreshnessData = await readJsonSafe(docFreshnessPath);
  if (docFreshnessPath && docFreshnessData) sourcesUsed.push(docFreshnessPath);

  // 5. Health checks de puertos
  const ports = [8080, 8083, 8084, 8085, 8087, 8090, 8091, 8092, 4040];
  let sidecarsUpCount = 0;
  for (const port of ports) {
    try {
      await fetchWithTimeout(`http://127.0.0.1:${port}/health`, {}, 4000);
      sidecarsUpCount++;
    } catch {}
  }
  const sidecarsUpPct = ports.length > 0 ? sidecarsUpCount / ports.length : 0;

  // 6. Cargar seed para capacidades de sistema
  const ledgerInstance = new CapabilityLedger('config/capabilities.seed.json');
  await ledgerInstance.load();
  const seedCapabilities = ledgerInstance.listCapabilities().filter(c => String(c.id || '').startsWith('system:'));

  /** @type {Capability[]} */
  const capabilities = [];

  // Procesar capacidades tipo 'agent'
  const agentsList = Array.isArray(subagentsData) ? subagentsData : (subagentsData?.agents || subagentsData?.contracts || []);
  const agentExecutionCoverage = summarizeAgentExecutionCoverage(
    Array.isArray(subagentsData)
      || Array.isArray(subagentsData?.agents)
      || Array.isArray(subagentsData?.contracts)
      ? agentsList
      : null,
  );
  for (const agent of agentsList) {
    const agentName = agent.agent || agent.name || 'unknown';
    const stats = agent.stats || {};
    const lastEventAt = stats.last_event_at;
    const signals = [];
    const missingAgent = [];
    const srcC = 'subagents/contracts';
    const agentErrorRate = boundedRate(stats.agent_error_rate);
    const callerHealth = boundedRate(stats.caller_health);
    if (agentErrorRate !== null) signals.push({ name: 'agent_error_rate', value: agentErrorRate, weight: 0.5, source: srcC, observed_at: nowIso }); else missingAgent.push('agent_error_rate');
    if (callerHealth !== null) signals.push({ name: 'caller_health', value: callerHealth, weight: 0, source: srcC, observed_at: nowIso }); else missingAgent.push('caller_health');
    if (typeof stats.success_rate === 'number') signals.push({ name: 'success_rate', value: stats.success_rate, weight: 0, source: srcC, observed_at: nowIso });
    if (typeof stats.capacity_pct === 'number') signals.push({ name: 'capacity_pct', value: stats.capacity_pct / 100, weight: 0.2, source: srcC, observed_at: nowIso }); else missingAgent.push('capacity_pct');
    if (typeof stats.executions === 'number') signals.push({ name: 'executions', value: Math.min(stats.executions / 50, 1), weight: 0.2, source: srcC, observed_at: nowIso }); else missingAgent.push('executions');
    if (lastEventAt) {
      const diffDays = (Date.now() - new Date(lastEventAt).getTime()) / (1000 * 60 * 60 * 24);
      const freshnessVal = diffDays < 7 ? 1 : diffDays <= 30 ? 1 - ((diffDays - 7) / 23) : 0;
      signals.push({ name: 'freshness', value: freshnessVal, weight: 0.1, source: srcC, observed_at: nowIso });
    } else missingAgent.push('freshness');

    const sumW = signals.reduce((acc, s) => acc + s.weight, 0);
    const sumVW = signals.reduce((acc, s) => {
      const value = s.name === 'agent_error_rate' ? 1 - s.value : s.value;
      return acc + (value * s.weight);
    }, 0);
    const score = sumW > 0 ? Math.round((100 * sumVW / sumW) * 100) / 100 : 0;

    capabilities.push({
      id: `agent-${agentName}`,
      kind: 'agent',
      title: agent.purpose || agentName,
      score,
      rank: 0,
      priority: 'low',
      signals,
      missing_signals: missingAgent,
      agents: [agentName],
      improve_with: []
    });
  }

  // Procesar capacidades de sistema desde seed o calculadas
  for (const seedCap of seedCapabilities) {
    const signals = [];
    const missing_signals = [];

    if (seedCap.id === 'system:wiring' && wiringData) {
      const summary = wiringData.summary || {};
      const routes = summary.express_routes || 1;
      const uncalledAny = summary.express_routes_uncalled_anywhere || 0;
      const uncalledFe = summary.express_routes_uncalled_by_frontend || 0;
      const orphans = summary.rust_orphan_items_total || 0;

      const routesCalledPct = 1 - (uncalledAny / routes);
      const frontendCoveragePct = 1 - (uncalledFe / routes);
      const rustOrphanHealth = 1 / (1 + (orphans / 5000));

      signals.push(
        { name: 'routes_called_pct', value: Math.max(0, routesCalledPct), weight: 0.4, source: wiringPath, observed_at: nowIso },
        { name: 'frontend_coverage_pct', value: Math.max(0, frontendCoveragePct), weight: 0.4, source: wiringPath, observed_at: nowIso },
        { name: 'rust_orphan_health', value: Math.max(0, rustOrphanHealth), weight: 0.2, source: wiringPath, observed_at: nowIso }
      );
    } else if (seedCap.id === 'system:env-hygiene' && wiringData) {
      const summary = wiringData.summary || {};
      const missingEnv = summary.env_vars_missing || 0;
      const defaultOnly = summary.env_vars_default_only || 0;
      const maxVal = Math.max(missingEnv + defaultOnly, 1);

      const declaredPct = 1 - (missingEnv / maxVal);
      const defaultOnlyPenalty = 1 - Math.min(defaultOnly / 300, 1);

      signals.push(
        { name: 'declared_pct', value: Math.max(0, declaredPct), weight: 0.6, source: wiringPath, observed_at: nowIso },
        { name: 'default_only_penalty', value: Math.max(0, defaultOnlyPenalty), weight: 0.4, source: wiringPath, observed_at: nowIso }
      );
    } else if (seedCap.id === 'system:docs-freshness' && docFreshnessData) {
      const docs = docFreshnessData.docs || [];
      const total = docs.length || 1;
      const stale = docs.filter(d => d.stale).length;
      const freshPct = 1 - (stale / total);

      signals.push(
        { name: 'fresh_pct', value: Math.max(0, freshPct), weight: 1.0, source: docFreshnessPath, observed_at: nowIso }
      );
    } else if (seedCap.id === 'system:agent-fleet') {
      const agentsExecutedPct = agentsList.length > 0 ? agentsList.filter(a => (a.stats?.executions || 0) > 0).length / agentsList.length : 0;
      signals.push(
        { name: 'sidecars_up_pct', value: sidecarsUpPct, weight: 0.6, source: 'health-check', observed_at: nowIso },
        { name: 'agents_executed_pct', value: agentsExecutedPct, weight: 0.4, source: 'subagents/contracts', observed_at: nowIso }
      );
    } else if (seedCap.id === 'system:improvement-engine' && improvementData) {
      const patterns = improvementData.patterns || {};
      const patternValues = Object.values(patterns);
      let totalHealth = 0;
      if (patternValues.length > 0) {
        const sumHealth = patternValues.reduce((acc, p) => {
          const impl = p.implemented || 0;
          const failed = p.failed || 0;
          const rej = p.rejected || 0;
          return acc + (impl / (impl + failed + rej + 1));
        }, 0);
        totalHealth = sumHealth / patternValues.length;
      }
      signals.push(
        { name: 'pattern_health', value: Math.max(0, totalHealth), weight: 0.7, source: 'reports/improvement-pattern-stats.json', observed_at: nowIso },
        { name: 'outcome_coverage', value: patternValues.length > 0 ? 1 : 0, weight: 0.3, source: 'reports/improvement-pattern-stats.json', observed_at: nowIso }
      );
    } else {
      missing_signals.push('all_signals');
    }

    const sumW = signals.reduce((acc, s) => acc + s.weight, 0);
    const sumVW = signals.reduce((acc, s) => acc + (s.value * s.weight), 0);
    const score = sumW > 0 ? Math.round((100 * sumVW / sumW) * 100) / 100 : 0;

    capabilities.push({
      id: seedCap.id,
      kind: 'system',
      title: seedCap.title || seedCap.name || seedCap.id,
      score,
      rank: 0,
      priority: 'low',
      signals,
      missing_signals,
      agents: [],
      ...(seedCap.id === 'system:agent-fleet'
        ? {
            agent_stats_available: agentExecutionCoverage.available,
            agents_without_stats: agentExecutionCoverage.agents_without_stats,
            agents_with_zero_executions: agentExecutionCoverage.agents_with_zero_executions,
          }
        : {}),
      improve_with: seedCap.improve_with || {}
    });
  }

  // Ordenar por score ascendente para asignar ranking (score asc -> rank 1..N)
  capabilities.sort((a, b) => a.score - b.score);
  capabilities.forEach((cap, idx) => {
    cap.rank = idx + 1;
    if (cap.score < 40) cap.priority = 'high';
    else if (cap.score < 70) cap.priority = 'medium';
    else cap.priority = 'low';
  });

  // Leaderboard de agentes (ranking por éxito, latencia, costo)
  const agentCapabilities = capabilities.filter(c => c.kind === 'agent');
  const leaderboard = agentCapabilities.map(c => {
    const p95Ms = c.signals.find(s => s.name === 'p95_ms')?.value || 0;
    const executions = c.signals.find(s => s.name === 'executions')?.value || 0;
    const successRate = c.signals.find(s => s.name === 'success_rate')?.value || 0;
    const capacityPct = c.signals.find(s => s.name === 'capacity_pct')?.value || 0;
    const agentErrorRate = c.signals.find(s => s.name === 'agent_error_rate')?.value ?? null;
    const callerHealth = c.signals.find(s => s.name === 'caller_health')?.value ?? null;

    const latencyScore = p95Ms > 0 ? Math.max(0, 1 - (p95Ms / 10000)) : 0.5;
    const leaderboardScore = scoreAgentLeaderboard({ agentErrorRate, capacityPct, latencyScore });

    return {
      id: c.id,
      score: c.score,
      leaderboardScore,
      successRate: Math.round(successRate * 100) / 100,
      agentErrorRate: agentErrorRate === null ? null : Math.round(agentErrorRate * 100) / 100,
      callerHealth: callerHealth === null ? null : Math.round(callerHealth * 100) / 100,
      capacityPct: Math.round(capacityPct * 100) / 100,
      p95Ms: Math.round(p95Ms),
      executions: Math.round(executions * 100) / 100,
      rank: 0
    };
  }).sort((a, b) => b.leaderboardScore - a.leaderboardScore);

  leaderboard.forEach((a, idx) => a.rank = idx + 1);

  const finalLedgerData = {
    schema: 'capability-ledger/v1',
    generated_at: nowIso,
    sources: sourcesUsed,
    capabilities,
    leaderboard
  };

  // Markdown: capability-ledger-latest.md (top 10 peores + leaderboard + histograma)
  const md = [
    '# Capability Ledger', '',
    `Generado: ${nowIso} — ${capabilities.length} capabilities`, '',
    '## Top 10 Peores (prioridad alta)', '',
    '| rank | id | kind | score | priority |',
    '|---|---|---|---|---|',
  ];
  for (const c of capabilities.slice(0, 10)) {
    md.push(`| ${c.rank} | ${c.id} | ${c.kind} | ${c.score} | ${c.priority} |`);
  }

  md.push('', '## Leaderboard de Agentes (top 10)', '',
    '| rank | agente | score general | score leaderboard | éxito ajustado | error agente | salud caller | capacidad | P95 (ms) | ejecuciones |',
    '|---|---|---|---|---|---|---|---|---|---|',
  );
  for (const a of leaderboard.slice(0, 10)) {
    md.push(`| ${a.rank} | ${a.id.replace('agent-', '')} | ${a.score} | ${a.leaderboardScore} | ${a.successRate} | ${a.agentErrorRate ?? 'n/a'} | ${a.callerHealth ?? 'n/a'} | ${a.capacityPct} | ${a.p95Ms} | ${a.executions} |`);
  }
  const agentFleet = capabilities.find(c => c.id === 'system:agent-fleet');
  if (agentFleet) {
    md.push(
      '',
      '## Cobertura de ejecución de agentes',
      '',
      `Stats de contracts disponibles: ${agentFleet.agent_stats_available ? 'sí' : 'no'}.`,
      `Agentes sin campo executions: ${(agentFleet.agents_without_stats || []).join(', ') || 'ninguno'}.`,
      `Agentes con cero ejecuciones: ${(agentFleet.agents_with_zero_executions || []).join(', ') || 'ninguno'}.`,
    );
  }

  const hist = {};
  for (const c of capabilities) {
    const b = c.score < 40 ? '<40' : c.score < 70 ? '40-70' : '>=70';
    hist[b] = (hist[b] || 0) + 1;
  }
  md.push('', '## Histograma de scores', '', '```json', JSON.stringify(hist, null, 2), '```', '');
  await withNervioWrite({
    task: `capability-ledger-${nowIso.replace(/[:.]/g, '-')}`,
    paths: ['reports/capability-ledger.json', 'reports/capability-ledger-latest.md'],
    note: 'Persistir ledger y ranking de capabilities',
    write: async () => {
      await fs.mkdir('reports', { recursive: true });
      await fs.writeFile('reports/capability-ledger.json', JSON.stringify(finalLedgerData, null, 2), 'utf8');
      await fs.writeFile('reports/capability-ledger-latest.md', md.join('\n'), 'utf8');
    },
  });

  if (!quiet) console.log(`ledger: ${capabilities.length} capabilities → reports/capability-ledger.json`);
  return finalLedgerData;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  generateCapabilityLedger(process.argv.includes('--quiet'))
    .then(() => process.exit(0))
    .catch((e) => { console.error('ledger error:', e); process.exit(1); });
}