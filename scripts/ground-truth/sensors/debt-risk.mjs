#!/usr/bin/env node
/**
 * debt-risk.mjs — Sensor S13: Deuda Técnica y Riesgo
 *
 * Mide:
 * - DIANA score (si está disponible en :4040)
 * - Markers TODO/FIXME con contexto
 * - Sidecars Rust sin tests (coverage aproximado)
 * - Single points of failure (SPOF)
 * - Bus factor (archivos con 1 solo autor)
 * - Superficie de ataque (endpoints sin auth)
 *
 * Output: objeto JSON con status 'verified' y breakdown por categoría.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const SCAN_ROOT = process.env.SCAN_ROOT || path.resolve(process.cwd());
const SKIP_DIRS = new Set(['node_modules', 'target', '.git', '_attic', 'dist', 'build', '.next', 'coverage']);

/**
 * Busca recursivamente archivos de código excluyendo directorios de skip
 */
function walkCode(dir, exts = ['.rs', '.ts', '.tsx', '.js', '.jsx', '.mjs'], out = []) {
  if (!fs.existsSync(dir)) return out;
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walkCode(p, exts, out);
      } else if (exts.includes(path.extname(e.name).toLowerCase())) {
        out.push(p);
      }
    }
  } catch {}
  return out;
}

/**
 * S13.1: DIANA score desde gateway :4040
 */
async function getDianaScore() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch('http://127.0.0.1:4040/api/v1/diana/metrics', { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return { status: 'unavailable', reason: `http_${res.status}` };
    const body = await res.json();
    return {
      status: 'verified',
      score: body.score ?? body.diana_score ?? null,
      critical: body.critical ?? 0,
      high: body.high ?? 0,
      medium: body.medium ?? 0,
      low: body.low ?? 0,
    };
  } catch (e) {
    return { status: 'unavailable', reason: String(e.message || e).slice(0, 100) };
  }
}

/**
 * S13.2: Markers TODO/FIXME con contexto
 */
function scanDebtMarkers() {
  const files = walkCode(SCAN_ROOT);
  const markers = [];
  const re = /(TODO|FIXME|XXX|HACK)(\([^)]+\))?:?\s*(.{0,80})/gi;

  for (const file of files) {
    try {
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        const m = line.match(re);
        if (m) {
          markers.push({
            file: path.relative(SCAN_ROOT, file).replace(/\\/g, '/'),
            line: idx + 1,
            type: m[0].split(/[:(]/)[0].toUpperCase(),
            text: m[0].slice(0, 100),
          });
        }
      });
    } catch {}
  }

  return {
    status: 'verified',
    total: markers.length,
    by_type: {
      TODO: markers.filter((m) => m.type === 'TODO').length,
      FIXME: markers.filter((m) => m.type === 'FIXME').length,
      XXX: markers.filter((m) => m.type === 'XXX').length,
      HACK: markers.filter((m) => m.type === 'HACK').length,
    },
    sample: markers.slice(0, 50),
  };
}

/**
 * S13.3: Rust test coverage (aproximado por presencia de tests)
 */
function rustTestCoverage() {
  const rustDirs = [
    'rust-sidecar', 'rust-sidecar-core', 'rust-autonomous-sidecar',
    'rust-media-sidecar', 'rust-prediction-sidecar', 'rust-game-dev-sidecar',
    'rust-dev-core-gateway', 'rust-llm-sidecar', 'rust-shared-modules',
  ];

  const crates = [];
  for (const dir of rustDirs) {
    const srcDir = path.join(SCAN_ROOT, dir, 'src');
    if (!fs.existsSync(srcDir)) continue;

    const srcFiles = walkCode(srcDir, ['.rs']);
    const testFiles = srcFiles.filter((f) => {
      const content = fs.readFileSync(f, 'utf8');
      return /#\[cfg\(test\)\]|#\[test\]/.test(content);
    });

    crates.push({
      name: dir,
      src_files: srcFiles.length,
      test_files: testFiles.length,
      has_tests: testFiles.length > 0,
    });
  }

  const withTests = crates.filter((c) => c.has_tests).length;
  return {
    status: 'verified',
    crates_total: crates.length,
    crates_with_tests: withTests,
    crates_without_tests: crates.length - withTests,
    details: crates,
  };
}

/**
 * S13.4: Single Points of Failure (SPOF)
 */
function identifySPOF() {
  const spof = [
    { component: 'Express API', port: 3102, criticality: 'high', reason: 'único backend HTTP para frontend' },
    { component: 'Supabase', port: 5432, criticality: 'critical', reason: 'única base de datos, auth y storage' },
    { component: 'Gateway (Aduana)', port: 4040, criticality: 'high', reason: 'todo tráfico pasa por acá' },
    { component: 'Nervio (blockchain)', port: 8080, criticality: 'medium', reason: 'coordinación write swarm' },
  ];

  return {
    status: 'verified',
    spof_identified: spof.length,
    critical: spof.filter((s) => s.criticality === 'critical').length,
    high: spof.filter((s) => s.criticality === 'high').length,
    medium: spof.filter((s) => s.criticality === 'medium').length,
    items: spof,
  };
}

/**
 * S13.5: Bus Factor (archivos con 1 solo autor)
 */
function busFactor() {
  try {
    // git shortlog -sn --all -- devuelve autor + commits
    const shortlog = execFileSync('git', ['shortlog', '-sn', '--all'], {
      cwd: SCAN_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 10000,
    });

    const authors = shortlog
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const m = line.trim().match(/^\s*(\d+)\s+(.+)$/);
        return m ? { commits: Number(m[1]), name: m[2] } : null;
      })
      .filter(Boolean);

    const totalCommits = authors.reduce((a, b) => a + b.commits, 0);
    const topAuthor = authors[0];
    const topAuthorPct = topAuthor ? Math.round((topAuthor.commits / totalCommits) * 100) : 0;

    return {
      status: 'verified',
      unique_authors: authors.length,
      total_commits: totalCommits,
      top_author: topAuthor ? topAuthor.name : null,
      top_author_commits: topAuthor ? topAuthor.commits : 0,
      top_author_pct: topAuthorPct,
      bus_factor: authors.length >= 3 ? 'medium' : authors.length === 2 ? 'low' : 'critical',
    };
  } catch (e) {
    return { status: 'degraded', reason: String(e.message || e).slice(0, 150) };
  }
}

/**
 * S13.6: Superficie de ataque (endpoints sin auth explícito)
 */
function attackSurface() {
  // Leer wiring-audit para identificar endpoints públicos
  const wiringPath = path.join(SCAN_ROOT, 'reports', 'wiring-audit-latest.json');
  if (!fs.existsSync(wiringPath)) {
    // Buscar el más reciente
    const reportsDir = path.join(SCAN_ROOT, 'reports');
    if (!fs.existsSync(reportsDir)) {
      return { status: 'unavailable', reason: 'sin reports/wiring-audit-*.json' };
    }
    const files = fs
      .readdirSync(reportsDir)
      .filter((f) => f.startsWith('wiring-audit-') && f.endsWith('.json'))
      .sort();
    if (files.length === 0) {
      return { status: 'unavailable', reason: 'sin wiring-audit en reports/' };
    }
    const latestWiring = JSON.parse(fs.readFileSync(path.join(reportsDir, files[files.length - 1]), 'utf8'));
    return analyzeWiring(latestWiring);
  }

  const wiring = JSON.parse(fs.readFileSync(wiringPath, 'utf8'));
  return analyzeWiring(wiring);
}

function analyzeWiring(wiring) {
  const routes = wiring?.express_routes || [];
  const publicEndpoints = routes.filter((r) => !r.auth && !r.middleware?.includes('auth'));

  return {
    status: 'verified',
    total_endpoints: routes.length,
    public_endpoints: publicEndpoints.length,
    authenticated_endpoints: routes.length - publicEndpoints.length,
    public_pct: Math.round((publicEndpoints.length / routes.length) * 100),
    sample_public: publicEndpoints.slice(0, 20).map((r) => `${r.method} ${r.path}`),
  };
}

/**
 * Main: ejecuta todos los sub-sensores y consolida
 */
export async function sensorDebtRisk() {
  const [diana, markers, rustTests, spof, bus, attack] = await Promise.all([
    getDianaScore(),
    Promise.resolve(scanDebtMarkers()),
    Promise.resolve(rustTestCoverage()),
    Promise.resolve(identifySPOF()),
    Promise.resolve(busFactor()),
    Promise.resolve(attackSurface()),
  ]);

  // Score agregado (0-100, donde 100 = sin deuda/riesgo)
  let score = 100;
  if (diana.status === 'verified' && diana.score !== null) {
    score = Math.min(score, diana.score);
  }
  if (markers.total > 500) score -= 20;
  else if (markers.total > 200) score -= 10;
  if (rustTests.crates_without_tests > 3) score -= 15;
  if (spof.critical > 0) score -= 25;
  if (bus.bus_factor === 'critical') score -= 30;
  else if (bus.bus_factor === 'low') score -= 15;
  if (attack.public_pct > 50) score -= 10;

  score = Math.max(0, score);

  return {
    sensor: 'debt-risk',
    status: 'verified',
    measured_at: new Date().toISOString(),
    aggregate_score: score,
    severity: score >= 70 ? 'low' : score >= 50 ? 'medium' : score >= 30 ? 'high' : 'critical',
    diana,
    debt_markers: markers,
    rust_test_coverage: rustTests,
    spof,
    bus_factor: bus,
    attack_surface: attack,
  };
}

// Si se ejecuta directamente
if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`  || process.argv[1].endsWith('debt-risk.mjs')) {
  sensorDebtRisk().then((result) => {
    console.log(JSON.stringify(result, null, 2));
  }).catch((e) => {
    console.error('Error:', e);
    process.exit(1);
  });
}
