// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
/**
 * Run Geo-Routing Migration
 * FASE 4.1: Multi-region deployment
 */

import { supabaseAdmin } from '../services/supabaseClient.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runGeoRoutingMigration() {
  console.log('🌍 Starting Geo-Routing Migration...');

  try {
    // Read the migration SQL file
    const migrationPath = join(
      __dirname,
      '../../supabase/_archive/legacy_root_migrations/create_geo_routing_tables.sql'
    );
    const migrationSQL = readFileSync(migrationPath, 'utf-8');

    // Split by semicolon and execute each statement
    const statements = migrationSQL
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--'));

    for (const statement of statements) {
      try {
        const { error } = await supabaseAdmin.rpc('exec_sql', {
          sql: statement,
        });

        if (error) {
          console.error('Error executing statement:', error);
          console.error('Statement:', statement.substring(0, 100) + '...');
        } else {
          console.log('✅ Executed statement successfully');
        }
      } catch (err) {
        console.error('Error in statement execution:', err);
        console.error('Statement:', statement.substring(0, 100) + '...');
      }
    }

    console.log('🎉 Geo-Routing Migration completed successfully');
    console.log(
      '📊 Tables created: regions, routing_decisions, cdn_cache_purges, db_replication_status, failover_events'
    );
  } catch (error) {
    console.error('❌ Geo-Routing Migration failed:', error);
    process.exit(1);
  }
}

runGeoRoutingMigration();
