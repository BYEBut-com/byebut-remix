import { readFileSync } from 'fs';
const r = JSON.parse(readFileSync(new URL('./routes-scan.json', import.meta.url), 'utf-8'));
const wanted = process.argv.slice(2);
for (const [f, v] of Object.entries(r)) {
  const base = f.split(/[\\/]/).pop().replace(/\.ts$/, '');
  if (wanted.length && !wanted.includes(base)) continue;
  console.log('### ' + f);
  console.log('  tables: ' + (v.tables.join(', ') || '-'));
  console.log('  auth: ' + v.auth.join(', ') + ' | pay: ' + v.payments);
  if (v.sidecars.length) console.log('  sc: ' + v.sidecars.join(' | '));
  console.log('  paths: ' + v.paths.slice(0, 30).join(' ; '));
}
