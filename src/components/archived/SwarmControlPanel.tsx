import { useState, useEffect } from 'react';
import { Cpu, ShieldCheck, Zap, AlertTriangle, CheckCircle, RefreshCw, Send, Star, Layers, Activity, Lock, HeartPulse, Leaf, LockKeyhole, Brain, Radio, MessageSquareText, ThumbsUp } from 'lucide-react';
import { useWebSocket } from '../lib/websocketClient';

interface AgentStatusInfo {
  role: string;
  is_active: boolean;
  processed_count: number;
  decision_count: number;
  avg_latency_ms: number;
  confidence_avg: number;
  last_active_timestamp_ms: number;
}

interface DecisionExplanation {
  summary: string;
  reasoning_steps: string[];
  threshold_used: number;
  threshold_source: string;
  threshold_last_adjusted?: string;
  autonomy_mode: string;
  requires_approval: boolean;
}

interface AgentDecision {
  decision_id: string;
  tenant_id: string;
  agent_role: string;
  correlation_id: { 0: string } | string;
  action_proposed: string;
  rationale: string;
  confidence: number;
  explanation?: DecisionExplanation;
  autonomy_level: string;
  was_executed: boolean;
  pending_approval: boolean;
  requires_user_approval: boolean;
  approved: boolean;
  created_at_ms: number;
}

interface SwarmControlPanelProps {
  wsUrl?: string;
  authToken?: string;
}

export default function SwarmControlPanel({
  wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:8080/ws',
  authToken,
}: SwarmControlPanelProps) {
  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
  const [tenantId, setTenantId] = useState<string>('default_family');
  const [autonomyLevel, setAutonomyLevel] = useState<string>('shadow');
  const [agentsStatus, setAgentsStatus] = useState<AgentStatusInfo[]>([]);
  const [decisions, setDecisions] = useState<AgentDecision[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [rustAvailable, setRustAvailable] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Dispatch event state
  const [selectedEventType, setSelectedEventType] = useState<string>('curfew_check');
  const [dispatchUserId, setDispatchUserId] = useState<string>('child_mateo_10');
  const [dispatchBurnoutIndex, setDispatchBurnoutIndex] = useState<number>(0.85);

  // Feedback states
  const [feedbackRatings, setFeedbackRatings] = useState<Record<string, number>>({});
  const [feedbackSubmitted, setFeedbackSubmitted] = useState<Record<string, boolean>>({});

  const { connectionStatus: wsStatus } = useWebSocket(wsUrl, authToken);

  const fetchSwarmState = async () => {
    try {
      setIsRefreshing(true);
      setError(null);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Tenant-ID': tenantId,
      };

      const [statusRes, decisionsRes, autonomyRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/swarm/status`, { headers }),
        fetch(`${API_BASE_URL}/api/swarm/decisions`, { headers }),
        fetch(`${API_BASE_URL}/api/swarm/autonomy`, { headers }),
      ]);

      if (!statusRes.ok) {
        throw new Error('Error al obtener estado del swarm');
      }
      if (!decisionsRes.ok) {
        throw new Error('Error al obtener decisiones del swarm');
      }
      if (!autonomyRes.ok) {
        throw new Error('Error al obtener nivel de autonomía');
      }

      const statusData = await statusRes.json();
      const decisionsData = await decisionsRes.json();
      const autonomyData = await autonomyRes.json();

      if (statusData.agents) {
        setAgentsStatus(statusData.agents);
      }
      if (autonomyData.level) {
        setAutonomyLevel(autonomyData.level);
      }
      if (decisionsData.decisions) {
        setDecisions(decisionsData.decisions);
      }
      setRustAvailable(true);
    } catch (e) {
      setRustAvailable(false);
      setError(e instanceof Error ? e.message : 'Error al conectar con Rust sidecar');
      setAgentsStatus([]);
      setDecisions([]);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchSwarmState();
  }, [tenantId]);

  const handleSetAutonomyLevel = async (level: string) => {
    try {
      setAutonomyLevel(level);
      const res = await fetch(`${API_BASE_URL}/api/swarm/autonomy`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tenant-ID': tenantId,
        },
        body: JSON.stringify({ level }),
      });
      if (!res.ok) {
        const err = await res.json();
        setError(err.error || 'Error cambiando nivel de autonomía');
        setRustAvailable(false);
      } else {
        fetchSwarmState();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al conectar con Rust sidecar');
      setRustAvailable(false);
    }
  };

  const handleDispatchEvent = async () => {
    try {
      setIsRefreshing(true);
      const payload: Record<string, any> = {
        event_type: selectedEventType,
        tenant_id: tenantId,
        user_id: dispatchUserId,
        device_id: 'device-android-001',
      };

      if (selectedEventType === 'sentiment_alert') {
        payload.burnout_index = dispatchBurnoutIndex;
        payload.stress_level = dispatchBurnoutIndex > 0.8 ? 'critical' : 'high';
      }

      const res = await fetch(`${API_BASE_URL}/api/swarm/dispatch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tenant-ID': tenantId,
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.decisions) {
          setDecisions(prev => [...data.decisions, ...prev]);
        }
      } else {
        const err = await res.json();
        setError(err.error || 'Error al disparar evento al swarm');
        setRustAvailable(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al conectar con Rust sidecar');
      setRustAvailable(false);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleApproveDecision = async (decisionId: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/swarm/decisions/${decisionId}/approve`, {
        method: 'POST',
        headers: { 'X-Tenant-ID': tenantId },
      });
      if (res.ok) {
        setDecisions(prev => prev.map(d => d.decision_id === decisionId ? { ...d, pending_approval: false, was_executed: true, approved: true } : d));
      } else {
        const err = await res.json();
        setError(err.error || 'Error al aprobar decisión');
        setRustAvailable(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al conectar con Rust sidecar');
      setRustAvailable(false);
    }
  };

  const handleSubmitFeedback = async (decisionId: string, rating: number) => {
    setFeedbackRatings(prev => ({ ...prev, [decisionId]: rating }));
    try {
      const res = await fetch(`${API_BASE_URL}/api/swarm/decisions/${decisionId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({ rating, comment: 'Feedback directo desde Swarm Control Panel' }),
      });
      if (!res.ok) {
        const err = await res.json();
        setError(err.error || 'Error al enviar feedback');
        setRustAvailable(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al conectar con Rust sidecar');
      setRustAvailable(false);
    } finally {
      setFeedbackSubmitted(prev => ({ ...prev, [decisionId]: true }));
    }
  };

  const agentIcons: Record<string, any> = {
    CurfewAgent: Lock,
    Curfew: Lock,
    SentimentAgent: HeartPulse,
    Sentiment: HeartPulse,
    CO2Agent: Leaf,
    CO2: Leaf,
    SecurityAgent: LockKeyhole,
    Security: LockKeyhole,
    LearningAgent: Brain,
    Learning: Brain,
    RelayAgent: Radio,
    Relay: Radio,
  };

  const activeAgentsList = agentsStatus;

  return (
    <div className="bg-[#0a0a0a] min-h-screen text-white font-sans p-6 space-y-8 max-w-7xl mx-auto">
      {/* Error Banner */}
      {!rustAvailable && error && (
        <div className="bg-red-900/30 border border-red-500/50 rounded-xl p-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400" />
          <div className="flex-1">
            <p className="text-sm font-bold text-red-300">Rust Sidecar No Disponible</p>
            <p className="text-xs text-red-400">{error}. Asegúrate de que el servicio Rust esté ejecutándose.</p>
          </div>
          <button
            onClick={fetchSwarmState}
            className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Header */}
      <header className={`flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b ${!rustAvailable ? 'border-red-900/50' : 'border-slate-800'}`}>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-orange-500/30">
            <Cpu className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold font-display text-white">Autonomous Swarm Control Panel</h1>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold border ${
                rustAvailable 
                  ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                  : 'bg-red-500/20 text-red-400 border-red-500/30'
              }`}>
                {rustAvailable ? 'Rust Sidecar Active' : 'Rust Sidecar Offline'}
              </span>
            </div>
            <p className="text-xs text-slate-400">Coordinación autónoma multi-agente en tiempo real con explicabilidad y soberanía LocalFirst</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={tenantId}
            onChange={(e) => setTenantId(e.target.value)}
            className="bg-slate-900 border border-slate-700 text-slate-200 text-xs font-bold px-3 py-2 rounded-xl focus:outline-none focus:border-orange-500"
          >
            <option value="default_family">Inquilino: Familia Principal</option>
            <option value="family_alpha">Inquilino: Familia Alpha</option>
            <option value="enterprise_corp_1">Inquilino: Empresa Corp B2B</option>
          </select>

          <button
            onClick={fetchSwarmState}
            disabled={isRefreshing}
            className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-300 transition-all cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {/* Autonomy Level Controls */}
      <section className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-orange-400" />
              Nivel de Autonomía (`AutonomyLevel`)
            </h2>
            <p className="text-xs text-slate-400">Controla el grado de soberanía de los agentes sobre la toma y ejecución de decisiones.</p>
          </div>
          <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30 uppercase">
            Modo actual: {autonomyLevel}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { id: 'off', title: 'OFF', desc: 'Solo observa. No genera ni ejecuta decisiones.', color: 'border-slate-700 bg-slate-800/40 text-slate-400' },
            { id: 'shadow', title: 'SHADOW', desc: 'Simula decisiones sin ejecutar. Auditoría previa.', color: 'border-blue-500/30 bg-blue-950/20 text-blue-300' },
            { id: 'assisted', title: 'ASSISTED', desc: 'Propone acciones. Requiere aprobación explícita.', color: 'border-amber-500/30 bg-amber-950/20 text-amber-300' },
            { id: 'full', title: 'FULL', desc: 'Actúa autónomamente según políticas fijadas.', color: 'border-emerald-500/30 bg-emerald-950/20 text-emerald-300' },
          ].map(level => {
            const isSelected = autonomyLevel.toLowerCase() === level.id;
            return (
              <button
                key={level.id}
                onClick={() => handleSetAutonomyLevel(level.id)}
                className={`p-4 border rounded-xl text-left transition-all cursor-pointer ${
                  isSelected ? 'border-orange-500 bg-orange-500/10 ring-2 ring-orange-500/30' : level.color
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-black font-mono text-sm text-white">{level.title}</span>
                  {isSelected && <CheckCircle className="w-4 h-4 text-orange-500" />}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{level.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 6 Autonomous Agents Status Grid */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Activity className="w-5 h-5 text-orange-400" />
          Enjambre de Agentes Especializados ({activeAgentsList.length} Activos)
        </h2>

        {!rustAvailable ? (
          <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-8 text-center text-slate-500 space-y-2">
            <AlertTriangle className="w-8 h-8 mx-auto text-red-500" />
            <p className="text-sm font-medium">Rust Sidecar no disponible</p>
            <p className="text-xs text-slate-600">No se pueden mostrar los agentes sin conexión al servicio Rust.</p>
          </div>
        ) : activeAgentsList.length === 0 ? (
          <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-8 text-center text-slate-500 space-y-2">
            <Cpu className="w-8 h-8 mx-auto text-slate-600 animate-pulse" />
            <p className="text-sm font-medium">No hay agentes activos</p>
            <p className="text-xs text-slate-600">Esperando conexión con Rust sidecar...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeAgentsList.map((agent) => {
              const Icon = agentIcons[agent.role] || Cpu;
              return (
                <div key={agent.role} className="bg-slate-900/60 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-slate-800 border border-slate-700 text-orange-400">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-white text-sm">{agent.role}</h3>
                        <span className="text-[10px] text-slate-500 font-mono">Confianza: {(agent.confidence_avg * 100).toFixed(0)}%</span>
                      </div>
                    </div>
                    <span className={`w-2.5 h-2.5 rounded-full ${agent.is_active ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/80 text-center font-mono">
                    <div className="bg-slate-800/40 p-2 rounded-lg">
                      <span className="text-[9px] text-slate-500 block">Procesados</span>
                      <span className="text-xs font-bold text-white">{agent.processed_count}</span>
                    </div>
                    <div className="bg-slate-800/40 p-2 rounded-lg">
                      <span className="text-[9px] text-slate-500 block">Decisiones</span>
                      <span className="text-xs font-bold text-orange-400">{agent.decision_count}</span>
                    </div>
                    <div className="bg-slate-800/40 p-2 rounded-lg">
                      <span className="text-[9px] text-slate-500 block">Latencia</span>
                      <span className="text-xs font-bold text-emerald-400">{agent.avg_latency_ms.toFixed(2)}ms</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Interactive Swarm Event Dispatcher */}
      <section className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Zap className="w-5 h-5 text-amber-400" />
          Disparador Interactivo de Eventos del Swarm
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-xs text-slate-400 font-bold block mb-1.5">Tipo de Evento</label>
            <select
              value={selectedEventType}
              onChange={(e) => setSelectedEventType(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 text-white text-xs font-bold p-3 rounded-xl focus:outline-none focus:border-orange-500"
            >
              <option value="curfew_check">CurfewCheck (Verificación de Descanso)</option>
              <option value="sentiment_alert">SentimentAlert (Alerta de Burnout)</option>
              <option value="co2_alert">CarbonAlert (Exceso de Huella CO₂)</option>
              <option value="security_anomaly">SecurityAnomaly (Anomalía de Seguridad)</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-400 font-bold block mb-1.5">Usuario / Dispositivo Target</label>
            <input
              type="text"
              value={dispatchUserId}
              onChange={(e) => setDispatchUserId(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 text-white text-xs p-3 rounded-xl focus:outline-none focus:border-orange-500 font-mono"
            />
          </div>

          {selectedEventType === 'sentiment_alert' && (
            <div>
              <label className="text-xs text-slate-400 font-bold block mb-1.5">Índice de Burnout ({dispatchBurnoutIndex * 100}%)</label>
              <input
                type="range"
                min="0.5"
                max="0.99"
                step="0.01"
                value={dispatchBurnoutIndex}
                onChange={(e) => setDispatchBurnoutIndex(parseFloat(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-orange-500 mt-3"
              />
            </div>
          )}
        </div>

        <button
          onClick={handleDispatchEvent}
          disabled={!rustAvailable}
          className={`px-5 py-3 text-white font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center gap-2 shadow-md ${
            !rustAvailable 
              ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
              : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 shadow-orange-500/20'
          }`}
        >
          <Send className="w-4 h-4" />
          Disparar evento al SwarmOrchestrator
        </button>
      </section>

      {/* Decisions Log & Explanations */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <MessageSquareText className="w-5 h-5 text-orange-400" />
            Feed de Decisiones Explicables en Vivo ({decisions.length})
          </h2>
        </div>

        {!rustAvailable ? (
          <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-8 text-center text-slate-500 space-y-2">
            <AlertTriangle className="w-8 h-8 mx-auto text-red-500" />
            <p className="text-sm font-medium">Rust Sidecar no disponible</p>
            <p className="text-xs text-slate-600">No se pueden mostrar decisiones sin conexión al servicio Rust.</p>
          </div>
        ) : decisions.length === 0 ? (
          <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-8 text-center text-slate-500 space-y-2">
            <Brain className="w-8 h-8 mx-auto text-slate-600 animate-pulse" />
            <p className="text-sm font-medium">No hay decisiones registradas aún para el inquilino '{tenantId}'.</p>
            <p className="text-xs text-slate-600">Dispara un evento usando el panel superior para ver las explicaciones en vivo.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {decisions.map((decision) => (
              <div key={decision.decision_id} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 rounded-lg bg-orange-500/20 text-orange-400 border border-orange-500/30 text-xs font-mono font-bold">
                      {decision.agent_role}
                    </span>
                    <h3 className="font-bold text-white text-sm">{decision.action_proposed}</h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-slate-400">
                      Confianza: {(decision.confidence * 100).toFixed(0)}%
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-bold ${
                      decision.was_executed ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    }`}>
                      {decision.was_executed ? 'Ejecutada' : decision.pending_approval ? 'Pendiente Aprobación' : 'Simulado (Shadow)'}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-300 italic bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                  "{decision.rationale}"
                </p>

                {/* Reasoning Steps */}
                {decision.explanation && (
                  <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2 font-mono text-xs">
                    <h4 className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">Razonamiento Explicable (ES):</h4>
                    <p className="text-slate-200 font-sans text-xs">{decision.explanation.summary}</p>
                    <div className="space-y-1 pt-1 text-[11px] text-slate-400">
                      {decision.explanation.reasoning_steps.map((step, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <span className="text-orange-400">•</span>
                          <span>{step}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Actions & Feedback */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  {decision.pending_approval && (
                    <button
                      onClick={() => handleApproveDecision(decision.decision_id)}
                      className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" /> Aprobar y Ejecutar Decisión
                    </button>
                  )}

                  {/* 1-5 Star Explicit Feedback */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">Calificar precisión:</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          onClick={() => handleSubmitFeedback(decision.decision_id, star)}
                          disabled={feedbackSubmitted[decision.decision_id]}
                          className={`p-1 transition-all cursor-pointer ${
                            (feedbackRatings[decision.decision_id] || 0) >= star
                              ? 'text-amber-400 scale-110'
                              : 'text-slate-600 hover:text-amber-300'
                          }`}
                        >
                          <Star className="w-4 h-4 fill-current" />
                        </button>
                      ))}
                    </div>
                    {feedbackSubmitted[decision.decision_id] && (
                      <span className="text-[10px] text-emerald-400 font-bold font-mono">¡Feedback guardado!</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
