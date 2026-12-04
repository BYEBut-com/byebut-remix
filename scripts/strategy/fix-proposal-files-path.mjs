#!/usr/bin/env node
// fix-proposal-files-path.mjs — PatchAgent corrige la ruta del contrato:
// proposals ponen files[] top-level, no dentro de evidence.
import { readFileSync } from 'node:fs';
try { process.loadEnvFile('.env'); } catch {}
const BASE = 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const FILE = 'rust-autonomous-sidecar/src/subagents/auto_repair_agent.rs';
const search = `        let proposal_file = task
            .parameters
            .get("proposal")
            .and_then(|p| p.get("evidence"))
            .and_then(|e| e.get("files"))
            .and_then(|f| f.as_array())
            .and_then(|a| a.first())
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());`;
const replace = `        let proposal_file = task
            .parameters
            .get("proposal")
            .and_then(|p| {
                p.get("files")
                    .or_else(|| p.get("evidence").and_then(|e| e.get("files")))
            })
            .and_then(|f| f.as_array())
            .and_then(|a| a.first())
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());`;

const src = readFileSync(FILE, 'utf8');
if (!src.includes(search)) { console.error('search NO encontrado — ¿ya aplicado?'); process.exit(1); }

const r = await fetch(`${BASE}/api/v1/subagents/execute`, {
  method: 'POST', headers: H,
  body: JSON.stringify({
    agent_name: 'PatchAgent', task_type: 'patch',
    parameters: { file_path: FILE, edits: [{ search, replace }] },
  }),
});
const j = await r.json();
console.log('HTTP', r.status, 'edits_applied=', j.result?.edits_applied, 'bytes=', j.result?.bytes_written);
