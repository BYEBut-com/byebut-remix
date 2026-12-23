# AUDITORÍA ECOSISTEMA — 2026-12-23

> Análisis exhaustivo pedido por el operador: cómo funciona el código con los
> agentes (verticales de producto + herramientas internas), si el desarrollo
> interno se alimenta de sus propias herramientas (dogfooding real), y qué
> beneficio concreto genera la telemetría de Windows del device-agent.
> Evidencia live del día + fixes aplicados y verificados en vivo.

**Estado de la sesión**: ✅ completada (Fases 0–6)

---

## 1. Escala real del repo (disco, no docs)

Fuente: `reports/ground-truth-2026-12-23T15-26-11.json` + `reports/wiring-audit-2026-12-23.json`.

| Dimensión | Magnitud |
|---|---|
| Código | ~1,17M líneas, 3.917 archivos |
| Frontend | 222 páginas Next.js, 42 verticales dashboard |
| Backend | 1.598 endpoints Express + 1.217 rutas Rust |
| Datos | 317 tablas Supabase |
| Agentes | 81 módulos subagente, 11 sidecars, 256 archivos de test |
| Wiring | 0 llamadas frontend→backend rotas; **12 rutas Express sin caller**; 191 env vars default-only; ~722 candidatos Rust huérfanos |

## 2. Swarm — estado live (métricas :8080/:8084/:8087/:8092)

- 78 agentes registrados, 60 con stats. Top por volumen OK: WiringAuditAgent (852), InsightsAgent (833), PredictionValidationAgent (815), UnitTestAgent (753).
- `rust-autonomous-sidecar` escucha en :8084 (binario blue), health OK, 65.235 ejemplos de dataset. `inference_router` con métricas en cero.
- **Sidecars caídos** (binarios release inexistentes → pm2 zombies `missing_bin`): media :8083, ws :8085, sidecar-core :8091, game-dev :8090, dev-gateway :4040, tech-lead :8094, superarita :8096, autonomous :9084. Solo vivos: :8080, :8084, :8087, :8092.
- `target/release/` solo tiene ~10 exes (byebut-sidecar, autonomous-blue, llm, prediction + benches): el resto de los crates **nunca se compiló en release** — causa raíz de los zombies.
- Los 10 schedulers pm2 (improvement-auto-apply, duo-loop, capability-loop, swarm-digest…) están **stopped**; sus últimas corridas fallaron con ECONNREFUSED por los sidecars caídos.

## 3. Dogfooding interno — quién consume lo que producimos

| Pipeline | Produce | Consumidor real | Veredicto |
|---|---|---|---|
| `mindModel.ts` | `actor_beliefs` vía LLM :8092 | **Roto hasta hoy** (`no_json_in_response`) → **arreglado y verificado** (5 creencias insertadas) | ✅ ahora sí |
| `env_beliefs` | 3 filas | existe, consumo mínimo | ⚠️ parcial |
| `external_signal_snapshots` | 21 filas | sin consumidor claro | ⚠️ |
| `session_learnings.jsonl` / `strategic_learnings` | write-heavy | regeneración diaria de reportes; consumo en decisiones no evidenciado | ⚠️ |
| wiring/ground-truth reports | diarios | alimentan esta auditoría y PENDIENTES | ✅ |
| `personal_insights` (device-agent → Supabase) | 24 filas | **0 consumidores** hasta hoy → **GET endpoint + evento Nervio agregados** | ✅ ahora sí |
| `device_telemetry_samples`, `robot_detections` | 0 filas | — | ❌ vacío |

**Conclusión dogfooding**: el sistema escribe mucho más de lo que lee. Las
capacidades existen y están cableadas a medias; la auditoría de hoy cerró los
dos loops más baratos (mind-model → actor_beliefs; device insights → API +
Nervio).

## 4. Datos de Windows (device-agent) — pipeline end-to-end

```
telemetry_collector.py (60s: CPU/RAM/disco/red/top-procs)
  → data/telemetry/*.jsonl (~6,5 MB reales)
  → telemetry_daemon.py :8097 (API /query /alerts /insights /health — viva)
  → telemetry_distiller.py → data/distilled/*.json + knowledge.jsonl (39 hechos)
  → POST /api/v1/device-agent/personal/telemetry/insights → personal_insights (Supabase)
```

- `byebut-telemetry-daemon` pm2 **online** (31h uptime).
- **Beneficio real hasta hoy**: chat local con alertas (único consumidor).
- **Potencial sin cablear**: predictor de fallas, producto B2C, verticales
  (familias/seguridad doméstica — "visión soberana": on-device, solo
  descriptores cifrados, nunca video crudo).
- **Fix aplicado**: `server/routes/deviceAgent.ts` ahora expone
  `GET /api/v1/device-agent/personal/insights` (verificado live, devuelve
  filas reales) y el insight destilado se emite como evento al bus Nervio
  (mismo patrón que `custom:robot:detection`). POST→GET→evento verificado:
  `posted: True`, 23→24 filas.

## 5. Bugs encontrados y fixeados hoy (verificados live)

### 5.1 Mind Model muerto: `no_json_in_response` — ✅ RESUELTO

- **Síntoma**: `POST /api/v1/mind-model/run` → operator `no_json_in_response`,
  agent `daily_cap`. `actor_beliefs` en 0.
- **Causa raíz doble**:
  1. `rust-llm-sidecar` `/api/chat` ignoraba campos OpenAI-style top-level
     (`max_tokens`, `temperature`, `top_p`, `top_k`, `stop`). mindModel,
     envSignals e inference.ts envían `max_tokens: 2048` → caía al default
     **512 tokens**; el modelo remoto (anthropic/claude-sonnet-5 vía gateway)
     truncaba el JSON a ~512 tokens.
  2. `llm_cache` (SQLite persistente) **envenenado**: la respuesta truncada
     (no-vacía) se cacheó; la cache key = hash de mensajes **sin parámetros
     de generación** → todo retry posterior servía el JSON cortado para
     siempre (status `cache_hit`, 48ms).
- **Fix**: `ChatReq` y `GenerateReq` aceptan ahora los campos OpenAI-style
  con precedencia `options.*` (Ollama) > top-level > default de modelo >
  512. Aplicado en `chat`, `chat_remote`, `generate` (raw),
  `generate_via_chat` y `generate_remote`. `/v1/*` ya los honraba.
- **Verificación**: rebuild release + restart pm2 → purge de `llm_cache`
  (3.233 filas) → `mind-model/run` → `operator: ok:true, inserted:5`,
  content_len 1935, `json_found: true`. Log: `[mindModel] distill raw`.
- **Pendiente derivado**: la cache key debería incluir params de generación
  (max_tokens/temperature) o no cachear respuestas con JSON truncado —
  ver §7.

### 5.2 `personal_insights` sin consumidores — ✅ RESUELTO (parcial)

- Agregado GET de insights + emisión del insight destilado a Nervio en
  `server/routes/deviceAgent.ts`. Verificado live contra Supabase.
- Queda pendiente: consumidor de producto (widget/dash) — decisión de scope.

## 6. Respuestas a las preguntas del operador

**¿Cómo funciona el código con los agentes?** El swarm Rust (:8084) ejecuta
los agentes con contratos propios; el Express front (:3102) proxea
`/api/v1/subagents/*`; el IDE (`/ide`) y admin son internos; las 42
verticales consumen endpoints propios. 0 llamadas rotas frontend→backend.

**¿Nos alimentamos de las herramientas internas?** Parcialmente. Mind Model,
InsightsAgent y WiringAuditAgent sí generan datos que otros loops leen;
pero hay write-heavy sin reader (actor_beliefs estaba en 0 por el bug 5.1,
personal_insights sin consumidor, device_telemetry_samples vacío).

**¿Qué beneficio da consumir datos de Windows?** Hoy: chat local + alertas +
39 hechos destilados + 24 insights en Supabase. Mañana (cableable):
predictor de saturación, anomalías, verticales de seguridad/familias con
"visión soberana" on-device. La infraestructura de captura ya corre sola.

## 6.1 Remediación post-informe (mismo día, verificado live)

- **Cache LLM**: `cache_key` incluye ahora params de generación y no se
  cachean respuestas `finish_reason:"length"` → el envenenamiento no se
  repite. Rebuilt + restart OK.
- **Sidecars**: compilados en release los 7 crates faltantes + seed del
  slot green de autonomous. **11/11 sidecars UP** (session:check).
- **Schedulers**: eran cron_restart (normal "stopped" entre corridas);
  con sidecars vivos self-healan en el próximo tick. Analytics-engine,
  scribe y stt-server levantados.
- **Queda**: `byebut-landing` crash-loop por huérfano en :3100 (sitio UP
  igual), `byebut-agro-sensor-sim` detenido (demo, decisión del operador),
  Redis `NOAUTH` (config preexistente).

## 7. Pendientes priorizados (detalle en docs/PENDIENTES.md)

1. **Cache LLM envenenable** (código): incluir params de generación en
   `cache_key` o rechazar cachear respuestas truncadas.
2. **Sidecars sin binario release**: compilar los ~7 crates faltantes o
   limpiar los zombies pm2; sin ellos los 10 schedulers no pueden correr.
3. **Reactivar schedulers** una vez revivan los sidecars (hoy ECONNREFUSED).
4. **Consumidor de `personal_insights`**: widget/dash o vertical (decisión).
5. **12 rutas Express huérfanas** + 722 candidatos Rust: revisar y podar.
6. **`device_telemetry_samples`/`robot_detections` vacías**: definir si el
   pipeline debe poblarlas o deprecar las tablas.
