'use client';

import React, { useState, useCallback, useEffect } from 'react';

interface UseRustSidecarResult<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  execute: () => Promise<void>;
  retry: () => void;
}

interface UseRustSidecarOptions<T> {
  onSuccess?: (data: T) => void;
  onError?: (error: string) => void;
  fallbackData?: T;
}

/**
 * Hook para manejar llamadas al Rust Sidecar con fallback UI states
 * 
 * Proporciona:
 * - Estado de loading/error/data
 * - Retry automático con límite
 * - Fallback data opcional
 * - Callbacks para success/error
 */
export function useRustSidecar<T = unknown>(
  asyncFunction: () => Promise<T>,
  options: UseRustSidecarOptions<T> = {}
): UseRustSidecarResult<T> {
  const { onSuccess, onError, fallbackData } = options;
  
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const maxRetries = 3;

  const execute = useCallback(async () => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await asyncFunction();
      setData(result);
      setRetryCount(0);
      
      if (onSuccess) {
        onSuccess(result);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Error desconocido';
      setError(errorMessage);
      
      if (onError) {
        onError(errorMessage);
      }
      
      // Si hay fallback data, usarlo
      if (fallbackData) {
        setData(fallbackData);
      }
      
      console.error('[useRustSidecar] Error:', err);
    } finally {
      setLoading(false);
    }
  }, [asyncFunction, onSuccess, onError, fallbackData]);

  const retry = useCallback(() => {
    if (retryCount < maxRetries) {
      setRetryCount(prev => prev + 1);
      execute();
    }
  }, [retryCount, maxRetries, execute]);

  return {
    data,
    loading,
    error,
    execute,
    retry,
  };
}

/**
 * Hook simplificado para operaciones que no requieren retry manual
 */
export function useRustSidecarSimple<T = unknown>(
  asyncFunction: () => Promise<T>,
  options: UseRustSidecarOptions<T> = {}
) {
  const result = useRustSidecar(asyncFunction, options);
  
  // Auto-execute on mount
  React.useEffect(() => {
    result.execute();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  
  return result;
}
