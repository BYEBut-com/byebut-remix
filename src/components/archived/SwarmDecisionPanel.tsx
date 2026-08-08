import { useState } from 'react';
import {
  Brain,
  CheckCircle,
  Shield,
  Star,
  ThumbsDown,
  ThumbsUp,
  Zap,
  WifiOff,
  Loader2,
} from 'lucide-react';
import { SwarmDecisionSkeleton } from '../ui/Skeleton';
import { EmptyDecisionsState } from '../ui/EmptyState';
import { FadeIn } from '../ui/StateTransition';
import type { SwarmAutonomyLevel, SwarmDecision } from '../../types/swarm';

interface SwarmDecisionPanelProps {
  decision: SwarmDecision | null;
  autonomyLevel: SwarmAutonomyLevel;
  loading: boolean;
  error: string | null;
  onApprove: (decisionId: string) => Promise<boolean>;
  onFeedback: (decisionId: string, rating: number) => Promise<boolean>;
  onDemoDispatch?: () => Promise<void>;
  demoLoading?: boolean;
  sidecarStatus?: 'up' | 'down' | 'unknown';
  sidecarDownTimestamp?: Date | null;
  lastSidecarConnection?: Date | null;
  pendingSwarmCommands?: number;
  onDeviceLocked?: (deviceId: string, explanation: string) => void;
}

function getExecutionLabel(decision: SwarmDecision, autonomyLevel: SwarmAutonomyLevel): string {
  const level = (decision.autonomy_level || autonomyLevel).toLowerCase();

  if (decision.was_executed) {
    return level === 'full' ? 'Se ejecutó automáticamente' : 'Ejecutada';
  }
  if (decision.pending_approval || level === 'assisted') {
    return 'Requiere tu aprobación';
  }
  if (level === 'shadow') {
    return 'Modo Shadow — hubiera hecho esto';
  }
  return 'Registrada (sin ejecutar)';
}

export default function SwarmDecisionPanel({
  decision,
  autonomyLevel,
  loading,
  error,
  onApprove,
  onFeedback,
  onDemoDispatch,
  demoLoading = false,
  sidecarStatus = 'unknown',
  sidecarDownTimestamp = null,
  lastSidecarConnection = null,
  pendingSwarmCommands = 0,
  onDeviceLocked,
}: SwarmDecisionPanelProps) {
  const [approving, setApproving] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState<number | null>(null);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lockNotification, setLockNotification] = useState<{ deviceId: string; explanation: string } | null>(null);

  const handleApprove = async () => {
    if (!decision) return;
    setApproving(true);
    setActionError(null);
    const ok = await onApprove(decision.decision_id);
    if (!ok) {
      setActionError('No se pudo aprobar la decisión');
    } else {
      // Check if this was a LOCK_DEVICE decision
      if (decision.action_proposed.toLowerCase().includes('lock_device')) {
        const deviceId = extractDeviceIdFromDecision(decision);
        if (deviceId) {
          const explanation = decision.explanation?.summary || decision.rationale;
          setLockNotification({ deviceId, explanation });
          onDeviceLocked?.(deviceId, explanation);
          
          // Auto-hide notification after 5 seconds
          setTimeout(() => setLockNotification(null), 5000);
        }
      }
    }
    setApproving(false);
  };

  const extractDeviceIdFromDecision = (decision: SwarmDecision): string | null => {
    // Try to extract device_id from action_proposed or rationale
    const patterns = [
      /device[_-]?id[:\s]+([a-zA-Z0-9_-]+)/i,
      /device[:\s]+([a-zA-Z0-9_-]+)/i,
      /([a-zA-Z0-9_-]{8,})/  // Fallback: look for likely device IDs
    ];
    
    const text = `${decision.action_proposed} ${decision.rationale}`;
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match && match[1]) {
        return match[1];
      }
    }
    return null;
  };

  const handleFeedback = async (rating: number) => {
    if (!decision || feedbackSubmitted) return;
    setFeedbackRating(rating);
    setActionError(null);
    const ok = await onFeedback(decision.decision_id, rating);
    if (ok) {
      setFeedbackSubmitted(true);
    } else {
      setActionError('No se pudo enviar la calificación');
    }
  };

  const handleReject = async () => {
    await handleFeedback(1);
  };

  return (
    <section className="space-y-4">
      {/* Device locked notification */}
      {lockNotification && (
        <div className="bg-danger-50/40 border border-danger-500/40 dark:bg-danger-950/40 dark:border-danger-500/40 rounded-2xl p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-danger-500/20 border border-danger-500/40 flex items-center justify-center text-danger-500 dark:text-danger-400 shrink-0">
            <WifiOff className="w-5 h-5" />
          </div>
          <div className="flex-1 space-y-1">
            <p className="text-white font-bold text-sm leading-tight">Dispositivo bloqueado</p>
            <p className="text-xs text-danger-600/80 dark:text-danger-300/80 leading-relaxed">
              El dispositivo {lockNotification.deviceId} ha sido bloqueado por decisión del Swarm.
            </p>
            {lockNotification.explanation && (
              <p className="text-xs text-danger-500/70 dark:text-danger-200/70 italic mt-1">
                "{lockNotification.explanation}"
              </p>
            )}
          </div>
        </div>
      )}

      {/* Sidecar unavailable banner */}
      {sidecarStatus === 'down' && (
        <div className="bg-danger-50/40 border border-danger-500/40 dark:bg-danger-950/40 dark:border-danger-500/40 rounded-2xl p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-danger-500/20 border border-danger-500/40 flex items-center justify-center text-danger-500 dark:text-danger-400 shrink-0">
            <WifiOff className="w-5 h-5" />
          </div>
          <div className="flex-1 space-y-1">
            <p className="text-white font-bold text-sm leading-tight">Swarm no disponible</p>
            <p className="text-xs text-danger-600/80 dark:text-danger-300/80 leading-relaxed">
              El sidecar de Rust no responde. Las decisiones del enjambre no están disponibles hasta que se restablezca la conexión.
            </p>
            <div className="mt-2 space-y-1">
              {sidecarDownTimestamp && (
                <p className="text-danger-600/70 dark:text-danger-300/70 text-xs">
                  ⏱️ Desde: {sidecarDownTimestamp.toLocaleTimeString()} ({Math.floor((Date.now() - sidecarDownTimestamp.getTime()) / 60000)} min)
                </p>
              )}
              {lastSidecarConnection && (
                <p className="text-danger-600/70 dark:text-danger-300/70 text-xs">
                  🔌 Última conexión: {lastSidecarConnection.toLocaleString()}
                </p>
              )}
              {pendingSwarmCommands > 0 && (
                <p className="text-danger-600/70 dark:text-danger-300/70 text-xs">
                  ⏳ {pendingSwarmCommands} comando(s) Swarm pendiente(s) - se ejecutarán cuando el sidecar vuelva.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Brain className="w-5 h-5 text-brand-orange-400" />
          Decisión del Swarm
        </h2>
        <span className="text-[10px] font-mono uppercase font-bold px-2.5 py-1 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
          Autonomía: {autonomyLevel}
        </span>
      </div>

      {loading ? (
        <SwarmDecisionSkeleton />
      ) : error ? (
        <div className="bg-danger-50/30 border border-danger-500/30 dark:bg-danger-950/30 dark:border-danger-500/30 rounded-2xl p-6 text-center space-y-2">
          <p className="text-white font-bold text-sm">No se pudieron cargar las decisiones del Swarm</p>
          <p className="text-xs text-danger-600/80 dark:text-danger-300/80">{error}</p>
        </div>
      ) : !decision ? (
        <EmptyDecisionsState onSimulate={onDemoDispatch} isLoading={demoLoading} />
      ) : (
        <FadeIn>
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="space-y-1">
              <span className="inline-block px-2.5 py-1 rounded-lg bg-brand-orange-500/20 text-brand-orange-400 border border-brand-orange-500/30 text-xs font-mono font-bold">
                {decision.agent_role}
              </span>
              <h3 className="font-bold text-white text-base">{decision.action_proposed}</h3>
              <p className="text-xs text-slate-400">
                Confianza: {(decision.confidence * 100).toFixed(0)}%
              </p>
            </div>
            <span
              className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-mono uppercase font-bold ${
                decision.was_executed
                  ? 'bg-success-500/20 text-success-500 dark:text-success-400 border border-success-500/30'
                  : decision.pending_approval
                  ? 'bg-warning-500/20 text-warning-500 dark:text-warning-400 border border-warning-500/30'
                  : 'bg-info-500/20 text-info-300 dark:text-info-400 border border-info-500/30'
              }`}
            >
              {getExecutionLabel(decision, autonomyLevel)}
            </span>
          </div>

          <p className="text-sm text-slate-300 italic bg-slate-950/60 p-3 rounded-xl border border-slate-800">
            {decision.rationale}
          </p>

          {decision.explanation && (
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <h4 className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                Explicación
              </h4>
              <p className="text-slate-200 text-sm">{decision.explanation.summary}</p>
              <ul className="space-y-1 pt-1 text-xs text-slate-400">
                {decision.explanation.reasoning_steps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-brand-orange-400 shrink-0">•</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(decision.pending_approval ||
            (autonomyLevel === 'assisted' && !decision.was_executed)) && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleApprove}
                disabled={approving}
                className="px-4 py-2 bg-success-500 hover:bg-success-600 disabled:opacity-60 text-slate-950 font-bold text-xs rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                {approving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-teal-400" />
                ) : (
                  <ThumbsUp className="w-3.5 h-3.5" />
                )}
                Aprobar
              </button>
              <button
                onClick={handleReject}
                disabled={feedbackSubmitted}
                className="px-4 py-2 bg-muted-800 hover:bg-muted-700 border border-muted-700 text-danger-400 dark:text-danger-300 font-bold text-xs rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <ThumbsDown className="w-3.5 h-3.5" />
                Rechazar
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800">
            <span className="text-xs text-slate-400">Calificar precisión:</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map(star => (
                <button
                  key={star}
                  onClick={() => handleFeedback(star)}
                  disabled={feedbackSubmitted}
                  className={`p-1 transition-all cursor-pointer disabled:cursor-not-allowed ${
                    (feedbackRating ?? 0) >= star
                      ? 'text-warning-400 scale-110'
                      : 'text-muted-600 hover:text-warning-300'
                  }`}
                >
                  <Star className="w-4 h-4 fill-current" />
                </button>
              ))}
            </div>
            {feedbackSubmitted && (
              <span className="text-[10px] text-success-500 dark:text-success-400 font-bold inline-flex items-center gap-1">
                <CheckCircle className="w-3.5 h-3.5" />
                Feedback enviado al LearningAgent
              </span>
            )}
          </div>

          {actionError && (
            <p className="text-xs text-red-400">{actionError}</p>
          )}
        </div>
        </FadeIn>
      )}
    </section>
  );
}
