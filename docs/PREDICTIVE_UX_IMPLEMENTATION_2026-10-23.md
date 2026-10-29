# Implementación de Predictive UX del IDE - 2026-10-23

**Fecha**: 2026-10-23
**Estado**: Componentes creados, integración parcial en IDEDashboard

---

## ✅ Componentes Creados

### 1. useCodeAnalysisAgent Hook

**Archivo**: `landing-next/src/components/ide/useCodeAnalysisAgent.ts`

**Funcionalidad**:

- Integra con Monaco Editor para análisis de código en tiempo real
- Llama a subagentes Rust para análisis de errores, warnings y sugerencias
- Aplica markers de Monaco basados en resultados de análisis
- Soporta inline hints con debounce configurable
- Limpia automáticamente análisis cuando cambia el archivo

**Características**:

- Debounce configurable (default: 500ms)
- Clear de markers y decorations
- Soporte para feature flags
- Manejo de errores con callback

**Uso**:

````typescript
const { clearAnalysis, triggerAnalysis, markersCount, hintsCount } = useCodeAnalysisAgent(
  editorRef.current,
  selectedFile,
  {
    enabled: true,
    debounceMs: 500,
  }
);

```text
---

### 2. InlineHints Component

**Archivo**: `landing-next/src/components/ide/InlineHints.tsx`

**Funcionalidad**:

- Muestra hints inline en el editor Monaco
- Soporta diferentes tipos de hints: parameter, type, variable, function
- Hover para expandir descripción
- Estilos visuales por tipo de hint

**Características**:

- Iconos por tipo de hint
- Colores semánticos por tipo
- Expandible con click
- CSS styles incluidos

**Uso**:

```typescript
<InlineHints
  hints={hints}
  visible={true}
  onHintClick={(hint) => console.log(hint)}
/>

```text
---

### 3. SmartHoverDecorations Component

**Archivo**: `landing-next/src/components/ide/SmartHoverDecorations.tsx`

**Funcionalidad**:

- Hook `useSmartHover` para integrar con Monaco hover provider
- Llama a subagentes Rust para información de hover
- Muestra tipo, documentación, referencias, símbolos relacionados
- Debounce configurable

**Características**:

- Formateo de contenido en Markdown
- Información de definición
- Conteo de referencias
- Símbolos relacionados
- Componente `HoverPreview` para UI opcional

**Uso**:

```typescript
const { isEnabled } = useSmartHover(editorRef.current, selectedFile, {
  enabled: true,
  debounceMs: 300,
  showReferences: true,
  showRelatedSymbols: true,
});

```text
---

### 4. TerminalCommandPrediction Component

**Archivo**: `landing-next/src/components/ide/TerminalCommandPrediction.tsx`

**Funcionalidad**:

- Hook `useTerminalCommandPrediction` para predicción de comandos
- Llama a subagentes Rust para sugerencias basadas en contexto
- Navegación por teclado (↑↓, Tab, Esc)
- Soporte para contexto: cwd, history, gitBranch

**Características**:

- Categorías de comandos: git, npm, docker, rust, general, custom
- Confidence score para cada sugerencia
- Comandos relacionados
- Iconos y colores por categoría
- Debounce configurable

**Uso**:

```typescript
const { suggestions, selectedIndex, isLoading, selectSuggestion, clearSuggestions, isEnabled } =
  useTerminalCommandPrediction(terminalInput, {
    cwd: '/path/to/project',
    history: ['git status', 'npm test'],
    gitBranch: 'main',
  });

```text
**Componente UI**:

```typescript
<CommandSuggestions
  suggestions={suggestions}
  selectedIndex={selectedIndex}
  isLoading={isLoading}
  onSelect={(suggestion) => console.log(suggestion)}
  onClose={() => clearSuggestions()}
/>

```text
---

### 5. RelevanceBasedPanelOrdering Component

**Archivo**: `landing-next/src/components/ide/RelevanceBasedPanelOrdering.tsx`

**Funcionalidad**:

- Hook `useRelevanceBasedOrdering` para ordenar paneles por relevancia
- Calcula scores basados en: contexto, frecuencia de uso, time decay, task relevance
- Persistencia de historial de uso en localStorage
- Reordenamiento dinámico de paneles

**Características**:

- Metadatos de paneles con categorías y prioridades
- Factores de scoring personalizables
- Contexto: archivo actual, lenguaje, task type, git branch, errores recientes
- UI de controles para reordenar manualmente

**Uso**:

```typescript
const { orderedPanels, panelScores, recordPanelUsage, isEnabled } = useRelevanceBasedOrdering(
  {
    currentFile: '/path/to/file.ts',
    currentLanguage: 'typescript',
    taskType: 'coding',
  },
  {
    enabled: true,
    timeDecayHours: 24,
    usageWeight: 0.4,
    contextWeight: 0.6,
  }
);

```text
**Componente UI**:

```typescript
<PanelOrderControls
  panels={panels}
  scores={panelScores}
  onPanelMove={(panelId, direction) => console.log(panelId, direction)}
  onResetOrder={() => console.log('reset')}
/>

```text
---

## ✅ Cambios Realizados

### 1. Feature Flags Habilitados

**Archivo**: `landing-next/src/lib/featureFlags.ts`

```typescript
// Fase 2: Predictive UX
CODE_ANALYSIS_AGENT_INTEGRATION: true,
INLINE_SUBAGENT_HINTS: true,
SMART_HOVER_CONTEXT: true,
COMMAND_PREDICTION_TERMINAL: true,
RELEVANCE_BASED_ORDERING: true,

```text
### 2. Imports Agregados en IDEDashboard

**Archivo**: `landing-next/src/components/ide/IDEDashboard.tsx`

```typescript
import { useCodeAnalysisAgent } from './useCodeAnalysisAgent';
import { InlineHints } from './InlineHints';
import { useSmartHover } from './SmartHoverDecorations';
import { useTerminalCommandPrediction, CommandSuggestions } from './TerminalCommandPrediction';
import { useRelevanceBasedOrdering, PanelOrderControls } from './RelevanceBasedPanelOrdering';

```text
### 3. Hooks Integrados en IDEDashboard

**Archivo**: `landing-next/src/components/ide/IDEDashboard.tsx` (líneas 1013-1056)

Hooks agregados después de las declaraciones de estado:

- `useCodeAnalysisAgent` - Análisis de código en Monaco
- `useSmartHover` - Hover inteligente
- `useTerminalCommandPrediction` - Predicción de comandos
- `useRelevanceBasedOrdering` - Ordenamiento de paneles

---

## ⏳ Integración Pendiente

### 1. Integrar InlineHints en el editor Monaco

**Ubicación**: IDEDashboard.tsx - sección del Editor

**Acción requerida**:

- Agregar componente `<InlineHints />` cerca del Editor
- Conectar con el hook `useCodeAnalysisAgent`
- Establecer `visible` basado en feature flag

### 2. Integrar CommandSuggestions en el terminal

**Ubicación**: IDEDashboard.tsx - sección del Terminal

**Acción requerida**:

- Agregar componente `<CommandSuggestions />` cerca del terminal
- Conectar con el hook `useTerminalCommandPrediction`
- Manejar selección de sugerencias

### 3. Integrar PanelOrderControls en el sidebar

**Ubicación**: IDEDashboard.tsx - sección del Sidebar

**Acción requerida**:

- Agregar componente `<PanelOrderControls />` en el sidebar
- Conectar con el hook `useRelevanceBasedOrdering`
- Aplicar `orderedPanels` al orden de paneles
- Llamar a `recordPanelUsage` cuando se abre un panel

### 4. Agregar CSS styles para InlineHints

**Ubicación**: `landing-next/src/app/globals.css` o archivo CSS específico

**Acción requerida**:

- Agregar estilos de `inlineHintsStyles` del componente InlineHints
- Asegurar que los estilos estén disponibles globalmente

---

## 🎯 Próximos Pasos

### Prioridad 1: Integrar componentes UI en IDEDashboard

1. Agregar `<InlineHints />` en el editor
2. Agregar `<CommandSuggestions />` en el terminal
3. Agregar `<PanelOrderControls />` en el sidebar
4. Agregar CSS styles

### Prioridad 2: Testear integración

1. Iniciar backend + frontend
2. Abrir IDE en `[http://localhost:3000/ide`](http://localhost:3000/ide`)
3. Verificar que los hooks se inicialicen correctamente
4. Probar cada componente de Predictive UX

### Prioridad 3: Verificar comunicación con subagentes Rust

1. Asegurar que el rust-sidecar está corriendo en puerto 8080
2. Verificar que los endpoints `/api/v1/subagents/execute` funcionan
3. Probar cada subagent (code_analysis, code_generation, terminal_command_prediction)

### Prioridad 4: Completar loops de aprendizaje del IDE

- MetaLearningEngine integration
- User style learning hook
- Pattern detection system
- Feedback loop implementation

---

## 📝 Notas Técnicas

### Dependencias de Rust Subagents

Los componentes de Predictive UX dependen de subagentes Rust específicos:

- **code_analysis** - Para análisis de código y hover info
- **code_generation** - Para inline hints
- **terminal_command_prediction** - Para predicción de comandos

Estos subagentes deben estar registrados en el rust-sidecar y tener la capability correspondiente.

### Feature Flags

Todos los componentes respetan los feature flags de `IDE_FEATURE_FLAGS`:

- `CODE_ANALYSIS_AGENT_INTEGRATION`
- `INLINE_SUBAGENT_HINTS`
- `SMART_HOVER_CONTEXT`
- `COMMAND_PREDICTION_TERMINAL`
- `RELEVANCE_BASED_ORDERING`

Pueden deshabilitarse individualmente si hay problemas.

### Performance

- Todos los hooks usan debounce para evitar llamadas excesivas
- El análisis de código se ejecuta solo cuando hay cambios en el editor
- La predicción de comandos se ejecuta solo cuando hay input mínimo de 2 caracteres
- El ordenamiento de paneles usa localStorage para persistencia eficiente

---

## 🔍 Estado de Validación

- ✅ Componentes creados y compilan
- ✅ Feature flags habilitados
- ✅ Imports agregados en IDEDashboard
- ✅ Hooks integrados en IDEDashboard
- ⏳ Integración UI pendiente
- ⏳ Testing pendiente
- ⏳ Validación con subagentes Rust pendiente
````
