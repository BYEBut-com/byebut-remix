'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { authenticatedFetch } from '@/lib/api';

interface WorkflowStep {
  agent_name?: string;
  task_type?: string;
  parameters?: Record<string, unknown>;
  depends_on?: string[];
  required_capability?: string;
}

interface WorkflowPhase {
  name: string;
  steps: WorkflowStep[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalStringArray(value: unknown, field: string): string[] | undefined {
  if (value === undefined) return undefined;
  if (
    !Array.isArray(value) ||
    !value.every((item: unknown) => typeof item === 'string' && item.trim().length > 0)
  ) {
    throw new Error(`${field} debe ser una lista de textos no vacíos.`);
  }
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim());
}

function parseWorkflowPhases(source: string): WorkflowPhase[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source) as unknown;
  } catch {
    throw new Error('Las fases deben ser JSON válido.');
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Agregá al menos una fase.');
  }

  let totalSteps = 0;
  const phases = parsed.map((value, phaseIndex): WorkflowPhase => {
    if (!isRecord(value) || typeof value.name !== 'string' || !value.name.trim()) {
      throw new Error(`La fase ${phaseIndex + 1} necesita un nombre.`);
    }
    if (value.parallel !== undefined || value.depends_on !== undefined) {
      throw new Error(
        `La fase "${value.name}" no admite parallel ni depends_on; usa depends_on en cada paso.`
      );
    }
    if (!Array.isArray(value.steps) || value.steps.length === 0) {
      throw new Error(`La fase "${value.name}" necesita al menos un paso.`);
    }

    totalSteps += value.steps.length;
    const steps = value.steps.map((stepValue, stepIndex): WorkflowStep => {
      if (!isRecord(stepValue)) {
        throw new Error(`El paso ${stepIndex + 1} de "${value.name}" debe ser un objeto.`);
      }

      const step: WorkflowStep = {};
      for (const key of ['agent_name', 'task_type'] as const) {
        const fieldValue = stepValue[key];
        if (fieldValue !== undefined) {
          if (typeof fieldValue !== 'string' || !fieldValue.trim()) {
            throw new Error(`${key} del paso ${stepIndex + 1} debe ser un texto no vacío.`);
          }
          step[key] = fieldValue.trim();
        }
      }
      if (!step.agent_name && !step.task_type) {
        throw new Error(`El paso ${stepIndex + 1} debe indicar agent_name o task_type.`);
      }

      const parameters = stepValue.parameters;
      if (parameters !== undefined) {
        if (!isRecord(parameters)) {
          throw new Error(`parameters del paso ${stepIndex + 1} debe ser un objeto JSON.`);
        }
        step.parameters = parameters;
      }
      const dependsOn = optionalStringArray(stepValue.depends_on, 'depends_on');
      if (dependsOn) step.depends_on = dependsOn;

      const requiredCapability = stepValue.required_capability;
      if (requiredCapability !== undefined) {
        if (typeof requiredCapability !== 'string' || !requiredCapability.trim()) {
          throw new Error(`required_capability del paso ${stepIndex + 1} debe ser un texto.`);
        }
        step.required_capability = requiredCapability.trim();
      }

      return step;
    });

    return { name: value.name.trim(), steps };
  });

  if (totalSteps > 64) {
    throw new Error('El workflow no puede superar 64 pasos.');
  }

  const phaseIndexes = new Map<string, number>();
  phases.forEach((phase, phaseIndex) => {
    if (phaseIndexes.has(phase.name)) {
      throw new Error(`El nombre de fase "${phase.name}" debe ser único.`);
    }
    phaseIndexes.set(phase.name, phaseIndex);
  });
  phases.forEach((phase, phaseIndex) => {
    for (const step of phase.steps) {
      for (const dependency of step.depends_on ?? []) {
        const dependencyIndex = phaseIndexes.get(dependency);
        if (dependencyIndex === undefined || dependencyIndex >= phaseIndex) {
          throw new Error(
            `depends_on de "${phase.name}" debe referir a una fase anterior existente.`
          );
        }
      }
    }
  });

  return phases;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(`El servicio devolvió una respuesta inválida (HTTP ${response.status}).`);
  }
}

function responseError(payload: unknown, status: number): Error {
  if (isRecord(payload) && typeof payload.error === 'string') {
    return new Error(payload.error);
  }
  return new Error(`El servicio de workflows respondió HTTP ${status}.`);
}

export default function WorkflowBuilderPanel() {
  const [name, setName] = useState('');
  const [phasesJson, setPhasesJson] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<unknown>(null);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const execute = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setResult(null);

    if (!confirmed) {
      setError('Confirmá que querés ejecutar agentes reales.');
      return;
    }

    const workflowName = name.trim();
    if (!workflowName) {
      setError('Ingresá un nombre para el workflow.');
      return;
    }

    let phases: WorkflowPhase[];
    try {
      phases = parseWorkflowPhases(phasesJson);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Las fases del workflow son inválidas.');
      return;
    }

    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;
    setBusy(true);

    try {
      const submitted = await authenticatedFetch('/api/v1/subagents/workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: workflowName, phases, background: true }),
        signal: controller.signal,
      });
      const submission = await readJson(submitted);
      if (!submitted.ok) throw responseError(submission, submitted.status);
      if (!isRecord(submission) || typeof submission.task_id !== 'string') {
        throw new Error('El servicio aceptó el workflow sin devolver task_id.');
      }

      const taskId = submission.task_id;
      setResult(submission);
      for (let attempt = 0; attempt < 120; attempt += 1) {
        const response = await authenticatedFetch(
          `/api/v1/subagents/tasks/${encodeURIComponent(taskId)}`,
          { signal: controller.signal }
        );
        const task = await readJson(response);
        if (!response.ok) throw responseError(task, response.status);
        if (!isRecord(task) || typeof task.status !== 'string') {
          throw new Error('El servicio devolvió un estado de tarea inválido.');
        }
        setResult(task);
        if (task.status !== 'running' && task.status !== 'queued') return;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      setResult({
        task_id: taskId,
        status: 'running',
        note: 'El sondeo terminó; la tarea puede seguir activa.',
      });
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      setError(cause instanceof Error ? cause.message : 'No se pudo ejecutar el workflow.');
    } finally {
      setBusy(false);
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  };

  return (
    <section className="space-y-3 rounded-lg border border-slate-700/60 bg-slate-900/40 p-3" aria-label="Workflow builder">
      <header>
        <h2 className="text-sm font-semibold text-slate-100">Workflow Builder · ejecución real</h2>
        <p className="mt-1 text-[10px] leading-relaxed text-amber-200/80">
          Envía las fases al swarm. Los agentes pueden modificar archivos según las tareas configuradas.
          No incluyas secretos ni datos sensibles en el JSON.
        </p>
      </header>

      <form className="space-y-3" onSubmit={(event) => void execute(event)}>
        <label className="block text-xs text-slate-300">
          Nombre
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            required
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
          />
        </label>
        <label className="block text-xs text-slate-300">
          Fases (JSON; las dependencias de pasos apuntan a fases anteriores)
          <textarea
            value={phasesJson}
            onChange={(event) => setPhasesJson(event.target.value)}
            placeholder={'[{"name":"Revisión","steps":[{"agent_name":"...","task_type":"...","parameters":{}}]}]'}
            maxLength={12000}
            rows={8}
            required
            spellCheck={false}
            className="mt-1 w-full resize-y rounded border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-[10px] text-slate-100"
          />
          <span className="mt-1 block text-[10px] text-slate-500">
            No uses parallel ni depends_on en la fase: el endpoint todavía no los aplica.
          </span>
        </label>
        <label className="flex items-start gap-2 text-[10px] text-slate-300">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="mt-0.5"
          />
          Confirmo la ejecución del workflow y sus posibles cambios en el workspace.
        </label>
        <button
          type="submit"
          disabled={busy || !confirmed}
          className="rounded bg-violet-600 px-3 py-2 text-xs font-medium text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? 'Ejecutando y verificando…' : 'Ejecutar workflow'}
        </button>
      </form>

      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
      {result !== null && (
        <pre aria-live="polite" className="max-h-80 overflow-auto rounded border border-slate-800 bg-slate-950 p-3 text-[10px] text-slate-300">
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </section>
  );
}
