/**
 * avatarCodeState — sentidos y acciones del "espíritu del repo".
 *
 * - fetchCodeAvatarState / fetchGuardianBriefing → GET /api/v1/avatar/*
 *   (Express agrega sidecars + git; briefing = GuardianBriefingAgent,
 *   se autogenera cada 6h en el sidecar).
 * - deriveCodeMood → 0 ok / 1 attention / 2 critical. Maneja el pulso
 *   del avatar: el rig cambia de color y el avatar habla solo cuando
 *   el estado EMPEORA o MEJORA (nunca en el primer poll — baseline).
 * - runCodeCheckup → POST /api/v1/subagents/execute (autenticado):
 *   el avatar pide un agente real que revise el repo.
 */

import { authenticatedFetch } from '@/lib/api';
import type { AvatarAutonomy } from './avatarAutonomy';

export type CodeAvatarAgent = string | { name?: string; status?: string };

export interface CodeAvatarState {
  captured_at: string;
  autonomous_sidecar: {
    url: string;
    reachable: boolean;
    agents_online?: number;
    agents?: CodeAvatarAgent[];
    verdict?: unknown;
    power?: unknown;
  };
  prediction_sidecar: { url: string; reachable: boolean };
  llm_sidecar?: { url: string; reachable: boolean };
  git?: { branch?: string; dirty_files?: number; last_commit?: string } | null;
  errors: string[];
}

export interface GuardianBriefing {
  generated_at?: string;
  headline?: string;
  status?: 'ok' | 'attention' | 'critical' | string;
  executive_summary?: string;
  priority_items?: Array<{ priority?: string; title?: string; detail?: string }>;
  next_actions?: Array<{ action?: string; detail?: string }>;
}

// Último estado/briefing conocidos — el heartbeat los actualiza y el
// botón "actuar" los usa para elegir el agente correcto.
let lastKnownState: CodeAvatarState | null = null;
let lastKnownBriefing: GuardianBriefing | null = null;

export function getLastCodeState(): CodeAvatarState | null {
  return lastKnownState;
}

export function getLastBriefing(): GuardianBriefing | null {
  return lastKnownBriefing;
}

export async function fetchCodeAvatarState(): Promise<CodeAvatarState | null> {
  try {
    const res = await fetch('/api/v1/avatar/state', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as CodeAvatarState;
    lastKnownState = data;
    return data;
  } catch {
    return null;
  }
}

export async function fetchGuardianBriefing(): Promise<GuardianBriefing | null> {
  try {
    const res = await fetch('/api/v1/avatar/briefing', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as GuardianBriefing & { error?: string };
    if (data?.error) return null;
    lastKnownBriefing = data;
    return data;
  } catch {
    return null;
  }
}

/** 0 green/ok · 1 yellow/attention · 2 red/critical. */
export function verdictLevel(state: CodeAvatarState): 0 | 1 | 2 {
  const v = state.autonomous_sidecar.verdict as
    { verdict?: string; pending_approvals?: number } | undefined;
  const s = typeof v?.verdict === 'string' ? v.verdict.toLowerCase() : '';
  if (s === 'red' || s === 'critical') return 2;
  if (s === 'green' || s === 'ok') return (v?.pending_approvals ?? 0) > 0 ? 1 : 0;
  if (s === 'yellow' || s === 'attention' || s === 'degraded') return 1;
  try {
    const raw = JSON.stringify(v ?? '');
    if (/red|critical/.test(raw)) return 2;
    if (/yellow|attention|degrad|fail|down|error/.test(raw)) return 1;
  } catch {
    /* noop */
  }
  return 0;
}

/** 0 = ok, 1 = attention, 2 = critical/down. */
export function deriveCodeMood(state: CodeAvatarState | null): number {
  if (!state) return 2; // ni siquiera el backend responde → mal
  const sc = state.autonomous_sidecar;
  if (!sc.reachable) return 2;
  const vl = verdictLevel(state);
  if (vl === 2) return 2;
  if (vl === 1) return 1;
  if (!state.prediction_sidecar.reachable) return 1;
  const failing = sc.agents?.filter(
    (a): a is { name?: string; status?: string } =>
      typeof a === 'object' && !!a.status && /fail|error|down|crash/i.test(a.status)
  );
  if (failing && failing.length > 0) return 1;
  return 0;
}

/**
 * Mood por subsistema — cada órgano del cuerpo mapea a un servicio:
 *   core (pecho, esmeralda) = sidecar autónomo :8084 (cerebro)
 *   voice (ojos/pupilas)   = LLM sidecar :8092 (voz)
 *   memory (brazo der.)    = prediction sidecar :8087 (memoria/aprendizaje)
 * 0 ok / 1 attention / 2 critical. llm_sidecar ausente (backend viejo)
 * cuenta como desconocido → no penaliza.
 */
export interface CodeSubsystemMoods {
  core: number;
  voice: number;
  memory: number;
}

export function deriveSubsystemMoods(state: CodeAvatarState | null): CodeSubsystemMoods {
  if (!state) return { core: 2, voice: 0, memory: 0 };
  const sc = state.autonomous_sidecar;
  return {
    core: !sc.reachable ? 2 : verdictLevel(state) >= 1 ? 1 : 0,
    voice: state.llm_sidecar && !state.llm_sidecar.reachable ? 2 : 0,
    memory: !state.prediction_sidecar.reachable ? 1 : 0,
  };
}

export function moodLevelLabel(mood: number): string {
  return mood >= 2 ? 'critical' : mood === 1 ? 'attention' : 'ok';
}

/** Frase proactiva cuando el mood EMPEORA. */
export function moodWorsenedMessage(state: CodeAvatarState | null, mood: number): string {
  if (!state) return 'Perdí contacto con mi cuerpo — el backend no me responde.';
  if (!state.autonomous_sidecar.reachable) {
    return 'Me siento mal: el sidecar de agentes (:8084) no responde. ¿Lo levantás?';
  }
  if (mood >= 2) {
    return 'El veredicto del sistema está en rojo. Revisá los agentes y el verdict en el dashboard.';
  }
  return 'Algo se degradó: hay agentes fallando o el sidecar de predicción está offline.';
}

export function moodRecoveredMessage(): string {
  return 'Me siento mejor — el sistema volvió a verde. Seguimos.';
}

/** Frase proactiva desde el briefing del GuardianBriefingAgent. */
export function briefingProactiveMessage(b: GuardianBriefing): string | null {
  if (b.status === 'ok') return null;
  const headline = b.headline?.trim();
  if (!headline) return null;
  const top = b.priority_items?.[0];
  const detail = top?.title || top?.detail;
  const base = detail ? `${headline} Lo más urgente: ${detail}` : headline;
  return base.length > 220 ? `${base.slice(0, 217)}…` : base;
}

export interface CodeActionSuggestion {
  /** agent_name explícito para /execute (undefined → routing AUTO). */
  agentName?: string;
  /** Texto de la tarea que ve el orquestador. */
  description: string;
  /** Etiqueta corta para el confirm() y la burbuja. */
  label: string;
}

/**
 * Decide QUÉ agente conviene lanzar según el estado real conocido.
 * Prioridad: servicios caídos > veredicto rojo > briefing crítico >
 * working tree sucio > chequeo genérico.
 */
export function suggestCodeAction(
  state: CodeAvatarState | null,
  briefing?: GuardianBriefing | null
): CodeActionSuggestion {
  const generic: CodeActionSuggestion = {
    description:
      'Chequeo de salud del repositorio ByeBut Remix: revisar deuda técnica, warnings y tests rotos. Resumir hallazgos en 3 líneas.',
    label: 'Chequeo genérico de código',
  };
  if (!state) return generic;

  if (!state.autonomous_sidecar.reachable) {
    return {
      agentName: 'ServiceGuardianAgent',
      description:
        'El sidecar autónomo (:8084) no responde. Diagnosticar la causa y proponer recuperación.',
      label: 'ServiceGuardianAgent · sidecar :8084 caído',
    };
  }
  if (!state.prediction_sidecar.reachable) {
    return {
      agentName: 'PredictionValidationAgent',
      description:
        'El sidecar de predicción (:8087) está offline. Verificar su estado y el loop predict→execute→learn.',
      label: 'PredictionValidationAgent · predicción offline',
    };
  }
  if (state.llm_sidecar && !state.llm_sidecar.reachable) {
    return {
      agentName: 'UptimeSentryAgent',
      description:
        'El LLM sidecar (:8092) no responde — el avatar y el concierge quedan mudos. Diagnosticar y proponer fix.',
      label: 'UptimeSentryAgent · LLM offline',
    };
  }
  if (verdictLevel(state) === 2) {
    return {
      agentName: 'WiringAuditAgent',
      description:
        'El veredicto del sistema está en rojo. Correr auditoría de wiriado completa y reportar los cortes.',
      label: 'WiringAuditAgent · verdict rojo',
    };
  }
  if (briefing?.status === 'critical') {
    return {
      agentName: 'GuardianBriefingAgent',
      description:
        'Regenerar el briefing del guardian con datos frescos y detallar las aprobaciones críticas pendientes.',
      label: 'GuardianBriefingAgent · briefing crítico',
    };
  }
  const dirty = state.git?.dirty_files ?? 0;
  if (dirty > 30) {
    return {
      agentName: 'AutoRepairAgent',
      description: `Hay ${dirty} archivos sin commitear en el working tree. Revisar si hay cambios rotos o inconsistentes y proponer limpieza segura.`,
      label: `AutoRepairAgent · ${dirty} archivos sin commitear`,
    };
  }
  return generic;
}

export interface CodeCheckupResult {
  ok: boolean;
  text: string;
}

/**
 * Ejecuta la acción sugerida: POST /api/v1/subagents/execute con
 * agent_name explícito cuando la sugerencia lo define (mismo contrato
 * AgentExecutionRequest que usa ByeButAgentConsole).
 */
export async function runSmartCheckup(sug: CodeActionSuggestion): Promise<CodeCheckupResult> {
  try {
    const res = await authenticatedFetch('/api/v1/subagents/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent_name: sug.agentName,
        description: sug.description,
        priority: 1,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      success?: boolean;
      subagent_name?: string;
      result?: unknown;
      error?: string;
    } | null;
    if (!res.ok || !data?.success) {
      return {
        ok: false,
        text: data?.error || `No pude lanzar el agente (HTTP ${res.status}). ¿Hay sesión iniciada?`,
      };
    }
    const agent = data.subagent_name ?? 'agente';
    const raw = typeof data.result === 'string' ? data.result : JSON.stringify(data.result);
    const summary = raw && raw !== '{}' && raw !== 'null' ? raw.slice(0, 400) : 'sin detalle';
    return { ok: true, text: `Chequeo listo (${agent}): ${summary}` };
  } catch (error) {
    return {
      ok: false,
      text: error instanceof Error ? error.message : 'falló el chequeo',
    };
  }
}

// ─── Plan por etapas ─────────────────────────────────────────────────
// GET /api/v1/avatar/plan devuelve los pasos del planificador
// multi-fuente del servidor. El botón 🔧 ejecuta UN paso ejecutable
// por click, en orden, saltando los pasos manuales (decisiones humanas).

export interface AvatarPlanStep {
  rank: number;
  text: string;
  executable: boolean;
  agent_name?: string;
  description?: string;
  hint?: string;
}

export async function fetchActionPlan(): Promise<AvatarPlanStep[] | null> {
  try {
    const res = await fetch('/api/v1/avatar/plan', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { steps?: AvatarPlanStep[] };
    return Array.isArray(data?.steps) ? data.steps : null;
  } catch {
    return null;
  }
}

export interface PlanStepResult {
  ok: boolean;
  text: string;
  /** true cuando no quedan pasos ejecutables. */
  done: boolean;
}

// Cursor dentro del plan actual — se resetea si el plan cambia
// (firma = textos de los pasos; el estado real manda).
let planCursor = 0;
let planSignature = '';

function nextExecutableIndex(steps: AvatarPlanStep[]): number {
  const sig = steps.map((s) => s.text).join('|');
  if (sig !== planSignature) {
    planSignature = sig;
    planCursor = 0;
  }
  for (let i = planCursor; i < steps.length; i++) {
    if (steps[i].executable && steps[i].agent_name) return i;
  }
  return -1;
}

/** Muestra la próxima etapa ejecutable SIN ejecutarla (para el confirm). */
export async function peekNextPlanStep(): Promise<{
  step: AvatarPlanStep;
  index: number;
  total: number;
} | null> {
  const steps = await fetchActionPlan();
  if (!steps?.length) return null;
  const idx = nextExecutableIndex(steps);
  if (idx < 0) return null;
  return { step: steps[idx], index: idx, total: steps.length };
}

/**
 * Ejecuta el PRÓXIMO paso ejecutable del plan. Cada llamada avanza el
 * cursor; cuando el plan cambia (nuevo estado) el cursor vuelve a 0.
 */
export async function runNextPlanStep(): Promise<PlanStepResult> {
  const steps = await fetchActionPlan();
  if (!steps || steps.length === 0) {
    return {
      ok: false,
      done: true,
      text: 'No pude armar el plan ahora — ¿está el backend arriba?',
    };
  }
  const nextIdx = nextExecutableIndex(steps);
  if (nextIdx < 0) {
    const manual = steps.filter((s) => !s.executable).length;
    return {
      ok: true,
      done: true,
      text:
        manual > 0
          ? `No me quedan etapas ejecutables — los otros ${manual} paso(s) son decisiones tuyas (aprobaciones, launch gate). Los ves en el Pulso.`
          : 'Plan completo — ejecuté todas las etapas que podía. El sistema quedó revisado.',
    };
  }

  const next = { s: steps[nextIdx], i: nextIdx };
  planCursor = next.i + 1;
  const step = next.s;
  const stageLabel = `Etapa ${next.i + 1}/${steps.length}`;

  try {
    const res = await authenticatedFetch('/api/v1/subagents/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent_name: step.agent_name,
        description: step.description,
        priority: 1,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      success?: boolean;
      subagent_name?: string;
      result?: unknown;
      error?: string;
    } | null;
    if (!res.ok || !data?.success) {
      return {
        ok: false,
        done: false,
        text: `${stageLabel} falló (${step.agent_name}): ${data?.error || `HTTP ${res.status}`}. Quedan etapas — tocá la llave de nuevo para reintentar o seguir.`,
      };
    }
    const agent = data.subagent_name ?? step.agent_name;
    const raw = typeof data.result === 'string' ? data.result : JSON.stringify(data.result);
    const summary = raw && raw !== '{}' && raw !== 'null' ? raw.slice(0, 350) : 'sin detalle';
    const left = steps.filter((s, i) => i > nextIdx && s.executable && s.agent_name).length;
    return {
      ok: true,
      done: left === 0,
      text:
        `${stageLabel} ✓ ${agent}: ${summary}` +
        (left > 0
          ? ` — quedan ${left} etapa(s), tocá la llave para seguir.`
          : ' — no me quedan etapas, el resto es decisión tuya.'),
    };
  } catch (error) {
    return {
      ok: false,
      done: false,
      text: `${stageLabel} error de red: ${error instanceof Error ? error.message : 'falló'}.`,
    };
  }
}

// ─── Auto-ejecución (trabajador autónomo) ────────────────────────────
// POST /api/v1/avatar/auto-execute — el servidor decide si hay una
// etapa segura (agente read_only/delegates_http) y la corre solo.
// service_control y workspace_write quedan para el botón 🔧.
// El server impone cooldown + dedup por firma del plan.

export interface AutoExecResult {
  spoke: boolean;
  ok?: boolean;
  text?: string;
}

export async function runAutoPlanStep(
  autonomy: AvatarAutonomy = 'autopilot'
): Promise<AutoExecResult> {
  try {
    const res = await fetch('/api/v1/avatar/auto-execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ autonomy }),
      cache: 'no-store',
    });
    if (!res.ok) return { spoke: false };
    const data = (await res.json()) as {
      executed?: boolean;
      ok?: boolean;
      text?: string;
    };
    if (!data.executed || !data.text) return { spoke: false };
    return { spoke: true, ok: data.ok !== false, text: data.text };
  } catch {
    return { spoke: false };
  }
}
