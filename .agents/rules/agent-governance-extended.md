# Gobernanza Extendida de Agentes (extraído de AGENTS.md §19–§22)

> **Creado:** 2026-12-30 22:43 UYT · Bleeding Edge, Actualización Dinámica, Matriz de Riesgo y Presión de Selección.

## 19. ESTRATEGIA DE BLEEDING EDGE

### Protocolo para dependencias < 3 días

1. Evaluación preliminar:
   - Repository activo (commits últimos 30 días)
   - Issues abiertos no críticos
   - Licencia compatible (MIT/Apache-2.0/BSD)
2. Prerequisitos:
   - Feature flag obligatorio: `FEATURE_{LIBRARY}_ENABLED=false`
   - Staging environment first (nunca prod directo)
   - Fallback definido si falla
3. Deadline:
   - Máximo 14 días para evaluar estabilidad
   - Si estable → mover a prod con flag ON
   - Si inestable → rollback y buscar alternativa

### Tech Radar

- `docs/TECH_RADAR.md` mantiene estado de tecnologías: ADOPT, TRIAL, ASSESS, HOLD
- Agente puede proponer "TRIAL" con justificación de 50-100 chars
- Trial = bleeding edge en staging con flag

### Prohibido en paths críticos

- Dependencias bleeding edge en paths críticos (auth, billing, PII) sin aprobación
- Bleeding edge sin feature flag
- Bleeding edge sin rollback plan

---

## 20. PROCESO DE ACTUALIZACIÓN DINÁMICA

### Feedback Loop de Agentes

Cuando un agente detecta que una regla:

- Frena desarrollo injustificadamente
- No tiene contexto del estado actual del repo
- Contradice herramientas modernas disponibles

Debe:

1. Crear issue en tracker con etiqueta `[AGENTS-MD-FEEDBACK]`
2. Documentar en `.harness/trace/agents-feedback/YYYY-MM-DD-id.md`:
   - Regla afectada (sección + línea)
   - Contexto del bloqueo
   - Propuesta de cambio (50-200 chars)
   - Evidencia (comandos, archivos, tests)

### Revisión Periódica

- Quincenal: revisión de feedback acumulado
- Mensual: auditoría de reglas obsoletas
- Trimestral: refactor mayor de AGENTS.md si necesario

### Criterios de Actualización

✅ Actualizar si:

- Drift factual (puerto, tabla, endpoint cambió)
- Feedback acumulado > 3 agentes en misma regla
- Nueva herramienta disponible que mejora DX > 20%
- Regla contradice capacidad de plataforma (ej: MCP tools)

❌ NO actualizar si:

- Reformulación estética ("suena mejor")
- Cambio de una vez sin acumulación de feedback
- Sin evidencia de mejora

### Auto-Evalución

Al final de cada sesión no trivial, el agente debe responder:

1. ¿Algún bloqueo de AGENTS.md fue innecesario?
2. ¿Alguna regla me faltó contexto crítico?
3. ¿Alguna regla debería ser más flexible?

Si responde "sí" a cualquiera → crear feedback log.

---

## 21. FRAMEWORK DE RIESGO DINÁMICO (AUTONOMÍA DE AGENTES)

### Principio

Cuando AGENTS.md no cubre un caso explícitamente, el agente evalúa riesgo y actúa según nivel calculado.

### Matriz de Riesgo

| Dimensión           | Bajo Riesgo (Autonomía Total) | Medio Riesgo (Autonomía Parcial) | Alto Riesgo (Pregunta Humano) |
| ------------------- | ----------------------------- | -------------------------------- | ----------------------------- |
| **Seguridad**       | Sin PII, sin auth             | PII en staging                   | PII en prod, auth bypass      |
| **Breaking Change** | Feature flag OFF              | Feature flag ON                  | Sin feature flag              |
| **Datos**           | Read-only                     | Write non-critical               | Write critical / delete       |
| **Billing**         | Sin impacto                   | Mock/sandbox                     | Pagos reales                  |
| **Performance**     | < 10% impacto                 | 10-30% impacto                   | > 30% impacto                 |
| **Scope**           | < 5 archivos                  | 5-15 archivos                    | > 15 archivos                 |
| **Dependencias**    | Stable (> 30 días)            | Bleeding edge con flag           | Bleeding edge sin flag        |

### Algoritmo de Decisión

```javascript
function decidirAcción(cambio) {
  riesgo = evaluarRiesgo(cambio); // Calcular score 0-10

  if (riesgo < 3) {
    // Bajo riesgo: autonomía total
    implementar();
    documentarEnDecisionLog();
    reportarPostHoc();
  } else if (riesgo < 7) {
    // Medio riesgo: autonomía parcial
    propuesta = generarPropuesta(cambio);
    si (humanoAceptaRápido(propuesta)) {
      implementar();
    } else {
      preguntarConOpciones();
    }
  } else {
    // Alto riesgo: pregunta obligatoria
    preguntarConOpciones();
  }
}
```

### Protocolo de Evaluación

**Para cada cambio no cubierto, el agente debe:**

1. **Detectar:** Este cambio está cubierto por AGENTS.md?
   - Sí → seguir regla existente
   - No → evaluar riesgo

2. **Evaluar:** Calcular score de riesgo (0-10)
   - Cada dimensión aporta 0-2 puntos
   - Score < 3 = bajo, 3-7 = medio, > 7 = alto

3. **Actuar:** Según nivel de riesgo
   - Bajo: implementar + decision log
   - Medio: propuesta rápida o pregunta
   - Alto: pregunta con opciones A/B/C

4. **Documentar:** Decision log en `.harness/trace/decisions/`
   - Regla que no cubría
   - Score de riesgo
   - Justificación
   - Acción tomada

### Ejemplos

- Caso 1: Agregar librería de utilidades (< 5KB, stable)
  - Riesgo: 1 (bajo)
  - Acción: Autonomía total → agregar + decision log

- Caso 2: Experimentar con nuevo framework en staging
  - Riesgo: 4 (medio)
  - Acción: Propuesta rápida con flag → si humano acepta en 1 msg, implementar

- Caso 3: Cambiar tabla canónica de DB
  - Riesgo: 9 (alto)
- Acción: Pregunta obligatoria con opciones y migration plan

### Fallback

Si el agente no puede calcular riesgo con confianza:

- Default: pregunta al humano
- Agregar tag `[RIESGO-DESCONOCIDO]` en feedback log

---

## 22. PRESIÓN DE SELECCIÓN (TODO TRABAJO DECLARA SU PROPÓSITO)

> Doctrina completa: `.agents/rules/selection-pressure.md`. Portfolio: `.harness/strategy/portfolio.json` (schema v2).

**Principio**: un sistema que evoluciona sin selección es entropía. Todo trabajo no trivial debe mapear a una `opportunity.id` del portfolio estratégico antes de ejecutarse.

- **4 objetivos ponderados**: revenue 30 / tracción 25 / funding ANII 25 / deuda técnica 20. North star metrics en el portfolio (primer cobro real, 50 familias piloto, ANII USD 50-80K, 0 incidentes P0).
- **Antes de ejecutar**: identificar la oportunidad que la tarea sirve. En el runtime Rust, `GET /api/v1/subagents/strategy` rankea oportunidades y cada `SubagentResult` incluye `strategy_assessment` (match, score, confidence).
- **Sin mapeo = entropía**: `confidence: "unmapped"` obliga a justificar en `.harness/trace/decisions/` o no seguir la cadena de `next_steps`.
- **Human-in-the-loop**: los agentes proponen; el humano promueve status y aprueba ejecución. `BYEBUT_STRATEGY_GATE=strict` (opt-in) bloquea tareas unmapped de agentes mutantes.
- **Ranking**: `node scripts/validate-strategy-portfolio.mjs --report`. `next_review_at` vencido = revisión obligatoria (re-score o `parked`/`retired`).

---

_Manual operativo — no roadmap. Actualizar solo cuando cambia una invariante._
_Revisión factual: 2026-12-19 (dieta): §1.1 comprimida (rutas/paneles/flags volátiles → `docs/MANUALES/`), §3 puertos → generated, paths muertos corregidos. Historial: 2026-10-13 revisión inicial, 2026-10-19 secciones 18-21, 2026-12-08 contexto usuario + §4.6._

