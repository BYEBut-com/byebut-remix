#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const suitesPath = path.join(root, 'landing-next/src/lib/verticalSuites.ts');
const dashboardDir = path.join(root, 'landing-next/src/app/dashboard');

const errors = [];

// 1. Verificar que cada vertical en VERTICAL_SUITES tenga su page.tsx en /dashboard/<vertical>
const suitesSrc = fs.readFileSync(suitesPath, 'utf8');
const verticals = [...suitesSrc.matchAll(/^\s*['"]?([a-z0-9-]+)['"]?:\s*\{/gm)].map((m) => m[1]);
const missingPages = verticals.filter(
  (v) => !fs.existsSync(path.join(dashboardDir, v, 'page.tsx'))
);
if (missingPages.length > 0) {
  errors.push(`Verticales sin /dashboard/<vertical>/page.tsx: ${missingPages.join(', ')}`);
}

// 2. Verificar que no haya fetch('/api/...') relativo en /dashboard/**
function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const relativeFetchHits = [];
for (const file of walk(dashboardDir)) {
  const content = fs.readFileSync(file, 'utf8');
  if (/fetch\(\s*['"`]\/api\//.test(content)) {
    relativeFetchHits.push(path.relative(root, file));
  }
}
if (relativeFetchHits.length > 0) {
  errors.push(
    `fetch('/api/...') relativo detectado (usar authenticatedFetch + buildApiUrl): ${relativeFetchHits.join(', ')}`
  );
}

if (errors.length > 0) {
  console.error('❌ Falló verify-dashboard-wiring:\n- ' + errors.join('\n- '));
  process.exit(1);
}

console.log(
  `✅ verify-dashboard-wiring OK (${verticals.length} verticales cubiertas, 0 fetch('/api/...') relativos)`
);
