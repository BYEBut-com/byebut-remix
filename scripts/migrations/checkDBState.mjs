/**
 * checkDBState.mjs — Verifica el estado actual de la base de datos
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../');

function readEnv() {
  const raw = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim().replace(/^"(.*)"$/, '$1');
    env[key] = value;
  }
  return env;
}

const ENV = readEnv();
const DATABASE_URL = (ENV.DATABASE_URL || '').replace(/\s+/g, '');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const { default: pg } = await import('pg');
const { Client } = pg;

const client = new Client({ connectionString: DATABASE_URL, ssl: false });
await client.connect();

// 1. Listar todas las tablas y vistas en public
const { rows: tables } = await client.query(`
  SELECT table_name, table_type
  FROM information_schema.tables
  WHERE table_schema = 'public'
  ORDER BY table_type, table_name;
`);

console.log('\n📋 TABLAS Y VISTAS EN SCHEMA PUBLIC:');
console.log('─'.repeat(60));
for (const t of tables) {
  const icon = t.table_type === 'BASE TABLE' ? '🟢 TABLE' : '🔵 VIEW ';
  console.log(`  ${icon}  ${t.table_name}`);
}

// 2. Verificar columnas de profiles
const { rows: profileCols } = await client.query(`
  SELECT column_name, data_type, column_default
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'profiles'
  ORDER BY ordinal_position;
`);
console.log('\n📋 COLUMNAS DE profiles:');
for (const c of profileCols) {
  console.log(`  ${c.column_name} (${c.data_type})`);
}

// 3. Verificar si subscriptions existe como tabla
const { rows: subCheck } = await client.query(`
  SELECT table_name, table_type
  FROM information_schema.tables
  WHERE table_schema = 'public' AND table_name IN ('subscriptions', 'devices', 'children', 'devices_unified')
  ORDER BY table_name;
`);
console.log('\n📋 TABLAS CLAVE:');
for (const t of subCheck) {
  console.log(`  ${t.table_name}: ${t.table_type}`);
}

// 4. Verificar enums
const { rows: enums } = await client.query(`
  SELECT t.typname, e.enumlabel
  FROM pg_type t
  JOIN pg_enum e ON t.oid = e.enumtypid
  WHERE t.typnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
  ORDER BY t.typname, e.enumsortorder;
`);
console.log('\n📋 ENUMS:');
const enumMap = {};
for (const e of enums) {
  if (!enumMap[e.typname]) enumMap[e.typname] = [];
  enumMap[e.typname].push(e.enumlabel);
}
for (const [name, labels] of Object.entries(enumMap)) {
  console.log(`  ${name}: ${labels.join(', ')}`);
}

await client.end();
