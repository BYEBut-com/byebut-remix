# Doctrina de Presión de Selección (Selection Pressure)

> **Regla permanente para todos los agentes y desarrolladores que trabajen en ByeBut.**
> Un sistema que evoluciona sin selección es entropía con buena documentación.
> Esta doctrina obliga a que todo trabajo declare su propósito estratégico antes de ejecutarse.

---

## 1. El Problema

El repo tiene ~30 subagentes, decenas de sidecars y cientos de módulos. Sin un criterio de selección, "todo es posible" y "nada es prioritario": los agentes generan trabajo que se auto-alimenta (descubrir → planificar → ejecutar → proponer más trabajo) sin que nadie verifique si eso acerca los objetivos de negocio.

La evolución sin selección natural no es progreso: es difusión.

## 2. La Función Objetivo

El portfolio `.harness/strategy/portfolio.json` define **cuatro objetivos ponderados**:

| Objetivo       | Peso | Métrica norte                                                                |
| -------------- | ---- | ---------------------------------------------------------------------------- |
| `revenue`      | 30   | Primer cobro real confirmado (suscripción familiar o licencia CodeCloneArmy) |
| `traction`     | 25   | 50 familias piloto activas                                                   |
| `funding_anii` | 25   | USD 50-80K aprobados                                                         |
| `tech_debt`    | 20   | 0 incidentes P0; deploy público estable                                      |

Cada oportunidad tiene `axes` (0-5 por objetivo) y el validador calcula el **score ponderado**:

```
score = (revenue×30 + traction×25 + funding×25 + debt×20) / 5   → escala 0-100
```

Consultar el ranking actual:

```powershell
node scripts/validate-strategy-portfolio.mjs --report
```

## 3. Reglas para Agentes

### 3.1 Toda tarea no trivial declara su oportunidad

Antes de ejecutar cualquier tarea que modifique código, docs de producto o infraestructura, el agente debe identificar a qué `opportunity.id` del portfolio sirve. Formatos aceptados:

- `POST /api/v1/subagents/execute` → `parameters.opportunity_id`
- `POST /api/v1/subagents/goal` → campo `opportunity_id`
- Sesión de agente de código → declararlo en el plan/contract antes de editar

### 3.2 Trabajo sin mapa = entropía

Si una tarea **no matchea ninguna oportunidad**, es señal de entropía, no de iniciativa:

- **Reportarla**: el resultado incluirá `strategy_assessment.confidence: "unmapped"`.
- **Justificarla**: si la tarea es genuinamente necesaria (bug crítico, seguridad, pedido explícito del humano), declararlo en el decision log de `.harness/trace/decisions/` con la razón.
- **No seguirla en cadena**: los `next_steps` de una tarea unmapped no se ejecutan automáticamente — requieren mapeo o aprobación humana.

### 3.3 Los agentes proponen, el humano decide

- Ningún agente promueve una oportunidad de status (`proposed` → `approved` → `implemented` → `verified`) por sí mismo.
- `human_approval_required: true` es la norma; `false` solo para mantenimiento trivial.
- `BYEBUT_STRATEGY_GATE=strict` permite bloquear tareas unmapped de agentes mutantes (CodeGeneration, Patch, WorkspaceWriter) — **opt-in**, el default es advisory.

### 3.4 Evidencia antes que claims

- `observed` < `inferred` < `proposed` < `validated`. Solo `validated` (test reproducible o experimento) permite status `verified`.
- Una idea en el portfolio no es una capacidad. Un endpoint que responde no es una feature que funciona.
- Las métricas norte (`north_star_metrics`) se actualizan con datos reales, nunca estimados sin marcar.

### 3.5 Caducidad = señal

`next_review_at` vencido es una alarma: la oportunidad se revisa, se re-scorea o se pasa a `parked`/`retired`. Una oportunidad que nadie revisa es entropía acumulada.

## 4. Qué NO hacer

- ❌ Crear oportunidades nuevas sin `match_terms` y `axes` — el schema v2 lo rechaza.
- ❌ Subir `axes` para "vender" una idea — el score mide impacto estratégico, no entusiasmo.
- ❌ Usar el score para auto-ejecutar — el score **ordena la conversación**, no autoriza el trabajo.
- ❌ Dejar `next_review_at` siempre a +6 meses — la revisión es el mecanismo de selección.

## 5. Referencias

- Portfolio + schema: `.harness/strategy/portfolio.json`, `portfolio.schema.json`
- Validador + ranking: `scripts/validate-strategy-portfolio.mjs`
- Doctrina de monetización (precios/paywalls): `.agents/rules/monetization-doctrine.md`
- Runtime: `rust-autonomous-sidecar/src/subagents/strategy_gate.rs`
