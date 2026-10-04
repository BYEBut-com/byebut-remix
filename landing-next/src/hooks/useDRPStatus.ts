'use client';

/**
 * useDRPStatus — polling hook for DRP system health
 *
 * Fetches GET /api/v1/drp/status on mount and every 30 seconds.
 * Pauses polling when the tab is hidden; resumes (plus immediate fetch)
 * when the tab becomes visible again.
 *
 * On consecutive errors, applies exponential back-off (5s / 10s / 20s)
 * before surfacing an error state.  Calling refresh() resets the retry
 * counter and fetches immediately.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { drpClient, DRPClientError } from '@/lib/drp-client';
import type { DRPStatusResponse } from '@/types/drp';

export interface UseDRPStatusResult {
  /** Latest DRP status; null while loading or after unrecoverable error */
  status: DRPStatusResponse | null;
  /** True only during the very first fetch */
  loading: boolean;
  /** Error message after MAX_RETRIES consecutive failures; null otherwise */
  error: string | null;
  /** Timestamp of the most recent successful fetch */
  lastUpdate: Date | null;
  /** Reset retry counter and fetch immediately */
  refresh: () => void;
}

const POLL_INTERVAL_MS = 30_000;
const RETRY_DELAYS_MS = [5_000, 10_000, 20_000];
const MAX_RETRIES = RETRY_DELAYS_MS.length;

export function useDRPStatus(): UseDRPStatusResult {
  const [status, setStatus] = useState<DRPStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  // Refs so closures never go stale
  const retryCountRef = useRef(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstFetch = useRef(true);
  /**
   * Guard that prevents the 30-second polling interval from launching a new
   * fetch while a retry timer chain is already in-flight.  Without this guard,
   * both the interval tick and a pending retry can call fetchStatus() at the
   * same time and double-increment retryCountRef, exhausting MAX_RETRIES
   * sooner than the back-off schedule implies.
   */
  const isFetchingRef = useRef(false);

  const clearIntervalSafe = () => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const clearRetryTimerSafe = () => {
    if (retryTimerRef.current !== null) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  };

  const fetchStatus = useCallback(async () => {
    // Prevent the polling interval from launching a concurrent fetch while a
    // retry chain is already in-flight.  The flag is cleared in both the
    // success and the exhausted-retries paths; it stays true while retries are
    // scheduled so that interval ticks skip silently.
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    try {
      const data = await drpClient.getStatus();
      setStatus(data);
      setLastUpdate(new Date());
      setError(null);
      retryCountRef.current = 0;
      isFetchingRef.current = false;
      // Dismiss the skeleton on first successful fetch
      if (isFirstFetch.current) {
        isFirstFetch.current = false;
        setLoading(false);
      }
    } catch (err) {
      const message =
        err instanceof DRPClientError
          ? `DRP error (${err.statusCode ?? 'network'}): ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Unknown error';

      // On the very first fetch, dismiss the skeleton immediately so the
      // component renders the error state (or re-shows the skeleton once we
      // decide to surface an error) rather than going blank while retries run.
      if (isFirstFetch.current) {
        isFirstFetch.current = false;
        setLoading(false);
      }

      retryCountRef.current += 1;

      if (retryCountRef.current <= MAX_RETRIES) {
        // Schedule a retry; do not surface the error yet — the component
        // renders the error state only after all retries are exhausted.
        // isFetchingRef stays true so the interval tick cannot interleave.
        const delay = RETRY_DELAYS_MS[retryCountRef.current - 1];
        clearRetryTimerSafe();
        retryTimerRef.current = setTimeout(() => {
          void fetchStatus();
        }, delay);
      } else {
        // All retries exhausted — surface the error and release the guard
        setError(message);
        isFetchingRef.current = false;
      }
    }
  }, []);

  const startPolling = useCallback(() => {
    clearIntervalSafe();
    intervalRef.current = setInterval(() => {
      void fetchStatus();
    }, POLL_INTERVAL_MS);
  }, [fetchStatus]);

  const refresh = useCallback(() => {
    retryCountRef.current = 0;
    isFetchingRef.current = false; // release guard so fetchStatus can run
    setError(null);
    clearRetryTimerSafe();
    void fetchStatus();
  }, [fetchStatus]);

  // Mount: initial fetch + start polling
  useEffect(() => {
    setLoading(true);
    void fetchStatus();
    startPolling();

    // Visibility API: pause when hidden, resume when visible
    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearIntervalSafe();
        clearRetryTimerSafe();
        // Release the fetch guard so the next visibility-resume fetch is not
        // blocked by a stale in-flight retry that was abandoned on hide.
        isFetchingRef.current = false;
      } else {
        void fetchStatus();
        startPolling();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearIntervalSafe();
      clearRetryTimerSafe();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchStatus, startPolling]);

  return { status, loading, error, lastUpdate, refresh };
}
