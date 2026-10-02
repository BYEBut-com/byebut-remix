/**
 * useFloatingPanel Hook
 * 
 * Provides access to the FloatingPanel context.
 * Throws error if used outside of FloatingPanelProvider.
 */

import { useContext } from 'react';
import { FloatingPanelContext } from '../FloatingPanelContext';
import type { FloatingPanelContextType } from '../types';

/**
 * Hook to access floating panel context
 * @throws Error if used outside FloatingPanelProvider
 * @returns FloatingPanelContextType
 */
export function useFloatingPanel(): FloatingPanelContextType {
  const context = useContext(FloatingPanelContext);
  
  if (!context) {
    throw new Error(
      '[FloatingPanel] useFloatingPanel must be used within FloatingPanelProvider. ' +
      'Make sure your component is wrapped with <FloatingPanelProvider>.',
    );
  }
  
  return context;
}

/**
 * Hook to access only the state (read-only)
 */
export function useFloatingPanelState() {
  const { state } = useFloatingPanel();
  return state;
}

/**
 * Hook to access only the actions
 */
export function useFloatingPanelActions() {
  const {
    expand,
    collapse,
    setTransitioning,
    setEditorWidth,
    setPanelWidth,
    setPanelHeight,
    setFABPosition,
    setBreakpoint,
    persistState,
    loadState,
  } = useFloatingPanel();

  return {
    expand,
    collapse,
    setTransitioning,
    setEditorWidth,
    setPanelWidth,
    setPanelHeight,
    setFABPosition,
    setBreakpoint,
    persistState,
    loadState,
  };
}
