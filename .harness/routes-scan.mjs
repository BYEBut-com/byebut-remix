#!/usr/bin/env node
/**
 * routes-scan.mjs — índice de server/routes: por archivo extrae
 * métodos+paths, middleware de auth, tablas supabase (.from), sidecars
 * (URLs :808x / env), y pagos (mercadopago/mp/checkout).
 * Output: .harness/routes-scan.json
 */
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DIRS = [join(ROOT, 'server/routes'), join(ROOT, 'server/routes/dashboard'), join(ROOT, 'server/routes/admin')];

const out = {};
const files = [];
for (const d of DIRS) {
  if (!existsSync(d)) continue;
  for (const f of readdirSync(d)) {
    if (/\.tsx?$/.test(f) && !/\.test\.|\.spec\./.test(f)) files.push(join(d, f));
  }
}

for (const file of files) {
  const src = readFileSync(file, 'utf-8');
  const rel = file.replace(ROOT + '\\', '').replace(ROOT + '/', '');
  const tables = new Set();
  const sidecars = new Set();
  const auth = new Set();
  const paths = [];
  let m;
  const FROM_RE = /\.from\(\s*['"`]([a-zA-Z0-9_]+)['"`]\s*\)/g;
  while ((m = FROM_RE.exec(src))) tables.add(m[1]);
  const SC_RE = /(localhost|127\.0\.0\.1):(\d{4})|(SIDECAR[A-Z_]*URL|RUST_[A-Z_]*URL|_URL)\s*[:=]/g;
  while ((m = SC_RE.exec(src))) sidecars.add(m[0].slice(0, 80));
  const AUTH_RE = /\b(requireAuth|requireAuthDevBypass|authenticateUser|optionalAuth|requireAdmin|extractJWT|verifyAuth|checkAdminAccess|marketingAuth|verifyInternalAuth|requireInternalAuth)\b/g;
  while ((m = AUTH_RE.exec(src))) auth.add(m[1]);
  const PAY_RE = /(mercadopago|mercado_pago|preference|checkout|dlocal|stripe|payment)/gi;
  const payments = PAY_RE.test(src);
  const ROUTE_RE = /router\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/g;
  while ((m = ROUTE_RE.exec(src))) paths.push(`${m[1].toUpperCase()} ${m[2]}`);
  out[rel] = { tables: [...tables].sort(), sidecars: [...sidecars], auth: [...auth], payments, paths: paths.slice(0, 200) };
}

writeFileSync(join(__dirname, 'routes-scan.json'), JSON.stringify(out, null, 1));
console.log('route files:', Object.keys(out).length);
