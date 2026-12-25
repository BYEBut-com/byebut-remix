import fs from 'node:fs';

const Q = '.agents/training/quarantine/canonical_stale_2026-12-24.jsonl';
const stale = {
  '.agents/training/canonical/codebase/codebase_facts.jsonl': ['codebase_001','codebase_002','codebase_004','codebase_005','codebase_006','codebase_008','codebase_010','codebase_011','codebase_012','codebase_014','codebase_016'],
  '.agents/training/canonical/codebase/capability_inventory_2026_11.jsonl': ['capinv_007','capinv_014','capinv_017','capinv_018'],
  '.agents/training/canonical/operations/sidecar_runtime_map.jsonl': ['opsmap_001','opsmap_003','opsmap_010'],
  '.agents/training/canonical/operations/agent_operations.jsonl': ['ops_018','ops_022'],
};

const rec = (task_id, domain, query, answer) => JSON.stringify({
  task_id, domain,
  input: { query, context: {} },
  expected_output: { answer }
});

const additions = {
  '.agents/training/canonical/codebase/codebase_facts.jsonl': [
    rec('codebase_020','repo:ports','¿Qué puerto usa cada servicio ByeBut?',
      'Mapa vigente (docs/STATE.md §"Sidecars y puertos" + session:check 2026-12-24): landing-next Next.js :3100, Express server/ :3102, rust-sidecar monolito :8080 (Blockchain L1 + UDLP + nervio), rust-media-sidecar :8083 (fusion engines, asset postprocess), rust-autonomous-sidecar :8084/:9084 blue-green (subagents orchestrator, ~80 agentes), rust-prediction-sidecar :8087 (predictions/factcheck/research/battery), rust-game-dev-sidecar :8090, rust-sidecar-core :8091, rust-llm-sidecar :8092 ("ByeBut Engine" — inferencia con providers remotos, NO Ollama local), ws-server :8085, dev-core-gateway :4040 interno + :4042 edge público, rust-tech-lead-sidecar :8094, rust-superarita-sidecar :8096, deploy-server :4041 loopback. OJO: puertos pm2 pueden leerse de ecosystem.config.cjs; el slot activo de autonomous se lee de .local-runtime/subagent-active.json.'),
    rec('codebase_021','repo:workspace','¿Cuáles son los members del workspace Cargo raíz?',
      'Cargo.toml raíz members (exclude=[]): rust-shared-modules, rust-intelligent-cache, ai_predictor, generated_apps/landing_generator/backend, rust-sidecar-core, rust-media-sidecar, rust-autonomous-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar, rust-dev-core-gateway, rust-sidecar (monolito, vuelve a compilar), rust-patent-forge, rust-llm-sidecar, rust-tech-lead-sidecar, rust-math-engine, rust-sim-engine, rust-superarita-sidecar, byebut-lab. Verificar siempre contra Cargo.toml — la lista crece.'),
    rec('codebase_022','repo:llm','¿Cómo se hace inferencia LLM en ByeBut?',
      'rust-llm-sidecar :8092 ("ByeBut Engine") — protocolo compatible Ollama/OpenAI sobre providers REMOTOS gratuitos: Groq openai/gpt-oss-120b, Gemini gemini-3.6-flash/flash-lite, embeddings gemini-embedding-001, cache semántico. Env canonical BYEBUT_LLM_*/BYEBUT_EMBED_URL. El stack viejo Ollama local/byebut-mistral/:11434 está RETIRADO — cualquier doc o record que lo mencione como vigente es stale (ver docs/LLM_ROUTING.md).'),
    rec('codebase_023','repo:deploy','¿Cómo se despliega ByeBut?',
      'Deploy propio self-hosted (docs/BYEBUT_DEPLOY.md, 2026-12-24): scripts/deploy/orchestrator.mjs hace fetch→pull --ff-only→rebuild blue-green de sidecars / reload byebut-api / next build+reload landing, con health-gate y ledger .local-runtime/deploy-ledger.jsonl. Control plane loopback :4041 (scripts/deploy/deploy-server.mjs, pm2 byebut-deploy) con webhook GitHub HMAC opcional y poller. Cloudflare Tunnel byebut-prod: api.byebut.com→:3102/:4042 edge, ws.byebut.com→:8085. Vercel solo para landing-next estático. Railway DESCARTADO.'),
    rec('codebase_024','repo:agents','¿Cuántos agentes tiene el swarm y dónde está el registry?',
      'Registry canónico: docs/SUBAGENT_REGISTRY.md + docs/AGENT_CONTRACTS.md + docs/AGENT_ROLES.md (figuras mitológicas). Conteo real: GET http://127.0.0.1:<slot>/api/v1/autonomous/agents con header x-sidecar-key (SIDECAR_API_KEY) — ~80 agentes al 2026-12-24 (incluye DocFreshnessAgent, DocsVerifierAgent, DocumentationAgent, RepoInspectorAgent, DebtTrackerAgent=DIANA/Sísifo). Slot activo: .local-runtime/subagent-active.json.'),
  ],
  '.agents/training/canonical/codebase/capability_inventory_2026_11.jsonl': [
    rec('capinv_020','repo:inventory','¿Cuál es el estado de capability inventory post-2026-12?',
      'Este archivo es snapshot 2026-11; para estado vigente usar docs/STATE.md + npm run session:check + .harness/facts.json (regenerar con npm run docs:gen). Records stale movidos a .agents/training/quarantine/canonical_stale_2026-12-24.jsonl el 2026-12-25 (conflicto :8080 ya resuelto — core vive en :8091; pipeline Ollama/byebut-mistral retirado; members Cargo actualizados).'),
  ],
  '.agents/training/canonical/operations/sidecar_runtime_map.jsonl': [
    rec('opsmap_015','ops:ports','¿Qué puerto usa cada servicio ByeBut y quién consume cada uno?',
      'Ver docs/STATE.md §"Sidecars y puertos": landing :3100, Express :3102, monolito rust-sidecar :8080, media :8083, autonomous :8084/:9084 blue-green, prediction :8087, game-dev :8090, core :8091, llm :8092, ws :8085, gateway :4040(+edge :4042), tech-lead :8094, superarita :8096. Consumo: frontend→gateway :4040→Express :3102→sidecars; Express proxea a sidecars con x-sidecar-key (SIDECAR_API_KEY).'),
    rec('opsmap_016','ops:autonomous','¿Cómo ejecuto subagentes y missions en rust-autonomous-sidecar?',
      'Slot activo en .local-runtime/subagent-active.json (:9084 al 2026-12-24). Missions versionadas en .agents/missions/*.json se ejecutan con POST /api/v1/subagents/mission/{name} {"background":true} → task_id para polling en /api/v1/subagents/tasks/{id}. Subagentes: POST /api/v1/subagents/execute {agent_name, task_type, parameters}. Auth: header x-sidecar-key. ~80 agentes (GET /api/v1/autonomous/agents). NO usar Ollama/byebut-mistral — LLM es rust-llm-sidecar :8092.'),
  ],
  '.agents/training/canonical/operations/agent_operations.jsonl': [
    rec('ops_026','ops:training','¿Cómo se recarga/actualiza la battery de entrenamiento?',
      'La battery canónica vive en .agents/training/canonical/**/*.jsonl (MANIFEST.md = fuente de conteos). self_generated/ es append-only vía POST /api/v1/battery/record y hooks de agentes; battery_inbox.jsonl es STAGING excluido del RAG; prediction_feedback.jsonl filtra domain selfplay*. Entrenamiento del LLM: rust-llm-sidecar :8092 con providers remotos (NO Ollama/byebut-mistral — retirado). Curación manual: mover records stale a .agents/training/quarantine/ (precedente 2026-12-25).'),
  ],
};

const quarantined = [];
for (const [file, ids] of Object.entries(stale)) {
  const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const keep = [], drop = [];
  for (const l of lines) {
    try { const j = JSON.parse(l); (ids.includes(j.task_id) ? drop : keep).push(l); }
    catch { keep.push(l); }
  }
  quarantined.push(...drop);
  const add = (additions[file] || []).map(a => JSON.parse(a));
  const out = [...keep, ...add.map(a => JSON.stringify(a))].join('\n') + '\n';
  fs.writeFileSync(file, out);
  console.log(file, 'kept', keep.length, 'dropped', drop.length, 'added', add.length);
}
fs.writeFileSync(Q, quarantined.join('\n') + '\n');
console.log('quarantine:', Q, quarantined.length, 'records');

// MANIFEST: agregar línea de curación
const man = '.agents/training/canonical/MANIFEST.md';
let m = fs.readFileSync(man, 'utf8');
if (!m.includes('Last curated')) {
  m = m.replace(/(\*\*Last verified against disk\*\*: [^\n]+)/,
    '$1\n**Last curated**: 2026-12-25 — 20 records stale movidos a `../quarantine/canonical_stale_2026-12-24.jsonl` (Ollama/byebut-mistral, puertos :3000/:3002, conflicto :8080, pipeline viejo) y 8 records vigentes agregados (codebase_020-024, capinv_020, opsmap_015-016, ops_026). Motivo: batería enseñaba infra retirada a todos los agentes vía canonical_rag.');
  fs.writeFileSync(man, m);
  console.log('MANIFEST updated');
}
