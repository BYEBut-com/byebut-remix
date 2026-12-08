'use client';

import { useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

export default function DuoPlaygroundPanel() {
  const [pairs, setPairs] = useState<Array<{ name: string; task_types?: string[] }>>([]);
  const [selected, setSelected] = useState('');
  const [instruction, setInstruction] = useState('');
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void authenticatedFetch('/api/v1/subagents/duo/pairs')
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        const list = Array.isArray(data.pairs) ? data.pairs : [];
        setPairs(list);
        if (list[0]?.name) setSelected(list[0].name);
      })
      .catch((error: unknown) =>
        setOutput(error instanceof Error ? error.message : 'Error cargando pares')
      );
  }, []);

  const execute = async () => {
    setBusy(true);
    setOutput('');
    try {
      const taskId = `duo-ui-${Date.now()}`;
      const response = await authenticatedFetch('/api/v1/subagents/duo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task_id: taskId,
          task_type: 'duo',
          background: true,
          parameters: { duo: { pair: selected, max_rounds: 2 }, instruction },
        }),
      });
      const submitted = await response.json();
      if (!response.ok) throw new Error(submitted.error || `HTTP ${response.status}`);
      for (let attempt = 0; attempt < 180; attempt++) {
        const poll = await authenticatedFetch(
          `/api/v1/subagents/tasks/${encodeURIComponent(taskId)}`
        );
        const task = await poll.json();
        if (!['running', 'queued'].includes(task.status)) {
          setOutput(JSON.stringify(task.response?.result || task, null, 2));
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      setOutput('El debate excedió el timeout de polling');
    } catch (error) {
      setOutput(error instanceof Error ? error.message : 'Error ejecutando dúo');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 p-3">
      <h2 className="text-sm font-semibold text-slate-100">Duo Playground</h2>
      <select
        value={selected}
        onChange={(event) => setSelected(event.target.value)}
        className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
      >
        {pairs.map((pair) => (
          <option key={pair.name} value={pair.name}>
            {pair.name}
          </option>
        ))}
      </select>
      <textarea
        value={instruction}
        onChange={(event) => setInstruction(event.target.value)}
        placeholder="Instrucción verificable..."
        className="h-24 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
      />
      <button
        type="button"
        disabled={busy || !selected}
        onClick={() => void execute()}
        className="rounded bg-violet-600 px-3 py-2 text-xs text-white disabled:opacity-50"
      >
        {busy ? 'Debatiendo...' : 'Ejecutar dúo'}
      </button>
      {output && (
        <pre className="max-h-96 overflow-auto rounded border border-slate-800 bg-slate-950 p-3 text-xs text-slate-300">
          {output}
        </pre>
      )}
    </div>
  );
}
