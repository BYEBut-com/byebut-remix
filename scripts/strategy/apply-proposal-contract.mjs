#!/usr/bin/env node
// apply-proposal-contract.mjs — delega la escritura del contrato proposal→executor
// a PatchAgent (:8084). Yo solo transporto search/replace y monitoreo.
import { readFileSync } from 'node:fs';
try { process.loadEnvFile('.env'); } catch {}
const BASE = 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const FILE = 'rust-autonomous-sidecar/src/subagents/auto_repair_agent.rs';
const edits = [
  {
    search: `        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("scan");`,
    replace: `        // parameters.proposal (ImprovementDiscoveryAgent): {pattern_id,
        // evidence:{files:[...]}} → propone patches sobre evidence.files[0]
        // cuando no hay file_path explícito (loop scan→propose→patch→verify).
        let proposal_file = task
            .parameters
            .get("proposal")
            .and_then(|p| p.get("evidence"))
            .and_then(|e| e.get("files"))
            .and_then(|f| f.as_array())
            .and_then(|a| a.first())
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let has_proposal = task.parameters.get("proposal").is_some();

        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or(if has_proposal { "propose" } else { "scan" });`,
  },
  {
    search: `        let requested_file = task
            .parameters
            .get("file_path")
            .and_then(|v| v.as_str());`,
    replace: `        let requested_file = task
            .parameters
            .get("file_path")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .or(proposal_file);
        let requested_file = requested_file.as_deref();`,
  },
];

// sanity: el search debe existir literal en disco antes de delegar
const src = readFileSync(FILE, 'utf8');
for (const [i, e] of edits.entries()) {
  if (!src.includes(e.search)) { console.error(`edit ${i}: search NO encontrado en disco`); process.exit(1); }
}
console.log('search blocks verificados en disco — delegando a PatchAgent');

const r = await fetch(`${BASE}/api/v1/subagents/execute`, {
  method: 'POST', headers: H,
  body: JSON.stringify({
    agent_name: 'PatchAgent', task_type: 'patch',
    parameters: { file_path: FILE, edits },
  }),
});
const j = await r.json();
console.log('HTTP', r.status);
console.log(JSON.stringify(j).slice(0, 2500));
