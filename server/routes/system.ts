/**
 * System Control Center — endpoints internos de observabilidad.
 *
 * Kernel de datos vivo del repo (event stream del agent-observer,
 * logs de procesos, battery de entrenamiento). TODO es admin-only:
 * es telemetría interna, nunca para usuarios finales.
 *
 * GET /api/v1/system/events?date=YYYY-MM-DD&tail=N
 * GET /api/v1/system/logs?name=<file>&tail=N
 * GET /api/v1/system/battery
 */

import { Router, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { requireAdmin } from '../middleware/adminAuth.js';

const router = Router();

// Todo el router es interno — auth ya la hizo el mount (extractJWT +
// authenticateUser); acá exigimos rol admin/owner para TODO método.
router.use(requireAdmin);

// El server puede correr desde la raíz del repo o desde server/.
function repoRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, '.agents', 'data'))) return cwd;
  const parent = path.dirname(cwd);
  if (fs.existsSync(path.join(parent, '.agents', 'data'))) return parent;
  return cwd;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LOG_NAME_RE = /^[\w.-]+$/;

function tailJsonl(file: string, tail: number): unknown[] {
  const raw = fs.readFileSync(file, 'utf8');
  const lines = raw.split('\n').filter((l) => l.trim().length > 0);
  const slice = lines.slice(-tail);
  const out: unknown[] = [];
  for (const line of slice) {
    try {
      out.push(JSON.parse(line));
    } catch {
      out.push({ _raw: line.slice(0, 500) });
    }
  }
  return out;
}

function tailText(file: string, tailLines: number): string {
  const raw = fs.readFileSync(file, 'utf8');
  const lines = raw.split('\n');
  return lines.slice(-tailLines).join('\n');
}

// ── Event stream del agent-observer ────────────────────────────────────
router.get('/events', (req: Request, res: Response) => {
  try {
    const date =
      typeof req.query.date === 'string' && DATE_RE.test(req.query.date)
        ? req.query.date
        : new Date().toISOString().slice(0, 10);
    const tail = Math.min(Math.max(parseInt(String(req.query.tail ?? '100'), 10) || 100, 1), 1000);
    const file = path.join(repoRoot(), '.agents', 'data', 'event_stream', `events-${date}.jsonl`);
    if (!fs.existsSync(file)) {
      return res.json({ date, events: [], total_lines: 0, message: 'sin eventos para esa fecha' });
    }
    const events = tailJsonl(file, tail);
    return res.json({ date, events, returned: events.length });
  } catch (err) {
    return res.status(500).json({ error: 'events_read_failed', message: String(err) });
  }
});

// ── Logs de procesos (logs/*.log) ──────────────────────────────────────
router.get('/logs', (req: Request, res: Response) => {
  try {
    const name = typeof req.query.name === 'string' ? req.query.name : '';
    if (!LOG_NAME_RE.test(name) || !name.endsWith('.log')) {
      return res.status(400).json({ error: 'invalid_log_name' });
    }
    const tailLines = Math.min(
      Math.max(parseInt(String(req.query.tail ?? '200'), 10) || 200, 1),
      2000
    );
    const dir = path.join(repoRoot(), 'logs');
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) {
      return res.status(404).json({ error: 'log_not_found', name });
    }
    return res.json({ name, content: tailText(file, tailLines) });
  } catch (err) {
    return res.status(500).json({ error: 'log_read_failed', message: String(err) });
  }
});

router.get('/logs/list', (_req: Request, res: Response) => {
  try {
    const dir = path.join(repoRoot(), 'logs');
    if (!fs.existsSync(dir)) return res.json({ logs: [] });
    const logs = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.log'))
      .map((f) => {
        const st = fs.statSync(path.join(dir, f));
        return { name: f, size_bytes: st.size, mtime: st.mtime.toISOString() };
      })
      .sort((a, b) => b.mtime.localeCompare(a.mtime));
    return res.json({ logs });
  } catch (err) {
    return res.status(500).json({ error: 'logs_list_failed', message: String(err) });
  }
});

// ── Lectura de archivos del repo (solo lectura, allowlist de extensiones) ──
const FILE_EXT_RE =
  /\.(ts|tsx|js|jsx|mjs|cjs|rs|py|json|md|toml|ya?ml|sql|css|html|txt|env\.example)$/i;
const MAX_FILE_BYTES = 512 * 1024;

router.get('/file', (req: Request, res: Response) => {
  try {
    const rel = typeof req.query.path === 'string' ? req.query.path.replace(/\\/g, '/') : '';
    if (!rel || rel.includes('..') || path.isAbsolute(rel)) {
      return res.status(400).json({ error: 'invalid_path' });
    }
    if (!FILE_EXT_RE.test(rel)) {
      return res.status(400).json({ error: 'extension_not_allowed' });
    }
    const root = repoRoot();
    const file = path.resolve(root, rel);
    if (!file.startsWith(path.resolve(root) + path.sep)) {
      return res.status(400).json({ error: 'path_escape' });
    }
    const st = fs.statSync(file);
    if (!st.isFile()) return res.status(400).json({ error: 'not_a_file' });
    if (st.size > MAX_FILE_BYTES) {
      return res.status(413).json({ error: 'file_too_large', size: st.size });
    }
    const content = fs.readFileSync(file, 'utf8');
    return res.json({ path: rel, content, size_bytes: st.size, mtime: st.mtime.toISOString() });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return res
      .status(code === 'ENOENT' ? 404 : 500)
      .json({ error: code === 'ENOENT' ? 'file_not_found' : 'file_read_failed' });
  }
});

// ── Battery de entrenamiento (.agents/training/**/*.jsonl) ─────────────
function countLines(file: string): number {
  // Buffer scan — 140MB tarda ~1s, aceptable para endpoint admin.
  const buf = fs.readFileSync(file);
  let n = 0;
  for (let i = 0; i < buf.length; i++) if (buf[i] === 10) n++;
  return n;
}

router.get('/battery', (req: Request, res: Response) => {
  try {
    const withCounts = req.query.count === '1';
    const root = path.join(repoRoot(), '.agents', 'training');
    if (!fs.existsSync(root)) return res.json({ files: [], total_records: 0, total_bytes: 0 });

    const files: { path: string; size_bytes: number; mtime: string; records?: number }[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'quarantine') walk(full); // cuarentena no cuenta como battery activa
        } else if (entry.name.endsWith('.jsonl')) {
          const st = fs.statSync(full);
          const item: (typeof files)[number] = {
            path: path.relative(root, full).replace(/\\/g, '/'),
            size_bytes: st.size,
            mtime: st.mtime.toISOString(),
          };
          if (withCounts) {
            try {
              item.records = countLines(full);
            } catch {
              /* archivo bloqueado — size igual sirve */
            }
          }
          files.push(item);
        }
      }
    };
    walk(root);
    files.sort((a, b) => b.size_bytes - a.size_bytes);
    return res.json({
      files,
      total_files: files.length,
      total_bytes: files.reduce((s, f) => s + f.size_bytes, 0),
      total_records: withCounts ? files.reduce((s, f) => s + (f.records ?? 0), 0) : undefined,
    });
  } catch (err) {
    return res.status(500).json({ error: 'battery_read_failed', message: String(err) });
  }
});

export default router;
