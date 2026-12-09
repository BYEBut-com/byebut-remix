# Panteón Fractal — Arquitectura de Agentes con Identidad y Composición Recursiva

> Estado: **Fases 1, 1b, 3 y 5 IMPLEMENTADAS** (2026-12-09) — `pantheon.rs`
>
> - campo `pantheon` en `/contracts` + `GET /api/v1/subagents/pantheon` +
>   Observador de fallos "Lynceus" (`spawn_failure_observer` en main.rs) +
>   composición fractal `composites.rs` (`MAX_DEPTH=3`, budget decreciente,
>   compuestos anidados) + generador de agentes `scripts/agent-forge.mjs`
>   (emite las 3 capas: handler Rust + `AgentContract` + `PantheonEntry` +
>   wiring en `mod.rs`). Resta: **Fase 4** (frontmatter `uses:` en skills).
>   Origen: pedido del operador — agentes con nombre propio
>   (mitología/filosofía/ciencia), estructura fractal, automatización de la
>   creación de aplicaciones, preocupación por peso/latencia.

---

## 0. Esquema visual — quién llama a quién (implementado + propuesto)

```
                        ┌──────────────────────────────────────────────┐
                        │              OPERADOR / USUARIO               │
                        └──────────────────┬───────────────────────────┘
                                           │  texto / goal / task
                                           ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ ZEUS — SubagentOrchestrator  (:8084, rust-autonomous-sidecar)                │
│   POST /api/v1/subagents/execute                                             │
│   POST /api/v1/subagents/compose        ← compone pipelines (1 nivel hoy)    │
│   POST /api/v1/subagents/duo             ← Sócrates: proposer↔verifier       │
│   GET  /api/v1/subagents/pantheon        ← ÍNDICE LIVIANO (Fase 1 ✅)        │
│   GET  /api/v1/subagents/contracts       ← contratos + stats + pantheon ✅   │
└───────┬─────────────────────────────────────────────────────────────────────┘
        │ enruta por task_type / agent_name
        │ (resolve_agent_with_prediction + PredictionBridge :8087)
        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ NIVEL 3 — FIGURAS (pantheon.rs, ~10KB en memoria)                            │
│   agent → { figure, domain }   ej: PlanningAgent → Atenea / estrategia       │
│   dominios: estrategia, prediccion, seguridad, forja, revision, memoria,     │
│   docs, descubrimiento, analisis, testing, sanacion, evolucion, producto...  │
└───────┬─────────────────────────────────────────────────────────────────────┘
        │ si la celda no resuelve → fallback / escalates_to (Fase 3)
        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ NIVEL 2 — CONTRATOS (agent_contracts.rs → GET /contracts)                    │
│   task_types, inputs, outputs, write_scope, fallback, energy budget         │
└───────┬─────────────────────────────────────────────────────────────────────┘
        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ NIVEL 1 — CUERPOS (subagents/*.rs, sidecars :8080-:8092, skills .agents/)    │
│                                                                             │
│  CÉLULAS (read_only/deterministas):          COMPUESTOS (delegan):          │
│   Perseo  RepoInspectorAgent                   Sócrates  Duo Engine         │
│   Ícaro   AutoDiscoveryAgent                   Dédalo    WorkflowAgent      │
│   Tales   GapAnalyzerAgent                     Iris      GuardianBriefing   │
│   ...                                          Atenea    PlanningAgent      │
│                                                                             │
│  delegates_http → otros sidecars:                                              │
│   Hermes  ContextBroker → event bus / LLM :8092                              │
│   Argos   BrowserAgent  → Playwright headless                                │
│   Anubis  CasinoGameAgent → game-dev :8090                                   │
│   Einstein FusionDelegate → providers LLM remotos                            │
└─────────────────────────────────────────────────────────────────────────────┘
        │ aprendizaje (loop cerrado, ya vivo)
        ▼
  learning_hook → :8080 /api/v1/learning/metrics → battery RAG canónica
  (conocimiento reusable — el agente es el NOMBRE, la sabiduría se consulta)
```

### El Observador — Lynceus (IMPLEMENTADO 2026-12-09)

El "observador en tiempo real" que mira el chat, pero adentro del código.
No es un agente del registry: es un **subscriber del event hub** que
reacciona a fallos y delega en caliente, fire-and-forget.

```
  agente X ejecuta → falla
        │  publish_agent_failed → evento `agent.failed` al hub
        ▼
  LYNCEUS (spawn_failure_observer, main.rs)
        │  ¿guards? rate limit 6/min · cooldown 120s por (agente,error)
        │  cap 3 delegaciones/hora por agente · nunca delega a sí mismo
        ▼
  observer_fixer_for(X, error) → dominio panteón de X → fixer
        │  ej: forja+rustc → CompilerFixAgent · seguridad → SecurityAgent
        │      docs → DocFreshnessAgent · default → AutoRepairAgent
        ▼
  orchestrator.execute_for_agent(fixer, params{observer_delegated,
  source_agent, source_error, source_task_id, repo})
        │  fire-and-forget: no espera devolución; el resultado del fixer
        │  publica su propio agent.completed/failed → alimenta learning
        ▼
  ¿el fixer también falla? → el mismo observador lo ve, con los mismos
  guards (cooldown + cap por agente) → no hay loop infinito.
```

- **Eventos escuchados**: `agent.failed`, `verification.rejected`.
- **Env**: `BYEBUT_OBSERVER=off` (kill-switch), `BYEBUT_OBSERVER_MAX_PER_MIN`
  (default 6), `BYEBUT_OBSERVER_COOLDOWN_SECS` (default 120),
  `BYEBUT_OBSERVER_MAX_PER_AGENT_HOUR` (default 3).
- **Figura**: Lynceus — el Argonauta de ojos de lince, el que ve lo que
  los demás no ven. No está en `PANTHEON` porque no es un agente
  ejecutable del registry: es infraestructura reactiva.
- **Honestidad**: clasifica por dominio + keywords de error (rustc,
  compile, cargo → CompilerFixAgent). No "entiende" el error como un LLM;
  para eso está el siguiente paso natural — usar DiffReviewAgent/LLM para
  clasificar fallos ambiguos antes de delegar.

### El resolver generalizado (tu pregunta: ¿sirve para más cosas?)

Sí — y es la pieza clave. El "resolver" no es solo para skills: es el mismo
principio en los 3 niveles:

| Nivel   | Resolver                                                                        | Qué resuelve              |
| ------- | ------------------------------------------------------------------------------- | ------------------------- |
| Skill   | frontmatter `uses:` → expande skills requeridos antes de inyectar contexto      | Qué SABER antes de actuar |
| Agente  | `task_type`/`agent_name` → `AgentRegistry` + `contract_for` → handler           | QUIÉN ejecuta             |
| Dominio | `figure.domain` + `fallback`/`escalates_to` → siguiente nivel del mismo dominio | A QUIÉN escalar si falla  |

Ejemplo concreto del flujo completo:

```
Vos: "generame una feature de billing en la app X"
  → ZEUS recibe goal
  → ATENEA (PlanningAgent) descompone en pasos        [estrategia]
  → cada paso se enruta por task_type:
       "escribir código"      → HEFESTO (CodeGenerationAgent)  [forja]
       "validar el diff"      → ARTEMISA (DiffReviewAgent)     [revision]
       "correr tests"         → GAUSS (UnitTestAgent)          [testing]
       "si falla el build"    → IMHOTEP (AutoRepairAgent)      [sanacion]
  → APOLLO (PredictionsAgent) predijo duración/confidence antes;
    NÉMESIS (PredictionValidationAgent) mide el error después → battery
  → si HEFESTO no puede: fallback del contrato → siguiente nivel
    del dominio forja (CompilerFix → PatchAgent) → si agota budget,
    escala a IRIS (GuardianBriefing) que te avisa a vos
```

La regla de escalado que describiste en el audio ya existe como `fallback`
en cada contrato; el fractal la convierte en cadena por dominio:
**celda → órgano → sistema → panteón → humano**.

## 1. Veredicto de factibilidad (honesto)

**Sí es factible, y conviene.** Pero con un matiz importante: no hay que
_inventar_ la arquitectura — hay que **formalizar la que ya existe a medias**.

Lo que YA tenés en disco:

| Pieza del fractal                           | Ya existe como                                                                                          |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Composición de agentes (agente → pipeline)  | `POST /api/v1/subagents/compose` + presets (`health_audit`, `docs_cycle`, `repo_audit`, `full_quality`) |
| Agentes que se verifican entre sí (diálogo) | Duo Engine (`DUO_PAIRS`, `task_type: duo_*`)                                                            |
| Contrato declarativo por agente             | `agent_contracts.rs::CONTRACTS` → `GET /api/v1/subagents/contracts` (53 agentes)                        |
| Presupuesto de energía por ejecución        | `EnergyBudget` (mismo archivo)                                                                          |
| Agentes que delegan a servicios             | `write_scope=delegates_http` (BrowserAgent, CasinoGameAgent, etc.)                                      |
| Conocimiento liviano reutilizable           | skills `.agents/skills/*/SKILL.md` + battery RAG `.agents/training/canonical/`                          |

Lo que FALTABA para que sea fractal de verdad (estado al 2026-12-09):

1. ~~**Recursión acotada**~~ → ✅ `composites.rs`: compuestos que contienen
   compuestos, `MAX_DEPTH=3`, `budget_share` decreciente por nivel.
2. ~~**Capa de identidad**~~ → ✅ `pantheon.rs`: 68 agentes con figura +
   dominio, `GET /api/v1/subagents/pantheon` como índice liviano.
3. ~~**Generador**~~ → ✅ `scripts/agent-forge.mjs`: dado un spec JSON emite
   handler Rust + contrato + entrada de panteón + wiring (4 archivos
   patcheados con anchors estrictos, dry-run por defecto).
4. **Pendiente**: frontmatter `uses:` en skills + resolver (Fase 4).

Conclusión: vale la pena porque el 70% de la infraestructura ya está y el
costo marginal es bajo. El riesgo real no es técnico sino de **orden**:
sin reglas de cuándo un agente es celda vs. compuesto, en 3 meses son 200
agentes inmanejables. Por eso este doc define esas reglas primero.

---

## 2. Las tres capas (código dentro de código)

Cada agente del panteón se define en **tres niveles de resolución**, de
más liviano a más pesado. La clave del pedido del operador: el nivel liviano
resuelve el 90% de los casos y solo escala al pesado cuando no puede.

```
┌─────────────────────────────────────────────────────────┐
│ NIVEL 3 — PANTEÓN (identidad)                           │
│   SKILL.md / frontmatter: nombre, dominio, límites,     │
│   "a quién escalar si no puedo". Peso: ~2KB.            │
│   Se carga SIEMPRE (es lo que el router ve primero).    │
├─────────────────────────────────────────────────────────┤
│ NIVEL 2 — CONTRATO (comportamiento)                     │
│   agent_contracts.rs: task_types, inputs, outputs,      │
│   write_scope, fallback, references.                     │
│   Se carga al enrutarse una task.                       │
├─────────────────────────────────────────────────────────┤
│ NIVEL 1 — EJECUCIÓN (cuerpo)                            │
│   Rust handler / skill / sidecar delegate.              │
│   Solo se carga cuando el agente realmente corre.       │
└─────────────────────────────────────────────────────────┘
```

**Por qué esto responde tu preocupación de peso/latencia**: el router nunca
carga los 53 cuerpos. Carga un índice del panteón (los ~53 nombres +
dominios, unos pocos KB) y recién baja al cuerpo del agente elegido. Los
agentes compuestos (fractal) son **declamaciones** (quiénes me componen),
no código duplicado — un "Zeus" no contiene a Atenea, _referencia_ a Atenea.

### Regla de escalado (la que describiste en el audio)

> "el más pendejo hace el pedido habitual, pero si no sabe resolverlo, el
> otro tiene todas las capacidades de resolución"

Eso ya existe como mecanismo: `fallback` en `AgentContract` +
`resolve_agent_with_prediction` en el orchestrator. El fractal lo
generaliza: **cada agente declara `escalates_to`** (su nivel superior del
mismo dominio). Si el celda falla o su confidence < umbral, escala al
compuesto del dominio; si el compuesto agota su budget, escala al panteón
(GuardianBriefingAgent como "último recurso humano").

---

## 3. Estructura fractal propuesta

### 3.1 Tipos de agente

| Tipo        | Qué es                                                   | Ejemplo                                                                 |
| ----------- | -------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Celda**   | Atómico, una responsabilidad, determinista o LLM acotado | `UnitTestAgent`, `RepoInspectorAgent`                                   |
| **Órgano**  | Compone celdas del mismo dominio en un pipeline          | `codegen-verify` (CodeGeneration + DiffReview + UnitTest + CompilerFix) |
| **Sistema** | Compone órganos de dominios distintos                    | `full_quality` (security + docs + tests + wiring)                       |
| **Panteón** | Identidad + reglas de escalado sobre un sistema          | " Hefesto" (forja de código)                                            |

Regla fractal: **un Sistema puede invocar a otro Sistema**, hasta
`MAX_DEPTH = 3`. A cada nivel el `EnergyBudget` se multiplica por 0.5 —
el nivel profundo tiene la mitad del presupuesto del nivel que lo invocó.
Esto garantiza que la recursión siempre termina y el costo total está
acotado de antemano.

### 3.2 Dónde vive cada cosa

- **Identidad (nombre, dominio, bio corta)**: nuevo archivo
  `rust-autonomous-sidecar/src/pantheon.rs` — tabla `PANTHEON` paralela a
  `CONTRACTS`, o mejor: **un campo `pantheon: Option<&'static str>` dentro
  de `AgentContract`** para que contrato e identidad nunca se desincronicen
  (un solo commit, un solo test de cobertura).
- **Composición**: extender `DUO_PAIRS`/`compose` a un registro
  `COMPOSITES: &[CompositeAgent]` declarativo:
  `{ name, pantheon_name, members: &[&str], max_depth, budget_share }`.
- **Conocimiento profundo**: NO en el agente — en la battery RAG
  (`.agents/training/canonical/`) y skills. El agente es el _nombre_;
  la _sabiduría_ es consultable y se actualiza sin tocar código.
  Esto responde tu punto de "documentos que se actualizan real time":
  los docs pesados nunca se cargan en el hot path; el agente consulta
  la battery (liviana, indexada) o escala a DocFreshnessAgent si el
  conocimiento está stale.

### 3.3 Skills dentro de skills

Hoy `SKILL.md` es instructivo (markdown que un agente IDE lee). No hay
composición nativa, pero se puede agregar **frontmatter `uses:`**:

```yaml
---
name: byebut-excellence
uses: [byebut-nervio, byebut-duo] # ← nuevo, opt-in
---
```

Un resolver chico (script o función en el orchestrator) expande `uses`
antes de inyectar el skill al contexto. Costo: cero en runtime si no se
usa; el skill sigue pesando 2KB. **Recomendación**: skills = nivel 3
(contexto), agentes = niveles 1-2 (ejecución). No mezclar: un skill no
ejecuta, instruye.

---

## 4. Panteón propuesto (roster)

Regla de naming: **el nombre técnico NO cambia** (`DiffReviewAgent` sigue
siendo el ID en APIs, contracts, logs). El nombre mitológico es un
**alias de display** + el `domain` que gobierna. Razón: romper los IDs
implicaría tocar 53 contratos, probes, dashboards y trazas — costo enorme,
beneficio cero. La identidad se gana en la capa 3, que es la que se lee.

### Olimpo (gobernanza y orquestación)

| Nombre       | Dominio                                                       | Agentes que lo portan                                     |
| ------------ | ------------------------------------------------------------- | --------------------------------------------------------- |
| **Zeus**     | Orquestación suprema (no es agente: es el orchestrator mismo) | `SubagentOrchestrator`                                    |
| **Atenea**   | Estrategia y planificación                                    | `PlanningAgent`                                           |
| **Apolo**    | Predicción y oráculos                                         | `PredictionsAgent`, `PredictionValidationAgent`           |
| **Ares**     | Guerra/defensa                                                | `SecurityAgent`, `SecurityTestAgent`, `UptimeSentryAgent` |
| **Hermes**   | Mensajería y comercio entre agentes                           | `ContextBrokerAgent`, event bus, Nervio                   |
| **Hefesto**  | Forja (construcción de código)                                | `CodeGenerationAgent`, `CompilerFixAgent`, `PatchAgent`   |
| **Artemisa** | Caza/verificación precisa                                     | `DiffReviewAgent`, `DocsVerifierAgent`                    |
| **Dionisio** | Creatividad                                                   | `CreativityAgent`                                         |

### Filósofos y científicos (ejecución y verdad)

| Nombre          | Dominio                                      | Agentes                                                |
| --------------- | -------------------------------------------- | ------------------------------------------------------ |
| **Sócrates**    | Diálogo y refutación (duo proposer↔verifier) | Duo Engine completo                                    |
| **Platón**      | Contratos e ideas puras (schema)             | `AgentContract` layer                                  |
| **Aristóteles** | Categorización y taxonomía                   | `task_types` routing, `AgentRegistry`                  |
| **Descartes**   | Duda metódica / verificación escéptica       | `GroundTruthAgent`, `WiringAuditAgent`                 |
| **Arquímedes**  | Ingeniería y mecánica de precisión           | `MigrationValidatorAgent`, `IntegrationTestAgent`      |
| **Galileo**     | Observación experimental                     | `BrowserAgent`, `E2ETestAgent`, `PerformanceTestAgent` |
| **Lovelace**    | Primera programadora — generación de código  | `CodeGenerationAgent`, `OutputTransformerAgent`        |
| **Turing**      | Lógica y computación                         | `CompilerFixAgent`, `TestExecutionAgent`               |
| **Tesla**       | Energía y potencia                           | `EnergyBudget`, battery RAG, `rust-prediction-sidecar` |
| **Darwin**      | Evolución y adaptación                       | learning hooks, `ImprovementDiscoveryAgent`            |
| **Kepler**      | Órbitas y predicción de trayectorias         | `PredictionsAgent`, `ChronosAgent`                     |
| **Gauss**       | Precisión y convergencia numérica            | `UnitTestAgent`, `PerformanceTestAgent`                |
| **Einstein**    | Unificación de fuerzas                       | `FusionDelegateAgent` (fusiona providers LLM)          |

### Egipcios y otros (dominios de producto)

| Nombre              | Dominio                                   | Agentes                                                      |
| ------------------- | ----------------------------------------- | ------------------------------------------------------------ |
| **Imhotep**         | El médico-arquitecto: cura código enfermo | `AutoRepairAgent`, `WarningCleanerAgent`, `DebtTrackerAgent` |
| **Cleopatra**       | Estratega de mercados                     | `MarketAgent`, `InsightsAgent`                               |
| **Tutankamón**      | El tesoro: valor y monetización           | `RevenueValidatorAgent`                                      |
| **Ramsés**          | El constructor de monumentos: builds      | `ChronosAgent`, builds BICC                                  |
| **Hipatia**         | Astrónoma-matemática: análisis profundo   | `CodeAnalysisAgent`, `SemanticReviewAgent`                   |
| **Tales de Mileto** | Medición y descomposición del problema    | `GapAnalyzerAgent`, `AssetDiscoveryAgent`                    |

> Nombres como "Zeus"/"Sócrates" que agrupan varios agentes son **figuras
> del panteón**, no agentes nuevos: el agente sigue teniendo su nombre
> técnico y el panteón le da la figura a la que pertenece. Cuando haya
> agentes nuevos sin equivalente, se agregan a `PANTHEON` — la mitología
> tiene espacio para infinitos (cada dominio puede tener su panteón:
> nórdico para seguridad, egipcio para producto, etc.).

---

## 5. Plan de implementación por fases

| Fase                   | Qué                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Costo | Riesgo                                                                 | Estado                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------------------------------------------------------------------- | ------------------------- |
| **0 — Este doc**       | Propuesta aprobada por el operador                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | hecho | —                                                                      | ✅                        |
| **1 — Identidad**      | `src/pantheon.rs` con tabla `PANTHEON` (agente→figura+dominio, 56 agentes); campo `pantheon{figure,domain}` en `GET /contracts`; `GET /api/v1/subagents/pantheon` (índice liviano agent+figure+domain+task_types); tests de cobertura forzada (todo contrato tiene figura, sin duplicados, sin huérfanos)                                                                                                                                                                                                                                                                                   | Bajo  | Mínimo — aditivo                                                       | ✅ 2026-12-09             |
| **1b — Observador**    | `spawn_failure_observer()` en main.rs — subscriber del event hub que delega reparaciones en caliente (`agent.failed`/`verification.rejected` → fixer por dominio panteón). Guards: rate limit, cooldown, cap/hora, nunca auto-delega. Env: `BYEBUT_OBSERVER*`                                                                                                                                                                                                                                                                                                                               | Medio | Loops — mitigado por guards                                            | ✅ 2026-12-09             |
| **3 — Compuestos**     | `src/composites.rs` — registro `COMPOSITES` declarativo (compuesto puede contener compuestos), `MAX_DEPTH=3`, `budget_share` decreciente por nivel, resolución a pasos hoja con `composite_depth`/`composite_path`/`budget_share` inyectados. `POST /compose {"composite":"<name>"}` + `GET /composites`. 4 compuestos semilla: saneamiento, forja_pipeline, auditoria_total, forja_con_reparacion (anidado, 7 hojas)                                                                                                                                                                       | Medio | Recursión — mitigada por depth cap + tests de ciclos                   | ✅ 2026-12-09             |
| **2 — Índice liviano** | Endpoint `GET /api/v1/subagents/pantheon` que devuelve SOLO nombre+dominio+task_types (sin bodies): el "mapa del panteón" que el router carga siempre. Cache en memoria                                                                                                                                                                                                                                                                                                                                                                                                                     | Bajo  | Mínimo                                                                 | ✅ (hecho junto a Fase 1) |
| **4 — Skill `uses:`**  | Frontmatter + resolver en skill-forge y en el loader de skills del IDE                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Bajo  | Bajo                                                                   | ⏳ pendiente              |
| **5 — Generador**      | `scripts/agent-forge.mjs` — dado un spec JSON (agent_name, figure, domain, purpose, task_types, write_scope, limits, fallback) emite: (1) `subagents/<snake>_agent.rs` con impl `Subagent` completa, (2) `AgentContract` en `agent_contracts.rs`, (3) `PantheonEntry` en `pantheon.rs`, (4) wiring en `mod.rs` (`pub mod` ordenado + registry keywords + routing + `agents.insert`). Dry-run por defecto, `--write` patchea con anchors estrictos (si un anchor no matchea, reporta y no corrompe). Verificado end-to-end: `OracleScribeAgent` generado → compila + cobertura panteón verde | Medio | El generador es la parte "fractal" visible: un agente que crea agentes | ✅ 2026-12-09             |

**Lo que NO recomiendo hacer**: renombrar los 53 IDs técnicos, meter la
sabiduría de los agentes en prompts gigantes, o hacer recursión sin depth
cap. Las tres cosas rompen lo que ya funciona.

---

## 6. Respuesta a "¿vale la pena?"

Sí, por una razón concreta: **ya pagaste el costo de la parte difícil**
(orchestrator, contracts, compose, duo, energy budget, RAG battery). Lo
que falta es la capa de identidad y la recursión acotada — trabajo de
días, no de meses. Y el beneficio es real: cuando el swarm tenga 150+
agentes, un índice de panteón de 10KB es lo único que hace que el sistema
sea navegable — para vos, para los agentes, y para el briefing
(GUARDIAN/Ares puede decir "Hefesto está herido" en vez de
"CodeGenerationAgent: error 500").

Lo que sí te advierto: el nombre mitológico es **espejismo si no viene
acompañado de la estructura**. Zeus sin presupuesto y sin escalado es
solo un alias. Por eso las fases 1-3 van antes que cualquier "renombre"
masivo.

---

## 7. Decisiones tomadas y pendientes

**Tomadas (2026-12-09)**:

- ✅ Roster aprobado por el operador ("está espectacular").
- ✅ `pantheon` como **tabla separada** `pantheon.rs`, NO campo en
  `AgentContract`: agregar un campo obligatorio a `AgentContract` obligaba
  a tocar los 56 literales de `CONTRACTS` en el mismo commit; la tabla
  paralela da la misma trazabilidad con diff mínimo y el test de
  cobertura (`pantheon_covers_all_contracts` + `pantheon_has_no_unknown_agents`)
  garantiza que nunca se desincronicen.
- ✅ `GET /api/v1/subagents/pantheon` = índice liviano (agent+figure+
  domain+task_types) — el "mapa" del nivel 3.
- ✅ El mapeo real figura↔agente vive en `rust-autonomous-sidecar/src/
pantheon.rs` (56 agentes). La tabla de la sección 4 es el roster por
  dominio; las asignaciones finas (qué agente lleva qué figura) pueden
  divergir — manda el código.

**Pendientes**:

1. Fase 4 — frontmatter `uses:` en skills + resolver (el resolver sirve
   para skills, agentes y dominios: mismo principio en 3 niveles).

**Nota Fase 5**: el primer agente forjado fue `OracleScribeAgent` (Toth,
docs) — escriba de decisiones que persiste actas en `docs/decisions/`.
Verificado EN VIVO (2026-12-09): `POST /execute` → gate VC ✅ → gate de
aprobación humana (`workspace_write` → `pending_approval` →
`repair-approvals/{id}/decision approve` re-ejecuta) → gate Nervio
(write-intent: hay que declarar `write_paths` en parameters o el fail-
closed lo rechaza) → acta escrita. Doble/triple capa de seguridad real.
