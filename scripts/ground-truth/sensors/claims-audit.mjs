#!/usr/bin/env node
/**
 * claims-audit.mjs — Sensor S14: Claims vs Disco
 *
 * Verifica TODO claim en documentación contra código/runtime real:
 * - Números de revenue sin fuente ($1.09T, $12B, etc.)
 * - Claims de "Patent Pending" sin filing
 * - Features en landing sin wiring backend
 * - Accuracy claims sin medición
 * - "Único en mercado" sin búsqueda competitiva
 *
 * Clasifica cada claim como:
 * - VERIFIED: evidencia verificable en <5min
 * - CLAIMED: afirmación sin evidencia inmediata
 * - SUPERSEDED: claim viejo reemplazado por datos nuevos
 * - BLOCKED: feature bloqueada por dependencias
 *
 * Output: objeto JSON con breakdown y lista de claims por categoría.
 */

import fs from 'node:fs';
import path from 'node:path';

const SCAN_ROOT = process.env.SCAN_ROOT || path.resolve(process.cwd());

/**
 * Busca archivos markdown en docs/ (excluyendo archive)
 */
function findDocs() {
  const docsDir = path.join(SCAN_ROOT, 'docs');
  const out = [];

  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== '_archive' && e.name !== 'archive') walk(p);
      } else if (e.name.endsWith('.md')) {
        out.push(p);
      }
    }
  }

  walk(docsDir);
  return out;
}

/**
 * Extrae claims de un documento markdown
 */
function extractClaims(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const rel = path.relative(SCAN_ROOT, filePath).replace(/\\/g, '/');
  const claims = [];

  // Patrón 1: Números grandes de revenue ($123M, $1.2B, $45K ARR, etc.)
  const revenueRe = /\$\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*([KMBT])\b/gi;
  let m;
  while ((m = revenueRe.exec(content)) !== null) {
    const value = m[1].replace(/,/g, '');
    const unit = m[2].toUpperCase();
    const multiplier = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[unit] || 1;
    const usd = Number(value) * multiplier;
    
    claims.push({
      type: 'revenue',
      text: m[0],
      value_usd: usd,
      file: rel,
      line: content.substring(0, m.index).split('\n').length,
    });
  }

  // Patrón 2: "Patent Pending", "Patent Filed", "Patent #..."
  const patentRe = /\b(patent\s+pending|patent\s+filed|patent\s+#?\d+|provisional\s+patent)\b/gi;
  while ((m = patentRe.exec(content)) !== null) {
    claims.push({
      type: 'patent',
      text: m[0],
      file: rel,
      line: content.substring(0, m.index).split('\n').length,
    });
  }

  // Patrón 3: Accuracy claims ("accuracy 95%", "precision 0.85", etc.)
  const accuracyRe = /\b(accuracy|precision|recall|f1[\s-]score)\s*[:=~]?\s*(\d+(?:\.\d+)?)\s*%?/gi;
  while ((m = accuracyRe.exec(content)) !== null) {
    claims.push({
      type: 'accuracy',
      metric: m[1],
      value: Number(m[2]),
      text: m[0],
      file: rel,
      line: content.substring(0, m.index).split('\n').length,
    });
  }

  // Patrón 4: "único en mercado", "first in market", "only provider"
  const uniqueRe = /\b(único\s+en\s+mercado|único\s+en\s+el\s+mercado|first\s+in\s+market|only\s+provider|no\s+existe\s+competidor)/gi;
  while ((m = uniqueRe.exec(content)) !== null) {
    claims.push({
      type: 'uniqueness',
      text: m[0],
      file: rel,
      line: content.substring(0, m.index).split('\n').length,
    });
  }

  // Patrón 5: Features sin wiring ("coming soon", "in development", "planned")
  const futureRe = /\b(coming\s+soon|in\s+development|planned|roadmap|future)/gi;
  while ((m = futureRe.exec(content)) !== null) {
    claims.push({
      type: 'future_feature',
      text: m[0],
      file: rel,
      line: content.substring(0, m.index).split('\n').length,
    });
  }

  return claims;
}

/**
 * Verifica un claim contra código/runtime
 */
async function verifyClaim(claim) {
  switch (claim.type) {
    case 'revenue':
      return await verifyRevenue(claim);
    case 'patent':
      return verifyPatent(claim);
    case 'accuracy':
      return await verifyAccuracy(claim);
    case 'uniqueness':
      return verifyUniqueness(claim);
    case 'future_feature':
      return verifyFutureFeature(claim);
    default:
      return { status: 'CLAIMED', reason: 'tipo desconocido' };
  }
}

/**
 * Verifica claim de revenue contra billing_ledger real
 */
async function verifyRevenue(claim) {
  // Leer VALUATION_LATEST.json si existe
  const valPath = path.join(SCAN_ROOT, 'reports', 'VALUATION_LATEST.json');
  if (!fs.existsSync(valPath)) {
    return { status: 'CLAIMED', reason: 'sin VALUATION_LATEST.json — no hay ARR medido' };
  }

  try {
    const val = JSON.parse(fs.readFileSync(valPath, 'utf8'));
    const arrMeasured = val?.sensors?.['billing-live']?.arr_usd ?? 0;

    // Si claim > 10x ARR real, es superseded o especulativo
    if (claim.value_usd > arrMeasured * 10 && arrMeasured < 10000) {
      return {
        status: 'SUPERSEDED',
        reason: `claim $${(claim.value_usd / 1e6).toFixed(1)}M vs ARR real $${arrMeasured}`,
        arr_measured: arrMeasured,
      };
    }

    // Si claim es cercano a ARR real (±20%), es verified
    if (Math.abs(claim.value_usd - arrMeasured) / arrMeasured < 0.2) {
      return { status: 'VERIFIED', reason: `ARR medido $${arrMeasured}`, arr_measured: arrMeasured };
    }

    return { status: 'CLAIMED', reason: `sin evidencia de revenue $${claim.value_usd}` };
  } catch {
    return { status: 'CLAIMED', reason: 'error leyendo valuation' };
  }
}

/**
 * Verifica claim de patent
 */
function verifyPatent(claim) {
  // Buscar .patent-forge/patent-report.json
  const reportPath = path.join(SCAN_ROOT, '.patent-forge', 'patent-report.json');
  if (!fs.existsSync(reportPath)) {
    return { status: 'CLAIMED', reason: 'sin patent-report.json — no hay filing verificado' };
  }

  try {
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    if (report.filing_status === 'filed' || report.provisional_filed) {
      return { status: 'VERIFIED', reason: 'patent-forge confirma filing', filing: report.filing_status };
    }
    return { status: 'CLAIMED', reason: 'patent-forge sin filing confirmado' };
  } catch {
    return { status: 'CLAIMED', reason: 'error leyendo patent-report' };
  }
}

/**
 * Verifica claim de accuracy
 */
async function verifyAccuracy(claim) {
  // Consultar /api/v1/predictions/accuracy si está disponible
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch('http://127.0.0.1:8087/api/v1/predictions/learning/metrics', {
      signal: ctrl.signal,
    });
    clearTimeout(t);

    if (!res.ok) {
      return { status: 'CLAIMED', reason: 'prediction sidecar no responde' };
    }

    const body = await res.json();
    const globalAcc = body.global_accuracy_pct ?? body.accuracy_pct ?? null;

    if (globalAcc === null) {
      return { status: 'CLAIMED', reason: 'sin métricas de accuracy en endpoint' };
    }

    // Comparar claim vs medido (tolerancia ±5%)
    if (Math.abs(claim.value - globalAcc) < 5) {
      return { status: 'VERIFIED', reason: `accuracy medido ${globalAcc}%`, measured: globalAcc };
    }

    if (claim.value > globalAcc * 1.5) {
      return {
        status: 'SUPERSEDED',
        reason: `claim ${claim.value}% vs medido ${globalAcc}%`,
        measured: globalAcc,
      };
    }

    return { status: 'CLAIMED', reason: `accuracy medido ${globalAcc}% difiere de claim ${claim.value}%` };
  } catch {
    return { status: 'CLAIMED', reason: 'no se pudo verificar con endpoint live' };
  }
}

/**
 * Verifica claim de uniqueness
 */
function verifyUniqueness(claim) {
  // Este claim requiere búsqueda competitiva manual — marcar como CLAIMED por default
  // Solo se marca VERIFIED si hay evidencia de benchmark en docs/
  const benchPath = path.join(SCAN_ROOT, 'docs', 'COMPETITIVE_BENCHMARK.md');
  if (fs.existsSync(benchPath)) {
    return { status: 'VERIFIED', reason: 'existe docs/COMPETITIVE_BENCHMARK.md' };
  }
  return {
    status: 'CLAIMED',
    reason: 'requiere búsqueda competitiva formal — sin COMPETITIVE_BENCHMARK.md',
  };
}

/**
 * Verifica feature futura
 */
function verifyFutureFeature(claim) {
  // Features "coming soon" son CLAIMED por naturaleza
  return { status: 'CLAIMED', reason: 'feature futura sin implementación actual' };
}

/**
 * Main: escanea docs y verifica todos los claims
 */
export async function sensorClaimsAudit() {
  const docs = findDocs();
  const allClaims = [];

  for (const doc of docs) {
    const claims = extractClaims(doc);
    allClaims.push(...claims);
  }

  // Verificar cada claim
  const results = await Promise.all(allClaims.map(verifyClaim));

  allClaims.forEach((claim, i) => {
    claim.verification = results[i];
  });

  // Clasificar
  const verified = allClaims.filter((c) => c.verification.status === 'VERIFIED');
  const claimed = allClaims.filter((c) => c.verification.status === 'CLAIMED');
  const superseded = allClaims.filter((c) => c.verification.status === 'SUPERSEDED');
  const blocked = allClaims.filter((c) => c.verification.status === 'BLOCKED');

  return {
    sensor: 'claims-audit',
    status: 'verified',
    measured_at: new Date().toISOString(),
    total_claims: allClaims.length,
    verified: verified.length,
    claimed: claimed.length,
    superseded: superseded.length,
    blocked: blocked.length,
    by_type: {
      revenue: allClaims.filter((c) => c.type === 'revenue').length,
      patent: allClaims.filter((c) => c.type === 'patent').length,
      accuracy: allClaims.filter((c) => c.type === 'accuracy').length,
      uniqueness: allClaims.filter((c) => c.type === 'uniqueness').length,
      future_feature: allClaims.filter((c) => c.type === 'future_feature').length,
    },
    verified_claims: verified.slice(0, 20),
    claimed_sample: claimed.slice(0, 20),
    superseded_sample: superseded.slice(0, 20),
  };
}

// Si se ejecuta directamente
if (import.meta.url.startsWith('file:')) {
  const scriptPath = process.argv[1].replace(/\\/g, '/');
  const moduleUrl = import.meta.url.replace(/^file:\/\/\//, '');
  
  if (scriptPath.endsWith('claims-audit.mjs') || moduleUrl.endsWith('claims-audit.mjs')) {
    const result = await sensorClaimsAudit();
    console.log(JSON.stringify(result, null, 2));
  }
}
