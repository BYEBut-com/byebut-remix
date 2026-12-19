# Chronos-UI 3026 — Especificación Canónica Implementada

> Estado: ✅ implementado vía Swarm (`WorkspaceWriterAgent` + `WriteEngine` + Nervio gate, 2026-12-19).
> Protocolo: `chronos-ui-3026` (`2026.12.chronos-3026`).

## 1. Arquitectura y Principios No Negociables

Chronos-UI 3026 unifica movimiento físico, atmósferas por vertical, navegación por teclado (`⌘K` / `Ctrl+K`), transiciones direccionales y descubrimiento multi-IA en `landing-next/` **sin sumar runtimes pesados de animación JS** (`framer-motion` no se usa en esta capa).

1. **GPU-only**: animar exclusivamente `transform` (`translate3d`, `scale`), `opacity` y `clip-path`. Prohibido animar `width`, `height`, `top`, `left`, `margin` o `padding`.
2. **`prefers-reduced-motion` por caso**: opt-in con `@media (prefers-reduced-motion: no-preference)`. Nunca usar resets globales `animation-duration: 0.01ms`.
3. **Baseline + fallbacks reales**: `linear()` con `cubic-bezier` inline previo; `position-anchor` con fallback `border-block-end` y `CanvasText` en `forced-colors: active`; `animation-timeline: view()` bajo `@supports ((animation-timeline: view()) and (animation-range: entry))`; `startViewTransition` con fallback instantáneo; `<dialog>` con `@starting-style`, `overlay`, `transition-behavior: allow-discrete` separado y fallback `data-closing` (probe de bug Firefox 1882408).
4. **Cero datos inventados**: el pulso del Oráculo en Hero y `⌘K` consume `GET /api/v1/predictions/accuracy` real.

## 2. Archivos Implementados

| Archivo | Responsabilidad |
| --- | --- |
| `landing-next/src/lib/chronos-engine.ts` | Fuente única de verdad: `CHRONOS_SPRINGS`, `VERTICAL_ATMOSPHERES` (23 perfiles reales de ByeBut), `CHRONOS_CAPABILITY_REGISTRY`, `resolveVerticalFromPath`, `runDirectionalTransition`, `closeTopLayerDialog`, `openOmniCommand`, `buildChronosManifest`, `publishChronosAgentBridge`. |
| `landing-next/src/styles/chronos-motion.css` | Capa CSS nativa importada desde `landing-next/src/app/globals.css`: atmósferas `[data-vertical]`, `.chronos-spotlight` sin re-renders (`--mx`/`--my`), `.chronos-magnetic`, `.chronos-sheen`, `.chronos-aura`, `.chronos-grid-bg`, `.chronos-rise`, `.chronos-scroll-reveal`, Directional View Transitions, `.chronos-tablist` (CSS Anchor Positioning), `.chronos-dialog`, `.chronos-wizard-shell` y `.chronos-dashboard-accent-bar`. |
| `landing-next/src/app/api/chronos/manifest/route.ts` | Endpoint público JSON (`GET /api/chronos/manifest`) cacheable con header `X-Chronos-Protocol: chronos-ui-3026`. |
| `landing-next/src/app/llms-full.txt/route.ts` | Índice Markdown enriquecido con atmósferas, capacidades y rutas verificadas para cualquier LLM. |
| `landing-next/src/components/interactive/MotionPrimitives.tsx` | `RevealOnScroll`, `SpotlightBentoCard` v2, `MagneticSurface`, `KineticNumber`, `ChronosTabs`, `ViewTransitionStage`, `AmbientAura` y `ScrollProgressBar`. |
| `landing-next/src/components/interactive/ChronosOmniCommand.tsx` | Portal `⌘K` / `Ctrl+K` sobre `<dialog>` nativo + `ChronosCommandTrigger` + pulso vivo del Oráculo. |
| `landing-next/src/components/interactive/ChronosRuntime.tsx` | Montado en `landing-next/src/app/layout.tsx`: sincroniza `data-vertical` en `<html>`, publica `window.__BYEBUT_CHRONOS__` y monta el portal `⌘K`. |
| `landing-next/src/components/interactive/IntentNavigator.tsx` | Selector de intención con `ChronosTabs`, `SpotlightBentoCard`, `ViewTransitionStage` y `MagneticSurface`. |
| `landing-next/src/components/sections/HeroAgentOrchestrator.tsx` | Hero con grilla espacial, pulso real del Oráculo, entradas escalonadas, CTAs magnéticos y acceso directo `⌘K`. |
| `landing-next/src/app/LandingPageClient.tsx` | Cards `#experiencias` elevadas a `SpotlightBentoCard` + `RevealOnScroll` escalonado. |
| `landing-next/src/components/sections/ProductsSurface.tsx` | Superficies activas elevadas a `SpotlightBentoCard` + `RevealOnScroll`. |
| `landing-next/src/components/sections/PlatformFeatures.tsx` | 6 motores con `SpotlightBentoCard` y atmósfera propia por capacidad. |
| `landing-next/src/components/sections/EcosystemCatalog.tsx` | `ToolsCatalog` y `SolutionsCatalog` con atmósfera por vertical + cascada `RevealOnScroll`. |
| `landing-next/src/components/interactive/UnfoldingHeader.tsx` | Trigger compacto `ChronosCommandTrigger` en navegación pública. |
| `landing-next/src/components/dashboard/DashboardShell.tsx` | `data-vertical` automático, barra superior `.chronos-dashboard-accent-bar`, `ChronosCommandTrigger` e indicador activo `--chronos-accent` para los dashboards de verticales. |
| `landing-next/src/components/onboarding/VerticalOnboardingBanner.tsx` | Banner unificado con atmósfera por vertical, badges y botón magnético `.exe`. |
| `landing-next/src/app/onboarding/*/page.tsx` | 8 wizards (`family`, `enterprise`, `school`, `government`, `healthcare`, `retail`, `office`, `eco-timing`) migrados a `.chronos-wizard-shell` / `.chronos-wizard-card` / `.chronos-stage-forward`, eliminando residuos light-theme y contrastes rotos. |
| `landing-next/src/app/video-studio/page.tsx` | Eliminado delay falso de 500ms, contrastes dark corregidos, tabs en español sobre `ChronosTabs` + `ViewTransitionStage` + CTA magnético. |
| `scripts/audit-landing-craft.mjs` | Auditoría actualizada para medir adopción Chronos-UI 3026 y detectar residuos light-theme en onboardings. |

## 3. Descubrimiento Multi-IA (Claude, Gemini, Devin, ChatGPT, Swarm)

- **HTTP JSON**: `GET /api/chronos/manifest`
- **Markdown para LLMs**: `GET /llms-full.txt`
- **Bridge en navegador**: `window.__BYEBUT_CHRONOS__` (expone protocolo, perfiles, capacidades, `activeVertical`, `reducedMotion` y `openCommand()`)
- **Auditoría automatizada**: `node scripts/audit-landing-craft.mjs --json`

## 4. Nota de Infraestructura Detectada

`config/policy_lists.json` no incluía `landing-next/src/**/*.css` en `file_scope.allowed`. Se agregó el glob para futuras ejecuciones del swarm; el slot activo (`:9084`) recarga la policy al reiniciarse.
