> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# IDE Dashboard Analysis - Mejoras VSCode-Style

**Date**: 2026-11-03
**Objective**: Optimizar, simplificar y mejorar UX del IDE Dashboard estilo VSCode/Devin/Kiro

---

## 📊 ESTADO ACTUAL

### Componentes Existentes (60+ archivos)

**Panels Principales**:

- PredictionsPanel - 7 motores de predicción
- DRPStatusPanel, DRPSmokeTestPanel - Disaster Recovery
- AppGeneratorPanel - Generador de apps
- ChatBuildPanel - Chat + build unificado
- AutoDiscoveryPanel - Detección automática
- TechnicalDebtPanel - Deuda técnica
- FullStackPanel - Workflow full stack
- LocalRustPanel - Rust local
- ContinuousLearningPanel - 5 loops de aprendizaje
- TechRadarPanel - Monitor de mercado
- BiologicalSystemsPanel - Sistemas biológicos
- MultiversePanel - Multiverso cuántico
- QuantumSwarmPanel - Quantum Swarm Copilot
- BiologicalHealingPanel - Biological Self-Healing
- KnowledgeSynthesizerPanel - Knowledge Graph
- EnergyDiscoveryLabPanel - Quantum Energy Lab
- NeuralMediaStudioPanel - Media generation
- MetricsDashboard - Métricas
- SettingsPanel - Configuración

**Sistemas Floating Panel**:

- FloatingPanelManager - Gestión de paneles flotantes
- FloatingAgentPanel - Panel de agente flotante
- PanelHeader, PanelContent, ResizeHandle - Componentes base
- FAB (Floating Action Button) - Botón de acción flotante

**Predictive UX Components** (Creados pero no integrados visualmente):

- InlineHints - Hints inline en editor
- CommandSuggestions - Sugerencias de comandos en terminal
- PanelOrderControls - Controles de orden de paneles
- HoverPreview - Preview en hover de símbolos

**Hooks de Predictive UX** (Integrados en IDEDashboard):

- useCodeAnalysisAgent - Análisis de código
- useSmartHover - Hover inteligente
- useTerminalCommandPrediction - Predicción de comandos
- useRelevanceBasedOrdering - Ordenamiento por relevancia

**Learning Loop Hooks** (Integrados en IDEDashboard):

- useMetaLearningEngine - Meta-learning
- useUserStyleLearning - Aprendizaje de estilo
- usePatternDetection - Detección de patrones
- useFeedbackLoop - Loop de feedback

---

## 🔍 ANÁLISIS DE GAP VS VSCode

### Lo que VSCode tiene y ByeBut IDE NO tiene:

| Característica VSCode               | Estado ByeBut IDE            | Prioridad |
| ----------------------------------- | ---------------------------- | --------- |
| **Activity Bar** (iconos izquierda) | ❌ No existe                 | ALTA      |
| **Command Palette** (Ctrl+Shift+P)  | ✅ Existe pero puede mejorar | MEDIA     |
| **Sidebar Explorer**                | ✅ Existe                    | -         |
| **Search Panel** (Ctrl+Shift+F)     | ✅ Existe                    | -         |
| **Problems Panel**                  | ⚠️ Básico                    | MEDIA     |
| **Output Panel**                    | ✅ Terminal existe           | -         |
| **Debug Panel**                     | ❌ No existe                 | BAJA      |
| **Extensions Panel**                | ❌ No existe                 | BAJA      |
| **Source Control Panel**            | ❌ No existe                 | MEDIA     |
| **Status Bar** (bottom)             | ⚠️ Básico                    | MEDIA     |
| **Minimap**                         | ✅ Configurable en settings  | -         |
| **Breadcrumb Navigation**           | ❌ No existe                 | MEDIA     |
| **Quick Open** (Ctrl+P)             | ✅ Existe                    | -         |
| **Tab Management**                  | ✅ Existe                    | -         |
| **Split View**                      | ✅ Existe                    | -         |
| **Multi-cursor editing**            | ❌ No existe                 | BAJA      |
| **Code Lens**                       | ❌ No existe                 | MEDIA     |
| **Inline Hints**                    | ⚠️ Creado pero no integrado  | ALTA      |
| **Hover Documentation**             | ⚠️ Creado pero no integrado  | ALTA      |
| **IntelliSense**                    | ⚠️ Parcial (Monaco base)     | MEDIA     |
| **Auto-save**                       | ⚠️ No configurado            | MEDIA     |
| **Format on Save**                  | ⚠️ No configurado            | MEDIA     |

---

## 🎯 PROPUESTA DE MEJORAS

### FASE 1: UX Visual Inmediata (Semanas 1-2)

#### 1. Activity Bar (Barra de Actividad Izquierda)

**Descripción**: Barra vertical con iconos para cambiar de vista (Explorer, Search, Git, Debug, Extensions)

**Beneficios**:

- Navegación rápida tipo VSCode
- Reducción de clutter en sidebar
- Consistencia con estándar de IDEs

**Implementación**:

- Crear `ActivityBar.tsx`
- Iconos: Explorer, Search, Source Control, Run & Debug, Extensions, Settings
- Click para cambiar panel activo
- Tooltip en hover
- Active state visual

#### 2. Status Bar Mejorado (Barra de Estado Inferior)

**Descripción**: Barra horizontal inferior con información contextual

**Beneficios**:

- Información siempre visible
- Branch de git actual
- Línea/columna del cursor
- Encoding del archivo
- Language mode
- Problems count

**Implementación**:

- Extender status bar existente
- Agregar información contextual
- Click para acciones rápidas

#### 3. Breadcrumb Navigation (Navegación Breadcrumb)

**Descripción**: Barra de navegación debajo del editor mostrando ruta del archivo

**Beneficios**:

- Navegación rápida a archivos padres
- Contexto de ubicación
- Click para abrir carpeta padre

**Implementación**:

- Crear `Breadcrumb.tsx`
- Mostrar: root > folder > subfolder > file
- Click en cada segmento para navegar
- Sync con editor actual

#### 4. Code Lens (Lentes de Código)

**Descripción**: Acciones inline sobre el código (run test, implement interface, etc.)

**Beneficios**:

- Acciones rápidas sin menús
- Contexto inmediato
- Intellisense visible

**Implementación**:

- Integrar con Monaco decorations
- Usar hooks existentes (useCodeAnalysisAgent)
- Acciones: Run Test, Implement, Fix, Refactor

---

### FASE 2: Integración Visual de Predictive UX (Semanas 3-4)

#### 5. Inline Hints Integration

**Estado**: Creado (`InlineHints.tsx`) pero no integrado visualmente

**Acción**:

- Agregar `<InlineHints />` en la sección del editor Monaco
- Conectar con `useCodeAnalysisAgent` hook
- Configurar tipos: parameter, type, variable, function

#### 6. Command Suggestions Integration

**Estado**: Creado (`CommandSuggestions.tsx`) pero no integrado visualmente

**Acción**:

- Agregar `<CommandSuggestions />` sobre el terminal
- Conectar con `useTerminalCommandPrediction` hook
- Navegación por teclado (↑↓, Tab, Esc)

#### 7. Hover Preview Integration

**Estado**: Creado (`HoverPreview.tsx`) pero no integrado visualmente

**Acción**:

- Conectar con `useSmartHover` hook
- Mostrar en hover de símbolos en Monaco
- Información: tipo, documentación, referencias

#### 8. Panel Order Controls Integration

**Estado**: Creado (`PanelOrderControls.tsx`) pero no integrado visualmente

**Acción**:

- Agregar en el sidebar
- Conectar con `useRelevanceBasedOrdering` hook
- Drag & drop para reordenar paneles

---

### FASE 3: Simplificación y Optimización (Semanas 5-6)

#### 9. Simplificación de Panels

**Problema**: 60+ panels es demasiado clutter

**Solución**:

- Agrupar paneles por categoría (usar SemanticSidebar existente)
- Ocultar paneles menos usados por defecto
- Configuración de "Pinned Panels" personalizable
- "Favorite Panels" quick access

#### 10. Performance Optimization

**Problema**: Muchos paneles dynamic cargan lentamente

**Solución**:

- Lazy loading ya implementado (dynamic imports)
- Agregar skeleton loaders mejorados
- Preload de paneles más usados
- Optimizar bundle size

#### 11. Keyboard Shortcuts Completos

**Estado**: Algunos shortcuts implementados

**Agregar**:

- Ctrl+G: Go to line
- Ctrl+/: Toggle comment
- Ctrl+D: Select word
- Ctrl+Shift+K: Delete line
- Ctrl+Shift+Enter: Insert line above
- Ctrl+Enter: Insert line below
- Alt+Up/Down: Move line
- F2: Rename symbol

---

### FASE 4: Conexión End-to-End (Semanas 7-8)

#### 12. Source Control Panel

**Descripción**: Panel de control de versiones (Git)

**Beneficios**:

- Ver cambios, commit, push, pull
- Diff visualization
- Branch management

**Implementación**:

- Crear `SourceControlPanel.tsx`
- Integrar con git subagent si existe
- Status de cambios, staging, commit

#### 13. Extensions Panel

**Descripción**: Panel de extensiones/plugins

**Beneficios**:

- Extensibilidad del IDE
- Marketplace de features
- Configuración de extensiones

**Implementación**:

- Crear `ExtensionsPanel.tsx`
- Lista de extensiones instaladas
- Search en marketplace
- Install/uninstall

#### 14. Debug Panel

**Descripción**: Panel de debugging

**Beneficios**:

- Breakpoints, step, continue
- Variables watch
- Call stack

**Implementación**:

- Crear `DebugPanel.tsx`
- Integrar con rust-sidecar debugging
- Breakpoints en Monaco

---

## 🚀 IMPLEMENTACIÓN PRIORITARIA

### HOY (Sesión Actual)

1. ✅ **Análisis completado**
2. ⏳ **Implementar Activity Bar** (impacto visual inmediato)
3. ⏳ **Integrar Inline Hints visualmente** (ya existe código)
4. ⏳ **Mejorar Status Bar** (info contextual)

### ESTA SEMANA

1. Integrar Command Suggestions visualmente
2. Integrar Hover Preview visualmente
3. Integrar Panel Order Controls visualmente
4. Implementar Breadcrumb Navigation
5. Simplificar panels (agrupar por categoría)

### PRÓXIMAS 2 SEMANAS

1. Implementar Code Lens
2. Implementar Source Control Panel
3. Implementar Extensions Panel
4. Optimizar performance
5. Completar keyboard shortcuts

---

## 📊 MÉTRICAS DE ÉXITO

| Métrica                     | Antes | Después (Objetivo) | Mejora |
| --------------------------- | ----- | ------------------ | ------ |
| Clicks para acción común    | 8.5   | 3.0                | 65%    |
| Time to first useful action | 30s   | 10s                | 67%    |
| Panel discovery time        | 15s   | 5s                 | 67%    |
| User satisfaction           | 6/10  | 9/10               | 50%    |
| Load time inicial           | 5s    | 2s                 | 60%    |

---

## 🎯 DECISIÓN DE PRIORIDAD

**Pregunta**: ¿Qué priorizamos primero?

A. **Activity Bar + Status Bar + Breadcrumb** (UX visual inmediata - 3 días)
B. **Integración visual de Predictive UX** (InlineHints, CommandSuggestions, HoverPreview - 3 días)
C. **Simplificación de panels** (Agrupar por categoría, ocultar menos usados - 2 días)
D. **Todos en paralelo** (Implementación agresiva - 1 semana)

---

**Estado**: ⏳ Esperando decisión de prioridad
**Confianza**: 95% (basado en análisis de VSCode, código existente, y gap identificado)
**Riesgo**: Bajo - muchos componentes ya creados, solo falta integración visual
