/**
 * FloatingPanel Constants & Configuration
 * 
 * Magic numbers, thresholds, and configuration values for the floating panel system.
 * Centralized to enable easy tuning and prevent hardcoded values.
 */

import type { BreakpointConfig, DimensionConstraints, FABPosition } from './types';

/**
 * Responsive breakpoints (pixels)
 * - Mobile: < 600px (force collapsed, overlay mode)
 * - Tablet: 600-1199px (can expand, split mode 60/40)
 * - Desktop: >= 1200px (can expand, split mode 50/50)
 */
export const BREAKPOINTS: BreakpointConfig = {
  mobile: 600,      // < 600px
  tablet: 1200,     // 600-1199px, default 60/40 split
  desktop: 1200,    // >= 1200px, default 50/50 split
};

/**
 * Dimension constraints for resizing
 */
export const DIMENSION_CONSTRAINTS: DimensionConstraints = {
  minEditorWidth: 300,      // Don't squeeze editor < 300px
  minPanelWidth: 350,       // Keep agent panel readable >= 350px
  maxEditorWidth: Infinity, // No upper limit for editor
  maxPanelWidth: Infinity,  // No upper limit for agent
  minPanelHeight: 300,      // Mobile overlay min height
  maxPanelHeight: Infinity, // Mobile overlay max height
};

/**
 * FAB dimensions and offset
 */
export const FAB_CONFIG = {
  size: 48,              // 48x48px
  offset: 20,            // 20px from viewport edge
  dragThreshold: 5,      // px, minimum movement to trigger drag
  snapToCornerRadius: 100, // px, snap if within 100px of corner
};

/**
 * Animation timings
 */
export const ANIMATION_CONFIG = {
  expandCollapseDuration: 300,    // ms, expand/collapse transition
  resizeDebounce: 16,             // ms, 60fps target (1000/60)
  windowResizeThrottle: 250,      // ms, throttle window resize listener
  localStorageDebounce: 500,      // ms, debounce persist operations
  focusMoveDelay: 300,            // ms, delay before moving focus (after animation)
};

/**
 * Default panel dimensions
 */
export const DEFAULT_DIMENSIONS = {
  // Desktop: 50/50 split
  desktopEditorWidth: 0.5,        // 50% (calculated at runtime)
  desktopPanelWidth: 0.5,         // 50% (calculated at runtime)
  
  // Tablet: 60/40 split
  tabletEditorWidth: 0.6,         // 60%
  tabletPanelWidth: 0.4,          // 40%
  
  // Mobile: overlay mode (fixed widths, not percentages)
  mobileOverlayWidth: 0.8,        // 80% of viewport
  mobileOverlayHeight: 0.6,       // 60% of viewport (portrait)
  mobileLandscapeHeight: 0.5,     // 50% of viewport (landscape)
};

/**
 * localStorage keys and max sizes
 */
export const STORAGE_CONFIG = {
  maxKeySize: 5120,               // bytes, 5KB per key
  preferredFABClearOrder: [       // clear in this order if quota exceeded
    'byebut-ide-fab-position',
    'byebut-ide-panel-widths',
    'byebut-ide-agent-panel-state',
  ],
};

/**
 * Accessibility settings
 */
export const A11Y_CONFIG = {
  focusOutlineWidth: 2,           // px, visible focus outline
  focusOutlineColor: '#0066cc',   // hex, high contrast focus color
  minColorContrast: 4.5,          // WCAG AA standard
  screenReaderAnnouncementDelay: 100, // ms, wait before announcing
};

/**
 * Default FAB position (bottom-right)
 */
export const DEFAULT_FAB_POSITION: FABPosition = 'bottom-right';

/**
 * CSS variable names for theming
 */
export const CSS_VARIABLES = {
  // Light theme
  light: {
    editorBg: '#ffffff',
    panelBg: '#f5f5f5',
    panelHeaderBg: '#fafafa',
    border: '#e0e0e0',
    textPrimary: '#212121',
    fabBg: '#0066cc',
    fabHover: '#0052a3',
    resizeHandle: '#c0c0c0',
    focusOutline: '#0066cc',
  },
  
  // Dark theme
  dark: {
    editorBg: '#1e1e1e',
    panelBg: '#252525',
    panelHeaderBg: '#2a2a2a',
    border: '#404040',
    textPrimary: '#e0e0e0',
    fabBg: '#0099ff',
    fabHover: '#00ccff',
    resizeHandle: '#505050',
    focusOutline: '#0099ff',
  },
};

/**
 * Debug mode (set to true for verbose logging)
 */
export const DEBUG_MODE = process.env.NODE_ENV === 'development' && false;

/**
 * Utility: Get viewport-aware default dimensions
 */
export function getDefaultDimensions(viewportWidth: number, isLandscape: boolean = false) {
  if (viewportWidth < BREAKPOINTS.mobile) {
    // Mobile
    return {
      editorPercent: 100,
      panelPercent: 0,
      panelHeight: isLandscape 
        ? viewportWidth * DEFAULT_DIMENSIONS.mobileLandscapeHeight
        : viewportWidth * DEFAULT_DIMENSIONS.mobileOverlayHeight,
      overlayWidth: viewportWidth * DEFAULT_DIMENSIONS.mobileOverlayWidth,
    };
  }
  
  if (viewportWidth < BREAKPOINTS.tablet) {
    // Tablet
    return {
      editorPercent: DEFAULT_DIMENSIONS.tabletEditorWidth * 100,
      panelPercent: DEFAULT_DIMENSIONS.tabletPanelWidth * 100,
      panelHeight: 0,
      overlayWidth: 0,
    };
  }
  
  // Desktop
  return {
    editorPercent: DEFAULT_DIMENSIONS.desktopEditorWidth * 100,
    panelPercent: DEFAULT_DIMENSIONS.desktopPanelWidth * 100,
    panelHeight: 0,
    overlayWidth: 0,
  };
}

/**
 * Utility: Detect breakpoint from viewport width
 */
export function getBreakpoint(viewportWidth: number): 'mobile' | 'tablet' | 'desktop' {
  if (viewportWidth < BREAKPOINTS.mobile) return 'mobile';
  if (viewportWidth < BREAKPOINTS.tablet) return 'tablet';
  return 'desktop';
}

/**
 * Utility: Clamp dimension to constraints
 */
export function clampDimension(
  value: number,
  min: number,
  max: number,
): number {
  return Math.max(min, Math.min(value, max));
}

/**
 * Utility: Snap FAB to nearest corner
 */
export function snapFABToCorner(
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
): { x: number; y: number; snapped: boolean } {
  const { offset, snapToCornerRadius: radius } = FAB_CONFIG;
  
  // Calculate distance to each corner
  const corners = [
    { x: offset, y: offset, label: 'top-left' },
    { x: viewportWidth - offset - FAB_CONFIG.size, y: offset, label: 'top-right' },
    { x: offset, y: viewportHeight - offset - FAB_CONFIG.size, label: 'bottom-left' },
    { x: viewportWidth - offset - FAB_CONFIG.size, y: viewportHeight - offset - FAB_CONFIG.size, label: 'bottom-right' },
  ];
  
  let nearest = corners[3]; // Default: bottom-right
  let minDistance = Infinity;
  
  for (const corner of corners) {
    const distance = Math.sqrt((corner.x - x) ** 2 + (corner.y - y) ** 2);
    if (distance < minDistance) {
      minDistance = distance;
      nearest = corner;
    }
  }
  
  return {
    x: nearest.x,
    y: nearest.y,
    snapped: minDistance < radius,
  };
}
