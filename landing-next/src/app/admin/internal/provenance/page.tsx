'use client';

import { useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

export default function ProvenancePage() {
  const [hash, setHash] = useState('');
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');

  const lookup = async () => {
    setError('');
    setResult(null);
    try {
      const response = await authenticatedFetch(
        `/api/v1/provenance/${encodeURIComponent(hash.trim())}`
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || `HTTP ${response.status}`);
      setResult(body);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Error consultando provenance');
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 p-6 text-slate-100">
      <h1 className="text-xl font-semibold">Provenance</h1>
      <p className="mt-1 text-sm text-slate-400">
        Consulta de commits Git medidos desde el repositorio.
      </p>
      <div className="mt-4 flex gap-2">
        <input
          value={hash}
          onChange={(event) => setHash(event.target.value)}
          placeholder="Hash Git"
          className="w-full max-w-xl rounded border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={() => void lookup()}
          className="rounded bg-emerald-600 px-4 py-2 text-sm"
        >
          Consultar
        </button>
      </div>
      {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
      {result && (
        <pre className="mt-4 max-w-3xl overflow-auto rounded border border-slate-800 bg-slate-900 p-4 text-xs">
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </main>
  );
}
