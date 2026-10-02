/**
 * FloatingPanel Types & Interfaces
 * 
 * Complete type definitions for the floating, resizable Agent panel system.
 * Includes state management, dimensions, responsive breakpoints, and event types.
 */

/** Panel expansion state */
export type PanelState = 'collapsed' | 'expanded' | 'transitioning';

/** Responsive display mode */
export type PanelMode = 'overlay' | 'split';

/** Breakpoint size in pixels */
export type Breakpoint = 'mobile' | 'tablet' | 'desktop';

/** FAB position corners */
export type FABPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

/**
 * Main floating panel context state
 */
export interface FloatingPanelState {
  // Expansion
  isExpanded: boolean;
  isTransitioning: boolean;
  
  // Dimensions
  panelWidth: number;     // pixels, agent panel width
  editorWidth: number;    // pixels, editor width (calculated as container - panelWidth)
  panelHeight: number;    // pixels, agent panel height (mobile overlay only)
  
  // Responsive
  breakpoint: Breakpoint;
  mode: PanelMode;        // 'overlay' (mobile) or 'split' (tablet/desktop)
  
  // FAB
  fabX: number;           // pixels from left
  fabY: number;           // pixels from top
  fabPosition: FABPosition;
  
  // Animation
  transitionDuration: number; // ms, default 300ms
  
  // Accessibility
  reducedMotion: boolean; // respects prefers-reduced-motion
}

/**
 * Persisted state (saved to localStorage)
 */
export interface PersistedFloatingPanelState {
  isExpanded: boolean;
  panelWidth: number;
  editorWidth: number;
  panelHeight: number;
  fabX: number;
  fabY: number;
}

/**
 * Dimensions constraint for resizing
 */
export interface DimensionConstraints {
  minEditorWidth: number;   // px, 300
  minPanelWidth: number;    // px, 350
  maxEditorWidth: number;   // px, Infinity
  maxPanelWidth: number;    // px, Infinity
  minPanelHeight: number;   // px, 300
  maxPanelHeight: number;   // px, Infinity
}

/**
 * Resize drag event payload
 */
export interface ResizeDragPayload {
  type: 'resize-start' | 'resize-move' | 'resize-end';
  deltaX?: number;         // pixels moved horizontally
  deltaY?: number;         // pixels moved vertically
  newEditorWidth?: number;
  newPanelWidth?: number;
  newPanelHeight?: number;
  cursorStyle?: string;    // 'col-resize', 'row-resize'
}

/**
 * FAB drag event payload
 */
export interface FABDragPayload {
  type: 'fab-drag-start' | 'fab-drag-move' | 'fab-drag-end';
  deltaX?: number;
  deltaY?: number;
  newX?: number;
  newY?: number;
  snapToCorner?: boolean;  // true if close to corner (within 100px)
}

/**
 * Keyboard event for panel shortcuts
 */
export interface KeyboardShortcut {
  key: string;             // 'Escape', 'ArrowLeft', etc.
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
}

/**
 * Breakpoint configuration
 */
export interface BreakpointConfig {
  mobile: number;          // < 600px
  tablet: number;          // 600-1199px
  desktop: number;         // >= 1200px
}

/**
 * localStorage keys for persistence
 */
export enum LocalStorageKey {
  STATE = 'byebut-ide-agent-panel-state',
  WIDTHS = 'byebut-ide-panel-widths',
  FAB_POSITION = 'byebut-ide-fab-position',
}

/**
 * Context API shape for FloatingPanel
 */
export interface FloatingPanelContextType {
  // State
  state: FloatingPanelState;
  
  // Actions
  expand: () => void;
  collapse: () => void;
  setTransitioning: (isTransitioning: boolean) => void;
  
  // Resize
  setEditorWidth: (width: number) => void;
  setPanelWidth: (width: number) => void;
  setPanelHeight: (height: number) => void;
  
  // FAB
  setFABPosition: (x: number, y: number) => void;
  
  // Breakpoint
  setBreakpoint: (breakpoint: Breakpoint) => void;
  
  // Persistence
  persistState: () => void;
  loadState: () => void;
}

/**
 * Props for FAB component
 */
export interface FABProps {
  isExpanded: boolean;
  onExpand: () => void;
  position: { x: number; y: number };
  onDragStart: (e: React.MouseEvent | React.TouchEvent) => void;
  ariaLabel?: string;
  disabled?: boolean;
}

/**
 * Props for PanelHeader component
 */
export interface PanelHeaderProps {
  onCollapse: () => void;
  ariaLabel?: string;
  title?: string;
}

/**
 * Props for ResizeHandle component
 */
export interface ResizeHandleProps {
  mode: PanelMode;
  onResizeStart: (e: React.MouseEvent | React.TouchEvent) => void;
  ariaLabel?: string;
  disabled?: boolean;
}

/**
 * Props for PanelContent component
 */
export interface PanelContentProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Props for FloatingAgentPanel component (main container)
 */
export interface FloatingAgentPanelProps {
  isExpanded: boolean;
  isTransitioning: boolean;
  panelWidth: number;
  editorWidth: number;
  panelHeight: number;
  breakpoint: Breakpoint;
  mode: PanelMode;
  fabPosition: { x: number; y: number };
  onExpand: () => void;
  onCollapse: () => void;
  onResizeStart: (e: React.MouseEvent | React.TouchEvent) => void;
  onFABDragStart: (e: React.MouseEvent | React.TouchEvent) => void;
  children?: React.ReactNode;
  reducedMotion?: boolean;
}

/**
 * Props for EditorArea component (receives width from context)
 */
export interface EditorAreaProps {
  editorWidth: number;
  children?: React.ReactNode;
  className?: string;
}

/**
 * Snapshot for debugging (optional)
 */
export interface FloatingPanelSnapshot {
  timestamp: string;
  state: FloatingPanelState;
  viewport: {
    width: number;
    height: number;
  };
  persisted: boolean;
  errors: string[];
}

/**
 * Event handler types
 */
export type ExpandHandler = () => void;
export type CollapseHandler = () => void;
export type ResizeHandler = (payload: ResizeDragPayload) => void;
export type FABDragHandler = (payload: FABDragPayload) => void;
export type KeyboardHandler = (shortcut: KeyboardShortcut) => void;
export type WindowResizeHandler = (breakpoint: Breakpoint) => void;
export type PersistenceHandler = (state: PersistedFloatingPanelState) => void;
