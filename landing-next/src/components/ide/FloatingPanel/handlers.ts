/**
 * FloatingPanel Event Handlers
 * 
 * Consolidated event handling functions for:
 * - FAB click/drag
 * - Panel collapse
 * - Resize drag
 * - Keyboard shortcuts
 * - Window resize
 */

import type { FloatingPanelContextType, KeyboardShortcut } from './types';
import { FloatingPanelManager } from './FloatingPanelManager';
import { ANIMATION_CONFIG, FAB_CONFIG, snapFABToCorner } from './constants';

/**
 * Handle FAB click - expand panel
 */
export function handleFABClick(context: FloatingPanelContextType) {
  return () => {
    context.expand();

    // End transition after animation
    setTimeout(() => {
      context.setTransitioning(false);
    }, ANIMATION_CONFIG.expandCollapseDuration);

    // Announce to screen reader
    if (typeof document !== 'undefined') {
      const announcement = document.createElement('div');
      announcement.setAttribute('role', 'status');
      announcement.setAttribute('aria-live', 'polite');
      announcement.textContent = 'Panel expanded';
      document.body.appendChild(announcement);
      setTimeout(() => document.body.removeChild(announcement), 1000);
    }
  };
}

/**
 * Handle close button - collapse panel
 */
export function handleCollapseButtonClick(context: FloatingPanelContextType) {
  return () => {
    context.collapse();

    // End transition after animation
    setTimeout(() => {
      context.setTransitioning(false);
    }, ANIMATION_CONFIG.expandCollapseDuration);

    // Announce to screen reader
    if (typeof document !== 'undefined') {
      const announcement = document.createElement('div');
      announcement.setAttribute('role', 'status');
      announcement.setAttribute('aria-live', 'polite');
      announcement.textContent = 'Panel collapsed';
      document.body.appendChild(announcement);
      setTimeout(() => document.body.removeChild(announcement), 1000);
    }
  };
}

/**
 * Handle resize drag
 */
export function handleResizeDragStart(
  context: FloatingPanelContextType,
  manager: FloatingPanelManager,
  containerWidth: number,
) {
  return (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();

    const startX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    let lastX = startX;
    let draggedDistance = 0;

    const handleMove = (moveEvent: MouseEvent | TouchEvent) => {
      const currentX =
        moveEvent instanceof MouseEvent ? moveEvent.clientX : moveEvent.touches[0].clientX;
      const deltaX = currentX - lastX;
      draggedDistance += Math.abs(deltaX);

      // Only update if dragged > debounce threshold
      if (draggedDistance > ANIMATION_CONFIG.resizeDebounce) {
        const newState = manager.handleResizeDrag(deltaX, containerWidth);
        context.setEditorWidth(newState.editorWidth);
        context.setPanelWidth(newState.panelWidth);
        lastX = currentX;
      }
    };

    const handleEnd = () => {
      document.removeEventListener('mousemove', handleMove);
      document.removeEventListener('touchmove', handleMove);
      document.removeEventListener('mouseup', handleEnd);
      document.removeEventListener('touchend', handleEnd);

      // Persist state
      context.persistState();
    };

    document.addEventListener('mousemove', handleMove);
    document.addEventListener('touchmove', handleMove);
    document.addEventListener('mouseup', handleEnd);
    document.addEventListener('touchend', handleEnd);

    // Update cursor
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };
}

/**
 * Handle FAB drag
 */
export function handleFABDragStart(
  context: FloatingPanelContextType,
  manager: FloatingPanelManager,
) {
  return (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();

    const startX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const startY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    let lastX = startX;
    let lastY = startY;

    const handleMove = (moveEvent: MouseEvent | TouchEvent) => {
      const currentX =
        moveEvent instanceof MouseEvent ? moveEvent.clientX : moveEvent.touches[0].clientX;
      const currentY =
        moveEvent instanceof MouseEvent ? moveEvent.clientY : moveEvent.touches[0].clientY;

      const deltaX = currentX - lastX;
      const deltaY = currentY - lastY;

      const newState = manager.handleFABDrag(
        deltaX,
        deltaY,
        window.innerWidth,
        window.innerHeight,
      );

      context.setFABPosition(newState.fabX, newState.fabY);
      lastX = currentX;
      lastY = currentY;
    };

    const handleEnd = () => {
      document.removeEventListener('mousemove', handleMove);
      document.removeEventListener('touchmove', handleMove);
      document.removeEventListener('mouseup', handleEnd);
      document.removeEventListener('touchend', handleEnd);

      // Snap to corner if close
      const snapped = snapFABToCorner(
        context.state.fabX,
        context.state.fabY,
        window.innerWidth,
        window.innerHeight,
      );

      if (snapped.snapped) {
        context.setFABPosition(snapped.x, snapped.y);
      }

      // Persist state
      context.persistState();

      // Reset cursor
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.addEventListener('mousemove', handleMove);
    document.addEventListener('touchmove', handleMove);
    document.addEventListener('mouseup', handleEnd);
    document.addEventListener('touchend', handleEnd);

    // Update cursor
    document.body.style.cursor = 'grabbing';
  };
}

/**
 * Handle keyboard shortcuts
 */
export function handleKeyboardShortcut(context: FloatingPanelContextType) {
  return (e: KeyboardEvent) => {
    // ESC: collapse panel if expanded
    if (e.key === 'Escape' && context.state.isExpanded) {
      e.preventDefault();
      context.collapse();

      setTimeout(() => {
        context.setTransitioning(false);
      }, ANIMATION_CONFIG.expandCollapseDuration);
    }

    // Arrow keys on resize handle (future enhancement)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const deltaPercent = e.key === 'ArrowLeft' ? -0.02 : 0.02;
      const editorDelta = window.innerWidth * deltaPercent;

      // Update widths (simplified)
      context.setEditorWidth(context.state.editorWidth + editorDelta);
    }
  };
}

/**
 * Handle window resize - detect breakpoint changes
 */
export function handleWindowResize(
  context: FloatingPanelContextType,
  manager: FloatingPanelManager,
) {
  return () => {
    const newState = manager.handleBreakpointChange(window.innerWidth);
    context.setBreakpoint(newState.breakpoint);

    // Auto-collapse on mobile
    if (newState.breakpoint === 'mobile' && context.state.isExpanded) {
      context.collapse();
    }
  };
}

/**
 * Setup all event listeners
 */
export function setupEventListeners(context: FloatingPanelContextType) {
  const manager = new FloatingPanelManager(context.state);

  // Window resize listener (throttled)
  let resizeTimer: NodeJS.Timeout | null = null;
  const onWindowResize = () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(
      handleWindowResize(context, manager),
      ANIMATION_CONFIG.windowResizeThrottle,
    );
  };

  // Keyboard listener
  const onKeyboard = (e: KeyboardEvent) => {
    handleKeyboardShortcut(context)(e);
  };

  window.addEventListener('resize', onWindowResize);
  document.addEventListener('keydown', onKeyboard);

  // Cleanup function
  return () => {
    window.removeEventListener('resize', onWindowResize);
    document.removeEventListener('keydown', onKeyboard);
    if (resizeTimer) clearTimeout(resizeTimer);
  };
}
