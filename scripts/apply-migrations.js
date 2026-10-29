// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env node

/**
 * Apply Supabase migrations directly to database
 * Usage: node scripts/apply-migrations.js <connection_string>
 * Requires: pg package
 */

import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { fileURLToPath } from 'url';

const { Client } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Color output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(color, message) {
  console.log(`${colors[color] || colors.reset}${message}${colors.reset}`);
}

async function main() {
  // Get connection string from args or env
  const connectionString = process.argv[2] || process.env.DATABASE_URL;
  
  if (!connectionString) {
    log('red', '❌ Error: CONNECTION_STRING required');
    log('yellow', 'Usage: node scripts/apply-migrations.js <connection_string>');
    log('yellow', 'Or: DATABASE_URL=<connection_string> node scripts/apply-migrations.js');
    process.exit(1);
  }

  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    // Connect
    log('blue', '🔌 Connecting to database...');
    await client.connect();
    log('green', '✅ Connected');

    // Get migration files
    const migrationsDir = path.join(__dirname, '../supabase/migrations');
    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql') && f.startsWith('20260828'))
      .filter(f => f.includes('audit_log') || f.includes('device_commands'))
      .sort();

    if (files.length === 0) {
      log('yellow', '⚠️  No migration files found');
      process.exit(0);
    }

    log('blue', `📋 Found ${files.length} migrations to apply`);
    
    // Apply each migration
    for (const file of files) {
      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, 'utf-8');
      
      log('cyan', `\n▶️  Applying: ${file}`);
      
      try {
        await client.query(sql);
        log('green', `✅ ${file} - OK`);
      } catch (err) {
        // Check if it's an idempotent error (table already exists)
        if (err.message.includes('already exists')) {
          log('yellow', `⚠️  ${file} - Table already exists (idempotent)`);
        } else {
          log('red', `❌ ${file} - FAILED`);
          log('red', `   Error: ${err.message}`);
          throw err;
        }
      }
    }

    // Verify tables created
    log('blue', '\n🔍 Verifying tables...');
    
    const audit_log_check = await client.query(
      "SELECT to_regclass('public.audit_log')"
    );
    const device_commands_check = await client.query(
      "SELECT to_regclass('public.device_commands')"
    );

    if (audit_log_check.rows[0].to_regclass) {
      log('green', '✅ audit_log table exists');
    } else {
      log('red', '❌ audit_log table NOT found');
    }

    if (device_commands_check.rows[0].to_regclass) {
      log('green', '✅ device_commands table exists');
    } else {
      log('red', '❌ device_commands table NOT found');
    }

    // Check RLS policies
    log('blue', '\n🔒 Verifying RLS policies...');
    
    const audit_policies = await client.query(`
      SELECT policyname FROM pg_policies 
      WHERE tablename = 'audit_log' AND schemaname = 'public'
    `);
    
    const command_policies = await client.query(`
      SELECT policyname FROM pg_policies 
      WHERE tablename = 'device_commands' AND schemaname = 'public'
    `);

    log('green', `✅ audit_log policies: ${audit_policies.rows.length} found`);
    audit_policies.rows.forEach(r => log('cyan', `   - ${r.policyname}`));

    log('green', `✅ device_commands policies: ${command_policies.rows.length} found`);
    command_policies.rows.forEach(r => log('cyan', `   - ${r.policyname}`));

    // Summary
    log('green', '\n✅ All migrations applied successfully!');
    
  } catch (err) {
    log('red', `\n❌ Migration failed: ${err.message}`);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();
