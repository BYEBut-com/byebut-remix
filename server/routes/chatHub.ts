/**
 * Chat Hub Routes - centro de notificaciones y feedback del chat híbrido
 *
 * Endpoints:
 * - GET  /api/v1/chat-hub/insights  - notificaciones proactivas + sugerencias
 *   (claims ledger, Compass, Escuadra, legal gate, debt-triage)
 * - POST /api/v1/chat-hub/feedback  - persiste manito arriba/abajo (usuario autenticado)
 * - GET  /api/v1/chat-hub/stats     - agregados de feedback + frescura de fuentes
 * - GET  /api/v1/chat-hub/improvement-queue - cola de mejora (admin)
 * - POST /api/v1/chat-hub/improvement-queue/:id/status - triage humano (admin)
 *
 * Las fuentes son artefactos JSON ya generados por los gates del repo
 * (.local-runtime/, .agents/data/, .harness/). Este router NO ejecuta
 * scripts: solo lee el último estado conocido — freshness se reporta.
 *
 * Feedback negativo → cola de mejora: dedup por (fuente + extracto
 * normalizado), clasificación heurística y misión propuesta. Nada muta
 * código automáticamente: la ejecución requiere aprobación humana.
 */

import { Router, Request, Response } from 'express';
import logger from '../services/logger.js';
import {
  authenticateUser,
  extractJWT,
  requireAdmin,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const router = Router();

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const FEEDBACK_PATH = path.join(REPO_ROOT, '.agents', 'data', 'chat-hub', 'feedback.jsonl');
const QUEUE_PATH = path.join(REPO_ROOT, '.agents', 'data', 'chat-hub', 'improvement-queue.json');
const STALE_MS = 6 * 60 * 60 * 1000; // 6h
const QUEUE_MAX_ITEMS = 200;

type SuggestionAction = 'consult' | 'mission' | 'navigate' | 'diagnose' | 'evidence';

interface HubNotification {
  id: string;
  kind: 'claims' | 'compass' | 'square' | 'legal' | 'debt' | 'infra' | 'feedback';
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
  /** Qué hace el chip al clic: consultar (prompt al chat), mission (crear misión),
   *  navigate (abrir ruta interna), diagnose (correr diagnóstico), evidence (mostrar evidencia). */
  action: SuggestionAction;
  /** Qué gate/fuente alimenta esta sugerencia. */
  source: string;
  /** true si la acción muta estado y requiere aprobación humana antes de ejecutar. */
  requires_approval: boolean;
  /** Criterio observable que determina que la acción tuvo éxito. */
  success_criterion: string;
}

interface SourceFreshness {
  at?: string;
  age_hours: number | null;
  stale: boolean;
  missing?: boolean;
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

function suggestion(
  partial: Omit<HubSuggestion, 'requires_approval'> & { requires_approval?: boolean }
): HubSuggestion {
  return { requires_approval: false, ...partial };
}

/** Dedup defensivo de notificaciones por id (las fuentes pueden repetirse). */
function dedupNotifications(list: HubNotification[]): HubNotification[] {
  const seen = new Set<string>();
  return list.filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true)));
}

// ── Cola de mejora (feedback negativo → tarea propuesta) ────────────────

interface QueueItem {
  id: string;
  dedup_key: string;
  status: 'proposed' | 'approved' | 'rejected' | 'done';
  source?: string;
  classification: 'bug' | 'performance' | 'accuracy' | 'quality' | 'other';
  message_excerpt?: string;
  comment?: string;
  occurrences: number;
  first_seen: string;
  last_seen: string;
  proposed_action: string;
  requires_approval: true;
  success_criterion: string;
}

function classifyFeedback(text: string): QueueItem['classification'] {
  const t = text.toLowerCase();
  if (/error|fall|timeout|500|roto|bug|crash|negó|nego/.test(t)) return 'bug';
  if (/lento|slow|tarda|demora|performance|latencia/.test(t)) return 'performance';
  if (/incorrect|mal\b|alucin|dato|equivocad/.test(t)) return 'accuracy';
  if (/útil|util|bueno|mal|confuso|feo/.test(t)) return 'quality';
  return 'other';
}

function dedupKeyFor(entry: {
  source?: string;
  message_excerpt?: string;
  comment?: string;
}): string {
  const norm = (entry.message_excerpt || entry.comment || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return crypto
    .createHash('sha1')
    .update(`${entry.source || ''}|${norm}`)
    .digest('hex')
    .slice(0, 16);
}

async function readQueue(): Promise<{ items: QueueItem[] }> {
  const data = await readJson('.agents/data/chat-hub/improvement-queue.json');
  if (data && Array.isArray(data.items)) return data;
  return { items: [] };
}

async function enqueueNegativeFeedback(entry: {
  source?: string;
  message_excerpt?: string;
  comment?: string;
}): Promise<void> {
  const queue = await readQueue();
  const key = dedupKeyFor(entry);
  const now = new Date().toISOString();
  const open = queue.items.find(
    (i) => i.dedup_key === key && i.status !== 'done' && i.status !== 'rejected'
  );

  if (open) {
    open.occurrences += 1;
    open.last_seen = now;
    if (entry.comment && !open.comment) open.comment = entry.comment;
  } else {
    const classification = classifyFeedback(
      `${entry.source || ''} ${entry.message_excerpt || ''} ${entry.comment || ''}`
    );
    const excerpt = (entry.message_excerpt || entry.comment || 'sin extracto').slice(0, 140);
    queue.items.push({
      id: `qi-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      dedup_key: key,
      status: 'proposed',
      source: entry.source,
      classification,
      message_excerpt: entry.message_excerpt?.slice(0, 280),
      comment: entry.comment?.slice(0, 280),
      occurrences: 1,
      first_seen: now,
      last_seen: now,
      proposed_action: `Mejorar respuesta del chat (fuente: ${entry.source || 'desconocida'}, clasificación: ${classification}). Extracto: "${excerpt}". Proponer fix o ajuste de prompt y verificar con nuevo rating.`,
      requires_approval: true,
      success_criterion:
        'La fuente reduce su ratio de votos negativos en la ventana siguiente (ver /stats?rating=down).',
    });
  }

  // Cap: prioriza abiertos recientes, descarta los más viejos resueltos.
  if (queue.items.length > QUEUE_MAX_ITEMS) {
    queue.items.sort((a, b) => {
      const rank = (s: string) => (s === 'proposed' || s === 'approved' ? 0 : 1);
      return rank(a.status) - rank(b.status) || a.last_seen.localeCompare(b.last_seen);
    });
    queue.items = queue.items.slice(-QUEUE_MAX_ITEMS);
  }

  await fs.mkdir(path.dirname(QUEUE_PATH), { recursive: true });
  await fs.writeFile(QUEUE_PATH, JSON.stringify({ items: queue.items }, null, 2), 'utf8');
}

/**
 * GET /api/v1/chat-hub/insights
 *
 * Agrega el último estado de los gates en una bandeja de notificaciones
 * + sugerencias accionables (los "pensamientos" proactivos del chat).
 */
router.get('/insights', async (_req: Request, res: Response) => {
  try {
    const [claims, compass, square, legal, debt, gatesRadar] = await Promise.all([
      readJson('.local-runtime/claims-latest.json'),
      readJson('.agents/data/compass/state-latest.json'),
      readJson('.agents/data/square/state-latest.json'),
      readJson('.harness/legal-gate.json'),
      readJson('.agents/data/debt-triage-latest.json'),
      readJson('.local-runtime/gates-radar-latest.json'),
    ]);

    const notifications: HubNotification[] = [];
    const suggestions: HubSuggestion[] = [];
    const sources: Record<string, SourceFreshness> = {};

    // ── Claims ledger (promesa ↔ realidad) ──────────────────────────────
    if (claims) {
      const c = claims.counts || {};
      const at = claims.generated_at;
      sources.claims = { at, age_hours: ageHours(at), stale: isStale(at) };
      const fixOf = (id: string) =>
        (claims.results || []).find((r: any) => r.id === id)?.fix ?? null;
      const fixesFor = (ids: string[]) =>
        ids.map((id) => `• ${id}: ${fixOf(id) ?? 'sin fix registrado'}`).join(' ');
      if ((c.FAIL || 0) > 0) {
        notifications.push({
          id: 'claims-fail',
          kind: 'claims',
          severity: 'critical',
          title: `${c.FAIL} claims públicos rotos`,
          detail: `FAIL: ${(claims.fails || []).join(', ')}. ${(claims.fails || [])
            .map((id: string) => fixOf(id))
            .filter(Boolean)
            .join(' ')}`,
          route: '/admin/internal/chat-hub',
          source_at: at,
        });
        suggestions.push(
          suggestion({
            id: 'sug-claims-fix',
            text: `Arreglar ${c.FAIL} claims rotos`,
            prompt: `¿Qué claims están rotos y cómo los arreglo? ${(claims.fails || []).join(', ')}`,
            action: 'consult',
            source: 'claims-ledger (.local-runtime/claims-latest.json)',
            success_criterion: 'claims:verify reporta 0 FAIL publicados.',
          })
        );
      } else if ((c.WARN || 0) > 0) {
        notifications.push({
          id: 'claims-warn',
          kind: 'claims',
          severity: 'warning',
          title: `${c.WARN} claims en WARN`,
          detail: `WARN: ${(claims.warns || []).join(', ') || 'sin detalle'}. No son producción completa.`,
          route: '/admin/internal/chat-hub',
          source_at: at,
        });
      }
      if ((c.STALE || 0) > 0) {
        notifications.push({
          id: 'claims-stale-verdict',
          kind: 'claims',
          severity: 'warning',
          title: `${c.STALE} claims con evidencia vencida`,
          detail: `STALE: ${(claims.stale || []).join(', ')}. ${fixesFor(claims.stale || [])}`,
          route: '/admin/internal/chat-hub',
          source_at: at,
        });
      }
      if ((c.SKIP || 0) > 0) {
        notifications.push({
          id: 'claims-skip-debt',
          kind: 'claims',
          severity: 'info',
          title: `${c.SKIP} claims sin evidencia sondeable`,
          detail: `SKIP (deuda, no PASS): ${(claims.skips || []).join(', ') || 'sin detalle'}.`,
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
      sources.claims = { age_hours: null, stale: true, missing: true };
      notifications.push({
        id: 'claims-missing',
        kind: 'claims',
        severity: 'info',
        title: 'Claims ledger sin datos',
        detail: 'Nunca corrió `npm run claims:verify`. Es el gate promesa↔realidad.',
      });
    }

    // ── Gates radar (claims/legal/keep-honest/docs/hmac corren solos) ──
    if (gatesRadar) {
      const at = gatesRadar.generated_at;
      const gatesAge = ageHours(at);
      // El radar corre cada 30min: >1.5h sin corrida = fuente stale.
      sources.gates = { at, age_hours: gatesAge, stale: gatesAge === null || gatesAge > 1.5 };
      const degraded = gatesRadar.degraded || [];
      const alerts = gatesRadar.alerts || [];
      if (degraded.length > 0 || alerts.length > 0) {
        notifications.push({
          id: 'gates-degraded',
          kind: 'infra',
          severity: degraded.length > 0 ? 'critical' : 'warning',
          title: `Gates radar: ${degraded.length || alerts.length} gate(s) degradados`,
          detail: [
            degraded.length ? `Fallando: ${degraded.join(', ')}.` : '',
            alerts.length ? `Empeoraron: ${alerts.join(' · ')}.` : '',
            'Corren solos cada 30min — detalle en .local-runtime/gates-radar-latest.json',
          ]
            .filter(Boolean)
            .join(' '),
          route: '/admin/internal/chat-hub',
          source_at: at,
        });
      }
    } else {
      sources.gates = { age_hours: null, stale: true, missing: true };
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
        suggestions.push(
          suggestion({
            id: 'sug-compass',
            text: `Diagnosticar Compass (${verdict})`,
            prompt:
              '¿Por qué Compass está en veredicto ' +
              verdict +
              '? dame las razones y cómo volver a verde',
            action: 'diagnose',
            source: 'compass (.agents/data/compass/state-latest.json)',
            success_criterion: 'Compass verdict vuelve a green.',
          })
        );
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
    } else {
      sources.compass = { age_hours: null, stale: true, missing: true };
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
    } else {
      sources.square = { age_hours: null, stale: true, missing: true };
    }

    // ── Legal gate ──────────────────────────────────────────────────────
    if (legal?.verticals) {
      const verticals = Object.values(legal.verticals) as any[];
      const pending = verticals.filter((v) => v.status === 'pending').length;
      const partial = verticals.filter((v) => v.status === 'partial').length;
      const globalPending = (legal.global_pending || []).length;
      sources.legal = {
        at: legal.generated_at,
        age_hours: ageHours(legal.generated_at),
        stale: isStale(legal.generated_at),
      };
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
        suggestions.push(
          suggestion({
            id: 'sug-legal',
            text: `Revisar cobertura legal (${pending + partial} verticales)`,
            prompt:
              '¿Qué verticales tienen el legal gate pendiente y cuál es el riesgo de cada una?',
            route: '/admin/internal/chat-hub',
            action: 'consult',
            source: 'legal-gate (.harness/legal-gate.json)',
            success_criterion: 'legal:check baja la cantidad de verticales pending/partial.',
          })
        );
      }
    } else {
      sources.legal = { age_hours: null, stale: true, missing: true };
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
        suggestions.push(
          suggestion({
            id: 'sug-debt',
            text: `Atacar ${s.high_count || 0} deudas HIGH en ${debt.scope || 'rust-llm-sidecar'}`,
            prompt: '¿Cuáles son las deudas técnicas HIGH abiertas y por cuál conviene empezar?',
            route: '/admin/internal/debt-technical',
            action: 'mission',
            source: 'debt-triage (.agents/data/debt-triage-latest.json)',
            requires_approval: true,
            success_criterion: 'debt-triage reporta menos ítems HIGH/critical en el próximo run.',
          })
        );
      }
    } else {
      sources.debt = { age_hours: null, stale: true, missing: true };
    }

    // ── Cola de mejora (feedback negativo) ──────────────────────────────
    try {
      const queue = await readQueue();
      const open = queue.items.filter((i) => i.status === 'proposed' || i.status === 'approved');
      if (open.length > 0) {
        const worst = open.slice().sort((a, b) => b.occurrences - a.occurrences)[0]!;
        notifications.push({
          id: 'feedback-queue',
          kind: 'feedback',
          severity: 'warning',
          title: `${open.length} mejoras propuestas por feedback negativo`,
          detail: `La más repetida (${worst.occurrences}×, ${worst.classification}): "${(worst.message_excerpt || '').slice(0, 80)}". Requiere aprobación humana para ejecutar.`,
          route: '/admin/internal/chat-hub',
        });
        suggestions.push(
          suggestion({
            id: 'sug-feedback-queue',
            text: `Revisar ${open.length} mejoras propuestas por 👎`,
            route: '/admin/internal/chat-hub',
            action: 'evidence',
            source: 'improvement-queue (.agents/data/chat-hub/improvement-queue.json)',
            success_criterion: 'Cada ítem proposed tiene decisión humana (approved/rejected).',
          })
        );
      }
    } catch {
      /* cola aún no existe */
    }

    // ── Sugerencias base (siempre presentes) ────────────────────────────
    suggestions.unshift(
      suggestion({
        id: 'sug-onboarding',
        text: '¿Qué deberíamos trabajar hoy? (onboarding guiado)',
        prompt: '¿Qué es lo más prioritario para trabajar ahora? dame el plan session:next',
        action: 'consult',
        source: 'session-next (scripts/setup/session-next.mjs)',
        success_criterion: 'El plan devuelto coincide con el output de npm run session:next.',
      }),
      suggestion({
        id: 'sug-claims',
        text: '¿La web promete lo que realmente funciona?',
        prompt: 'Verificá los claims públicos contra la realidad (claims ledger)',
        action: 'diagnose',
        source: 'claims-ledger (.local-runtime/claims-latest.json)',
        success_criterion: 'Respuesta cita el estado real de claims:verify, no supuestos.',
      })
    );

    const severityRank = { critical: 0, warning: 1, info: 2 };
    notifications.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

    res.json({
      generated_at: new Date().toISOString(),
      unread_hint: notifications.filter((n) => n.severity !== 'info').length,
      notifications: dedupNotifications(notifications),
      suggestions: suggestions.slice(0, 6),
      sources,
    });
  } catch (error) {
    logger.error('chat-hub insights failed', { error });
    res.status(500).json({ error: 'Error generando insights del chat hub' });
  }
});

/**
 * POST /api/v1/chat-hub/feedback  (usuario autenticado)
 *
 * Persiste feedback de respuestas del chat (manito arriba/abajo) como JSONL
 * en .agents/data/chat-hub/feedback.jsonl — insumo para stats y mejora.
 * rating=down encola además una mejora propuesta en improvement-queue.json
 * (deduplicada; ejecución solo tras aprobación humana).
 */
router.post(
  '/feedback',
  extractJWT(),
  authenticateUser(),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        rating,
        source,
        latency_ms,
        cached,
        session_id,
        message_excerpt,
        comment,
        action_taken,
        task_id,
        outcome,
      } = req.body || {};

      if (rating !== 'up' && rating !== 'down') {
        return res.status(400).json({ error: 'rating debe ser "up" o "down"' });
      }

      const entry = {
        ts: new Date().toISOString(),
        user_id: req.user?.id,
        rating,
        source: typeof source === 'string' ? source.slice(0, 80) : undefined,
        latency_ms: typeof latency_ms === 'number' ? latency_ms : undefined,
        cached: !!cached,
        session_id: typeof session_id === 'string' ? session_id.slice(0, 80) : undefined,
        message_excerpt:
          typeof message_excerpt === 'string' ? message_excerpt.slice(0, 280) : undefined,
        comment: typeof comment === 'string' ? comment.slice(0, 500) : undefined,
        action_taken: typeof action_taken === 'string' ? action_taken.slice(0, 120) : undefined,
        task_id: typeof task_id === 'string' ? task_id.slice(0, 120) : undefined,
        outcome: typeof outcome === 'string' ? outcome.slice(0, 120) : undefined,
      };

      await fs.mkdir(path.dirname(FEEDBACK_PATH), { recursive: true });
      await fs.appendFile(FEEDBACK_PATH, JSON.stringify(entry) + '\n', 'utf8');

      if (rating === 'down') {
        // La cola no debe romper el voto: se intenta y se loguea si falla.
        try {
          await enqueueNegativeFeedback(entry);
        } catch (e) {
          logger.error('chat-hub improvement queue failed', { error: e });
        }
      }

      res.json({ ok: true });
    } catch (error) {
      logger.error('chat-hub feedback failed', { error });
      res.status(500).json({ error: 'Error persistiendo feedback' });
    }
  }
);

/**
 * GET /api/v1/chat-hub/improvement-queue  (admin)
 *
 * Cola de mejoras propuestas a partir de feedback negativo.
 * Cada ítem: dedup_key, classification, occurrences, proposed_action,
 * requires_approval, success_criterion, status.
 */
router.get('/improvement-queue', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const queue = await readQueue();
    res.json({
      generated_at: new Date().toISOString(),
      total: queue.items.length,
      open: queue.items.filter((i) => i.status === 'proposed' || i.status === 'approved').length,
      items: queue.items,
    });
  } catch (error) {
    logger.error('chat-hub improvement-queue failed', { error });
    res.status(500).json({ error: 'Error leyendo la cola de mejora' });
  }
});

/**
 * POST /api/v1/chat-hub/improvement-queue/:id/status  (admin)
 *
 * Triage humano de la cola: { status: 'approved' | 'rejected' | 'done' | 'proposed' }.
 * 'approved' habilita ejecución por el swarm; nada corre solo.
 */
router.post('/improvement-queue/:id/status', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { status } = req.body || {};
    const valid = ['proposed', 'approved', 'rejected', 'done'];
    if (!valid.includes(status)) {
      return res.status(400).json({ error: `status debe ser uno de: ${valid.join(', ')}` });
    }
    const queue = await readQueue();
    const item = queue.items.find((i) => i.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'item no encontrado' });
    item.status = status;
    item.last_seen = new Date().toISOString();
    await fs.mkdir(path.dirname(QUEUE_PATH), { recursive: true });
    await fs.writeFile(QUEUE_PATH, JSON.stringify(queue, null, 2), 'utf8');
    res.json({ ok: true, item });
  } catch (error) {
    logger.error('chat-hub queue status failed', { error });
    res.status(500).json({ error: 'Error actualizando la cola de mejora' });
  }
});

/**
 * GET /api/v1/chat-hub/stats
 *
 * Agregados del feedback persistido + conteos de la última bandeja de insights.
 * Filtros por query: ?source=, ?rating=up|down, ?from=ISO, ?to=ISO.
 */
router.get('/stats', async (req: Request, res: Response) => {
  try {
    const q = req.query || {};
    const filterSource = typeof q.source === 'string' ? q.source : undefined;
    const filterRating = q.rating === 'up' || q.rating === 'down' ? q.rating : undefined;
    const fromTs = typeof q.from === 'string' ? Date.parse(q.from) : NaN;
    const toTs = typeof q.to === 'string' ? Date.parse(q.to) : NaN;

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
          if (filterSource && e.source !== filterSource) continue;
          if (filterRating && e.rating !== filterRating) continue;
          const ts = Date.parse(e.ts || '');
          if (!Number.isNaN(fromTs) && (!Number.isNaN(ts) ? ts < fromTs : true)) continue;
          if (!Number.isNaN(toTs) && (!Number.isNaN(ts) ? ts > toTs : true)) continue;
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
      filters: {
        source: filterSource || null,
        rating: filterRating || null,
        from: typeof q.from === 'string' ? q.from : null,
        to: typeof q.to === 'string' ? q.to : null,
      },
      generated_at: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('chat-hub stats failed', { error });
    res.status(500).json({ error: 'Error generando stats del chat hub' });
  }
});

export default router;
