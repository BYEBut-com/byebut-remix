'use client';

import { useState } from 'react';
import { MEDIA_CAPABILITY_SPECS, useMediaCapability } from './useMediaCapability';

export function MediaStudioPanel() {
  const [selectedId, setSelectedId] = useState<string>(MEDIA_CAPABILITY_SPECS[0].id);
  const { execute, loading, error, result } = useMediaCapability();

  const activeSpec =
    MEDIA_CAPABILITY_SPECS.find((s) => s.id === selectedId) ?? MEDIA_CAPABILITY_SPECS[0];

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0B0F19] p-4 text-slate-100">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold">Media Studio Capabilities (16/16)</h2>
          <p className="text-xs text-slate-400">
            Proxy autenticado → Express /api/v1/media/* → rust-media-sidecar
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void execute(activeSpec)}
          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {loading ? 'Procesando…' : `Ejecutar ${activeSpec.label}`}
        </button>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {MEDIA_CAPABILITY_SPECS.map((spec) => (
          <button
            key={spec.id}
            type="button"
            onClick={() => setSelectedId(spec.id)}
            className={`rounded-lg border px-2.5 py-2 text-left text-xs transition ${
              spec.id === selectedId
                ? 'border-indigo-500 bg-indigo-500/15 text-indigo-200'
                : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
            }`}
          >
            {spec.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      {result && (
        <pre className="max-h-64 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 text-[11px] text-emerald-300">
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </div>
  );
}
