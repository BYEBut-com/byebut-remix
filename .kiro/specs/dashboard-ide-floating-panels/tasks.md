# Implementation Tasks: Dashboard IDE con Paneles Flotantes

## Overview

Transformar el panel fijo del Agente Rust en un **panel flotante adaptativo** con FAB colapsable, redimensionamiento fluido, persistencia en localStorage y soporte responsivo completo (mobile, tablet, desktop).

**Objetivo**: Implementación end-to-end verificable en orden de ejecución, sin dependencias circulares.

---

## Task Organization

### Estrategia de Implementación

1. **Fase 1 (Foundation)**: Context, tipos, hooks de persistencia y estado global
2. **Fase 2 (Core Components)**: FloatingPanelManager, FloatingAgentPanel, sub-componentes
3. **Fase 3 (Event Handlers)**: Click, drag, resize, keyboard, window listeners
4. **Fase 4 (Styling)**: CSS Grid/Flexbox, animaciones, responsive breakpoints, dark theme
5. **Fase 5 (Integration)**: Modificar IDEDashboard, conectar con ByeButAgentConsole
6. **Fase 6 (A11y & Polish)**: ARIA labels, focus management, reduced-motion support
7. **Fase 7 (Testing)**: Unit tests, integration tests, E2E tests

---

## Tasks

- [ ] **1. Setup y Estructuras Base**
  - Crear directorio de componentes y tipos
  - Definir interfaces TypeScript
  - Crear Context para FloatingPanelManager
  - _Requirements: 1, 2, 3, 4_

  - [x] 1.1 Crear archivo `landing-next/app/components/IDEDashboard/FloatingPanel/types.ts`
    - Definir tipos: `FloatingPanelState`, `Position`, `Widths`, `Breakpoint`, `FloatingPanelContextType`
    - Definir constantes: `PANEL_DEFAULTS`, `BREAKPOINT_RULES`, `BREAKPOINT_THRESHOLDS`, `STORAGE_KEYS`
    - Definir tipos de acciones para reducer (si aplica)
    - Verificación: `npm run type-check` pasa sin errores de tipos

  - [~] 1.2 Crear archivo `landing-next/app/components/IDEDashboard/FloatingPanel/constants.ts`
    - FAB size, offsets, snap distance
    - Transition durations, debounce delays, throttle delays
    - Breakpoint pixel values
    - localStorage key prefixes
    - Verificación: Constantes usadas en el resto del código

  - [~] 1.3 Crear archivo `landing-next/app/components/IDEDashboard/FloatingPanel/FloatingPanelContext.tsx`
    - Context: `FloatingPanelContext` con tipo `FloatingPanelContextType | undefined`
    - Provider component: `FloatingPanelProvider` que wrappea el árbol
    - Estado inicial desde localStorage (con fallback a defaults)
    - Export del context y provider
    - Verificación: `npm run type-check` pasa, componentes pueden usar `useContext(FloatingPanelContext)`

---

- [ ] **2. Hooks Personalizados**
  - Implementar hooks para acceso a estado y persistencia
  - _Requirements: 4, 12_

  - [~] 2.1 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/hooks/useFloatingPanel.ts`
    - Hook: `useFloatingPanel()` → retorna estado y acciones
    - Actions: `expandPanel()`, `collapsePanel()`, `togglePanel()`, `setPosition()`, `setWidths()`, `setBreakpoint()`, `resetToDefaults()`
    - Error handling graceful si Context no exists
    - Verificación: Hook retorna objeto con shape esperado, type-checks

  - [~] 2.2 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/hooks/usePanelPersistence.ts`
    - Abstracción de localStorage: `save()`, `load()`, `clear()`
    - Validación de esquema (no guardar data corrupta)
    - Manejo de QuotaExceededError (limpiar datos viejos y reintentar)
    - Try/catch sin throwing (solo logging)
    - Verificación: Datos se guardan/cargan correctamente de localStorage

  - [~] 2.3 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/hooks/useBreakpoint.ts`
    - Hook: `useBreakpoint()` → retorna breakpoint actual (`'mobile' | 'tablet' | 'desktop'`)
    - Usa window.matchMedia para eficiencia (no continuo polling)
    - Listener en window resize
    - Retorna durante SSR sin breaking
    - Verificación: Breakpoint cambia correctamente al redimensionar window

  - [~] 2.4 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/hooks/useReducedMotion.ts`
    - Hook: `useReducedMotion()` → retorna boolean
    - Usa window.matchMedia('(prefers-reduced-motion: reduce)')
    - Listener para cambios (ej: usuario cambia setting del SO)
    - Fallback a false si no soportado
    - Verificación: Respeta setting del navegador

  - [~] 2.5 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/hooks/useWindowResize.ts`
    - Hook: `useWindowResize(callback, throttleDelay)`
    - Throttle en callback para evitar spam
    - Cleanup listeners en unmount
    - Trigger inicial al montar para valores correctos
    - Verificación: Callback se invoca con throttle correcto al redimensionar

---

- [ ] **3. Manager & State Logic**
  - Implementar gestor central de estado del panel
  - _Requirements: 1, 2, 3, 4, 5, 6, 12_

  - [~] 3.1 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/FloatingPanelManager.tsx`
    - Componente: `FloatingPanelManager` con useReducer o useState para estado complejo
    - Estado: `isExpanded`, `position`, `widths`, `breakpoint`, `isTransitioning`, `error`
    - Carga estado inicial desde localStorage en useEffect
    - Watchers de estado → persistencia con debounce (500ms)
    - Métodos públicos expuestos via Context: expand, collapse, toggle, setPosition, setWidths, setBreakpoint, reset
    - Auto-collapse en mobile si resize desde desktop
    - Error state para localStorage corrupto
    - Verificación: Estado centralizado funciona, mutations persisten

  - [~] 3.2 Implementar lógica de responsive breakpoints
    - En useEffect, listener de window resize
    - Detect breakpoint changes vía `useBreakpoint()`
    - En mobile (<600px): auto-collapse si estava expandido
    - En mobile: forceCollapsed = true
    - En tablet/desktop: allow expand
    - Update de posición del FAB si queda fuera de viewport
    - Verificación: Breakpoint changes trigger acciones correctas

  - [~] 3.3 Implementar snapshot de estado en sessionStorage (opcional)
    - Usar `lastUpdated` timestamp para detectar cambios
    - Guardar snapshot cada 1s si hubo cambios (throttle)
    - Recuperar en caso de crash del navegador
    - Verificación: Snapshot funciona, no interfiere con localStorage

---

- [ ] **4. Componentes Principales**
  - Armar componentes React que renderizan la UI
  - _Requirements: 1, 2, 7, 8, 9_

  - [~] 4.1 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/FAB.tsx`
    - Componente: `<FAB />`
    - Props: `position`, `onMouseDown`, `onClick`, `aria-label`, `aria-expanded`
    - Renderiza: div 48x48px con icono de Rust
    - Estilos: posición fixed, z-index 999, cursor grab
    - Accesibilidad: role="button", tabIndex={0}, ENTER/SPACE para click
    - Hover effect: scale 1.1, shadow intenso
    - Active effect: scale 0.95
    - Focus outline visible (2px, color accesible)
    - Verificación: Component renders, accepts clicks, keyboard navigation

  - [~] 4.2 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/PanelHeader.tsx`
    - Componente: `<PanelHeader onClose />`
    - Renderiza: h2 "Agente Rust" + botón close (X icon)
    - Estilos: flex, 16px padding, border-bottom, background panel-header
    - Botón close: 32x32px, hover background, focus outline
    - Accesibilidad: h2 es heading, button tiene aria-label
    - Verificación: Header renders, close button clickeable

  - [~] 4.3 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/ResizeHandle.tsx`
    - Componente: `<ResizeHandle onMouseDown, onKeyDown />`
    - Renderiza: div 4px wide, full height, posición absolute left
    - Estilos: cursor col-resize, background resize-handle, hover effect
    - Accesibilidad: role="separator", aria-orientation="horizontal", tabIndex={0}, keyboard handlers
    - Visual feedback: hover amplía a 8px, cambia color
    - Focus outline visible
    - Verificación: Draggable, responde a keys

  - [~] 4.4 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/PanelContent.tsx`
    - Componente: `<PanelContent children />`
    - Renderiza: div con flex-1, overflow-y auto, scrollbar styling
    - Props: children (contenido del agente)
    - Estilos: padding 16px, background panel-bg, scrollbar thin + styled
    - Verificación: Scrollable, children render correctamente

  - [~] 4.5 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/FloatingAgentPanel.tsx`
    - Componente principal: `<FloatingAgentPanel {...props} children />`
    - Props: `isExpanded`, `position`, `widths`, `breakpoint`, `onCollapse`, `onResize`, `onMove`, `children`
    - Renderiza condicional:
      - Si isExpanded: Header + ResizeHandle + PanelContent
      - Si !isExpanded: FAB
    - Data attrs para CSS: `data-expanded`, `data-mode` (split/overlay)
    - Accesibilidad: aria-expanded en FAB, role structure
    - Transitions: 300ms ease-in-out (respeta prefers-reduced-motion)
    - Verificación: Expands/collapses, renders children, transitions smooth

---

- [x] **5. Event Handlers & Interactions** — ✅ COMPLETADO 2026-09-30
  - Implementar lógica de click, drag, resize, keyboard
  - _Requirements: 3, 5, 7, 8, 9_

  - [x] 5.1 Crear `landing-next/src/components/ide/FloatingPanel/handlers/handleFABClick.ts` — 2026-09-30
    - Función: `handleFABClick(manager, announcer)`
    - Transición: setIsTransitioning(true) → setTimeout(false, 300)
    - Estado: setIsExpanded(true)
    - Persistencia: save('agent-panel-state')
    - Accesibilidad: announceToScreenReader('Panel expandido')
    - Focus: setTimeout → focus en panel header
    - Verificación: ✅ Panel expande, anuncio a screen reader, focus moves

  - [x] 5.2 Crear `landing-next/src/components/ide/FloatingPanel/handlers/handleCollapseButtonClick.ts` — 2026-09-30
    - Función: `handleCollapseButtonClick(manager, announcer)`
    - Transición: setIsTransitioning(true) → setTimeout(false, 300)
    - Estado: setIsExpanded(false)
    - Persistencia: save('agent-panel-state')
    - Accesibilidad: announceToScreenReader('Panel colapsado')
    - Focus: setTimeout → focus en FAB
    - Verificación: ✅ Panel colapsa, focus vuelve a FAB

  - [x] 5.3 Crear `landing-next/src/components/ide/FloatingPanel/handlers/handleResizeDrag.ts` — 2026-09-30
    - Función: `handleResizeDragStart(e, manager, announcer)`
    - Mouse down: capturar startX, startEditorWidth
    - Mouse move: debounce 16ms (60fps)
      - Calcular delta
      - Clamp: editor min 300px, agent min 350px
      - Update widths sin persistir
      - Cursor: 'col-resize'
    - Mouse up:
      - Persistencia: save('panel-widths')
      - Reset cursor
      - Announce: "Panel redimensionado: X%, Y%"
    - Verificación: ✅ Resize fluido, clamps funciona, persiste

  - [x] 5.4 Crear `landing-next/src/components/ide/FloatingPanel/handlers/handleFABDrag.ts` — 2026-09-30
    - Función: `handleFABDragStart(e, manager, announcer)`
    - Mouse down: capturar startX, startY
    - Mouse move: NO debounce, smooth en tiempo real
      - Calcular delta respecto a mouse actual
      - Clamp: 10px offset desde edges, max viewport
      - Update position
      - Cursor: 'grabbing'
    - Mouse up:
      - Magnetic snap a esquinas (si < 100px distancia)
      - Persistencia: save('fab-position')
      - Reset cursor
    - Verificación: ✅ FAB draggable, snaps a esquinas, smooth movement

  - [x] 5.5 Crear `landing-next/src/components/ide/FloatingPanel/handlers/handleKeyboardShortcuts.ts` — 2026-09-30
    - Función: `setupKeyboardShortcuts(manager, announcer)`
    - ESC key: si isExpanded → collapse
    - Arrow keys (en ResizeHandle focus):
      - ArrowLeft: aumentar editor width (-2%)
      - ArrowRight: reducir editor width (+2% agent)
      - Enter: persistir
    - Enter en FAB: expand
    - Space en FAB: expand (preventDefault)
    - Return: cleanup listener
    - Verificación: ✅ Keyboard shortcuts funciona, ESC colapsa

  - [x] 5.6 Crear `landing-next/src/components/ide/FloatingPanel/handlers/handleWindowResize.ts` — 2026-09-30
    - Función: setupWindowResizeListener(manager, announcer)
    - Throttle 250ms
    - Detect breakpoint change
    - Si mobile (<600px) && isExpanded → auto-collapse + announce
    - Validar posición FAB (no salga viewport)
    - Return cleanup
    - Verificación: ✅ Window resize triggers correct behaviors

---

- [ ] **6. Styling & Theme**
  - Implementar CSS completo con responsive breakpoints y dark theme
  - _Requirements: 6, 7_

  - [~] 6.1 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/styles.module.css`
    - Container principale IDE: grid layout
      - Desktop: `grid-template-columns: var(--editor-width) var(--agent-width)`
      - Mobile: `grid-template-columns: 1fr` (single column)
    - Editor area: grid-column 1, overflow auto
    - Panel area: grid-column 2 (desktop), fixed (mobile overlay)
    - FAB: position fixed, 48x48px, z-index 999
    - Transition: 300ms ease-in-out (respeta prefers-reduced-motion)
    - Verificación: Styles aplicadas, grid responsive

  - [~] 6.2 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/styles-responsive.css`
    - Mobile (<600px):
      - FAB always visible
      - Panel overlay mode: 80% width, 60% height max
      - No resize handle
      - Editor has dark overlay (opacity 0.4) cuando panel visible
    - Tablet (600-1199px):
      - Editor 60%, Agent 40%
      - Split mode, resize handle visible
      - FAB hidden
    - Desktop (≥1200px):
      - Editor 50%, Agent 50% (user-configurable)
      - Split mode, resize handle visible
      - FAB hidden
    - Landscape (<400px height):
      - Panel height: 50% max
    - Verificación: Responsive styles aplicadas correctamente

  - [~] 6.3 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/styles-theme.css`
    - CSS Variables light theme:
      - `--color-editor-bg`, `--color-panel-bg`, `--color-border`, etc.
    - CSS Variables dark theme (prefers-color-scheme: dark)
    - FAB styles: background, hover, active, focus
    - PanelHeader styles: background, border, text
    - ResizeHandle styles: background, hover, cursor
    - PanelContent scrollbar styling
    - Transitions: smooth, respeta prefers-reduced-motion
    - Animations: slideInRight para overlay mode
    - Verificación: Theme colors aplicadas, dark mode funciona

  - [~] 6.4 Crear `landing-next/app/components/IDEDashboard/FloatingPanel/styles-animations.css`
    - Expand/Collapse animations: opacity fade in/out, scale
    - FAB hover: scale 1.1, shadow intenso
    - FAB active: scale 0.95
    - ResizeHandle hover: highlight, width expand
    - slideInRight animation para overlay
    - prefers-reduced-motion: animations → none
    - Verificación: Animations smooth, respetan preference

  - [~] 6.5 Integrar estilos en componentes
    - Importar módulos CSS en componentes
    - Aplicar className condicionales según estado (isExpanded, breakpoint, isDragging)
    - Data attributes para CSS selectors (data-expanded, data-mode, etc.)
    - Verificación: Estilos aplican correctamente

---

- [ ] **7. Integration con IDEDashboard**
  - Modificar componente existente para usar FloatingPanel
  - _Requirements: 1, 2, 11, 13_

  - [~] 7.1 Modificar `landing-next/app/components/IDEDashboard.tsx`
    - Wrappear contenido con `<FloatingPanelProvider>`
    - Cambiar layout de layout VERTICAL (editor top, agent bottom) a HORIZONTAL (side-by-side)
    - Usar `useFloatingPanel()` hook para acceder a estado
    - Pasar widths al editor: `<EditorArea width={widths.editor + '%'} />`
    - Renderizar `<FloatingAgentPanel>` con ByeButAgentConsole como children
    - Listeners: ESC key, window resize
    - Verificación: IDEDashboard usa FloatingPanel correctamente

  - [~] 7.2 Modificar `landing-next/app/components/IDEDashboard/EditorArea.tsx`
    - Aceptar prop `width` (ej: "50%")
    - Aplicar width dinámico al container
    - Reflow sin jumping cuando panel se expande/colapsa
    - Verificación: Editor reflow suave, width respects prop

  - [~] 7.3 Asegurar ByeButAgentConsole es compatible
    - Review existente component
    - Asegurar height: auto en vez de height: 100%
    - Asegurar overflow-y: auto (scrollable si contenido > viewport)
    - No assumir tamaño fixed del parent
    - Verificación: Content scrollable, responsive

  - [~] 7.4 Crear ejemplo de uso en storybook o página de demo
    - Página: `/ide-demo` que renderiza IDEDashboard
    - Instrucciones: click FAB, drag resize, redimensionar window
    - Botón para resetear state
    - Verificación: Demo funciona, muestra feature completo

---

- [ ] **8. Accessibility (A11y) & Keyboard**
  - Implementar ARIA, focus management, keyboard navigation
  - _Requirements: 8, 9_

  - [~] 8.1 Implementar ARIA labels y roles
    - FAB: `role="button"`, `aria-label="Expandir panel del agente"`, `aria-expanded={isExpanded}`
    - PanelHeader: `role="banner"`, `aria-label="Panel del Agente Rust"`, `<h2>`
    - ResizeHandle: `role="separator"`, `aria-orientation="horizontal"`, `aria-label="..."`
    - EditorArea: `role="main"`, `aria-label="Editor de código"`
    - PanelContent: `role="region"`, `aria-label="Contenido del agente"`
    - Close button: `aria-label="Colapsar panel"`
    - Verificación: ARIA attributes presentes, roles correctos

  - [~] 8.2 Implementar focus management
    - FAB focus: visible outline 2px, color accesible
    - Cuando expande: focus → panel header (setTimeout 300ms)
    - Cuando colapsa: focus → FAB
    - ResizeHandle: tabIndex={0}, keyboard handlers
    - Panel content: inputs/buttons internos focusable
    - Verificación: Focus visible, moves correctly en transitions

  - [~] 8.3 Implementar keyboard navigation completa
    - ESC → colapsa panel
    - En FAB (focus): ENTER / SPACE → expande
    - En ResizeHandle (focus): Arrow Left/Right → adjust width, ENTER → confirm
    - Tab: navega entre focusable elements
    - NO trap focus dentro del panel (allow tab out)
    - Verificación: Keyboard-only navigation completa

  - [~] 8.4 Crear live region announcer para screen readers
    - Función: `useScreenReaderAnnouncer()` → { announce: (text) => void }
    - Implementación: `aria-live="polite"` div que recibe text updates
    - Announcements:
      - "Panel expandido"
      - "Panel colapsado"
      - "Panel redimensionado: X%, Y%"
      - "Breakpoint cambiado a mobile"
    - Timing: announce inmediatamente después de state change
    - Verificación: Announcements se escuchan en screen reader

  - [~] 8.5 Validar con keyboard-only navigation
    - No usar mouse para navegar
    - Verificar TAB order lógico
    - Verificar ENTER/SPACE en buttons
    - Verificar arrows en resize handle
    - Verificar ESC en panel
    - Verificación: Keyboard-only workflow completo

---

- [ ] **9. Testing**
  - Escribir tests unitarios, integración, E2E
  - _Requirements: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13_

  - [~] 9.1 Tests unitarios - Hooks
    - `useFloatingPanel()`: context provides state and actions
    - `usePanelPersistence()`: save/load/clear localStorage correctamente
    - `useBreakpoint()`: retorna breakpoint correcto según width
    - `useReducedMotion()`: retorna boolean según preference
    - Verificación: `npm test -- hooks.test.ts` pasa

  - [~] 9.2 Tests unitarios - Componentes
    - `<FAB />`: click event fired, keyboard events, focus visible
    - `<PanelHeader />`: close button fires callback
    - `<ResizeHandle />`: mouse drag y keyboard events
    - `<FloatingAgentPanel />`: conditional renders FAB/Panel based on isExpanded
    - Verificación: `npm test -- components.test.tsx` pasa

  - [~] 9.3 Tests unitarios - Event Handlers
    - `handleFABClick()`: transitions state, persists, announces, focuses
    - `handleCollapseButtonClick()`: opposite of expand
    - `handleResizeDrag()`: clamping, debounce, persistence
    - `handleFABDrag()`: smooth movement, snapping
    - `handleKeyboardShortcuts()`: ESC, arrows, enter
    - Verificación: `npm test -- handlers.test.ts` pasa

  - [~] 9.4 Tests de integración - FloatingPanelManager
    - Cargar state inicial desde localStorage
    - Expandir → data persiste
    - Redimensionar → clamping funciona
    - Breakpoint change → auto-collapse en mobile
    - Error handling localStorage corrupto
    - Verificación: `npm test -- FloatingPanelManager.test.tsx` pasa

  - [~] 9.5 Tests de integración - IDEDashboard
    - IDEDashboard + FloatingPanelProvider
    - FloatingAgentPanel aparece en DOM
    - Editor reflow cuando panel expande/colapsa
    - ByeButAgentConsole renderiza dentro de panel
    - Verificación: `npm test -- IDEDashboard.test.tsx` pasa

  - [~] 9.6 Tests E2E - Cypress/Playwright
    - Flow completo: FAB → expand → resize → collapse → FAB
    - localStorage persistence: reload → state recovered
    - Responsive: desktop → resize a mobile → auto-collapse
    - Keyboard: ESC colapsa, arrows resize, SPACE expande
    - Dark theme: toggle y estilos aplican
    - A11y: screen reader puede usar, focus visible
    - Verificación: `npm run e2e` pasa

  - [ ]* 9.7 Performance tests (opcional)
    - Resize smooth (no janky) → 60fps
    - localStorage operations < 5ms
    - Component unmount cleans up listeners
    - No memory leaks en drag/resize
    - Verificación: `npm run test:performance` no reporta issues

---

- [ ] **10. Documentation & Polish**
  - Documentar código, crear guías de uso, finalizar
  - _Requirements: 1-13_

  - [~] 10.1 Comentar código
    - JSDoc en funciones públicas (propósito, params, returns)
    - Comentarios inline para lógica compleja (clamping, snapping, debounce)
    - Constants explicadas (magic numbers con por qué)
    - Verificación: `npm run lint` sin warnings de missing comments

  - [~] 10.2 Crear README
    - Arquitectura: componentes, hooks, manager, context
    - Como usar: `<FloatingPanelProvider>` + `useFloatingPanel()`
    - localStorage keys y formato
    - Responsive breakpoints: mobile / tablet / desktop
    - A11y features
    - Performance considerations
    - Verificación: README completo, ley able

  - [~] 10.3 Crear ejemplo de integración
    - Código snippet: como integrar en new dashboard
    - Props esperadas, callbacks, children
    - localStorage cleanup en logout
    - Verificación: Snippet se puede copiar y pegar

  - [~] 10.4 Validar responsive en devices reales
    - Mobile: iPhone 12, Android (< 600px)
    - Tablet: iPad, Android tablet (600-1200px)
    - Desktop: monitor 1920x1080, 2560x1440, laptop
    - Landscape: iPhone landscape
    - Verificación: Funciona en todos, estilos correctos

  - [~] 10.5 Validar dark theme
    - Cambiar prefers-color-scheme en DevTools
    - Verificar colores son legibles, suficiente contrast
    - Verificar estilos CSS variables aplican
    - Verificacion: Dark mode usable, no hard-coded colors

  - [~] 10.6 Limpiar código y lint
    - `npm run type-check` → no errors
    - `npm run lint` → no warnings
    - `npm run prettier` → format
    - Remover console.logs de development
    - Verificación: CI pasa clean

  - [~] 10.7 Merge en main y create PR
    - Crear PR con descripción clara
    - Checklist: tests pasan, responsive validated, a11y checked
    - Link a requirements/design docs
    - Verificación: PR aprobado, merged a main

---

## Priorities

### Must-Have (MVP) ✅

- Panel colapsable a FAB (Requirement 1)
- Expandir a split 50/50 (Requirement 2)
- Redimensionamiento fluido (Requirement 3)
- Persistencia localStorage (Requirement 4)
- Responsive mobile/tablet/desktop (Requirement 6)
- Transiciones suaves (Requirement 7)

### Should-Have

- Movimiento FAB (Requirement 5)
- Accesibilidad completa (Requirement 8)
- Múltiples formas de toggle (Requirement 9)
- Mobile responsivo avanzado (Requirement 10)

### Nice-to-Have

- Animaciones sofisticadas (smooth spring physics)
- Temas customizables (más que light/dark)
- Shortcuts configurables por usuario
- State sync entre tabs

---

## Story Points / T-Shirt Sizing

| Task | Size | Points | Estimate |
| ---- | ---- | ------ | -------- |
| 1.1  | S    | 3      | 30min    |
| 1.2  | XS   | 1      | 15min    |
| 1.3  | S    | 3      | 30min    |
| 2.1  | S    | 3      | 30min    |
| 2.2  | M    | 5      | 1h       |
| 2.3  | S    | 3      | 30min    |
| 2.4  | S    | 3      | 30min    |
| 2.5  | M    | 5      | 1h       |
| 3.1  | L    | 8      | 2h       |
| 3.2  | M    | 5      | 1h       |
| 3.3  | S    | 3      | 30min    |
| 4.1  | M    | 5      | 1h       |
| 4.2  | S    | 3      | 30min    |
| 4.3  | S    | 3      | 30min    |
| 4.4  | S    | 3      | 30min    |
| 4.5  | L    | 8      | 2h       |
| 5.1  | M    | 5      | 1h       |
| 5.2  | M    | 5      | 1h       |
| 5.3  | L    | 8      | 2h       |
| 5.4  | L    | 8      | 2h       |
| 5.5  | M    | 5      | 1h       |
| 5.6  | M    | 5      | 1h       |
| 6.1  | L    | 8      | 2h       |
| 6.2  | L    | 8      | 2h       |
| 6.3  | L    | 8      | 2h       |
| 6.4  | M    | 5      | 1h       |
| 6.5  | M    | 5      | 1h       |
| 7.1  | M    | 5      | 1h       |
| 7.2  | S    | 3      | 30min    |
| 7.3  | S    | 3      | 30min    |
| 7.4  | M    | 5      | 1h       |
| 8.1  | M    | 5      | 1h       |
| 8.2  | M    | 5      | 1h       |
| 8.3  | M    | 5      | 1h       |
| 8.4  | M    | 5      | 1h       |
| 8.5  | S    | 3      | 30min    |
| 9.1  | M    | 5      | 1h       |
| 9.2  | L    | 8      | 2h       |
| 9.3  | L    | 8      | 2h       |
| 9.4  | M    | 5      | 1h       |
| 9.5  | M    | 5      | 1h       |
| 9.6  | L    | 8      | 2h       |
| 9.7* | M    | 5      | 1h       |
| 10.1 | S    | 3      | 30min    |
| 10.2 | M    | 5      | 1h       |
| 10.3 | S    | 3      | 30min    |
| 10.4 | M    | 5      | 1h       |
| 10.5 | M    | 5      | 1h       |
| 10.6 | S    | 3      | 30min    |
| 10.7 | S    | 3      | 30min    |

**Total sin opcionalesL ~200 points (~40h)**  
**Total con opcionalesL ~210 points (~42h)**

---

## Verification Checklist por Fase

### Fase 1: Foundation ✓

- [~] Types compilan sin errores
- [~] Constants usadas en todo el codebase
- [~] Context provee estado inicial correcto
- Command: `npm run type-check`

### Fase 2: Hooks ✓

- [~] Todos los hooks retornan tipos esperados
- [~] useFloatingPanel accede a context correctamente
- [~] usePanelPersistence carga/guarda localStorage
- [~] useBreakpoint detecta cambios correctamente
- Command: `npm test -- hooks.test.ts`

### Fase 3: Manager ✓

- [~] FloatingPanelManager centraliza estado
- [~] Watchers persisten cambios
- [~] Auto-collapse en mobile funciona
- [~] Error handling localStorage corrupto
- Command: `npm test -- FloatingPanelManager.test.tsx`

### Fase 4: Components ✓

- [~] FAB renderiza y es clickeable
- [~] PanelHeader + close button
- [~] ResizeHandle draggable
- [~] PanelContent scrollable
- [~] FloatingAgentPanel expands/collapses
- Command: `npm test -- components.test.tsx`

### Fase 5: Event Handlers ✓

- [~] Click FAB expande panel
- [~] Click close colapsa panel
- [~] Drag resize clampa correctamente
- [~] Drag FAB snaps a esquinas
- [~] ESC key colapsa
- [~] Arrow keys resize
- Command: `npm run dev` + manual testing

### Fase 6: Styling ✓

- [~] Desktop split 50/50
- [~] Mobile overlay 80%
- [~] Tablet split 60/40
- [~] Transitions smooth 300ms
- [~] Dark theme funciona
- [~] prefers-reduced-motion respetado
- Command: Browser DevTools + visual inspection

### Fase 7: Integration ✓

- [~] IDEDashboard usa FloatingPanel
- [~] EditorArea reflow fluido
- [~] ByeButAgentConsole scrollable
- [~] Demo page funciona
- Command: `npm run dev` + visit `/ide-demo`

### Fase 8: A11y ✓

- [~] ARIA labels presentes
- [~] Focus visible en todos elementos
- [~] Keyboard-only navigation completa
- [~] Screen reader announcements
- Command: Use keyboard + screen reader (NVDA/JAWS)

### Fase 9: Testing ✓

- [~] Unit tests pasan
- [~] Integration tests pasan
- [~] E2E tests pasan
- [~] Coverage > 80%
- Command: `npm test` + `npm run e2e`

### Fase 10: Polish ✓

- [~] Código con comentarios
- [~] README completo
- [~] Integración guía creada
- [~] Responsive validado en devices reales
- [~] Dark theme validado
- [~] Lint pasa
- [~] Type-check pasa
- Command: `npm run lint && npm run type-check && npm test && npm run e2e`

---

## Blockers & Mitigations

| Blocker                          | Probability | Mitigation                                                                |
| -------------------------------- | ----------- | ------------------------------------------------------------------------- |
| Monaco Editor no reflow smooth   | Medium      | Usar ResizeObserver en editor, force repaint                              |
| localStorage quota exceeded      | Low         | Clean old FAB position, prioritize essential data                         |
| Browser no soporta matchMedia    | Low         | Polyfill with debounced resize listener                                   |
| Mobile device lag en drag        | Medium      | Use `will-change` CSS, debounce más agresivo                              |
| Screen reader no anuncia cambios | Low         | Usar ARIA live region, test con NVDA/JAWS                                 |
| Breakpoint change durante drag   | Low         | Cancel drag en progress, queue new state after                            |
| SSR hydration mismatch           | Medium      | useEffects para client-only state, suppress hydration warnings gracefully |

---

## Task Dependency Graph

```json
{
  "waves": [
    {
      "id": 0,
      "description": "Foundation - Types, constants, context",
      "tasks": ["1.1", "1.2", "1.3"]
    },
    {
      "id": 1,
      "description": "Core hooks - Persistence, breakpoints, motion",
      "tasks": ["2.1", "2.2", "2.3", "2.4", "2.5"]
    },
    {
      "id": 2,
      "description": "State manager - Central coordination",
      "tasks": ["3.1", "3.2", "3.3"]
    },
    {
      "id": 3,
      "description": "UI Components - FAB, header, resize handle, content, panel",
      "tasks": ["4.1", "4.2", "4.3", "4.4", "4.5"]
    },
    {
      "id": 4,
      "description": "Event handlers - Click, drag, keyboard, window",
      "tasks": ["5.1", "5.2", "5.3", "5.4", "5.5", "5.6"]
    },
    {
      "id": 5,
      "description": "Styling - Responsive, theme, animations",
      "tasks": ["6.1", "6.2", "6.3", "6.4", "6.5"]
    },
    {
      "id": 6,
      "description": "Integration - Modify IDEDashboard, verify compatibility",
      "tasks": ["7.1", "7.2", "7.3", "7.4"]
    },
    {
      "id": 7,
      "description": "Accessibility - ARIA, focus, keyboard, announcer",
      "tasks": ["8.1", "8.2", "8.3", "8.4", "8.5"]
    },
    {
      "id": 8,
      "description": "Testing - Unit, integration, E2E, performance",
      "tasks": ["9.1", "9.2", "9.3", "9.4", "9.5", "9.6", "9.7"]
    },
    {
      "id": 9,
      "description": "Documentation & Polish - Comments, README, validation, merge",
      "tasks": ["10.1", "10.2", "10.3", "10.4", "10.5", "10.6", "10.7"]
    }
  ]
}
```

---

## Notes

### Ejecución para Agente Rust

1. **Lee este documento completo** y los docs de requirements + design
2. **Ejecuta en orden de waves** (0 → 1 → 2 → ... → 9)
3. **Dentro de cada wave**, puedes paralelizar tasks independientes
4. **Verifica después de cada wave** con los comandos especificados
5. **No saltees testing** - cada fase tiene acceptance criteria
6. **Si algo falla**, revierte el commit y busca la causa raíz (no parches)
7. **Documenta decisiones** si te desviás del plan

### Key Decisions Documentadas

- **localStorage en vez de IndexedDB**: Simpler, sufficient para 5KB data
- **Debounce 16ms (resize)**: Targets 60fps sin lag
- **Throttle 250ms (window resize)**: Balance entre responsiveness y performance
- **Clamp editor min 300px**: Usable editor width, prevent squeezing
- **Clamp agent min 350px**: Readable panel, prevent horizontal scroll
- **Snap distance 100px**: Ballpark para esquinas, ajustable si UX feedback
- **Context + Hooks**: Preferred over Redux/Recoil para scope pequeño
- **CSS Modules + utility CSS**: Balance entre scoping y reusability

### Performance Targets

- FAB drag: 60fps (no frame drops)
- Panel expand/collapse: 300ms transition (perceptible, not slow)
- localStorage operations: < 5ms
- Window resize response: < 250ms throttle delay
- Component mount: < 100ms
- Memory: No leaks en repeat mount/unmount

### Accessibility WCAG 2.1 AA Targets

- ✅ Keyboard accessible: All features via keyboard
- ✅ Screen reader: ARIA labels, live regions, announcements
- ✅ Focus visible: 2px outline, high contrast
- ✅ Color contrast: 4.5:1 minimum
- ✅ Motion: Respeta prefers-reduced-motion
- ✅ Responsive: Funciona en 320px - 4K

---

_Last updated: 2026-09-29_  
_Requirements version: 1.0 (13 requirements)_  
_Design version: 1.0 (complete technical design)_  
_Total scope: ~200 story points, ~40h estimated_
