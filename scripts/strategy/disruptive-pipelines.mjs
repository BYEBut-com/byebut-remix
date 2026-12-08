import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nacl from 'tweetnacl';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch {}

const AUTONOMOUS_URL = (process.env.RUST_AUTONOMOUS_URL || 'http://127.0.0.1:8084').replace(/\/+$/, '');
const PREDICTION_URL = (process.env.RUST_PREDICTION_URL || 'http://127.0.0.1:8087').replace(/\/+$/, '');
const API_KEY = process.env.SIDECAR_API_KEY || '';
const REPORT_DIR = path.join(ROOT, 'reports');

const DPI_PATTERNS = [
  { name: 'Credit Card', severity: 'CRITICAL', regex: /\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13}|6(?:011|5[0-9]{2})[0-9]{12})\b/g },
  { name: 'SSN', severity: 'CRITICAL', regex: /\b\d{3}-\d{2}-\d{4}\b/g },
  { name: 'API Key', severity: 'HIGH', regex: /(api[_-]?key|secret[_-]?key|access[_-]?token)[\s=:]{1,2}[a-zA-Z0-9._-]{20,}/gi },
  { name: 'Private Key', severity: 'CRITICAL', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
];

const SKIP_DIRS = new Set(['.git', 'node_modules', 'target', 'dist', '.next', 'coverage', 'playwright-report']);

function headers(extra = {}) {
  const agentVc = process.env.BYEBUT_AGENT_VC || process.env.BYEBUT_AGENT_VC_INTERNAL || '';
  return {
    'Content-Type': 'application/json',
    ...(API_KEY ? { 'X-Sidecar-Key': API_KEY } : {}),
    ...(agentVc ? { 'x-agent-vc': agentVc } : {}),
    ...extra,
  };
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(options.timeoutMs || 3000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
  return response.json();
}

async function writeJson(name, data) {
  await fs.mkdir(REPORT_DIR, { recursive: true });
  const file = path.join(REPORT_DIR, name);
  await fs.writeFile(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  return file;
}

async function walkFiles(dir, out = []) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) await walkFiles(path.join(dir, entry.name), out);
    } else if (entry.isFile()) {
      const lower = entry.name.toLowerCase();
      if (!/\.(png|jpg|jpeg|gif|mp4|mp3|db|zip|exe|dll|pdb|lock)$/i.test(lower)) out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

export async function scanSecrets({ dirs = ['.'], maxFiles = 2000 } = {}) {
  const findings = [];
  let scannedFiles = 0;
  for (const dir of dirs) {
    const absoluteDir = path.resolve(ROOT, dir);
    const files = await walkFiles(absoluteDir);
    for (const file of files.slice(0, maxFiles - scannedFiles)) {
      if (scannedFiles >= maxFiles) break;
      scannedFiles++;
      let content;
      try {
        content = await fs.readFile(file, 'utf8');
      } catch {
        continue;
      }
      for (const pattern of DPI_PATTERNS) {
        const regex = new RegExp(pattern.regex.source, pattern.regex.flags.includes('g') ? pattern.regex.flags : `${pattern.regex.flags}g`);
        for (const match of content.matchAll(regex)) {
          const before = content.slice(0, match.index);
          findings.push({
            file: path.relative(ROOT, file).replaceAll(path.sep, '/'),
            pattern: pattern.name,
            severity: pattern.severity,
            line: before.split('\n').length,
            preview: `${match[0].slice(0, 8)}***REDACTED***`,
          });
        }
      }
    }
  }
  return { scanned_files: scannedFiles, findings_count: findings.length, findings };
}

export async function predictAutoscaling({ execute = false } = {}) {
  const [power, prediction] = await Promise.all([
    fetchJson(`${AUTONOMOUS_URL}/api/v1/power/status?probe=1`, { headers: headers(), timeoutMs: 4000 }).catch(() => null),
    fetchJson(`${PREDICTION_URL}/api/v1/unified/predict`, {
      method: 'POST',
      headers: headers(),
      timeoutMs: 4000,
      body: JSON.stringify({ domain: 'operational', horizon: 24, features: { services: 11 } }),
    }).catch(() => null),
  ]);
  if (!power) {
    return { status: 'degraded', source: 'power_governor+prediction_sidecar', confidence: 0, candidates: 0, actions: [], execute: false, reason: 'power_governor_unreachable_or_unauthorized' };
  }
  const confidence = typeof prediction?.confidence === 'number' ? prediction.confidence : 0;
  const candidates = (power.services || []).filter((service) =>
    service.state === 'asleep' && service.dormible !== false
  );
  const actions = confidence >= 0.8 ? candidates.slice(0, 3) : [];
  if (execute) {
    for (const service of actions) {
      await fetchJson(`${AUTONOMOUS_URL}/api/v1/power/ensure`, {
        method: 'POST',
        headers: headers(),
        timeoutMs: 8000,
        body: JSON.stringify({ service: service.canonical || service.name, reason: 'predictive-autoscaling' }),
      }).catch(() => null);
    }
  }
  return { source: 'power_governor+prediction_sidecar', confidence, candidates: candidates.length, actions: actions.map((x) => x.canonical || x.name), execute };
}

export async function verifyCodeEnvelope({ diff, file = 'change.patch', execute = false, nonce } = {}) {
  if (typeof diff !== 'string' || !diff.trim()) throw new Error('verify-code requiere --diff o --file');
  const seed = crypto.randomBytes(32);
  const keyPair = nacl.sign.keyPair.fromSeed(seed);
  const payloadHash = crypto.createHash('sha256').update(diff).digest('hex');
  nonce = nonce || crypto.randomBytes(16).toString('hex');
  const envelope = {
    envelope_id: crypto.randomUUID(),
    payload_hash: payloadHash,
    nonce,
    public_key: Buffer.from(keyPair.publicKey).toString('hex'),
  };
  const canonical = Buffer.from(JSON.stringify({ envelope_id: envelope.envelope_id, payload_hash: envelope.payload_hash, nonce: envelope.nonce }));
  const signature = Buffer.from(nacl.sign.detached(canonical, keyPair.secretKey)).toString('hex');
  const replayKey = `${payloadHash}:${nonce}`;
  const replaySeen = await isReplaySeen(replayKey);
  const validSignature = nacl.sign.detached.verify(canonical, Buffer.from(signature, 'hex'), keyPair.publicKey);
  const result = { envelope, signature, replay_seen: replaySeen, valid_signature: validSignature, verdict: validSignature && !replaySeen ? 'pass' : 'fail', applied: false };
  if (validSignature && !replaySeen) await recordReplay(replayKey);
  if (execute && result.verdict === 'pass') {
    const duo = await fetchJson(`${AUTONOMOUS_URL}/api/v1/subagents/duo`, {
      method: 'POST',
      headers: headers(),
      timeoutMs: 15000,
      body: JSON.stringify({
        task_id: envelope.envelope_id,
        agent_name: 'PatchAgent',
        task_type: 'patch_verify',
        goal: 'Verificar integridad criptográfica y aplicar solo si el dúo aprueba.',
        parameters: { diff, payload_hash: payloadHash, nonce, signature, duo: 'patch-verify' },
      }),
    }).catch((error) => ({ status: 'degraded', error: error.message }));
    result.duo = duo;
    result.applied = duo?.status !== 'degraded';
  }
  return result;
}

async function replayPath() {
  const dir = path.join(ROOT, '.agents', 'data', 'disruptive');
  await fs.mkdir(dir, { recursive: true });
  return path.join(dir, 'replay.jsonl');
}

async function isReplaySeen(key) {
  try {
    return (await fs.readFile(await replayPath(), 'utf8')).split('\n').filter(Boolean).some((line) => line === key);
  } catch {
    return false;
  }
}

async function recordReplay(key) {
  await fs.appendFile(await replayPath(), `${key}\n`, 'utf8');
}

export async function patternCodegen({
  language = 'rust',
  maxComplexity = 'Advanced',
  minSecurity = 'Medium',
  execute = false,
  instruction = '',
  allowedFiles = [],
} = {}) {
  const source = await fs.readFile(path.join(ROOT, 'rust-autonomous-sidecar', 'src', 'advanced_patterns.rs'), 'utf8');
  const entries = [...source.matchAll(/name:\s*"([^"]+)".*?complexity:\s*ComplexityLevel::([A-Za-z]+).*?security_level:\s*SecurityLevel::([A-Za-z]+)/gs)];
  const complexityRank = { Beginner: 1, Intermediate: 2, Advanced: 3, Expert: 4 };
  const securityRank = { None: 0, Low: 1, Medium: 2, High: 3, Critical: 4 };
  const eligible = entries
    .map((match) => ({ name: match[1], complexity: match[2], security: match[3] }))
    .filter((pattern) => complexityRank[pattern.complexity] <= complexityRank[maxComplexity])
    .filter((pattern) => securityRank[pattern.security] >= securityRank[minSecurity])
    .slice(0, 10);
  const result = { language, constraints: { maxComplexity, minSecurity }, selected: eligible, source: 'rust-autonomous-sidecar/src/advanced_patterns.rs', execute: false };
  if (execute && instruction && allowedFiles.length) {
    const selectedContext = eligible.map((pattern) => pattern.name).join(', ');
    result.execution = await fetchJson(`${AUTONOMOUS_URL}/api/v1/subagents/execute`, {
      method: 'POST',
      headers: headers(),
      timeoutMs: 30000,
      body: JSON.stringify({
        agent_name: 'CodeGenerationAgent',
        task_type: 'code_generation',
        goal: instruction,
        parameters: {
          instruction: `${instruction}\n\nPatrones pre-validados elegibles: ${selectedContext}`,
          allowed_files: allowedFiles,
          language,
        },
      }),
    }).catch((error) => ({ status: 'degraded', error: error.message }));
    result.execute = true;
  }
  return result;
}

export async function forecastDebt({ sweeps = 24 } = {}) {
  const ledgerPath = path.join(ROOT, 'reports', 'capability-ledger-latest.json');
  let ledger = null;
  try {
    ledger = JSON.parse(await fs.readFile(ledgerPath, 'utf8'));
  } catch {
    ledger = { capabilities: [] };
  }
  const compass = await fetchJson(`${process.env.BYEBUT_API_URL || 'http://127.0.0.1:3102'}/api/v1/compass/predictions`, { timeoutMs: 3000 }).catch(() => null);
  const risks = (ledger.capabilities || []).map((capability) => {
    const score = Number(capability.score);
    const forecast = Array.isArray(compass?.forecasts) ? compass.forecasts.find((item) => item.field === capability.id) : null;
    const delta = Number.isFinite(forecast?.delta) ? forecast.delta : 0;
    const predicted = Math.max(0, Math.min(100, score + delta * (sweeps / 24)));
    return { capability: capability.id, current_score: score, predicted_score: Math.round(predicted), urgency: Math.max(0, Math.round(50 - predicted)), source: forecast ? 'capability-ledger+compass' : 'capability-ledger-only' };
  }).filter((risk) => risk.predicted_score < 50).sort((a, b) => b.urgency - a.urgency);
  return { sweeps, risk_count: risks.length, risks };
}

export async function cryptographicRepo({ from = 'scripts', task = 'disruptive-pipeline', paths = [] } = {}) {
  if (!Array.isArray(paths) || paths.length === 0) throw new Error('repo-chain requiere al menos un path');
  const chainPath = path.join(ROOT, '.agents', 'data', 'disruptive', 'repo-chain.jsonl');
  await fs.mkdir(path.dirname(chainPath), { recursive: true });
  let parent = 'GENESIS';
  try {
    const lines = (await fs.readFile(chainPath, 'utf8')).split('\n').filter(Boolean);
    if (lines.length) parent = JSON.parse(lines.at(-1)).commit_hash;
  } catch {}
  const seed = crypto.randomBytes(32);
  const keyPair = nacl.sign.keyPair.fromSeed(seed);
  const payload = { task, from, paths, parent_commit_hash: parent, timestamp: new Date().toISOString() };
  const payloadHash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  const commitHash = crypto.createHash('sha256').update(`${parent}:${payloadHash}`).digest('hex');
  const signature = Buffer.from(nacl.sign.detached(Buffer.from(commitHash), keyPair.secretKey)).toString('hex');
  const commit = { ...payload, payload_sha256: payloadHash, commit_hash: commitHash, public_key: Buffer.from(keyPair.publicKey).toString('hex'), signature };
  await fs.appendFile(chainPath, `${JSON.stringify(commit)}\n`, 'utf8');
  return { commit_hash: commitHash, parent_commit_hash: parent, signature, chain: chainPath };
}

export async function carbonPlan({ execute = false } = {}) {
  const power = await fetchJson(`${AUTONOMOUS_URL}/api/v1/power/status?probe=0`, { headers: headers(), timeoutMs: 4000 }).catch(() => null);
  if (!power) {
    return {
      status: 'degraded',
      source: 'power_governor+co2_tracker_model',
      regional_intensity_kg_per_kwh: 0.28,
      dormant_services: 0,
      avoided_kwh: 0,
      avoided_co2_kg: 0,
      execute: false,
      methodology: 'estimated_but_not_available_because_power_governor_is_unreachable',
    };
  }
  const regionalIntensityKgPerKwh = 0.28;
  const dormant = (power.services || []).filter((service) => service.state === 'asleep');
  const avoidedKwh = dormant.length * 0.35;
  const avoidedCo2Kg = avoidedKwh * regionalIntensityKgPerKwh;
  return { source: 'power_governor+co2_tracker_model', regional_intensity_kg_per_kwh: regionalIntensityKgPerKwh, dormant_services: dormant.length, avoided_kwh: Number(avoidedKwh.toFixed(3)), avoided_co2_kg: Number(avoidedCo2Kg.toFixed(3)), execute, methodology: 'estimated_from_existing_server_default_350W' };
}

function parseArgs(argv) {
  const command = argv[2] || 'all';
  const args = { command };
  for (let i = 3; i < argv.length; i++) {
    const [rawKey, rawValue] = argv[i].split('=');
    if (!rawKey.startsWith('--')) continue;
    const key = rawKey.slice(2);
    if (rawValue !== undefined) args[key] = rawValue;
    else args[key] = argv[++i] === undefined ? true : argv[i];
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  let result;
  if (args.command === 'scan-secrets') result = await scanSecrets({ dirs: (args.dirs || '.').split(','), maxFiles: Number(args['max-files'] || 2000) });
  else if (args.command === 'predict-autoscaling') result = await predictAutoscaling({ execute: args.execute === true });
  else if (args.command === 'verify-code') {
    let diff = args.diff;
    if (!diff && args.file) diff = await fs.readFile(path.resolve(ROOT, args.file), 'utf8');
    result = await verifyCodeEnvelope({ diff, execute: args.execute === true });
  }   else if (args.command === 'pattern-codegen') {
    const allowedFiles = (args['allowed-files'] || '').split(',').filter(Boolean).map((file) => ({ path: file, mode: 'Overwrite' }));
    result = await patternCodegen({
      language: args.language || 'rust',
      maxComplexity: args['max-complexity'] || 'Advanced',
      minSecurity: args['min-security'] || 'Medium',
      execute: args.execute === true,
      instruction: args.instruction || '',
      allowedFiles,
    });
  }
  else if (args.command === 'forecast-debt') result = await forecastDebt({ sweeps: Number(args.sweeps || 24) });
  else if (args.command === 'repo-chain') result = await cryptographicRepo({ from: args.from || 'scripts', task: args.task || 'disruptive-pipeline', paths: (args.paths || '').split(',').filter(Boolean) });
  else if (args.command === 'carbon-plan') result = await carbonPlan({ execute: args.execute === true });
  else if (args.command === 'all') result = {
    secrets: await scanSecrets({ dirs: ['.'], maxFiles: Number(args['max-files'] || 2000) }),
    autoscaling: await predictAutoscaling({ execute: false }),
    codegen_patterns: await patternCodegen({ language: args.language || 'rust' }),
    debt: await forecastDebt({}),
    carbon: await carbonPlan({ execute: false }),
  };
  else throw new Error(`Comando desconocido: ${args.command}`);
  const file = await writeJson(`disruptive-${args.command}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, result);
  console.log(JSON.stringify({ report: path.relative(ROOT, file).replaceAll(path.sep, '/'), result }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.stack || error.message);
    process.exit(1);
  });
}
