#!/usr/bin/env node
/**
 * verticals-readiness.mjs — Sensor S15: Capacidades Verificables por Vertical
 *
 * Evalúa readiness de cada vertical para venta/producción:
 * - Familias: device registration, heartbeat, telemetry
 * - Escuelas: pricing, dashboard, checkout
 * - Enterprise: KYC, seats, contratos
 * - Casino: juegos, provably-fair, tests
 * - Studio: generación, API, storage
 * - ESG: tracking, certificación, reporting
 * - Healthcare, Government, Retail, etc.
 *
 * Para cada vertical, verifica:
 * 1. Dashboard existe (/dashboard/<vertical>)
 * 2. Backend endpoints conectados (wiring-audit)
 * 3. Pricing definido (packages/pricing)
 * 4. Tests E2E (landing-next/e2e/<vertical>.spec.ts)
 * 5. Checkout funcional (si aplica)
 *
 * Score: 0-100 donde 100 = vendible hoy sin trabajo adicional
 *
 * Output: objeto JSON con score y breakdown por vertical.
 */

import fs from 'node:fs';
import path from 'node:path';

const SCAN_ROOT = process.env.SCAN_ROOT || path.resolve(process.cwd());

const VERTICALS = [
  'family',
  'schools',
  'enterprise',
  'healthcare',
  'government',
  'retail',
  'logistics',
  'manufacturing',
  'casino',
  'energy',
  'carbon',
  'esg',
  'studio',
  'fintech',
  'real-estate',
  'food-service',
  'web3',
];

/**
 * Verifica si existe el dashboard
 */
function hasDashboard(vertical) {
  const dashPath = path.join(SCAN_ROOT, 'landing-next', 'src', 'app', 'dashboard', vertical);
  if (!fs.existsSync(dashPath)) return { exists: false };

  // Buscar page.tsx
  const pagePath = path.join(dashPath, 'page.tsx');
  if (!fs.existsSync(pagePath)) return { exists: false };

  const content = fs.readFileSync(pagePath, 'utf8');
  const hasComponent = /export\s+default\s+function|const\s+\w+Page/.test(content);

  return {
    exists: true,
    has_component: hasComponent,
    path: `app/dashboard/${vertical}/page.tsx`,
  };
}

/**
 * Verifica wiring backend (lee wiring-audit)
 */
function checkWiring(vertical) {
  const reportsDir = path.join(SCAN_ROOT, 'reports');
  if (!fs.existsSync(reportsDir)) return { status: 'unavailable' };

  const files = fs
    .readdirSync(reportsDir)
    .filter((f) => f.startsWith('wiring-audit-') && f.endsWith('.json'))
    .sort();

  if (files.length === 0) return { status: 'unavailable' };

  const wiring = JSON.parse(fs.readFileSync(path.join(reportsDir, files[files.length - 1]), 'utf8'));
  const routes = wiring?.express_routes || [];

  // Buscar rutas que contengan el vertical name
  const verticalRoutes = routes.filter((r) => r.path.includes(`/${vertical}`) || r.path.includes(`/${vertical}s`));

  return {
    status: 'verified',
    total_routes: verticalRoutes.length,
    sample: verticalRoutes.slice(0, 5).map((r) => `${r.method} ${r.path}`),
  };
}

/**
 * Verifica pricing definido
 */
function checkPricing(vertical) {
  const pricingFile = path.join(SCAN_ROOT, 'packages', 'pricing', 'src', 'constants.ts');
  if (!fs.existsSync(pricingFile)) return { defined: false };

  const content = fs.readFileSync(pricingFile, 'utf8');

  // Buscar referencias al vertical
  const verticalRe = new RegExp(`\\b${vertical}\\w*\\s*[:=]`, 'gi');
  const matches = content.match(verticalRe);

  return {
    defined: matches && matches.length > 0,
    references: matches ? matches.length : 0,
  };
}

/**
 * Verifica tests E2E
 */
function checkTests(vertical) {
  const e2eDir = path.join(SCAN_ROOT, 'landing-next', 'e2e');
  if (!fs.existsSync(e2eDir)) return { has_tests: false };

  const testFile = path.join(e2eDir, `${vertical}.spec.ts`);
  if (fs.existsSync(testFile)) {
    const content = fs.readFileSync(testFile, 'utf8');
    const testCount = (content.match(/test\(/g) || []).length;
    return { has_tests: true, test_count: testCount, file: `e2e/${vertical}.spec.ts` };
  }

  // Buscar archivos que contengan el vertical name
  const files = fs.readdirSync(e2eDir).filter((f) => f.includes(vertical) && f.endsWith('.spec.ts'));
  if (files.length > 0) {
    return { has_tests: true, files: files.length, sample: files[0] };
  }

  return { has_tests: false };
}

/**
 * Verifica checkout (específico por vertical)
 */
function checkCheckout(vertical) {
  // Buscar archivos de checkout en server/routes/
  const routesDir = path.join(SCAN_ROOT, 'server', 'routes');
  if (!fs.existsSync(routesDir)) return { has_checkout: false };

  const checkoutPatterns = [
    `${vertical}-subscription`,
    `${vertical}-checkout`,
    `${vertical}s-subscription`,
    `${vertical}-payment`,
  ];

  for (const pattern of checkoutPatterns) {
    const file = path.join(routesDir, `${pattern}.ts`);
    if (fs.existsSync(file)) {
      const content = fs.readFileSync(file, 'utf8');
      const hasMercadoPago = /mercadopago|MERCADOPAGO|createPreference/i.test(content);
      return { has_checkout: true, provider: hasMercadoPago ? 'MercadoPago' : 'unknown', file: `routes/${pattern}.ts` };
    }
  }

  return { has_checkout: false };
}

/**
 * Calcula score de readiness (0-100)
 */
function calculateScore(checks) {
  let score = 0;

  // Dashboard: 30 puntos
  if (checks.dashboard.exists) {
    score += 20;
    if (checks.dashboard.has_component) score += 10;
  }

  // Backend wiring: 25 puntos
  if (checks.wiring.status === 'verified') {
    if (checks.wiring.total_routes > 0) score += 15;
    if (checks.wiring.total_routes >= 3) score += 10;
  }

  // Pricing: 15 puntos
  if (checks.pricing.defined) {
    score += 10;
    if (checks.pricing.references >= 3) score += 5;
  }

  // Tests E2E: 15 puntos
  if (checks.tests.has_tests) {
    score += 10;
    if (checks.tests.test_count && checks.tests.test_count >= 5) score += 5;
  }

  // Checkout: 15 puntos
  if (checks.checkout.has_checkout) {
    score += 10;
    if (checks.checkout.provider === 'MercadoPago') score += 5;
  }

  return Math.min(100, score);
}

/**
 * Clasifica readiness por score
 */
function classifyReadiness(score) {
  if (score >= 80) return 'production';
  if (score >= 60) return 'beta';
  if (score >= 40) return 'alpha';
  if (score >= 20) return 'prototype';
  return 'concept';
}

/**
 * Main: evalúa todos los verticales
 */
export async function sensorVerticalsReadiness() {
  const results = [];

  for (const vertical of VERTICALS) {
    const checks = {
      dashboard: hasDashboard(vertical),
      wiring: checkWiring(vertical),
      pricing: checkPricing(vertical),
      tests: checkTests(vertical),
      checkout: checkCheckout(vertical),
    };

    const score = calculateScore(checks);
    const readiness = classifyReadiness(score);

    results.push({
      vertical,
      score,
      readiness,
      checks,
    });
  }

  // Ordenar por score descendente
  results.sort((a, b) => b.score - a.score);

  const production = results.filter((r) => r.readiness === 'production');
  const beta = results.filter((r) => r.readiness === 'beta');
  const alpha = results.filter((r) => r.readiness === 'alpha');
  const prototype = results.filter((r) => r.readiness === 'prototype');
  const concept = results.filter((r) => r.readiness === 'concept');

  return {
    sensor: 'verticals-readiness',
    status: 'verified',
    measured_at: new Date().toISOString(),
    total_verticals: VERTICALS.length,
    by_readiness: {
      production: production.length,
      beta: beta.length,
      alpha: alpha.length,
      prototype: prototype.length,
      concept: concept.length,
    },
    average_score: Math.round(results.reduce((sum, r) => sum + r.score, 0) / results.length),
    top_5: results.slice(0, 5).map((r) => ({ vertical: r.vertical, score: r.score, readiness: r.readiness })),
    bottom_5: results.slice(-5).map((r) => ({ vertical: r.vertical, score: r.score, readiness: r.readiness })),
    details: results,
  };
}

// Si se ejecuta directamente
if (import.meta.url.startsWith('file:')) {
  const scriptPath = process.argv[1].replace(/\\/g, '/');
  const moduleUrl = import.meta.url.replace(/^file:\/\/\//, '');
  
  if (scriptPath.endsWith('verticals-readiness.mjs') || moduleUrl.endsWith('verticals-readiness.mjs')) {
    const result = await sensorVerticalsReadiness();
    console.log(JSON.stringify(result, null, 2));
  }
}
