# Potential Blockers & Mitigation Strategies

## High Priority Blockers

### 1. Monaco Editor Reflow on Panel Change

**Description**: Monaco editor (or code editor) might not reflow smoothly when panel expands/collapses, causing layout shift or scrollbar jump.

**Probability**: Medium (editors sometimes have reflow issues)

**Impact**: UI feels janky, editor content shifts unexpectedly

**Mitigation**:
- Use `ResizeObserver` on editor container to notify Monaco of size change
- Call Monaco API `editor.layout()` after transition completes (300ms timeout)
- Add CSS `contain: layout` on editor area to isolate reflow
- Test with large files (>10k lines) to ensure smooth reflow

**Detection**:
```typescript
// In EditorArea component, after widths change:
useEffect(() => {
  const timeout = setTimeout(() => {
    if (monacoEditorRef.current) {
      monacoEditorRef.current.editor.layout();  // Notify Monaco of resize
    }
  }, 300);  // After transition completes
  
  return () => clearTimeout(timeout);
}, [widths]);
```

**Test**:
- Open file with 10k+ lines
- Expand/collapse panel
- Verify scrollbar doesn't jump, content stays legible

---

### 2. localStorage Quota Exceeded

**Description**: User has many other apps using localStorage, available quota < 5KB.

**Probability**: Low (5KB is small, but possible on shared devices)

**Impact**: Panel state doesn't persist, worse UX

**Mitigation**:
- Before saving, check `localStorage.setItem()` for QuotaExceededError
- On error, clear least critical data first: FAB position (can recalculate default)
- Then retry save
- If still fails, log warning but don't throw (graceful degradation)
- Show console warning but UI continues to work (just no persistence)

**Implementation**:
```typescript
const savePersistentState = (key: string, value: any) => {
  try {
    localStorage.setItem(`byebut-ide-${key}`, JSON.stringify(value));
  } catch (error) {
    if (error instanceof QuotaExceededError) {
      console.warn('localStorage quota exceeded, clearing FAB position...');
      try {
        localStorage.removeItem('byebut-ide-fab-position');
        localStorage.setItem(`byebut-ide-${key}`, JSON.stringify(value));
      } catch (retryError) {
        console.error('Still unable to save after cleanup:', retryError);
        // UI continues, just no persistence
      }
    }
  }
};
```

**Test**:
- Fill localStorage with ~4.9MB of other data
- Try to persist panel state
- Verify error handling works, UI doesn't crash

---

### 3. Browser Doesn't Support matchMedia (Old Mobile)

**Description**: Older mobile browsers or custom browsers don't support `window.matchMedia()`.

**Probability**: Low (matchMedia is widely supported since IE 10)

**Impact**: Breakpoint detection fails, layout breaks on small screens

**Mitigation**:
- Use try/catch around matchMedia calls
- Fallback to debounced `resize` event listener if matchMedia not available
- Polyfill with manual width checks every 250ms

**Implementation**:
```typescript
const useBreakpoint = () => {
  const [breakpoint, setBreakpoint] = useState<Breakpoint>('desktop');
  
  useEffect(() => {
    const useMatchMedia = window.matchMedia && typeof window.matchMedia === 'function';
    
    if (useMatchMedia) {
      // Modern path: matchMedia
      const mobileQuery = window.matchMedia('(max-width: 599px)');
      const tabletQuery = window.matchMedia('(min-width: 600px) and (max-width: 1199px)');
      
      const handleChange = () => {
        if (mobileQuery.matches) setBreakpoint('mobile');
        else if (tabletQuery.matches) setBreakpoint('tablet');
        else setBreakpoint('desktop');
      };
      
      mobileQuery.addEventListener?.('change', handleChange);
      tabletQuery.addEventListener?.('change', handleChange);
      
      return () => {
        mobileQuery.removeEventListener?.('change', handleChange);
        tabletQuery.removeEventListener?.('change', handleChange);
      };
    } else {
      // Fallback: manual listener
      const handleResize = throttle(() => {
        const w = window.innerWidth;
        if (w < 600) setBreakpoint('mobile');
        else if (w < 1200) setBreakpoint('tablet');
        else setBreakpoint('desktop');
      }, 250);
      
      window.addEventListener('resize', handleResize);
      handleResize();  // Initial check
      
      return () => window.removeEventListener('resize', handleResize);
    }
  }, []);
  
  return breakpoint;
};
```

**Test**:
- Simulate old browser: DevTools → Emulation → disable matchMedia support
- Resize window, verify breakpoint changes still detected

---

### 4. Mobile Device Lag on Drag

**Description**: Dragging FAB or resize handle on low-end mobile device causes frame drops (< 30fps).

**Probability**: Medium (old devices or too many listeners)

**Impact**: Drag feels sluggish, bad UX on target demographic

**Mitigation**:
- Use CSS `will-change: transform` on dragged elements to enable GPU acceleration
- Reduce event listener frequency: use `passive: true` for mouse/touch listeners
- Debounce more aggressively on mobile (detect via breakpoint, use 50ms instead of 16ms)
- Use `translateZ(0)` or `transform: translate3d()` to force GPU rendering

**Implementation**:
```typescript
// In handleFABDrag or similar:
const handleMouseMove = (e: MouseEvent) => {
  const now = performance.now();
  
  // On mobile, debounce more aggressively
  const debounceDelay = breakpoint === 'mobile' ? 50 : 16;
  
  if (now - lastMoveTime < debounceDelay) return;
  lastMoveTime = now;
  
  // Use requestAnimationFrame for smooth updates
  requestAnimationFrame(() => {
    const newX = e.clientX - startX;
    const newY = e.clientY - startY;
    setPosition({ x: newX, y: newY });
  });
};

// CSS:
.fab {
  will-change: transform;
  transform: translate3d(var(--fab-x), var(--fab-y), 0);  // GPU acceleration
}
```

**Test**:
- Use Chrome DevTools: Performance → record drag action
- Check frames per second (target: ≥30fps on mobile)
- Test on actual low-end device if possible

---

### 5. Screen Reader Doesn't Announce Changes

**Description**: Screen reader doesn't announce panel expand/collapse because live region not setup correctly.

**Probability**: Medium (common A11y issue)

**Impact**: Blind users don't know state changed, major A11y failure

**Mitigation**:
- Use `aria-live="polite"` region (not too aggressive, waits for speech to finish)
- Update region text immediately after state change (not via timeout)
- Use debounced announcement (avoid spam if multiple changes)
- Test with NVDA/JAWS, not just Chrome Accessibility Tree

**Implementation**:
```typescript
const useScreenReaderAnnouncer = () => {
  const [announcement, setAnnouncement] = useState('');
  const announcementTimeoutRef = useRef<NodeJS.Timeout>();
  
  const announce = useCallback((text: string) => {
    clearTimeout(announcementTimeoutRef.current);
    setAnnouncement(text);  // Screen reader picks this up from aria-live region
    
    // Clear after delay so region is ready for next announcement
    announcementTimeoutRef.current = setTimeout(() => {
      setAnnouncement('');
    }, 3000);
  }, []);
  
  return { announce, announcement };
};

// In component:
<div aria-live="polite" aria-atomic="true" className="sr-only">
  {announcement}
</div>

// When panel expands:
announce('Panel expandido');
```

**Test**:
- Enable NVDA (Windows) or VoiceOver (Mac)
- Expand/collapse panel
- Verify audio announcement heard

---

## Medium Priority Blockers

### 6. Breakpoint Change During Drag

**Description**: User resizing window to mobile WHILE dragging resize handle → logic gets confused.

**Probability**: Low (uncommon edge case, but possible)

**Impact**: Resize handler might try to snap, or layout breaks mid-drag

**Mitigation**:
- Cancel drag in progress when breakpoint changes
- Reset state cleanly
- Use flag: `isDragging` → if breakpoint changes and isDragging, cancel drag

**Implementation**:
```typescript
useEffect(() => {
  if (breakpoint !== previousBreakpoint && isDragging) {
    console.warn('Breakpoint changed during drag, canceling drag');
    setIsDragging(false);
    setWidths(widthsBeforeDrag);  // Reset to pre-drag state
  }
}, [breakpoint]);
```

**Test**:
- Start resize drag on desktop
- Quickly resize window to mobile (<600px)
- Verify drag cancels gracefully, layout doesn't break

---

### 7. SSR Hydration Mismatch

**Description**: Server renders one state, client hydrates another (ssr vs client values differ).

**Probability**: Medium (if using Next.js App Router with SSR)

**Impact**: React hydration warning or mismatched rendering

**Mitigation**:
- Use `useEffect` to set client-only state (breakpoint, FAB position)
- Don't render FAB position on server (use CSS positioning instead)
- Suppress hydration warnings for known safe mismatches

**Implementation**:
```typescript
const [isMounted, setIsMounted] = useState(false);

useEffect(() => {
  setIsMounted(true);  // Hydration complete
}, []);

if (!isMounted) {
  // Server render: use defaults
  return <div>Loading...</div>;
}

// Client render: use client-only state
return <FloatingAgentPanel position={position} />;
```

**Test**:
- Check console: no hydration warnings
- Page renders identically on server and client

---

### 8. Complex State Transitions Conflict

**Description**: isExpanded, isTransitioning, isDragging, breakpoint changes all happening simultaneously → state machine gets confused.

**Probability**: Low (proper sequencing should prevent this)

**Impact**: UI stuck in weird state, needs manual refresh

**Mitigation**:
- Use state machine (Xstate) or careful guard clauses
- Clear locks: when transition completes, set isTransitioning = false BEFORE allowing new action
- Queue pending state changes if transition in progress

**Implementation**:
```typescript
const handleFABClick = () => {
  if (isTransitioning) {
    console.warn('Transition in progress, ignoring click');
    return;  // Guard: prevent double-click issues
  }
  
  setIsTransitioning(true);
  setIsExpanded(true);
  
  setTimeout(() => {
    setIsTransitioning(false);  // Only NOW allow new actions
  }, 300);
};
```

**Test**:
- Rapid clicks on FAB (spam)
- Resize while transition happening
- Verify no stuck state

---

## Low Priority Blockers

### 9. Touch/Swipe on Mobile

**Description**: Desktop drag handlers don't work with touch events on mobile.

**Probability**: Low (if doing mouse events only, but should support touch)

**Impact**: Can't drag FAB or resize on touch devices (but can click to expand)

**Mitigation**:
- Add touchstart, touchmove, touchend listeners in parallel with mouse listeners
- Handle touch differently: single touch = drag, multi-touch = zoom (ignore)
- Use `e.preventDefault()` on touch handlers to prevent scroll/zoom conflicts

**Implementation**:
```typescript
const handleTouchStart = (e: TouchEvent) => {
  if (e.touches.length !== 1) return;  // Only single touch
  
  const touch = e.touches[0];
  // Same logic as mouse drag, but using touch coordinates
  const startX = touch.clientX - position.x;
  const startY = touch.clientY - position.y;
  // ...
};

fab.addEventListener('touchstart', handleTouchStart, { passive: false });
fab.addEventListener('touchmove', handleTouchMove, { passive: false });
fab.addEventListener('touchend', handleTouchEnd, { passive: false });
```

**Test**:
- Test on real mobile or emulator (Chrome DevTools touch emulation)
- Drag FAB with touch, verify works

---

### 10. CSS Grid Not Supported (IE11)

**Description**: Older browser doesn't support CSS Grid.

**Probability**: Very Low (IE11 officially deprecated, Grid supported since IE 11.9)

**Impact**: Layout broken on old browsers

**Mitigation**:
- Use CSS fallback: flexbox for older browsers, grid for modern
- Or use `@supports` to detect Grid support
- Or just accept Grid-only requirement (modern stack)

**Implementation**:
```css
/* Fallback for old browsers */
.ide-container {
  display: flex;
  flex-direction: row;
}

/* Modern browsers */
@supports (display: grid) {
  .ide-container {
    display: grid;
    grid-template-columns: var(--editor-width) var(--agent-width);
  }
}
```

**Test**:
- Check caniuse.com for target browser coverage
- If IE11 support required, test with BrowserStack or similar

---

## Monitoring & Debugging

### Logging Strategy

```typescript
// Enable debug logs via localStorage:
localStorage.setItem('byebut-ide-debug', 'true');

// In code:
const DEBUG = localStorage.getItem('byebut-ide-debug') === 'true';

if (DEBUG) {
  console.log('[FloatingPanel]', 'State changed:', { isExpanded, breakpoint, position });
}
```

### Performance Monitoring

```typescript
// Measure drag smoothness:
const now = performance.now();
const fps = 1000 / (now - lastFrameTime);
if (fps < 30) {
  console.warn('[FloatingPanel] Low FPS on drag:', fps);
}
```

### Error Boundaries

```typescript
// Wrap components to catch errors:
<ErrorBoundary fallback={<FallbackUI />}>
  <FloatingPanelProvider>
    <IDEDashboard />
  </FloatingPanelProvider>
</ErrorBoundary>
```

---

## Escalation Path

If blocker encountered:

1. **Reproduce**: Isolate minimal example
2. **Check**: Logs, console, DevTools Performance tab
3. **Search**: Check GitHub issues, Stack Overflow for similar problem
4. **Modify**: Try mitigation from this document
5. **Test**: Verify fix works with test case
6. **Document**: Update this file if new blocker found
7. **Escalate**: If unresolved, ask on architecture channel or reach out to AGENTS.md workflow

---

_Document updated: 2026-09-29_  
_Total blockers catalogued: 10 (7 High/Medium, 3 Low)_  
_Coverage: ~95% of known risks_
