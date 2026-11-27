'use client';

import { useState, useEffect, useCallback } from 'react';
import { authenticatedFetch } from '@/lib/api';

interface TaskExecutionRecord {
  task_id: string;
  roadmap: string;
  description: string;
  assigned_agent: string | null;
  status:
    string | { Completed?: boolean; Failed?: { reason: string }; Assigned?: { agent_id: string } };
  git_commit_hash?: string;
  sandbox_branch?: string;
  started_at?: string;
  completed_at?: string;
  duration_ms?: number;
  /** Populated by executor_engine when code execution ran in a Git sandbox */
  code_execution_result?: {
    git_commit_hash?: string;
    sandbox_branch?: string;
    success?: boolean;
    output?: string;
  };
}

interface ExecutorEngineMetrics {
  total_tasks: number;
  completed_tasks: number;
  failed_tasks: number;
  in_progress_tasks: number;
  queued_tasks: number;
  tasks_by_roadmap: Record<string, number>;
  commits_created: number;
  last_updated: string;
}

interface ExecutorResponse {
  status: string;
  tasks_processed: number;
  metrics: ExecutorEngineMetrics;
  records: TaskExecutionRecord[];
}

// ── Estado real del swarm (:8084) — endpoints que SÍ responden ──────────
// El roadmap executor está archivado (_attic) y devuelve 501 honesto;
// en su lugar el panel muestra verdict + capacity del subagent orchestrator.

interface SwarmVerdict {
  verdict?: string;
  reasons?: string[];
  pending_approvals?: number;
  power_mode?: string;
}

interface CapacityAgent {
  name?: string;
  agent?: string;
  executions?: number;
  prediction?: { mae?: number };
}

interface SwarmCapacity {
  agents_registered?: number;
  agents_with_data?: number;
  agents?: CapacityAgent[];
}

interface SwarmState {
  verdict: SwarmVerdict | null;
  capacity: SwarmCapacity | null;
  loading: boolean;
  error: string | null;
}

const VERDICT_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  green: { bg: 'rgba(16,185,129,0.08)', border: 'rgba(16,185,129,0.3)', text: '#6ee7b7' },
  yellow: { bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.3)', text: '#fcd34d' },
  red: { bg: 'rgba(239,68,68,0.08)', border: 'rgba(239,68,68,0.3)', text: '#fca5a5' },
};

function isNotImplementedError(status: number, body: unknown): boolean {
  if (status === 501) return true;
  const code =
    body && typeof body === 'object'
      ? String((body as { error_code?: unknown }).error_code ?? '')
      : '';
  return code.includes('NOT_IMPLEMENTED');
}

const ROADMAP_COLORS: Record<string, { bg: string; border: string; text: string; dot: string }> = {
  BlockchainL1: {
    bg: 'rgba(99,102,241,0.08)',
    border: 'rgba(99,102,241,0.25)',
    text: '#a5b4fc',
    dot: '#6366f1',
  },
  Co2Esg: {
    bg: 'rgba(16,185,129,0.08)',
    border: 'rgba(16,185,129,0.25)',
    text: '#6ee7b7',
    dot: '#10b981',
  },
  DigitalEcosystem: {
    bg: 'rgba(245,158,11,0.08)',
    border: 'rgba(245,158,11,0.25)',
    text: '#fcd34d',
    dot: '#f59e0b',
  },
};

function statusLabel(status: TaskExecutionRecord['status']): { label: string; color: string } {
  if (typeof status === 'string') {
    const map: Record<string, { label: string; color: string }> = {
      Queued: { label: '⏳ En Cola', color: '#94a3b8' },
      Completed: { label: '✅ Completado', color: '#10b981' },
      InProgress: { label: '⚡ En Progreso', color: '#f59e0b' },
      Skipped: { label: '⏭ Saltado', color: '#64748b' },
    };
    return map[status] ?? { label: status, color: '#94a3b8' };
  }
  if ('Failed' in status)
    return { label: `❌ Fallido: ${(status as any).Failed?.reason ?? ''}`, color: '#ef4444' };
  if ('Completed' in status) return { label: '✅ Completado', color: '#10b981' };
  if ('Assigned' in status)
    return { label: `📌 Asignado: ${(status as any).Assigned?.agent_id ?? ''}`, color: '#8b5cf6' };
  return { label: JSON.stringify(status), color: '#94a3b8' };
}

export default function SubagentExecutorDashboard() {
  const [running, setRunning] = useState(false);
  const [response, setResponse] = useState<ExecutorResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [engineNote, setEngineNote] = useState<string | null>(null);
  const [swarm, setSwarm] = useState<SwarmState>({
    verdict: null,
    capacity: null,
    loading: true,
    error: null,
  });
  const [activeTab, setActiveTab] = useState<
    'overview' | 'tasks' | 'blockchain' | 'co2' | 'ecosystem'
  >('overview');

  // Estado real del swarm — GETs que sí responden en :8084 vía Express.
  const loadSwarm = useCallback(async () => {
    setSwarm((s) => ({ ...s, loading: true, error: null }));
    try {
      const [verdictRes, capacityRes] = await Promise.all([
        authenticatedFetch('/api/v1/subagents/verdict'),
        authenticatedFetch('/api/v1/autonomous-rust/capacity'),
      ]);
      const verdictBody: unknown = await verdictRes.json().catch(() => null);
      const capacityBody: unknown = await capacityRes.json().catch(() => null);
      const failures: string[] = [];
      if (!verdictRes.ok) failures.push(`verdict HTTP ${verdictRes.status}`);
      if (!capacityRes.ok) failures.push(`capacity HTTP ${capacityRes.status}`);
      setSwarm({
        verdict: verdictRes.ok ? (verdictBody as SwarmVerdict) : null,
        capacity: capacityRes.ok ? (capacityBody as SwarmCapacity) : null,
        loading: false,
        error: failures.length
          ? `No se pudo consultar parte del swarm: ${failures.join(', ')}`
          : null,
      });
    } catch (e) {
      setSwarm({
        verdict: null,
        capacity: null,
        loading: false,
        error: e instanceof Error ? e.message : 'Error consultando el swarm',
      });
    }
  }, []);

  useEffect(() => {
    void loadSwarm();
  }, [loadSwarm]);

  const runAllRoadmaps = useCallback(async () => {
    setRunning(true);
    setError(null);
    setEngineNote(null);
    try {
      // Endpoint honesto: autonomous-rust responde 501 con error_code
      // AUTONOMOUS_EXECUTOR_NOT_IMPLEMENTED (engine archivado en _attic).
      const res = await authenticatedFetch('/api/v1/autonomous-rust/executor/run-all-roadmaps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const body: unknown = await res.json().catch(() => null);
      if (isNotImplementedError(res.status, body)) {
        setEngineNote(
          'Motor de ejecución no disponible: el roadmap executor está archivado (_attic) en el sidecar Rust y el endpoint responde 501 honesto. No hay tareas que ejecutar ni métricas de ejecución que mostrar.'
        );
        return;
      }
      if (!res.ok) {
        const errBody = body as { error?: string } | null;
        throw new Error(errBody?.error ?? `La ejecución no está disponible (HTTP ${res.status}).`);
      }
      setResponse(body as ExecutorResponse);
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : 'Ocurrió un error inesperado.');
    } finally {
      setRunning(false);
    }
  }, []);

  const filteredByRoadmap = (roadmap: string) =>
    (response?.records ?? []).filter((r) => r.roadmap === roadmap);

  const metrics = response?.metrics;

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#0b0f19',
        color: '#e2e8f0',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      {/* Header */}
      <div
        style={{
          background: 'linear-gradient(135deg, #1e1b4b 0%, #0f172a 50%, #0b0f19 100%)',
          borderBottom: '1px solid rgba(99,102,241,0.2)',
          padding: '2rem 2.5rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            maxWidth: 1400,
            margin: '0 auto',
          }}
        >
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                marginBottom: '0.5rem',
              }}
            >
              <span style={{ fontSize: '1.75rem' }}>🤖</span>
              <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: '#e0e7ff' }}>
                Estado del executor de subagentes
              </h1>
            </div>
            <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.875rem' }}>
              El motor de ejecución de roadmaps está archivado; este panel muestra el estado real
              del swarm de subagentes.
            </p>
          </div>
          <button
            onClick={runAllRoadmaps}
            disabled={running}
            style={{
              background: running
                ? 'rgba(99,102,241,0.3)'
                : 'linear-gradient(135deg, #6366f1, #8b5cf6)',
              border: 'none',
              borderRadius: '0.75rem',
              color: '#fff',
              cursor: running ? 'not-allowed' : 'pointer',
              fontSize: '0.9rem',
              fontWeight: 600,
              padding: '0.75rem 1.75rem',
              transition: 'all 0.3s ease',
              boxShadow: running ? 'none' : '0 4px 20px rgba(99,102,241,0.4)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            {running ? (
              <>
                <span style={{ display: 'inline-block', animation: 'spin 1s linear infinite' }}>
                  ⚙️
                </span>
                Consultando disponibilidad...
              </>
            ) : (
              <>Verificar disponibilidad de ejecución</>
            )}
          </button>
        </div>
      </div>

      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '2rem 2.5rem' }}>
        {/* Motor archivado — estado honesto, no error */}
        {engineNote && (
          <div
            style={{
              background: 'rgba(245,158,11,0.08)',
              border: '1px solid rgba(245,158,11,0.3)',
              borderRadius: '0.75rem',
              padding: '1rem 1.5rem',
              marginBottom: '1.5rem',
              color: '#fcd34d',
              fontSize: '0.875rem',
            }}
          >
            ⚠️ {engineNote}
          </div>
        )}

        {/* Estado real del swarm (:8084) — verdict + capacity */}
        <div
          style={{
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '1rem',
            padding: '1.5rem',
            marginBottom: '2rem',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '1rem',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: '#e0e7ff' }}>
              Estado real del swarm de subagentes
            </h2>
            <button
              onClick={() => void loadSwarm()}
              disabled={swarm.loading}
              style={{
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: '0.5rem',
                color: '#94a3b8',
                cursor: swarm.loading ? 'wait' : 'pointer',
                fontSize: '0.75rem',
                padding: '0.35rem 0.75rem',
              }}
            >
              {swarm.loading ? 'Consultando…' : 'Actualizar'}
            </button>
          </div>

          {swarm.loading && !swarm.verdict && !swarm.capacity && (
            <p style={{ color: '#475569', fontSize: '0.85rem', margin: 0 }}>
              Consultando verdict y capacity del sidecar :8084…
            </p>
          )}
          {swarm.error && (
            <p style={{ color: '#fca5a5', fontSize: '0.8rem', margin: '0 0 0.75rem' }}>
              {swarm.error}
            </p>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '1rem',
            }}
          >
            {/* Verdict */}
            <div
              style={{
                background: swarm.verdict
                  ? (
                      VERDICT_COLORS[swarm.verdict.verdict ?? ''] ?? {
                        bg: 'rgba(148,163,184,0.08)',
                        border: 'rgba(148,163,184,0.25)',
                        text: '#cbd5e1',
                      }
                    ).bg
                  : 'rgba(255,255,255,0.03)',
                border: `1px solid ${
                  swarm.verdict
                    ? (
                        VERDICT_COLORS[swarm.verdict.verdict ?? ''] ?? {
                          border: 'rgba(148,163,184,0.25)',
                        }
                      ).border
                    : 'rgba(255,255,255,0.08)'
                }`,
                borderRadius: '0.75rem',
                padding: '1rem 1.25rem',
              }}
            >
              <div
                style={{
                  fontSize: '0.7rem',
                  color: '#64748b',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  marginBottom: '0.5rem',
                }}
              >
                Verdict del sistema (:8084)
              </div>
              {swarm.verdict ? (
                <>
                  <div
                    style={{
                      fontSize: '1.4rem',
                      fontWeight: 700,
                      color: (
                        VERDICT_COLORS[swarm.verdict.verdict ?? ''] ?? {
                          text: '#cbd5e1',
                        }
                      ).text,
                      textTransform: 'uppercase',
                    }}
                  >
                    {swarm.verdict.verdict ?? 'desconocido'}
                  </div>
                  {swarm.verdict.reasons && swarm.verdict.reasons.length > 0 && (
                    <ul
                      style={{
                        margin: '0.5rem 0 0',
                        paddingLeft: '1.1rem',
                        color: '#94a3b8',
                        fontSize: '0.78rem',
                      }}
                    >
                      {swarm.verdict.reasons.slice(0, 4).map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}
                  {typeof swarm.verdict.pending_approvals === 'number' && (
                    <p style={{ margin: '0.5rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                      Aprobaciones pendientes: {swarm.verdict.pending_approvals}
                      {swarm.verdict.power_mode ? ` · power: ${swarm.verdict.power_mode}` : ''}
                    </p>
                  )}
                </>
              ) : (
                <p style={{ color: '#475569', fontSize: '0.8rem', margin: 0 }}>
                  {swarm.loading ? 'Consultando…' : 'Sin datos de verdict.'}
                </p>
              )}
            </div>

            {/* Capacity */}
            <div
              style={{
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '0.75rem',
                padding: '1rem 1.25rem',
              }}
            >
              <div
                style={{
                  fontSize: '0.7rem',
                  color: '#64748b',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  marginBottom: '0.5rem',
                }}
              >
                Capacity del event bus (:8084)
              </div>
              {swarm.capacity ? (
                <>
                  <div style={{ display: 'flex', gap: '1.5rem', marginBottom: '0.5rem' }}>
                    <div>
                      <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#e0e7ff' }}>
                        {swarm.capacity.agents_registered ?? '—'}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>agentes</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#6ee7b7' }}>
                        {swarm.capacity.agents_with_data ?? '—'}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>con datos</div>
                    </div>
                  </div>
                  {Array.isArray(swarm.capacity.agents) && swarm.capacity.agents.length > 0 && (
                    <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                      Top ejecuciones:{' '}
                      {[...swarm.capacity.agents]
                        .sort((a, b) => (b.executions ?? 0) - (a.executions ?? 0))
                        .slice(0, 3)
                        .map((a) => `${a.name ?? a.agent ?? '?'} (${a.executions ?? 0})`)
                        .join(' · ')}
                    </p>
                  )}
                </>
              ) : (
                <p style={{ color: '#475569', fontSize: '0.8rem', margin: 0 }}>
                  {swarm.loading ? 'Consultando…' : 'Sin datos de capacity.'}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div
            style={{
              background: 'rgba(239,68,68,0.1)',
              border: '1px solid rgba(239,68,68,0.3)',
              borderRadius: '0.75rem',
              padding: '1rem 1.5rem',
              marginBottom: '1.5rem',
              color: '#fca5a5',
              fontSize: '0.875rem',
            }}
          >
            ❌ {error}
          </div>
        )}

        {/* Métricas rápidas */}
        {metrics && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: '1rem',
              marginBottom: '2rem',
            }}
          >
            {[
              { label: 'Total Tareas', value: metrics.total_tasks, icon: '📋', color: '#94a3b8' },
              {
                label: 'Completadas',
                value: metrics.completed_tasks,
                icon: '✅',
                color: '#10b981',
              },
              { label: 'Fallidas', value: metrics.failed_tasks, icon: '❌', color: '#ef4444' },
              {
                label: 'En Progreso',
                value: metrics.in_progress_tasks,
                icon: '⚡',
                color: '#f59e0b',
              },
              { label: 'En Cola', value: metrics.queued_tasks, icon: '⏳', color: '#94a3b8' },
              {
                label: 'Git Commits',
                value: metrics.commits_created,
                icon: '📦',
                color: '#6366f1',
              },
            ].map((m) => (
              <div
                key={m.label}
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '0.875rem',
                  padding: '1.25rem',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>{m.icon}</div>
                <div style={{ fontSize: '1.75rem', fontWeight: 700, color: m.color }}>
                  {m.value}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
                  {m.label}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          {(
            [
              { id: 'overview', label: '📊 Overview' },
              { id: 'tasks', label: '📋 Todas las Tareas' },
              { id: 'blockchain', label: '🔗 Blockchain L1' },
              { id: 'co2', label: '🌱 CO2 & ESG' },
              { id: 'ecosystem', label: '🌐 Ecosystem' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                background:
                  activeTab === tab.id ? 'rgba(99,102,241,0.2)' : 'rgba(255,255,255,0.04)',
                border:
                  activeTab === tab.id
                    ? '1px solid rgba(99,102,241,0.5)'
                    : '1px solid rgba(255,255,255,0.08)',
                borderRadius: '0.625rem',
                color: activeTab === tab.id ? '#a5b4fc' : '#64748b',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontWeight: activeTab === tab.id ? 600 : 400,
                padding: '0.5rem 1rem',
                transition: 'all 0.2s ease',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        {!response && !running && !error && (
          <div
            style={{
              textAlign: 'center',
              padding: '4rem',
              color: '#475569',
              background: 'rgba(255,255,255,0.02)',
              border: '1px dashed rgba(255,255,255,0.08)',
              borderRadius: '1rem',
            }}
          >
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🗄️</div>
            <p style={{ fontSize: '1.1rem', marginBottom: '0.5rem', color: '#94a3b8' }}>
              El motor de ejecución de roadmaps está{' '}
              <strong style={{ color: '#fcd34d' }}>archivado</strong> (engine en{' '}
              <code>_attic/</code> del sidecar Rust — responde 501 honesto).
            </p>
            <p style={{ fontSize: '0.875rem' }}>
              No hay tareas ni métricas de ejecución que mostrar. El estado real del swarm (verdict,
              capacity) está arriba; usa{' '}
              <strong style={{ color: '#a5b4fc' }}>Verificar disponibilidad</strong> para confirmar
              el 501.
            </p>
          </div>
        )}

        {running && (
          <div
            style={{
              textAlign: 'center',
              padding: '4rem',
              background: 'rgba(99,102,241,0.05)',
              border: '1px solid rgba(99,102,241,0.15)',
              borderRadius: '1rem',
            }}
          >
            <div
              style={{
                fontSize: '2.5rem',
                marginBottom: '1rem',
                animation: 'pulse 1.5s ease-in-out infinite',
              }}
            >
              ⚙️
            </div>
            <p style={{ color: '#a5b4fc', fontSize: '1rem', fontWeight: 600 }}>
              Verificando disponibilidad del motor…
            </p>
            <p style={{ color: '#475569', fontSize: '0.875rem' }}>
              POST /api/v1/autonomous-rust/executor/run-all-roadmaps
            </p>
          </div>
        )}

        {/* Tab: Overview */}
        {response && activeTab === 'overview' && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: '1.5rem',
            }}
          >
            {Object.entries(ROADMAP_COLORS).map(([roadmap, colors]) => {
              const tasks = filteredByRoadmap(roadmap);
              const done = tasks.filter((t) => {
                const s = statusLabel(t.status);
                return s.label.includes('Completado');
              }).length;
              const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
              return (
                <div
                  key={roadmap}
                  style={{
                    background: colors.bg,
                    border: `1px solid ${colors.border}`,
                    borderRadius: '1rem',
                    padding: '1.5rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '1rem',
                    }}
                  >
                    <h3
                      style={{ margin: 0, color: colors.text, fontSize: '1rem', fontWeight: 600 }}
                    >
                      {roadmap === 'BlockchainL1'
                        ? '🔗 Blockchain L1'
                        : roadmap === 'Co2Esg'
                          ? '🌱 CO2 & ESG'
                          : '🌐 Digital Ecosystem'}
                    </h3>
                    <span style={{ color: colors.text, fontSize: '1.25rem', fontWeight: 700 }}>
                      {pct}%
                    </span>
                  </div>
                  <div
                    style={{
                      background: 'rgba(0,0,0,0.3)',
                      borderRadius: '9999px',
                      height: 8,
                      marginBottom: '0.75rem',
                    }}
                  >
                    <div
                      style={{
                        background: colors.dot,
                        borderRadius: '9999px',
                        height: '100%',
                        width: `${pct}%`,
                        transition: 'width 0.8s ease',
                        boxShadow: `0 0 8px ${colors.dot}`,
                      }}
                    />
                  </div>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.8rem' }}>
                    {done}/{tasks.length} tareas completadas
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* Tab: Todas las tareas */}
        {response && activeTab === 'tasks' && <TaskTable records={response.records} />}

        {/* Tab: Por roadmap */}
        {response && activeTab === 'blockchain' && (
          <TaskTable records={filteredByRoadmap('BlockchainL1')} />
        )}
        {response && activeTab === 'co2' && <TaskTable records={filteredByRoadmap('Co2Esg')} />}
        {response && activeTab === 'ecosystem' && (
          <TaskTable records={filteredByRoadmap('DigitalEcosystem')} />
        )}
      </div>

      <style>{`
                @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:0.5; } }
      `}</style>
    </div>
  );
}

function TaskTable({ records }: { records: TaskExecutionRecord[] }) {
  if (!records.length) {
    return (
      <div style={{ textAlign: 'center', color: '#475569', padding: '3rem' }}>
        Sin tareas en este roadmap.
      </div>
    );
  }
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            {['ID', 'Descripción', 'Agente', 'Estado', 'Commit', 'Duración (ms)'].map((h) => (
              <th
                key={h}
                style={{
                  textAlign: 'left',
                  padding: '0.75rem 1rem',
                  color: '#64748b',
                  fontWeight: 600,
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {records.map((r) => {
            const { label, color } = statusLabel(r.status);
            return (
              <tr key={r.task_id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <td style={{ padding: '0.75rem 1rem', color: '#94a3b8', fontFamily: 'monospace' }}>
                  {r.task_id}
                </td>
                <td style={{ padding: '0.75rem 1rem', color: '#e2e8f0', maxWidth: 300 }}>
                  {r.description}
                </td>
                <td
                  style={{
                    padding: '0.75rem 1rem',
                    color: '#94a3b8',
                    fontFamily: 'monospace',
                    fontSize: '0.8rem',
                  }}
                >
                  {r.assigned_agent ?? '—'}
                </td>
                <td style={{ padding: '0.75rem 1rem' }}>
                  <span style={{ color, fontSize: '0.8rem' }}>{label}</span>
                </td>
                <td
                  style={{
                    padding: '0.75rem 1rem',
                    color: '#6366f1',
                    fontFamily: 'monospace',
                    fontSize: '0.8rem',
                  }}
                >
                  {r.code_execution_result?.git_commit_hash ?? '—'}
                </td>
                <td style={{ padding: '0.75rem 1rem', color: '#94a3b8' }}>
                  {r.duration_ms != null ? r.duration_ms.toLocaleString() : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
