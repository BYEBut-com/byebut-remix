# ARITA — Análisis comparativo: robots humanoides 2025-2026 vs stack ByeBut

> ✅ Análisis completado (2026-12-19). Fuente: transcripción de audio del usuario
> (`.agents/data/voice/arita-transcript.json`, faster-whisper small).
> El audio capturó un video "10 robots humanoides chinos" (~0–1455s) + un video
> de física del azar/caos (~1474–2680s) + instrucción del usuario al final.
>
> **Caveat metodológico heredado del video**: casi todas las métricas son
> auto-reportadas por las empresas ("¿quién sostiene el cronómetro?"). Las de
> los Juegos Mundiales de Robots Humanoides (Pequín, agosto) sí tienen jueces
> externos. Abajo marco cuáles son verificadas y cuáles no.

---

## 1. Benchmark de los robots del video

| # | Robot | Empresa | Métrica headline | ¿Verificado externamente? |
|---|-------|---------|------------------|---------------------------|
| 10 | Robot compañero emocional | (empresa china, torso $17.6k / cuerpo $145k) | Cara que parpadea, lip-sync, mirada; 13.361 pedidos día 1; quejas de usuarios | ❌ pedidos auto-reportados |
| 9 | **Unitree H2X** ("Leyenda del Kung Fu") | Unitree | 1.80m, 70kg, ojos=cámaras; vídeo de combate/separación de pelea | ❌ vídeo promocional, sin precio fecha |
| 8 | **XPeng Iron** | XPeng (autos eléctricos) | 76 DoF, 3 chips IA propios, línea >80% automatizada, 1 robot/15min, 79 inspecciones QA, salió caminando de fábrica con gafete | ⚠️ "nadie de afuera lo confirmó" |
| 7 | **EngineAI T800** | EngineAI | 1.73m; liga de combate libre real; cabeza decapitada y siguió peleando; fábrica: 1 T800/15min | ✅ pelea fue pública con jueces |
| 6 | Presentadores **Shin Yan / Shin Jiu** | Xinhua + **VTSH** (cuerpo/expresión) + **Zhang Yimou** (diseño facial) | Leen noticias en vivo; IA solo usa info revisada por la agencia | ⚠️ primer "biónico" discutido (Kodomoroid 2014) |
| 5 | **Agibot Expedition A3** | Agibot (Shanghai, fundada 2023) | **110 robots bailando sincronizados** (Guinness), 151 robots multi-marca en Shenzhen; coordinación por plataforma central + posicionamiento de alta precisión + 5G | ✅ juez Guinness contó |
| 4 | **Honor Lightning** | Honor | Medio maratón 50:26; 100m preliminar 9.32s; **velocidad máx 14.5 m/s (>52 km/h)**; 100m final 9.47s (2° lugar) | ✅ carrera con jueces |
| 3 | **Unitree "Superman"** | Unitree | Salto vertical 2m desde parado (vídeo); claim 12.66 m/s | ❌ solo vídeo de la empresa |
| 2 | **Tiangong Ultra** 🥇 | Beijing Humanoid Robot Innovation Center | **100m final: 8.64s** (récord, más rápido que Bolt 9.58); salto 2.88m; en la final un robot se estrelló y **se prendió fuego** | ✅ jueces externos |
| 1 | **SUCP T2** (robot semáforo/"Robocop") | SAIC | **No corre ni pelea: es el que más preocupa.** ~50 desplegados en Hangzhou, ~200 para fin de año; radares/cámaras, recuerda cascos, conecta con policía; "no se cansa" | ⚠️ despliegue real reportado por prensa |

**El insight #1 del video**: el robot #1 no es el más rápido ni el más fuerte —
es el que ya aprendió a *pararse en una esquina y medir*. Los demás son demos;
él trabaja.

**El insight #2 (física del azar, video 2)**: casi todo lo que llamamos azar es
*caos* (causas demasiado pequeñas para seguirlas). El único azar verdadero
conocido es el cuántico — y desde ~2015 hay experimentos de Bell sin
loopholes (Aspect 1982, Hensen 2015; Nobel 2022 a Aspect/Clauser/Zeilinger)
que habilitan QRNG (generadores de números aleatorios cuánticos)
documentados. **Aclaración de atribución**: la frase *"la primera vez en la
historia que podemos fabricar azar con garantía de la física"* es del
narrador del video (retórica, no cita de fuente externa); lo verificable es
que el beacon NIST (`beacon.nist.gov/beacon/2.0`) publica pulsos aleatorios
firmados cada 60 segundos basados en esta física.

---

## 2. Mapeo: capacidad del robot → equivalente ByeBut → gap

| Capacidad robot | Equivalente en ByeBut | Estado | Gap |
|---|---|---|---|
| 100m dash (velocidad bruta) | Latencia end-to-end de pipelines de agentes (goal :8084, duo, subagent chains) | ⚠️ No hay benchmark público de latencia por tarea | **No existe "cronómetro" propio** — no medimos velocidad real de dispatch→resultado |
| 110 robots sincronizados (Agibot) | Nervio (medulla/commitments/handoffs/event_chain) + swarm 28 procesos pm2 | ✅ Infra de coordinación existe | Falta **protocolo de sincronización tipo bailado**: N agentes ejecutando el mismo patrón en el mismo tick con deriva < X ms |
| 3 chips IA onboard (XPeng) | 5 Superpoderes Rust: Local AI NLP, Crypto Envelope, Rule Engine, CO2, Security Sentry | ✅ Local-first ya es doctrina | Falta **presupuesto de cómputo por agente** (latencia/memoria declarada por contrato) |
| Línea de producción 80% auto + 79 QA (XPeng) | `agent-forge.mjs` (spec JSON → 3 capas + wiring) + `bin_grade` track record + tests/keep:honest | ✅ El "s_old" de agentes existe | Falta **QA equivalente a las 79 inspecciones**: checklist automático por agente generado (typecheck+tests+wiring+contracts) |
| Cara/expresión/lip-sync (VTSH+Zhang Yimou) | Landing, dashboards, IDE con motion-craft, dashboards por vertical | ⚠️ UI rica pero no "embodied" | Avatar/expresión es Fase tardía — no es core |
| Presentador que solo lee info revisada (Xinhua) | **Fact-checker** + **canonical RAG battery** + three-lenses verification | ✅ Ya somos más estrictos que ellos | Ventaja competitiva real — generalizar a "grounding contract" para toda salida de agente |
| Robot policía que no se cansa (SUCP T2) | Swarm always-on: CurfewAgent, SecurityAgent, schedulers pm2 (9 corriendo) | ✅ 24/7 ya corre | Falta **watchdog/anomaly detection sobre telemetría propia** — si un sidecar "se prende fuego" (como Tiangong Ultra), ¿quién lo detecta? Hoy: session-check + remediate 24h (22 acciones, 54 escalations — funciona pero es reactivo) |
| "Siguió peleando con la cabeza colgando" (T800) | — | ❌ | **Fault detection**: agente ejecutando con dependencia caída debe abortar, no seguir. Regla: health-check gate antes de cada step de pipeline |
| Gafete de empleado / sale caminando de fábrica | Devices unificados + device JWT + enrollment | ✅ Wearable Bridge Fase A ya mergeada | Extender `device_type` a `'robot'`/`'humanoid'` + contrato de comandos |
| Videos auto-reportados sin verificación | **bin_grade + outcome reporting** (pending_viability.json) | ✅ Diferenciador único | Convertirlo en feature visible: **Arita publica solo métricas medidas por terceros (nosotros mismos como "juez")** |
| Números aleatorios certificados (video 2) | Crypto Envelope + rule engine; ¿RNG verificable? | ❌ | Si Arita toma decisiones estocásticas (exploración, mutación de código), usar **beacon/entropy externa + commit-reveal** para que ni nosotros podamos predecirlas — "azar con garantía" como feature de auditabilidad |

---

## 3. Qué necesita el código para ser "el mejor software de robótica"

Del benchmark se deducen 5 requisitos duros. ByeBut ya tiene 3 a medio hacer:

### R1 — Cronómetro propio (velocidad medida, no presumida)
Hoy no sabemos cuántos ms tarda un goal pipeline end-to-end ni cuántos
tokens/cómputo consume cada agente. **Necesidad**: benchmark harness que
corra una suite fija de tareas (type-check fix, research, duo debate, telemetry
ingest) y publique latencia p50/p95/p99 + costo por tarea, versionado en git.
Sin esto, cualquier claim de "Arita es rápida" es humo — exactamente lo que el
video critica de los robots chinos.

### R2 — Coordinación de enjambre con deriva acotada (el "bailado de 110")
Nervio ya hace commitments/handoffs/events. Falta: **tick de sincronización** —
un evento `sweep` con timestamp + seq que todos los agentes confirmen, y métrica
de skew (máxima desviación de reloj entre agentes). Es la diferencia entre
"110 agentes que trabajan" y "110 agentes que bailan igual".

### R3 — Fault detection (que no siga peleando sin cabeza)
Regla de oro nueva para pipelines: **health-gate antes de cada step**. Si una
dependencia (sidecar, DB, Redis) falla mid-pipeline, el step aborta con estado
`degraded`, no continúa con datos stale. Implementable como middleware en el
dispatch del goal pipeline + alert a remediate.

### R4 — Embodiment contract (el cuerpo)
Extender el wearable bridge a un **device_type `robot`**: telemetría de
actuadores (posición articular, torque, temp, IMU) + canal de comandos
(deviceRules ya hace polling de enforcement — agregar `actuate` rules con
confirmación Ed25519). El firmware de referencia ya existe como patrón
(`device-agent` Rust + `firmware/wearable-bridge/` Fase B pendiente).

### R5 — Azar auditable (del video 2, la parte disruptiva)
Las decisiones exploratorias del enjambre (mutación de código, selección de
agentes, diversity en duo) deberían usar **entropy beacon externa** (NIST beacon
/ randomness.publicdata.go.th / huella de bloque Bitcoin) con commit-reveal:
el resultado es impredecible *incluso para nosotros* y verificable por
cualquiera después. Ventaja sobre todos los robots del video: su "azar" es
semilla interna predecible; el nuestro sería **certificado**.

---

## 4. Qué es Arita (propuesta)

**Arita = el primer "robot" 100% software-nativo del ecosistema**: un agente
orquestador que (a) usa todo el stack existente como "cuerpo y sistema
nervioso", (b) se mide con cronómetro propio (R1), (c) publica solo métricas
verificadas — el anti-Tiandong Ultra.

```text
                    ┌─────────────────────────────┐
                    │           ARITA              │
                    │   (orquestador :8084 goal)   │
                    └──────┬──────────────┬────────┘
              perceive      │              │      act
        ┌───────────────────┤              ├───────────────────┐
        v                   v              v                   v
  prediction-sidecar   canonical-RAG   nervio (medulla)   device-agent
  :8087 (qué hacer)    + fact-checker  (coordina swarm)   :8085 (cuerpo)
        │                   │              │                   │
        └──── benchmark harness (R1) ──────┴── entropy beacon (R5)
                          │
                    docs/ARITA_SCOREBOARD.md
                    (métricas públicas verificadas)
```

**Donde Arita puede ser mejor que los 10 robots del video** (ninguno tiene esto):

1. **Track record público**: bin_grade ya existe internamente — Arita lo expone.
   Cada capacidad con su historial de éxitos/fallos, como las 79 inspecciones
   de XPeng pero continuo y verificable.
2. **Grounding duro**: el presentador Xinhua promete "solo info revisada" —
   Arita lo *cumple por contrato* (fact-checker obligatorio en toda salida
   factual, no por política editorial sino por middleware).
3. **Autonomía con budget**: cada acción de Arita declara costo/latencia
   esperados vs reales — el "presupuesto de cómputo" que los robots físicos
   no publican.
4. **Safety interlocks**: equivalente al robot que no puede rendirse — Arita
   tiene circuit breakers (kill-switch por goal, rate limits, degradación
   explícita). Si su "cabeza" (un sidecar) cae, aborta — no sigue pegando.

---

## 5. Plan de implementación por fases

| Fase | Qué | Reuso | Esfuerzo |
|------|-----|-------|----------|
| **0 — Spec + cronómetro** | `docs/ARITA_SPEC.md` + benchmark harness (`scripts/arita-bench.mjs`) que mide latencia de pipelines reales y publica `docs/ARITA_SCOREBOARD.md` | session-check, goal pipeline :8084 | 1-2 días |
| **1 — Arita core (software)** | Agent contract `ARITA` en `.agents/` + orquestación vía goal pipeline existente + health-gate (R3) en dispatch | agent-forge, byebut-excellence, medulla | 3-5 días |
| **2 — Coordinación swarm** | Tick `sweep` con seq+timestamp, métrica de skew entre agentes (R2) | nervio event_chain, coupling.rs | 2-3 días |
| **3 — Embodiment** | `device_type='robot'`, telemetry v2 (joints/IMU/torque), reglas `actuate` con firma (R4) | wearable bridge Fase A (hecha), deviceRules | 3-5 días |
| **4 — Azar certificado** | Entropy beacon + commit-reveal para decisiones estocásticas (R5) | crypto envelope, prediction-sidecar | 2-3 días |
| **5 — Hardware opcional** | Firmware ESP32/nRF52 → servos, mismo contrato de telemetría/comandos | `firmware/wearable-bridge/` (Fase B ya pendiente) | externo |

**Recomendación**: empezar por Fase 0+1. Sin cronómetro no hay "mejor que
ellos" — solo hay otra demo auto-reportada.

---

## 6. Lo que NO conviene copiar del video

- **Métricas auto-reportadas**: si Arita publica números, que los mida el
  harness contra endpoints vivos (three-lenses: claims verificables).
- **Demo > producto**: los robots chinos son demos con vocabulario de fábrica.
  Arita debe nacer con despliegue real (aunque sea interno) y degradación
  honesta.
- **La cabeza colgando**: en software es peor — un agente con una dependencia
  caída sigue "trabajando" sobre datos stale. Health-gate obligatorio.

## 7. Pendientes / decisiones del humano

- [ ] ¿Arita es solo software (agente orquestador) o también hardware (robot físico ESP32/servos)?
- [ ] ¿Se expone el scoreboard públicamente (docs) o queda interno?
- [ ] ¿Qué vertical es "cuerpo" prioritario: family/healthcare (wearable ya hecho) o enterprise?
