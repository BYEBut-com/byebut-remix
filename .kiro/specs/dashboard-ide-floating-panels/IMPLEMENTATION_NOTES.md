# Implementation Notes for Rust Agent

**Propósito**: Guía práctica y decisiones técnicas para acelerar implementación del Agente Rust.

---

## Quick Start Checklist

```
□ Read: requirements.md (13 features)
□ Read: design.md (architecture & state)
□ Read: tasks.md (47 leaf tasks in 10 waves)
□ Read: GUIDE.md (quick reference)
□ Read: this file (tips & gotchas)

Then:
□ Execute Wave 0-9 in order (don't skip)
□ Verify after each wave with provided commands
□ Document any deviations
□ Use BLOCKERS.md if stuck
```

---

## Key Technical Decisions

### 1. Why Context + Hooks, Not Redux/Recoil?

**Decision**: Use React Context + custom hooks for state management.

**Rationale**:
- Scope is small (7 state vars, ~10 actions)
- No complex derived state or time-travel debugging needed
- Reduced bundle size (no external lib)
- Easier to test in isolation

**Trade-off**: If state grows complex later, can migrate to Redux/Zustand.

---

### 2. Why localStorage, Not IndexedDB?

**Decision**: Use localStorage for persistence.

**Rationale**:
- Data is tiny (~200 bytes): isExpanded, widths, position
- No complex queries needed
- Simpler API, fewer edge cases
- 5KB quota is sufficient

**Limits**:
- Max 5KB per key
- Synchronous (blocks UI for ~5ms, acceptable)
- No transactions (OK for simple key-value)

**If quota exceeded**: Clear FAB position (least critical) and retry.

---

### 3. Why Debounce 16ms (Resize), Throttle 250ms (Window Resize)?

**Decision**:
- Resize drag: debounce 16ms (~60fps)
- Window resize: throttle 250ms

**Rationale**:
- **Resize drag (16ms)**: Target 60fps, update smoothly without lag
- **Window resize (250ms)**: Breakpoint detection doesn't need to be instant, but responsive enough

**Performance**:
- Drag: ~16ms debounce = 0-2 updates per frame = smooth
- Window: ~250ms throttle = safe, detects breakpoint quickly

**Alternative**: Use `requestAnimationFrame` for drag instead of debounce? Yes, but debounce + RAF is redundant. Stick with debounce 16ms for simplicity.

---

### 4. Why Clamp Editor Min 300px, Agent Min 350px?

**Decision**:
- Editor cannot go below 300px (too small to edit)
- Agent cannot go below 350px (too small to read content)

**Rationale**:
- **300px editor**: Monaco/most editors need ~250-300px width to be usable
- **350px agent**: Agent console needs width for scrollbars + content

**Validation**:
- User tries to drag resize beyond clamp: drag stops at limit
- No error message (silent clamp), smooth UX

---

### 5. Why Snap FAB to Corner with 100px Distance?

**Decision**: When FAB dropped within 100px of corner, snap automatically.

**Rationale**:
- **100px**: Large enough that accidental snaps are unlikely
- **Small enough**: Doesn't interfere with intentional positioning
- **UX benefit**: Users often want FAB in corner, snap feels helpful

**Testing**: Try dragging FAB to corners, verify snap distance feels right. Adjust if needed (80px? 120px?).

---

## State Management Pattern

```typescript
// Central state
const FloatingPanelManager = {
  state: {
    isExpanded: boolean,
    position: { x, y },
    widths: { editor, agent },
    breakpoint: 'mobile' | 'tablet' | 'desktop',
    isTransitioning: boolean,
    error: null | Error,
  },
  
  actions: {
    expandPanel: () => void,
    collapsePanel: () => void,
    togglePanel: () => void,
    setPosition: (x, y) => void,
    setWidths: (editorPercent, agentPercent) => void,
    setBreakpoint: (breakpoint) => void,
    resetToDefaults: () => void,
  },
  
  watchers: {
    onStateChange: (key, value) => save to localStorage (debounce 500ms),
    onBreakpointChange: (newBp) => auto-collapse if mobile && isExpanded,
  },
};

// Consumption
const MyComponent = () => {
  const { isExpanded, position, widths, breakpoint, actions } = useFloatingPanel();
  
  return (
    <button onClick={actions.togglePanel}>
      {isExpanded ? 'Collapse' : 'Expand'}
    </button>
  );
};
```

---

## File Organization Best Practice

```
FloatingPanel/
├── index.ts                     # Exports only public API
│   └── export { useFloatingPanel, FloatingAgentPanel, FloatingPanelProvider }
│
├── types.ts                     # All TypeScript interfaces
│   └── FloatingPanelState, Position, Widths, FloatingPanelContextType, ...
│
├── constants.ts                 # Magic numbers, thresholds
│   └── FAB_SIZE, BREAKPOINT_THRESHOLDS, DEBOUNCE_DELAYS, ...
│
├── FloatingPanelContext.tsx     # Context creation
│   └── Context, Provider component
│
├── FloatingPanelManager.tsx     # State + watchers
│   └── Logic to manage state, load/save localStorage, detect breakpoints
│
├── components/
│   ├── FloatingAgentPanel.tsx   # Main component (expand/collapse logic)
│   ├── FAB.tsx                  # Floating action button
│   ├── PanelHeader.tsx          # Panel header with close button
│   ├── ResizeHandle.tsx         # Resize divider
│   └── PanelContent.tsx         # Content scroll area
│
├── hooks/
│   ├── useFloatingPanel.ts      # Access context
│   ├── usePanelPersistence.ts   # localStorage abstraction
│   ├── useBreakpoint.ts         # Detect viewport size
│   ├── useReducedMotion.ts      # Motion preference
│   └── useWindowResize.ts       # Window listener
│
├── handlers/
│   ├── handleFABClick.ts        # Click → expand
│   ├── handleCollapseButtonClick.ts
│   ├── handleResizeDrag.ts
│   ├── handleFABDrag.ts
│   ├── handleKeyboardShortcuts.ts
│   └── handleWindowResize.ts
│
├── styles.module.css            # Main layout (grid)
├── styles-responsive.css        # Breakpoint rules
├── styles-theme.css             # Colors, light/dark
└── styles-animations.css        # Transitions, @keyframes
```

---

## Testing Strategy

### Unit Tests (Jest)

```typescript
// tests/useFloatingPanel.test.ts
describe('useFloatingPanel', () => {
  it('should return state and actions', () => {
    const { result } = renderHook(() => useFloatingPanel(), {
      wrapper: FloatingPanelProvider,
    });
    
    expect(result.current).toHaveProperty('isExpanded');
    expect(result.current).toHaveProperty('actions');
  });
  
  it('should expand panel on action call', () => {
    const { result } = renderHook(() => useFloatingPanel(), {
      wrapper: FloatingPanelProvider,
    });
    
    act(() => {
      result.current.actions.expandPanel();
    });
    
    expect(result.current.isExpanded).toBe(true);
  });
});

// tests/handlers.test.ts
describe('Event Handlers', () => {
  it('handleFABClick should expand panel and persist', () => {
    const manager = { setIsExpanded: jest.fn() };
    const announcer = { announce: jest.fn() };
    
    handleFABClick(manager, announcer);
    
    expect(manager.setIsExpanded).toHaveBeenCalledWith(true);
    expect(localStorage.getItem('byebut-ide-agent-panel-state')).toBeTruthy();
  });
});
```

### Integration Tests (React Testing Library)

```typescript
// tests/FloatingAgentPanel.integration.test.tsx
describe('FloatingAgentPanel Integration', () => {
  it('should expand and collapse with persistence', () => {
    render(
      <FloatingPanelProvider>
        <FloatingAgentPanel>Test Content</FloatingAgentPanel>
      </FloatingPanelProvider>
    );
    
    // Initial state: collapsed, FAB visible
    expect(screen.getByRole('button', { name: /expandir/i })).toBeInTheDocument();
    
    // Click FAB to expand
    fireEvent.click(screen.getByRole('button', { name: /expandir/i }));
    
    // Content visible, close button visible
    expect(screen.getByText('Test Content')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /colapsar/i })).toBeInTheDocument();
    
    // localStorage updated
    expect(localStorage.getItem('byebut-ide-agent-panel-state')).toEqual('{"isExpanded":true}');
  });
});
```

### E2E Tests (Cypress/Playwright)

```typescript
// cypress/e2e/floating-panel.cy.ts
describe('Floating Panel E2E', () => {
  beforeEach(() => {
    cy.visit('/ide-demo');
    cy.clearLocalStorage();
  });
  
  it('should collapse by default, expand on click, and persist', () => {
    // Initially collapsed
    cy.get('[data-fab]').should('be.visible');
    cy.get('[data-panel]').should('not.be.visible');
    
    // Click FAB
    cy.get('[data-fab]').click();
    
    // Panel expands
    cy.get('[data-panel]').should('be.visible');
    cy.get('[data-panel-header]').should('be.visible');
    
    // Reload
    cy.reload();
    
    // State persisted
    cy.get('[data-panel]').should('be.visible');
  });
  
  it('should resize smoothly', () => {
    cy.get('[data-fab]').click();  // Expand
    
    const resizeHandle = cy.get('[data-resize-handle]');
    
    resizeHandle.trigger('mousedown');
    cy.get('body').trigger('mousemove', { clientX: 1000, clientY: 0 });
    cy.get('body').trigger('mouseup');
    
    // Widths changed
    cy.get('[data-editor-area]').should('have.css', 'width', ...);
  });
  
  it('should be keyboard accessible', () => {
    // Tab to FAB
    cy.realPress('Tab');
    cy.focused().should('have.attr', 'aria-label', /expandir/i);
    
    // ENTER to expand
    cy.realPress('Enter');
    cy.get('[data-panel]').should('be.visible');
    
    // ESC to collapse
    cy.realPress('Escape');
    cy.get('[data-panel]').should('not.be.visible');
  });
});
```

---

## Performance Optimization Tips

### 1. Memoization

```typescript
// useMemo for computed values
const snapPosition = useMemo(
  () => snapToCorner(position, window.innerWidth, window.innerHeight),
  [position, window.innerWidth, window.innerHeight]
);

// useCallback for stable function refs
const handleResize = useCallback((newWidth: number) => {
  setWidths({ editor: newWidth, agent: 100 - newWidth });
}, []);
```

### 2. Debounce & Throttle

```typescript
// Debounce for resize drag (16ms = ~60fps)
const handleMouseMove = debounce((e: MouseEvent) => {
  updatePosition(e.clientX, e.clientY);
}, 16);

// Throttle for window resize (250ms)
const handleWindowResize = throttle(() => {
  const newBp = getBreakpoint(window.innerWidth);
  if (newBp !== breakpoint) setBreakpoint(newBp);
}, 250);
```

### 3. CSS Optimizations

```css
/* Force GPU acceleration */
.fab {
  will-change: transform;
  transform: translate3d(0, 0, 0);
}

/* Contain layout reflow */
.editor-area {
  contain: layout;
}

/* Reduce repaints during drag */
.floating-panel {
  backface-visibility: hidden;
  perspective: 1000px;
}
```

### 4. Event Listener Cleanup

```typescript
useEffect(() => {
  const handleClick = () => { /* ... */ };
  
  window.addEventListener('click', handleClick);
  
  return () => {
    window.removeEventListener('click', handleClick);  // Cleanup!
  };
}, []);
```

---

## Common Gotchas & Solutions

### 1. Focus Not Moving After Expand

**Problem**: User expands panel, focus stays on FAB.

**Solution**: Use `setTimeout(() => panelHeader.focus(), 300)` after transition completes.

```typescript
const handleFABClick = () => {
  setIsExpanded(true);
  setTimeout(() => {
    const header = document.querySelector('[data-panel-header]');
    if (header instanceof HTMLElement) header.focus();
  }, 300);  // After CSS transition
};
```

---

### 2. Resize Handle Not Dragging

**Problem**: Mouse events not triggering.

**Solution**: Ensure `onMouseDown` is on handle, not parent. Parent might have `pointer-events: none`.

```typescript
// ❌ Wrong
<div onClick={handleClick}>
  <div onMouseDown={handleDrag}>Resize</div>
</div>

// ✅ Right
<div onMouseDown={handleDrag}>Resize</div>
```

---

### 3. Animation Janky on Mobile

**Problem**: Transform animation drops frames.

**Solution**: Use `will-change` and disable animations on low-end devices.

```css
@media (prefers-reduced-motion: reduce) {
  * {
    animation: none !important;
    transition: none !important;
  }
}

.panel {
  will-change: transform;
  transform: translate3d(0, 0, 0);  /* GPU */
}
```

---

### 4. localStorage Data Corrupted

**Problem**: JSON parsing fails, app crashes.

**Solution**: Wrap in try/catch, use defaults.

```typescript
try {
  const data = JSON.parse(localStorage.getItem('key'));
  return data;
} catch (error) {
  console.warn('Corrupted localStorage, using defaults');
  localStorage.removeItem('key');
  return DEFAULTS;
}
```

---

### 5. SSR Hydration Mismatch

**Problem**: Server renders desktop breakpoint, client renders mobile.

**Solution**: Use `useEffect` for client-only state.

```typescript
const [isMounted, setIsMounted] = useState(false);

useEffect(() => {
  setIsMounted(true);  // Now client has control
}, []);

if (!isMounted) return <div>Loading...</div>;

// Client-safe rendering
return <FloatingAgentPanel />;
```

---

### 6. ResizeHandle Keyboard Not Working

**Problem**: Arrow keys don't adjust width.

**Solution**: Ensure ResizeHandle has `tabIndex={0}` and `onKeyDown` handler.

```typescript
<div
  role="separator"
  tabIndex={0}  // ← Make focusable
  onKeyDown={handleKeyDown}  // ← Add handler
>
  Resize
</div>
```

---

## Debugging Commands

```bash
# Type check
npm run type-check

# Lint
npm run lint

# Unit tests
npm test

# E2E tests
npm run e2e

# Build
npm run build

# Dev server
npm run dev

# Check localStorage content
# In browser console:
Object.entries(localStorage)
  .filter(([k]) => k.startsWith('byebut-ide'))
  .forEach(([k, v]) => console.log(k, JSON.parse(v)))
```

---

## Deployment Checklist

- [ ] All tests pass locally
- [ ] Type-check: 0 errors
- [ ] Lint: 0 warnings
- [ ] Build succeeds
- [ ] localStorage keys match spec
- [ ] Responsive: tested on mobile/tablet/desktop
- [ ] A11y: keyboard + screen reader
- [ ] Dark theme: validated
- [ ] Performance: 60fps on drag, <5ms localStorage
- [ ] No console errors/warnings
- [ ] PR reviewed and approved

---

## References

- **Requirements**: 13 user stories in `requirements.md`
- **Design**: Architecture + state flow in `design.md`
- **Tasks**: 47 concrete tasks in `tasks.md`
- **Blockers**: 10 common issues in `BLOCKERS.md`
- **Acceptance**: 86 AC criteria in `ACCEPTANCE.md`
- **Guide**: Quick reference in `GUIDE.md`

---

## Git Workflow

```bash
# Create feature branch
git checkout -b feat/dashboard-ide-floating-panels

# Commit per wave
git add src/components/IDEDashboard/FloatingPanel/
git commit -m "feat: wave 0 - foundation (types, constants, context)"

# After each wave, verify
npm run type-check
npm test
npm run e2e

# Open PR when complete
gh pr create --title "feat: Dashboard IDE Floating Panels" \
  --body "Implements all 13 requirements with 47 tasks"
```

---

_Implementation guide for Rust Agent_  
_Generated: 2026-09-29_  
_Scope: ~40h estimated, ~200 story points_
