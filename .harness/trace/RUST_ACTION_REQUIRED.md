# 🚀 RUST SIDECAR ACTION REQUIRED

**Date**: 2026-09-27  
**Status**: WAITING_ON_RUST  
**Priority**: CRITICAL  
**Assignee**: Rust Sidecar CodeGenerationEngine

---

## TAREA

Generar **3 archivos TypeScript/React** para integración de 7 motores de predicción Rust en IDE Dashboard.

**Especificación**: `.harness/trace/RUST_GENERATION_SPEC.json`

---

## DELIVERABLES

### 1️⃣ `landing-next/src/lib/rust-sidecar-api.ts`

**Tamaño esperado**: 250-300 líneas  
**Propósito**: Cliente API tipado para endpoints Rust

```typescript
// Importar types
import type {
  CodeScanResult,
  Vulnerability,
  OptimizationPrediction,
  ComprehensiveInsight,
  AgentStatusResponse,
  // ... resto de types
} from '@/components/ide/types';

// Const BASE_URL
const BASE_URL = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';
const TIMEOUT_MS = 30000;

// Función fetch con retry
async function fetchWithRetry(url: string, options?: RequestInit, retries = 1): Promise<Response> {
  // implementar timeout + retry 1x
  // si falla: throw Error con mensaje explícito
}

// EXPORTAR:
export async function scanCodebase(): Promise<CodeScanResult>;
export async function getVulnerabilities(limit: number): Promise<Vulnerability[]>;
export async function getOpportunities(limit: number): Promise<OptimizationOpportunity[]>;
export async function generatePredictions(
  source: 'code' | 'market',
  limit?: number
): Promise<OptimizationPrediction[]>;
export async function getPredictionsByPriority(limit: number): Promise<OptimizationPrediction[]>;
export async function getInsights(
  context: string,
  insightType?: string
): Promise<ComprehensiveInsight[]>;
export async function analyzeFrontend(
  frontendPath: string,
  analysisType: string
): Promise<FrontendAnalysisResponse>;
export async function getAgentStatus(): Promise<AgentStatusResponse>;
export async function getAgentCapabilities(): Promise<AgentCapabilities>;
```

**Error Handling**:

- ✓ Catch all errors
- ✓ Log to console.error con timestamp
- ✓ Throw con mensaje: `'Rust Sidecar unavailable at ${BASE_URL}: ${error.message}'`
- ✓ NO devolver null o undefined (throw siempre)

---

### 2️⃣ `landing-next/src/components/ide/PredictionsPanel.tsx`

**Tamaño esperado**: 600-700 líneas  
**Propósito**: Componente React con 7 tabs

```tsx
'use client';

import React, { useState, useCallback, useReducer } from 'react';
import type { PredictionsPanelState, PredictionsTab, /* ... */ } from './types';
import * as RustAPI from '@/lib/rust-sidecar-api';

// Custom reducer
function predictionsReducer(state: PredictionsPanelState, action: any): PredictionsPanelState {
  switch (action.type) {
    case 'SET_LOADING': return { ...state, loading: { ...state.loading, [action.payload]: true } };
    case 'SET_SCAN_RESULT': return { ...state, scanResult: action.payload, loading: { ...state.loading, scan: false } };
    case 'SET_PREDICTIONS': return { ...state, predictions: action.payload, loading: { ...state.loading, predictions: false } };
    case 'SET_INSIGHTS': return { ...state, insights: action.payload, loading: { ...state.loading, insights: false } };
    case 'SET_ERROR': return { ...state, errors: { ...state.errors, [action.payload.key]: action.payload.msg }, loading: { ...state.loading, [action.payload.key]: false } };
    // ... más cases
    default: return state;
  }
}

export default function PredictionsPanel() {
  const [activeTab, setActiveTab] = useState<PredictionsTab>('code_analysis');
  const [state, dispatch] = useReducer(predictionsReducer, initialState);

  // Handlers
  const handleScanCodebase = useCallback(async () => {
    dispatch({ type: 'SET_LOADING', payload: 'scan' });
    try {
      const result = await RustAPI.scanCodebase();
      dispatch({ type: 'SET_SCAN_RESULT', payload: result });
    } catch (err) {
      dispatch({ type: 'SET_ERROR', payload: { key: 'scan', msg: err.message } });
    }
  }, []);

  const handleGeneratePredictions = useCallback(async () => {
    // similar pattern
  }, []);

  // etc...

  return (
    <div className="flex flex-col h-full bg-slate-900 text-white">
      {/* Tab buttons */}
      <div className="flex border-b border-slate-700">
        {/* Botones: Code Analysis, Predictions, Insights, Workflow, Creativity, Technology, Market */}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-auto">
        {activeTab === 'code_analysis' && <CodeAnalysisTab {...} />}
        {activeTab === 'predictions' && <PredictionsTab {...} />}
        {activeTab === 'insights' && <InsightsTab {...} />}
        {/* ... resto de tabs */}
      </div>
    </div>
  );
}

// Componentes de tabs
function CodeAnalysisTab({ state, onScan }: any) {
  return (
    <div className="p-4">
      <button onClick={onScan} className="...">Escanear Codebase</button>
      {state.loading.scan && <div>Analizando...</div>}
      {state.scanResult && (
        <div>
          {/* Summary cards, vulnerabilities table, opportunities list */}
        </div>
      )}
      {state.errors.scan && <div className="text-red-500">{state.errors.scan}</div>}
    </div>
  );
}

function PredictionsTab({ state, onGenerate }: any) {
  // ...
}

function InsightsTab({ state, onGetInsights }: any) {
  // ...
}

// Tabs vacíos por ahora (WorkflowTab, CreativityTab, TechnologyTab, MarketTab)
```

**Requisitos Tailwind**:

- `bg-slate-900` (background)
- `text-white` (texto)
- `border-slate-700` (bordes)
- `hover:bg-slate-800` (hover)
- `text-blue-500` (botón activo)
- `text-slate-400` (texto inactivo)
- Badges: `bg-green-900`, `bg-red-900`, `bg-yellow-900`
- Cards: `border-l-4 border-blue-500`, `p-4`, `rounded`

**Loading States**:

- Spinner simple (rotación CSS)
- Mensaje "Analizando..." o similar

**Error States**:

- Background rojo
- Icono X
- Mensaje de error explícito
- Botón "Reintentar"

---

### 3️⃣ Modificaciones a `landing-next/src/components/ide/IDEDashboard.tsx`

**Ubicación**: líneas ~303 (enum activePanel)

```tsx
// CAMBIO 1: Agregar 'predictions' al enum (línea ~303)
const [activePanel, setActivePanel] = useState<
  'explorer' | 'search' | 'git' | 'problems' | 'activity' | 'predictions'
>('explorer');

// CAMBIO 2: Importar PredictionsPanel (arriba, con otros imports)
import PredictionsPanel from './PredictionsPanel';

// CAMBIO 3: Agregar botón en sidebar (buscar donde están otros botones como Activity)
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
  title="Predictions AI (7 Rust prediction engines)"
>
  <Sparkles size={16} className="inline mr-2" />
  Predictions
</button>;

// CAMBIO 4: Renderizar panel (donde están otros panels como explorer, search, etc.)
{
  activePanel === 'predictions' && <PredictionsPanel />;
}
```

---

## VALIDACIÓN

```bash
# TypeScript check
cd landing-next && npm run type-check

# Linting
cd landing-next && npm run lint

# Verificar Rust Sidecar disponible
curl http://localhost:8080/api/agent/status
```

---

## INSTRUCCIONES PARA RUST

1. Leer `.harness/trace/RUST_GENERATION_SPEC.json`
2. Leer tipos en `landing-next/src/components/ide/types.ts`
3. Generar 3 archivos con código completo
4. Usar `CodeGenerationEngine` si es disponible
5. Validar con `npm run type-check` y `npm run lint`
6. Commit: `"feat(ide): integrate 7 rust prediction engines into dashboard"`

---

## ESTADO

- [x] Especificación creada en `.harness/trace/RUST_GENERATION_SPEC.json`
- [x] `types.ts` creado con 300+ líneas
- [ ] **ESPERANDO RUST**: Generar 3 archivos (rust-sidecar-api.ts, PredictionsPanel.tsx, modificaciones IDEDashboard.tsx)
- [ ] Validación (type-check, lint)
- [ ] Testing manual en IDE
- [ ] Cierre y merge

---

## NOTAS CRÍTICAS

- ❌ NO copies código genérico de StackOverflow
- ❌ NO silencies type errors
- ❌ NO uses Material-UI, solo Tailwind
- ✅ Usa patrones del repo actual
- ✅ Error messages explícitos
- ✅ Timestamps en logs

---

**Next**: Rust lee esta instrucción, genera 3 archivos, valida, reporta status.
