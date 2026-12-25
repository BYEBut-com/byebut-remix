# Triage de docs — 2026-12-24

Generado por auditoría de referencias (script .harness/doc-audit3.mjs → doc-audit-refs-strict.json). Corpus de influencia: AGENTS.md, .agents/{rules,skills,instructions,missions,tasks,forge-specs}, .harness/{placa-madre,strategy,steering}, scripts/, server/, landing-next/, rust-*/, device-agent/, supabase/, docs/{STATE,PENDIENTES,SOURCE_OF_TRUTH}.

## Resultado

- Total docs relevados: 1210 (+38 .md sueltos en .agents/ raíz → movidos a .agents/reports/campaigns-2026-11/)
- Referenciados fuertes (doctrina/código/scripts): 152
- Referenciados débiles (solo otros docs/STATE): 249
- Huérfanos reales (0 referencias): 554
- Ya archivados previos: 255

## Archivados en esta pasada: 326

- 326 docs → docs/archive/2026-12/ (manifest: .harness/docs-archive-manifest-2026-12-24.json)
- Criterio: huérfanos con fecha en el nombre, u huérfanos sin fecha que describen infra retirada (Ollama/byebut-mistral/:11434, Vite :3000/:3001, Railway). Excluidos: docs/{ales,legal,security,adr,decisions}/, docs/canonical.md, docs/ENVIRONMENT_CONTRACT.md.
- Cada archivo movido lleva header ARCHIVED 2026-12-24.

## Para revisión humana (201 docs sin fecha, huérfanos, sin markers de infra retirada)

Lista completa: .harness/docs-archive-plan.json → review[]. Son en su mayoría specs/gobierno sin dueño; no se movieron por las dudas.

## Fuertes pero potencialmente stale (mtime <2026-11-15 o fecha vieja): 19

- docs/api/ROUTES.md (mtime 2026-10-06) ← scripts/utils/docs-generator.ts
- docs/api/SERVICES.md (mtime 2026-10-06) ← scripts/utils/docs-generator.ts
- docs/architecture/OVERVIEW.md (mtime 2026-10-06) ← scripts/utils/docs-generator.ts
- docs/ROADMAP_BLOCKCHAIN_2026-10-14.md (mtime 2026-10-14, fecha-nombre 2026-10-14) ← 
- docs/TECHNICAL_DEBT.md (mtime 2026-10-21) ← AGENTS.md
- docs/TECH_RADAR.md (mtime 2026-10-21) ← AGENTS.md
- docs/BLOCKCHAIN_ACCELERATION_STRATEGY_2026-10-16.md (mtime 2026-10-29, fecha-nombre 2026-10-16) ← 
- docs/DEPLOY.md (mtime 2026-10-29) ← .harness/trace/COMMIT_MESSAGE.txt, .harness/trace/STATUS.md, scripts/smoke-test-storage-modes.ps1
- docs/HETZNER_COOLIFY_MIGRATION.md (mtime 2026-10-29) ← scripts/setup-hetzner-coolify.ps1, scripts/setup-hetzner-coolify.sh
- docs/QUICK_START.md (mtime 2026-10-29) ← scripts/diagnose-railway-setup.ps1
- docs/railway/RAILWAY_PHASE1_DEPLOY_STEPS.md (mtime 2026-10-29) ← scripts/smoke-test-railway-prod.ps1, scripts/smoke-test-railway-prod.sh
- docs/RUST_MODULE_OWNERSHIP.md (mtime 2026-11-06) ← scripts/eval_llm_rag.mjs
- docs/UDLP_PATENT_DISCLOSURE_2026-11-06.md (mtime 2026-11-06, fecha-nombre 2026-11-06) ← 
- docs/GENERATED_AGENTS_MD.md (mtime 2026-11-08) ← scripts/verify_fase2.ps1
- docs/PLAN_SISTEMA_MARKETING_AUTONOMO_2026-11-08.md (mtime 2026-11-08, fecha-nombre 2026-11-08) ← .harness/strategy/portfolio.json
- docs/TROUBLESHOOTING.md (mtime 2026-11-08) ← scripts/deployment/staging-deploy.sh, scripts/verify_fase2.ps1
- docs/FACTCHECK_BENCHMARK.md (mtime 2026-11-14) ← scripts/autonomy_scorecard.py, scripts/benchmark_factcheck.py
- docs/GITHUB_SECRETS_MANUAL_SETUP.md (mtime 2026-11-14) ← scripts/setup/generate-github-secrets-guide.sh
- docs/DEPLOYMENT-GUIDE-2026-08-31.md (mtime 2026-12-08, fecha-nombre 2026-08-31) ← .harness/trace/COMMIT_MESSAGE.txt, .harness/trace/STATUS.md, scripts/smoke-test-storage-modes.ps1
