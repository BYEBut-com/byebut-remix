export const WORKFLOW_HISTORY_STORAGE_KEY = 'byebut.ide.workflow-history.v1';
export const CUSTOM_WORKFLOWS_STORAGE_KEY = 'byebut.ide.custom-workflows.v1';

export interface WorkflowRunRecord {
  id: string;
  workflowName: string;
  completedAt: string;
  succeeded: boolean;
  durationMs: number;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  stages: string[];
  custom: boolean;
}

export interface SubagentMetrics {
  registered_subagents: number;
  queue_depth: number;
  total_tasks_processed: number;
  successful_tasks: number;
  failed_tasks: number;
  success_rate: number;
  average_latency_ms: number;
  latency_by_subagent: Record<string, number>;
}

export interface WorkflowAnalysisResponse {
  success: true;
  task_id: string;
  subagent_name: string;
  result: unknown;
  execution_time_ms: number;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function readWorkflowHistory(storage: StorageLike): WorkflowRunRecord[] {
  const raw = storage.getItem(WORKFLOW_HISTORY_STORAGE_KEY);
  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('El historial local de workflows está dañado y no se pudo leer.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('El historial local de workflows tiene un formato inválido.');
  }

  return parsed.map((entry, index) => {
    if (
      !isRecord(entry) ||
      typeof entry.id !== 'string' ||
      typeof entry.workflowName !== 'string' ||
      typeof entry.completedAt !== 'string' ||
      typeof entry.succeeded !== 'boolean' ||
      !isFiniteNumber(entry.durationMs)
    ) {
      throw new Error(`El registro ${index + 1} del historial de workflows es inválido.`);
    }

    return {
      id: entry.id,
      workflowName: entry.workflowName,
      completedAt: entry.completedAt,
      succeeded: entry.succeeded,
      durationMs: entry.durationMs,
    };
  });
}

export function recordWorkflowRun(storage: StorageLike, record: WorkflowRunRecord): void {
  const history = readWorkflowHistory(storage);
  storage.setItem(
    WORKFLOW_HISTORY_STORAGE_KEY,
    JSON.stringify([...history, record].slice(-100))
  );
}

export function readCustomWorkflows(storage: StorageLike): WorkflowDefinition[] {
  const raw = storage.getItem(CUSTOM_WORKFLOWS_STORAGE_KEY);
  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Los workflows personalizados locales están dañados y no se pudieron leer.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Los workflows personalizados locales tienen un formato inválido.');
  }

  return parsed.map((entry, index) => {
    if (
      !isRecord(entry) ||
      typeof entry.id !== 'string' ||
      typeof entry.name !== 'string' ||
      typeof entry.description !== 'string' ||
      !Array.isArray(entry.stages) ||
      !entry.stages.every((stage) => typeof stage === 'string') ||
      entry.custom !== true
    ) {
      throw new Error(`El workflow personalizado ${index + 1} tiene un formato inválido.`);
    }

    return {
      id: entry.id,
      name: entry.name,
      description: entry.description,
      stages: entry.stages,
      custom: true,
    };
  });
}

export function writeCustomWorkflows(
  storage: StorageLike,
  workflows: WorkflowDefinition[]
): void {
  storage.setItem(CUSTOM_WORKFLOWS_STORAGE_KEY, JSON.stringify(workflows));
}

export function parseSubagentMetrics(value: unknown): SubagentMetrics {
  if (!isRecord(value) || !isRecord(value.latency_by_subagent)) {
    throw new Error('El sidecar devolvió métricas con un formato inválido.');
  }

  const numberFields = [
    'registered_subagents',
    'queue_depth',
    'total_tasks_processed',
    'successful_tasks',
    'failed_tasks',
    'success_rate',
    'average_latency_ms',
  ] as const satisfies readonly (keyof Omit<SubagentMetrics, 'latency_by_subagent'>)[];

  const readMetric = (field: (typeof numberFields)[number]): number => {
    const metric = value[field];
    if (!isFiniteNumber(metric)) {
      throw new Error(`El sidecar devolvió un valor inválido para ${field}.`);
    }
    return metric;
  };

  const latencyBySubagent: Record<string, number> = {};
  for (const [name, latency] of Object.entries(value.latency_by_subagent)) {
    if (!isFiniteNumber(latency)) {
      throw new Error(`El sidecar devolvió una latencia inválida para ${name}.`);
    }
    latencyBySubagent[name] = latency;
  }

  const metrics: SubagentMetrics = {
    registered_subagents: readMetric('registered_subagents'),
    queue_depth: readMetric('queue_depth'),
    total_tasks_processed: readMetric('total_tasks_processed'),
    successful_tasks: readMetric('successful_tasks'),
    failed_tasks: readMetric('failed_tasks'),
    success_rate: readMetric('success_rate'),
    average_latency_ms: readMetric('average_latency_ms'),
    latency_by_subagent: latencyBySubagent,
  };

  if (
    !Number.isInteger(metrics.registered_subagents) ||
    !Number.isInteger(metrics.queue_depth) ||
    !Number.isInteger(metrics.total_tasks_processed) ||
    !Number.isInteger(metrics.successful_tasks) ||
    !Number.isInteger(metrics.failed_tasks) ||
    metrics.registered_subagents < 0 ||
    metrics.queue_depth < 0 ||
    metrics.total_tasks_processed < 0 ||
    metrics.successful_tasks < 0 ||
    metrics.failed_tasks < 0 ||
    metrics.success_rate < 0 ||
    metrics.success_rate > 1 ||
    metrics.average_latency_ms < 0 ||
    Object.values(metrics.latency_by_subagent).some((latency) => latency < 0)
  ) {
    throw new Error('El sidecar devolvió métricas fuera de sus rangos permitidos.');
  }

  return metrics;
}

export async function requestWorkflowAnalysis(
  description: string,
  fetcher: typeof fetch = fetch
): Promise<WorkflowAnalysisResponse> {
  const trimmedDescription = description.trim();
  if (!trimmedDescription || trimmedDescription.length > 2000) {
    throw new Error('La descripción del workflow debe tener entre 1 y 2000 caracteres.');
  }

  const response = await fetcher('/api/v1/subagents/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      description: trimmedDescription,
      parameters: { source: 'ide-workflow-analysis' },
      priority: 1,
      required_capability: 'workflow_analysis',
    }),
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`El sidecar devolvió una respuesta no legible (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    const detail = isRecord(payload) && typeof payload.error === 'string' ? payload.error : null;
    throw new Error(detail ?? `El sidecar rechazó el análisis (HTTP ${response.status}).`);
  }

  if (
    !isRecord(payload) ||
    payload.success !== true ||
    typeof payload.task_id !== 'string' ||
    typeof payload.subagent_name !== 'string' ||
    !isFiniteNumber(payload.execution_time_ms) ||
    !('result' in payload)
  ) {
    const detail = isRecord(payload) && typeof payload.error === 'string' ? payload.error : null;
    throw new Error(detail ?? 'El sidecar no confirmó la ejecución de WorkflowAgent.');
  }

  return {
    success: true,
    task_id: payload.task_id,
    subagent_name: payload.subagent_name,
    result: payload.result,
    execution_time_ms: payload.execution_time_ms,
  };
}

export function formatAnalysisResult(result: unknown): string {
  if (typeof result === 'string') return result;
  return JSON.stringify(result, null, 2) ?? 'WorkflowAgent no devolvió contenido.';
}
