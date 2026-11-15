#!/usr/bin/env node
// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.
// DEPRECATED (2026-11-15): script de la era pre-Supabase-CLI. Referencia SQL
// que vivían en supabase/_archive/ (borrado). Usar `supabase migration up`.

/**
 * Script de corrección de BD - ByeBut
 * Ejecuta todas las migraciones necesarias y resuelve inconsistencias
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

async function executeMigrationFile(filePath) {
  try {
    const sql = fs.readFileSync(filePath, 'utf-8');
    const fileName = path.basename(filePath);

    log.info(`Ejecutando: ${fileName}`);
    await client.query(sql);
    log.success(`✓ ${fileName}`);
    return true;
  } catch (err) {
    log.error(`✗ ${path.basename(filePath)}: ${err.message}`);
    return false;
  }
}

async function fixDatabase() {
  try {
    log.header('Conectando a la BD');
    await client.connect();
    log.success('Conectado a bcnlkieshcjseyyqnrwx');

    log.header('FASE 1: Verificar tabla verification_codes');

    const verCodesExists = await client.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'verification_codes'
      );
    `);

    if (!verCodesExists.rows[0].exists) {
      log.warn('verification_codes NO existe - ejecutando migración');

      // Ejecutar la migración de verification_codes
      const migPath = path.join(
        __dirname,
        '..',
        'supabase',
        '_archive',
        'temp_disabled',
        '.temp_migration_backup',
        '20260804000003_verification_codes.sql'
      );
      if (fs.existsSync(migPath)) {
        const success = await executeMigrationFile(migPath);
        if (!success) {
          log.warn('  Intentando crear tabla manualmente...');

          // Crear tabla manualmente si la migración falla
          await client.query(`
            CREATE TABLE IF NOT EXISTS verification_codes (
              id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
              email TEXT NOT NULL,
              code TEXT NOT NULL,
              purpose TEXT NOT NULL DEFAULT 'parental_verification' 
                CHECK (purpose IN ('parental_verification', 'account_recovery', 'email_change')),
              created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
              expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
              used_at TIMESTAMP WITH TIME ZONE,
              failed_attempts INTEGER DEFAULT 0,
              locked_until TIMESTAMP WITH TIME ZONE,
              device_id UUID REFERENCES devices_unified(id) ON DELETE CASCADE,
              user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
              ip_address INET,
              user_agent TEXT,
              metadata JSONB DEFAULT '{}'
            );
          `);
          log.success('Tabla verification_codes creada manualmente');
        }
      }
    } else {
      log.success('verification_codes ya existe');
    }

    log.header('FASE 2: Verificar tabla dpa_providers');

    const dpaExists = await client.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'dpa_providers'
      );
    `);

    if (!dpaExists.rows[0].exists) {
      log.warn('dpa_providers NO existe - ejecutando migración');

      const migPath = path.join(
        __dirname,
        '..',
        'supabase',
        '_archive',
        'temp_disabled',
        '.temp_migration_backup',
        '20260804000002_dpa_providers.sql'
      );
      if (fs.existsSync(migPath)) {
        await executeMigrationFile(migPath);
      }
    } else {
      log.success('dpa_providers ya existe');
    }

    log.header('FASE 3: Verificar FK en verification_codes');

    const fkCheck = await client.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'verification_codes_device_id_fkey'
        AND table_name = 'verification_codes'
        AND table_schema = 'public'
      );
    `);

    if (!fkCheck.rows[0].exists) {
      log.warn('FK verification_codes_device_id_fkey NO existe - creando');

      try {
        await client.query(`
          ALTER TABLE verification_codes
          ADD CONSTRAINT verification_codes_device_id_fkey
            FOREIGN KEY (device_id)
            REFERENCES devices_unified(id)
            ON DELETE CASCADE;
        `);
        log.success('FK verification_codes_device_id_fkey creada');
      } catch (err) {
        log.error(`Error al crear FK: ${err.message}`);
      }
    } else {
      log.success('FK verification_codes_device_id_fkey ya existe');
    }

    log.header('FASE 4: Crear índices faltantes');

    const indexesToCreate = [
      {
        name: 'idx_verification_codes_email',
        table: 'verification_codes',
        columns: 'email',
      },
      {
        name: 'idx_verification_codes_expires',
        table: 'verification_codes',
        columns: 'expires_at',
      },
      {
        name: 'idx_verification_codes_device',
        table: 'verification_codes',
        columns: 'device_id',
        where: 'device_id IS NOT NULL',
      },
      {
        name: 'idx_verification_codes_user',
        table: 'verification_codes',
        columns: 'user_id',
        where: 'user_id IS NOT NULL',
      },
    ];

    for (const idx of indexesToCreate) {
      const indexExists = await client.query(
        `
        SELECT EXISTS (
          SELECT 1 FROM pg_indexes
          WHERE indexname = $1 AND tablename = $2
        );
      `,
        [idx.name, idx.table]
      );

      if (!indexExists.rows[0].exists) {
        const whereClause = idx.where ? ` WHERE ${idx.where}` : '';
        await client.query(`
          CREATE INDEX IF NOT EXISTS ${idx.name} 
          ON ${idx.table}(${idx.columns})${whereClause};
        `);
        log.success(`Índice ${idx.name} creado`);
      } else {
        log.item(`Índice ${idx.name} ya existe`);
      }
    }

    log.header('FASE 5: Verificar y habilitar RLS');

    const rls = await client.query(`
      SELECT EXISTS (
        SELECT 1 FROM pg_tables
        WHERE tablename = 'verification_codes'
        AND rowsecurity = true
      );
    `);

    if (!rls.rows[0].exists) {
      log.warn('RLS no está habilitado en verification_codes - habilitando');
      await client.query('ALTER TABLE verification_codes ENABLE ROW LEVEL SECURITY;');
      log.success('RLS habilitado en verification_codes');
    } else {
      log.success('RLS ya está habilitado');
    }

    log.header('FASE 6: Verificar migraciones de FIX aplicadas');

    // Verificar si las migraciones de fix ya se ejecutaron
    const fixMigrations = [
      '20260827000002_drop_legacy_tables.sql',
      '20260901000001_fix_verification_codes_fk.sql',
      '20260901000001_fix_dpa_audit_trigger.sql',
    ];

    for (const migFile of fixMigrations) {
      const migPath = path.join(
        __dirname,
        '..',
        'supabase',
        '_archive',
        'temp_disabled',
        '.temp_migration_backup',
        migFile
      );
      if (fs.existsSync(migPath)) {
        log.item(`Migración ${migFile} encontrada`);
      } else {
        log.warn(`Migración ${migFile} NO encontrada`);
      }
    }

    log.header('FASE 7: RESUMEN FINAL');

    // Verificación final
    const finalCheck = await client.query(`
      SELECT 
        (SELECT COUNT(*) FROM information_schema.tables 
         WHERE table_schema = 'public' AND table_type = 'BASE TABLE') as tables,
        (SELECT COUNT(*) FROM information_schema.views 
         WHERE table_schema = 'public') as views,
        (SELECT EXISTS(SELECT 1 FROM information_schema.tables 
         WHERE table_schema = 'public' AND table_name = 'verification_codes')) as verification_codes_exists,
        (SELECT EXISTS(SELECT 1 FROM information_schema.tables 
         WHERE table_schema = 'public' AND table_name = 'dpa_providers')) as dpa_providers_exists,
        (SELECT EXISTS(SELECT 1 FROM information_schema.table_constraints
         WHERE constraint_name = 'verification_codes_device_id_fkey')) as fk_exists;
    `);

    const result = finalCheck.rows[0];

    log.success('Estado final de la BD:');
    log.item(`Tablas base: ${result.tables}`);
    log.item(`Vistas: ${result.views}`);
    log.item(`verification_codes existe: ${result.verification_codes_exists ? '✅' : '❌'}`);
    log.item(`dpa_providers existe: ${result.dpa_providers_exists ? '✅' : '❌'}`);
    log.item(`FK verification_codes_device_id_fkey existe: ${result.fk_exists ? '✅' : '❌'}`);

    if (result.verification_codes_exists && result.fk_exists) {
      log.success('\n🎉 Base de datos corregida exitosamente');
      return true;
    } else {
      log.warn('\n⚠️  Algunas tablas o constraints aún faltan');
      return false;
    }
  } catch (err) {
    log.error(`Error fatal: ${err.message}`);
    console.error(err);
    return false;
  } finally {
    await client.end();
  }
}

// Ejecutar
fixDatabase()
  .then((success) => {
    process.exit(success ? 0 : 1);
  })
  .catch((err) => {
    log.error(`Error: ${err.message}`);
    process.exit(1);
  });
