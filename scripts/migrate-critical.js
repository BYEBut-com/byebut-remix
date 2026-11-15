#!/usr/bin/env node
// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.
// DEPRECATED (2026-11-15): script de la era pre-Supabase-CLI. Referencia SQL
// que vivían en supabase/_archive/ (borrado). Usar `supabase migration up`.

/**
 * Ejecutar TODAS las migraciones críticas en orden correcto
 * Resuelve todas las inconsistencias de BD
 */

import { Client } from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const client = new Client({
  connectionString:
    process.env.DATABASE_URL ||
    'postgresql://postgres:<DB_PASSWORD>%3A<DB_PASSWORD>@db.bcnlkieshcjseyyqnrwx.supabase.co:5432/postgres',
});

const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m',
};

const log = {
  info: (msg) => console.log(`${colors.blue}ℹ️  ${msg}${colors.reset}`),
  success: (msg) => console.log(`${colors.green}✅ ${msg}${colors.reset}`),
  error: (msg) => console.log(`${colors.red}❌ ${msg}${colors.reset}`),
  warn: (msg) => console.log(`${colors.yellow}⚠️  ${msg}${colors.reset}`),
  header: (msg) => console.log(`\n${colors.bold}${colors.cyan}=== ${msg} ===${colors.reset}\n`),
  item: (msg) => console.log(`  • ${msg}`),
};

// Migraciones necesarias EN ORDEN
const CRITICAL_MIGRATIONS = [
  '20260804000002_dpa_providers.sql',
  '20260804000003_verification_codes.sql',
  '20260827000002_drop_legacy_tables.sql',
  '20260901000001_fix_dpa_audit_trigger.sql',
  '20260901000001_fix_verification_codes_fk.sql',
];

async function executeMigration(filePath) {
  try {
    const sql = fs.readFileSync(filePath, 'utf-8');
    const fileName = path.basename(filePath);

    try {
      await client.query(sql);
      log.success(`✓ ${fileName}`);
      return true;
    } catch (err) {
      // Si falla, intentar extraer y ejecutar por bloques
      log.warn(`  Migrando ${fileName} con reintentos...`);
      return await executeMigrationWithRetry(filePath);
    }
  } catch (err) {
    log.error(`✗ ${path.basename(filePath)}: ${err.message}`);
    return false;
  }
}

async function executeMigrationWithRetry(filePath) {
  const sql = fs.readFileSync(filePath, 'utf-8');
  const fileName = path.basename(filePath);

  // Dividir por punto y coma
  const statements = sql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !s.startsWith('--'));

  let executed = 0;
  let failed = 0;

  for (const stmt of statements) {
    try {
      await client.query(stmt);
      executed++;
    } catch (err) {
      failed++;
      // Continuar con el siguiente statement
      if (err.message.includes('does not exist') || err.message.includes('already exists')) {
        // Estos errores son normales en reintentos
        log.item(`  Salteado: ${err.message.substring(0, 50)}...`);
      }
    }
  }

  log.success(`✓ ${fileName} (${executed}/${statements.length} ejecutados)`);
}

async function migrateDatabase() {
  try {
    log.header('Conectando a la BD');
    await client.connect();
    log.success('Conectado a bcnlkieshcjseyyqnrwx');

    log.header('Ejecutando Migraciones Críticas');

    const migsPath = path.join(
      __dirname,
      '..',
      'supabase',
      '_archive',
      'temp_disabled',
      '.temp_migration_backup'
    );

    for (const migFile of CRITICAL_MIGRATIONS) {
      const fullPath = path.join(migsPath, migFile);

      if (!fs.existsSync(fullPath)) {
        log.warn(`Migración no encontrada: ${migFile}`);
        continue;
      }

      await executeMigration(fullPath);
    }

    log.header('Validación Final');

    const tables = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);

    log.success(`Tablas verificadas: ${tables.rows.length}`);
    tables.rows.forEach((t) => log.item(t.table_name));

    const checks = {
      devices_unified: false,
      verification_codes: false,
      dpa_providers: false,
      audit_log: false,
    };

    for (const [table, _] of Object.entries(checks)) {
      const result = await client.query(
        `
        SELECT EXISTS(
          SELECT 1 FROM information_schema.tables 
          WHERE table_schema = 'public' AND table_name = $1
        );
      `,
        [table]
      );

      checks[table] = result.rows[0].exists;
    }

    log.header('RESUMEN FINAL');

    Object.entries(checks).forEach(([table, exists]) => {
      if (exists) {
        log.success(`✓ ${table}`);
      } else {
        log.error(`✗ ${table}`);
      }
    });

    const allOk = Object.values(checks).every((v) => v);

    if (allOk) {
      log.success('\n🎉 Todas las migraciones completadas exitosamente');
      return 0;
    } else {
      log.error('\n⚠️  Algunas tablas no se crearon correctamente');
      return 1;
    }
  } catch (err) {
    log.error(`Error fatal: ${err.message}`);
    console.error(err);
    return 1;
  } finally {
    await client.end();
  }
}

// Ejecutar
migrateDatabase().then((code) => {
  process.exit(code);
});
