// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
/**
 * ByeBut - Print Migrations Script
 *
 * Prints migration SQL to console for manual execution in Supabase
 * Run with: npx tsx server/scripts/printMigrations.ts
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIGRATIONS_DIR = path.join(__dirname, '../../supabase/_archive/server_supabase/migrations');

console.log('\n🚀 ByeBut Carbon Hashrate - Database Migrations\n');
console.log('='.repeat(80));
console.log('📋 Copy and paste the SQL below into your Supabase SQL Editor');
console.log('='.repeat(80));
console.log('\n');

try {
  const files = fs.readdirSync(MIGRATIONS_DIR);
  const sqlFiles = files.filter((file) => file.endsWith('.sql')).sort();

  if (sqlFiles.length === 0) {
    console.log('❌ No migration files found');
    process.exit(1);
  }

  sqlFiles.forEach((filename, index) => {
    console.log(`\n${'='.repeat(80)}`);
    console.log(`MIGRATION ${index + 1}/${sqlFiles.length}: ${filename}`);
    console.log('='.repeat(80));
    console.log('\n');

    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, filename), 'utf-8');
    console.log(sql);
    console.log('\n');
  });

  console.log('='.repeat(80));
  console.log('✅ All migrations printed successfully!');
  console.log('='.repeat(80));
  console.log('\n📝 Instructions:');
  console.log('   1. Go to your Supabase project dashboard');
  console.log('   2. Navigate to SQL Editor');
  console.log('   3. Create a new query');
  console.log('   4. Copy and paste the migration SQL above');
  console.log('   5. Click "Run" to execute');
  console.log('\n');
} catch (error) {
  console.error('❌ Error reading migrations:', error);
  process.exit(1);
}
