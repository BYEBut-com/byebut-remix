/**
 * FloatingPanelManager
 * 
 * Orchestrates floating panel state, responsive logic, and dimension management.
 * Handles breakpoint transitions, dimension clamping, and optional debugging snapshots.
 */

import type {
  FloatingPanelState,
  Breakpoint,
  FloatingPanelSnapshot,
} from './types';
import {
  BREAKPOINTS,
  DIMENSION_CONSTRAINTS,
  DEFAULT_DIMENSIONS,
  getBreakpoint,
  clampDimension,
} from './constants';
import { DEBUG_MODE } from './constants';

/**
 * Manager class for floating panel state orchestration
 */
export class FloatingPanelManager {
  private state: FloatingPanelState;
  private snapshots: FloatingPanelSnapshot[] = [];

  constructor(initialState: FloatingPanelState) {
    this.state = initialState;

    if (DEBUG_MODE) {
      console.log('[FloatingPanelManager] Initialized with state:', this.state);
    }
  }

  /**
   * Get current state
   */
  getState(): FloatingPanelState {
    return { ...this.state };
  }

  /**
   * Update state immutably
   */
  setState(updates: Partial<FloatingPanelState>): FloatingPanelState {
    this.state = { ...this.state, ...updates };

    if (DEBUG_MODE) {
      console.log('[FloatingPanelManager] State updated:', this.state);
    }

    return this.getState();
  }

  /**
   * Handle breakpoint change with responsive adjustments
   */
  handleBreakpointChange(newWidth: number): FloatingPanelState {
    const newBreakpoint = getBreakpoint(newWidth);
    const currentBreakpoint = this.state.breakpoint;

    if (newBreakpoint === currentBreakpoint) {
      return this.getState();
    }

    if (DEBUG_MODE) {
      console.log(
        `[FloatingPanelManager] Breakpoint change: ${currentBreakpoint} → ${newBreakpoint}`,
      );
    }

    const defaults = DEFAULT_DIMENSIONS;
    let updates: Partial<FloatingPanelState> = {
      breakpoint: newBreakpoint,
      mode: newBreakpoint === 'mobile' ? 'overlay' : 'split',
    };

    // Adjust dimensions based on new breakpoint
    if (newBreakpoint === 'mobile') {
      // Mobile: collapse and set overlay dimensions
      updates.isExpanded = false;
      updates.editorWidth = newWidth;
      updates.panelWidth = 0;
      updates.panelHeight = newWidth * defaults.mobileOverlayHeight;
    } else if (newBreakpoint === 'tablet') {
      // Tablet: split 60/40
      updates.editorWidth = newWidth * defaults.tabletEditorWidth;
      updates.panelWidth = newWidth * defaults.tabletPanelWidth;
      updates.panelHeight = 0;
    } else {
      // Desktop: split 50/50
      updates.editorWidth = newWidth * defaults.desktopEditorWidth;
      updates.panelWidth = newWidth * defaults.desktopPanelWidth;
      updates.panelHeight = 0;
    }

    return this.setState(updates);
  }

  /**
   * Clamp dimensions to constraints
   */
  clampDimensions(state: FloatingPanelState, containerWidth: number): FloatingPanelState {
    const {
      minEditorWidth,
      minPanelWidth,
      maxEditorWidth,
      maxPanelWidth,
      minPanelHeight,
      maxPanelHeight,
    } = DIMENSION_CONSTRAINTS;

    const clampedEditorWidth = clampDimension(
      state.editorWidth,
      minEditorWidth,
      Math.min(maxEditorWidth, containerWidth - minPanelWidth),
    );

    const clampedPanelWidth = clampDimension(
      state.panelWidth,
      minPanelWidth,
      Math.min(maxPanelWidth, containerWidth - minEditorWidth),
    );

    const clampedPanelHeight = clampDimension(
      state.panelHeight,
      minPanelHeight,
      maxPanelHeight,
    );

    return this.setState({
      editorWidth: clampedEditorWidth,
      panelWidth: clampedPanelWidth,
      panelHeight: clampedPanelHeight,
    });
  }

  /**
   * Handle resize drag with clamping
   */
  handleResizeDrag(
    deltaX: number,
    containerWidth: number,
  ): FloatingPanelState {
    const newEditorWidth = this.state.editorWidth + deltaX;
    const newPanelWidth = containerWidth - newEditorWidth;

    const updates: Partial<FloatingPanelState> = {
      editorWidth: newEditorWidth,
      panelWidth: newPanelWidth,
    };

    this.setState(updates);

    return this.clampDimensions(this.state, containerWidth);
  }

  /**
   * Handle FAB drag with snapping (optional)
   */
  handleFABDrag(
    deltaX: number,
    deltaY: number,
    containerWidth: number,
    containerHeight: number,
  ): FloatingPanelState {
    const FAB_SIZE = 48;
    const FAB_OFFSET = 20;

    let newX = this.state.fabX + deltaX;
    let newY = this.state.fabY + deltaY;

    // Clamp to viewport with offset
    newX = clampDimension(newX, FAB_OFFSET, containerWidth - FAB_SIZE - FAB_OFFSET);
    newY = clampDimension(newY, FAB_OFFSET, containerHeight - FAB_SIZE - FAB_OFFSET);

    return this.setState({
      fabX: newX,
      fabY: newY,
    });
  }

  /**
   * Expand panel
   */
  expand(): FloatingPanelState {
    if (DEBUG_MODE) {
      console.log('[FloatingPanelManager] Expanding panel');
    }

    return this.setState({
      isExpanded: true,
      isTransitioning: true,
    });
  }

  /**
   * Collapse panel
   */
  collapse(): FloatingPanelState {
    if (DEBUG_MODE) {
      console.log('[FloatingPanelManager] Collapsing panel');
    }

    return this.setState({
      isExpanded: false,
      isTransitioning: true,
    });
  }

  /**
   * End transition
   */
  endTransition(): FloatingPanelState {
    return this.setState({
      isTransitioning: false,
    });
  }

  /**
   * Reset to defaults
   */
  reset(containerWidth: number): FloatingPanelState {
    const breakpoint = getBreakpoint(containerWidth);
    const defaults = DEFAULT_DIMENSIONS;

    const resetState: FloatingPanelState = {
      isExpanded: false,
      isTransitioning: false,
      panelWidth:
        breakpoint === 'mobile'
          ? 0
          : containerWidth * defaults.tabletPanelWidth,
      editorWidth:
        containerWidth *
        (breakpoint === 'mobile' ? 1 : defaults.tabletEditorWidth),
      panelHeight:
        breakpoint === 'mobile'
          ? containerWidth * defaults.mobileOverlayHeight
          : 0,
      breakpoint,
      mode: breakpoint === 'mobile' ? 'overlay' : 'split',
      fabX: 20,
      fabY: containerWidth - 68,
      fabPosition: 'bottom-right',
      transitionDuration: 300,
      reducedMotion: false,
    };

    return this.setState(resetState);
  }

  /**
   * Create debug snapshot
   */
  createSnapshot(): FloatingPanelSnapshot {
    const snapshot: FloatingPanelSnapshot = {
      timestamp: new Date().toISOString(),
      state: this.getState(),
      viewport: {
        width: typeof window !== 'undefined' ? window.innerWidth : 0,
        height: typeof window !== 'undefined' ? window.innerHeight : 0,
      },
      persisted: false,
      errors: [],
    };

    this.snapshots.push(snapshot);

    // Keep only last 10 snapshots
    if (this.snapshots.length > 10) {
      this.snapshots.shift();
    }

    if (DEBUG_MODE) {
      console.log('[FloatingPanelManager] Snapshot created:', snapshot);
    }

    return snapshot;
  }

  /**
   * Get all snapshots (for debugging)
   */
  getSnapshots(): FloatingPanelSnapshot[] {
    return [...this.snapshots];
  }

  /**
   * Clear snapshots
   */
  clearSnapshots(): void {
    this.snapshots = [];
  }

  /**
   * Validate state
   */
  validateState(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (this.state.editorWidth < DIMENSION_CONSTRAINTS.minEditorWidth) {
      errors.push(
        `Editor width (${this.state.editorWidth}) is below minimum (${DIMENSION_CONSTRAINTS.minEditorWidth})`,
      );
    }

    if (this.state.panelWidth > 0 && this.state.panelWidth < DIMENSION_CONSTRAINTS.minPanelWidth) {
      errors.push(
        `Panel width (${this.state.panelWidth}) is below minimum (${DIMENSION_CONSTRAINTS.minPanelWidth})`,
      );
    }

    if (this.state.breakpoint === 'mobile' && this.state.isExpanded) {
      errors.push('Panel should not be expanded on mobile breakpoint');
    }

    if (!['mobile', 'tablet', 'desktop'].includes(this.state.breakpoint)) {
      errors.push(`Invalid breakpoint: ${this.state.breakpoint}`);
    }

    if (!['overlay', 'split'].includes(this.state.mode)) {
      errors.push(`Invalid mode: ${this.state.mode}`);
    }

    if (DEBUG_MODE && errors.length > 0) {
      console.warn('[FloatingPanelManager] Validation errors:', errors);
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Get state summary (for debugging)
   */
  getSummary(): string {
    const { isExpanded, breakpoint, mode, editorWidth, panelWidth } = this.state;
    return (
      `[FloatingPanel] ${isExpanded ? 'expanded' : 'collapsed'} | ` +
      `${breakpoint}/${mode} | ` +
      `editor: ${Math.round(editorWidth)}px | panel: ${Math.round(panelWidth)}px`
    );
  }
}

/**
 * Factory function to create manager with default state
 */
export function createFloatingPanelManager(
  containerWidth: number = typeof window !== 'undefined' ? window.innerWidth : 1200,
): FloatingPanelManager {
  const breakpoint = getBreakpoint(containerWidth);
  const defaults = DEFAULT_DIMENSIONS;

  const initialState: FloatingPanelState = {
    isExpanded: false,
    isTransitioning: false,
    panelWidth:
      breakpoint === 'mobile' ? 0 : containerWidth * defaults.tabletPanelWidth,
    editorWidth:
      containerWidth * (breakpoint === 'mobile' ? 1 : defaults.tabletEditorWidth),
    panelHeight:
      breakpoint === 'mobile'
        ? containerWidth * defaults.mobileOverlayHeight
        : 0,
    breakpoint,
    mode: breakpoint === 'mobile' ? 'overlay' : 'split',
    fabX: 20,
    fabY: containerWidth - 68,
    fabPosition: 'bottom-right',
    transitionDuration: 300,
    reducedMotion: false,
  };

  return new FloatingPanelManager(initialState);
}
