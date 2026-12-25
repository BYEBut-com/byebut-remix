#!/usr/bin/env node
/**
 * deploy-server.mjs — Control plane de "ByeBut Deploy" (loopback only).
 *
 * Expone el orquestador por HTTP en 127.0.0.1:BYEBUT_DEPLOY_PORT (4041):
 *   GET  /healthz                      → sin auth
 *   GET  /status                       → Bearer BYEBUT_DEPLOY_TOKEN
 *   GET  /ledger?n=20                  → Bearer
 *   POST /deploy                       → Bearer (corre orchestrator.mjs)
 *   POST /rollback                     → Bearer (orchestrator --rollback)
 *   POST /github-webhook               → firma HMAC-SHA256 (x-hub-signature-256)
 *                                        con BYEBUT_GITHUB_WEBHOOK_SECRET;
 *                                        push a refs/heads/main → deploy
 *
 * Poller interno: cada BYEBUT_DEPLOY_POLL_SECS (default 300, 0=off) compara
 * (HEAD, origin/main) contra el último visto; si cambió → deploy.
 *
 * Pensado para correr como pm2 app `byebut-deploy`.
 */
import { spawn } from 'node:child_process';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createWriteStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RUNTIME_DIR = join(ROOT, '.local-runtime');
const DEPLOYED_PATH = join(RUNTIME_DIR, 'deployed-sha');
const BASELINE_PATH = join(RUNTIME_DIR, 'baseline-sha');
const STATUS_PATH = join(RUNTIME_DIR, 'deploy-status.json');
const LEDGER_PATH = join(RUNTIME_DIR, 'deploy-ledger.jsonl');
const LAST_SEEN_PATH = join(RUNTIME_DIR, 'deploy-last-seen.json');
const LOG_DIR = join(ROOT, 'logs');
const IS_WINDOWS = process.platform === 'win32';

const PORT = parseInt(process.env.BYEBUT_DEPLOY_PORT || '4041', 10);
const TOKEN = process.env.BYEBUT_DEPLOY_TOKEN || '';
const WEBHOOK_SECRET = process.env.BYEBUT_GITHUB_WEBHOOK_SECRET || '';
const POLL_SECS = parseInt(process.env.BYEBUT_DEPLOY_POLL_SECS || '300', 10);

let deployRunning = null; // {startedAt, reason, child}

// pm2 puede spawnear con env incompleto → git/cargo no encuentran HOME ni
// el credential manager y cuelgan. Forzamos HOME/USERPROFILE + fail-fast.
function baseEnv() {
  const home = process.env.USERPROFILE || process.env.HOME || homedir();
  return {
    ...process.env,
    USERPROFILE: process.env.USERPROFILE || home,
    HOME: process.env.HOME || home,
    GIT_TERMINAL_PROMPT: '0',
  };
}

function log(msg) {
  console.log(`[deploy-server ${new Date().toISOString()}] ${msg}`);
}

function readEnvFile(key) {
  // fallback: pm2 puede no heredar .env si se cargó antes de agregar vars
  try {
    const env = readFileSync(join(ROOT, '.env'), 'utf8');
    const line = env.split(/\r?\n/).find((l) => l.startsWith(key + '='));
    return line ? line.slice(key.length + 1).trim() : undefined;
  } catch {
    return undefined;
  }
}
const TOKEN_RESOLVED = TOKEN || readEnvFile('BYEBUT_DEPLOY_TOKEN') || '';
const WEBHOOK_SECRET_RESOLVED = WEBHOOK_SECRET || readEnvFile('BYEBUT_GITHUB_WEBHOOK_SECRET') || '';

function gitOut(args) {
  return new Promise((resolveGit) => {
    const child = spawn('git', args, { cwd: ROOT, shell: IS_WINDOWS, windowsHide: true, env: baseEnv() });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.on('close', (code) => resolveGit(code === 0 ? out.trim() : null));
    child.on('error', () => resolveGit(null));
  });
}

function runOrchestrator(reason) {
  if (deployRunning) return { ok: false, error: 'deploy already running', running: deployRunning.startedAt };
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const logPath = join(LOG_DIR, `deploy-${stamp}.log`);
  const out = createWriteStream(logPath, { flags: 'a' });
  const args = ['scripts/deploy/orchestrator.mjs', '--reason', reason];
  if (reason === 'rollback') args.push('--rollback');
  const child = spawn('node', args, {
    cwd: ROOT,
    shell: IS_WINDOWS,
    windowsHide: true,
    env: baseEnv(),
  });
  child.stdout.pipe(out);
  child.stderr.pipe(out);
  deployRunning = { startedAt: new Date().toISOString(), reason, logPath, child };
  log(`deploy iniciado (reason=${reason}) → ${logPath}`);
  child.on('close', (code) => {
    log(`deploy terminó exit=${code} (reason=${reason})`);
    deployRunning = null;
    out.end();
  });
  return { ok: true, logPath };
}

function authorized(req) {
  if (!TOKEN_RESOLVED) return false; // sin token configurado → cerrado
  const h = req.headers.authorization || '';
  const expected = `Bearer ${TOKEN_RESOLVED}`;
  if (h.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(h), Buffer.from(expected));
}

function readBody(req) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 1024 * 1024) {
        rejectBody(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolveBody(Buffer.concat(chunks)));
    req.on('error', rejectBody);
  });
}

function verifyWebhookSignature(rawBody, signature) {
  if (!WEBHOOK_SECRET_RESOLVED || !signature) return false;
  const expected = 'sha256=' + createHmac('sha256', WEBHOOK_SECRET_RESOLVED).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(body);
}

async function handleWebhook(req, res) {
  const raw = await readBody(req);
  const sig = req.headers['x-hub-signature-256'] || '';
  if (!verifyWebhookSignature(raw, sig)) return json(res, 401, { ok: false, error: 'bad signature' });
  let payload;
  try {
    payload = JSON.parse(raw.toString('utf8'));
  } catch {
    return json(res, 400, { ok: false, error: 'invalid json' });
  }
  const ref = payload?.ref || '';
  const repo = payload?.repository?.full_name || '';
  if (ref !== 'refs/heads/main') return json(res, 200, { ok: true, skipped: `ref=${ref}` });
  log(`webhook: push a main en ${repo} (${payload?.head_commit?.id?.slice(0, 8) || '?'})`);
  return json(res, 202, { ok: true, ...runOrchestrator('webhook') });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  try {
    if (req.method === 'GET' && url.pathname === '/healthz') {
      return json(res, 200, { ok: true, deployRunning: !!deployRunning });
    }
    if (url.pathname === '/github-webhook' && req.method === 'POST') {
      return await handleWebhook(req, res);
    }
    if (!authorized(req)) return json(res, 401, { ok: false, error: 'unauthorized' });

    if (req.method === 'GET' && url.pathname === '/status') {
      const status = existsSync(STATUS_PATH) ? JSON.parse(readFileSync(STATUS_PATH, 'utf8')) : null;
      return json(res, 200, {
        deployed: existsSync(DEPLOYED_PATH) ? readFileSync(DEPLOYED_PATH, 'utf8').trim() : null,
        baseline: existsSync(BASELINE_PATH) ? readFileSync(BASELINE_PATH, 'utf8').trim() : null,
        lastStatus: status,
        running: deployRunning ? { startedAt: deployRunning.startedAt, reason: deployRunning.reason } : null,
      });
    }
    if (req.method === 'GET' && url.pathname === '/ledger') {
      const n = Math.min(parseInt(url.searchParams.get('n') || '20', 10), 200);
      const lines = existsSync(LEDGER_PATH) ? readFileSync(LEDGER_PATH, 'utf8').trim().split('\n').filter(Boolean) : [];
      return json(res, 200, { entries: lines.slice(-n).map((l) => { try { return JSON.parse(l); } catch { return l; } }) });
    }
    if (req.method === 'POST' && url.pathname === '/deploy') {
      return json(res, 202, runOrchestrator('manual'));
    }
    if (req.method === 'POST' && url.pathname === '/rollback') {
      return json(res, 202, runOrchestrator('rollback'));
    }
    return json(res, 404, { ok: false, error: 'not found' });
  } catch (err) {
    return json(res, 500, { ok: false, error: String(err.message || err) });
  }
});

// --- Poller ---
async function pollOnce() {
  const head = await gitOut(['rev-parse', 'HEAD']);
  await gitOut(['fetch', 'origin', '--prune']);
  const remote = await gitOut(['rev-parse', 'origin/main']);
  if (!head || !remote) return;
  let last = {};
  try {
    last = JSON.parse(readFileSync(LAST_SEEN_PATH, 'utf8'));
  } catch {
    /* primera vez */
  }
  const current = { head, remote };
  if (last.head === head && last.remote === remote) {
    writeFileSync(LAST_SEEN_PATH, JSON.stringify(current));
    return;
  }
  writeFileSync(LAST_SEEN_PATH, JSON.stringify(current));
  if (deployRunning) {
    log('poll: cambio detectado pero hay deploy en curso — se saltea');
    return;
  }
  log(`poll: cambio detectado head=${head.slice(0, 8)} remote=${remote.slice(0, 8)} (prev head=${(last.head || '?').slice(0, 8)})`);
  runOrchestrator('poll');
}

if (POLL_SECS > 0) {
  setInterval(() => pollOnce().catch((e) => log(`poll error: ${e.message}`)), POLL_SECS * 1000);
  setTimeout(() => pollOnce().catch(() => {}), 15_000); // primera pasada temprana
  log(`poller activo cada ${POLL_SECS}s`);
} else {
  log('poller desactivado (BYEBUT_DEPLOY_POLL_SECS=0)');
}

server.listen(PORT, '127.0.0.1', () => {
  log(`deploy-server escuchando en http://127.0.0.1:${PORT}`);
});
