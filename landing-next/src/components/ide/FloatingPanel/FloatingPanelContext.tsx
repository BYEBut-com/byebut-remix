/**
 * FloatingPanel Context Provider
 * 
 * React Context for managing floating panel state across the application.
 * Provides centralized state management and methods for panel expansion,
 * resizing, and persistence.
 */

'use client';

import React, { createContext, useReducer, useCallback, useEffect, ReactNode } from 'react';
import type {
  FloatingPanelState,
  FloatingPanelContextType,
  Breakpoint,
  PersistedFloatingPanelState,
} from './types';
import { BREAKPOINTS, getBreakpoint, DEFAULT_DIMENSIONS } from './constants';
import { LocalStorageKey } from './types';

/**
 * Action types for reducer
 */
type Action =
  | { type: 'EXPAND' }
  | { type: 'COLLAPSE' }
  | { type: 'SET_TRANSITIONING'; payload: boolean }
  | { type: 'SET_EDITOR_WIDTH'; payload: number }
  | { type: 'SET_PANEL_WIDTH'; payload: number }
  | { type: 'SET_PANEL_HEIGHT'; payload: number }
  | { type: 'SET_FAB_POSITION'; payload: { x: number; y: number } }
  | { type: 'SET_BREAKPOINT'; payload: Breakpoint }
  | { type: 'LOAD_STATE'; payload: FloatingPanelState }
  | { type: 'SET_REDUCED_MOTION'; payload: boolean };

/**
 * Initial state
 */
const getInitialState = (containerWidth: number = 1200): FloatingPanelState => {
  const breakpoint = getBreakpoint(containerWidth);
  const defaults = DEFAULT_DIMENSIONS;
  
  return {
    isExpanded: false,
    isTransitioning: false,
    panelWidth: breakpoint === 'mobile' ? 0 : (containerWidth * defaults.tabletPanelWidth),
    editorWidth: containerWidth * (breakpoint === 'mobile' ? 1 : defaults.tabletEditorWidth),
    panelHeight: breakpoint === 'mobile' ? (containerWidth * defaults.mobileOverlayHeight) : 0,
    breakpoint,
    mode: breakpoint === 'mobile' ? 'overlay' : 'split',
    fabX: 20,
    fabY: containerWidth - 68, // 20 + 48 FAB size
    fabPosition: 'bottom-right',
    transitionDuration: 300,
    reducedMotion: false,
  };
};

/**
 * Reducer function
 */
const floatingPanelReducer = (state: FloatingPanelState, action: Action): FloatingPanelState => {
  switch (action.type) {
    case 'EXPAND':
      return { ...state, isExpanded: true };
    
    case 'COLLAPSE':
      return { ...state, isExpanded: false };
    
    case 'SET_TRANSITIONING':
      return { ...state, isTransitioning: action.payload };
    
    case 'SET_EDITOR_WIDTH':
      return { ...state, editorWidth: action.payload };
    
    case 'SET_PANEL_WIDTH':
      return { ...state, panelWidth: action.payload };
    
    case 'SET_PANEL_HEIGHT':
      return { ...state, panelHeight: action.payload };
    
    case 'SET_FAB_POSITION':
      return {
        ...state,
        fabX: action.payload.x,
        fabY: action.payload.y,
      };
    
    case 'SET_BREAKPOINT':
      const breakpoint = action.payload;
      const mode = breakpoint === 'mobile' ? 'overlay' : 'split';
      return { ...state, breakpoint, mode };
    
    case 'LOAD_STATE':
      return action.payload;
    
    case 'SET_REDUCED_MOTION':
      return { ...state, reducedMotion: action.payload };
    
    default:
      return state;
  }
};

/**
 * Create context (empty initial value)
 */
export const FloatingPanelContext = createContext<FloatingPanelContextType | undefined>(undefined);

/**
 * Provider component
 */
interface FloatingPanelProviderProps {
  children: ReactNode;
  containerWidth?: number;
}

export function FloatingPanelProvider({
  children,
  containerWidth = typeof window !== 'undefined' ? window.innerWidth : 1200,
}: FloatingPanelProviderProps) {
  const [state, dispatch] = useReducer(
    floatingPanelReducer,
    containerWidth,
    getInitialState,
  );

  /**
   * Actions
   */
  const expand = useCallback(() => {
    dispatch({ type: 'EXPAND' });
  }, []);

  const collapse = useCallback(() => {
    dispatch({ type: 'COLLAPSE' });
  }, []);

  const setTransitioning = useCallback((isTransitioning: boolean) => {
    dispatch({ type: 'SET_TRANSITIONING', payload: isTransitioning });
  }, []);

  const setEditorWidth = useCallback((width: number) => {
    dispatch({ type: 'SET_EDITOR_WIDTH', payload: width });
  }, []);

  const setPanelWidth = useCallback((width: number) => {
    dispatch({ type: 'SET_PANEL_WIDTH', payload: width });
  }, []);

  const setPanelHeight = useCallback((height: number) => {
    dispatch({ type: 'SET_PANEL_HEIGHT', payload: height });
  }, []);

  const setFABPosition = useCallback((x: number, y: number) => {
    dispatch({ type: 'SET_FAB_POSITION', payload: { x, y } });
  }, []);

  const setBreakpoint = useCallback((breakpoint: Breakpoint) => {
    dispatch({ type: 'SET_BREAKPOINT', payload: breakpoint });
  }, []);

  /**
   * Persistence
   */
  const persistState = useCallback(() => {
    try {
      const topersist: PersistedFloatingPanelState = {
        isExpanded: state.isExpanded,
        panelWidth: state.panelWidth,
        editorWidth: state.editorWidth,
        panelHeight: state.panelHeight,
        fabX: state.fabX,
        fabY: state.fabY,
      };
      localStorage.setItem(LocalStorageKey.STATE, JSON.stringify(topersist));
    } catch (error) {
      console.warn('[FloatingPanel] Failed to persist state:', error);
    }
  }, [state]);

  const loadState = useCallback(() => {
    try {
      const stored = localStorage.getItem(LocalStorageKey.STATE);
      if (stored) {
        const persisted: PersistedFloatingPanelState = JSON.parse(stored);
        const newState: FloatingPanelState = {
          ...state,
          isExpanded: persisted.isExpanded,
          panelWidth: persisted.panelWidth,
          editorWidth: persisted.editorWidth,
          panelHeight: persisted.panelHeight,
          fabX: persisted.fabX,
          fabY: persisted.fabY,
        };
        dispatch({ type: 'LOAD_STATE', payload: newState });
      }
    } catch (error) {
      console.warn('[FloatingPanel] Failed to load state:', error);
    }
  }, [state]);

  /**
   * Load persisted state on mount
   */
  useEffect(() => {
    loadState();
  }, []);

  /**
   * Detect reduced motion preference
   */
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (e: MediaQueryListEvent) => {
      dispatch({ type: 'SET_REDUCED_MOTION', payload: e.matches });
    };
    
    dispatch({ type: 'SET_REDUCED_MOTION', payload: mediaQuery.matches });
    mediaQuery.addEventListener('change', handleChange);
    
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  /**
   * Context value
   */
  const value: FloatingPanelContextType = {
    state,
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

  return (
    <FloatingPanelContext.Provider value={value}>
      {children}
    </FloatingPanelContext.Provider>
  );
}

/**
 * Hook to use context (throws if not in provider)
 */
export function useFloatingPanelContext(): FloatingPanelContextType {
  const context = React.useContext(FloatingPanelContext);
  if (!context) {
    throw new Error(
      'useFloatingPanelContext must be used within FloatingPanelProvider',
    );
  }
  return context;
}
