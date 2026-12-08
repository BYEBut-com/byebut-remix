'use client';

import { useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

export default function NervioMonitorPanel() {
  const [status, setStatus] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void authenticatedFetch('/api/v1/subagents/nervio/handoff')
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        setStatus(await response.json());
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : 'Error consultando Nervio')
      );
  }, []);

  return (
    <div className="space-y-3 p-3">
      <h2 className="text-sm font-semibold text-slate-100">Nervio Monitor</h2>
      {error && <p className="text-xs text-red-300">{error}</p>}
      {status && (
        <pre className="max-h-96 overflow-auto rounded border border-slate-800 bg-slate-950 p-3 text-xs text-slate-300">
          {JSON.stringify(status, null, 2)}
        </pre>
      )}
    </div>
  );
}
