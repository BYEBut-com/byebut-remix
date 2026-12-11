# IP Roadmap — ByeBut (2026-12-10)

> Estado consolidado de toda la propiedad intelectual: qué está registrada, qué falta, y el orden de batalla. Los docs `IP_REGISTRATION_*` son **defensive publication + fecha cierta** (trade secret + timestamp + claims draft) — NO patentes presentadas. Filing real: INPI Uruguay (~USD 1.400 invención completa, sin abogado obligatorio) o ANII "Apoyo al Patentamiento" (hasta 80%, tope UYU 540.000 por destino, protección en el exterior).
>
> **REGLA DE ORO**: no publicar el repo ni los docs antes de los filings que valga la pena patentar — la divulgación pública previa destruye la novedad en jurisdicciones estrictas (EPO no tiene grace period).

## 1. Registrado vía PatentForge (sellos Merkle + docs)

### Ola 2026-12-09 (6 invenciones, monorepo completo, novelty ~0.985)

| Invención | Doc | Claims |
|---|---|---|
| Consejo chat (persona+avatar) | `IP_REGISTRATION_API_AGENT_RS_CHAT_INTERFACE_RS_DIALOGUE_GATE_RS__2026-12-09.md` | draft |
| Blue-green deploy + Nervio lease | `IP_REGISTRATION_REBUILD_SIDECAR_MJS_NERVIO_2026-12-09.md` | draft |
| $BYE pagos circuito cerrado | `IP_REGISTRATION_BYETOPUP_MERCADOPAGO_TS_LAYER2WALLET_BYEPRICING__2026-12-09.md` | draft |
| Router LLM UCB1 (:8092) | `IP_REGISTRATION_LLM_OLLAMA_RS_RUST_LLM_SIDECAR_2026-12-09.md` | draft |
| Consulta cruzada agentes | `IP_REGISTRATION_GOAL_PIPELINE_RS_PLANNING_AGENT_RS_PREDICTIONS_R_2026-12-09.md` | draft |
| LiveTranslator | `IP_REGISTRATION_LIVETRANSLATOR_I18NLIVE_2026-12-09.md` | draft |

### Ola 2026-12-10 (9 invenciones — scans enfocados de hoy)

| Invención | Doc | Novelty | Notas |
|---|---|---|---|
| BYEGlyph credencial visual densa | `IP_REGISTRATION_GLYPH_DENSE_VISUAL_CREDENTIAL_2026-12-10.md` | — | Spec `docs/GLYPH_PROTOCOL.md`, ya en producción |
| Vault Merkle+TSA (core de PatentForge) | `IP_REGISTRATION_VAULT_MERKLE_TSA_2026-12-10.md` | 0.982 | 33 archivos, 148 invariantes |
| Nervio ownership/lease/epoch/medulla | `IP_REGISTRATION_NERVIO_OWNERSHIP_LEASE_EPOCH_COMMITMENT_MEDULLA__2026-12-10.md` | 0.985 | 24 archivos, 253 invariantes |
| Identidad soberana (VC+recovery+attestation) | `IP_REGISTRATION_IDENTITY_RECOVERY_WEB_ATTESTATION_VERIFIABLE_2026-12-10.md` | 0.981 | 265 archivos scan, focus identity/recovery/web_attestation |
| AgentCredentials (VC como auth de agentes) | `IP_REGISTRATION_AGENT_VC_CREDENTIAL_POLICY_2026-12-10.md` | 0.977 | 197 archivos, `agent_vc.rs` + policy engine |
| Anclaje L1 + verificación pública | `IP_REGISTRATION_BLOCKCHAIN_L1_ANCHOR_ATTESTATION_VERIFY_2026-12-10.md` | 0.980 | `api/blockchain_l1.rs` + `/verify/[kind]/[ref]` |
| Compass (motor estratégico 6 features) | `IP_REGISTRATION_COMPASS_FORECAST_DUO_PORTFOLIO_2026-12-10.md` | 0.995 | `server/services/compass/` |
| Escuadra (motor de conformidad) | `IP_REGISTRATION_SQUARE_CONFORMITY_FORECAST_2026-12-10.md` | 0.998 | `server/services/square/` |
| Primitivas Alloy cluster | `IP_REGISTRATION_GENERATIONAL_HASH_CHAIN_FENCING_IDEMPOTENCY_FSM__2026-12-10.md` | 0.993 | `rust-shared-modules/src/common/` |

> OJO: existe también `IP_REGISTRATION_IDENTITY_VERIFIABLE_CREDENTIAL_RECOVERY_SHAMIR_Z_2026-12-10.md` del primer scan parcial (1 archivo) — queda como registro redundante temprano, el doc "IDENTITY_RECOVERY_WEB_ATTESTATION" es el completo.

### Base histórica (pre-diciembre)

~40 docs `IP_REGISTRATION_*.md` (octubre-noviembre) + `IP_REGISTRY_INDEX.md` + `IP_REGISTRY_V4.md` (50 tecnologías catalogadas al 2026-11-13). Registro completo: `docs/IP_REGISTRY_INDEX.md` (⚠️ index stale — dice "LAST UPDATED 2026-10-28", no incluye las olas de diciembre; actualizar en próxima sesión de higiene).

## 2. Ola 2 registrada 2026-12-10 (8 docs adicionales)

| Invención | Doc | Calidad del cluster |
|---|---|---|
| Adaptive Memory / Peso Cero | `IP_REGISTRATION_ADAPTIVE_MEMORY_EMBEDDINGS_PESO_CERO_2026-12-10.md` | ⚠️ cluster "consult-distill-json" (3 units) — claims delgadas, re-scan quirúrgico pendiente |
| Agent-forge + pantheon + composites | `IP_REGISTRATION_AGENT_FORGE_AGENT_FORGE_PANTHEON_COMPOSITE_2026-12-10.md` | 🟡 608 units/50 files — amplio pero real |
| Oracle grid (24 oráculos) | `IP_REGISTRATION_ORACLE_GROUND_TRUTH_GHARCHIVE_COINGECKO_NASA_2026-12-10.md` | 🟡 cluster "secs-power-create" — sello cubre los 25 oráculos, claim dominante desviado |
| Dev-outcome stream | `IP_REGISTRATION_DEV_OUTCOME_DEV_OUTCOME_PREDICTIONS_2026-12-10.md` | 🟡 cluster "request-blog-state" — mismo problema de naming |
| Speculative Executor | `IP_REGISTRATION_SPECULATIVEEXECUTOR_SPECULATIVE_2026-12-10.md` | ✅ limpio (24 units/1 file) |
| Threat Mesh | `IP_REGISTRATION_THREATMESH_THREAT_MESH_2026-12-10.md` | ✅ limpio |
| Panic Mode + threatBan | `IP_REGISTRATION_PANICMODE_THREATBAN_2026-12-10.md` | ✅ limpio |
| ACP terminal | `IP_REGISTRATION_ACP_SESSION_NEW_TERMINAL_PERMISSION_2026-12-10.md` | 🔴 muy amplio (189 files) — re-scan con path acotado |

**Descartados por scan vacío/genérico** (no registrar pendejadas): `PACK_MJS` (0 invariantes) y `CURRICULUM` (cluster equivocado) — docs eliminados. `config/packs` es JSON (no ingestable); los Capability Packs quedan cubiertos por el doc de agent-forge.

> **Limitación detectada**: `--focus` filtra la invención pero el título sale del "cluster dominante" de units top — con focuses heterogéneos el nombre del doc puede no reflejar la invención buscada. Mejora pendiente: naming por keywords del focus.

## 2b. Pendiente de registrar (Tier S restante)

| # | Invención | Path foco | Prioridad |
|---|---|---|---|
| 1 | **Custody Scan-Chain logística** | no implementado aún | Diseñar primero |
| 2 | **Pipeline PDF verificable criptográficamente** | `@react-pdf/renderer` + VC + ZKP + hash chain | Diseñar primero |
| 3 | **Blue-green traffic-switch v2** | `rebuild-sidecar.mjs` v2 | Media |
| 4 | Re-scans quirúrgicos: oracle grid, dev-outcome, adaptive memory, ACP | paths más acotados | Media |
| 5 | **Cognitive Mesh v2** | `improvement_discovery_agent.rs` | Media |
| 6 | **Power Governor** | `power.rs` | Media |
| 7 | **Market Data + Tasador UY** | `market_data.rs` | Media |
| 8 | **Auto-remediation daemon** | `auto-remediate.mjs` + ledger | Media |

### Tier A (secundarias)

Cognitive Mesh v2 (`improvement_discovery_agent.rs`), auto-remediation daemon (`auto-remediate.mjs` + ledger), Power Governor (`power.rs`), Market Data + Tasador UY (`market_data.rs`), Duo Engine (verificar solape GOAL_PIPELINE), Workflow Engine declarativo + Policy Engine, uptime auto-healing, SCORBE daemon (`agent-observer/daemon.mjs`), device-agent namespace, goal pipeline hardening.

### Tier B (trade secret si sobra tiempo)

FTS5 canonical index, DedupIndex, JSONL→SQLite compactor, Capability Ledger/Loop, Studio modo determinista, cancel endpoint con Abort, agro yield ensemble, canonical delta consumer, CBAM calculator.

## 3. Mejoras obligatorias detectadas (no son IP, son deuda que bloquea valor)

1. **`docs/IP_REGISTRY_INDEX.md` desactualizado** — no refleja las 9+6 registraciones de diciembre. Regenerar índice maestro.
2. ~~**Jurisdicción**~~ ✅ RESUELTO 2026-12-10: `--jurisdiction` ahora acepta `uspto|epo|inpi|pct` (CLI + `serve` API). 48/48 tests verdes post-cambio.
3. **`--llm` nunca probado end-to-end** con Ollama real (los scans de hoy fueron `--offline`). Probar un scan con `--llm` para verificar el polish path.
4. **TSA nunca ejercitado** — `--tsa-url` sin test real contra un TSA público (freetsa.org).
5. **`corpus-fetch` sin corpus real en repo** — el seed embebido es chico; un corpus Google Patents real mejoraría el novelty delta.
6. **Logística/Custody domain**: no existe `shipments`/`custody_events`/`scan_events` — es la vertical de producto más prometedora y hoy es CRUD genérico.

## 4. Opciones de innovación / producto (mercado)

| Opción | Qué es | Estado |
|---|---|---|
| **Custody Scan-Chain** | Capa de eventos de escaneo/traspaso de custodia para correos/couriers (el loop del Correo Uruguayo como servicio licenciado) | Diseño conceptual, sin código |
| **PDF verificable criptográficamente** | Todo PDF documental (carta de porte, pólizas, escrituras, balances) con hash anclado L1 + QR de verificación pública | Piezas sueltas existen (VC, ZKP, L1 anchor, @react-pdf) — falta el pipeline integrado |
| **Certificación documental multi-vertical** | seguros, inmobiliaria, escribanía, contaduría, arquitectura, salud, educación | Misma infra, nuevos verticales |
| **BYEGlyph como credencial universal** | ya en producción, monetización analizada en `docs/GLYPH_MONETIZATION_ANALYSIS.md` | Live |
| **Market reports con claims certificados** (F1/F2) | informe de mercado donde cada claim es un attestation glyph | F1 live, F2 parcial |

**Mercados** (research 2025-26): supply chain visibility ~$3.8B→$10.6B (2034); document verification ~$4.2-5B→$9-11.5B (CAGR 14-19%); document authentication ~$7.4B→$22.6B. Nadie combina custodia-por-escaneo + PDF verificable + ZKP + CO2 auto + cobro por uso + local-first.

## 5. Decisiones pendientes del usuario

- [ ] Filing real: ¿INPI directo (~USD 1.400) para top 3-5, o esperar validación de mercado con provisional?
- [ ] ANII "Apoyo al Patentamiento": postulación permanente, requiere empresa con I+D + al día DGI/BPS — ¿aplica ByeBut Foundation/empresa formal?
- [ ] ¿Publicar repo o mantener privado hasta filings? (divulgación = pierde novedad en EPO)
- [ ] Orden de scans restantes (sección 2) — priorizar los 4 "Alta"
- [ ] ¿Construir dominio logística/custodia como próximo producto?
