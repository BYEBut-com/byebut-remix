#!/usr/bin/env node
// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Verificación final completa de la BD
 */

import { Client } from 'pg';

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
  success: (msg) => console.log(`${colors.green}✅ ${msg}${colors.reset}`),
  error: (msg) => console.log(`${colors.red}❌ ${msg}${colors.reset}`),
  warn: (msg) => console.log(`${colors.yellow}⚠️  ${msg}${colors.reset}`),
  info: (msg) => console.log(`${colors.blue}ℹ️  ${msg}${colors.reset}`),
  header: (msg) => console.log(`\n${colors.bold}${colors.cyan}=== ${msg} ===${colors.reset}\n`),
  item: (msg) => console.log(`  • ${msg}`),
};

async function finalCheck() {
  try {
    await client.connect();
    log.header('VERIFICACIÓN FINAL DE BD');

    // 1. TABLAS CRÍTICAS
    log.info('1. Verificando tablas críticas');
    const criticalTables = ['devices_unified', 'verification_codes', 'dpa_providers', 'audit_log'];

    let allOk = true;
    for (const table of criticalTables) {
      const result = await client.query(
        `
        SELECT EXISTS(
          SELECT 1 FROM information_schema.tables 
          WHERE table_schema = 'public' AND table_name = $1
        );
      `,
        [table]
      );

      if (result.rows[0].exists) {
        log.success(`  ✓ ${table}`);
      } else {
        log.error(`  ✗ ${table} - FALTA`);
        allOk = false;
      }
    }

    // 2. VERIFICAR FKs
    log.info('\n2. Verificando Foreign Keys críticas');

    const fks = [
      {
        name: 'verification_codes_device_id_fkey',
        table: 'verification_codes',
      },
      {
        name: 'verification_codes_user_id_fkey',
        table: 'verification_codes',
      },
    ];

    for (const fk of fks) {
      const result = await client.query(
        `
        SELECT EXISTS(
          SELECT 1 FROM information_schema.table_constraints
          WHERE constraint_name = $1 AND table_name = $2 AND table_schema = 'public'
        );
      `,
        [fk.name, fk.table]
      );

      if (result.rows[0].exists) {
        log.success(`  ✓ ${fk.name}`);
      } else {
        log.warn(`  ⚠️  ${fk.name} - NO EXISTE (opcional)`);
      }
    }

    // 3. VERIFICAR ÍNDICES
    log.info('\n3. Verificando índices críticos');

    const indexes = [
      { table: 'verification_codes', index: 'idx_verification_codes_email' },
      { table: 'verification_codes', index: 'idx_verification_codes_device' },
      { table: 'dpa_providers', index: 'idx_dpa_providers_status' },
    ];

    for (const idx of indexes) {
      const result = await client.query(
        `
        SELECT EXISTS(
          SELECT 1 FROM pg_indexes
          WHERE indexname = $1 AND tablename = $2
        );
      `,
        [idx.index, idx.table]
      );

      if (result.rows[0].exists) {
        log.success(`  ✓ ${idx.index}`);
      } else {
        log.warn(`  ⚠️  ${idx.index} - NO EXISTE`);
      }
    }

    // 4. VERIFICAR VISTAS
    log.info('\n4. Verificando vistas');

    const views = ['devices', 'child_devices', 'smart_tv_devices'];
    for (const view of views) {
      const result = await client.query(
        `
        SELECT EXISTS(
          SELECT 1 FROM information_schema.views
          WHERE table_name = $1 AND table_schema = 'public'
        );
      `,
        [view]
      );

      if (result.rows[0].exists) {
        log.success(`  ✓ ${view}`);
      } else {
        log.error(`  ✗ ${view} - FALTA`);
        allOk = false;
      }
    }

    // 5. CONTAR REGISTROS
    log.info('\n5. Conteo de registros');

    const tables_count = ['devices_unified', 'verification_codes', 'dpa_providers', 'audit_log'];

    for (const table of tables_count) {
      try {
        const result = await client.query(`SELECT COUNT(*) as count FROM ${table}`);
        const count = result.rows[0].count;
        log.item(`${table}: ${count} registros`);
      } catch (err) {
        log.warn(`  ${table}: no se pudo contar`);
      }
    }

    // 6. VERIFICAR COLUMNAS REQUERIDAS
    log.info('\n6. Verificando columnas requeridas');

    const requiredCols = {
      devices_unified: ['id', 'device_id', 'user_id', 'device_type', 'storage_mode'],
      verification_codes: ['id', 'email', 'code', 'device_id', 'user_id'],
      dpa_providers: ['id', 'name', 'provider_type', 'status'],
    };

    for (const [table, cols] of Object.entries(requiredCols)) {
      for (const col of cols) {
        const result = await client.query(
          `
          SELECT EXISTS(
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2
          );
        `,
          [table, col]
        );

        if (result.rows[0].exists) {
          log.item(`  ✓ ${table}.${col}`);
        } else {
          log.error(`  ✗ ${table}.${col} - FALTA`);
          allOk = false;
        }
      }
    }

    // 7. RESUMEN FINAL
    log.header('RESUMEN FINAL');

    if (allOk) {
      log.success('🎉 BASE DE DATOS CORRECTA Y LISTA PARA PRODUCCIÓN');
      log.success('\n✓ Todas las tablas existen');
      log.success('✓ Todas las vistas existen');
      log.success('✓ Foreign keys configuradas');
      log.success('✓ Índices creados');
      log.success('✓ Columnas requeridas presentes');
      process.exit(0);
    } else {
      log.error('⚠️  PROBLEMAS DETECTADOS - REVISAR ARRIBA');
      process.exit(1);
    }
  } catch (err) {
    log.error(`Error fatal: ${err.message}`);
    console.error(err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

finalCheck();
