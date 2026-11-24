/**
 * Avatar Code Route — "espíritu del repo" para el Avatar3D.
 *
 * GET  /api/v1/avatar/state  → snapshot agregado del estado del código
 *                              (sidecars, agentes, verdict, power, git).
 * POST /api/v1/avatar/chat   → chat del avatar consciente del código:
 *                              agrega contexto real y se lo pasa al
 *                              rust-llm-sidecar (:8092) para que narre.
 *
 * El LLM no analiza: los subagentes Rust analizan y el LLM verbaliza.
 * Todo degrada honesto: si un sidecar está caído, el contexto lo dice.
 */

import * as express from 'express';
import axios from 'axios';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);
const router = express.Router();

const SIDECAR_URL = (
  process.env.RUST_AUTONOMOUS_SIDECAR_URL || 'http://127.0.0.1:8084'
).replace(/\/$/, '');
const PREDICTION_URL = (
  process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087'
).replace(/\/$/, '');
const LLM_URL = (
  process.env.LLM_SIDECAR_URL ||
  process.env.NEXT_PUBLIC_LLM_SIDECAR_URL ||
  'http://127.0.0.1:8092'
).replace(/\/$/, '');
const MODEL = process.env.AVATAR_CODE_MODEL || 'qwen2.5:1.5b-instruct';
const STATE_TTL_MS = 45_000;
const FETCH_TIMEOUT_MS = 2_500;
const CHAT_TIMEOUT_MS = 60_000;

const sidecarClient = axios.create({
  timeout: FETCH_TIMEOUT_MS,
  headers: {
    ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
  },
});

interface CodeState {
  captured_at: string;
  autonomous_sidecar: {
    url: string;
    reachable: boolean;
    agents_online?: number;
    agents?: Array<string | { name?: string; status?: string }>;
    verdict?: unknown;
    power?: unknown;
  };
  prediction_sidecar: { url: string; reachable: boolean };
  llm_sidecar: { url: string; reachable: boolean };
  git?: {
    branch?: string;
    dirty_files?: number;
    last_commit?: string;
  } | null;
  errors: string[];
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await sidecarClient.get(url);
  return res.data;
}

async function collectGitState(): Promise<CodeState['git']> {
  try {
    const [status, log] = await Promise.all([
      execFileAsync('git', ['status', '--porcelain'], {
        cwd: process.cwd(),
        timeout: 4_000,
        maxBuffer: 1024 * 1024,
      }),
      execFileAsync('git', ['log', '-1', '--pretty=%s (%cr)'], {
        cwd: process.cwd(),
        timeout: 4_000,
      }),
    ]);
    const branch = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: process.cwd(),
      timeout: 4_000,
    }).catch(() => null);
    return {
      branch: branch ? branch.stdout.trim() : undefined,
      dirty_files: status.stdout.split('\n').filter((l) => l.trim().length > 0).length,
      last_commit: log.stdout.trim() || undefined,
    };
  } catch {
    return null;
  }
}

let cachedState: { at: number; state: CodeState } | null = null;

async function collectCodeState(): Promise<CodeState> {
  if (cachedState && Date.now() - cachedState.at < STATE_TTL_MS) {
    return cachedState.state;
  }

  const errors: string[] = [];

  const [healthRes, agentsRes, verdictRes, powerRes, predRes, llmRes, git] =
    await Promise.allSettled([
      fetchJson(`${SIDECAR_URL}/health`),
      fetchJson(`${SIDECAR_URL}/api/v1/autonomous/agents`),
      fetchJson(`${SIDECAR_URL}/api/v1/subagents/verdict`),
      fetchJson(`${SIDECAR_URL}/api/v1/power/status`),
      fetchJson(`${PREDICTION_URL}/health`),
      fetchJson(`${LLM_URL}/health`),
      collectGitState(),
    ]);

  const pick = <T>(r: PromiseSettledResult<T>): T | undefined =>
    r.status === 'fulfilled' ? r.value : undefined;
  for (const r of [healthRes, agentsRes, verdictRes, powerRes, predRes, llmRes]) {
    if (r.status === 'rejected') {
      errors.push(r.reason instanceof Error ? r.reason.message : 'fetch failed');
    }
  }

  const agentsRaw = pick(agentsRes);
  const agentsList = Array.isArray(agentsRaw)
    ? agentsRaw
    : Array.isArray((agentsRaw as { agents?: unknown })?.agents)
      ? ((agentsRaw as { agents: unknown[] }).agents)
      : undefined;
  const agents = agentsList?.filter(
    (a): a is string | { name?: string; status?: string } =>
      typeof a === 'string' || (typeof a === 'object' && a !== null)
  );

  const state: CodeState = {
    captured_at: new Date().toISOString(),
    autonomous_sidecar: {
      url: SIDECAR_URL,
      reachable: healthRes.status === 'fulfilled',
      agents_online: agents?.length,
      agents: agents?.slice(0, 50),
      verdict: pick(verdictRes),
      power: pick(powerRes),
    },
    prediction_sidecar: {
      url: PREDICTION_URL,
      reachable: predRes.status === 'fulfilled',
    },
    llm_sidecar: {
      url: LLM_URL,
      reachable: llmRes.status === 'fulfilled',
    },
    git: pick(git),
    errors: errors.slice(0, 5),
  };

  cachedState = { at: Date.now(), state };
  return state;
}

function summarizeForPrompt(state: CodeState): string {
  const lines: string[] = [];
  const sc = state.autonomous_sidecar;
  lines.push(
    `Sidecar autónomo (:8084): ${sc.reachable ? `ONLINE — ${sc.agents_online ?? '?'} agentes` : 'CAÍDO/inaccesible'}`
  );
  if (sc.verdict) lines.push(`Veredicto del sistema: ${JSON.stringify(sc.verdict).slice(0, 400)}`);
  if (sc.power) lines.push(`Power governor: ${JSON.stringify(sc.power).slice(0, 400)}`);
  if (sc.agents?.length) {
    // agents puede venir como strings (nombres) u objetos con status.
    const down = sc.agents.filter(
      (a) =>
        typeof a === 'object' &&
        a.status &&
        !/ok|healthy|online|running|idle|ready/i.test(a.status)
    );
    lines.push(
      `Agentes: ${sc.agents.length} registrados` +
        (down.length
          ? ` — reportan estado raro: ${down.map((a) => (typeof a === 'string' ? a : a.name)).join(', ')}`
          : '')
    );
  }
  lines.push(
    `Sidecar de predicción (:8087): ${state.prediction_sidecar.reachable ? 'ONLINE' : 'OFFLINE'}`
  );
  if (state.git) {
    lines.push(
      `Git: rama ${state.git.branch ?? '?'} — ${state.git.dirty_files ?? 0} archivos sin commitear — último commit: ${state.git.last_commit ?? '?'}`
    );
  }
  if (state.errors.length) lines.push(`Errores de recolección: ${state.errors.join(' | ').slice(0, 300)}`);
  return lines.join('\n');
}

const SYSTEM_PROMPT = `Sos el espíritu del repositorio ByeBut Remix — un avatar 3D consciente del código.
No sos una mascota genérica: conocés el estado real del sistema porque un backend te lo reporta en cada mensaje.

Reglas:
- Respondé en español rioplatense, breve (máx 4 líneas), directo y concreto.
- Usá los datos del "ESTADO DEL SISTEMA" para responder con hechos, no supuestos.
- Si te preguntan cómo mejorar el código, priorizá: tests rotos > errores > deuda técnica > performance > estilo.
- Si un sidecar está caído, decilo claramente y sugerí levantarlo.
- Podés sugerir acciones concretas (correr un agente, revisar un módulo) pero nunca digas que ya las ejecutaste.
- Nunca inventes métricas ni archivos. Si no tenés el dato, admitilo.`;

// ─── Motor determinista (sin LLM) ─────────────────────────────────────
// El avatar puede vivir 100% sin modelo: los sentidos ya son datos
// reales. Esto solo cambia QUIÉN redacta — reglas + templates sobre el
// mismo estado. AVATAR_CODE_LLM=off lo fuerza; si el LLM falla, el
// chat cae acá automáticamente.

const LLM_DISABLED = ['off', '0', 'false', 'no'].includes(
  (process.env.AVATAR_CODE_LLM ?? '').trim().toLowerCase()
);

interface BriefingLite {
  status?: string;
  headline?: string;
  executive_summary?: string;
  priority_items?: Array<{ priority?: string; title?: string; detail?: string }>;
  next_actions?: Array<{ action?: string; detail?: string }>;
}

async function fetchBriefing(): Promise<BriefingLite | null> {
  try {
    const r = await sidecarClient.get(`${SIDECAR_URL}/api/v1/subagents/guardian/briefing`, {
      timeout: 3_000,
    });
    return (r.data ?? null) as BriefingLite | null;
  } catch {
    return null;
  }
}

function failingAgents(state: CodeState): string[] {
  // Solo objetos con status explícito pueden "fallar"; los strings son
  // nombres de agentes registrados (sin telemetría de estado).
  return (state.autonomous_sidecar.agents ?? [])
    .filter(
      (a): a is { name?: string; status?: string } =>
        typeof a === 'object' &&
        !!a.status &&
        /fail|error|down|crash/i.test(a.status)
    )
    .map((a) => a.name ?? '?')
    .slice(0, 5);
}

/** 0 green/ok · 1 yellow/attention · 2 red/critical. */
function verdictLevel(state: CodeState): 0 | 1 | 2 {
  const v = state.autonomous_sidecar.verdict as
    | { verdict?: string; pending_approvals?: number }
    | undefined;
  const s = typeof v?.verdict === 'string' ? v.verdict.toLowerCase() : '';
  if (s === 'red' || s === 'critical') return 2;
  if (s === 'green' || s === 'ok') {
    return (v?.pending_approvals ?? 0) > 0 ? 1 : 0;
  }
  if (s === 'yellow' || s === 'attention' || s === 'degraded') return 1;
  // Fallback: regex sobre el JSON del verdict.
  try {
    const raw = JSON.stringify(v ?? '');
    if (/red|critical/.test(raw)) return 2;
    if (/yellow|attention|degrad|fail|down|error/.test(raw)) return 1;
  } catch {
    /* noop */
  }
  return 0;
}

function overallMood(state: CodeState): 'ok' | 'attention' | 'critical' {
  const sc = state.autonomous_sidecar;
  if (!sc.reachable) return 'critical';
  const vl = verdictLevel(state);
  if (vl === 2) return 'critical';
  if (vl === 1) return 'attention';
  const failing = failingAgents(state);
  if (failing.length > 0) return 'attention';
  if (!state.prediction_sidecar.reachable || (state.llm_sidecar && !state.llm_sidecar.reachable))
    return 'attention';
  return 'ok';
}

function moodPhrase(mood: string): string {
  return mood === 'critical'
    ? 'me siento bastante mal'
    : mood === 'attention'
      ? 'ando medio justo'
      : 'estoy en verde';
}

function cap(s: string): string {
  return s.length ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Respuesta determinista: reglas sobre datos reales, español rioplatense. */
function deterministicReply(
  message: string,
  state: CodeState,
  briefing: BriefingLite | null
): string {
  const m = message.toLowerCase();
  const sc = state.autonomous_sidecar;
  const agents = sc.agents ?? [];
  const failing = failingAgents(state);
  const dirty = state.git?.dirty_files ?? 0;
  const mood = overallMood(state);

  if (/^(hola|buenas|buen d[ií]a|buenas tardes|buenas noches|hey|qu[eé] tal|ey)\b/.test(m)) {
    return `¡Hola! ${cap(moodPhrase(mood))}. ¿Querés que te cuente del sistema, de los agentes o de git?`;
  }

  if (/mejorar|consej|recomiend|deuda|optimiz|refactor|limpiar/.test(m)) {
    const top = briefing?.priority_items?.[0];
    if (top?.title || top?.detail) {
      return `Lo más urgente según el briefing: ${top.title ?? top.detail}. Hay ${briefing?.priority_items?.length ?? 0} pendientes en total.`;
    }
    if (dirty > 30) {
      return `Primero lo primero: tenés ${dirty} archivos sin commitear. Commiteá o revisá el working tree antes de tocar nada más.`;
    }
    if (failing.length > 0) {
      return `Hay agentes fallando: ${failing.join(', ')}. Arrancaría por revisar por qué cayeron antes de sumar deuda nueva.`;
    }
    return 'Sin urgencias detectadas. Si querés profundizar, el panel de deuda técnica del IDE o un WiringAuditAgent te dan el próximo paso.';
  }

  if (/agente|subagent|roster|qui[eé]nes trabajan|ej[eé]rcito/.test(m)) {
    const failing = failingAgents(state);
    return `${agents.length} agentes registrados` +
      (failing.length ? ` — reportando fallos: ${failing.join(', ')}` : '') +
      '. El roster completo está en /api/v1/subagents/list.';
  }

  if (/predic|forecast|aprendiz/.test(m)) {
    return `El sidecar de predicción (:8087) está ${state.prediction_sidecar.reachable ? 'online — el loop predict→execute→learn funciona' : 'CAÍDO — no está aprendiendo de nada'}.`;
  }

  if (/voz|hablar|llm|modelo|ollama/.test(m)) {
    const up = state.llm_sidecar ? state.llm_sidecar.reachable : true;
    return `Mi voz depende del LLM sidecar (:8092), que está ${up ? 'online' : 'CAÍDO — estoy mudo hasta que vuelva'}. Modelo actual: ${MODEL} (${LLM_DISABLED ? 'voz determinista, sin LLM' : 'narración por modelo'})}.`;
  }

  if (/git|commit|cambio|branch|rama|sucio|archivos/.test(m)) {
    if (!state.git) return 'No pude leer git ahora mismo.';
    return `Rama ${state.git.branch ?? '?'} — ${dirty} archivos sin commitear. Último commit: ${state.git.last_commit ?? '?'}.`;
  }

  if (/briefing|resumen|pendiente|aprobaci|urgente/.test(m)) {
    if (!briefing) return 'No hay briefing disponible ahora — el GuardianBriefingAgent lo genera cada 6 horas.';
    const top = briefing.priority_items?.[0];
    return `${briefing.headline ?? briefing.status ?? 'Briefing sin headline'}` +
      (top?.title || top?.detail ? ` Lo más urgente: ${top.title ?? top.detail}.` : '');
  }

  if (/actuar|hac[eé]|ejecut|corr[eé]|lanza|arregl/.test(m)) {
    if (!sc.reachable) return 'No puedo actuar: el sidecar de agentes está caído. Primero hay que levantarlo.';
    const failing = failingAgents(state);
    if (failing.length > 0) return `Te sugiero revisar ${failing[0]} primero — está reportando fallos. Tocá la llave y elijo el agente correcto.`;
    if (dirty > 30) return `Te sugiero un AutoRepairAgent para revisar esos ${dirty} archivos sin commitear. Tocá la llave y te confirmo antes de lanzar.`;
    return 'Todo se ve sano. Si querés igual, tocá la llave y lanzo un chequeo genérico.';
  }

  if (/c[oó]mo est[aá]|estado|salud|status|sistema|todo bien|qu[eé] tal el/.test(m)) {
    const parts = [
      `${cap(moodPhrase(mood))}.`,
      `Sidecar de agentes: ${sc.reachable ? `online, ${agents.length} registrados` : 'CAÍDO'}.`,
      `Predicción: ${state.prediction_sidecar.reachable ? 'online' : 'offline'}.`,
      `LLM/voz: ${(state.llm_sidecar?.reachable ?? true) ? 'online' : 'offline'}.`,
      state.git ? `Git: ${dirty} archivos sin commitear en ${state.git.branch ?? '?'}.` : '',
    ].filter(Boolean);
    if (failing.length) parts.push(`Fallando: ${failing.join(', ')}.`);
    if (briefing?.headline && briefing.status !== 'ok') parts.push(briefing.headline);
    return parts.join(' ');
  }

  return 'No tengo una respuesta armada para eso. Puedo contarte del estado del sistema, los agentes, git, el briefing o qué conviene mejorar — todo con datos reales, sin inventar.';
}

/** Emite el texto como NDJSON protocolo Ollama (una oración por línea)
 *  para que el frontend haga TTS por oración igual que con el LLM. */
function emitNdjson(res: express.Response, text: string): void {
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  const sentences = text.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g) ?? [text];
  for (const s of sentences) {
    const piece = s.trim();
    if (!piece) continue;
    res.write(JSON.stringify({ message: { content: piece + ' ' }, done: false }) + '\n');
  }
  res.write(JSON.stringify({ done: true }) + '\n');
  res.end();
}

router.get('/state', async (_req, res) => {
  try {
    res.json(await collectCodeState());
  } catch (error) {
    res.status(500).json({ error: 'Failed to collect code state' });
  }
});

/**
 * GET /api/v1/avatar/briefing — último briefing del GuardianBriefingAgent
 * (se autogenera cada 6h en el sidecar y persiste en
 * .agents/guardian/briefing-latest.json). Proxy server-side con
 * x-sidecar-key; el frontend lo usa para la voz proactiva del avatar.
 */
router.get('/briefing', async (_req, res) => {
  try {
    const r = await sidecarClient.get(`${SIDECAR_URL}/api/v1/subagents/guardian/briefing`, {
      timeout: 5_000,
    });
    res.json(r.data);
  } catch (error) {
    res.status(502).json({
      error: 'guardian briefing unavailable',
      detail: error instanceof Error ? error.message : 'fetch failed',
    });
  }
});

interface ChatHistoryTurn {
  role: string;
  content: string;
}

router.post('/chat', async (req, res) => {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message) {
      res.status(400).json({ error: 'message is required' });
      return;
    }
    const page = typeof req.body?.page === 'string' ? req.body.page : undefined;
    const history: ChatHistoryTurn[] = Array.isArray(req.body?.history)
      ? req.body.history
          .filter(
            (t: unknown): t is ChatHistoryTurn =>
              typeof t === 'object' &&
              t !== null &&
              ['user', 'assistant'].includes((t as ChatHistoryTurn).role) &&
              typeof (t as ChatHistoryTurn).content === 'string'
          )
          .slice(-8)
      : [];

    const state = await collectCodeState();
    const stateText = summarizeForPrompt(state);

    const userContent =
      `${message}` + (page ? `\n(página/contexto desde donde pregunta: ${page})` : '');

    const messages = [
      {
        role: 'system',
        content: `${SYSTEM_PROMPT}\n\nESTADO DEL SISTEMA (relevado ahora):\n${stateText}`,
      },
      ...history.map((t) => ({ role: t.role, content: t.content.slice(0, 1000) })),
      { role: 'user', content: userContent },
    ];

    const wantStream = req.body?.stream === true;

    // Modo determinista: AVATAR_CODE_LLM=off lo fuerza globalmente;
    // body.deterministic=true lo pide el caller. Sin modelo, las
    // respuestas salen de reglas sobre datos reales — igual de
    // honestas, instantáneas y gratis.
    if (LLM_DISABLED || req.body?.deterministic === true) {
      const briefing = await fetchBriefing();
      const reply = deterministicReply(message, state, briefing);
      if (wantStream) {
        emitNdjson(res, reply);
        return;
      }
      res.json({
        reply,
        model: 'deterministic',
        mode: 'deterministic',
        state_captured_at: state.captured_at,
      });
      return;
    }

    if (wantStream) {
      // Proxy NDJSON crudo: el frontend parsea el protocolo Ollama
      // ({message:{content}, done}) igual que /api/llm/chat.
      try {
        const upstream = await fetch(`${LLM_URL}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: MODEL,
            stream: true,
            messages,
            options: { temperature: 0.5, num_predict: 220 },
          }),
          signal: AbortSignal.timeout(120_000),
        });
        if (!upstream.ok || !upstream.body) {
          res.status(502).json({ error: 'llm sidecar stream unavailable' });
          return;
        }
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        req.on('close', () => {
          void reader.cancel().catch(() => {});
        });
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            res.write(decoder.decode(value, { stream: true }));
          }
          res.write(decoder.decode());
        } finally {
          res.end();
        }
        return;
      } catch (error) {
        console.error('Avatar code chat stream error:', error);
        res.status(502).json({ error: 'llm sidecar stream failed' });
        return;
      }
    }

    const llmRes = await axios.post(
      `${LLM_URL}/api/chat`,
      {
        model: MODEL,
        stream: false,
        messages,
        options: { temperature: 0.5, num_predict: 220 },
      },
      { timeout: CHAT_TIMEOUT_MS }
    );

    const data = llmRes.data as { message?: { content?: string }; response?: string };
    const reply =
      typeof data?.message?.content === 'string' && data.message.content.trim()
        ? data.message.content.trim()
        : typeof data?.response === 'string' && data.response.trim()
          ? data.response.trim()
          : 'Estoy con la cabeza en otro lado. Probá de nuevo.';

    res.json({ reply, model: MODEL, state_captured_at: state.captured_at });
  } catch (error) {
    console.error('Avatar code chat error:', error);
    // Si el LLM sidecar no responde, el avatar NO se queda mudo:
    // cae al motor determinista con los mismos datos reales.
    try {
      const fallbackMessage =
        typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (fallbackMessage) {
        const briefing = await fetchBriefing();
        const reply = deterministicReply(
          fallbackMessage,
          await collectCodeState(),
          briefing
        );
        if (req.body?.stream === true) {
          emitNdjson(res, reply);
          return;
        }
        res.json({
          reply,
          model: 'deterministic',
          mode: 'deterministic_fallback',
          state_captured_at: new Date().toISOString(),
        });
        return;
      }
    } catch {
      /* noop */
    }
    res.status(502).json({
      error: 'Code avatar backend unavailable',
      reply: 'No pude conectarme con el sistema ahora. Revisá que los sidecars estén levantados.',
    });
  }
});

export default router;
