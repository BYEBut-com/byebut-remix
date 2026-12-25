> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Auditoría B-07 — Clasificación de paneles/componentes del IDE interno

**Fecha**: 2026-11-30
**Alcance**: `landing-next/src/components/ide/` (~166 archivos) + `landing-next/src/app/ide/`
**Método**: verificación contra disco + grep de imports en todo `landing-next/src` (excluyendo `_attic`, `.stories.*`, `.test.*`).
**Doc origen**: `docs/audits/VSCode-audit-2026-11-30.md` §B-07.

## Hallazgo principal (corrige AGENTS.md)

La afirmación histórica de AGENTS.md ("`FloatingPanel/`, `NeuralMediaStudioPanel/` salvo TimelineTab, `AutonomousAgentPanel`, `SidebarGroup`, `ScientificCalculatorWidget` están huérfanos en `components/ide/`") está **desactualizada**:

- `FloatingPanel/`, `AutonomousAgentPanel`, `SidebarGroup`, `ScientificCalculatorWidget` y una versión vieja de `NeuralMediaStudioPanel/` **ya no viven en `components/ide/`** — están archivados en `landing-next/src/components/_attic/ide/` (64 archivos). Nadie los importa (los únicos hits de `_attic` en `src/` son comentarios).
- El `NeuralMediaStudioPanel/` que **sí** existe en `components/ide/` tiene solo 5 archivos (no ~12) y está **completamente wired**: `TimelineTab` se carga lazy desde `components/video/NeuralStudioSovereign.tsx:24`, que a su vez se monta en `app/dashboard/video-studio/page.tsx:16`.
- `IDEDashboard.tsx` ya tiene un **manifest lazy inline**: 23 llamadas a `next/dynamic` (líneas ~40–188) que importan todos los paneles pesados. No existe un archivo de manifest separado.

## Estado real por directorio

### Raíz de `components/ide/` — todo WIRED

`IDEDashboard` se monta desde `app/ide/page.tsx` y `app/dashboard/ide/page.tsx`. Los paneles se importan con `dynamic()` (code-splitting) salvo los livianos.

| Componente                                                                                                                                                                                                                  | Estado | Evidencia                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PredictionsPanel.tsx`                                                                                                                                                                                                      | wired  | `IDEDashboard.tsx:40` (dynamic), render `:3570`                                                                                                                 |
| `DRPStatusPanel.tsx` / `DRPSmokeTestPanel.tsx`                                                                                                                                                                              | wired  | `IDEDashboard.tsx:46,49`, render `:5031-5032`                                                                                                                   |
| `AppGeneratorPanel.tsx`                                                                                                                                                                                                     | wired  | `IDEDashboard.tsx:55`, render `:3576`                                                                                                                           |
| `AutoDiscoveryPanel.tsx`                                                                                                                                                                                                    | wired  | `IDEDashboard.tsx:73`, render `:3588`; también `app/ide/auto-discovery/page.tsx:4`                                                                              |
| `EvolutionLedgerPanel.tsx`                                                                                                                                                                                                  | wired  | `IDEDashboard.tsx:79`, render `:3594`                                                                                                                           |
| `TechnicalDebtPanel.tsx`                                                                                                                                                                                                    | wired  | `IDEDashboard.tsx:85`, render `:3600`; también `app/ide/technical-debt/page.tsx:4`                                                                              |
| `FullStackPanel.tsx`                                                                                                                                                                                                        | wired  | `IDEDashboard.tsx:91`, render `:3612`; también `app/ide/full-stack/page.tsx:4`                                                                                  |
| `LocalRustPanel.tsx`                                                                                                                                                                                                        | wired  | `IDEDashboard.tsx:95`, render `:3606`                                                                                                                           |
| `ContinuousLearningPanel.tsx`                                                                                                                                                                                               | wired  | `IDEDashboard.tsx:99`, render `:3618`                                                                                                                           |
| `TechRadarPanel.tsx`                                                                                                                                                                                                        | wired  | `IDEDashboard.tsx:105`, render `:3624`                                                                                                                          |
| `SettingsPanel.tsx`                                                                                                                                                                                                         | wired  | `IDEDashboard.tsx:109`, render `:5636`                                                                                                                          |
| `MultiversePanel.tsx`                                                                                                                                                                                                       | wired  | `IDEDashboard.tsx:112`, render `:3636`                                                                                                                          |
| `QuantumSwarmPanel/`                                                                                                                                                                                                        | wired  | `IDEDashboard.tsx:119` (dynamic `./QuantumSwarmPanel`), render `:3642`                                                                                          |
| `QuantumSpeculativePanel.tsx`                                                                                                                                                                                               | wired  | `IDEDashboard.tsx:126`, render `:3648`                                                                                                                          |
| `BiologicalHealingPanel/`                                                                                                                                                                                                   | wired  | `IDEDashboard.tsx:135-136` (dynamic `./BiologicalHealingPanel`), render `:3630`                                                                                 |
| `KnowledgeSynthesizerPanel/`                                                                                                                                                                                                | wired  | `IDEDashboard.tsx:147-148`, render `:3654`                                                                                                                      |
| `EnergyDiscoveryLabPanel/`                                                                                                                                                                                                  | wired  | `IDEDashboard.tsx:157`, render `:3660`                                                                                                                          |
| `ElectroGravitationalTopology3D.tsx`                                                                                                                                                                                        | wired  | `IDEDashboard.tsx:164`, render `:3582`; también `app/ide/topology-3d/page.tsx:7`                                                                                |
| `WorkflowExecution.tsx`                                                                                                                                                                                                     | wired  | `IDEDashboard.tsx:172` (dynamic)                                                                                                                                |
| `MetricsDashboard.tsx`                                                                                                                                                                                                      | wired  | `IDEDashboard.tsx:181-182` (dynamic)                                                                                                                            |
| `VoiceCommandRegistry.tsx`                                                                                                                                                                                                  | wired  | `IDEDashboard.tsx:188` (dynamic)                                                                                                                                |
| `ChatBuildPanel`                                                                                                                                                                                                            | wired  | `IDEDashboard.tsx:61` → `../agent/ChatBuildPanel` (fuera de `ide/`)                                                                                             |
| `DisruptiveAppGenerator.tsx`                                                                                                                                                                                                | wired  | `app/ide/app-generator/page.tsx:4`, `app/dashboard/ide/app-generator/page.tsx:4`                                                                                |
| `StudioPanel.tsx`                                                                                                                                                                                                           | wired  | `app/ide/studio/page.tsx:8`                                                                                                                                     |
| `RepairApprovalsPanel.tsx`                                                                                                                                                                                                  | wired  | `app/ide/repairs/page.tsx:4`                                                                                                                                    |
| `SemanticSidebar.tsx`                                                                                                                                                                                                       | wired  | import estático `IDEDashboard.tsx:209`, render `:3900`; tipo `SidebarMode` usado por `VoiceCommandRegistry.tsx:12`                                              |
| `IDEDesignSystem.tsx`, `IDEPredictorBar.tsx`, `IDEResizeHandle.tsx`                                                                                                                                                         | wired  | imports estáticos `IDEDashboard.tsx` (~`:176-178`)                                                                                                              |
| `sidebarWidth.ts`, `editorTabs.ts`, `editorPreferences.ts`, `ideSearch.ts`, `terminalSessions.ts`, `types.ts`                                                                                                               | wired  | imports desde `IDEDashboard.tsx` / `SettingsPanel.tsx` / paneles hijos                                                                                          |
| `localRust.ts`, `predictionLearning.ts`, `workflowAnalytics.ts`, `learningBatterySync.ts`                                                                                                                                   | wired  | importados por `LocalRustPanel`, `ContinuousLearningPanel`, `MetricsDashboard`/`VoiceCommandRegistry`/`WorkflowExecution`, y los 4 hooks `use*` respectivamente |
| Hooks `useCodeAnalysisAgent`, `useMetaLearningEngine`, `useUserStyleLearning`, `usePatternDetection`, `useFeedbackLoop`, `InlineHints`, `SmartHoverDecorations`, `TerminalCommandPrediction`, `RelevanceBasedPanelOrdering` | wired  | importados por `IDEDashboard.tsx` (imports `:32-38`) y/o `useCodeAnalysisAgent.ts`                                                                              |

### `components/ide/BiologicalHealingPanel/` (15 archivos) — WIRED

`index.tsx` importado por `IDEDashboard.tsx:135-136` (dynamic). Subcomponentes todos referenciados por `index.tsx:36-41` (`AlertToast`, `AuditLogTab`, `HistoricalMetricsChart`, `TrendingAnalysisPanel`, `PredictionPanel`, `PoliciesPanel`, `types`).

### `components/ide/EnergyDiscoveryLabPanel/` (3 archivos) — WIRED

`IDEDashboard.tsx:157` dynamic; `types.ts` importado por `index.tsx:17`.

### `components/ide/KnowledgeSynthesizerPanel/` (5 archivos) — WIRED

`IDEDashboard.tsx:147-148` dynamic; `CostTracker` y `KnowledgeGraph` importados por `index.tsx:28-29`.

### `components/ide/QuantumSwarmPanel/` (3 archivos) — WIRED

`IDEDashboard.tsx:119` dynamic; `types.ts` por `index.tsx:15`.

### `components/ide/NeuralMediaStudioPanel/` (5 archivos) — WIRED (vía ruta alternativa)

| Archivo                  | Estado | Evidencia                                                                                                                                                                                                  |
| ------------------------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TimelineTab.tsx`        | wired  | `components/video/NeuralStudioSovereign.tsx:24` — `lazy(() => import('@/components/ide/NeuralMediaStudioPanel/TimelineTab'))`; `NeuralStudioSovereign` montado en `app/dashboard/video-studio/page.tsx:16` |
| `TimelineMultiTrack.tsx` | wired  | importado por `TimelineTab.tsx:19`                                                                                                                                                                         |
| `MotionBrush.tsx`        | wired  | importado por `TimelineTab.tsx:20`                                                                                                                                                                         |
| `timeline-types.ts`      | wired  | importado por `TimelineTab.tsx:23`, `MotionBrush.tsx:41`, `TimelineMultiTrack.tsx:41`                                                                                                                      |

El resto del antiguo panel (BatchTab, ImageGenerator, VideoGenerator, GifGenerator, MediaGallery, TemplatesTab) **ya está en `_attic/ide/NeuralMediaStudioPanel/`** (12 archivos) — decisión previa de archivar, no regenerar acá.

### `components/ide/casino/` (22 archivos) — WIRED, con 1 archivo DEAD

`CasinoPanel` montado por `app/ide/casino/page.tsx:1`. Grafo de imports desde `CasinoPanel.tsx:19-33` alcanza: `ParticleBurst`, `CasinoScene3D`, `BrandMark`, `BtcTicker`, `CrashGame`, `DiceGame`, `BaccaratTable`, `RouletteTable`, `SlotsMachine`, `MinesGame`, `PlinkoGame`, `skins.ts`, `CasinoHost` (→`CasinoHost3D`), `GameEmblem`, `gameFeel.ts`. `RouletteTable` alcanza `RouletteWheel` y `RouletteWheel3D`; `SlotsMachine` alcanza `reelEngine.ts`; `symbols.tsx` es importado por `CasinoPanel`/`GameEmblem`/`SlotsMachine`.

| Archivo             | Estado   | Evidencia                                                                                                                                                                     |
| ------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CasinoAvatar.tsx`  | **dead** | `grep "CasinoAvatar"` en todo `src/` (excl. `_attic`): solo la propia definición (`CasinoAvatar.tsx:31`). Sin imports, sin stories, sin tests. Candidato a borrar o archivar. |
| Resto (21 archivos) | wired    | cadena de imports descrita arriba                                                                                                                                             |

Nota: el dir `casino/` **no tiene `.stories.tsx`** — los componentes se documentan solo por uso real.

### `components/ide/generator/` (8 archivos) — STORY-ONLY

Los 4 componentes (`GenerationComplete`, `GenerationProgress`, `GeneratorForm`, `TemplateSelector`) solo son importados por sus propios `.stories.tsx` (`@/components/ide/generator/...`). `grep` de los nombres en todo `src/` no arroja ningún import de producción; tampoco se importan entre sí ni desde `DisruptiveAppGenerator`/`AppGeneratorPanel` (que usan `/api/v1/generator/*` directo).

**Recomendación**: mantener story-only o integrar en `AppGeneratorPanel`/`DisruptiveAppGenerator` si se quiere esa UX; si no, archivar.

### `components/_attic/ide/` (64 archivos) — YA ARCHIVADO

Contiene `FloatingPanel/` (~40 archivos), `AutonomousAgentPanel(.stories).tsx`, `ScientificCalculatorWidget(.stories).tsx`, `SidebarGroup(.stories).tsx`, `NeuralMediaStudioPanel/` (versión vieja, 12 archivos). Cero imports desde código vivo (solo comentarios en `app/admin/internal/subagent-executor/page.tsx` y `components/agent/ByeButAgentConsole.tsx`). **Acción: ninguna — ya está en su lugar.**

## Rutas `app/ide/` auditadas

| Ruta                                           | Qué monta                           | Estado                         |
| ---------------------------------------------- | ----------------------------------- | ------------------------------ |
| `app/ide/page.tsx`                             | `IDEDashboard`                      | wired                          |
| `app/dashboard/ide/page.tsx`                   | `IDEDashboard`                      | wired                          |
| `app/ide/app-generator/page.tsx`               | `DisruptiveAppGenerator`            | wired                          |
| `app/ide/auto-discovery/page.tsx`              | `AutoDiscoveryPanel`                | wired                          |
| `app/ide/casino/page.tsx`                      | `casino/CasinoPanel`                | wired                          |
| `app/ide/full-stack/page.tsx`                  | `FullStackPanel`                    | wired                          |
| `app/ide/repairs/page.tsx`                     | `RepairApprovalsPanel`              | wired                          |
| `app/ide/studio/page.tsx`                      | `StudioPanel`                       | wired                          |
| `app/ide/technical-debt/page.tsx`              | `TechnicalDebtPanel`                | wired                          |
| `app/ide/topology-3d/page.tsx`                 | `ElectroGravitationalTopology3D`    | wired                          |
| `app/ide/landing-preview/[sessionId]/page.tsx` | página standalone (spec de landing) | wired (dinámica por sessionId) |
| `app/ide/preview/[sessionId]/page.tsx`         | iframe de preview con metadata      | wired                          |

## Resumen de clasificación

| Categoría    | Cantidad                                | Detalle                                        |
| ------------ | --------------------------------------- | ---------------------------------------------- |
| wired        | ~45 componentes/paneles + helpers/hooks | todo `components/ide/` salvo excepciones abajo |
| story-only   | 4 componentes en `generator/`           | solo `.stories.tsx` los importan               |
| dead         | 1 archivo                               | `casino/CasinoAvatar.tsx`                      |
| ya archivado | 64 archivos                             | `components/_attic/ide/`                       |

## Recomendaciones

1. **Corregir AGENTS.md §1.1**: los "paneles huérfanos" ya están en `_attic/ide/`; `NeuralMediaStudioPanel` está wired vía `NeuralStudioSovereign`. El IDE ya tiene lazy-loading por `next/dynamic` — no hace falta "sistema de lazy panels" nuevo, solo mantener el patrón.
2. **`casino/CasinoAvatar.tsx`**: borrar o mover a `_attic` (no tiene stories ni tests; es código muerto real).
3. **`generator/`**: decidir — integrar los 4 componentes en `AppGeneratorPanel`/`DisruptiveAppGenerator` o archivar. Hoy son story-only puro.
4. **`_attic/ide/`**: dejar como está; es el destino correcto para `FloatingPanel`, `AutonomousAgentPanel`, `SidebarGroup`, `ScientificCalculatorWidget` y el viejo `NeuralMediaStudioPanel`.

## Limitaciones

- No se ejecutaron builds ni typecheck (auditoría estática solamente).
- Los conteos de "wired" se basan en imports estáticos/dinámicos; no se verificó en runtime que cada panel renderice sin error.
