# Quick Reference Guide: Dashboard IDE Floating Panels

## At a Glance

**Goal**: Transform fixed Agent Rust panel into a **floating, resizable, persistent** panel with FAB collapse.

**Requirements**: 13 (all in `requirements.md`)  
**Design**: Complete technical design in `design.md`  
**Tasks**: 47 leaf tasks organized in 10 waves, ~200 story points, ~40h estimated

---

## Quick Navigation

| Document          | Purpose                                | Read When                  |
| ----------------- | -------------------------------------- | -------------------------- |
| `requirements.md` | 13 acceptance criteria (user stories)  | Starting, clarifying scope |
| `design.md`       | Component architecture, state, styling | Understanding structure    |
| `tasks.md`        | 47 concrete tasks in dependency order  | Executing, planning        |
| `GUIDE.md`        | This file - quick reference            | Quick lookups              |

---

## Key Concepts

### States

- **Collapsed**: FAB only (48x48px, bottom-right)
- **Expanded**: Split layout or overlay (responsive)
- **Transitioning**: 300ms animation between states

### Breakpoints

- **Mobile** (<600px): FAB + overlay mode (80% width, 60% height)
- **Tablet** (600-1199px): Split 60% editor / 40% agent
- **Desktop** (≥1200px): Split 50/50 (user-resizable)

### Persistence

- `byebut-ide-agent-panel-state`: isExpanded boolean
- `byebut-ide-panel-widths`: editor%, agent%
- `byebut-ide-fab-position`: x, y coordinates

### File Structure (Post-Implementation)

```
landing-next/app/components/IDEDashboard/
├── FloatingPanel/
│   ├── index.ts                    # Exports
│   ├── types.ts                    # TypeScript interfaces
│   ├── constants.ts                # Magic numbers, thresholds
│   ├── FloatingPanelContext.tsx    # Context + Provider
│   ├── FloatingPanelManager.tsx    # State manager
│   ├── FloatingAgentPanel.tsx      # Main component
│   ├── FAB.tsx                     # Floating action button
│   ├── PanelHeader.tsx             # Header with close button
│   ├── ResizeHandle.tsx            # Resize divider
│   ├── PanelContent.tsx            # Scrollable content area
│   ├── hooks/
│   │   ├── useFloatingPanel.ts     # Access context
│   │   ├── usePanelPersistence.ts  # localStorage ops
│   │   ├── useBreakpoint.ts        # Detect viewport size
│   │   ├── useReducedMotion.ts     # Motion preference
│   │   └── useWindowResize.ts      # Window listener
│   ├── handlers/
│   │   ├── handleFABClick.ts       # Expand on FAB click
│   │   ├── handleCollapseButtonClick.ts  # Collapse on click
│   │   ├── handleResizeDrag.ts     # Resize handle drag logic
│   │   ├── handleFABDrag.ts        # FAB drag + snap
│   │   ├── handleKeyboardShortcuts.ts    # ESC, arrows, etc
│   │   └── handleWindowResize.ts   # Breakpoint changes
│   ├── styles.module.css           # Main layout grid
│   ├── styles-responsive.css       # Breakpoint rules
│   ├── styles-theme.css            # Colors, light/dark
│   └── styles-animations.css       # Transitions, keyframes
│
├── IDEDashboard.tsx                # Wrappear with Provider
└── EditorArea.tsx                  # Accept width prop
```

---

## Implementation Waves (Order Matters!)

### Wave 0: Foundation

- `1.1`: Types definitions
- `1.2`: Constants (debounce, FAB size, breakpoints)
- `1.3`: Context provider
  → **Verify**: `npm run type-check` passes

### Wave 1: Hooks

- `2.1-2.5`: useFloatingPanel, usePanelPersistence, useBreakpoint, useReducedMotion, useWindowResize
  → **Verify**: `npm test -- hooks.test.ts` passes

### Wave 2: Manager

- `3.1-3.3`: FloatingPanelManager, responsive logic, snapshot (optional)
  → **Verify**: `npm test -- FloatingPanelManager.test.tsx` passes

### Wave 3: Components

- `4.1-4.5`: FAB, PanelHeader, ResizeHandle, PanelContent, FloatingAgentPanel
  → **Verify**: `npm test -- components.test.tsx` passes

### Wave 4: Event Handlers

- `5.1-5.6`: Click, collapse, resize drag, FAB drag, keyboard, window resize
  → **Verify**: Manual testing or `npm run dev` + visual inspection

### Wave 5: Styling

- `6.1-6.5`: Main CSS, responsive breakpoints, theme colors, animations, integration
  → **Verify**: Browser DevTools, visual inspection, responsive design mode

### Wave 6: Integration

- `7.1-7.4`: Modify IDEDashboard, EditorArea, verify ByeButAgentConsole, demo page
  → **Verify**: `npm run dev` + visit `/ide-demo`

### Wave 7: Accessibility

- `8.1-8.5`: ARIA labels, focus management, keyboard navigation, screen reader, validation
  → **Verify**: Keyboard-only navigation, screen reader test

### Wave 8: Testing

- `9.1-9.7`: Unit tests, component tests, handler tests, integration tests, E2E, performance
  → **Verify**: `npm test` + `npm run e2e`

### Wave 9: Documentation

- `10.1-10.7`: Comments, README, integration guide, device validation, dark theme, lint, merge
  → **Verify**: `npm run lint && npm run type-check`, PR review, merge

---

## Critical Constraints

### Dimensions

- **FAB**: 48x48px
- **FAB offset**: 20px from viewport edge
- **Minimum editor width**: 300px (don't squeeze too small)
- **Minimum agent width**: 350px (keep readable)
- **Mobile panel width**: 80% max
- **Mobile panel height**: 60% max (or 50% in landscape)

### Performance

- **Resize debounce**: 16ms (60fps target)
- **Window resize throttle**: 250ms
- **Expand/collapse transition**: 300ms
- **localStorage save debounce**: 500ms
- **No frame drops** on drag

### Storage (localStorage)

- **Max per key**: ~5KB (stop if exceeds)
- **Keys**: 3 total (state, widths, position)
- **Fallback strategy**: Clear old FAB position first if quota exceeded
- **Error handling**: Corrupted data → use defaults, don't throw

### Responsive (Breakpoints)

- **Mobile** (<600px width):
  - Force collapsed
  - Overlay mode (not split)
  - FAB always visible
  - No resize handle
  - Dark overlay on editor when panel open

- **Tablet** (600-1199px width):
  - Can expand
  - Split mode: 60% editor / 40% agent
  - Resize handle visible
  - FAB hidden

- **Desktop** (≥1200px width):
  - Can expand
  - Split mode: 50/50 (user-configurable)
  - Resize handle visible
  - FAB hidden

### Accessibility (WCAG 2.1 AA)

- ✅ Keyboard: All features via keyboard (TAB, arrows, ENTER, ESC)
- ✅ Focus: Visible outline 2px, high contrast
- ✅ Screen reader: ARIA labels, live region announcements
- ✅ Color contrast: 4.5:1 minimum
- ✅ Motion: Respect `prefers-reduced-motion` (no animations)

---

## Handler Key Logic

### Click FAB → Expand

1. Set transitioning = true
2. Set isExpanded = true
3. Persist to localStorage
4. Announce to screen reader
5. Focus panel header (after 300ms)
6. Set transitioning = false

### Click Close → Collapse

1. Same as expand, but isExpanded = false
2. Focus returns to FAB (after 300ms)

### Drag Resize Handle

1. **Move**: Debounce 16ms, update widths in real-time
2. **Clamp**: editor [300px min, ∞ max], agent [350px min, ∞ max]
3. **Release**: Persist to localStorage, announce change, reset cursor

### Drag FAB

1. **Move**: NO debounce, smooth in real-time
2. **Clamp**: Keep 10px offset from viewport edges
3. **Release**: Snap to corner if within 100px, persist, reset cursor

### Window Resize

1. **Throttle**: 250ms
2. **Detect breakpoint change**
3. **If mobile + expanded**: Auto-collapse + announce
4. **Validate FAB position**: Ensure still visible after resize

### ESC Key

- If expanded → collapse panel

### Arrow Keys (on ResizeHandle focus)

- **Left**: Increase editor width (-2%)
- **Right**: Decrease editor width (+2%)
- **Enter**: Persist changes

---

## CSS Variables (Theming)

```css
/* Light theme (default) */
--color-editor-bg: #ffffff;
--color-panel-bg: #f5f5f5;
--color-panel-header-bg: #fafafa;
--color-border: #e0e0e0;
--color-text-primary: #212121;
--color-fab-bg: #0066cc;
--color-resize-handle: #c0c0c0;

/* Dark theme (auto via prefers-color-scheme: dark) */
--color-editor-bg: #1e1e1e;
--color-panel-bg: #252525;
/* ... etc */
```

---

## Testing Strategy

### Unit Tests

- **Hooks**: Verify return types, side effects
- **Components**: Render, props, events
- **Handlers**: State transitions, persistence calls

### Integration Tests

- **FloatingPanelManager**: Load state, persist, breakpoint changes
- **IDEDashboard**: Provider wrapping, editor reflow

### E2E Tests (Cypress/Playwright)

- FAB click → panel expands
- Resize smooth, clamps work
- localStorage persists across reload
- Keyboard only workflow
- Responsive: desktop → resize to mobile → auto-collapse
- Dark theme toggle

### Performance Tests

- No frame drops on drag (60fps)
- localStorage ops < 5ms
- No memory leaks

---

## Verification Commands

### Per Wave

```bash
# After Wave 0 (Foundation)
npm run type-check

# After Wave 1 (Hooks)
npm test -- hooks.test.ts

# After Wave 2 (Manager)
npm test -- FloatingPanelManager.test.tsx

# After Wave 3 (Components)
npm test -- components.test.tsx

# After Wave 4 (Handlers)
npm run dev  # Manual testing

# After Wave 5 (Styling)
npm run dev  # Visual inspection in DevTools

# After Wave 6 (Integration)
npm run dev  # Visit http://localhost:3000/ide-demo

# After Wave 7 (A11y)
# Keyboard-only + screen reader (NVDA/JAWS)

# After Wave 8 (Testing)
npm test
npm run e2e

# After Wave 9 (Final)
npm run lint
npm run type-check
npm test
npm run e2e
```

### Full Pipeline

```bash
npm run lint && npm run type-check && npm test && npm run e2e && npm run build
```

---

## Common Pitfalls & Fixes

| Issue                                  | Fix                                                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Panel doesn't persist                  | Check localStorage keys: `byebut-ide-agent-panel-state`, `byebut-ide-panel-widths`, `byebut-ide-fab-position` |
| Resize feels janky                     | Verify debounce is 16ms, not higher. Check 60fps in DevTools                                                  |
| Mobile doesn't auto-collapse on resize | Check `useWindowResize` is calling `handleWindowResize` and detecting breakpoint < 600px                      |
| Focus not visible                      | Add outline: 2px solid in focus state, check contrast >= 4.5:1                                                |
| Animations jerky on old hardware       | Respect `prefers-reduced-motion`, use will-change CSS, avoid heavy transforms                                 |
| localStorage quota error               | Clear FAB position first (least critical), then retry                                                         |
| Screen reader not announcing           | Check `aria-live="polite"` div, verify text updates after state change                                        |

---

## Debugging Checklist

- [ ] Verify all 3 localStorage keys exist and valid JSON
- [ ] Check DevTools: window.innerWidth/innerHeight match breakpoint
- [ ] Inspect elements: data-expanded, data-mode attributes correct
- [ ] Network tab: No console errors or warnings
- [ ] Accessibility: ARIA labels present on interactive elements
- [ ] Keyboard: TAB order logical, ENTER/SPACE work on buttons
- [ ] Screen reader: NVDA/JAWS announcements working
- [ ] Responsive: Test at 375px, 768px, 1920px widths
- [ ] Dark theme: Open DevTools → Rendering → emulate CSS media, check colors

---

## References

- **Requirements**: `.kiro/specs/dashboard-ide-floating-panels/requirements.md`
- **Design**: `.kiro/specs/dashboard-ide-floating-panels/design.md`
- **Tasks**: `.kiro/specs/dashboard-ide-floating-panels/tasks.md`
- **AGENTS.md**: Repository-level operational guide
- **Repo Stack**: Next.js 14 (App Router), TypeScript, CSS Modules, Playwright/Cypress

---

_Quick reference for Dashboard IDE Floating Panels implementation._  
_Last updated: 2026-09-29_  
_Link requirements: 13 | Link design: Complete | Link tasks: 47 tasks in 10 waves_
