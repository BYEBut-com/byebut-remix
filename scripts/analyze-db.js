#!/usr/bin/env node
// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Script de análisis profundo de la base de datos ByeBut
 * Valida: tablas, vistas, FKs, RLS, triggers, funciones, migraciones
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

async function analyzeDatabase() {
  try {
    log.header('Conectando a la BD');
    await client.connect();
    log.success('Conectado a bcnlkieshcjseyyqnrwx');

    // 1. Verificar tablas canónicas
    log.header('1. TABLAS CANÓNICAS');
    const tables = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);

    if (tables.rows.length === 0) {
      log.warn('No hay tablas base encontradas');
    } else {
      log.success(`Total de tablas: ${tables.rows.length}`);
      tables.rows.forEach((row) => log.item(row.table_name));
    }

    // 2. Verificar vistas
    log.header('2. VISTAS');
    const views = await client.query(`
      SELECT table_name 
      FROM information_schema.views 
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);

    if (views.rows.length === 0) {
      log.warn('No hay vistas encontradas');
    } else {
      log.success(`Total de vistas: ${views.rows.length}`);
      views.rows.forEach((row) => log.item(row.table_name));
    }

    // 3. Verificar devices_unified
    log.header('3. TABLA CANÓNICA: devices_unified');
    const devicesUnified = await client.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'devices_unified'
      );
    `);

    if (devicesUnified.rows[0].exists) {
      log.success('devices_unified existe');

      // Contar registros
      const count = await client.query('SELECT COUNT(*) as count FROM devices_unified');
      log.item(`Registros: ${count.rows[0].count}`);

      // Columnas
      const cols = await client.query(`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'devices_unified'
        ORDER BY ordinal_position;
      `);
      log.item(`Columnas: ${cols.rows.length}`);
      cols.rows.forEach((col) => log.item(`  - ${col.column_name}: ${col.data_type}`));
    } else {
      log.error('devices_unified NO EXISTE - CRÍTICO');
    }

    // 4. Verificar verification_codes
    log.header('4. TABLA: verification_codes');
    const verCodesExists = await client.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'verification_codes'
      );
    `);

    if (verCodesExists.rows[0].exists) {
      log.success('verification_codes existe');

      const count = await client.query('SELECT COUNT(*) as count FROM verification_codes');
      log.item(`Registros: ${count.rows[0].count}`);

      // Verificar FK
      const fks = await client.query(`
        SELECT constraint_name, column_name, referenced_table_name, referenced_column_name
        FROM information_schema.key_column_usage
        WHERE table_schema = 'public' 
        AND table_name = 'verification_codes'
        AND referenced_table_name IS NOT NULL;
      `);

      if (fks.rows.length > 0) {
        log.item('Foreign Keys:');
        fks.rows.forEach((fk) => {
          log.item(
            `  - ${fk.constraint_name}: ${fk.column_name} -> ${fk.referenced_table_name}(${fk.referenced_column_name})`
          );
        });
      } else {
        log.warn('  Sin Foreign Keys encontradas');
      }
    } else {
      log.error('verification_codes NO EXISTE - CRÍTICO');
    }

    // 5. Verificar dpa_providers
    log.header('5. TABLA: dpa_providers');
    const dpaExists = await client.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'dpa_providers'
      );
    `);

    if (dpaExists.rows[0].exists) {
      log.success('dpa_providers existe');
      const count = await client.query('SELECT COUNT(*) as count FROM dpa_providers');
      log.item(`Registros: ${count.rows[0].count}`);
    } else {
      log.warn('dpa_providers no existe');
    }

    // 6. Verificar triggers
    log.header('6. TRIGGERS');
    const triggers = await client.query(`
      SELECT trigger_name, table_name, event_object_sql_statement
      FROM information_schema.triggers
      WHERE trigger_schema = 'public'
      ORDER BY table_name, trigger_name;
    `);

    if (triggers.rows.length === 0) {
      log.warn('No hay triggers encontrados');
    } else {
      log.success(`Total de triggers: ${triggers.rows.length}`);
      triggers.rows.forEach((trig) => {
        log.item(`${trig.table_name}.${trig.trigger_name} (${trig.event_object_sql_statement})`);
      });
    }

    // 7. Verificar funciones
    log.header('7. FUNCIONES');
    const functions = await client.query(`
      SELECT routine_name, routine_type
      FROM information_schema.routines
      WHERE routine_schema = 'public'
      ORDER BY routine_name;
    `);

    if (functions.rows.length === 0) {
      log.warn('No hay funciones encontradas');
    } else {
      log.success(`Total de funciones: ${functions.rows.length}`);
      const truncated = functions.rows.slice(0, 10);
      truncated.forEach((func) => {
        log.item(`${func.routine_name} (${func.routine_type})`);
      });
      if (functions.rows.length > 10) {
        log.item(`... y ${functions.rows.length - 10} más`);
      }
    }

    // 8. Verificar RLS
    log.header('8. ROW LEVEL SECURITY (RLS)');
    const rls = await client.query(`
      SELECT schemaname, tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public'
      AND rowsecurity = true
      ORDER BY tablename;
    `);

    if (rls.rows.length === 0) {
      log.warn('No hay tablas con RLS habilitado');
    } else {
      log.success(`Tablas con RLS: ${rls.rows.length}`);
      rls.rows.forEach((row) => log.item(row.tablename));
    }

    // 9. Verificar índices
    log.header('9. ÍNDICES');
    const indexes = await client.query(`
      SELECT tablename, indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
      ORDER BY tablename, indexname;
    `);

    log.success(`Total de índices: ${indexes.rows.length}`);
    const indexesByTable = {};
    indexes.rows.forEach((idx) => {
      if (!indexesByTable[idx.tablename]) indexesByTable[idx.tablename] = [];
      indexesByTable[idx.tablename].push(idx.indexname);
    });

    Object.entries(indexesByTable)
      .slice(0, 5)
      .forEach(([table, inds]) => {
        log.item(`${table}: ${inds.length} índices`);
      });

    // 10. Verificar constraints
    log.header('10. CONSTRAINTS');
    const constraints = await client.query(`
      SELECT 
        table_name,
        constraint_name,
        constraint_type
      FROM information_schema.table_constraints
      WHERE table_schema = 'public'
      AND constraint_type IN ('FOREIGN KEY', 'UNIQUE', 'PRIMARY KEY')
      ORDER BY table_name, constraint_type;
    `);

    log.success(`Total de constraints: ${constraints.rows.length}`);

    // Agrupar por tipo
    const byType = {};
    constraints.rows.forEach((c) => {
      if (!byType[c.constraint_type]) byType[c.constraint_type] = 0;
      byType[c.constraint_type]++;
    });

    Object.entries(byType).forEach(([type, count]) => {
      log.item(`${type}: ${count}`);
    });

    // 11. ANÁLISIS DE MIGRACIONES APLICADAS
    log.header('11. MIGRACIONES APLICADAS');
    const migrations = await client
      .query(
        `
      SELECT name, executed_at 
      FROM _prisma_migrations 
      ORDER BY executed_at DESC 
      LIMIT 20;
    `
      )
      .catch(() => ({ rows: [] }));

    if (migrations.rows.length === 0) {
      log.warn('No se encontró tabla _prisma_migrations');

      // Buscar table de migraciones de Supabase
      const supabaseMigs = await client.query(`
        SELECT 
          schemaname, 
          tablename 
        FROM pg_tables 
        WHERE tablename LIKE '%migration%'
        AND schemaname = 'public';
      `);

      if (supabaseMigs.rows.length > 0) {
        log.info('Tabla de migraciones de Supabase encontrada');
        supabaseMigs.rows.forEach((m) => {
          log.item(`${m.schemaname}.${m.tablename}`);
        });
      }
    } else {
      log.success(`Últimas ${migrations.rows.length} migraciones aplicadas:`);
      migrations.rows.forEach((m) => {
        log.item(`${m.name} (${m.executed_at})`);
      });
    }

    // 12. VERIFICACIÓN DE INTEGRIDAD
    log.header('12. VERIFICACIÓN DE INTEGRIDAD');

    // Verificar que devices_unified existe y tiene columnas requeridas
    const requiredColumns = ['id', 'device_id', 'user_id', 'device_type', 'storage_mode'];
    const devicesCols = await client.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_schema = 'public' AND table_name = 'devices_unified'
    `);

    const colNames = devicesCols.rows.map((c) => c.column_name);
    const missingCols = requiredColumns.filter((c) => !colNames.includes(c));

    if (missingCols.length === 0) {
      log.success('Todas las columnas requeridas en devices_unified');
    } else {
      log.error(`Columnas faltantes en devices_unified: ${missingCols.join(', ')}`);
    }

    // 13. RESUMEN FINAL
    log.header('13. RESUMEN Y RECOMENDACIONES');

    const summary = {
      tablas: tables.rows.length,
      vistas: views.rows.length,
      triggers: triggers.rows.length,
      funciones: functions.rows.length,
      tablasRLS: rls.rows.length,
      indices: indexes.rows.length,
      constraints: constraints.rows.length,
    };

    log.success('Estado general de la BD:');
    Object.entries(summary).forEach(([key, value]) => {
      log.item(`${key}: ${value}`);
    });

    // Recomendaciones
    log.info('Recomendaciones:');

    if (!devicesUnified.rows[0].exists) {
      log.error('  1. Crear tabla devices_unified - CRÍTICO');
    } else {
      log.success('  ✓ devices_unified existe');
    }

    if (verCodesExists.rows[0].exists) {
      log.success('  ✓ verification_codes existe');
    } else {
      log.error('  1. Crear tabla verification_codes');
    }

    if (missingCols.length > 0) {
      log.error(`  2. Agregar columnas faltantes: ${missingCols.join(', ')}`);
    }
  } catch (err) {
    log.error(`Error durante análisis: ${err.message}`);
    console.error(err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

// Ejecutar
analyzeDatabase()
  .then(() => {
    log.header('Análisis completado');
    process.exit(0);
  })
  .catch((err) => {
    log.error(`Error fatal: ${err.message}`);
    process.exit(1);
  });
