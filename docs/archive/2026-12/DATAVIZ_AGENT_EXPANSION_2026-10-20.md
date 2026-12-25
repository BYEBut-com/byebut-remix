> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# DataVizAgent Expansion - Documentación de Cambios

**Fecha**: 2026-10-20
**Objetivo**: Expandir DataVizAgent para optimizar TODOS los dashboards verticales y la landing principal

## Resumen de Cambios

### 1. Archivo: `rust-sidecar/src/autonomous/subagents/dataviz.rs`

#### 1.1 Nuevo Enum: `OptimizationFocus`

````rust
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OptimizationFocus {
    Accessibility,  // Optimizar accesibilidad (WCAG AA)
    Performance,    // Optimizar performance
    Design,         // Optimizar diseño y estilos
    All,            // Optimizar todo (accesibilidad + performance + diseño)
}

```text
#### 1.2 Nuevos Tipos de Tarea en `DataVizTaskType`

- `OptimizeDashboardGeneric`: Optimizar cualquier dashboard vertical
- `OptimizeLanding`: Optimizar la landing principal

#### 1.3 Nuevo Método: `optimize_dashboard_generic()`

Optimiza cualquier dashboard vertical con foco específico:

- **Parámetros**:
  - `dashboard_path: &str` - Ruta del dashboard
  - `focus: OptimizationFocus` - Foco de optimización
- **Lógica**:
  1. Analiza deuda visual
  2. Filtra componentes según foco (accesibilidad, performance, diseño, o todo)
  3. Mejora componentes con deuda relevante
  4. Re-analiza para medir mejora
  5. Retorna métricas de optimización

#### 1.4 Nuevo Método: `optimize_landing()`

Optimiza la landing principal (hero, benefits, ecosystem, pricing, etc.):

- **Parámetros**:
  - `focus: OptimizationFocus` - Foco de optimización
- **Lógica**:
  1. Analiza deuda visual en `landing-next/src/app`
  2. Filtra componentes de landing (page.tsx, hero, benefits, ecosystem, pricing)
  3. Aplica mejoras según foco
  4. Retorna métricas de optimización

#### 1.5 Actualización del método `execute()`

Nuevos casos de manejo:

- `OptimizeDashboardGeneric`: Parámetros `dashboard_path` y `focus`
- `OptimizeLanding`: Parámetro `focus`

#### 1.6 Actualización de `capabilities()`

Nuevas capacidades agregadas:

- `optimize_dashboard_generic`
- `optimize_landing`
- `optimize_family_dashboard`
- `optimize_school_dashboard`
- `optimize_enterprise_dashboard`
- `optimize_healthcare_dashboard`
- `optimize_government_dashboard`
- `optimize_retail_dashboard`
- `optimize_casino_dashboard`
- `optimize_video_studio_dashboard`
- `optimize_esg_certificates_dashboard`
- `optimize_wallet_dashboard`
- `optimize_carbon_dashboard`
- `optimize_nft_dashboard`
- `optimize_marketplace_dashboard`
- `optimize_billing_dashboard`
- `optimize_devices_dashboard`
- `optimize_settings_dashboard`

### 2. Archivo: `rust-sidecar/src/modules/ai_orchestrator/subagent_integration.rs`

#### 2.1 Actualización de `delegate_dataviz_task()`

Nueva lógica de detección:

- **Landing Detection**: Detecta "landing" + "optimizar/optimize"
- **Dashboard Vertical Detection**: Detecta keywords de todos los dashboards verticales
- **Focus Detection**: Detecta foco (accesibilidad/accessibility, performance, diseño/design, default: all)

**Dashboards Verticales Soportados**:

- family, school, enterprise, healthcare, government
- retail, casino, video-studio, esg, esg-certificates
- wallet, carbon, nft, marketplace, billing, devices, settings

**Ejemplo de uso**:

```"optimizar el dashboard de enterprise con foco en accesibilidad"
→ delegate_dataviz_task() detecta:

  - task: "optimize_dashboard_generic"
  - dashboard_path: "landing-next/src/app/dashboard/enterprise"
  - focus: "accessibility"

```text
### 3. Archivo: `rust-sidecar/src/modules/ai_orchestrator/decision_engine.rs`

#### 3.1 Expansión de Keywords de Data Visualization

Nuevas keywords agregadas para detección:

- Todos los dashboards verticales (family, school, enterprise, etc.)
- Landing y sus secciones (hero, benefits, ecosystem, pricing)
- Palabras clave de optimización (optimize, optimizar, accesibilidad, accessibility, performance, diseño, design)

#### 3.2 Detección de Dominio Específico

Ahora detecta automáticamente el dominio:

- Si contiene "landing" → detected_domain: "landing"
- Si contiene "family" → detected_domain: "family"
- Si contiene "school" → detected_domain: "school"
- ... (para todos los dashboards verticales)

## Ejemplos de Uso

### Ejemplo 1: Optimizar Dashboard de Familia

```rust
let task = Task::new(
    "optimize_dashboard_generic",
    serde_json::json!({
        "dashboard_path": "landing-next/src/app/dashboard/family",
        "focus": "accessibility"
    }),
    2
);

```text
### Ejemplo 2: Optimizar Landing Principal

```rust
let task = Task::new(
    "optimize_landing",
    serde_json::json!({
        "focus": "all"
    }),
    2
);

```text
### Ejemplo 3: Optimizar Dashboard de Healthcare con Foco en Performance

```rust
let task = Task::new(
    "optimize_dashboard_generic",
    serde_json::json!({
        "dashboard_path": "landing-next/src/app/dashboard/healthcare",
        "focus": "performance"
    }),
    2
);

```text
## Cohesión con el Sistema

1. **SubagentOrchestrator**: El DataVizAgent se registra automáticamente con sus nuevas capacidades
2. **AIOrchestrator**: A través de SubagentIntegration, delega tareas al DataVizAgent
3. **DecisionEngine**: Detecta automáticamente las intenciones de optimización de dashboards
4. **TypeScriptAnalyzer**: Analiza deuda visual en componentes Next.js/TypeScript
5. **FrontendGeneratorAgent**: Mejora componentes existentes según el foco

## Próximos Pasos Sugeridos

1. **Testing**: Crear tests unitarios para `optimize_dashboard_generic()` y `optimize_landing()`
2. **Integration Tests**: Verificar la integración end-to-end con SubagentOrchestrator
3. **Metrics**: Agregar métricas específicas de optimización por vertical
4. **Learning**: Registrar patrones exitosos en UniversalKnowledgeGraph
5. **UI**: Agregar controles en el IDE para ejecutar optimizaciones específicas

## Estado de Implementación

- ✅ Enum `OptimizationFocus` agregado
- ✅ Método `optimize_dashboard_generic()` implementado
- ✅ Método `optimize_landing()` implementado
- ✅ Método `execute()` actualizado con nuevos tipos de tarea
- ✅ Capacidades del subagente actualizadas
- ✅ SubagentIntegration actualizado para delegar nuevos tipos de tareas
- ✅ DecisionEngine actualizado para detectar keywords de todos los dashboards
- ✅ Compilación exitosa (cargo check pasa)
- ✅ Cohesión mantenida con el resto del sistema

## Notas Técnicas

- **VisualDebtType Matching**: Se usa `matches!` en lugar de `to_string()` para evitar errores de compilación
- **Focus Filtering**: Cada foco filtra tipos de deuda específicos de `VisualDebtType`
- **Landing Components**: Se filtran componentes que contienen "landing-next/src/app" y keywords de landing
- **Default Focus**: Si no se especifica foco, usa `OptimizationFocus::All`

## Archivos Modificados

1. `rust-sidecar/src/autonomous/subagents/dataviz.rs` - Core del DataVizAgent
2. `rust-sidecar/src/modules/ai_orchestrator/subagent_integration.rs` - Integración con AIOrchestrator
3. `rust-sidecar/src/modules/ai_orchestrator/decision_engine.rs` - Detección de intenciones

## Líneas de Código

- **dataviz.rs**: ~180 líneas agregadas (nuevos métodos y actualizaciones)
- **subagent_integration.rs**: ~50 líneas agregadas (nueva lógica de detección)
- **decision_engine.rs**: ~50 líneas agregadas (nuevas keywords y detección de dominio)

**Total**: ~280 líneas de código agregadas
````
