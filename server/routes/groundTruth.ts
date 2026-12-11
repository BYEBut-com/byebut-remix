/**
 * Ground Truth Routes — API de producto del motor de evaluación de proyectos.
 *
 * Expone la valuación canónica generada por `scripts/ground-truth/collect.mjs`
 * (reports/VALUATION_LATEST.json + snapshots en reports/ground-truth/) y
 * proxea el business outcome oracle del prediction sidecar (:8087) para que
 * un cliente pueda registrar predicciones de monetización y reportar sus
 * métricas reales (MRR/ARR/usuarios) — el loop predict→validate.
 *
 * Montado en /api/v1/ground-truth (auth requerida en todas las rutas).
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import logger from '../services/logger.js';
import { requireAuth } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = Router();
router.use(requireAuth);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const GT_DIR = path.join(ROOT, 'reports', 'ground-truth');
const VALUATION_LATEST = path.join(ROOT, 'reports', 'VALUATION_LATEST.json');
const COLLECT_SCRIPT = path.join(ROOT, 'scripts', 'ground-truth', 'collect.mjs');
const RUST_PREDICTION_SIDECAR_URL =
  process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';

let collectRunning = false;

// Multi-tenant: ?project=<id> o header x-project-id (default "default").
// Los proyectos no-default escriben VALUATION_LATEST.<id>.json y snapshots
// ground-truth-<ts>-<id>.json (ver scripts/ground-truth/collect.mjs).
function projectFromReq(req: Request): string {
  const raw = (req.query.project as string) || (req.headers['x-project-id'] as string) || 'default';
  const s = String(raw)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'default';
}

function valuationLatestPath(project: string): string {
  return project === 'default'
    ? VALUATION_LATEST
    : path.join(ROOT, 'reports', `VALUATION_LATEST.${project}.json`);
}

function snapshotMatchesProject(file: string, project: string): boolean {
  if (project === 'default') {
    // default = sin sufijo de proyecto: ground-truth-<TS>.json donde TS
    // termina en -SS (segundos). Los no-default llevan -<slug> extra.
    return /^ground-truth-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.json$/.test(file);
  }
  return file.endsWith(`-${project}.json`);
}

function readJsonSafe(file: string) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

// ============ VALUACIÓN CANÓNICA ============

/** GET /api/v1/ground-truth/latest — métricas + valuación del último run */
router.get('/latest', (req: Request, res: Response) => {
  const project = projectFromReq(req);
  const data = readJsonSafe(valuationLatestPath(project));
  if (!data) {
    return res
      .status(404)
      .json({ error: `sin valuación para project '${project}' — correr ground-truth primero` });
  }
  return res.json(data);
});

/** GET /api/v1/ground-truth/snapshots — lista de snapshots disponibles */
router.get('/snapshots', (req: Request, res: Response) => {
  const project = projectFromReq(req);
  if (!fs.existsSync(GT_DIR)) return res.json({ snapshots: [] });
  const snapshots = fs
    .readdirSync(GT_DIR)
    .filter((f) => f.endsWith('.json') && snapshotMatchesProject(f, project))
    .sort()
    .map((f) => {
      const full = path.join(GT_DIR, f);
      const stat = fs.statSync(full);
      const head = readJsonSafe(full);
      return {
        // run_id canónico = nombre de archivo sin extensión: es lo que
        // /snapshots/:run_id resuelve por substring sobre el filename.
        // head.run_id puede ser un UUID interno que NO matchea el archivo.
        run_id: f.replace(/\.json$/, ''),
        measured_at: head?.measured_at ?? null,
        git_sha: head?.git_sha ?? null,
        schema: head?.schema ?? null,
        size_bytes: stat.size,
        file: `reports/ground-truth/${f}`,
      };
    });
  return res.json({ snapshots });
});

/** GET /api/v1/ground-truth/snapshots/:run_id — snapshot completo */
router.get('/snapshots/:run_id', (req: Request, res: Response) => {
  if (!fs.existsSync(GT_DIR)) return res.status(404).json({ error: 'sin snapshots' });
  const project = projectFromReq(req);
  const id = String(req.params.run_id).replace(/[^a-zA-Z0-9_-]/g, '');
  const all = fs.readdirSync(GT_DIR);
  const exact = all.find((f) => f === `${id}.json` && snapshotMatchesProject(f, project));
  const candidates = exact
    ? [exact]
    : all.filter((f) => f.includes(id) && snapshotMatchesProject(f, project));
  if (!candidates.length) return res.status(404).json({ error: 'snapshot no encontrado' });
  const snapshotName = candidates[candidates.length - 1];
  if (!snapshotName) return res.status(404).json({ error: 'snapshot no encontrado' });
  const file = path.join(GT_DIR, snapshotName);
  return res.json(readJsonSafe(file));
});

/**
 * POST /api/v1/ground-truth/run — dispara una corrida del engine.
 * Async: responde {started:true} y el resultado aparece en /latest cuando
 * termina (el pipeline tarda ~1-2 min). No concurrente: 409 si ya corre.
 */
router.post('/run', (req: Request, res: Response) => {
  if (collectRunning) {
    return res.status(409).json({ error: 'ya hay una corrida en curso' });
  }
  collectRunning = true;
  const project = projectFromReq(req);
  const args = [COLLECT_SCRIPT, '--project', project];
  const root = (req.body?.root || req.query.root) as string | undefined;
  if (typeof root === 'string' && root.trim()) args.push('--root', root.trim());
  if (req.body?.engine === false) args.push('--no-engine');
  const child = spawn(process.execPath, args, {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: false,
    windowsHide: true,
  });
  let stderrTail = '';
  child.stderr?.on('data', (d) => {
    stderrTail = (stderrTail + d.toString()).slice(-2000);
  });
  child.on('error', (err) => {
    collectRunning = false;
    logger.error('[ground-truth] spawn failed', { error: err.message });
  });
  child.on('close', (code) => {
    collectRunning = false;
    if (code !== 0) {
      logger.error('[ground-truth] collect exited non-zero', { code, stderrTail });
    } else {
      logger.info('[ground-truth] collect finished OK');
    }
  });
  return res.status(202).json({
    started: true,
    project,
    note: `resultado en /api/v1/ground-truth/latest?project=${project} al terminar`,
  });
});

// ============ BUSINESS OUTCOME ORACLE (proxy :8087) ============
// Permite a un proyecto registrar predicciones de monetización y reportar
// sus métricas reales — el loop predict→validate del dominio Monetization.

async function proxyBusiness(path: string, req: Request, res: Response, method = 'GET') {
  try {
    // Multi-tenant: el oracle (:8087) ya es namespaced por project_id.
    // Default desde ?project= / x-project-id si el caller no lo manda.
    const project = projectFromReq(req);
    const data =
      method !== 'GET'
        ? {
            ...(req.body && typeof req.body === 'object' ? req.body : {}),
            project_id: (req.body as any)?.project_id ?? project,
          }
        : undefined;
    const params =
      method === 'GET'
        ? {
            ...(req.query as Record<string, any>),
            project_id: (req.query as any)?.project_id ?? project,
          }
        : req.query;
    const response = await axios({
      method: method as any,
      url: `${RUST_PREDICTION_SIDECAR_URL}/api/v1/business${path}`,
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
      },
      data,
      params,
      timeout: 15000,
    });
    res.status(response.status).json(response.data);
  } catch (error: any) {
    if (error.response) {
      res.status(error.response.status).json(error.response.data);
    } else {
      logger.error('[ground-truth] business oracle proxy failed', { error: error.message, path });
      res.status(502).json({ error: 'prediction sidecar unavailable' });
    }
  }
}

/**
 * GET /api/v1/ground-truth/projects — lista de proyectos (tenants) con
 * valuaciones. Fuente: Supabase ground_truth_snapshots (agrupado por
 * project_id con la corrida más reciente); fallback a filenames en reports/.
 */
router.get('/projects', async (_req: Request, res: Response) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('ground_truth_snapshots')
      .select(
        'project_id, run_id, measured_at, git_sha, confidence_overall, floor_usd, scenario_seed_mid_usd, arr_measured_usd'
      )
      .order('measured_at', { ascending: false })
      .limit(5000);
    if (error) throw error;
    const byProject = new Map<string, any>();
    for (const row of data || []) {
      if (!byProject.has(row.project_id)) byProject.set(row.project_id, row);
    }
    return res.json({
      source: 'supabase',
      projects: [...byProject.values()].map((r) => ({
        project_id: r.project_id,
        latest_run_id: r.run_id,
        latest_measured_at: r.measured_at,
        git_sha: r.git_sha,
        confidence_overall: r.confidence_overall,
        floor_usd: r.floor_usd,
        scenario_seed_mid_usd: r.scenario_seed_mid_usd,
        arr_measured_usd: r.arr_measured_usd,
      })),
    });
  } catch (e: any) {
    // Fallback: inferir proyectos desde los VALUATION_LATEST.*.json en disco.
    logger.warn('[ground-truth] /projects supabase falló, fallback a filesystem', {
      error: e?.message,
    });
    const dir = path.join(ROOT, 'reports');
    const projects: string[] = [];
    if (fs.existsSync(dir)) {
      for (const f of fs.readdirSync(dir)) {
        const m = f.match(/^VALUATION_LATEST(?:\.([a-z0-9_-]+))?\.json$/);
        if (m) projects.push(m[1] || 'default');
      }
    }
    return res.json({ source: 'filesystem', projects: projects.map((p) => ({ project_id: p })) });
  }
});

/**
 * GET /api/v1/ground-truth/history?project=X — historial de corridas desde
 * Supabase (si la tabla existe) para trending de valuación.
 */
router.get('/history', async (req: Request, res: Response) => {
  const project = projectFromReq(req);
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  try {
    const { data, error } = await supabaseAdmin
      .from('ground_truth_snapshots')
      .select(
        'run_id, measured_at, git_sha, confidence_overall, floor_usd, current_realizable_usd, scenario_seed_mid_usd, arr_measured_usd, metrics_count'
      )
      .eq('project_id', project)
      .order('measured_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return res.json({ project_id: project, source: 'supabase', history: data || [] });
  } catch (e: any) {
    logger.warn('[ground-truth] /history supabase falló', { error: e?.message, project });
    return res.status(503).json({
      error: 'historial no disponible (tabla ground_truth_snapshots)',
      detail: e?.message,
    });
  }
});

router.post('/business/predictions', (req, res) => proxyBusiness('/predictions', req, res, 'POST'));
router.get('/business/predictions', (req, res) => proxyBusiness('/predictions', req, res, 'GET'));
router.post('/business/outcomes', (req, res) => proxyBusiness('/outcomes', req, res, 'POST'));
router.get('/business/outcomes', (req, res) => proxyBusiness('/outcomes', req, res, 'GET'));
router.get('/business/oracle/status', (req, res) =>
  proxyBusiness('/oracle/status', req, res, 'GET')
);

export default router;
