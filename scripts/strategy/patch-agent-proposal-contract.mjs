#!/usr/bin/env node
// patch-agent-proposal-contract.mjs — PatchAgent se auto-modifica:
// agrega soporte parameters.proposal (files[0]→file_path, edits/patches
// normalizados a {search,replace}). Delegación total.
import { readFileSync } from 'node:fs';
try { process.loadEnvFile('.env'); } catch {}
const BASE = 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const FILE = 'rust-autonomous-sidecar/src/subagents/patch_agent.rs';
const edits = [
  {
    search: `        let Some(file_path) = task
            .parameters
            .get("file_path")
            .and_then(|v| v.as_str())
        else {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "parameters.file_path (string) requerido".to_string(),
                elapsed(),
            );
        };`,
    replace: `        // parameters.proposal (ImprovementDiscoveryAgent u otros):
        // files[0] (anotado "path (N ...)") → file_path implicito.
        let proposal = task.parameters.get("proposal");
        let proposal_file = proposal
            .and_then(|p| {
                p.get("files")
                    .or_else(|| p.get("evidence").and_then(|e| e.get("files")))
            })
            .and_then(|f| f.as_array())
            .and_then(|a| a.first())
            .and_then(|v| v.as_str())
            .map(|s| s.split(" (").next().unwrap_or(s).to_string());

        let file_path_owned = task
            .parameters
            .get("file_path")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .or(proposal_file);
        let Some(file_path) = file_path_owned.as_deref() else {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "parameters.file_path (string) o proposal.files[0] requerido".to_string(),
                elapsed(),
            );
        };`,
  },
  {
    search: `        let Some(edits) = task.parameters.get("edits").and_then(|v| v.as_array()) else {
            return SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                "parameters.edits (array de {search, replace}) requerido".to_string(),
                elapsed(),
            );
        };`,
    replace: `        // Normaliza edits desde parameters.edits o proposal.edits/proposal.patches.
        // Acepta {search,replace} y {original_content,patched_content}.
        let edits_raw = task
            .parameters
            .get("edits")
            .or_else(|| proposal.and_then(|p| p.get("edits").or_else(|| p.get("patches"))));
        let normalized_edits: Vec<serde_json::Value> = edits_raw
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .map(|e| {
                        if e.get("search").is_some() && e.get("replace").is_some() {
                            e.clone()
                        } else {
                            serde_json::json!({
                                "search": e.get("original_content").or_else(|| e.get("search")),
                                "replace": e.get("patched_content").or_else(|| e.get("replace")),
                            })
                        }
                    })
                    .collect()
            })
            .unwrap_or_default();
        let edits = &normalized_edits;`,
  },
];

const src = readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n'); // normalizar CRLF para el pre-check
for (const [i, e] of edits.entries()) {
  const s = e.search.replace(/\r\n/g, '\n');
  if (!src.includes(s)) { console.error(`edit ${i}: search NO encontrado`); process.exit(1); }
}
console.log('search verificados — PatchAgent se auto-parchea');

const r = await fetch(`${BASE}/api/v1/subagents/execute`, {
  method: 'POST', headers: H,
  body: JSON.stringify({
    agent_name: 'PatchAgent', task_type: 'patch',
    parameters: { file_path: FILE, edits },
  }),
});
const j = await r.json();
console.log('HTTP', r.status, 'edits_applied=', j.result?.edits_applied, 'bytes=', j.result?.bytes_written, 'err=', j.error);
