> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Análisis de Worktrees - 2026-10-13

## Resumen Ejecutivo

Se analizaron dos worktrees activos con cambios significativos. **Recomendación: NO hacer merge automático**. Requiere revisión manual detallada y aprobación explícita.

## Worktree: rust-sidecar-alta-prioridad

### Estadísticas

- **563 archivos cambiados**
- **Net: -19,709 líneas** (limpieza de código)
- **10 commits** en el branch

### Tipo de Cambios

#### 1. **Limpieza y Formateo de Código Rust**

Ejemplo en `rust-sidecar/src/modules/co2_tracker.rs`:

- Reformateo de código (espacios, saltos de línea)
- Optimizaciones menores (ej: `div_ceil` → `(len + 1) / 2`)
- Corrección de clippy warnings
- Mejoras en formatting de TODOs

#### 2. **Mejoras en Frontend (ESG Dashboard)**

Ejemplo en `landing-next/src/app/dashboard/esg/components/Co2TrendChart.tsx`:

- Cambio de `AreaChart` a `LineChart` (mejor visualización)
- Simplificación de código (remoción de CustomTooltip custom)
- Mejoras en styling y loading states
- Optimización de generador de datos de tendencia

#### 3. **Fixes de Tests**

- Serialización de tests WS con OnceLock mutex (evitar flakiness en CI paralelo)
- Actualización de tests de webhook idempotency

#### 4. **Configuración y Scripts**

- Actualización de scripts de setup
- Agregado de directorio de configuración de desarrollo

### Commits Relevantes

````9b1279b4 fix(tests): serialize WS env-var tests with OnceLock mutex
d8fdcf20 fix(rust-sidecar): metrics Prometheus export, WS config from env
58622bfb feat(rust): implement approval strategy, real debt score
0630fe47 fix: implement CO2 tracker memory leak fixes with LRU cache
70ab2df3 fix: remove dead PredictionEngine field

```text
### Riesgos

- **Bajo**: Cambios principalmente de formatting y limpieza
- **Medio**: Cambios en lógica de frontend (charts) podrían afectar UX
- **Bajo**: Fixes de tests y configuración son seguros

### Recomendación

**Conditional Merge**: Los cambios de Rust (formatting, fixes, configuración) son seguros y deberían mergearse. Los cambios de frontend (charts) requieren revisión manual de UX antes de merge.

---

## Worktree: agents/generate-run-commands


- **3,385 archivos cambiados**
- **Net: -423,545 líneas** (clean-up masivo)
- **10 commits** en el branch


#### 1. **Eliminación de Documentación Obsoleta**

- Eliminación de `.harness/TASK_15_2_COMPLETION.md` (336 líneas)
- Eliminación de skills de Supabase duplicados
- Eliminación de workflows deshabilitados (`.disabled`)
- Eliminación de scripts de testing manuales

#### 2. **Ajustes de CI/CD**

Cambios en `.github/workflows/`:

- `node-version: '22'` → `node-version: '18'` (posible regressión)
- Eliminación de workflows duplicados o deshabilitados
- Simplificación de pipelines

#### 3. **Limpieza de Scripts**

- Eliminación de scripts de testing manual (`test-*.js`, `test-*.sh`)
- Eliminación de scripts de demo obsoletos
- Limpieza de archivos temporales


```0cc35aca feat(rust-sidecar): implement 5 superpowers
3ccbb715 feat(rust-sidecar): enhance websocket binary protocol
77e38226 feat(rust-sidecar): update intelligence-feed-poc
b890c7e5 feat(landing-next): enhance dashboard and auth
00a3abe9 test(scripts): harden smoke tests

```text

- **Alto**: Cambio de Node.js versión 22 → 18 en CI/CD podría causar regressions
- **Medio**: Eliminación de workflows deshabilitados podría ser irreversible
- **Bajo**: Eliminación de documentación obsoleta es segura
- **Medio**: Commits de features nuevos (superpowers, websocket binary protocol) necesitan revisión


**NO Merge Automático**: Este worktree tiene cambios muy agresivos que incluyen:

1. Downgrade de Node.js en CI (riesgo de regressions)
2. Commits de features nuevos que no están en main
3. Eliminación masiva de documentación

**Acción Requerida**: Revisión manual línea por línea de cada commit, especialmente los cambios de CI/CD y features nuevos.

---

## Plan de Acción Recomendado

### Opción A: Conservador (Recomendado)

1. **NO hacer merge automático** de ningún worktree
2. Crear branches de revisión temporales
3. Revisar cada commit manualmente
4. Aplicar cambios seguros cherry-pick a main
5. Eliminar worktrees después de merge manual

### Opción B: Parcial

1. **Merge rust-sidecar-alta-prioridad** (solo cambios de Rust formatting/fixes)
2. **Excluir cambios de frontend** (charts) de este merge
3. **NO merge agents/generate-run-commands** (demasiado agresivo)
4. Revisar agents/generate-run-commands manualmente

### Opción C: Agresivo (NO RECOMENDADO)

1. Merge ambos worktrees a main
2. Resolver conflictos automáticamente
3. **Riesgo alto**: Posible breakage de CI/CD y features

---

## Decisiones Pendientes

1. **Node.js versión en CI**: ¿Aceptar downgrade 22 → 18?
2. **Frontend charts**: ¿Aceptar cambios de AreaChart → LineChart?
3. **Features nuevos**: ¿Incluir superpowers y websocket binary protocol?
4. **Documentación**: ¿Eliminar documentación obsoleta o archivar?

---

## Próximos Pasos

1. [ ] Crear branches de revisión temporales
2. [ ] Revisar commits de rust-sidecar-alta-prioridad uno por uno
3. [ ] Revisar commits de agents/generate-run-commands uno por uno
4. [ ] Documentar qué cambios son seguros para merge
5. [ ] Presentar documento de decisión para aprobación manual
6. [ ] Cherry-pick cambios seguros a main
7. [ ] Eliminar worktrees después de merge

---

**Fecha de Análisis**: 2026-10-13
**Analista**: Devin AI Agent
**Estado**: Pendiente aprobación manual
````
