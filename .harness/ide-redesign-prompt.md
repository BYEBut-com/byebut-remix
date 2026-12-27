# Prompt de Reingeniería del Dashboard IDE

> **Creado:** 2026-12-27 · **Última verificación:** 2026-12-27 · **Estado:** En progreso

## Contexto

Este prompt captura el análisis comparativo entre la experiencia de este IDE (Devin Desktop) y el dashboard IDE actual de ByeBut (`landing-next/src/components/ide/IDEDashboard.tsx`, 5819 líneas). El objetivo es que el Swarm reingenierie completamente el diseño, cableado, conexiones, ajustes, calibraciones, componentes y organización del IDE.

## Experiencia de Este IDE (Devin Desktop) — Lo que funciona

### Principios de Diseño

1. **Minimalismo Radical**
   - Chat como interfaz principal, no como panel secundario
   - Output estructurado en bloques, no logs crudos
   - Sin clutter visual: solo lo necesario en cada momento
   - Respuestas directas, sin menús contextuales excesivos

2. **Flujo Natural de Trabajo**
   - Usuario describe intención → Agente interpreta → Ejecuta → Verifica
   - El contexto es implícito: no hay que navegar por 20 paneles para encontrar la herramienta correcta
   - Las acciones son predictivas: el agente sugiere el siguiente paso
   - Feedback inmediato: cada output tiene estado claro (success, error, pending)

3. **Coherencia Cognitiva**
   - Un solo punto de entrada: el chat
   - Salida siempre en el mismo formato: bloques con iconos y estructura
   - No hay modo "classic" vs "compact" vs "focus": el diseño se adapta al contexto
   - La lógica del usuario sigue el flujo de pensamiento, no la arquitectura del sistema

4. **Organización de Componentes**
   - Herramientas ocultas hasta que se necesitan (lazy loading on-demand)
   - No hay "sidebar" con 30 opciones que nunca usás
   - Los paneles son modales o tabs temporales, no áreas permanentes
   - El estado es transitorio: lo que no se usa desaparece

### Patrón de Interacción

```
Usuario: "Quiero analizar X"
↓
Agente: (lee contexto, decide herramienta) → Ejecuta
↓
Output: Bloque estructurado con:
  - Resumen de acción
  - Evidencia (código, logs, métricas)
  - Siguiente paso sugerido
↓
Usuario: (lee, decide) → Continúa o corrige
```

### Características Clave

- **Sin menús contextuales complejos**: las acciones se infieren del contexto
- **Sin split editor secundario**: el foco está en el archivo activo
- **Sin terminal visible por defecto**: solo se muestra cuando se ejecuta un comando
- **Sin paneles de "predicciones", "multiverso", "topología 3D" en la vista principal**: esas herramientas se invocan bajo demanda
- **Sin iconos SVG inline en el código**: los componentes son atómicos y reutilizables

---

## Estado Actual del IDE de ByeBut — Lo que no funciona

### Problemas de Arquitectura

1. **Monolito de 5819 líneas**
   - Todo en un solo archivo: estado, lógica, UI, iconos, menús
   - Imposible mantener, testear o razonar sobre el flujo
   - Iconos SVG inline (500+ líneas de SVGs repetidos)
   - 20+ paneles dinámicos importados como `dynamic()`, pero sin organización clara

2. **Explosión de Modos y Estados**
   - Layout modes: classic, compact, focus (¿por qué 3?)
   - Sidebar modes: explorer, search, git, problems, activity, testing, predictions, app-generator, topology-3d, auto-discovery, evolution-ledger, technical-debt, local-rust, full-stack, continuous-learning, tech-radar, biological-systems, multiverse, quantum-swarm, quantum-speculative, knowledge-synthesizer, energy-lab, chat-build, self-play, workflows, duo-playground, nervio-monitor, metrics, voice-commands, audio-recorder, panel-order (26 modos)
   - Estados locales redundantes: sidebarWidth, agentWidth, terminalHeight, sidebarCollapsed, terminalCollapsed, splitEditorEnabled, layoutMode, primarySidebarVisible, secondarySidebarVisible, showAgent, showSaveReview, settingsOpen, commandPaletteOpen, quickOpenOpen, etc. (30+ states)

3. **Menús Contextuales Saturados**
   - Menu bar con 6 categorías (File, Edit, Selection, View, Go, Run, Terminal, Help)
   - Cada categoría tiene 5-10 items
   - Shortcuts conflictivos (Ctrl+P, Ctrl+Shift+P, Ctrl+B, Ctrl+`, Ctrl+\, Ctrl+S, Ctrl+W, Ctrl+Shift+F)
   - Sin coherencia semántica: ¿por qué "Organismo Biológico" está en "Go"?

4. **Paneles Irrelevantes por Defecto**
   - PredictionsPanel, DRPStatusPanel, DRPSmokeTestPanel, AppGeneratorPanel, ChatBuildPanel, AutoDiscoveryPanel, EvolutionLedgerPanel, TechnicalDebtPanel, FullStackPanel, LocalRustPanel, ContinuousLearningPanel, TechRadarPanel, DuoPlaygroundPanel, NervioMonitorPanel, MultiversePanel, QuantumSwarmPanel, QuantumSpeculativePanel, BiologicalHealingPanel, KnowledgeSynthesizerPanel, EnergyDiscoveryLabPanel, ElectroGravitationalTopology3D, WorkflowExecutionPanel, WorkflowBuilderPanel, MetricsDashboardPanel, VoiceCommandRegistryPanel, AudioRecorderWidget, SelfPlayPanel (25+ paneles)
   - La mayoría son "features de laboratorio" que un desarrollador normal nunca usa
   - Sobrecarga cognitiva: el usuario tiene que filtrar 25 paneles para encontrar el que necesita

5. **Lógica Mezclada**
   - Manejo de archivos (read, write, move, search) mezclado con UI
   - Ejecución de comandos de shell mezclada con terminal UI
   - Análisis de código (useCodeAnalysisAgent, useSmartHover, useTerminalCommandPrediction) mezclado con editor
   - Learning loops (useMetaLearningEngine, useUserStyleLearning, usePatternDetection, useFeedbackLoop) mezclados con render
   - Sin separación de concerns: hooks, components, state, business logic todo junto

### Problemas de Diseño Visual

1. **Layout Fragmentado**
   - Sidebar izquierdo (explorador) + sidebar derecho (agente) + terminal inferior + editor central + paneles superpuestos
   - No hay jerarquía visual: todo parece igualmente importante
   - Los paneles se superponen (Command Palette, Quick Open, Settings, Save Review) sin consistencia

2. **Colores y Tokens No Coherentes**
   - IDE_TOKENS con colores hardcoded (slate, violet, emerald, amber, rose)
   - Tema Monaco custom mezclado con tokens Tailwind
   - Sin contraste claro entre áreas activas vs inactivas

3. **Tamaños de Componentes Inconsistentes**
   - Botones de action bar con 16px, 20px, 24px
   - Iconos SVG con size prop pero sin sistema de escala
   - Paneles con padding arbitrario (p-4, p-2, p-6)

### Problemas de Experiencia de Usuario

1. **Flujo de Trabajo Forzado**
   - Para editar un archivo: sidebar → explorer → click → editor → save → terminal
   - Para ejecutar un comando: menu → Run → Run Current File → terminal
   - Para ver predicciones: sidebar → predictions → panel (que carga con delay)
   - Cada acción requiere navegar por múltiples capas

2. **Feedback Lento o Ausente**
   - Paneles dinámicos con loading states genéricos ("Cargando Predictions...")
   - Errores en terminal sin estructura (stdout/stderr crudos)
   - Actividad log con timestamps pero sin contexto de acción

3. **Atajos de Teclado Conflictivos**
   - Ctrl+P (Quick Open) vs Ctrl+Shift+P (Command Palette) — ¿cuál usar?
   - Ctrl+B (toggle sidebar) vs Ctrl+` (toggle terminal) vs Ctrl+\ (toggle split)
   - Escape hace cosas diferentes según el contexto (cierra quick open, cierra save review, cierra settings, cambia panel)

---

## Diferencias Clave

| Aspecto | Devin Desktop | ByeBut IDE |
|---------|--------------|------------|
| **Interfaz principal** | Chat | GUI tradicional |
| **Herramientas** | Ocultas, invocadas bajo demanda | Visibles por defecto (25+ paneles) |
| **Modos** | Ninguno (adaptable) | 3 layout modes + 26 sidebar modes |
| **Menús** | Ninguno (contexto implícito) | 6 categorías con 50+ items |
| **Split editor** | No (foco en archivo activo) | Sí (primary + secondary) |
| **Terminal** | Oculta, solo al ejecutar | Visible por defecto, resizable |
| **Estado** | Transitorio (desaparece) | Persistente (localStorage) |
| **Feedback** | Estructurado (bloques) | Crudo (logs) |
| **Archivos** | 1-2 archivos clave | 5819 líneas monolito |
| **Iconos** | Componentes atómicos | SVG inline repetidos |
| **Lógica** | Separada (hooks, components, business) | Mezclada (todo en 1 archivo) |
| **Flujo** | Intención → acción → resultado | Navegación → herramienta → acción |

---

## Objetivo de Reingeniería

### Principios Rectores

1. **Chat-First Architecture**
   - La interfaz principal es un chat con contexto
   - Todas las herramientas se invocan desde el chat
   - La GUI es secundaria: solo para visualización estructurada

2. **Lazy On-Demand Loading**
   - Ningún panel se carga por defecto
   - Los paneles se invocan bajo demanda (via chat o shortcut)
   - Los paneles son modales o tabs temporales, no áreas permanentes

3. **Simplificación de Modos**
   - Eliminar layout modes (classic, compact, focus)
   - Reducir sidebar modes a 3-4 esenciales (explorer, search, activity, git)
   - Mover paneles de laboratorio a comandos de chat

4. **Separación de Concerns**
   - Dividir IDEDashboard.tsx en módulos atómicos:
     - `components/ide/layout/` (layout shell)
     - `components/ide/editor/` (Monaco wrapper)
     - `components/ide/terminal/` (terminal + shell execution)
     - `components/ide/sidebar/` (explorer, search, git)
     - `components/ide/chat/` (chat interface con contexto)
     - `components/ide/panels/` (paneles on-demand)
     - `hooks/ide/` (business logic, state management)
     - `lib/ide/` (constants, types, utilities)

5. **Sistema de Diseño Coherente**
   - Token system unificado (colores, espaciado, tamaños)
   - Iconos como componentes reutilizables (no SVG inline)
   - Tema oscuro consistente (#0B0F19 como base)
   - Contraste claro entre áreas activas vs inactivas

6. **Flujo de Trabajo Natural**
   - Intención → chat → acción → resultado
   - Shortcuts simples (Ctrl+P para quick open, Ctrl+` para terminal, Escape para cerrar)
   - Feedback estructurado (bloques con iconos y estado)
   - Auto-sugerencia de siguiente paso

### Tareas Específicas para el Swarm

1. **Refactorización de Arquitectura**
   - Dividir IDEDashboard.tsx en módulos atómicos
   - Mover iconos SVG a componentes reutilizables (`components/ide/icons/`)
   - Extraer menús contextuales a archivos separados
   - Consolidar hooks de learning en un solo módulo

2. **Eliminación de Paneles No Esenciales**
   - Mover paneles de laboratorio (quantum, multiverse, topology, etc.) a comandos de chat
   - Mantener solo paneles esenciales: explorer, search, git, activity, terminal
   - Hacer paneles on-demand: solo se cargan cuando se invocan

3. **Simplificación de Layout**
   - Layout fijo: sidebar izquierdo (esencial) + editor central + chat derecho (opcional) + terminal inferior (oculto por defecto)
   - Eliminar layout modes (classic, compact, focus)
   - Eliminar split editor secundario
   - Hacer sidebar y terminal colapsables con shortcuts simples

4. **Chat-First Integration**
   - Agregar componente de chat principal (tipo Devin)
   - Conectar chat con comandos de shell, análisis de código, paneles
   - Agregar contexto automático (archivo actual, selección, actividad reciente)
   - Implementar sugerencias de siguiente paso

5. **Sistema de Diseño**
   - Crear `components/ide/design-system/` con tokens, iconos, componentes base
   - Unificar colores (slate, violet, emerald) en un solo archivo
   - Estandarizar tamaños de botones, iconos, espaciado
   - Implementar tema oscuro consistente

6. **Feedback Estructurado**
   - Reemplazar logs crudos de terminal con bloques estructurados
   - Agregar iconos de estado (success, error, pending, info)
   - Implementar actividad log con contexto de acción
   - Agregar auto-sugerencia de acciones siguientes

7. **Shortcuts Simplificados**
   - Ctrl+P: quick open (archivos)
   - Ctrl+Shift+P: command palette (comandos)
   - Ctrl+`: toggle terminal
   - Ctrl+B: toggle sidebar
   - Escape: cerrar modal/panel activo
   - Eliminar shortcuts conflictivos

8. **Performance**
   - Lazy loading de paneles (ya existe, pero needs tuning)
   - Virtualización de file tree si es grande
   - Debouncing de search y command suggestions
   - Memoization de expensive computations

9. **Testing**
   - Agregar tests unitarios para hooks de business logic
   - Agregar tests de integración para flujo de trabajo esencial
   - Agregar tests de E2E para shortcuts y atajos
   - Agregar tests de regresión para cambios de layout

10. **Documentación**
    - Crear `docs/IDE_ARCHITECTURE.md` con arquitectura final
    - Documentar shortcuts, paneles, hooks, componentes
    - Crear guía de onboarding para nuevos desarrolladores
    - Actualizar AGENTS.md con sección de IDE

---

## Cómo Ejecutar Este Prompt

1. **Gemini** delega el trabajo al Swarm via `/api/v1/subagents/execute` con `agent_name: "GitAgent"` (para refactorización de archivos) y `agent_name: "DocumentWriterAgent"` (para documentación)
2. **Gemini** monitorea el progreso via `/api/v1/subagents/status` y `/api/v1/subagents/logs`
3. **Gemino** descubre mejoras via análisis de logs y métricas de tiempo de ejecución
4. **Gemini** valida cambios via `npm run test` (si existe) y `npm run lint` (si existe)
5. **Gemini** commitea cambios via GitAgent con `--yes` flag
6. **Gemini** actualiza STATE.md con evidencia de cambios

---

## Métricas de Éxito

- **Arquitectura**: IDEDashboard.tsx reducido de 5819 a <500 líneas
- **Modos**: sidebar modes reducidos de 26 a 3-4
- **Paneles**: paneles visibles por defecto reducidos de 25+ a 3-4
- **Shortcuts**: shortcuts simplificados de 10+ a 5-6
- **Performance**: tiempo de carga inicial <2s
- **UX**: tiempo para editar archivo + ejecutar comando <10s
- **Cobertura**: tests >80% para hooks y componentes críticos
- **Documentación**: docs completos para arquitectura, shortcuts, onboarding

---

## Notas

- Este prompt es un living document: actualizar con discoveries del Swarm
- Priorizar cambios de arquitectura sobre cambios visuales
- Mantener backward compatibility con features esenciales (explorer, editor, terminal)
- No eliminar funcionalidad: mover a chat-first cuando sea posible
- Validar cada cambio con E2E tests antes de commitear
