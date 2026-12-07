#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const AUDIT = path.join(ROOT, '.agents', 'data', 'agent_audit.jsonl');
const OUT = path.join(ROOT, '.agents', 'data', 'knowledge-harvest.json');
const IMPROVEMENT_DIR = path.join(ROOT, 'reports');
const UPTIME_DIR = path.join(ROOT, 'reports');

const nodes = new Map();
const edges = [];
const patterns = {
  improvement_proposals: [],
  semantic_review_wiring: [],
  envmesh_drift: [],
  uptime_patterns: [],
};

if (existsSync(AUDIT)) {
  for (const line of readFileSync(AUDIT, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    if (!row || typeof row.agent !== 'string') continue;
    const kind = row.success ? 'success' : 'failure';
    const failureKind = row.failure_kind || 'unclassified';
    const nodeKey = `${row.agent}:${kind}:${kind === 'failure' ? failureKind : 'ok'}`;
    nodes.set(nodeKey, {
      id: nodeKey,
      agent: row.agent,
      kind,
      failure_kind: kind === 'failure' ? failureKind : null,
      count: (nodes.get(nodeKey)?.count || 0) + 1,
    });
    edges.push({
      from: row.agent,
      to: nodeKey,
      kind,
      task_type: typeof row.task_type === 'string' ? row.task_type : null,
    });

    // Extraer patrones específicos de loops
    if (row.agent === 'ImprovementDiscoveryAgent' && row.output) {
      patterns.improvement_proposals.push({
        task_id: row.task_id,
        timestamp: row.timestamp,
        proposal_count: Array.isArray(row.output.proposals) ? row.output.proposals.length : 0,
        pattern: row.output.pattern || 'unknown',
      });
    }
    if (row.agent === 'SemanticReviewAgent' && row.output) {
      patterns.semantic_review_wiring.push({
        task_id: row.task_id,
        timestamp: row.timestamp,
        wire_type: row.output.wire_type || 'unknown',
        status: row.output.status || 'unknown',
      });
    }
    if (row.agent === 'EnvMeshAgent' && row.output) {
      patterns.envmesh_drift.push({
        task_id: row.task_id,
        timestamp: row.timestamp,
        drift_score: row.output.drift_score || 0,
        env_vars_changed: row.output.env_vars_changed || 0,
      });
    }
    if (row.agent === 'UptimeSentry' && row.output) {
      patterns.uptime_patterns.push({
        task_id: row.task_id,
        timestamp: row.timestamp,
        service: row.output.service || 'unknown',
        status: row.output.status || 'unknown',
        downtime_ms: row.output.downtime_ms || 0,
      });
    }
  }
}

// Leer patrones de improvement reports
if (existsSync(IMPROVEMENT_DIR)) {
  const files = readFileSync(IMPROVEMENT_DIR, 'utf8').split(/\r?\n/);
  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    try {
      const report = JSON.parse(readFileSync(path.join(IMPROVEMENT_DIR, file), 'utf8'));
      if (report.patterns) {
        patterns.improvement_proposals.push(...report.patterns);
      }
    } catch {}
  }
}

const report = {
  generated_at: new Date().toISOString(),
  source: '.agents/data/agent_audit.jsonl',
  nodes: [...nodes.values()],
  edges: edges.slice(-5000),
  patterns: {
    improvement_proposals: patterns.improvement_proposals.slice(-1000),
    semantic_review_wiring: patterns.semantic_review_wiring.slice(-500),
    envmesh_drift: patterns.envmesh_drift.slice(-500),
    uptime_patterns: patterns.uptime_patterns.slice(-500),
  },
};
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log(OUT);
