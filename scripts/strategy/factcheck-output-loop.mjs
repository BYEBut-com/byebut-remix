#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const AUDIT = '.agents/data/agent_audit.jsonl';
const OUT = 'reports/factcheck-output-loop.json';
if (!existsSync(AUDIT)) throw new Error(`Missing ${AUDIT}`);

const rows = readFileSync(AUDIT, 'utf8').split(/\r?\n/).flatMap((line) => {
  if (!line.trim()) return [];
  try { return [JSON.parse(line)]; } catch { return []; }
});
const candidates = rows.filter((row) =>
  row.kind === 'agent_execute'
  && row.success
  && ['CodeGenerationAgent', 'PlanningAgent', 'WorkspaceWriterAgent', 'PredictionsAgent'].includes(row.agent)
);
const report = {
  generated_at: new Date().toISOString(),
  audit_rows: rows.length,
  post_generation_candidates: candidates.length,
  status: 'instrumented',
  caveat: 'El verificador universal requiere enviar el resultado de cada agente a DocsVerifierAgent; este loop registra cobertura sin afirmar veredictos no medidos.',
};
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log(OUT);
