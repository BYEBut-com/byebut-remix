# Inspiraciones Cuánticas para ByeBut — Destilado de Grabaciones

> Fuente: transcripciones de ~105min de documental de mecánica cuántica
> (`knowledge/audio-transcripts/recording_{3e18251f,d8960a25,f68dddc9}.*`).
> No es metafísica decorativa: cada fenómeno mapea a un mecanismo de ingeniería
> concreto del sistema. Leyenda de aplicabilidad: **[REAL]** = implementable ya,
> **[DISEÑO]** = principio rector para decisiones futuras, **[METÁFORA]** = vocabulario
> útil para agentes/docs.

---

## 1. Medición sin interacción (Elitzur-Vaidman 1993) — [REAL]

**Fenómeno**: detectar si una bomba está armada SIN hacerla explotar. Un fotón
divide en dos caminos; si la bomba obstruye uno, la ausencia de interferencia
("el detector oscuro hace click") revela su presencia sin que ningún fotón la toque.
Eficiencia >70% (Kwiat et al.). El dato llega por lo que NO ocurrió.

**Mapeo ByeBut**:
- **Health checks por ausencia de efecto**: un servicio "vivo" se detecta por sus
  efectos esperados; un agente colgado se detecta por la AUSENCIA de heartbeat,
  métricas o logs — el silencio es la señal. Ya lo hacemos con `/health`, pero el
  principio generaliza: diseñar probes cuyo resultado se infiere de efectos
  secundarios, no de respuesta directa.
- **Detección de deadlocks/cuelgues**: si un worker debería emitir progreso y no
  emite, la no-emisión ES la detección — no hace falta interrumpirlo para saberlo.
- **Sondas no invasivas para agentes**: probar estado de un subagente sin
  consumir su presupuesto de ejecución ni contaminar sus métricas (ver §3).

**Regla de diseño**: cuando construyas un probe/healthcheck, preguntate
"¿puedo inferir el estado por lo que NO pasa?" — la no-interacción es más barata
y no perturba al sistema observado.

---

## 2. Efecto Zenón y anti-Zenón (Misra-Sudarshan 1977, Itano 1990, Ketterle 1997) — [REAL]

**Fenómeno**: medir un sistema cuántico con frecuencia suficiente congela su
evolución (la olla observada nunca hierve). Pero con la frecuencia/ritmo correcto
puede ACELERAR la transición (anti-Zenón, Kraus et al. 2000). Medir es interactuar;
la frecuencia de la interacción determina si congelás o impulsás.

**Mapeo ByeBut**:
- **Circuit breaker half-open probes**: son literalmente efecto Zenón — 3 probes
  espaciados "miden" si el sidecar se recuperó. Demasiadas probes = carga inútil;
  muy pocas = recuperación lenta detectada tarde.
- **Predictions engine**: re-scoring demasiado frecuente de las 84+ predicciones
  "colapsa" la exploración prematuramente (cada score es una medición que fija el
  estado). Hay una frecuencia óptima — medir es una decisión de diseño, no un default.
- **Session:check / watchdogs**: la frecuencia de chequeo del stack es un
  hiperparámetro real. Subirla no siempre mejora detección — puede inducir
  falsos positivos por timing y cargar el sistema (auto-Zenón: observación que
  perturba lo observado).
- **Regla**: la observabilidad tiene costo de back-action. Tratar la frecuencia
  de probes como hiperparámetro tunable, no como "cuanto más mejor".

---

## 3. Paradoja del amigo de Wigner + Frauchiger-Renner (1961, 2018) — [DISEÑO]

**Fenómeno**: dos observadores pueden tener "hechos" válidos pero contradictorios
sobre el mismo sistema — el amigo dentro del laboratorio ve un resultado, Wigner
fuera ve superposición. Frauchiger-Renner demostró (pensamiento) que no pueden
coexistir: validez universal de QM + consistencia entre observadores + resultado
único + sin superdeterminismo. El experimento ABSL 2020 violó "local friendliness".
Rovelli (QM relacional, 1994): las propiedades solo existen RELATIVAS a un observador.

**Mapeo ByeBut — este es EL hallazgo más aplicable**:
- **No existe una realidad única del sistema**: cada subagente tiene su propia
  "función de onda" — su contexto, su ventana, sus métricas. El battery RAG es el
  "protocolo de entrelazamiento" que los correlaciona.
- **Hechos relacionales, no absolutos**: una métrica (latencia, error rate,
  éxito) es cierta *para un observador* (el caller, el agente mismo, el dashboard).
  → Diseño: etiquetar métricas con scope de observador. Esto ataca directamente
  el gap **B2** de `docs/MISSING_CAPABILITIES_2026-12-04.md` (caller vs agent errors
  contaminan stats): un error es "del agente" o "del caller" según quién observa.
- **No asumir consistencia entre agentes**: si el Oráculo documenta una decisión
  y el Predictor la evalúa, pueden estar razonando sobre "realidades" distintas
  (versiones distintas del código, contexto distinto). El contrato debe declarar
  sobre QUÉ estado se razona (commit hash, timestamp, scope).
- **Meta-regla**: cuando dos agentes reporten verdades incompatibles, no asumir
  que uno miente — puede ser que observaron sistemas distintos o en momentos
  distintos. Primero reconciliar el frame de referencia.

---

## 4. Decoherencia (Zeh-Zurek) — [DISEÑO]

**Fenómeno**: el entorno "mide" al sistema continuamente, filtrando información
hasta que la superposición se vuelve indetectable. El mundo clásico emerge por
decoherencia, no por colapso mágico. El entorno es el observador permanente.

**Mapeo ByeBut**:
- **El sistema ES su entorno**: cada log, métrica, escritura de estado es una
  "medición" que colapsa posibilidades. La telemetría no es pasiva — moldea
  lo que puede emerger.
- **Superposición = exploración**: cuando un agente (o el Duo Engine) explora
  múltiples hipótesis/soluciones en paralelo, cada evaluación prematura
  (score, test, log que fija una interpretación) decohere la exploración.
  → En experimentos (duo-sim), aislar la fase de generación de la fase de
  evaluación todo lo posible.
- **Diseño de entornos controlados**: para que "superposiciones" de ideas
  sobrevivan hasta madurar, hay que controlar qué información se extrae y
  cuándo. El battery RAG inyecta contexto = medición constante; calibrar
  cuánto contexto inyectar es calibrar cuánta decoherencia permitís.

---

## 5. QBism / teorema PBR (Pusey-Barrett-Rudolph 2011) — [DISEÑO]

**Fenómeno**: PBR demostró que la función de onda NO puede ser solo "nuestro
conocimiento incompleto" de una realidad subyacente (para sistemas aislados).
QBism sobrevive: ψ es el estado de creencias del agente — un pronóstico, no
una cosa. La encuesta Nature 2013: ni los físicos se ponen de acuerdo
(~33% real, ~33% conocimiento, resto herramientas).

**Mapeo ByeBut**:
- **El estado de un agente es un belief-state**: su "realidad" es su contexto
  + memoria + modelo del mundo — una distribución de creencias, no ground truth.
  → Contratos de agente deberían llevar `confidence` explícito (varios ya lo
  tienen) y los consumidores deberían ponderar por él, no tratar outputs como hechos.
- **Calibración > certeza**: el prediction engine ya produce probabilidades;
  extender el principio: TODO output de agente que alimente decisiones debería
  declarar incertidumbre. Un agente que reporta "confidence: 0.3" está siendo
  más honesto que uno que reporta la misma respuesta sin ella.
- **No buscar el "estado real" del sistema**: hay múltiples descripciones
  igual de válidas (Many-worlds, relational, QBism coexisten). ByeBut no
  necesita la interpretación correcta — necesita la que mejor predice.
  Pragmatismo cuántico = pragmatismo de ingeniería.

---

## 6. Onda piloto (de Broglie-Bohm) — [METÁFORA + DISEÑO]

**Fenómeno**: partícula con trayectoria definida guiada por una "onda guía"
invisible que explora todos los caminos. La partícula sigue una ruta concreta;
la onda determina hacia dónde.

**Mapeo ByeBut**:
- **rust-sim-engine = la onda guía**: simulación determinista que explora el
  espacio de posibilidades y guía las decisiones estocásticas de los agentes.
  Los agentes son las "partículas" — cada uno toma una trayectoria concreta,
  pero la distribución de trayectorias la fija el campo (sim engine, battery,
  portfolio.json).
- **Valida la arquitectura Duo**: proposer = partícula explorando, verifiers =
  la onda que guía/veta. La "trayectoria" final (código mergeado) es una, pero
  fue guiada por el campo de verificación.
- **Hidden variables legítimos**: no todo lo que guía al sistema necesita ser
  observable. El portfolio/strategy puede tener "variables ocultas" (pesos,
  biases) que guían selección sin ser expuestas — como la onda piloto.

---

## 7. Experimento de la goma cuántica / elección retardada (Wheeler 1978) — [METÁFORA]

**Fenómeno**: la decisión de "qué medir" se toma DESPUÉS de que la partícula
ya pasó. Las franjas de interferencia solo aparecen al combinar datos de la
pantalla con registros del gemelo — y esos registros viajan a velocidad de luz
o menos. No permite señales al pasado.

**Mapeo ByeBut** (ya en `docs/QUANTUM_ERASER_ANALOGY.md`, extensión):
- **Veredictos retardados**: en Duo Engine, los verifiers evalúan DESPUÉS de
  que el proposer generó — igual que el gemelo decide después. La convergencia
  (interferencia) solo se ve al combinar propuesta + veredictos.
- **Borrar "which-path" = anonimizar**: si no sabés QUÉ agente propuso una idea,
  las ideas pueden "interferir" productivamente (combinación sin sesgo de autoría).
  → Brainstorming/evaluación anónima antes de atribuir mérito.
- **No hay retrocausalidad en el sistema**: un veredicto no puede "cambiar" el
  pasado del proposer — solo ajusta la iteración siguiente. Los logs son el
  "registro del gemelo": solo llegan por canales normales (tiempo real).

---

## 8. Constante de estructura fina α ≈ 1/137 — [DISEÑO]

**Fenómeno**: número puro que no se deriva de ninguna teoría — hay que medirlo.
Eddington intentó deducirlo por numerología (136 → +1 = 137 cuando midieron 137.x)
y falló. La respuesta correcta fue infraestructura de medición de precisión
(recoil de átomos de rubidio 2020, precisión ~80 partes por billón).

**Mapeo ByeBut**:
- **Los hiperparámetros del sistema son "constantes de estructura fina"**:
  thresholds del circuit breaker, pesos del portfolio, learning rates,
  intervalos de probes — ninguno se deriva, todos se miden y ajustan.
- **Anti-numerología**: no buscar "la fórmula secreta" del 137 del sistema
  (Eddington fracasó). La respuesta es instrumentación: métricas, calibración,
  experiments — exactamente lo que hace el prediction sidecar + calibration loop.
- **Medir con precisión creciente**: como los laboratorios que midieron α cada
  vez mejor, los loops de aprendizaje del sistema deben mejorar la precisión
  de sus estimaciones con el tiempo — eso es el meta-learning engine.

---

## 9. Contextualidad (experimentos de 3 rendijas, Kochen-Specker) — [DISEÑO]

**Fenómeno**: el resultado de medir una propiedad depende del CONTEXTO de la
medición (qué otras medidas se hacen junto). No existe un valor "preexistente"
independiente del contexto experimental. La regla de Born es "perfecta y huérfana"
(sin explicación profunda) pero funciona con precisión extraordinaria.

**Mapeo ByeBut**:
- **Un agente no tiene "capacidades" absolutas**: tiene capacidades EN CONTEXTO.
  El mismo agente rinde distinto según prompt, contexto, agente vecido.
  → Evaluar agentes en contexto real, no en benchmarks aislados.
- **El comportamiento de un subagente es relacional**: su output depende de qué
  otros agentes/inputs lo rodearon (contexto del swarm). Dos corridas del mismo
  agente con distinto contexto = experimentos distintos.
- **Aceptar reglas "huérfanas" que funcionan**: algunas heurísticas del sistema
  (scoring del portfolio, weights del pantheon) pueden no tener derivación
  profunda pero funcionar extremadamente bien — como la regla de Born.
  No todo necesita explicación para ser útil; necesita medición de que funciona.

---

## 10. La división 45/45 de los físicos — [META]

**Fenómeno**: en el centenario de la mecánica cuántica, la comunidad que mejor
conoce la teoría se dividió exactamente a la mitad sobre qué ES la función de
onda. Ni consenso ni resolución — coexistencia de interpretaciones.

**Mapeo ByeBut**:
- **No esperar consenso arquitectónico**: como los físicos, el sistema puede
  operar con interpretaciones coexistentes (varios modelos del mundo válidos).
  La pregunta no es "cuál es la correcta" sino "cuál predice mejor".
- **El experimento es el sistema**: ByeBut no necesita resolver la interpretación
  de la IA agéntica — necesita correr experimentos (duo-sim, prediction engine)
  que midan qué funciona. La teoría se valida por predicción, no por pureza.

---

## Síntesis: los 3 mecanismos extraordinarios para implementar

Ordenados por aplicabilidad inmediata:

| # | Mecanismo | Fenómeno fuente | Gap que ataca | Esfuerzo | Estado |
|---|-----------|-----------------|---------------|----------|--------|
| 1 | **Hechos relacionales en métricas** (tag por observador) | Wigner/Rovelli | B2 caller-vs-agent errors | Bajo — metadata en stats | ✅ 2026-12-14 |
| 2 | **Sondas por no-interacción** (detectar por ausencia de efecto) | Elitzur-Vaidman | Health checks, deadlock detection | Bajo — patrón de diseño | ⬜ pendiente |
| 3 | **Frecuencia de medición como hiperparámetro** | Zenón/anti-Zenón | Circuit breaker probes, prediction re-scoring, watchdogs | Medio — tuning + docs | ✅ 2026-12-14 (parcial) |

**Implementado #1** (`rust-autonomous-sidecar`): `publish_agent_outcome` sella
`payload.failure_kind` (`agent_error`/`caller_error`/`infra_error`/
`unclassified` vía `classify_failure_kind`) y `AgentStats` acumula
`failure_scopes`. `/capacity` y `/events` exponen `failure_scopes`,
`agent_faults`, `success_rate_attributable` y `capacity_pct_attributable`.
Bonus: `agent.failed`/`verification.rejected`/`handoff` ya no cuentan como
ejecuciones (antes duplicaban/contaminaban `executions`/`failures`).

**Implementado #3** (parcial): circuit breaker de `rustBridge.ts` ahora lee
`CIRCUIT_BREAKER_FAILURE_THRESHOLD`/`_SUCCESS_THRESHOLD`/`_TIMEOUT_MS`/
`_HALF_OPEN_CALLS`; umbral de recalibración predictiva lee
`BYEBUT_RECALIBRATION_THRESHOLD` (rust-sidecar + rust-prediction-sidecar).
Los schedulers Rust ya eran tunables (`BYEBUT_*_INTERVAL_SECS`). Pendiente:
auditoría de frecuencias óptimas por scheduler (experimento, no default).

Los tres comparten raíz: **la observación en un sistema multi-agente no es
pasiva — es una interacción que moldea lo observado**. Diseñar probes,
métricas y frecuencias de chequeo como decisiones de ingeniería conscientes,
no como defaults.
