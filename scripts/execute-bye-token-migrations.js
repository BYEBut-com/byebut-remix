/**
 * Execute $BYE token migrations directly on Supabase
 * Uses pg client to connect and execute SQL migrations
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Get __dirname in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Dynamic import for CommonJS pg module
const { Client } = await import('pg');

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error('❌ DATABASE_URL not found in .env');
  process.exit(1);
}

async function executeMigration(filePath, migrationName) {
  const client = new Client({ connectionString });

  try {
    console.log(`\n🚀 Executing: ${migrationName}`);
    await client.connect();

    const sql = fs.readFileSync(filePath, 'utf8');
    console.log(`📄 SQL loaded (${sql.length} bytes)`);

    await client.query(sql);
    console.log(`✅ ${migrationName} executed successfully`);

    return true;
  } catch (error) {
    console.error(`❌ Error executing ${migrationName}:`, error.message);
    return false;
  } finally {
    await client.end();
  }
}

async function main() {
  console.log('🌍 Executing $BYE token migrations on Supabase...');
  console.log(`📊 Database: ${connectionString.split('@')[1]}`);

  const migrations = [
    {
      path: path.join(__dirname, '../supabase/migrations/20261014000001_bye_token_pricing.sql'),
      name: 'bye_token_pricing',
    },
    {
      path: path.join(__dirname, '../supabase/migrations/20261014000002_bye_token_revenue.sql'),
      name: 'bye_token_revenue',
    },
  ];

  let successCount = 0;

  for (const migration of migrations) {
    const success = await executeMigration(migration.path, migration.name);
    if (success) successCount++;
  }

  console.log(`\n🎯 Summary: ${successCount}/${migrations.length} migrations executed`);

  if (successCount === migrations.length) {
    console.log('✨ All migrations executed successfully!');
    console.log('\n🔗 Fusion complete: $BYE token + pricing + revenue tracking');
    console.log('🌱 Ready for digital wellbeing + energy savings + carbon marketplace');
  } else {
    console.log('⚠️ Some migrations failed. Check errors above.');
    process.exit(1);
  }
}

main().catch(console.error);
