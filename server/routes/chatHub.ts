/**
 * Chat Hub Routes - centro de notificaciones y feedback del chat híbrido
 *
 * Endpoints:
 * - GET  /api/v1/chat-hub/insights  - notificaciones proactivas + sugerencias
 *   (claims ledger, Compass, Escuadra, legal gate, debt-triage)
 * - POST /api/v1/chat-hub/feedback  - persiste manito arriba/abajo (admin)
 * - GET  /api/v1/chat-hub/stats     - agregados de feedback + frescura de fuentes
 *
 * Las fuentes son artefactos JSON ya generados por los gates del repo
 * (.local-runtime/, .agents/data/, .harness/). Este router NO ejecuta
 * scripts: solo lee el último estado conocido — freshness se reporta.
 */

import { Router, Request, Response } from 'express';
import logger from '../services/logger.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import fs from 'node:fs/promises';
import path from 'node:path';

const router = Router();

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const FEEDBACK_PATH = path.join(REPO_ROOT, '.agents', 'data', 'chat-hub', 'feedback.jsonl');
const STALE_MS = 6 * 60 * 60 * 1000; // 6h

interface HubNotification {
  id: string;
  kind: 'claims' | 'compass' | 'square' | 'legal' | 'debt';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  route?: string;
  source_at?: string;
}

interface HubSuggestion {
  id: string;
  text: string;
  prompt?: string;
  route?: string;
}

async function readJson(relPath: string): Promise<any | null> {
  try {
    const raw = await fs.readFile(path.join(REPO_ROOT, relPath), 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function ageHours(iso?: string): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.round(((Date.now() - t) / 3600000) * 10) / 10;
}

function isStale(iso?: string): boolean {
  const h = ageHours(iso);
  return h === null || h * 3600000 > STALE_MS;
}

/**
 * GET /api/v1/chat-hub/insights
 *
 * Agrega el último estado de los gates en una bandeja de notificaciones
 * + sugerencias accionables (los "pensamientos" proactivos del chat).
 */
router.get('/insights', async (_req: Request, res: Response) => {
  try {
    const [claims, compass, square, legal, debt] = await Promise.all([
      readJson('.local-runtime/claims-latest.json'),
      readJson('.agents/data/compass/state-latest.json'),
      readJson('.agents/data/square/state-latest.json'),
      readJson('.harness/legal-gate.json'),
      readJson('.agents/data/debt-triage-latest.json'),
    ]);

    const notifications: HubNotification[] = [];
    const suggestions: HubSuggestion[] = [];
    const sources: Record<string, { at?: string; age_hours: number | null; stale: boolean }> = {};

    // ── Claims ledger (promesa ↔ realidad) ──────────────────────────────
    if (claims) {
      const c = claims.counts || {};
      const at = claims.generated_at;
      sources.claims = { at, age_hours: ageHours(at), stale: isStale(at) };
      if ((c.FAIL || 0) > 0) {
        notifications.push({
          id: 'claims-fail',
          kind: 'claims',
          severity: 'critical',
          title: `${c.FAIL} claims públicos rotos`,
          detail: `El claims ledger detectó ${c.FAIL} FAIL. Ejecutá \`npm run claims:verify\` para ver cuáles.`,
          route: '/admin/internal/chat-hub',
          source_at: at,
        });
        suggestions.push({
          id: 'sug-claims-fix',
          text: `Arreglar ${c.FAIL} claims rotos`,
          prompt: '¿Qué claims están rotos y cómo los arreglo? mostrame claims:verify',
        });
      } else if ((c.WARN || 0) > 0) {
        notifications.push({
          id: 'claims-warn',
          kind: 'claims',
          severity: 'warning',
          title: `${c.WARN} claims en WARN`,
          detail: `WARN: ${(claims.warns || []).join(', ') || 'sin detalle'}.`,
          route: '/admin/internal/chat-hub',
          source_at: at,
        });
      }
      if (isStale(at)) {
        notifications.push({
          id: 'claims-stale',
          kind: 'claims',
          severity: 'info',
          title: 'Claims ledger desactualizado',
          detail: 'Corré `npm run claims:verify` para refrescar la foto promesa↔realidad.',
          source_at: at,
        });
      }
    } else {
      notifications.push({
        id: 'claims-missing',
        kind: 'claims',
        severity: 'info',
        title: 'Claims ledger sin datos',
        detail: 'Nunca corrió `npm run claims:verify`. Es el gate promesa↔realidad.',
      });
    }

    // ── Compass (salud del stack) ───────────────────────────────────────
    if (compass) {
      const at = compass.generated_at;
      const verdict = compass.verdict?.verdict;
      sources.compass = { at, age_hours: ageHours(at), stale: isStale(at) };
      if (verdict && verdict !== 'green') {
        notifications.push({
          id: 'compass-degraded',
          kind: 'compass',
          severity: verdict === 'red' ? 'critical' : 'warning',
          title: `Compass: veredicto ${verdict}`,
          detail: (compass.verdict?.reasons || []).join(' · ') || 'Sin razones registradas.',
          route: '/admin/internal/monitoring',
          source_at: at,
        });
      }
      const pending = compass.verdict?.pending_approvals || 0;
      if (pending > 0) {
        notifications.push({
          id: 'compass-approvals',
          kind: 'compass',
          severity: 'info',
          title: `${pending} aprobaciones pendientes`,
          detail: 'Compass tiene intervenciones esperando aprobación humana.',
          route: '/admin/internal/monitoring',
          source_at: at,
        });
      }
    }

    // ── Escuadra (cuadratura del sistema) ───────────────────────────────
    if (square) {
      const at = square.generated_at;
      sources.square = { at, age_hours: ageHours(at), stale: isStale(at) };
      const degraded = (square.checks || []).filter(
        (ch: any) => ch.status && ch.status !== 'ok' && ch.status !== 'nominal'
      );
      if (square.status && square.status !== 'ok' && square.status !== 'nominal') {
        notifications.push({
          id: 'square-deviation',
          kind: 'square',
          severity: 'warning',
          title: `Escuadra: ${square.status} (score ${square.squareness ?? '?'})`,
          detail:
            degraded.map((ch: any) => `${ch.label}: ${ch.status}`).join(' · ') ||
            'Desviaciones menores detectadas.',
          route: '/admin/internal/monitoring',
          source_at: at,
        });
      }
    }

    // ── Legal gate ──────────────────────────────────────────────────────
    if (legal?.verticals) {
      const verticals = Object.values(legal.verticals) as any[];
      const pending = verticals.filter((v) => v.status === 'pending').length;
      const partial = verticals.filter((v) => v.status === 'partial').length;
      const globalPending = (legal.global_pending || []).length;
      sources.legal = { at: legal.generated_at, age_hours: null, stale: false };
      if (pending > 0 || partial > 0) {
        notifications.push({
          id: 'legal-pending',
          kind: 'legal',
          severity: pending > 5 ? 'warning' : 'info',
          title: `Legal gate: ${pending} pending · ${partial} partial`,
          detail: `${globalPending} decisiones legales globales abiertas (ToS mints, P2P $BYE, validación profesional).`,
          route: '/admin/internal/chat-hub',
          source_at: legal.generated_at,
        });
        suggestions.push({
          id: 'sug-legal',
          text: `Revisar cobertura legal (${pending + partial} verticales)`,
          prompt: '¿Qué verticales tienen el legal gate pendiente y cuál es el riesgo de cada una?',
          route: '/admin/internal/chat-hub',
        });
      }
    }

    // ── Debt triage ─────────────────────────────────────────────────────
    if (debt?.summary) {
      const at = debt.ts;
      const s = debt.summary;
      sources.debt = { at, age_hours: ageHours(at), stale: isStale(at) };
      if ((s.critical_count || 0) > 0 || (s.high_count || 0) > 0) {
        const top = (debt.top || [])
          .slice(0, 3)
          .map((t: any) => `${t.file?.split('/').pop()}:${t.line} (${t.debt_type})`)
          .join(' · ');
        notifications.push({
          id: 'debt-high',
          kind: 'debt',
          severity: (s.critical_count || 0) > 0 ? 'critical' : 'warning',
          title: `Deuda técnica: ${s.high_count || 0} HIGH · ${s.critical_count || 0} critical`,
          detail: top ? `Top: ${top}` : 'Corré el triage para detalle.',
          route: '/admin/internal/debt-technical',
          source_at: at,
        });
        suggestions.push({
          id: 'sug-debt',
          text: `Atacar ${s.high_count || 0} deudas HIGH en ${debt.scope || 'rust-llm-sidecar'}`,
          prompt: '¿Cuáles son las deudas técnicas HIGH abiertas y por cuál conviene empezar?',
          route: '/admin/internal/debt-technical',
        });
      }
    }

    // ── Sugerencias base (siempre presentes) ────────────────────────────
    suggestions.unshift(
      {
        id: 'sug-onboarding',
        text: '¿Qué deberíamos trabajar hoy? (onboarding guiado)',
        prompt: '¿Qué es lo más prioritario para trabajar ahora? dame el plan session:next',
      },
      {
        id: 'sug-claims',
        text: '¿La web promete lo que realmente funciona?',
        prompt: 'Verificá los claims públicos contra la realidad (claims ledger)',
      }
    );

    const severityRank = { critical: 0, warning: 1, info: 2 };
    notifications.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

    res.json({
      generated_at: new Date().toISOString(),
      unread_hint: notifications.filter((n) => n.severity !== 'info').length,
      notifications,
      suggestions: suggestions.slice(0, 6),
      sources,
    });
  } catch (error) {
    logger.error('chat-hub insights failed', { error });
    res.status(500).json({ error: 'Error generando insights del chat hub' });
  }
});

/**
 * POST /api/v1/chat-hub/feedback  (admin)
 *
 * Persiste feedback de respuestas del chat (manito arriba/abajo) como JSONL
 * en .agents/data/chat-hub/feedback.jsonl — insumo para stats y mejora.
 */
router.post('/feedback', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { rating, source, latency_ms, cached, session_id, message_excerpt, comment } =
      req.body || {};

    if (rating !== 'up' && rating !== 'down') {
      return res.status(400).json({ error: 'rating debe ser "up" o "down"' });
    }

    const entry = {
      ts: new Date().toISOString(),
      rating,
      source: typeof source === 'string' ? source.slice(0, 80) : undefined,
      latency_ms: typeof latency_ms === 'number' ? latency_ms : undefined,
      cached: !!cached,
      session_id: typeof session_id === 'string' ? session_id.slice(0, 80) : undefined,
      message_excerpt:
        typeof message_excerpt === 'string' ? message_excerpt.slice(0, 280) : undefined,
      comment: typeof comment === 'string' ? comment.slice(0, 500) : undefined,
    };

    await fs.mkdir(path.dirname(FEEDBACK_PATH), { recursive: true });
    await fs.appendFile(FEEDBACK_PATH, JSON.stringify(entry) + '\n', 'utf8');
    res.json({ ok: true });
  } catch (error) {
    logger.error('chat-hub feedback failed', { error });
    res.status(500).json({ error: 'Error persistiendo feedback' });
  }
});

/**
 * GET /api/v1/chat-hub/stats
 *
 * Agregados del feedback persistido + conteos de la última bandeja de insights.
 */
router.get('/stats', async (_req: Request, res: Response) => {
  try {
    let total = 0;
    let up = 0;
    let down = 0;
    const bySource: Record<string, { up: number; down: number }> = {};
    const recent: any[] = [];

    try {
      const raw = await fs.readFile(FEEDBACK_PATH, 'utf8');
      const lines = raw.trim().split('\n').filter(Boolean);
      // Últimas 5000 líneas alcanzan para stats honestas sin leer todo.
      for (const line of lines.slice(-5000)) {
        try {
          const e = JSON.parse(line);
          total++;
          if (e.rating === 'up') up++;
          else if (e.rating === 'down') down++;
          const src = e.source || 'desconocido';
          bySource[src] = bySource[src] || { up: 0, down: 0 };
          if (e.rating === 'up') bySource[src].up++;
          else if (e.rating === 'down') bySource[src].down++;
          recent.push(e);
        } catch {
          /* línea corrupta: skip */
        }
      }
    } catch {
      /* archivo aún no existe */
    }

    res.json({
      feedback: {
        total,
        up,
        down,
        ratio: total > 0 ? Math.round((up / total) * 1000) / 10 : null,
        by_source: bySource,
        recent: recent.slice(-20).reverse(),
      },
      generated_at: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('chat-hub stats failed', { error });
    res.status(500).json({ error: 'Error generando stats del chat hub' });
  }
});

export default router;
