export type EvidenceLevel = 'observed' | 'inferred' | 'proposed' | 'validated';

export type LocalRustEvidence = {
  subject: string;
  level: EvidenceLevel;
  source: string;
  status: string;
  observedAt: string;
};

export type LocalRustSummary = {
  readOnly: boolean;
  observedAt: string;
  metrics: {
    observed: number;
    inferred: number;
    proposed: number;
    validated: number;
  };
  notes: string[];
  evidence: LocalRustEvidence[];
  connectors: Array<{ id: string; kind: string; status: string; source: string }>;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function safeText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 120) : fallback;
}

export function ingestLocalRustEvidence(
  payload: unknown,
  observedAt = new Date().toISOString()
): LocalRustSummary {
  const controlPlane = asRecord(payload) ?? {};
  const tools = new Set(
    (Array.isArray(controlPlane.tools) ? controlPlane.tools : [])
      .slice(0, 100)
      .filter((tool): tool is string => typeof tool === 'string')
      .map((tool) => tool.toLowerCase())
  );
  const connectors = (Array.isArray(controlPlane.connectors) ? controlPlane.connectors : [])
    .slice(0, 100)
    .map(asRecord)
    .filter((connector): connector is Record<string, unknown> => connector !== null)
    .map((connector) => ({
      id: safeText(connector.id, 'unknown'),
      kind: safeText(connector.kind, 'connector'),
      status: safeText(connector.status, 'unknown'),
      source: safeText(connector.source, 'local'),
    }));
  const evidence: LocalRustEvidence[] = connectors.map((connector) => ({
    subject: connector.id,
    level: 'observed',
    source: 'rust-sidecar/control-plane',
    status: connector.status,
    observedAt,
  }));

  return {
    readOnly:
      !tools.has('shell_execute') &&
      !tools.has('command_executor') &&
      !tools.has('file_write') &&
      !tools.has('external_write'),
    observedAt,
    metrics: {
      observed: evidence.length,
      inferred: 0,
      proposed: 0,
      validated: 0,
    },
    notes: [
      'La captura solo se conserva en memoria mientras esta vista está abierta.',
      'Los datos reflejan lo reportado por el control-plane; no son una validación independiente.',
    ],
    evidence,
    connectors,
  };
}
