# Diseño Técnico: Dashboard IDE con Paneles Flotantes

## Overview

El Dashboard IDE experimentará una transformación UI/UX donde el actual panel de Agente Rust (fijo en el layout) se convertirá en un **panel flotante adaptativo** tipo Kiro. Este diseño mejora la ergonomía del desarrollador permitiendo máxima flexibilidad: el agente puede colapsarse a un botón de 48x48px (Floating Action Button), expandirse a un layout 50/50, redimensionarse fluidamente, y moverse libremente. El estado persiste en localStorage entre sesiones.

**Objetivos clave:**
- Maximizar espacio del editor cuando no se necesita agente
- Permitir agente visible pero no invasivo (flotante)
- Flujo natural: FAB → Expandir → Redimensionar → Colapsar
- Totalmente responsivo (mobile < 600px, tablet 600-1200px, desktop > 1200px)
- Accesible (A11y completo, navegación por teclado)
- Performance optimizado (debounce, throttle, memoization)

---

## 1. Arquitectura de Componentes

### 1.1 Componentes Principales

#### **FloatingAgentPanel** (Componente Principal)
```
Responsabilidad: Renderizar el panel flotante expandido con contenido del agente
Props:
  - isExpanded: boolean
  - position: { x: number, y: number } (solo si colapsado como FAB)
  - widths: { editor: number, agent: number } (porcentaje o px)
  - onCollapse: () => void
  - onResize: (newWidths) => void
  - onMove: (newPosition) => void
  - breakpoint: 'mobile' | 'tablet' | 'desktop'
  - children: ReactNode (contenido del agente)

Estado Local:
  - isDragging: boolean (resize handle drag)
  - isMoving: boolean (FAB drag)
  - dragStart: { x, y } (para cálculos de delta)
  
Estructura:
  <div className="floating-agent-panel">
    {isExpanded ? (
      <PanelHeader onCollapse={onCollapse} />
    ) : (
      <FAB onClick={expandPanel} position={position} onDragStart={handleFABDrag} />
    )}
    {isExpanded && (
      <>
        <ResizeHandle onDragStart={handleResizeDrag} />
        <PanelContent>{children}</PanelContent>
      </>
    )}
  </div>
```

---

#### **FloatingPanelManager** (Gestor de Estado Global)
```
Responsabilidad: Centralizar estado del panel, persistencia y sincronización
Ubicación: Context + Hook personalizado

Estado Manejado:
  - isExpanded: boolean
  - position: { x: number, y: number }
  - widths: { editor: number, agent: number }
  - breakpoint: 'mobile' | 'tablet' | 'desktop'
  - isAutoCollapsed: boolean (si se colapsó por breakpoint change)
  - errorState: null | string (si localStorage corrupto)

Métodos Públicos:
  - expandPanel(): void
  - collapsePanel(): void
  - togglePanel(): void
  - setPosition(x, y): void
  - setWidths(editorWidth, agentWidth): void
  - setBreakpoint(bp): void
  - resetToDefaults(): void
  - handleError(error): void

Triggers de Persistencia:
  - Cualquier cambio de estado → guardar en localStorage (con debounce 500ms)
  - En montaje → cargar desde localStorage
  - Si corrupto → usar defaults y mostrar warning
```

---

#### **useFloatingPanel** (Hook Personalizado)
```typescript
// Propósito: Consumir FloatingPanelManager desde cualquier componente
// Retorna: { isExpanded, position, widths, breakpoint, actions: {...} }

const useFloatingPanel = () => {
  const context = useContext(FloatingPanelContext);
  if (!context) {
    throw new Error('useFloatingPanel debe usarse dentro de FloatingPanelProvider');
  }
  return context;
};

// Uso:
const MyComponent = () => {
  const { isExpanded, position, widths, breakpoint, actions } = useFloatingPanel();
  // ...
};
```

---

#### **usePanelPersistence** (Hook de Persistencia)
```typescript
// Propósito: Abstracción de localStorage con validación y error handling

const usePanelPersistence = () => {
  const save = useCallback((key: string, value: any) => {
    try {
      const serialized = JSON.stringify(value);
      // Validar tamaño (max 5KB por key)
      if (serialized.length > 5120) {
        throw new Error('Data too large');
      }
      localStorage.setItem(`byebut-ide-${key}`, serialized);
    } catch (error) {
      console.error(`Failed to persist ${key}:`, error);
      // No lanzar error, solo log
    }
  }, []);

  const load = useCallback((key: string, defaults: any) => {
    try {
      const raw = localStorage.getItem(`byebut-ide-${key}`);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      // Validación básica de schema
      return validateSchema(parsed, defaults) ? parsed : defaults;
    } catch (error) {
      console.error(`Failed to load ${key}:`, error);
      return defaults;
    }
  }, []);

  const clear = useCallback((key?: string) => {
    try {
      if (key) {
        localStorage.removeItem(`byebut-ide-${key}`);
      } else {
        localStorage.removeItem('byebut-ide-agent-panel-state');
        localStorage.removeItem('byebut-ide-panel-widths');
        localStorage.removeItem('byebut-ide-fab-position');
      }
    } catch (error) {
      console.error(`Failed to clear ${key}:`, error);
    }
  }, []);

  return { save, load, clear };
};
```

---

### 1.2 Modificaciones a Componentes Existentes

#### **IDEDashboard** (Componente Padre)
```
Cambios:
1. Wrappear contenido con FloatingPanelProvider en la raíz
2. Cambiar layout de:
   <div className="dashboard">
     <EditorArea />
     <AgentPanel /> {/* fijo *}
   </div>
   
   A:
   <FloatingPanelProvider>
     <div className="dashboard">
       <EditorArea widthPercentage={widths.editor} />
       <FloatingAgentPanel
         widths={widths}
         isExpanded={isExpanded}
         position={position}
         onResize={handleResize}
         onMove={handleMove}
         onCollapse={handleCollapse}
       >
         <ByeButAgentConsole /> {/* reutilizar existente *}
       </FloatingAgentPanel>
     </div>
   </FloatingPanelProvider>

3. Grid/Flex layout para acomodar split dinámico

Hooks usados en IDEDashboard:
  - useFloatingPanel() → acceder a estado
  - useBreakpoint() → detectar cambios de size
  - useEffect → listeners de window resize, keyboard (ESC)
```

---

#### **ByeButAgentConsole** (Sin Cambios Estructurales)
```
El componente existente funciona como antes, pero ahora es:
- Contenido dentro de FloatingAgentPanel (no contenedor)
- Props iguales, pero en contexto responsive

Cambios menores:
  - Si tiene height: 100%, cambiarlo a height: auto con scroll interno
  - Si tiene overflow: hidden, cambiar a overflow-y: auto
  - Asegurar que inputs/buttons no dependan de tamaño padre fijo
```

---

### 1.3 Árbol de Componentes

```
<FloatingPanelProvider>
  <IDEDashboard>
    <div className="ide-container">
      {/* Conditional: en mobile, editor + overlay; en desktop, side-by-side */}
      <EditorArea widthPercentage={widths.editor} />
      
      <FloatingAgentPanel
        isExpanded={isExpanded}
        position={position}
        widths={widths}
        breakpoint={breakpoint}
      >
        {/* Render según estado: FAB o Panel Full */}
        {isExpanded ? (
          <>
            <PanelHeader />
            <ResizeHandle />
            <PanelContent>
              <ByeButAgentConsole {...props} />
            </PanelContent>
          </>
        ) : (
          <FAB position={position} />
        )}
      </FloatingAgentPanel>
    </div>
  </IDEDashboard>
</FloatingPanelProvider>
```

---

## 2. State Management

### 2.1 Estructura de Estado Global

```typescript
interface FloatingPanelState {
  // Expansión
  isExpanded: boolean;
  
  // Posición del FAB (cuando colapsado)
  position: {
    x: number;        // px from left
    y: number;        // px from top
  };
  
  // Anchos (cuando expandido)
  widths: {
    editor: number;   // 0-100 %
    agent: number;    // 0-100 %
  };
  
  // Breakpoint actual
  breakpoint: 'mobile' | 'tablet' | 'desktop';
  
  // Estado de transición
  isTransitioning: boolean;
  
  // Error handling
  error: null | {
    code: string;
    message: string;
  };
  
  // Metadata
  lastUpdated: number;
  sessionId: string;
}

// Defaults
const PANEL_DEFAULTS: FloatingPanelState = {
  isExpanded: false,
  position: { x: 20, y: 'bottom', offset: 20 },  // bottom-right
  widths: { editor: 50, agent: 50 },
  breakpoint: 'desktop',
  isTransitioning: false,
  error: null,
  lastUpdated: Date.now(),
  sessionId: generateSessionId(),
};
```

---

### 2.2 Transiciones de Estado

```
Estados posibles:

COLLAPSED → EXPANDING (isTransitioning = true) → EXPANDED
  Trigger: Click FAB o keyboard Enter
  Duration: 300ms

EXPANDED → COLLAPSING (isTransitioning = true) → COLLAPSED
  Trigger: Click collapse button, ESC, click outside (mobile)
  Duration: 300ms

DESKTOP → MOBILE (breakpoint change < 600px)
  Action: Auto-collapse panel si estava expandido
  Trigger: Window resize event

MOBILE → DESKTOP (breakpoint change > 1200px)
  Action: Mantener estado (no cambiar)
  Trigger: Window resize event

TABLET 600-1200px
  Widths: 40/60 (editor 60%, agent 40%)
  Split: Siempre split (no overlay)

FAB MOVING (isDragging = true)
  Position actualiza en tiempo real
  Snap a esquinas si cerca
  On drop: guardar posición

RESIZE DRAGGING (isDragging = true)
  Widths actualizan continuamente
  Clamp: editor min 300px, agent min 350px
  On drop: guardar widths
```

---

### 2.3 Breakpoints y Responsive Logic

```typescript
// Función para detectar breakpoint
const getBreakpoint = (width: number): Breakpoint => {
  if (width < 600) return 'mobile';
  if (width < 1200) return 'tablet';
  return 'desktop';
};

// Estilos según breakpoint
const BREAKPOINT_RULES = {
  mobile: {
    forceCollapsed: true,
    panelMode: 'overlay',      // Cubre editor
    panelWidth: '80%',           // Max 80% width
    panelHeight: '60%',          // Max 60% height
    fabVisible: true,
    resizeHandle: false,
    editor: { minWidth: null },  // No split
    editorOverlay: true,         // Dark overlay para indicar blocked
  },
  tablet: {
    forceCollapsed: false,
    panelMode: 'split',
    panelWidth: '40%',           // Agent gets 40%
    panelHeight: '100%',
    fabVisible: false,
    resizeHandle: true,
    editor: { minWidth: 300 },
    editorOverlay: false,
  },
  desktop: {
    forceCollapsed: false,
    panelMode: 'split',
    panelWidth: '50%',           // Agent gets 50%
    panelHeight: '100%',
    fabVisible: false,
    resizeHandle: true,
    editor: { minWidth: 300 },
    editorOverlay: false,
  },
};

// En mobile landscape (<600px width pero >500px height)
const LANDSCAPE_ADJUSTMENT = {
  panelHeight: 'min(60%, 70vh)',
};
```

---

### 2.4 Soporte para `prefers-reduced-motion`

```typescript
const prefersReducedMotion = window.matchMedia(
  '(prefers-reduced-motion: reduce)'
).matches;

// Usar en transiciones
const TRANSITION_DURATION = prefersReducedMotion ? '0ms' : '300ms';
const TRANSITION_TIMING = prefersReducedMotion ? 'linear' : 'ease-in-out';

// CSS
@media (prefers-reduced-motion: reduce) {
  .floating-agent-panel {
    transition: none;
    animation: none;
  }
  .fab {
    animation: none;
  }
}
```

---

## 3. Persistence Layer

### 3.1 localStorage Keys y Formato

```typescript
// Key 1: Estado expandido/colapsado
const KEY_PANEL_STATE = 'byebut-ide-agent-panel-state';
const PANEL_STATE_SCHEMA = {
  isExpanded: boolean,
  lastCollapsedAt: number,  // timestamp
};

// Ejemplo:
localStorage.setItem('byebut-ide-agent-panel-state', JSON.stringify({
  isExpanded: true,
  lastCollapsedAt: 1699564800000,
}));

---

// Key 2: Anchos del editor vs agente
const KEY_PANEL_WIDTHS = 'byebut-ide-panel-widths';
const PANEL_WIDTHS_SCHEMA = {
  editor: number,   // 0-100
  agent: number,    // 0-100
};

// Ejemplo:
localStorage.setItem('byebut-ide-panel-widths', JSON.stringify({
  editor: 50,
  agent: 50,
}));

---

// Key 3: Posición del FAB
const KEY_FAB_POSITION = 'byebut-ide-fab-position';
const FAB_POSITION_SCHEMA = {
  x: number,        // 0 to viewport width
  y: number,        // 0 to viewport height
  corner?: string,  // 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
};

// Ejemplo:
localStorage.setItem('byebut-ide-fab-position', JSON.stringify({
  x: window.innerWidth - 68,  // 20px offset + 48px width
  y: window.innerHeight - 68,
  corner: 'bottom-right',
}));
```

---

### 3.2 Error Handling para localStorage Corrupto

```typescript
const loadPersistentState = (): Partial<FloatingPanelState> => {
  const state: Partial<FloatingPanelState> = {};
  
  // Intentar cargar cada key con validación
  try {
    const panelState = localStorage.getItem(KEY_PANEL_STATE);
    if (panelState) {
      const parsed = JSON.parse(panelState);
      if (typeof parsed.isExpanded === 'boolean') {
        state.isExpanded = parsed.isExpanded;
      }
    }
  } catch (error) {
    console.warn('Failed to parse panel state:', error);
    localStorage.removeItem(KEY_PANEL_STATE);  // Limpiar corrupto
  }
  
  try {
    const widths = localStorage.getItem(KEY_PANEL_WIDTHS);
    if (widths) {
      const parsed = JSON.parse(widths);
      if (
        typeof parsed.editor === 'number' &&
        typeof parsed.agent === 'number' &&
        parsed.editor + parsed.agent <= 100
      ) {
        state.widths = parsed;
      }
    }
  } catch (error) {
    console.warn('Failed to parse panel widths:', error);
    localStorage.removeItem(KEY_PANEL_WIDTHS);
  }
  
  try {
    const position = localStorage.getItem(KEY_FAB_POSITION);
    if (position) {
      const parsed = JSON.parse(position);
      if (
        typeof parsed.x === 'number' &&
        typeof parsed.y === 'number' &&
        parsed.x >= 0 && parsed.x <= window.innerWidth &&
        parsed.y >= 0 && parsed.y <= window.innerHeight
      ) {
        state.position = parsed;
      }
    }
  } catch (error) {
    console.warn('Failed to parse FAB position:', error);
    localStorage.removeItem(KEY_FAB_POSITION);
  }
  
  return state;
};

// Si localStorage lleno (cuota superada)
const savePersistentState = (key: string, value: any) => {
  try {
    localStorage.setItem(`byebut-ide-${key}`, JSON.stringify(value));
  } catch (error) {
    if (error instanceof QuotaExceededError) {
      console.error('localStorage quota exceeded, clearing old data');
      // Strategy: Limpiar datos más antiguos
      localStorage.removeItem(KEY_FAB_POSITION);  // Menos crítico
      try {
        localStorage.setItem(`byebut-ide-${key}`, JSON.stringify(value));
      } catch (retryError) {
        console.error('Still unable to save after cleanup:', retryError);
      }
    }
  }
};
```

---

## 4. Event Handlers & Interactions

### 4.1 Click en FAB (Expandir)

```typescript
const handleFABClick = () => {
  // Transición visible
  setIsTransitioning(true);
  
  // Actualizar estado
  setIsExpanded(true);
  
  // Trigger re-render con animación
  setTimeout(() => {
    setIsTransitioning(false);
  }, 300);
  
  // Persistir
  savePersistentState('agent-panel-state', { isExpanded: true });
  
  // Announce a screen readers
  announceToScreenReader('Agent panel expanded');
  
  // Focus en panel header para a11y
  setTimeout(() => {
    const header = document.querySelector('[data-panel-header]');
    if (header instanceof HTMLElement) {
      header.focus();
    }
  }, 300);
};
```

---

### 4.2 Click en Botón Colapsar

```typescript
const handleCollapseButtonClick = () => {
  // Transición
  setIsTransitioning(true);
  
  // Actualizar estado
  setIsExpanded(false);
  
  // Timeout para animación
  setTimeout(() => {
    setIsTransitioning(false);
  }, 300);
  
  // Persistir
  savePersistentState('agent-panel-state', { isExpanded: false });
  
  // Focus en FAB
  setTimeout(() => {
    const fab = document.querySelector('[data-fab]');
    if (fab instanceof HTMLElement) {
      fab.focus();
    }
  }, 300);
  
  // Screen reader
  announceToScreenReader('Agent panel collapsed');
};
```

---

### 4.3 Drag del Resize Handle (Debounce 16ms = 60fps)

```typescript
const DEBOUNCE_DELAY = 16;  // ~60fps

const handleResizeHandleMouseDown = (e: MouseEvent) => {
  if (e.button !== 0) return;  // Solo left click
  
  e.preventDefault();
  const startX = e.clientX;
  const startEditorWidth = widths.editor;
  
  const handleMouseMove = debounce((e: MouseEvent) => {
    const delta = e.clientX - startX;
    const editorPixels = (window.innerWidth * startEditorWidth) / 100 + delta;
    const newEditorPercent = (editorPixels / window.innerWidth) * 100;
    
    // Clamp
    const clamped = Math.max(
      (300 / window.innerWidth) * 100,  // min editor
      Math.min(
        100 - ((350 / window.innerWidth) * 100),  // min agent (350px)
        newEditorPercent
      )
    );
    
    // Actualizar sin persistir (esperamos drop)
    setWidths({
      editor: clamped,
      agent: 100 - clamped,
    });
    
    // Cursor feedback
    document.body.style.cursor = 'col-resize';
  }, DEBOUNCE_DELAY);
  
  const handleMouseUp = () => {
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
    
    // Persistir al soltar
    savePersistentState('panel-widths', widths);
    
    // Reset cursor
    document.body.style.cursor = 'default';
    
    // Screen reader
    announceToScreenReader(
      `Panel resized. Editor: ${widths.editor.toFixed(0)}%, Agent: ${widths.agent.toFixed(0)}%`
    );
  };
  
  document.addEventListener('mousemove', handleMouseMove);
  document.addEventListener('mouseup', handleMouseUp);
};
```

---

### 4.4 Drag del FAB (Movimento Fluido)

```typescript
const handleFABMouseDown = (e: MouseEvent) => {
  if (!isExpanded && e.button === 0) {
    e.preventDefault();
    
    const startX = e.clientX - position.x;
    const startY = e.clientY - position.y;
    const fabSize = 48;
    
    const handleMouseMove = (e: MouseEvent) => {
      let newX = e.clientX - startX;
      let newY = e.clientY - startY;
      
      // Clamp a viewport (10px offset mínimo)
      newX = Math.max(10, Math.min(window.innerWidth - fabSize - 10, newX));
      newY = Math.max(10, Math.min(window.innerHeight - fabSize - 10, newY));
      
      // Update position sin debounce (smooth en tiempo real)
      setPosition({ x: newX, y: newY });
      
      // Cursor
      document.body.style.cursor = 'grabbing';
    };
    
    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      
      // Magnetic snap a esquinas
      const snappedPos = snapToCorner(position, window.innerWidth, window.innerHeight);
      setPosition(snappedPos);
      
      // Persistir
      savePersistentState('fab-position', snappedPos);
      
      // Reset cursor
      document.body.style.cursor = 'default';
    };
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }
};

const snapToCorner = (pos: Position, vw: number, vh: number): Position => {
  const fabSize = 48;
  const offset = 20;
  const snapDistance = 100;
  
  const corners = [
    { x: offset, y: offset, name: 'top-left' },
    { x: vw - fabSize - offset, y: offset, name: 'top-right' },
    { x: offset, y: vh - fabSize - offset, name: 'bottom-left' },
    { x: vw - fabSize - offset, y: vh - fabSize - offset, name: 'bottom-right' },
  ];
  
  // Encontrar corner más cercano
  const nearest = corners.reduce((prev, curr) => {
    const currDist = Math.hypot(pos.x - curr.x, pos.y - curr.y);
    const prevDist = Math.hypot(pos.x - prev.x, pos.y - prev.y);
    return currDist < prevDist ? curr : prev;
  });
  
  // Si está a menos de snapDistance, snap
  if (Math.hypot(pos.x - nearest.x, pos.y - nearest.y) < snapDistance) {
    return { x: nearest.x, y: nearest.y };
  }
  
  return pos;
};
```

---

### 4.5 ESC Key para Colapsar

```typescript
useEffect(() => {
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && isExpanded) {
      handleCollapseButtonClick();
    }
  };
  
  window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
}, [isExpanded]);
```

---

### 4.6 Window Resize Listener (Throttle)

```typescript
const RESIZE_THROTTLE_DELAY = 250;

useEffect(() => {
  let timeoutId: NodeJS.Timeout;
  
  const handleWindowResize = throttle(() => {
    const newWidth = window.innerWidth;
    const newBreakpoint = getBreakpoint(newWidth);
    
    // Si cambió breakpoint
    if (newBreakpoint !== breakpoint) {
      setBreakpoint(newBreakpoint);
      
      // En mobile, forzar collapse si estava expandido
      if (newBreakpoint === 'mobile' && isExpanded) {
        setIsExpanded(false);
        announceToScreenReader('Breakpoint changed, panel collapsed for mobile');
      }
      
      // Validar posición del FAB (si sale del viewport)
      if (
        position.x > newWidth - 48 ||
        position.y > window.innerHeight - 48
      ) {
        const validPos = {
          x: Math.min(position.x, newWidth - 68),
          y: Math.min(position.y, window.innerHeight - 68),
        };
        setPosition(validPos);
      }
    }
  }, RESIZE_THROTTLE_DELAY);
  
  window.addEventListener('resize', handleWindowResize);
  return () => window.removeEventListener('resize', handleWindowResize);
}, [breakpoint, isExpanded, position]);
```

---

### 4.7 Keyboard Navigation

```typescript
// Tab/Shift+Tab para navegar entre elementos
// Arrow keys para ajustar resize handle
// Enter para confirmar

const handleResizeHandleKeyDown = (e: KeyboardEvent) => {
  const STEP = 2;  // % por arrow key
  
  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    // Reducir ancho del agente (aumentar editor)
    setWidths({
      editor: Math.min(100 - 350 / window.innerWidth * 100, widths.editor + STEP),
      agent: widths.agent - STEP,
    });
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    // Aumentar ancho del agente (reducir editor)
    setWidths({
      editor: Math.max(300 / window.innerWidth * 100, widths.editor - STEP),
      agent: widths.agent + STEP,
    });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    // Confirmar y persistir
    savePersistentState('panel-widths', widths);
  }
};
```

---

## 5. Layout & Styling

### 5.1 CSS Grid / Flexbox

```css
/* Contenedor principal */
.ide-container {
  display: grid;
  grid-template-columns: 1fr;
  grid-template-rows: 1fr;
  width: 100%;
  height: 100vh;
  gap: 0;
  overflow: hidden;
}

/* Cuando panel expandido (desktop/tablet) */
.ide-container[data-panel-expanded="true"] {
  grid-template-columns: var(--editor-width) var(--agent-width);
  gap: 0;
}

/* Editor */
.editor-area {
  grid-column: 1;
  grid-row: 1;
  overflow: auto;
  background: var(--color-editor-bg);
  position: relative;
  z-index: 1;
}

/* Cuando panel overlay (mobile) */
.editor-area[data-panel-mode="overlay"] {
  position: relative;
}

.editor-area[data-panel-mode="overlay"]::after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.4);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--transition-duration) var(--transition-timing);
  z-index: 100;
}

.editor-area[data-panel-overlay-active="true"]::after {
  opacity: 1;
  pointer-events: auto;
}

/* Panel flotante */
.floating-agent-panel {
  --fab-size: 48px;
  --fab-offset: 20px;
  --transition-duration: 300ms;
  --transition-timing: ease-in-out;
  
  position: relative;
  overflow: hidden;
}

/* FAB (colapsado) */
.floating-agent-panel[data-expanded="false"] {
  position: fixed;
  width: var(--fab-size);
  height: var(--fab-size);
  bottom: var(--fab-y, var(--fab-offset));
  right: var(--fab-x, var(--fab-offset));
  z-index: 999;
  border-radius: 50%;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  background: var(--color-fab-bg);
  cursor: grab;
  transition: all var(--transition-duration) var(--transition-timing);
}

.floating-agent-panel[data-expanded="false"]:hover {
  transform: scale(1.1);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.25);
}

.floating-agent-panel[data-expanded="false"]:active {
  transform: scale(0.95);
}

/* Panel expandido (desktop/tablet) */
.floating-agent-panel[data-expanded="true"][data-mode="split"] {
  grid-column: 2;
  grid-row: 1;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  border-left: 1px solid var(--color-border);
  background: var(--color-panel-bg);
  z-index: 10;
  overflow: hidden;
}

/* Panel overlay (mobile) */
.floating-agent-panel[data-expanded="true"][data-mode="overlay"] {
  position: fixed;
  top: 0;
  right: 0;
  width: 80%;
  max-width: 400px;
  height: 60%;
  max-height: 70vh;
  bottom: auto;
  left: auto;
  z-index: 1001;
  border-radius: 8px 0 0 8px;
  box-shadow: -4px 0 16px rgba(0, 0, 0, 0.15);
  animation: slideInRight var(--transition-duration) var(--transition-timing);
}

@keyframes slideInRight {
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}

/* Panel header */
.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-panel-header-bg);
  flex-shrink: 0;
  user-select: none;
}

.panel-header h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.panel-header-close {
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-secondary);
  transition: color 200ms ease;
  border-radius: 4px;
  min-width: 32px;
  min-height: 32px;
}

.panel-header-close:hover {
  background: var(--color-hover-bg);
  color: var(--color-text-primary);
}

.panel-header-close:focus {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

/* Resize handle */
.resize-handle {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
  cursor: col-resize;
  background: var(--color-resize-handle);
  transition: background 200ms ease;
  user-select: none;
  z-index: 50;
}

.resize-handle:hover {
  background: var(--color-resize-handle-hover);
  width: 8px;
  left: -2px;
}

.resize-handle:focus {
  outline: 2px solid var(--color-focus);
  outline-offset: -2px;
}

/* Panel content */
.panel-content {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 16px;
  background: var(--color-panel-bg);
  scrollbar-width: thin;
  scrollbar-color: var(--color-scrollbar) transparent;
}

.panel-content::-webkit-scrollbar {
  width: 8px;
}

.panel-content::-webkit-scrollbar-track {
  background: transparent;
}

.panel-content::-webkit-scrollbar-thumb {
  background: var(--color-scrollbar);
  border-radius: 4px;
}

.panel-content::-webkit-scrollbar-thumb:hover {
  background: var(--color-scrollbar-hover);
}

/* Reduced motion */
@media (prefers-reduced-motion: reduce) {
  .floating-agent-panel,
  .panel-header,
  .panel-content {
    transition: none;
  }
  
  @keyframes slideInRight {
    from { transform: none; opacity: 0; }
    to { transform: none; opacity: 1; }
  }
}
```

---

### 5.2 CSS Variables (Theming)

```css
:root {
  /* Layout */
  --editor-width: 50%;
  --agent-width: 50%;
  
  /* Colors - Light theme */
  --color-editor-bg: #ffffff;
  --color-panel-bg: #f5f5f5;
  --color-panel-header-bg: #fafafa;
  --color-border: #e0e0e0;
  --color-text-primary: #212121;
  --color-text-secondary: #666666;
  --color-hover-bg: #eeeeee;
  --color-focus: #0066cc;
  --color-fab-bg: #0066cc;
  --color-fab-text: #ffffff;
  --color-resize-handle: #c0c0c0;
  --color-resize-handle-hover: #0066cc;
  --color-scrollbar: #c0c0c0;
  --color-scrollbar-hover: #999999;
  
  /* Transitions */
  --transition-duration: 300ms;
  --transition-timing: ease-in-out;
}

/* Dark theme */
@media (prefers-color-scheme: dark) {
  :root {
    --color-editor-bg: #1e1e1e;
    --color-panel-bg: #252525;
    --color-panel-header-bg: #2d2d2d;
    --color-border: #3d3d3d;
    --color-text-primary: #e0e0e0;
    --color-text-secondary: #999999;
    --color-hover-bg: #3d3d3d;
    --color-focus: #4da6ff;
    --color-fab-bg: #0066cc;
    --color-fab-text: #ffffff;
    --color-resize-handle: #4d4d4d;
    --color-resize-handle-hover: #4da6ff;
    --color-scrollbar: #4d4d4d;
    --color-scrollbar-hover: #666666;
  }
}

/* Mobile breakpoint */
@media (max-width: 599px) {
  :root {
    --editor-width: 100%;
    --agent-width: 0%;
  }
}

/* Tablet breakpoint */
@media (min-width: 600px) and (max-width: 1199px) {
  :root {
    --editor-width: 60%;
    --agent-width: 40%;
  }
}

/* Desktop breakpoint */
@media (min-width: 1200px) {
  :root {
    --editor-width: 50%;
    --agent-width: 50%;
  }
}

/* Landscape mode with small height */
@media (max-height: 400px) {
  .floating-agent-panel[data-expanded="true"][data-mode="overlay"] {
    height: 50%;
  }
}
```

---

## 6. A11y Implementation

### 6.1 ARIA Labels y Roles

```typescript
// FAB
<button
  className="fab"
  role="button"
  aria-label="Expandir panel del agente Rust"
  aria-expanded={isExpanded}
  onClick={handleFABClick}
>
  {/* Icon */}
</button>

// Panel Header
<header
  className="panel-header"
  data-panel-header
  role="banner"
  aria-label="Panel del Agente Rust"
>
  <h2>Agente Rust</h2>
  <button
    aria-label="Colapsar panel"
    onClick={handleCollapseButtonClick}
  >
    {/* X icon */}
  </button>
</header>

// Resize handle
<div
  className="resize-handle"
  role="separator"
  aria-orientation="horizontal"
  aria-label="Redimensionar panel. Arrastra o usa teclas de flecha"
  tabIndex={0}
  onKeyDown={handleResizeHandleKeyDown}
/>

// Editor area
<div
  className="editor-area"
  role="main"
  aria-label="Editor de código"
/>

// Panel content
<div
  className="panel-content"
  role="region"
  aria-label="Contenido del agente"
/>
```

---

### 6.2 Focus Management

```typescript
// Cuando expande, focus en panel header
const handleFABClick = () => {
  // ...
  setTimeout(() => {
    const header = document.querySelector('[data-panel-header]');
    if (header instanceof HTMLElement) {
      header.focus();
    }
  }, 300);
};

// Cuando colapsa, focus en FAB
const handleCollapseButtonClick = () => {
  // ...
  setTimeout(() => {
    const fab = document.querySelector('[data-fab]');
    if (fab instanceof HTMLElement) {
      fab.focus();
    }
  }, 300);
};

// Trap focus en mobile overlay (opcional pero recomendado)
const handleKeyDown = (e: KeyboardEvent) => {
  if (breakpoint === 'mobile' && isExpanded && e.key === 'Tab') {
    const focusableElements = document.querySelectorAll(
      'button, [href], input, [tabindex]:not([tabindex="-1"])'
    );
    const firstElement = focusableElements[0] as HTMLElement;
    const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;
    
    if (e.shiftKey && document.activeElement === firstElement) {
      e.preventDefault();
      lastElement.focus();
    } else if (!e.shiftKey && document.activeElement === lastElement) {
      e.preventDefault();
      firstElement.focus();
    }
  }
};
```

---

### 6.3 Screen Reader Announcements

```typescript
// Utility para anunciar a screen readers
const announceToScreenReader = (message: string, role: 'polite' | 'assertive' = 'polite') => {
  const announcement = document.createElement('div');
  announcement.setAttribute('role', 'status');
  announcement.setAttribute('aria-live', role);
  announcement.setAttribute('aria-atomic', 'true');
  announcement.textContent = message;
  announcement.style.position = 'absolute';
  announcement.style.left = '-9999px';
  announcement.style.visibility = 'hidden';
  
  document.body.appendChild(announcement);
  
  // Remover después de que se lea
  setTimeout(() => {
    announcement.remove();
  }, 1000);
};

// Uso
announceToScreenReader('Agent panel expanded');
announceToScreenReader('Panel resized. Editor: 45%, Agent: 55%');
announceToScreenReader('Breakpoint changed, panel collapsed for mobile');
```

---

## 7. Integration Points

### 7.1 Integración con ByeButAgentConsole

```typescript
// En IDEDashboard
<FloatingAgentPanel
  isExpanded={isExpanded}
  position={position}
  widths={widths}
  breakpoint={breakpoint}
  onCollapse={handleCollapse}
  onResize={handleResize}
  onMove={handleMove}
>
  <ByeButAgentConsole
    // Props existentes sin cambios
    onSendMessage={handleSendMessage}
    onGenerateCode={handleGenerateCode}
    conversationHistory={history}
    isLoading={isLoading}
    // Nuevo: callback si el panel debe expandirse
    onRequestExpand={() => {
      if (!isExpanded) setIsExpanded(true);
    }}
  />
</FloatingAgentPanel>
```

---

### 7.2 API Calls No Se Interrumpen

```typescript
// Si el usuario cambia layout mientras hay una API call en curso,
// la request continúa sin interrupción

const handleAPICall = async () => {
  try {
    setIsLoading(true);
    
    // API call es independiente de estado del panel
    const response = await agentAPI.sendMessage(userInput);
    
    // Actualizar estado de agente (no del panel)
    setConversationHistory([...history, response]);
    
    // Panel state no afecta
    // El usuario puede expandir/colapsar mientras se ejecuta
  } catch (error) {
    setError(error);
  } finally {
    setIsLoading(false);
  }
};
```

---

### 7.3 Terminal Integration

```typescript
// Terminal permanece en su posición dentro del panel
// Si usuario redimensiona panel, terminal se reflow automáticamente

<PanelContent>
  <div className="agent-main">
    {/* Agent UI */}
  </div>
  <Terminal
    // Terminal tiene overflow: auto, flex: 1
    // Se adapta al tamaño del contenedor
    height="auto"
    className="agent-terminal"
  />
</PanelContent>

// CSS para terminal
.agent-terminal {
  flex: 1;
  overflow-y: auto;
  border-top: 1px solid var(--color-border);
  background: var(--color-terminal-bg);
}
```

---

## 8. Responsive Breakpoints Detail

### 8.1 Mobile (<600px)

```
Layout: Stacked
- FAB visible: 48x48px, bottom-right
- Editor: 100% width, clickable
- When expanded: overlay mode
  - Panel width: 80% max
  - Panel height: 60% max
  - Panel right-aligned
  - Dark overlay en editor
  - Click outside = collapse

Keyboard shortcuts:
- ESC: collapse
- Tab: navigate in panel (focus trap)

No resize handle en mobile
No split mode
```

---

### 8.2 Tablet (600px - 1199px)

```
Layout: Split 40/60
- Editor: 60% width
- Agent: 40% width
- Resize handle: visible
- FAB: hidden

Puede expandirse/colapsarse
Puede redimensionarse

At < 600px height:
- Panel altura: 50% en vez de 100%
```

---

### 8.3 Desktop (>1200px)

```
Layout: Split 50/50 (default)
- Editor: 50% width
- Agent: 50% width
- Resize handle: visible
- FAB: hidden (pero FAB position guardado para si user redimensiona)

Totalmente configurable
Usuario puede ajustar a 30/70, 20/80, etc.

At < 400px height:
- Panel altura: 50% en vez de 100%
```

---

## 9. Performance Considerations

### 9.1 Debounce para Resize

```typescript
// Evitar re-renders excesivos durante drag
const debounce = <T extends (...args: any[]) => any>(
  fn: T,
  delay: number
): T => {
  let timeoutId: NodeJS.Timeout;
  return ((...args: any[]) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  }) as T;
};

// Uso: 16ms = ~60fps
const handleResizeDrag = debounce((e: MouseEvent) => {
  updateWidths(e.clientX);
}, 16);
```

---

### 9.2 Throttle para Window Resize

```typescript
const throttle = <T extends (...args: any[]) => any>(
  fn: T,
  delay: number
): T => {
  let lastCall = 0;
  return ((...args: any[]) => {
    const now = Date.now();
    if (now - lastCall >= delay) {
      lastCall = now;
      fn(...args);
    }
  }) as T;
};

// Uso: 250ms para window resize listener
const handleWindowResize = throttle((e: Event) => {
  const newBreakpoint = getBreakpoint(window.innerWidth);
  if (newBreakpoint !== breakpoint) {
    setBreakpoint(newBreakpoint);
  }
}, 250);
```

---

### 9.3 Memoization de Componentes

```typescript
// Prevenir re-renders innecesarios
const FloatingAgentPanel = React.memo(
  (props: FloatingAgentPanelProps) => {
    // Component logic
  },
  (prevProps, nextProps) => {
    // Custom comparison si es necesario
    return (
      prevProps.isExpanded === nextProps.isExpanded &&
      prevProps.widths === nextProps.widths &&
      prevProps.position === nextProps.position &&
      prevProps.breakpoint === nextProps.breakpoint
    );
  }
);

const EditorArea = React.memo((props: EditorAreaProps) => {
  return (
    <div style={{ width: `${props.widthPercentage}%` }}>
      {/* Editor */}
    </div>
  );
});

const PanelHeader = React.memo((props: PanelHeaderProps) => {
  return (
    <header className="panel-header">
      {/* Header */}
    </header>
  );
});
```

---

### 9.4 Lazy Load del Agente (Opcional)

```typescript
// Si el agente es componente pesado, considerar lazy load
const ByeButAgentConsole = lazy(() =>
  import('./ByeButAgentConsole').then(m => ({
    default: m.ByeButAgentConsole
  }))
);

// En FloatingAgentPanel
{isExpanded && (
  <Suspense fallback={<div>Loading agent...</div>}>
    <ByeButAgentConsole {...props} />
  </Suspense>
)}
```

---

## 10. Testing Strategy

### 10.1 Unit Tests para Hooks

```typescript
// useFloatingPanel hook
describe('useFloatingPanel', () => {
  it('should initialize with defaults', () => {
    const { result } = renderHook(() => useFloatingPanel());
    expect(result.current.isExpanded).toBe(false);
    expect(result.current.widths).toEqual({ editor: 50, agent: 50 });
  });
  
  it('should expand panel', () => {
    const { result } = renderHook(() => useFloatingPanel());
    act(() => result.current.actions.expandPanel());
    expect(result.current.isExpanded).toBe(true);
  });
  
  it('should collapse panel', () => {
    const { result } = renderHook(() => useFloatingPanel(), {
      initialProps: { isExpanded: true }
    });
    act(() => result.current.actions.collapsePanel());
    expect(result.current.isExpanded).toBe(false);
  });
});

// usePanelPersistence hook
describe('usePanelPersistence', () => {
  it('should save to localStorage', () => {
    const { result } = renderHook(() => usePanelPersistence());
    act(() => result.current.save('test-key', { value: 'test' }));
    expect(localStorage.getItem('byebut-ide-test-key')).toBe(
      JSON.stringify({ value: 'test' })
    );
  });
  
  it('should load from localStorage', () => {
    localStorage.setItem('byebut-ide-test-key', JSON.stringify({ value: 'test' }));
    const { result } = renderHook(() => usePanelPersistence());
    const value = result.current.load('test-key', {});
    expect(value).toEqual({ value: 'test' });
  });
  
  it('should handle corrupted JSON gracefully', () => {
    localStorage.setItem('byebut-ide-test-key', 'invalid json');
    const { result } = renderHook(() => usePanelPersistence());
    const value = result.current.load('test-key', { default: true });
    expect(value).toEqual({ default: true });
  });
});
```

---

### 10.2 Integration Tests para Componentes

```typescript
// FloatingAgentPanel component
describe('FloatingAgentPanel', () => {
  it('should render FAB when collapsed', () => {
    const { getByRole } = render(
      <FloatingAgentPanel isExpanded={false} {...defaultProps} />
    );
    expect(getByRole('button')).toBeInTheDocument();
  });
  
  it('should render panel when expanded', () => {
    const { getByRole } = render(
      <FloatingAgentPanel isExpanded={true} {...defaultProps} />
    );
    expect(getByRole('banner')).toBeInTheDocument();
  });
  
  it('should call onCollapse when close button clicked', () => {
    const onCollapse = jest.fn();
    const { getByLabelText } = render(
      <FloatingAgentPanel isExpanded={true} onCollapse={onCollapse} {...defaultProps} />
    );
    fireEvent.click(getByLabelText('Colapsar panel'));
    expect(onCollapse).toHaveBeenCalled();
  });
  
  it('should apply correct CSS classes for breakpoints', () => {
    const { container } = render(
      <FloatingAgentPanel breakpoint="mobile" isExpanded={true} {...defaultProps} />
    );
    expect(container.querySelector('[data-mode="overlay"]')).toBeInTheDocument();
  });
});
```

---

### 10.3 E2E Tests

```typescript
// E2E tests usando Cypress/Playwright
describe('Dashboard IDE with Floating Panels - E2E', () => {
  it('should collapse/expand panel workflow', () => {
    cy.visit('/dashboard');
    
    // Initial state: collapsed
    cy.get('[data-fab]').should('be.visible');
    cy.get('[data-panel-header]').should('not.exist');
    
    // Click FAB to expand
    cy.get('[data-fab]').click();
    cy.get('[data-panel-header]').should('be.visible');
    
    // Click collapse button
    cy.get('[aria-label="Colapsar panel"]').click();
    cy.get('[data-fab]').should('be.visible');
  });
  
  it('should persist state in localStorage', () => {
    cy.visit('/dashboard');
    
    // Expand panel
    cy.get('[data-fab]').click();
    
    // Verify localStorage
    cy.window().then((win) => {
      const state = JSON.parse(
        win.localStorage.getItem('byebut-ide-agent-panel-state')
      );
      expect(state.isExpanded).toBe(true);
    });
    
    // Reload page
    cy.reload();
    
    // Panel should still be expanded
    cy.get('[data-panel-header]').should('be.visible');
  });
  
  it('should resize panel with drag', () => {
    cy.visit('/dashboard');
    cy.viewport(1400, 900);  // Desktop viewport
    
    // Expand panel
    cy.get('[data-fab]').click();
    
    // Get initial widths
    cy.get('.editor-area').should('have.css', 'width', '700px');  // 50%
    
    // Drag resize handle
    cy.get('.resize-handle').trigger('mousedown', { button: 0 });
    cy.get('body').trigger('mousemove', { clientX: 800 });
    cy.get('body').trigger('mouseup');
    
    // Verify new widths
    cy.get('.editor-area').should('have.css', 'width', '800px');  // ~57%
  });
  
  it('should handle mobile breakpoint correctly', () => {
    cy.visit('/dashboard');
    cy.viewport(480, 800);  // Mobile viewport
    
    // FAB should be visible
    cy.get('[data-fab]').should('be.visible');
    
    // Click FAB to expand
    cy.get('[data-fab]').click();
    
    // Panel should be overlay, not split
    cy.get('[data-mode="overlay"]').should('be.visible');
    cy.get('.resize-handle').should('not.exist');
    
    // Click outside to collapse
    cy.get('.editor-area').click();
    cy.get('[data-mode="overlay"]').should('not.exist');
  });
  
  it('should support keyboard navigation', () => {
    cy.visit('/dashboard');
    
    // Tab to FAB and press Enter
    cy.get('body').type('{tab}');
    cy.focused().should('have.attr', 'data-fab');
    cy.focused().type('{enter}');
    
    // Panel should expand
    cy.get('[data-panel-header]').should('be.visible');
    
    // Press ESC to collapse
    cy.get('body').type('{esc}');
    cy.get('[data-fab]').should('be.visible');
  });
});
```

---

### 10.4 Responsive Tests

```typescript
// Testear diferentes viewports
describe('Responsive Layout', () => {
  const viewports = [
    { width: 400, height: 800, name: 'mobile' },
    { width: 768, height: 1024, name: 'tablet' },
    { width: 1440, height: 900, name: 'desktop' },
  ];
  
  viewports.forEach(({ width, height, name }) => {
    it(`should render correctly on ${name} (${width}x${height})`, () => {
      cy.viewport(width, height);
      cy.visit('/dashboard');
      
      // Expand panel
      cy.get('[data-fab]').click();
      
      // Screenshot for visual regression
      cy.screenshot(`floating-panel-expanded-${name}`);
      
      // Verify layout is correct for breakpoint
      if (name === 'mobile') {
        cy.get('[data-mode="overlay"]').should('be.visible');
      } else {
        cy.get('[data-mode="split"]').should('be.visible');
      }
    });
  });
});
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Editor Full-Width When Panel Collapsed

*For any* viewport size, when the panel is in collapsed state, the editor area SHALL occupy 100% of the available width.

**Validates: Requirement 1.4**

### Property 2: Default Split Layout is 50/50 on Desktop

*For any* desktop viewport width (> 1200px), when the panel is expanded and user has not customized widths, the default layout SHALL be exactly 50% editor and 50% agent panel.

**Validates: Requirements 2.2, 2.4, 2.5**

### Property 3: Responsive Breakpoint-Triggered Layout Changes

*For any* viewport width, the layout SHALL adapt to the correct breakpoint classification (mobile < 600px → overlay mode, tablet 600-1200px → 40/60 split, desktop > 1200px → 50/50 split) and apply corresponding styling and behavior rules.

**Validates: Requirements 6.1, 6.2, 6.3, 6.5**

### Property 4: Width Constraints Enforcement

*For any* resize operation where user attempts to adjust panel widths, the system SHALL ensure editor width ≥ 300px and agent panel width ≥ 350px, and SHALL prevent total width from exceeding viewport width.

**Validates: Requirement 3.3, 3.4, 3.5**

### Property 5: Width Persistence Round-Trip

*For any* resize operation, when user completes drag and releases, the new widths (editor%, agent%) SHALL be saved to localStorage under key `byebut-ide-panel-widths`, and when user reopens dashboard, widths SHALL be restored to exactly the same values.

**Validates: Requirements 3.6, 4.2, 12.4**

### Property 6: FAB Position Bounds and Snap

*For any* FAB drag operation and position after drop, the final position SHALL maintain at least 10px offset from all viewport edges, and SHALL snap to nearest corner if within snap distance threshold.

**Validates: Requirements 5.3, 5.4, 5.6**

### Property 7: Panel State Persistence Round-Trip

*For any* expand or collapse action, the isExpanded state SHALL be saved to localStorage under key `byebut-ide-agent-panel-state`, and when user reopens dashboard, the panel SHALL restore to exactly the same expanded/collapsed state.

**Validates: Requirements 4.1, 4.5, 12.2**

### Property 8: Resize Debouncing During Drag

*For any* continuous drag operation on the resize handle, the widths SHALL update smoothly without abrupt layout shifts or render thrashing.

**Validates: Requirement 3.1**

### Property 9: Mobile Forced Collapse on Breakpoint Change

*For any* viewport width change from desktop/tablet to mobile (< 600px), if panel was in expanded state, the system SHALL automatically collapse the panel to avoid layout overflow.

**Validates: Requirements 6.6, 10.1**

### Property 10: Mobile Overlay Mode Dimensions

*For any* expanded panel state on mobile viewport (< 600px width), the panel SHALL render as overlay with width ≤ 80% and height ≤ 60% of viewport (or 50% if height < 500px).

**Validates: Requirements 10.2, 10.7**

### Property 11: ESC Key Collapse Universal

*For any* expanded panel state, pressing ESC key SHALL collapse the panel to FAB state.

**Validates: Requirement 9.3**

### Property 12: ESC Key Idempotent on Collapsed

*For any* collapsed panel state, pressing ESC key SHALL be a no-op (not throw error, not collapse further, not affect any state).

**Validates: Requirement 9.6**

### Property 13: Keyboard Input Handling for Resize

*For any* arrow key press while resize handle has focus, pressing Arrow Left SHALL increase editor width (decrease agent width) and Arrow Right SHALL decrease editor width (increase agent width), with same minimum constraints as mouse drag.

**Validates: Requirement 8.5**

### Property 14: Focus Management After Expand

*For any* FAB click that expands panel, immediately after animation completes (≈300ms), the keyboard focus SHALL be moved to the panel header element.

**Validates: Requirement 8.3**

### Property 15: Focus Management After Collapse

*For any* collapse button click or ESC keypress that collapses panel, immediately after animation completes, the keyboard focus SHALL be moved to the FAB button.

**Validates: Requirement 8.2**

### Property 16: Reduce Motion Respected

*For any* system configuration with `prefers-reduced-motion: reduce` media query active, all CSS transitions and animations SHALL have 0ms duration, producing instant state changes without animated effects.

**Validates: Requirement 7.8**

### Property 17: Tablet Split Widths

*For any* tablet viewport width (600px ≤ width ≤ 1199px), when panel is expanded, the default layout SHALL be 60% editor width and 40% agent panel width.

**Validates: Requirement 6.2**

### Property 18: Small Height Adjustment

*For any* viewport height < 400px, the agent panel (in expanded split mode) SHALL use height of 50% or less of viewport, rather than full 100% height.

**Validates: Requirements 6.4, 10.7**

### Property 19: Panel Content Interaction Preserved

*For any* interactive elements (inputs, buttons, links) within the agent panel, interaction handlers SHALL execute correctly regardless of panel size or scroll state.

**Validates: Requirement 13.1**

### Property 20: Agent Content Internal Scroll

*For any* agent panel content that exceeds panel height, the content SHALL be scrollable within the panel (overflow-y: auto) without affecting editor area layout or scroll state.

**Validates: Requirement 13.3**

### Property 21: Resize Does Not Lose Agent State

*For any* resize operation on panel, the internal state of ByeButAgentConsole (conversation history, form inputs, scroll position) SHALL remain unchanged.

**Validates: Requirement 13.4**

### Property 22: localStorage Corruption Graceful Fallback

*For any* corrupted, malformed, or missing localStorage data for panel state/widths/position, the system SHALL gracefully load defaults (collapsed state, bottom-right FAB position, 50/50 widths) without throwing errors and without user-visible disruption.

**Validates: Requirements 4.6, 12.5, 12.6**

### Property 23: Hover States Function Correctly

*For any* interactive element in the agent panel, CSS hover states (color change, background highlight, etc.) SHALL display correctly when user hovers, regardless of panel size or position.

**Validates: Requirement 13.6**

### Property 24: Editor Changes Don't Collapse Panel

*For any* change in editor content (file switch, text edit, etc.), the panel expanded/collapsed state SHALL remain unchanged — no automatic collapse triggered by editor changes.

**Validates: Requirement 11.3**

### Property 25: Agent Response Doesn't Collapse Panel

*For any* new response or message from agent (code generation, text completion, etc.), the panel SHALL remain in its current expanded/collapsed state — panel state is independent of agent content changes.

**Validates: Requirement 11.4**

### Property 26: Editor Minimum Width Preserved

*For any* expand action or resize to maximum agent width, the editor area SHALL remain at minimum 300px width, making it always usable even when agent panel is widest.

**Validates: Requirement 11.6**

### Property 27: Mobile FAB Always Visible

*For any* mobile viewport state (< 600px width), the FAB button SHALL remain visible above all other elements (z-index > 1000), including any overlay panels.

**Validates: Requirement 10.4**

### Property 28: Mobile Overlay Editor Darkening

*For any* mobile expanded panel state (overlay), the editor area SHALL display a semi-transparent dark overlay (≈0.4 opacity) to indicate the area is blocked/inaccessible.

**Validates: Requirement 10.3**

### Property 29: Button Focus Visibility

*For any* button element in the panel or FAB, when focused (either via keyboard Tab or programmatic focus), the element SHALL display a visible focus outline (≥ 2px, WCAG AA color contrast compliant).

**Validates: Requirement 8.8**

---

## Testing Strategy

### Dual Testing Approach

1. **Unit Tests** (hooks, utilities)
   - `useFloatingPanel`: state management, actions
   - `usePanelPersistence`: load, save, error handling
   - `getBreakpoint()`: viewport → breakpoint mapping
   - `snapToCorner()`: position snapping logic
   - `validateSchema()`: localStorage data validation

2. **Integration Tests** (components)
   - `FloatingAgentPanel`: render states, interactions, props
   - `IDEDashboard`: layout changes, event propagation
   - `FloatingPanelProvider`: context provisioning
   - Resizing workflow: drag → update → persist
   - Mobile overlay: expand → click outside → collapse

3. **E2E Tests** (full user flows)
   - Collapse/expand workflow
   - Resize panel drag interaction
   - Breakpoint responsive adaptation
   - Keyboard navigation (Tab, Arrow, Enter, ESC)
   - localStorage persistence across page reload
   - Mobile overlay click-outside collapse

4. **Responsive Tests** (multiple viewports)
   - Mobile: 320px, 480px
   - Tablet: 600px, 768px
   - Desktop: 1024px, 1440px, 1920px
   - Landscape orientations
   - Small height scenarios (<400px)

5. **A11y Tests**
   - ARIA labels present and accurate
   - Keyboard navigation complete
   - Focus management correct
   - Screen reader announcements
   - Color contrast compliance (WCAG AA)

6. **Performance Tests**
   - Resize debounce effectiveness (16ms)
   - Window resize throttle effectiveness (250ms)
   - Component memoization preventing unnecessary re-renders
   - localStorage operations < 10ms
   - Layout shifts < 3 (CLS metric)

---

## Summary

Este diseño técnico proporciona una arquitectura completa para transformar el panel del Agente Rust en un sistema flotante adaptativo, totalmente responsivo, accesible y performante. La implementación es modular, con separación clara entre state management, UI components, y persistence layer. Todos los requisitos son adresados con soluciones específicas, y la estrategia de testing garantiza correctitud en todas las plataformas y condiciones.

