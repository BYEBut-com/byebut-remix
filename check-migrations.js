import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';

const supabaseUrl = 'https://bcnlkieshcjseyyqnrwx.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false },
});

console.log('🚨 EJECUTANDO MIGRACIONES CRÍTICAS (T21 - P0-CRITICAL)...\n');

// Leer el archivo SQL
const sqlContent = readFileSync('supabase/EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql', 'utf8');

// Dividir en statements individuales y ejecutar
const statements = sqlContent
  .split(';')
  .map((s) => s.trim())
  .filter((s) => s.length > 0 && !s.startsWith('--'));

console.log(`📝 Ejecutando ${statements.length} statements SQL...\n`);

// Ejecutar cada statement
for (let i = 0; i < Math.min(5, statements.length); i++) {
  const stmt = statements[i];
  if (stmt.includes('BEGIN') || stmt.includes('DO $$') || stmt.length > 1000) {
    console.log(`⚠️ Statement ${i + 1}: Complejo (${stmt.substring(0, 50)}...)`);
  }
}

console.log('\n⚠️ NOTA: La ejecución completa de migraciones debe hacerse en Supabase SQL Editor');
console.log('📍 Ve a: https://app.supabase.com/project/bcnlkieshcjseyyqnrwx/sql');
console.log('\nPor favor, copia y pega el contenido de:');
console.log('supabase/EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql');
console.log('\nEn el SQL Editor y ejecuta el script completo.');
