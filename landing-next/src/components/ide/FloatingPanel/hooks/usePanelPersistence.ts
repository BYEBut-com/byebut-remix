/**
 * usePanelPersistence Hook
 * 
 * Handles localStorage persistence for panel state with debouncing
 * and error handling. Automatically saves state changes to localStorage.
 */

import { useEffect, useCallback, useRef } from 'react';
import { useFloatingPanel } from './useFloatingPanel';
import { ANIMATION_CONFIG, STORAGE_CONFIG } from '../constants';
import type { LocalStorageKey, PersistedFloatingPanelState } from '../types';

interface PersistenceOptions {
  debounceMs?: number;
  clearOnQuotaExceeded?: boolean;
}

/**
 * Hook to manage panel persistence in localStorage
 */
export function usePanelPersistence(options: PersistenceOptions = {}) {
  const {
    debounceMs = ANIMATION_CONFIG.localStorageDebounce,
    clearOnQuotaExceeded = true,
  } = options;

  const { state, persistState } = useFloatingPanel();
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  /**
   * Debounced persist function
   */
  const debouncedPersist = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      try {
        persistState();
      } catch (error) {
        if (
          error instanceof DOMException &&
          error.name === 'QuotaExceededError' &&
          clearOnQuotaExceeded
        ) {
          handleQuotaExceeded();
        } else {
          console.warn('[FloatingPanel] Persistence error:', error);
        }
      }
    }, debounceMs);
  }, [persistState, debounceMs, clearOnQuotaExceeded]);

  /**
   * Handle localStorage quota exceeded
   */
  const handleQuotaExceeded = useCallback(() => {
    console.warn('[FloatingPanel] localStorage quota exceeded, clearing old data');

    // Try to clear FAB position first (least critical)
    for (const key of STORAGE_CONFIG.preferredFABClearOrder) {
      try {
        localStorage.removeItem(key as any);
        console.log(`[FloatingPanel] Cleared ${key}`);
        break; // Stop after first successful clear
      } catch (e) {
        // Continue to next key
      }
    }

    // Retry persistence
    try {
      persistState();
    } catch (error) {
      console.error('[FloatingPanel] Failed to persist after clearing:', error);
    }
  }, [persistState]);

  /**
   * Auto-persist on state change
   */
  useEffect(() => {
    debouncedPersist();

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [state, debouncedPersist]);

  /**
   * Manual save/load functions
   */
  const saveState = useCallback(async (): Promise<boolean> => {
    try {
      persistState();
      return true;
    } catch (error) {
      console.error('[FloatingPanel] Manual save failed:', error);
      return false;
    }
  }, [persistState]);

  const loadState = useCallback(async (): Promise<PersistedFloatingPanelState | null> => {
    try {
      const stored = localStorage.getItem('byebut-ide-agent-panel-state');
      if (stored) {
        return JSON.parse(stored);
      }
      return null;
    } catch (error) {
      console.error('[FloatingPanel] Load failed:', error);
      return null;
    }
  }, []);

  const clearState = useCallback(async (): Promise<boolean> => {
    try {
      const keys = Object.values({
        state: 'byebut-ide-agent-panel-state',
        widths: 'byebut-ide-panel-widths',
        fab: 'byebut-ide-fab-position',
      });

      for (const key of keys) {
        localStorage.removeItem(key);
      }

      return true;
    } catch (error) {
      console.error('[FloatingPanel] Clear failed:', error);
      return false;
    }
  }, []);

  return {
    saveState,
    loadState,
    clearState,
    isStorageAvailable: typeof localStorage !== 'undefined',
  };
}

/**
 * Hook to check if localStorage is available
 */
export function useStorageAvailability() {
  const isAvailable =
    typeof window !== 'undefined' &&
    (() => {
      try {
        const test = '__storage_test__';
        localStorage.setItem(test, test);
        localStorage.removeItem(test);
        return true;
      } catch {
        return false;
      }
    })();

  return isAvailable;
}
