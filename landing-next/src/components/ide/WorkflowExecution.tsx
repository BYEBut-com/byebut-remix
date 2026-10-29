'use client';

import { useEffect, useMemo, useState } from 'react';
import { isFeatureEnabled } from '@/lib/featureFlags';
import {
  formatAnalysisResult,
  readCustomWorkflows,
  readWorkflowHistory,
  recordWorkflowRun,
  requestWorkflowAnalysis,
  writeCustomWorkflows,
  type WorkflowDefinition,
  type WorkflowRunRecord,
} from './workflowAnalytics';

const PREDEFINED_WORKFLOWS: WorkflowDefinition[] = [
  {
    id: 'new-feature',
    name: 'Nuevo feature',
    description: 'Planificar el trabajo de extremo a extremo antes de ejecutarlo.',
    stages: ['Definir alcance', 'Diseñar implementación', 'Validar con pruebas'],
    custom: false,
  },
  {
    id: 'debug-production',
    name: 'Diagnóstico de errores',
    description: 'Ordenar la investigación y validación de un error reportado.',
    stages: ['Reproducir el error', 'Identificar causa', 'Validar una corrección'],
    custom: false,
  },
  {
    id: 'safe-refactor',
    name: 'Refactor seguro',
    description: 'Planificar un refactor conservando comportamiento y cobertura.',
    stages: ['Analizar contrato', 'Proponer cambio acotado', 'Verificar regresiones'],
    custom: false,
  },
  {
    id: 'optimize-performance',
    name: 'Optimización de rendimiento',
    description: 'Planificar una mejora que pueda medirse antes y después.',
    stages: ['Establecer medición base', 'Localizar el costo', 'Verificar el resultado'],
    custom: false,
  },
  {
    id: 'clean-debt',
    name: 'Deuda técnica',
    description: 'Priorizar deuda con impacto y criterios verificables.',
    stages: ['Identificar evidencia', 'Priorizar riesgo', 'Definir aceptación'],
    custom: false,
  },
];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
}

export function WorkflowExecution() {
  const featureEnabled = isFeatureEnabled('PREDEFINED_WORKFLOWS');
  const executionUiEnabled = isFeatureEnabled('WORKFLOW_EXECUTION_UI');
  const builderEnabled = isFeatureEnabled('CUSTOM_WORKFLOW_BUILDER');
  const workflowAgentEnabled = isFeatureEnabled('WORKFLOW_AGENT_INTEGRATION');
  const analyticsEnabled = isFeatureEnabled('WORKFLOW_ANALYTICS');
  const [customWorkflows, setCustomWorkflows] = useState<WorkflowDefinition[]>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | null>(null);
  const [workflowName, setWorkflowName] = useState('');
  const [workflowDescription, setWorkflowDescription] = useState('');
  const [workflowStages, setWorkflowStages] = useState('');
  const [showBuilder, setShowBuilder] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [analysis, setAnalysis] = useState<{
    workflowName: string;
    result: string;
    durationMs: number;
  } | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [history, setHistory] = useState<WorkflowRunRecord[]>([]);

  useEffect(() => {
    try {
      setCustomWorkflows(readCustomWorkflows(window.localStorage));
      if (analyticsEnabled) setHistory(readWorkflowHistory(window.localStorage));
    } catch (error) {
      setStorageError(errorMessage(error));
    }
  }, [analyticsEnabled]);

  const workflows = useMemo(() => [...PREDEFINED_WORKFLOWS, ...customWorkflows], [customWorkflows]);
  const selectedWorkflow = workflows.find((workflow) => workflow.id === selectedWorkflowId) ?? null;

  const saveCustomWorkflow = () => {
    const name = workflowName.trim();
    const description = workflowDescription.trim();
    const stages = workflowStages
      .split(/\r?\n/)
      .map((stage) => stage.trim())
      .filter(Boolean);

    if (!name || !description || stages.length === 0 || stages.length > 8) {
      setRunError('Ingresá nombre, descripción y entre 1 y 8 etapas.');
      return;
    }

    const nextWorkflows = [
      ...customWorkflows,
      {
        id: `custom-${crypto.randomUUID()}`,
        name,
        description,
        stages,
        custom: true,
      },
    ];

    try {
      writeCustomWorkflows(window.localStorage, nextWorkflows);
      setCustomWorkflows(nextWorkflows);
      setSelectedWorkflowId(nextWorkflows.at(-1)?.id ?? null);
      setWorkflowName('');
      setWorkflowDescription('');
      setWorkflowStages('');
      setRunError(null);
      setStorageError(null);
      setShowBuilder(false);
    } catch (error) {
      setStorageError(errorMessage(error));
    }
  };

  const analyzeWorkflow = async (workflow: WorkflowDefinition) => {
    const description = [
      `Workflow: ${workflow.name}`,
      `Objetivo: ${workflow.description}`,
      'Etapas:',
      ...workflow.stages.map((stage, index) => `${index + 1}. ${stage}`),
    ].join('\n');

    const confirmed = window.confirm(
      `Enviar el nombre, la descripción y las etapas de "${workflow.name}" a WorkflowAgent para recibir sugerencias generales? No se enviará código de archivos ni se modificarán archivos.`
    );
    if (!confirmed) return;

    setIsRunning(true);
    setRunError(null);
    setAnalysis(null);
    const startedAt = Date.now();

    try {
      const response = await requestWorkflowAnalysis(description);
      const durationMs = Date.now() - startedAt;
      const nextAnalysis = {
        workflowName: workflow.name,
        result: formatAnalysisResult(response.result),
        durationMs,
      };
      setAnalysis(nextAnalysis);

      const record: WorkflowRunRecord = {
        id: response.task_id,
        workflowName: workflow.name,
        completedAt: new Date().toISOString(),
        succeeded: true,
        durationMs,
      };
      if (analyticsEnabled) {
        try {
          recordWorkflowRun(window.localStorage, record);
          setHistory(readWorkflowHistory(window.localStorage));
          setStorageError(null);
        } catch (error) {
          setStorageError(errorMessage(error));
        }
      }
    } catch (error) {
      setRunError(errorMessage(error));
      if (analyticsEnabled) {
        try {
          recordWorkflowRun(window.localStorage, {
            id: `failed-${crypto.randomUUID()}`,
            workflowName: workflow.name,
            completedAt: new Date().toISOString(),
            succeeded: false,
            durationMs: Date.now() - startedAt,
          });
          setHistory(readWorkflowHistory(window.localStorage));
        } catch (storageFailure) {
          setStorageError(errorMessage(storageFailure));
        }
      }
    } finally {
      setIsRunning(false);
    }
  };

  if (!featureEnabled) return null;

  return (
    <section className="space-y-3" aria-label="Workflows del IDE">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">Workflows</h2>
        {builderEnabled && (
          <button
            type="button"
            onClick={() => {
              setShowBuilder((visible) => !visible);
              setSelectedWorkflowId(null);
              setRunError(null);
            }}
            className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:border-slate-500 hover:text-white"
          >
            {showBuilder ? 'Cancelar' : 'Crear'}
          </button>
        )}
      </div>

      <p className="text-[10px] leading-relaxed text-amber-200/80">
        WorkflowAgent ofrece orientación genérica; no ejecuta etapas ni cambia archivos.
      </p>

      {storageError && (
        <p
          role="alert"
          className="rounded border border-amber-700/50 bg-amber-950/30 p-2 text-[10px] text-amber-200"
        >
          No se pudo guardar o leer el estado local: {storageError}
        </p>
      )}

      {showBuilder ? (
        <div className="space-y-2 rounded-lg border border-slate-700/60 bg-slate-900/50 p-3">
          <label className="block text-[10px] text-slate-300">
            Nombre
            <input
              value={workflowName}
              onChange={(event) => setWorkflowName(event.target.value)}
              maxLength={80}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
            />
          </label>
          <label className="block text-[10px] text-slate-300">
            Objetivo
            <textarea
              value={workflowDescription}
              onChange={(event) => setWorkflowDescription(event.target.value)}
              maxLength={500}
              rows={2}
              className="mt-1 w-full resize-y rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
            />
          </label>
          <label className="block text-[10px] text-slate-300">
            Etapas (una por línea; máximo 8)
            <textarea
              value={workflowStages}
              onChange={(event) => setWorkflowStages(event.target.value)}
              maxLength={1000}
              rows={4}
              className="mt-1 w-full resize-y rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
            />
          </label>
          <button
            type="button"
            onClick={saveCustomWorkflow}
            disabled={Boolean(storageError)}
            className="rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
          >
            Guardar workflow local
          </button>
          {runError && (
            <p role="alert" className="text-[10px] text-red-300">
              {runError}
            </p>
          )}
        </div>
      ) : selectedWorkflow ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setSelectedWorkflowId(null);
              setAnalysis(null);
              setRunError(null);
            }}
            className="text-xs text-slate-400 hover:text-white"
          >
            ← Volver a workflows
          </button>
          <div className="rounded-lg border border-slate-700/60 bg-slate-900/40 p-3">
            <h3 className="text-sm font-medium text-white">{selectedWorkflow.name}</h3>
            <p className="mt-1 text-xs text-slate-400">{selectedWorkflow.description}</p>
            <ol className="mt-3 list-decimal space-y-1 pl-4 text-[10px] text-slate-300">
              {selectedWorkflow.stages.map((stage) => (
                <li key={stage}>{stage}</li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => void analyzeWorkflow(selectedWorkflow)}
              disabled={isRunning || !workflowAgentEnabled || !executionUiEnabled}
              className="mt-4 w-full rounded bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:cursor-wait disabled:bg-slate-700"
            >
              {isRunning
                ? 'Consultando WorkflowAgent…'
                : !executionUiEnabled
                  ? 'Ejecución de workflows deshabilitada'
                  : workflowAgentEnabled
                    ? 'Solicitar sugerencias generales'
                    : 'Integración con WorkflowAgent deshabilitada'}
            </button>
          </div>

          {runError && (
            <p
              role="alert"
              className="rounded border border-red-700/50 bg-red-950/30 p-2 text-xs text-red-300"
            >
              {runError}
            </p>
          )}
          {analysis && (
            <div className="space-y-2 rounded-lg border border-emerald-800/50 bg-emerald-950/20 p-3">
              <div className="flex items-center justify-between text-[10px] text-emerald-200">
                <span>{analysis.workflowName} · respuesta recibida</span>
                <span>{analysis.durationMs} ms</span>
              </div>
              <p className="text-[10px] text-slate-400">
                Respuesta de WorkflowAgent. Es orientación genérica, no un análisis del repositorio.
              </p>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-[10px] text-slate-200">
                {analysis.result}
              </pre>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {workflows.map((workflow) => (
            <button
              key={workflow.id}
              type="button"
              onClick={() => {
                setSelectedWorkflowId(workflow.id);
                setAnalysis(null);
                setRunError(null);
              }}
              className="w-full rounded-lg border border-slate-700/50 bg-slate-800/40 p-3 text-left transition-colors hover:border-slate-600 hover:bg-slate-800/70"
            >
              <span className="block text-xs font-medium text-white">{workflow.name}</span>
              <span className="mt-1 block text-[10px] text-slate-400">{workflow.description}</span>
              {workflow.custom && (
                <span className="mt-2 inline-block rounded bg-blue-500/10 px-1.5 py-0.5 text-[9px] text-blue-300">
                  Personalizado · local
                </span>
              )}
            </button>
          ))}
          {workflows.length === 0 && (
            <p className="text-xs text-slate-500">Todavía no hay workflows guardados.</p>
          )}
          {analyticsEnabled && (
            <p className="pt-1 text-[10px] text-slate-500">
              Análisis locales guardados en este navegador: {history.length}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
