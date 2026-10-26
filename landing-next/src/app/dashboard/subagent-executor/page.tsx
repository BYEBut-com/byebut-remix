'use client';

import { useState, useEffect, useCallback } from 'react';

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
  const [activeTab, setActiveTab] = useState<
    'overview' | 'tasks' | 'blockchain' | 'co2' | 'ecosystem'
  >('overview');

  const runAllRoadmaps = useCallback(async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/subagents/executor/run-all-roadmaps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(
          body?.error ?? `La ejecución no está disponible (HTTP ${res.status}).`
        );
      }
      const data = await res.json();
      setResponse(data);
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
              La ejecución autónoma aún no está integrada; este panel no simula tareas.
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
              <>Consultar disponibilidad de ejecución</>
            )}
          </button>
        </div>
      </div>

      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '2rem 2.5rem' }}>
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
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🚀</div>
            <p style={{ fontSize: '1.1rem', marginBottom: '0.5rem', color: '#94a3b8' }}>
              Presiona <strong style={{ color: '#a5b4fc' }}>Ejecutar Todos los Roadmaps</strong>{' '}
              para comenzar
            </p>
            <p style={{ fontSize: '0.875rem' }}>
              Los 3 roadmaps (Blockchain L1, CO2 & ESG, Digital Ecosystem) se ejecutarán en paralelo
              con sandbox git y auto-commit de cada mutación exitosa.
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
              Ejecutando 3 roadmaps en paralelo...
            </p>
            <p style={{ color: '#475569', fontSize: '0.875rem' }}>
              TaskRouter → CodeMutator → GitSandbox → FeedbackCollector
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
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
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
