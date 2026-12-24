/**
 * Tipos compartidos del ByeBut Compass — motor de navegación estratégica.
 *
 * El compás tiene 3 capas:
 *  - network.ts  → data plane: snapshot unificado del stack (sensores)
 *  - scoring.ts  → scores deterministas de los 4 campos (con signals[])
 *  - strategy.ts → alineación con .harness/strategy/portfolio.json
 *  - engine.ts   → orquestador: sweep → state → persistencia → acciones
 *
 * Regla de honestidad: cada métrica reporta su propio estado
 * (ok|degraded|down|asleep|unknown). Nunca promedios que oculten caídas.
 */

export type ProbeStatus = 'ok' | 'degraded' | 'down' | 'asleep' | 'unknown';

export type FieldId = 'connect' | 'community' | 'coproduce' | 'innovate';

export type CompassMode = 'off' | 'observe' | 'recommend' | 'propose' | 'act';

export type ServiceRole = 'edge' | 'brain' | 'dormible' | 'infra';

export type ServiceState =
  'active' | 'standby' | 'asleep' | 'waking' | 'down' | 'stopped' | 'unknown';

export interface ServiceNode {
  service: string;
  port: number;
  pm2_app?: string;
  role: ServiceRole;
  /** Estado según Power Governor (:8084) — asleep NO es falla. */
  governor_state?: ServiceState;
  /** Health probe directo al puerto canónico. */
  state: ServiceState;
  healthy?: boolean;
  latency_ms?: number;
  dormible?: boolean;
  idle_secs?: number | null;
  wake_count?: number;
  sleep_count?: number;
  note?: string;
}

export interface InfraNode {
  name: string;
  status: ProbeStatus;
  latency_ms?: number;
  detail?: string;
}

export interface FieldSignal {
  key: string;
  label: string;
  value: string | number | boolean | null;
  status: ProbeStatus;
  source: string;
  /** Peso relativo dentro del campo (default 1). */
  weight?: number;
}

export interface CompassField {
  id: FieldId;
  label: string;
  /** Score 0-100 — heurístico determinista, ver scoring.ts. */
  score: number;
  status: 'healthy' | 'degraded' | 'critical' | 'unknown';
  signals: FieldSignal[];
}

export interface Gap {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  /** Campo del compás al que pertenece, o 'infra'/'strategy'/'agents'. */
  area: FieldId | 'infra' | 'strategy' | 'agents' | 'repo';
  title: string;
  detail: string;
  /** Evidencia concreta (archivo, endpoint, métrica). */
  evidence: string;
}

export interface NetworkSnapshot {
  generated_at: string;
  duration_ms: number;
  services: ServiceNode[];
  infra: InfraNode[];
  /** Swarm de desarrollo (:8084) — agregado de sub-endpoints. */
  swarm_dev: Record<string, unknown> | { error: string };
  /** Swarm de producto (:8080) — swarm/harness/Nervio. */
  swarm_product: Record<string, unknown> | { error: string };
  /** Prediction sidecar (:8087) — health + autopilot + meta-orchestrator. */
  prediction: Record<string, unknown> | { error: string };
  /** Repo: battery, event stream, missions, duo traces. */
  repo: Record<string, unknown>;
  /** Wiring audit estático (Express↔frontend↔sidecars↔env). */
  wiring: Record<string, unknown> | { error: string; deferred?: boolean };
  /** La Aduana (:4040): métricas vivas del tráfico proxied + findings GUARDIAN. */
  gateway?: Record<string, unknown> | { error: string };
  /** Escuadra (square): estado de conformidad leído de
   *  .agents/data/square/state-latest.json — archivo, no HTTP. */
  square?:
    | {
        squareness?: number;
        status?: string;
        generated_at?: string;
        checks_unknown?: number;
        findings_total?: { info: number; warning: number; critical: number };
        /** Checks individuales con status != ok/unknown (para gaps). */
        failing_checks?: { id: string; label: string; status: string; source: string }[];
        /** Forecast de squareness (square/forecast.ts) — tendencia, no foto. */
        forecast_status?: string;
        squareness_delta?: number | null;
        degrading_checks?: { id: string; delta: number }[];
      }
    | { error: string; missing?: boolean };
  fields: CompassField[];
  gaps: Gap[];
}

export interface CompassAction {
  id: string;
  kind:
    | 'power_ensure'
    | 'power_sleep'
    | 'run_smoke'
    | 'trigger_mission'
    | 'create_proposal'
    | 'run_duo'
    | 'suggest';
  title: string;
  rationale: string;
  field: FieldId;
  risk: 'read_only' | 'safe_write' | 'process_control';
  status: 'suggested' | 'auto_executed' | 'pending_approval' | 'executed' | 'failed' | 'blocked';
  /** true si el engine puede ejecutarla solo en mode>=recommend. */
  auto: boolean;
  params?: Record<string, unknown>;
  result?: unknown;
  created_at: string;
  decided_at?: string;
}

export interface NorthStarMetricState {
  id: string;
  objective: string;
  target: string;
  portfolio_current: string;
  /** Medición viva si existe señal; null = honesto "no medible hoy". */
  measured: {
    value: number | string | null;
    status: ProbeStatus;
    source: string;
  };
}

export interface RankedOpportunity {
  id: string;
  title: string;
  status: string;
  score: number;
  axes: Record<string, number>;
  recommended_option_id?: string;
  human_approval_required: boolean;
  next_review_at?: string;
  overdue: boolean;
}

export interface StrategyAlignment {
  portfolio_updated_at: string;
  objectives: Record<string, number>;
  metrics: NorthStarMetricState[];
  opportunities_ranked: RankedOpportunity[];
  /** Disparadores machine-checkable del decision_policy que hoy disparan. */
  trigger_candidates: { hint: string; evidence: string }[];
  /** Portfolio vivo: propuestas de re-planificación derivadas de
   *  triggers activos + oportunidades vencidas. Las decide un humano. */
  replan_proposals?: ReplanProposal[];
}

export interface ReplanProposal {
  id: string;
  type: 'replan_trigger' | 'opportunity_review';
  title: string;
  evidence: string;
  suggested_action: string;
}

/** Pulso de un dominio del portfolio (vertical de producto). */
export interface CompassDomain {
  id: string;
  label: string;
  status: ProbeStatus;
  /** Backing que lo respalda (servicios + infra). */
  backing: string;
  detail: string;
  /** Alcance honesto de la medición. */
  note: string;
}

import type { FieldForecast } from './predictions.js';

export interface CompassState {
  generated_at: string;
  mode: CompassMode;
  sweep_duration_ms: number;
  sources: { ok: number; total: number };
  /** Forecast determinista de scores (history.jsonl + regresión lineal). */
  forecasts?: {
    forecasts: FieldForecast[];
    degrading: FieldId[];
    improving: FieldId[];
    insufficient_data: boolean;
  };
  verdict?: {
    verdict?: string;
    reasons?: string[];
    pending_approvals?: number;
    power_mode?: string;
  } | null;
  fields: CompassField[];
  heading: {
    /** Dirección cardinal del rumbo estratégico actual. */
    direction:
      'north' | 'northeast' | 'east' | 'southeast' | 'south' | 'southwest' | 'west' | 'northwest';
    label: string;
    rationale: string;
  };
  strategy: StrategyAlignment | null;
  /** Duo dinámico: pares proposer↔verifier sugeridos por campo débil. */
  duo?: {
    suggestions: import('./duo.js').DuoSuggestion[];
    pairs_available: number;
  };
  /** Compass multi-dominio: pulso por vertical del portfolio. */
  domains?: CompassDomain[];
  /** Loop cerrado: outcomes de intervenciones previas. */
  learning?: import('./outcomes.js').LearningSummary;
  actions: CompassAction[];
  gaps: Gap[];
  services: ServiceNode[];
  history_points: number;
}
