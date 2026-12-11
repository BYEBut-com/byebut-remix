# PLACAMADRE — La metáfora de hardware del sistema ByeBut

> **Qué es esto**: el modelo mental canónico de ByeBut como una placa madre. Cada componente de hardware mapea a un subsistema real y verificable del repo. La fuente de verdad ejecutable es `.harness/placa-madre/manifest.json`; este doc es la lectura humana. Si se contradicen, gana el manifiesto + disco.
>
> **Regla de oro**: ninguna metáfora acá es decorativa. Cada fila apunta a código, puerto o archivo real. Si algo no se puede verificar en disco, no va en este doc.

## 1. Por qué placa madre (y no "arquitectura de microservicios")

La placa madre es el modelo que mejor captura tres propiedades reales del sistema:

1. **Componentes con rol físico fijo** — un slot PCIe no es "un microservicio genérico": tiene posición, contrato eléctrico (pinout = API/health), consumo (presupuesto de recursos) y modo de falla conocido.
2. **Un POST antes de trabajar** — ninguna PC arranca sin autocheck. `npm run session:check` ES el POST de ByeBut: verifica cada slot antes de iterar.
3. **Se puede explicar a cualquiera** — "la GPU es el sidecar de media, la NPU es el de predicción, la fuente es pm2" se entiende sin saber qué es un orquestador.

## 2. Inventario verificado (2026-12-11)

### 2.1 Slots PCIe — los 9 sidecars (`scripts/setup/dev.mjs` → `SIDECARS`)

| Slot hw | Servicio | Puerto | Rol en el sistema |
|---|---|---|---|
| Northbridge + L1 RPC | `byebut-sidecar` | 8080 | Monolito Blockchain L1: RPC, UDLP, nervio. Requiere `HOST=127.0.0.1`, `NODE_ENV=development`, `RAILWAY_ENVIRONMENT=''` (sin eso entra en modo producción y no monta rutas dev) |
| Chipset | `rust-sidecar-core` | 8091 | 5 Superpoderes + DRP + ESG + módulos nucleares |
| Southbridge / gateway | `rust-dev-core-gateway` | 4040 | Gateway dev → Express :3102, Next :3100, core :8091 |
| Co-procesador | `rust-autonomous-sidecar` | 8084 | Orquestador de subagentes, event hub, swarm trainer, PredictionBridge |
| NPU (predicción) | `rust-prediction-sidecar` | 8087 | Motores de predicción, factcheck, research, battery RAG, adaptive memory (API con `X-Sidecar-Key`) |
| GPU | `rust-media-sidecar` | 8083 | Neural Media Studio: imagen/video + postprocess |
| Capturadora | `rust-game-dev-sidecar` | 8090 | Casino games, playbooks de género, assets Godot/Unity |
| Acelerador IA | `rust-llm-sidecar` | 8092 | ByeBut Engine: llama.cpp, compat Ollama+OpenAI, billing, Fusion. `cwd=ROOT` (su DB viva es `./llm_sidecar.db`) |
| E/S serie | `rust-ws-server` | 8085 | WebSocket `/ws`, `/landing/ws`, `/broadcast`, métricas |

### 2.2 Dispositivos onboard (no son slots: van soldados a la placa)

| Dispositivo hw | Componente real | Check en session-check |
|---|---|---|
| Fuente de poder + temporizador | pm2 + `ecosystem.config.cjs` (25 procesos, autorestart, schedulers cron) | `checkPm2` |
| Panel frontal principal | `byebut-landing` Next.js :3100 | `checkWeb` |
| Controlador de E/S | `byebut-api` Express :3102 | `checkWeb` |
| Memoria principal | Postgres :54322 (Docker) | `checkData` |
| Memoria caché | Redis :6379 (PING RESP real, no solo TCP) | `checkData` |
| Registrador | scribe :8790 (escritor único del observer) | `checkScribe` |
| Sensor de campo | Compass (`.agents/data/compass/state-latest.json`) | `checkCompassSquare` |
| Sensor de cuadratura | Escuadra (`.agents/data/square/state-latest.json`) | `checkCompassSquare` |
| Testigo de continuidad | wiring-gate (`reports/wiring-contract-latest.json` + `gate.mjs`) — ratchet: la deuda solo puede bajar | `checkWiringGate` |
| Bitácora de reparación | `.local-runtime/remediation-ledger.jsonl` | `checkRemediation` |
| Disco de conocimiento | `.agents/training/canonical/` (battery RAG) | manual / knowledge-distill |

### 2.3 Buses y conectores

- **USB (hot-plug)**: MCP servers (github, supabase, cloudflare-docs, railway), webhooks entrantes (Mercado Pago, OAuth), conectores sociales (pendiente — `portfolio.json` → `social-marketing-connectors`). Se enchufan y despliegan sin reiniciar la placa.
- **Red local**: loopback `127.0.0.1` obligatorio en dev. **Wi-Fi/cloud**: deploy explícito (Railway/Vercel, `docs/DEPLOYMENT.md`).
- **Almacenamiento**: git repo (SSD) + `.agents/data/` + `llm_sidecar.db` + ledgers `.local-runtime/`.

### 2.4 Gabinete y refrigeración

- **Gabinete**: el monorepo mismo — protege todo lo de adentro.
- **Disipador**: schedulers pm2 (`improvement-auto-apply`, `cohesion-sweep`, `knowledge-harvest`, `prediction-calibration`, `canonical-sync`, `canonical-rotate`) + `auto-remediate.mjs` + self-heal de cron jobs + wiring-gate (disipa deuda de conexiones).

### 2.5 BIOS / POST

- **Firmware**: `scripts/setup/session-check.mjs`.
- **POST**: `npm run session:check` — verifica pm2, 9 slots, web, Postgres/Redis, scribe, Compass/Escuadra, wiring-gate y ahora el manifiesto placa-madre. Exit 1 = hay críticos caídos.
- **POST estricto**: `node scripts/setup/session-check.mjs --post` — además del POST normal, falla si el manifiesto drift-ea de `dev.mjs` (slot sin documentar, slot fantasma, puerto distinto). Uso: CI, releases, auditorías.
- **Boot**: `node scripts/setup/dev.mjs up --profile sidecars` o `pm2 resurrect`. Config de arranque: `ecosystem.config.cjs`.

### 2.6 Panel frontal (LEDs)

- LED verde/rojo por slot en la salida de session-check + dashboards `/admin/internal/*`.
- **Voltaje** = `latencyMs` por sidecar; **sobrecalentamiento** = latencia > 800ms o restarts pm2 ≥ 20.
- **Forecast**: session-check reporta `atRisk` — componentes con leading indicators de caída (latencia sostenida alta, restarts acumulados) ANTES de que el health binario falle. Hoy es heurístico; el destino natural es alimentar `rust-prediction-sidecar` :8087 para predicción real.

## 3. Rails de poder (presupuestos)

| Rail | Presupuesto | Componentes |
|---|---|---|
| `rail_cpu` | latencia /health < 800ms; restarts < 20 | slots, swarm, agentes |
| `rail_memory` | Postgres + Redis + RAG battery | datos calientes |
| `rail_storage` | git + `.agents/data` + DBs locales | persistencia |
| `rail_network` | loopback en dev; cloud solo con deploy explícito | conectividad |
| `rail_io` | web :3100/:3102 + ws :8085 + scribe :8790 | interfaz |

## 4. El POST formal (qué valida el manifiesto)

`.harness/placa-madre/manifest.json` declara slots, onboard, rails, USB, BIOS y política de forecast. `session-check.mjs` lo cruza contra `SIDECARS` de `dev.mjs` en cada corrida:

- **Cobertura**: todo sidecar corriendo debe tener slot documentado (`undocumented` = warn).
- **Realidad**: todo slot `managed_by: dev.mjs` debe existir en `dev.mjs` (`phantom` = warn).
- **Puertos**: `slot.port` debe coincidir con `dev.mjs` (`portDrift` = warn).
- **Forecast**: latencia > 800ms o restarts ≥ 20 → `atRisk` (sección "próximos a caer").
- **`--post`**: cualquier drift sube a `critical[]` → exit 1.

## 5. Cómo se agrega un componente nuevo (el "nuevo slot")

1. Implementar el servicio con `/health`.
2. Agregarlo a `SIDECARS` en `scripts/setup/dev.mjs` (nombre, puerto, health, env).
3. Agregar su slot en `.harness/placa-madre/manifest.json` (mismo `name`, `port`, `health`, rol hw/sw, modo de falla).
4. `node scripts/setup/session-check.mjs --post` debe dar `✓ sin drift`.
5. Documentar el rol en este archivo (§2.1) y el estado volátil en `docs/STATE.md`.

Si te saltás el paso 3, el POST te avisa con `undocumented`. Si declarás un slot que no existe en dev.mjs, te avisa con `phantom`. El manifiesto no puede mentir.

## 6. Niveles de madurez (el juego)

El sistema ya tiene la placa; estos son los niveles de dominio sobre ella:

| Nivel | Estado | Qué significa |
|---|---|---|
| 1 — POST funciona | ✅ Implementado | `session:check` verifica todo antes de iterar; manifiesto + drift detection |
| 2 — LEDs vivos | ✅ Parcial | Health por slot + dashboards; falta panel único "placa madre" visual |
| 3 — Forecast real | 🔄 En progreso | `atRisk` heurístico hoy; el prediction sidecar (:8087, 84 predicciones) ya existe para hacerlo estadístico |
| 4 — Auto-reparación guiada por el POST | 🔄 Parcial | auto-remediate + self-heal de cron existen; falta que el POST alimente las reparaciones |
| 5 — Overclock gobernado | ⬜ Pendiente | Power Governor existe (:power/status) pero sin presupuesto formal por rail del manifiesto |
| 6 — Placa auto-documentada | ⬜ Pendiente | Que el POST/escudo genere docs/STATE.md y knowledge-distill automáticamente (hoy es manual del agente) |

**Respuesta honesta a "¿en qué nivel está?"**: la infraestructura física del sistema (slots, buses, fuente, refrigeración, gabinete) está ~nivel 2-3. La capacidad predictiva existe como componente (`rust-prediction-sidecar`, adaptive memory, 5 loops de aprendizaje) pero el POST todavía no la consume — el forecast actual es una heurística de 30 líneas, no el NPU completo. El techo realista es nivel 5-6: un sistema que se diagnostica, predice su próxima falla y se repara solo con presupuesto de recursos formal. Eso ya no es metáfora: es lo que `docs/KEEP_HONEST.md`, Compass/Escuadra y el swarm trainer están construyendo pieza por pieza.

## 7. Qué NO es esto

- No es un sistema nuevo: es la capa conceptual + manifiesto + POST sobre lo que ya existe.
- No reemplaza a `portfolio.json` (estrategia de producto) ni a `AGENT_CONTRACTS.md` (contratos por agente) — los referencia.
- No es documentación decorativa: cada mapeo fue verificado contra `dev.mjs`, `STATE.md` §"Sidecars y puertos" y health checks en vivo (2026-12-11).
