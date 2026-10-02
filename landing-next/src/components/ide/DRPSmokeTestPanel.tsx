'use client';

/**
 * DRPSmokeTestPanel
 *
 * Lets the developer trigger an on-demand DRP smoke-test run and inspect
 * the results.  Keeps the last 3 runs in local history.
 *
 * Visual language mirrors the IDEDashboard dark theme; all icons are
 * inline SVG (no external icon library, consistent with IDEDashboard.tsx).
 */

import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { drpClient, DRPClientError } from '@/lib/drp-client';
import type { DRPSmokeTestResponse } from '@/types/drp';

// ── Inline SVG icons ──────────────────────────────────────────────────────────

interface IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

const PlayIcon = ({ size = 13, className = '', ...props }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    {...props}
  >
    <polygon points="6 3 20 12 6 21 6 3" />
  </svg>
);

const SpinnerIcon = ({ size = 13, className = '', ...props }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`animate-spin ${className}`}
    aria-hidden="true"
    {...props}
  >
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </svg>
);

const ChevronDownIcon = ({ size = 12, className = '', ...props }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    {...props}
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);

const ChevronRightIcon = ({ size = 12, className = '', ...props }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    {...props}
  >
    <path d="m9 18 6-6-6-6" />
  </svg>
);

const AlertIcon = ({ size = 12, className = '', ...props }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
    {...props}
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

// ── Helpers ───────────────────────────────────────────────────────────────────

function StatusBadge({ passed }: { passed: boolean }) {
  return passed ? (
    <span className="rounded-full border border-emerald-700/50 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
      PASÓ
    </span>
  ) : (
    <span className="rounded-full border border-red-700/50 bg-red-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-300">
      FALLÓ
    </span>
  );
}

const MAX_HISTORY = 3;

// ── Component ─────────────────────────────────────────────────────────────────

export const DRPSmokeTestPanel = () => {
  const [duration, setDuration] = useState<number>(5);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<DRPSmokeTestResponse | null>(null);
  const [history, setHistory] = useState<DRPSmokeTestResponse[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [historyExpanded, setHistoryExpanded] = useState(false);

  const handleRunTest = async () => {
    setRunning(true);
    setError(null);
    try {
      const data = await drpClient.runSmokeTest(duration);
      setResult(data);
      setHistory((prev) => [data, ...prev].slice(0, MAX_HISTORY));
    } catch (err) {
      const message =
        err instanceof DRPClientError
          ? `Error ${err.statusCode ?? 'de red'}: ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Error desconocido';
      setError(message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      className="rounded-xl border border-slate-700/50 bg-slate-900/50 p-4 hover:border-slate-600/60 transition-colors"
      data-testid="drp-smoke-test-panel"
    >
      {/* ── Header ── */}
      <h3 className="mb-3 text-xs font-semibold text-slate-200">Smoke Test</h3>

      {/* ── Controls ── */}
      <div className="flex flex-col sm:flex-row sm:items-end gap-3 mb-4">
        <div className="flex-1 min-w-0">
          <label
            htmlFor="drp-duration"
            className="mb-1 block text-[10px] font-medium text-slate-400"
          >
            Duración (s)
          </label>
          <input
            id="drp-duration"
            type="number"
            min={1}
            max={60}
            value={duration}
            onChange={(e) => {
              const v = Math.min(60, Math.max(1, Number(e.target.value)));
              setDuration(Number.isNaN(v) ? 5 : v);
            }}
            disabled={running}
            className="w-full rounded-md border border-slate-700/80 bg-slate-800 px-2.5 py-1.5 text-xs text-white outline-none focus:border-blue-500 disabled:opacity-50"
          />
        </div>

        <button
          data-testid="run-smoke-test-btn"
          onClick={() => void handleRunTest()}
          disabled={running}
          className="flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60 min-h-[44px] sm:min-h-0"
        >
          {running ? (
            <>
              <SpinnerIcon size={12} />
              <span>Ejecutando…</span>
            </>
          ) : (
            <>
              <PlayIcon size={12} />
              <span>Ejecutar</span>
            </>
          )}
        </button>
      </div>

      {/* ── Error ── */}
      {error && !running && (
        <div
          className="mb-4 flex flex-col gap-2 rounded-lg border border-red-800/60 bg-red-950/20 p-3"
          role="alert"
        >
          <div className="flex items-center gap-1.5">
            <AlertIcon size={12} className="text-red-400 shrink-0" />
            <span className="text-[11px] font-medium text-red-300">{error}</span>
          </div>
          <button
            onClick={() => void handleRunTest()}
            className="self-start rounded-md bg-red-900/40 px-2.5 py-1 text-[10px] font-medium text-red-200 hover:bg-red-800/40 transition-colors border border-red-800/60"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* ── Result ── */}
      {result && (
        <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3 mb-3">
          {/* Status row */}
          <div className="mb-2 flex items-center justify-between">
            <StatusBadge passed={result.passed} />
            <span className="font-mono text-[10px] text-slate-400">
              {result.duration_ms}ms
            </span>
          </div>

          {/* Test counts */}
          <div className="mb-2 flex gap-3 text-[11px]">
            <span className="text-slate-400">
              <span className="font-mono text-emerald-300">{result.tests_run - result.tests_failed}</span>
              /{result.tests_run} passed
            </span>
            {result.tests_failed > 0 && (
              <span className="text-red-400 font-medium">
                {result.tests_failed} failed
              </span>
            )}
          </div>

          {/* Phase */}
          <div className="mb-2 text-[10px] text-slate-500">
            Phase:{' '}
            <span className="font-mono text-slate-300">{result.phase}</span>
          </div>

          {/* Failures */}
          {result.failures.length > 0 ? (
            <ul className="mb-2 space-y-1" aria-label="Test failures">
              {result.failures.map((msg, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-1.5 text-[11px] text-red-300"
                >
                  <span aria-hidden="true" className="shrink-0">⚠</span>
                  <span>{msg}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-2 text-[10px] text-emerald-400/80">Sin fallos</p>
          )}

          {/* Timestamp */}
          <p className="text-[10px] text-slate-600">
            {formatDistanceToNow(new Date(result.timestamp), { addSuffix: true })}
          </p>
        </div>
      )}

      {/* ── History ── */}
      {history.length > 0 && (
        <div className="border-t border-slate-800/60 pt-2.5">
          <button
            onClick={() => setHistoryExpanded((v) => !v)}
            className="flex items-center gap-1 text-[10px] font-medium text-slate-500 hover:text-slate-300 transition-colors"
            aria-expanded={historyExpanded}
          >
            {historyExpanded ? (
              <ChevronDownIcon size={11} />
            ) : (
              <ChevronRightIcon size={11} />
            )}
            Ejecuciones anteriores ({history.length})
          </button>

          {historyExpanded && (
            <ul className="mt-2 space-y-1" aria-label="Historial de smoke tests">
              {history.map((run, idx) => (
                <li
                  key={`${run.timestamp}-${idx}`}
                  className="flex items-center justify-between rounded bg-slate-800/40 px-2.5 py-1.5 text-[10px]"
                >
                  <span className="text-slate-500 font-mono">
                    {formatDistanceToNow(new Date(run.timestamp), { addSuffix: true })}
                  </span>
                  <div className="flex items-center gap-2">
                    <StatusBadge passed={run.passed} />
                    <span className="font-mono text-slate-400">{run.duration_ms}ms</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
