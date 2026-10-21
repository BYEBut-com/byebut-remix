'use client';

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Bot,
  Video,
  Image as ImageIcon,
  ShieldCheck,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertCircle,
  Cpu,
  Layers,
  Send,
  RefreshCw,
  Sliders,
  Check,
  X,
} from 'lucide-react';

interface WorkflowStep {
  step_name: string;
  status: string;
  duration_ms: number;
  detail: any;
}

interface OrchestratorResponse {
  session_id: string;
  intent: {
    intent: string;
    confidence: number;
    detected_domain: string;
    entities: string[];
    requires_human_approval: boolean;
    sovereign_capable: boolean;
  };
  execution_result: {
    message: string;
    steps: WorkflowStep[];
    artifacts: string[];
    metrics: any;
  };
  pending_approval_id?: string;
  latency_ms: number;
  sovereign_local: boolean;
}

interface PendingApproval {
  id: string;
  title: string;
  description: string;
  domain: string;
  risk_level: string;
  payload: any;
  status: string;
  created_at: string;
}

export default function AiOrchestratorDashboard() {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<OrchestratorResponse | null>(null);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([]);
  const [autoApprove, setAutoApprove] = useState(false);
  const [selectedDomain, setSelectedDomain] = useState('general');

  const fetchPendingApprovals = async () => {
    try {
      const res = await fetch('/api/v1/ai/pending-approvals');
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setPendingApprovals(json.data);
      }
    } catch (e) {
      console.error('Error fetching pending approvals:', e);
    }
  };

  useEffect(() => {
    fetchPendingApprovals();
    const interval = setInterval(fetchPendingApprovals, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleExecute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;

    setLoading(true);
    setResponse(null);

    try {
      const res = await fetch('/api/v1/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          domain: selectedDomain,
          require_approval: !autoApprove ? undefined : false,
        }),
      });

      const json = await res.json();
      if (json.success && json.data) {
        setResponse(json.data);
      } else {
        alert(json.error || 'Error al ejecutar el orquestador');
      }
    } catch (err: any) {
      alert(`Fallo de conexión: ${err.message}`);
    } finally {
      setLoading(false);
      fetchPendingApprovals();
    }
  };

  const handleApproval = async (id: string, approve: boolean) => {
    try {
      const res = await fetch(`/api/v1/ai/approve/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approve, reviewer: 'admin_dashboard' }),
      });
      const json = await res.json();
      if (json.success) {
        fetchPendingApprovals();
      }
    } catch (e) {
      console.error('Error resolving approval:', e);
    }
  };

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 p-6 md:p-8 space-y-8 font-sans">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-800/80 pb-6 gap-4">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-tr from-cyan-500/20 to-blue-600/30 border border-cyan-500/30 text-cyan-400">
              <Bot className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                Sovereign AI Orchestrator Core
              </h1>
              <p className="text-sm text-slate-400">
                Coordinador Unificado en Rust: NLP &lt;50μs, Hybrid RAG, Neural Media y Prediction
                Learning
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            Rust Engine Activo (Soberano)
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Col: Prompt & Controls */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 backdrop-blur-xl p-6 shadow-2xl relative overflow-hidden">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold flex items-center gap-2 text-slate-200">
                <Sparkles className="w-5 h-5 text-cyan-400" />
                Prompt & Orquestación Multimodal
              </h2>
              <div className="flex items-center gap-4 text-xs">
                <label className="flex items-center gap-2 cursor-pointer text-slate-400 hover:text-slate-200 transition">
                  <input
                    type="checkbox"
                    checked={autoApprove}
                    onChange={(e) => setAutoApprove(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-800 text-cyan-500 focus:ring-0"
                  />
                  Auto-aprobar Acciones
                </label>
              </div>
            </div>

            <form onSubmit={handleExecute} className="space-y-4">
              <div className="relative">
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ej: Genera un video cyberpunk de bienvenida, analiza el sentimiento y predice el impacto..."
                  rows={4}
                  className="w-full bg-[#0B0F19] border border-slate-800 rounded-xl p-4 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30 transition resize-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">Dominio:</span>
                  <select
                    value={selectedDomain}
                    onChange={(e) => setSelectedDomain(e.target.value)}
                    className="bg-[#0B0F19] border border-slate-800 text-slate-300 text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-cyan-500/50"
                  >
                    <option value="general">General / Ecosistema</option>
                    <option value="child_safety">Child Safety & Parental</option>
                    <option value="esg">ESG & Carbon Footprint</option>
                    <option value="enterprise">Enterprise Security</option>
                    <option value="media">Neural Media Studio</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={loading || !prompt.trim()}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-medium text-sm shadow-lg shadow-cyan-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Orquestando en Rust...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Ejecutar Pipeline
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Results Display */}
          {response && (
            <div className="rounded-2xl border border-slate-800/80 bg-slate-900/30 backdrop-blur-xl p-6 space-y-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800/60 pb-4">
                <div>
                  <h3 className="text-md font-bold text-slate-200">Resultado de Ejecución</h3>
                  <p className="text-xs text-slate-400">{response.execution_result.message}</p>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold text-cyan-400">
                    {response.latency_ms.toFixed(2)} ms
                  </div>
                  <div className="text-[10px] text-slate-500 uppercase tracking-widest">
                    Latencia End-to-End
                  </div>
                </div>
              </div>

              {/* Classification Info */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-[#0B0F19] border border-slate-800/60">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">
                    Intención
                  </div>
                  <div className="text-sm font-bold text-slate-100 capitalize mt-0.5">
                    {response.intent.intent}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0B0F19] border border-slate-800/60">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">
                    Confianza
                  </div>
                  <div className="text-sm font-bold text-cyan-400 mt-0.5">
                    {(response.intent.confidence * 100).toFixed(0)}%
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0B0F19] border border-slate-800/60">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Dominio</div>
                  <div className="text-sm font-bold text-slate-100 capitalize mt-0.5">
                    {response.intent.detected_domain}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#0B0F19] border border-slate-800/60">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">
                    Soberanía
                  </div>
                  <div className="text-sm font-bold text-emerald-400 mt-0.5">100% Rust Local</div>
                </div>
              </div>

              {/* Workflow Steps Timeline */}
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase text-slate-400 tracking-wider">
                  Traza de Ejecución Concatena:
                </div>
                <div className="space-y-2">
                  {response.execution_result.steps.map((st, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 rounded-xl bg-[#0B0F19]/60 border border-slate-800/50 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        {st.status === 'completed' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : st.status === 'pending_approval' ? (
                          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <div>
                          <div className="font-semibold text-slate-200">{st.step_name}</div>
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                            {JSON.stringify(st.detail)}
                          </div>
                        </div>
                      </div>
                      <div className="text-slate-400 font-mono shrink-0">
                        {st.duration_ms.toFixed(2)} ms
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Artifacts Preview */}
              {response.execution_result.artifacts.length > 0 && (
                <div className="p-4 rounded-xl bg-[#0B0F19] border border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-300">Artefactos Producidos:</div>
                  <div className="flex flex-wrap gap-2">
                    {response.execution_result.artifacts.map((art, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 rounded-md bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 font-mono text-xs"
                      >
                        {art}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Col: Semi-Autonomous Approvals & Status */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 backdrop-blur-xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-md font-bold flex items-center gap-2 text-slate-200">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
                Aprobaciones Pendientes ({pendingApprovals.length})
              </h2>
              <button
                onClick={fetchPendingApprovals}
                className="text-slate-400 hover:text-slate-200 transition p-1"
                title="Actualizar"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Control semi-autónomo: el sistema propone acciones de impacto que requieren tu visto
              bueno.
            </p>

            {pendingApprovals.length === 0 ? (
              <div className="text-center py-8 border border-dashed border-slate-800 rounded-xl text-slate-500 text-xs">
                No hay acciones pendientes de aprobación humana.
              </div>
            ) : (
              <div className="space-y-3">
                {pendingApprovals.map((app) => (
                  <div
                    key={app.id}
                    className="p-3.5 rounded-xl bg-[#0B0F19] border border-slate-800/80 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-200">{app.title}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/10 border border-amber-500/30 text-amber-400">
                        {app.risk_level}
                      </span>
                    </div>
                    <p className="text-slate-400 text-[11px] line-clamp-2">{app.description}</p>
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/40">
                      <button
                        onClick={() => handleApproval(app.id, false)}
                        className="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 flex items-center gap-1 transition"
                      >
                        <X className="w-3.5 h-3.5" /> Rechazar
                      </button>
                      <button
                        onClick={() => handleApproval(app.id, true)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 flex items-center gap-1 transition font-medium"
                      >
                        <Check className="w-3.5 h-3.5" /> Aprobar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Capabilities Summary */}
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 backdrop-blur-xl p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-400" />
              Soberanía & Capacidades Rust
            </h3>
            <div className="space-y-2 text-xs text-slate-400">
              <div className="flex items-center justify-between p-2 rounded-lg bg-[#0B0F19]">
                <span>Video Generator</span>
                <span className="text-emerald-400 font-semibold">100% Rust / Sin API</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-[#0B0F19]">
                <span>NLP Child Safety</span>
                <span className="text-emerald-400 font-semibold">&lt;50μs Determinístico</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-[#0B0F19]">
                <span>Hybrid RAG Storage</span>
                <span className="text-cyan-400 font-semibold">Local SQLite + Vector</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-[#0B0F19]">
                <span>Prediction Learning</span>
                <span className="text-cyan-400 font-semibold">Auto-Tuning Continuo</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
