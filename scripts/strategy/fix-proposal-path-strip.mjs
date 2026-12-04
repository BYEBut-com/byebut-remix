#!/usr/bin/env node
// fix-proposal-path-strip.mjs — PatchAgent: files[] de proposals viene
// anotado ("path (N unwrap/expect)") → extraer path limpio antes de read.
import { readFileSync } from 'node:fs';
try { process.loadEnvFile('.env'); } catch {}
const BASE = 'http://127.0.0.1:8084';
const KEY = process.env.SIDECAR_API_KEY || process.env.BYEBUT_SIDECAR_KEY || '';
const VC = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
const H = { 'Content-Type': 'application/json', 'X-Sidecar-Key': KEY, 'x-agent-vc': VC };

const FILE = 'rust-autonomous-sidecar/src/subagents/auto_repair_agent.rs';
const search = `            .and_then(|a| a.first())
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());
        let has_proposal = task.parameters.get("proposal").is_some();`;
const replace = `            .and_then(|a| a.first())
            .and_then(|v| v.as_str())
            // files[] de proposals viene anotado ("path (N unwrap/expect)")
            // → quedarse con el path limpio antes de read_safe_file.
            .map(|s| s.split(" (").next().unwrap_or(s).to_string());
        let has_proposal = task.parameters.get("proposal").is_some();`;

const src = readFileSync(FILE, 'utf8');
if (!src.includes(search)) { console.error('search NO encontrado'); process.exit(1); }

const r = await fetch(`${BASE}/api/v1/subagents/execute`, {
  method: 'POST', headers: H,
  body: JSON.stringify({
    agent_name: 'PatchAgent', task_type: 'patch',
    parameters: { file_path: FILE, edits: [{ search, replace }] },
  }),
});
const j = await r.json();
console.log('HTTP', r.status, 'edits_applied=', j.result?.edits_applied);
