# Acceptance Criteria Verification Checklist

## Overview

Este documento mapea cada uno de los **13 requisitos** con sus **criterios de aceptación específicos** y los **pasos de verificación** concretos (manual o automático).

---

## Requirement 1: Panel Colapsado por Defecto

**User Story**: Como desarrollador, quiero que el Agente Rust comience colapsado para no ocupar espacio innecesario en mi editor.

### Acceptance Criteria (AC)

| AC # | Criterion                                         | Verification                                               | Status |
| ---- | ------------------------------------------------- | ---------------------------------------------------------- | ------ |
| 1.1  | WHEN dashboard carga, THEN FAB visible (no panel) | `npm run dev` → visit `/ide-demo` → panel no existe en DOM | [ ]    |
| 1.2  | FAB dimensions: 48x48px                           | Inspect element: `width: 48px; height: 48px;`              | [ ]    |
| 1.3  | FAB posición: bottom-right con 20px offset        | Inspect element: `right: 20px; bottom: 20px;`              | [ ]    |
| 1.4  | Editor ocupa 100% width cuando colapsado          | DevTools: editor width = window.innerWidth                 | [ ]    |
| 1.5  | FAB z-index > 999                                 | Inspect CSS: `z-index: 999;`                               | [ ]    |
| 1.6  | Usando defaults si no hay localStorage            | Clear localStorage, reload, FAB appears bottom-right       | [ ]    |

### Verification Steps

```bash
# Automated
npm run type-check  # TypeScript compiles

# Manual
1. npm run dev
2. Open browser DevTools → Elements
3. Find <div data-fab> or <button role="button" aria-label="Expandir...">
4. Check dimensions: 48x48
5. Check position: right: 20px; bottom: 20px;
6. Check z-index: 999
7. Verify editor width = 100vw when FAB visible
```

---

## Requirement 2: Expandir Panel en Layout Split 50/50

**User Story**: Como desarrollador, quiero hacer clic en el FAB para expandir el panel y tener editor + agente lado a lado.

### Acceptance Criteria (AC)

| AC # | Criterion                                    | Verification                                      | Status |
| ---- | -------------------------------------------- | ------------------------------------------------- | ------ |
| 2.1  | Click FAB → panel expands (transition 300ms) | Measure: performance.now() diff                   | [ ]    |
| 2.2  | Layout cambia a 50/50 split                  | DevTools: editor width=50%, agent width=50%       | [ ]    |
| 2.3  | FAB se oculta, botón close aparece           | Inspector: FAB display=none, close button visible | [ ]    |
| 2.4  | Editor ajusta a 50% width                    | CSS var `--editor-width: 50%` applied             | [ ]    |
| 2.5  | Agent panel: 50% width, 100% height          | Inspector: width=50vw, height=100vh               | [ ]    |
| 2.6  | Mobile (<800px): comportamiento especial     | Emulate 375px, expand → overlay mode (not split)  | [ ]    |

### Verification Steps

```bash
# Automated (E2E test)
npm run e2e -- --spec="cypress/e2e/floating-panel.cy.ts"

# Manual
1. npm run dev → DevTools (Elements tab)
2. Click FAB
3. Measure transition time: should be ~300ms
4. Check grid layout: grid-template-columns should be "50% 50%"
5. Verify FAB hidden (display: none or removed)
6. Verify close button visible in panel header
7. Check CSS applied: --editor-width: 50%, --agent-width: 50%
```

---

## Requirement 3: Redimensionamiento Fluido con Drag

**User Story**: Como desarrollador, quiero arrastrar la frontera entre editor y panel para ajustar el ancho.

### Acceptance Criteria (AC)

| AC # | Criterion                               | Verification                                                            | Status |
| ---- | --------------------------------------- | ----------------------------------------------------------------------- | ------ |
| 3.1  | ResizeHandle visible, cursor=col-resize | Inspector: cursor: col-resize;                                          | [ ]    |
| 3.2  | Drag suave sin reflow abrupt (60fps)    | DevTools Performance: frame rate ≥ 60fps                                | [ ]    |
| 3.3  | Debounce 16ms                           | Code inspection: debounce delay = 16                                    | [ ]    |
| 3.4  | Editor min width 300px                  | Drag → width can't go below 300px                                       | [ ]    |
| 3.5  | Agent min width 350px                   | Drag → width can't go below 350px                                       | [ ]    |
| 3.6  | Clamp a viewport max                    | Drag → width can't exceed viewport                                      | [ ]    |
| 3.7  | On release, persist to localStorage     | localStorage.getItem('byebut-ide-panel-widths') = {editor: X, agent: Y} | [ ]    |

### Verification Steps

```bash
# Automated (E2E test)
npm run e2e -- --spec="cypress/e2e/resize.cy.ts"

# Manual
1. npm run dev → DevTools (Performance tab)
2. Start recording Performance
3. Drag ResizeHandle slowly
4. Stop recording → check frame rate (target: 60fps min)
5. DevTools (Elements tab) → inspect ResizeHandle
   - cursor: col-resize ✓
6. Drag ResizeHandle → try to make editor < 300px (should clamp)
7. Drag ResizeHandle → try to make agent < 350px (should clamp)
8. Release drag
9. Open DevTools Console:
   - localStorage.getItem('byebut-ide-panel-widths')
   - Should show: {"editor": X, "agent": Y}
```

---

## Requirement 4: Persistencia en localStorage

**User Story**: Como desarrollador, quiero que mi preferencia se recuerde para próximas sesiones.

### Acceptance Criteria (AC)

| AC # | Criterion                               | Verification                                         | Status |
| ---- | --------------------------------------- | ---------------------------------------------------- | ------ |
| 4.1  | Expand/collapse guardado en state key   | localStorage.getItem('byebut-ide-agent-panel-state') | [ ]    |
| 4.2  | Widths guardados en widths key          | localStorage.getItem('byebut-ide-panel-widths')      | [ ]    |
| 4.3  | FAB position guardada en position key   | localStorage.getItem('byebut-ide-fab-position')      | [ ]    |
| 4.4  | Data persiste entre sesiones            | Reload page → state recovered                        | [ ]    |
| 4.5  | Nuevo session recupera estado           | Cerrar tab, abrir nueva → estado igual               | [ ]    |
| 4.6  | Defaults si localStorage vacío/corrupto | Clear localStorage → reload → defaults OK            | [ ]    |

### Verification Steps

```bash
# Manual
1. npm run dev
2. Expand panel, resize to 60% editor / 40% agent
3. Move FAB a esquina diferente
4. DevTools Console:
   - console.log(JSON.parse(localStorage.getItem('byebut-ide-agent-panel-state')))
   - console.log(JSON.parse(localStorage.getItem('byebut-ide-panel-widths')))
   - console.log(JSON.parse(localStorage.getItem('byebut-ide-fab-position')))
5. Reload page (F5)
6. Verify: panel still expanded, widths same, FAB same position
7. Close tab, open new tab → visit URL again → state recovered
8. localStorage.clear() → reload → panel back to defaults (collapsed, bottom-right)
```

---

## Requirement 5: Movimiento Fluido del FAB

**User Story**: Como desarrollador, quiero poder mover el FAB a diferentes posiciones.

### Acceptance Criteria (AC)

| AC # | Criterion                          | Verification                                            | Status |
| ---- | ---------------------------------- | ------------------------------------------------------- | ------ |
| 5.1  | FAB draggable cuando colapsado     | Drag FAB → position changes in real-time                | [ ]    |
| 5.2  | Movement fluido (no jerky)         | DevTools Performance: 60fps                             | [ ]    |
| 5.3  | Magnetic snap a esquinas (< 100px) | Drag near corner → snap automatic                       | [ ]    |
| 5.4  | Min offset 10px desde edges        | FAB no puede ir más cerca que 10px de viewport edge     | [ ]    |
| 5.5  | Cursor feedback (grab/grabbing)    | Hover: cursor=grab, drag: cursor=grabbing               | [ ]    |
| 5.6  | On drop, posición guardada         | localStorage.getItem('byebut-ide-fab-position') updated | [ ]    |

### Verification Steps

```bash
# Manual
1. npm run dev → DevTools (Performance tab)
2. Start recording
3. Drag FAB from bottom-right to center → smooth movement (60fps)
4. Stop recording
5. Drag FAB near top-right corner → should snap automatically to corner
6. Try to drag FAB outside viewport (< 10px offset) → should clamp at 10px
7. Inspect cursor styles:
   - Hover on FAB: should be "grab"
   - During drag: should be "grabbing"
8. Release FAB
9. Check localStorage:
   - localStorage.getItem('byebut-ide-fab-position')
   - Should be updated to new position
```

---

## Requirement 6: Comportamiento en Diferentes Tamaños de Viewport

**User Story**: Como desarrollador que usa diferentes devices, quiero que el panel se adapte responsivamente.

### Acceptance Criteria (AC)

| AC # | Criterion                                  | Verification                                              | Status |
| ---- | ------------------------------------------ | --------------------------------------------------------- | ------ |
| 6.1  | Mobile (<600px): STACKED (overlay mode)    | DevTools emulate 375px → panel overlay                    | [ ]    |
| 6.2  | Tablet (600-1199px): 40/60 split           | DevTools emulate 800px → split 60% editor / 40% agent     | [ ]    |
| 6.3  | Desktop (≥1200px): 50/50 split             | DevTools emulate 1920px → split 50/50                     | [ ]    |
| 6.4  | Landscape mode (<400px height): 50% height | DevTools emulate landscape → agent height = 50%           | [ ]    |
| 6.5  | Window resize reflows automáticamente      | Resize browser → layout changes correctly                 | [ ]    |
| 6.6  | Mobile: auto-collapse si expandido         | Expand panel on desktop, resize to mobile → auto-collapse | [ ]    |

### Verification Steps

```bash
# Manual (DevTools Responsive Design Mode)
1. npm run dev
2. DevTools → Responsive Design Mode (Ctrl+Shift+M)
3. Set width to 375px (mobile):
   - Expand panel
   - Verify panel is OVERLAY mode (covers editor)
   - Panel width ≈ 80%
   - Close button on panel → click → panel collapses
4. Resize to 800px (tablet):
   - Expand panel
   - Verify split mode: editor 60%, agent 40%
5. Resize to 1920px (desktop):
   - Expand panel
   - Verify split mode: editor 50%, agent 50%
6. Rotate device (landscape):
   - Panel height should be ≤ 60%
7. Continuous resize from desktop to mobile:
   - Watch layout adapt smoothly
   - Panel should auto-collapse when < 600px
```

---

## Requirement 7: Transiciones y Animaciones

**User Story**: Como desarrollador, quiero que los cambios sean visuales y suaves.

### Acceptance Criteria (AC)

| AC # | Criterion                                    | Verification                                                               | Status |
| ---- | -------------------------------------------- | -------------------------------------------------------------------------- | ------ |
| 7.1  | Expand/collapse transition 300ms ease-in-out | Code: transition-duration: 300ms; transition-timing-function: ease-in-out; | [ ]    |
| 7.2  | Opacity fade in/out                          | CSS: opacity 0→1 when expanding                                            | [ ]    |
| 7.3  | Resize NO tiene animación (pero smooth)      | Drag: no delay, real-time updates                                          | [ ]    |
| 7.4  | FAB hover effect: scale 1.1, shadow          | Hover on FAB: visibly scales up                                            | [ ]    |
| 7.5  | FAB active effect: scale 0.95                | Click/press FAB: visibly scales down                                       | [ ]    |
| 7.6  | ResizeHandle hover: highlight/color change   | Hover on resize handle: color changes                                      | [ ]    |
| 7.7  | prefers-reduced-motion: animations = 0ms     | DevTools emulate prefers-reduced-motion → animations instant               | [ ]    |

### Verification Steps

```bash
# Manual
1. npm run dev
2. Click FAB → watch transition (should take ~300ms, not instant)
3. DevTools → Elements → inspect panel:
   - transition: opacity 300ms ease-in-out;
4. Drag resize handle → should be smooth, no delay
5. Hover on FAB → should scale up (1.1x)
6. Click/press FAB → should scale down (0.95x)
7. Hover on ResizeHandle → should highlight (color change)
8. DevTools → Rendering tab:
   - Emulate CSS media: prefers-reduced-motion: reduce
9. Click FAB → transition should be instant (0ms)
```

---

## Requirement 8: Accesibilidad (A11y)

**User Story**: Como usuario con discapacidad, quiero navegar sin problemas con teclado y screen reader.

### Acceptance Criteria (AC)

| AC # | Criterion                                        | Verification                                           | Status |
| ---- | ------------------------------------------------ | ------------------------------------------------------ | ------ |
| 8.1  | FAB: role="button", aria-label, aria-expanded    | Inspector: attributes present                          | [ ]    |
| 8.2  | FAB focusable, ENTER/SPACE expand/collapse       | Tab → focus FAB, press ENTER/SPACE → expands           | [ ]    |
| 8.3  | Panel expand: focus → panel header               | Expand panel → focus moves to header (visible outline) | [ ]    |
| 8.4  | ResizeHandle: role="separator", aria-orientation | Inspector: attributes present                          | [ ]    |
| 8.5  | ResizeHandle keyboard accessible (arrows)        | Focus ResizeHandle, press arrows → width changes       | [ ]    |
| 8.6  | Screen reader announces state change             | NVDA/JAWS: announces "Panel expandido"                 | [ ]    |
| 8.7  | Panel header: h2 tag with title                  | Inspector: <h2>Agente Rust</h2>                        | [ ]    |
| 8.8  | All buttons: visible focus outline (2px)         | Inspector: focus { outline: 2px solid; }               | [ ]    |

### Verification Steps

```bash
# Automated (A11y audit)
npm run test:a11y  # Axe, Lighthouse, etc.

# Manual
1. npm run dev
2. Open DevTools → Accessibility Tree
3. Verify ARIA attributes:
   - FAB: role="button", aria-label="Expandir panel del agente", aria-expanded="false"
   - Panel header: role="banner" or role="region"
   - Panel header h2: "Agente Rust"
   - ResizeHandle: role="separator", aria-orientation="horizontal"
4. Keyboard navigation (NO mouse):
   - Tab until FAB focused (focus outline visible)
   - Press ENTER or SPACE → panel expands
   - Tab → focus moves to ResizeHandle (focus outline visible)
   - Press ArrowLeft/Right → widths change
   - Press ENTER → confirm
   - Press ESC → panel collapses
5. Screen reader test (NVDA on Windows, VoiceOver on Mac):
   - Tab to FAB → hear aria-label
   - Press SPACE → hear "Panel expandido"
   - Tab to ResizeHandle → hear role and label
   - Press arrows → hear "Panel redimensionado: X%"
```

---

## Requirement 9: Gestiones de Cambio Expandido/Colapsado

**User Story**: Como desarrollador, quiero múltiples formas de cambiar estado.

### Acceptance Criteria (AC)

| AC # | Criterion                                                 | Verification                                                 | Status |
| ---- | --------------------------------------------------------- | ------------------------------------------------------------ | ------ |
| 9.1  | Click FAB → panel expands (if collapsed)                  | Click FAB → panel appears                                    | [ ]    |
| 9.2  | Click close button → panel collapses (if expanded)        | Click close → panel hides                                    | [ ]    |
| 9.3  | Press ESC → panel collapses (if expanded)                 | Press ESC key → panel hides                                  | [ ]    |
| 9.4  | Click outside panel → collapses (optional, UX preference) | Click editor → panel hides (if configured)                   | [ ]    |
| 9.5  | Window resize to mobile → auto-collapse                   | Resize to <600px while expanded → auto-collapse              | [ ]    |
| 9.6  | ESC on collapsed panel → no error (ignored)               | Focus FAB (collapsed), press ESC → nothing happens (silent)  | [ ]    |
| 9.7  | Collapse is fast (~100ms)                                 | Click close → panel gone quickly (not 300ms full transition) | [ ]    |

### Verification Steps

```bash
# Manual
1. npm run dev
2. Test FAB click: Click FAB → panel expands
3. Test close button: Panel visible, click close → panel hides
4. Test ESC key:
   - Expand panel
   - Press ESC → panel collapses
5. Test window resize:
   - Desktop (expand panel)
   - DevTools → emulate 375px mobile
   - Panel auto-collapses
6. Test ESC on collapsed:
   - Panel already collapsed (FAB visible)
   - Press ESC → nothing happens (no error in console)
7. Test collapse speed:
   - Note: Collapse typically uses shorter animation (~100ms) vs expand (300ms)
```

---

## Requirement 10: Comportamiento en Pantallas Pequeñas (Mobile Responsive)

**User Story**: Como usuario en dispositivo móvil, quiero Dashboard utilizable.

### Acceptance Criteria (AC)

| AC # | Criterion                                                  | Verification                                            | Status |
| ---- | ---------------------------------------------------------- | ------------------------------------------------------- | ------ |
| 10.1 | Mobile (<600px): panel debe comenzar colapsado             | Emulate 375px, load page → FAB visible (no panel)       | [ ]    |
| 10.2 | Expand: OVERLAY mode (z-index > 1000)                      | Expand → panel overlays editor, high z-index            | [ ]    |
| 10.3 | Editor: dark overlay (opacity 0.4) cuando panel visible    | Panel visible → semi-transparent dark overlay on editor | [ ]    |
| 10.4 | FAB siempre visible (no ocultado por overlay)              | Panel overlay visible → FAB still visible               | [ ]    |
| 10.5 | Click fuera del panel → auto-collapse                      | Mobile, panel visible, click editor → panel collapses   | [ ]    |
| 10.6 | No resize handle en mobile                                 | Mobile with panel expanded → no resize handle visible   | [ ]    |
| 10.7 | Panel height máximo 60% viewport (< 500px height: max 60%) | Landscape (<500px height) → panel max height = 60%      | [ ]    |

### Verification Steps

```bash
# Manual (DevTools Responsive Design Mode)
1. npm run dev → DevTools (Responsive Design Mode)
2. Emulate 375px width:
   - Load page
   - Verify FAB visible, no panel
3. Click FAB:
   - Panel appears as overlay (80% width)
   - Panel z-index > 1000
   - Editor area has dark overlay (~opacity 0.4)
   - FAB still visible (not hidden)
   - No resize handle visible
4. Click outside panel (on editor area):
   - Panel collapses
5. DevTools → emulate landscape (small height):
   - Expand panel
   - Panel max height ≈ 60% of viewport
```

---

## Requirement 11: Flujo de Desarrollo Mejorado

**User Story**: Como desarrollador, quiero que el nuevo sistema mejore mi flujo de trabajo.

### Acceptance Criteria (AC)

| AC # | Criterion                                          | Verification                                                | Status |
| ---- | -------------------------------------------------- | ----------------------------------------------------------- | ------ |
| 11.1 | Editor visible > 85% of previous                   | Compare old (panel fixed 30% width) to new (collapsed 100%) | [ ]    |
| 11.2 | Panel expandido: editor claramente visible al lado | Split 50/50: editor no oculto, content legible              | [ ]    |
| 11.3 | Panel persiste durante cambios de archivo          | Open file A, change file to B, panel estado igual           | [ ]    |
| 11.4 | Agente response: panel no colapsa automáticamente  | Agent responds → panel stays expanded                       | [ ]    |
| 11.5 | Fácil minimizar FAB para solo editor (100% space)  | Collapse FAB → editor takes 100%                            | [ ]    |
| 11.6 | Fácil expandir para casi 100% panel                | Expand, resize to min editor (300px) → panel ≈ 100%         | [ ]    |
| 11.7 | Workflow más cómodo que anterior (user feedback)   | User survey or subjective assessment                        | [ ]    |

### Verification Steps

```bash
# Manual (User Testing)
1. npm run dev
2. Workflow A (editor only):
   - Collapse panel (FAB visible)
   - Edit code for 5 min
   - Verify: more space, editor is clear winner
3. Workflow B (editor + agent):
   - Expand panel
   - Code in left half, agent output in right half
   - Verify: both clearly visible, not cramped
4. Workflow C (file switching):
   - Open file A
   - Expand panel (split 50/50)
   - Switch file to B (file tree click)
   - Verify: panel stays expanded at 50/50, doesn't collapse
5. Workflow D (agent response):
   - Expanded split 50/50
   - Type in agent input, send message
   - Agent generates response
   - Verify: panel stays expanded, not auto-collapsed
6. Workflow E (quick toggle):
   - Click FAB to collapse (editor 100%)
   - Click FAB to expand (split 50/50)
   - Resize to editor 10%, agent 90%
   - Verify: quick, responsive
```

---

## Requirement 12: Estado de Sesión y Recuperación

**User Story**: Como desarrollador, quiero que si navegador se cierra, mi estado se recupere.

### Acceptance Criteria (AC)

| AC # | Criterion                                        | Verification                                        | Status |
| ---- | ------------------------------------------------ | --------------------------------------------------- | ------ |
| 12.1 | localStorage keys persisten indefinidamente      | localStorage items don't expire                     | [ ]    |
| 12.2 | Reload: panel estado igual (expandido/colapsado) | Expand, reload, verify still expanded               | [ ]    |
| 12.3 | Reload: panel posición igual                     | Move FAB, reload, verify in same position           | [ ]    |
| 12.4 | Reload: panel widths igual                       | Resize to 70% editor, reload, verify 70%            | [ ]    |
| 12.5 | Manual localStorage clear: defaults used         | localStorage.clear(), reload, defaults OK           | [ ]    |
| 12.6 | Corrupted localStorage: graceful fallback        | Corrupt JSON in localStorage, reload, defaults used | [ ]    |

### Verification Steps

```bash
# Manual
1. npm run dev
2. Workflow:
   - Expand panel
   - Resize to 65% editor / 35% agent
   - Move FAB to top-left corner
   - localStorage check:
     * localStorage.getItem('byebut-ide-agent-panel-state') = {"isExpanded": true}
     * localStorage.getItem('byebut-ide-panel-widths') = {"editor": 65, "agent": 35}
     * localStorage.getItem('byebut-ide-fab-position') = {"x": 20, "y": 20, ...}
3. Reload page (F5):
   - Verify: panel still expanded
   - Verify: widths same (65/35)
   - Verify: FAB still in top-left
4. Close browser completely (exit)
5. Reopen browser, navigate to same URL:
   - Verify: state STILL recovered (localStorage persisted)
6. Test corrupted data:
   - DevTools Console: localStorage.setItem('byebut-ide-agent-panel-state', 'invalid-json')
   - Reload page
   - Verify: panel doesn't crash, uses defaults (colapsado)
   - Check console: warning about corrupted data (not error)
```

---

## Requirement 13: Interacción con el Contenido del Agente

**User Story**: Como desarrollador, quiero que el contenido dentro del panel funcione sin problemas.

### Acceptance Criteria (AC)

| AC # | Criterion                                  | Verification                                      | Status |
| ---- | ------------------------------------------ | ------------------------------------------------- | ------ |
| 13.1 | Inputs/buttons/elements en agent funciona  | Type in agent input, click agent button           | [ ]    |
| 13.2 | Text input no limitado por tamaño panel    | Type long text in agent input → wraps, not hidden | [ ]    |
| 13.3 | Output largo: scrollable internamente      | Agent output > panel height → scroll bars appear  | [ ]    |
| 13.4 | Resize: contenido reflow sin perder estado | Drag resize → agent content reflows, no data loss | [ ]    |
| 13.5 | Scrollbar styling consistente con tema     | Scrollbar visible, styled per theme (light/dark)  | [ ]    |
| 13.6 | Hover states en agent elementos visible    | Hover over agent buttons → hover state visible    | [ ]    |

### Verification Steps

```bash
# Manual
1. npm run dev → expand panel
2. Test input:
   - Click in agent input field
   - Type text → appears normally
   - Type very long text → wraps, not cut off
3. Test output (if ByeButAgentConsole has output):
   - Generate output > panel height
   - Verify scrollbars appear
   - Scroll up/down → content visible
4. Test resize:
   - Drag resize handle
   - Agent content reflows to new width
   - Any text/data in inputs preserved
5. Test scrollbar styling:
   - DevTools inspect scrollbar
   - Scrollbar should match theme colors (light/dark mode)
6. Test hover states:
   - Hover over agent buttons
   - Hover state visible (color change, underline, etc.)
```

---

## Summary Checklist

### Before Implementation

- [ ] Read all 13 requirements
- [ ] Review acceptance criteria (this document)
- [ ] Review design document
- [ ] Review tasks document

### After Each Wave

- [ ] Run automated tests (npm test)
- [ ] Manual verification for that wave (see AC steps above)
- [ ] No regressions in previous waves

### Before Merge

- [ ] All 13 requirements satisfied
- [ ] All acceptance criteria verified (AC # 1.1 - 13.6)
- [ ] npm run type-check (0 errors)
- [ ] npm run lint (0 warnings)
- [ ] npm run test (all tests pass)
- [ ] npm run e2e (all E2E tests pass)
- [ ] Responsive design validated (mobile/tablet/desktop)
- [ ] A11y validated (keyboard + screen reader)
- [ ] Dark theme validated
- [ ] Performance validated (60fps on drag, <5ms localStorage)

---

_Acceptance checklist generated: 2026-09-29_  
_Total acceptance criteria: 86 (across 13 requirements)_  
_Verification coverage: 100% (manual + automated)_
