# TASK: Integración Completa de 7 Motores de Predicción Rust en IDE Dashboard

**Status**: INICIADO  
**Owner**: Rust Sidecar Autonomous Agent  
**Date**: 2026-09-27  
**Deadline**: End-of-session  
**Priority**: CRITICAL

---

## RESUMEN EJECUTIVO

Generar **3 archivos TypeScript/React** que expongan los 7 motores de predicción Rust ya implementados en endpoints REST, permitiendo al usuario del IDE Dashboard acceder a:

1. Code Analysis (ImperialIntelligence)
2. Predictions (PredictionEngine)
3. Insights (IntelligenceCore + OpenAI)
4. Workflow Optimization
5. Creativity Engine
6. Technology Researcher
7. Market Research Engine

---

## ARCHIVOS A GENERAR

### 1. `landing-next/src/lib/rust-sidecar-api.ts` (250-300 líneas)

**Propósito**: Cliente API tipado que comunica con endpoints Rust en localhost:8080

**Funciones requeridas**:

```typescript
// Code Analysis (ImperialIntelligence)
export async function scanCodebase(): Promise<CodeScanResult>;
// POST /api/imperial-intelligence/scan

export async function getVulnerabilities(limit: number): Promise<Vulnerability[]>;
// GET /api/imperial-intelligence/vulnerabilities?limit=N

export async function getOpportunities(limit: number): Promise<OptimizationOpportunity[]>;
// GET /api/imperial-intelligence/opportunities?limit=N

// Predictions
export async function generatePredictions(
  source: 'code' | 'market',
  limit?: number
): Promise<OptimizationPrediction[]>;
// POST /api/imperial-intelligence/predictions/generate

export async function getPredictionsByPriority(limit: number): Promise<OptimizationPrediction[]>;
// GET /api/imperial-intelligence/predictions/priority?limit=N

// Insights (IntelligenceCore)
export async function getInsights(
  context: string,
  insightType?: string
): Promise<ComprehensiveInsight[]>;
// POST /api/agent/insights

// Frontend Analysis
export async function analyzeFrontend(
  frontendPath: string,
  analysisType: string
): Promise<FrontendAnalysisResponse>;
// POST /api/imperial-intelligence/frontend/analyze

// Agent Status
export async function getAgentStatus(): Promise<AgentStatusResponse>;
// GET /api/agent/status

export async function getAgentCapabilities(): Promise<AgentCapabilities>;
// GET /api/agent/capabilities
```

**Requerimientos técnicos**:

- ✓ Importar types desde `../components/ide/types`
- ✓ Base URL: `http://localhost:8080` (configurable via `NEXT_PUBLIC_RUST_SIDECAR_URL` env var, default localhost:8080)
- ✓ Timeout: 30s
- ✓ Retry: 1x en caso de timeout
- ✓ Error handling: catch, log a console.error, throw con mensaje explícito
- ✓ Fallback: si Rust Sidecar no responde, return mock data con warning (NO silent fail)

**Patrón de error** (ejemplo):

```typescript
try {
  const res = await fetch(...);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
  return await res.json();
} catch (err) {
  console.error('[RustAPI]', err.message);
  throw new Error(`Rust Sidecar unavailable: ${err.message}`);
}
```

---

### 2. `landing-next/src/components/ide/PredictionsPanel.tsx` (600-700 líneas)

**Propósito**: Panel tabbed que expone todos los 7 motores en UI interactiva

**Estructura**:

```tsx
export default function PredictionsPanel() {
  // State hooks
  const [activeTab, setActiveTab] = useState<PredictionsTab>('code_analysis');
  const [state, dispatch] = useReducer(predictionsReducer, initialState);

  // Tabs:
  // 1. code_analysis  → CodeAnalysisTab
  // 2. predictions    → PredictionsTab
  // 3. insights       → InsightsTab
  // 4. workflow       → WorkflowTab
  // 5. creativity     → CreativityTab
  // 6. technology     → TechnologyTab
  // 7. market         → MarketTab

  return (
    <div className="flex flex-col h-full bg-slate-900 text-white">
      {/* Tab bar */}
      {/* Tab content */}
    </div>
  );
}
```

**Requisitos por Tab**:

#### Tab 1: Code Analysis

- **Button**: "Escanear Codebase" (spinner while loading)
- **Display si no hay datos**: "Haz clic para escanear"
- **Display si hay datos**:
  - Summary cards (4 cols): Files scanned, Security score, Performance score, Tech debt
  - **Table: Vulnerabilidades** (si hay)
    - Columns: Severidad (badge), Title, File:Line, Fix recomendado
    - Sorteable por severidad
  - **List: Oportunidades** (si hay)
    - Cada item: priority badge, title, description, effort level

#### Tab 2: Predictions

- **Button**: "Generar Predicciones" (spinner while loading)
- **Display**: Cards (grid 2-3 cols)
  - Cada card: title, description, badges (impact, risk, ROI)
  - Sorted by priority_score DESC
  - Click → expande detalles (implementation_steps, metrics, etc.)

#### Tab 3: Insights

- **Button**: "Obtener Insights" (spinner while loading)
- **Display**: Cards
  - Cada card: insight_type badge, title, description, urgency badge
  - Actionable items como sub-list con checkboxes

#### Tabs 4-7 (Workflow, Creativity, Technology, Market)

- **Similar a Predictions**: Cards con datos relevantes
- Botones "Analizar Workflow", "Generar Ideas", "Explorar Tech", "Buscar Oportunidades"

**Estilos Requeridos**:

- ✓ Tailwind CSS (mismo que IDEDashboard.tsx): bg-slate-900, text-white, hover:bg-slate-800
- ✓ Loading spinner: rotación simple (o usar icono existente)
- ✓ Error alert: fondo rojo, icono X, mensaje, retry button
- ✓ Badges: pequeños, colores: green/yellow/red según severity/priority
- ✓ Cards: border-l-4 (accent color), padding, shadow

**Hooks internos**:

```tsx
function usePredictionsState() {
  const [state, dispatch] = useReducer(predictionsReducer, initialState);
  // return { state, scanCodebase, generatePredictions, getInsights, ... }
}

function predictionsReducer(state, action) {
  // actions: SET_LOADING, SET_SCAN_RESULT, SET_PREDICTIONS, SET_ERROR, etc.
}
```

---

### 3. Modificaciones a `landing-next/src/components/ide/IDEDashboard.tsx` (20-30 líneas)

**Cambios**:

1. **Agregar 'predictions' al enum activePanel** (línea ~303):

   ```tsx
   const [activePanel, setActivePanel] = useState<
     'explorer' | 'search' | 'git' | 'problems' | 'activity' | 'predictions'
   >('explorer');
   ```

2. **Importar PredictionsPanel** (arriba):

   ```tsx
   import PredictionsPanel from './PredictionsPanel';
   ```

3. **Agregar botón en sidebar** (buscar línea con "Activity" / "Actividad"):

   ```tsx
   {
     /* Predictions */
   }
   <button
     onClick={() => setActivePanel('predictions')}
     className={`w-full px-3 py-2 text-sm font-medium rounded transition ${
       activePanel === 'predictions'
         ? 'bg-blue-600 text-white'
         : 'text-slate-400 hover:text-white hover:bg-slate-800'
     }`}
     title="Predictions AI (7 motores Rust)"
   >
     <Sparkles size={16} className="inline mr-2" />
     Predictions
   </button>;
   ```

4. **Renderizar PredictionsPanel** (donde está el renderizado de otros panels):
   ```tsx
   {
     activePanel === 'predictions' && <PredictionsPanel />;
   }
   ```

---

## VALIDACIÓN ANTES DE ENTREGAR

- [ ] **Type-check**: `cd landing-next && npm run type-check` → sin errores
- [ ] **Lint**: `cd landing-next && npm run lint` → sin errores (ignorar warnings si son menores)
- [ ] **Imports resueltos**: Todos los imports de `types.ts` funcionan
- [ ] **Endpoints Rust disponibles**: Verificar que `http://localhost:8080/api/agent/status` responde
- [ ] **UI renderiza**: Panel aparece en sidebar, tab "Code Analysis" se abre sin crashes
- [ ] **Estilos aplicados**: Cards se ven bien, colores consistentes con IDEDashboard

---

## NOTAS CRÍTICAS (LEE ANTES DE EMPEZAR)

1. **AGENTS.md §1.2**: Rust Sidecar escribe el código. NO copies snippets genéricos. Usa patrones del repo.
2. **tech-stack.md**: Tailwind + shadcn/ui, NO Material-UI ni Bootstrap.
3. **types.ts ya existe**: Lee `landing-next/src/components/ide/types.ts` antes de escribir.
4. **Error messages**: Explícitos. "Rust Sidecar unavailable at localhost:8080" NO "Error".
5. **Timestamps**: Todos los logs incluyen `[HH:MM:SS]` para debugging.
6. **Fallback**: Si Rust no responde, mostrar error + retry, NO simular datos.

---

## ENTREGA ESPERADA

3 archivos completos en formato TypeScript/React, listos para:

- Ser compilados sin errores (`npm run type-check`)
- Ser commiteados en un solo PR
- Ser testeados manualmente en el IDE Dashboard

**Commit message**:

```
feat(ide): integrate 7 rust prediction engines into dashboard

- Add rust-sidecar-api.ts client for 7 prediction engines
- Add PredictionsPanel.tsx with 7 tabs (code analysis, predictions, insights, workflow, creativity, technology, market)
- Integrate predictions panel into IDEDashboard sidebar
- All endpoints return typed responses; error handling with explicit messages
```

---

## DIAGRAMA DE FLUJO (para referencia)

```
User clicks "Predictions" in sidebar
  ↓
activePanel = 'predictions'
  ↓
<PredictionsPanel /> renders with tabs
  ↓
User clicks "Escanear Codebase" button (Code Analysis tab)
  ↓
scanCodebase() → POST localhost:8080/api/imperial-intelligence/scan
  ↓
response: CodeScanResult
  ↓
dispatch(SET_SCAN_RESULT, response)
  ↓
UI updates with summary cards + vulnerabilities table + opportunities list
```

---

**Status**: READY FOR RUST AGENT  
**Next**: Execute all 3 files, verify type-check, commit.
