/**
 * Social Guard — detector de manipulación / ingeniería social para usuarios.
 *
 * Superficie autenticada (cualquier usuario logueado, NO admin) que expone
 * el modo `detect`/`scan_batch` de ArgosAgent (:8084) como antifraude
 * self-service: el usuario pega un mensaje sospechoso (SMS, email, chat)
 * y recibe tácticas detectadas + risk_score + recomendaciones.
 *
 * Los modos `generate_honeypot` y `assess` quedan FUERA de esta superficie:
 * generar cebo de ingeniería social es dual-use y su uso legítimo es
 * red-team interno — disponible solo vía /api/v1/subagents/execute (admin).
 *
 * Seguridad:
 * - SIDECAR_API_KEY y x-agent-vc se inyectan server-side, nunca desde el browser.
 * - Caps de payload estrictos (text ≤ 20KB, messages ≤ 50×4KB, texts ≤ 200).
 * - Rate limit en memoria por userId (30 req/min) — fail-open si no hay user.
 * - `use_llm`/`semantic` se acepta como boolean opt-in en /scan (análisis
 *   semántico vía :8092, fail-open a heurística si el LLM falla).
 */

import { Router, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import logger from '../services/logger.js';
import { agentVcHeaders } from '../services/agentVc.js';
import { resolveAutonomousSidecarUrl } from '../services/activeSidecar.js';

const router = Router();

// Blue-green: resolver por llamada — el slot activo puede ser :9084.
const SIDECAR_URL = () => resolveAutonomousSidecarUrl();

const MAX_TEXT_CHARS = 20_000;
const MAX_MESSAGES = 50;
const MAX_MESSAGE_CHARS = 4_000;
const MAX_BATCH = 200;
const RATE_LIMIT_PER_MIN = 30;

// ── rate limit en memoria (por usuario) ───────────────────────────────
const hits = new Map<string, number[]>();

function rateLimited(key: string): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  const arr = (hits.get(key) || []).filter((t) => t > windowStart);
  if (arr.length >= RATE_LIMIT_PER_MIN) {
    hits.set(key, arr);
    return true;
  }
  arr.push(now);
  hits.set(key, arr);
  // hygiene: evitar crecimiento ilimitado del Map
  if (hits.size > 10_000) {
    for (const [k, v] of hits) {
      const fresh = v.filter((t) => t > windowStart);
      if (fresh.length === 0) hits.delete(k);
      else hits.set(k, fresh);
    }
  }
  return false;
}

function userKey(req: Request): string {
  const u = (req as any).user;
  return String(u?.id || u?.sub || u?.email || req.ip || 'anon');
}

// ── sanitización de input ─────────────────────────────────────────────

function sanitizeText(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  if (!t) return undefined;
  return t.slice(0, MAX_TEXT_CHARS);
}

function sanitizeMessages(v: unknown): Array<{ from?: string; text: string }> | undefined {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_MESSAGES) return undefined;
  const out: Array<{ from?: string; text: string }> = [];
  for (const m of v) {
    if (!m || typeof m !== 'object') continue;
    const text = sanitizeText((m as any).text ?? (m as any).content);
    if (!text) continue;
    const from = typeof (m as any).from === 'string' ? (m as any).from.slice(0, 40) : undefined;
    out.push({ ...(from ? { from } : {}), text: text.slice(0, MAX_MESSAGE_CHARS) });
  }
  return out.length ? out : undefined;
}

function sanitizeTexts(v: unknown): string[] | undefined {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_BATCH) return undefined;
  const out = v.map((t) => sanitizeText(t)).filter((t): t is string => Boolean(t));
  return out.length ? out : undefined;
}

// ── proxy al sidecar ──────────────────────────────────────────────────

async function executeArgos(parameters: Record<string, unknown>, res: Response): Promise<void> {
  try {
    const response = await fetch(`${SIDECAR_URL()}/api/v1/autonomous/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.SIDECAR_API_KEY && {
          'x-sidecar-key': process.env.SIDECAR_API_KEY,
        }),
        ...agentVcHeaders(),
      },
      body: JSON.stringify({
        task_id: `social-guard-${randomUUID()}`,
        agent_name: 'ArgosAgent',
        task_type: 'detect_manipulation',
        parameters,
        background: false,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const data = await response.json().catch(() => null);
    if (response.status >= 500) {
      res.status(502).json({
        success: false,
        error: 'social_guard_unavailable',
        error_code: 'SIDECAR_UNAVAILABLE',
      });
      return;
    }
    res.status(response.status).json(data);
  } catch (error) {
    logger.warn('social-guard: sidecar call failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(502).json({
      success: false,
      error: 'social_guard_unavailable',
      error_code: 'SIDECAR_UNAVAILABLE',
    });
  }
}

// ── endpoints ─────────────────────────────────────────────────────────

/**
 * POST /api/v1/social-guard/scan
 * Body: { text } o { messages: [{from?, text}] }
 * Devuelve el análisis de ArgosAgent mode=detect.
 */
router.post('/scan', async (req: Request, res: Response) => {
  const key = userKey(req);
  if (rateLimited(key)) {
    res.status(429).json({ success: false, error: 'rate_limited', retry_after_seconds: 60 });
    return;
  }
  const text = sanitizeText(req.body?.text);
  const messages = sanitizeMessages(req.body?.messages);
  if (!text && !messages) {
    res.status(400).json({
      success: false,
      error: 'invalid_input',
      detail: 'Se requiere `text` (string) o `messages` (array no vacía).',
    });
    return;
  }
  const useLlm =
    req.body?.use_llm === true || req.body?.semantic === true || req.body?.deep_analysis === true;
  await executeArgos(
    {
      mode: 'detect',
      ...(text ? { text } : {}),
      ...(messages ? { messages } : {}),
      ...(useLlm ? { use_llm: true } : {}),
    },
    res
  );
});

/**
 * POST /api/v1/social-guard/batch
 * Body: { texts: string[] } — scan masivo, devuelve results[] por texto.
 */
router.post('/batch', async (req: Request, res: Response) => {
  const key = userKey(req);
  if (rateLimited(key)) {
    res.status(429).json({ success: false, error: 'rate_limited', retry_after_seconds: 60 });
    return;
  }
  const texts = sanitizeTexts(req.body?.texts);
  if (!texts) {
    res.status(400).json({
      success: false,
      error: 'invalid_input',
      detail: `Se requiere \`texts\` (array de 1-${MAX_BATCH} strings no vacíos).`,
    });
    return;
  }
  await executeArgos({ mode: 'scan_batch', texts }, res);
});

/**
 * GET /api/v1/social-guard/health
 * Ping liviano: verifica que el sidecar responde (sin ejecutar tarea).
 */
router.get('/health', async (_req: Request, res: Response) => {
  try {
    const response = await fetch(`${SIDECAR_URL()}/health`, {
      signal: AbortSignal.timeout(5_000),
    });
    res.status(response.ok ? 200 : 503).json({
      success: response.ok,
      sidecar: 'rust-autonomous-sidecar',
      status: response.status,
    });
  } catch {
    res
      .status(503)
      .json({ success: false, sidecar: 'rust-autonomous-sidecar', status: 'unreachable' });
  }
});

export default router;
