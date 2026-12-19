# ARITA — Spec del primer "robot" software-nativo de ByeBut

> ✅ Spec v1 (2026-12-19). Análisis de origen: `docs/ARITA_ROBOTICS_2026-12-19.md`.
> Decisiones del humano: **software + hardware real** · scoreboard en
> **dashboard interno** · implementación por fases (todo el plan).

## 1. Qué es Arita

Arita es el agente orquestador del ecosistema ByeBut: el "cuerpo" son los
sidecars Rust + el swarm de 74 agentes, el "sistema nervioso" es Nervio
(medulla/commitments/handoffs), el "cronómetro" es `scripts/arita-bench.mjs`
y el "rostro" (fase tardía) es el avatar/landing.

**Tesis**: los robots humanoides chinos presumen métricas auto-reportadas;
Arita solo publica números medidos por un harness contra endpoints vivos.
Su ventaja no es velocidad bruta — es **verificabilidad**: track record
público (bin_grade), grounding duro (fact-checker + canonical RAG), safety
interlocks y azar auditable.

## 2. Principios (invariantes)

1. **Nada se reporta sin medición**: toda capacidad de Arita tiene un número
   en `docs/ARITA_SCOREBOARD.md` generado por `npm run arita:bench`.
2. **Health-gate antes de cada step**: si una dependencia cae mid-pipeline,
   el step aborta `degraded` — Arita no sigue "peleando sin cabeza".
3. **Grounding obligatorio**: toda salida factual pasa por fact-checker /
   canonical RAG (el equivalente al presentador Xinhua, pero por middleware
   y no por política editorial).
4. **Presupuesto declarado**: cada acción declara latencia/costo esperado vs
   real; el desvío se registra.
5. **Azar certificado**: decisiones estocásticas usan entropy beacon externa
   + commit-reveal (fase 4) — impredecible incluso para nosotros.

## 3. Arquitectura

```text
ARITA (orquestador)
├── perceive   → prediction-sidecar :8087 (viability/forecast), compass :8085
├── think      → goal pipeline :8084 (execute/duo/workflow), canonical RAG
├── verify     → fact-checker, three-lenses, bin_grade track record
├── nerve      → Nervio medulla (commitments, handoffs, event_chain)
├── body       → devices_unified (device_type robot/wearable), device-agent
├── reflexes   → 5 Superpoderes Rust (NLP local, crypto, rules, CO2, sentry)
├── metronome  → scripts/arita-bench.mjs → docs/ARITA_SCOREBOARD.md
└── face       → (fase tardía) avatar/voice via stt-server + llm-sidecar
```

## 4. Métricas (scoreboard — dashboard interno `/admin/internal/arita`)

| Suite | Qué mide | Baseline 2026-12-19 |
|---|---|---|
| reflejos | latencia /health×10 sidecars, p50/p95 | p95 máx 10ms |
| cerebro | smoke 74 agentes, wall_ms, agent p50/p95 | 74/74 ok, agent p95 4411ms |
| enjambre | event bus :8084 (executions, success_rate) | ver scoreboard.json |
| web | Express + landing HTTP latency | express p95 ~13ms |
| datos | TCP RTT Postgres/Redis | ~2-5ms |

Histórico inmutable: `.agents/data/arita/bench-*.json`.
Endpoint de lectura para el dashboard: `GET /api/v1/arita/scoreboard`
(server/routes/arita.ts — lee `.agents/data/arita/scoreboard.json`).

## 5. Fases

| Fase | Estado | Entregable |
|---|---|---|
| 0 — Cronómetro | ✅ | `scripts/arita-bench.mjs` + `docs/ARITA_SCOREBOARD.md` + npm `arita:bench`. Baseline: 10/10 sidecars, agent p95 4411ms, sweep skew 2ms |
| 1 — Core software | ✅ | `server/routes/arita.ts` montado en `/api/v1/arita`: status, scoreboard, runs (budget-vs-real), bench async, goal con health-gate + VC. Verificado live: goal `code_health` 180ms ok |
| 2 — Coordinación | ✅ | Suite `sweep` en el bench (skew_ms, baseline 2ms) + **tick swarm con ack en nervio**: `swarm_tick.rs` (`Custom("swarm:tick"/"swarm:ack")` en events.jsonl hash-chained), `nervio swarm tick|ack|status` reporta skew por agente + missing. Test verde, verificado live |
| 3 — Embodiment | ✅ | migration `20261219000002` (**local + remoto aplicados**), `DeviceTypeEnum+'robot'`, commands endpoints + **ack Ed25519** (obligatorio si device registró `metadata.public_key`; canonical igual que childDevices + nonce replay-protection). Drift documentado: `device_telemetry` remoto ≠ tabla de series → `device_telemetry_samples` (mig 000003). Tests 9/9 |
| 4 — Azar certificado | ✅ | `entropyBeacon.ts` (NIST) + endpoints + **`entropyInt(bound)`** (cache 55s, fallback CSPRNG declarado) + **`POST /goal` acepta `entropy_commit`** → commitment_id en run log (verificado live). Duo/mutación quedan deterministas a propósito: entropy solo para decisiones impredecibles+auditables |
| 5 — Hardware | ✅ (skeleton) | `firmware/arita-bridge/` (platformio ESP32-S3): telemetría robot, poll/ack de comandos, reflexes locales (emergency_stop, thermal cutoff, actuator watchdog, fail-safe boot disabled) |
| 6 — Dashboard | ✅ | `landing-next/src/app/admin/internal/arita/page.tsx` + entrada en InternalNav. Panel: sidecars, scoreboard, sweep skew, runs, entropy commitments, botones bench |

## 6. Mapeo con los robots del video (qué copiamos y qué no)

- **Agibot (110 bailando)** → Fase 2: N agentes en el mismo tick con skew acotado.
- **XPeng (línea 80% auto + 79 QA)** → agent-forge + bin_grade + smoke suite
  como "inspecciones" continuas.
- **Xinhua (solo info revisada)** → fact-checker middleware (ya existe).
- **SUCP T2 (no se cansa, mide)** → schedulers 24/7 + health-gate + watchdog.
- **Tiangong Ultra (récord auto-reportado)** → nosotros publicamos solo lo
  que el bench mide; si Arita "corre" un test, el tiempo lo pone el script.
- **T800 (peleó sin cabeza)** → prohibido: health-gate + circuit breakers.

## 7. Anti-goals

- No crear un décimo sidecar que duplique orquestación — Arita compone lo
  existente.
- No exponer Arita al usuario final (IDE/orquestación es interno).
- No perseguir las métricas físicas (velocidad, salto) — el "deporte" de
  Arita es resolver tareas de software verificadas.
