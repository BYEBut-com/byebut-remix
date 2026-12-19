#!/usr/bin/env node
/**
 * audit-landing-craft.mjs
 *
 * Auditoría de dogfooding ("comer nuestra propia comida") para que el Predictor
 * y el Oráculo midan la adopción de `byebut-motion-craft`, `Chronos-UI 3026`,
 * `IntentNavigator`, `DuoAuditBadge` y reglas de higiene en `landing-next/src/`.
 *
 * Uso:
 *   node scripts/audit-landing-craft.mjs [--json]
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'landing-next', 'src');
const asJson = process.argv.includes('--json');

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '_attic' || entry.name === 'node_modules') continue;
      walk(full, out);
    } else if (/\.(tsx|ts|css)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(SRC);
const report = {
  ok: true,
  protocol: 'chronos-ui-3026',
  files_scanned: files.length,
  adoption: {
    reveal_on_scroll: 0,
    spotlight_bento_card: 0,
    magnetic_surface: 0,
    chronos_tabs: 0,
    omni_command: 0,
    vertical_atmosphere: 0,
    view_transition_stage: 0,
    intent_navigator: 0,
    duo_audit_badge: 0,
    vertical_onboarding_banner: 0,
    prefers_reduced_motion: 0,
  },
  hygiene_issues: [],
};

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');

  if (content.includes('RevealOnScroll')) report.adoption.reveal_on_scroll += 1;
  if (content.includes('SpotlightBentoCard')) report.adoption.spotlight_bento_card += 1;
  if (content.includes('MagneticSurface')) report.adoption.magnetic_surface += 1;
  if (content.includes('ChronosTabs')) report.adoption.chronos_tabs += 1;
  if (content.includes('ChronosOmniCommand') || content.includes('ChronosCommandTrigger')) {
    report.adoption.omni_command += 1;
  }
  if (content.includes('data-vertical')) report.adoption.vertical_atmosphere += 1;
  if (content.includes('ViewTransitionStage') || content.includes('chronos-stage-forward')) {
    report.adoption.view_transition_stage += 1;
  }
  if (content.includes('IntentNavigator')) report.adoption.intent_navigator += 1;
  if (content.includes('DuoAuditBadge')) report.adoption.duo_audit_badge += 1;
  if (content.includes('VerticalOnboardingBanner')) {
    report.adoption.vertical_onboarding_banner += 1;
  }
  if (content.includes('prefers-reduced-motion')) {
    report.adoption.prefers_reduced_motion += 1;
  }

  if (content.includes('up.railway.app')) {
    report.hygiene_issues.push({ file: rel, issue: 'provisional_railway_domain' });
  }
  if (rel.startsWith('landing-next/src/app/onboarding/') && /from-(?:blue|indigo|green|pink|orange|yellow)-50/.test(content)) {
    report.hygiene_issues.push({ file: rel, issue: 'onboarding_light_theme_residue' });
  }
}

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`Archivos escaneados en landing-next/src: ${report.files_scanned}`);
  console.log('Adopción Chronos-UI 3026 / Motion Craft:', JSON.stringify(report.adoption, null, 2));
  console.log(`Issues de higiene: ${report.hygiene_issues.length}`);
  if (report.hygiene_issues.length > 0) {
    console.log(JSON.stringify(report.hygiene_issues, null, 2));
  }
}
