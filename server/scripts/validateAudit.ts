/**
 * ByeBut - Validar Estado de Auditoría
 * Este script verifica qué cambios se han aplicado
 */

import { config } from 'dotenv';
import pg from 'pg';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const { Pool } = pg;

// Cargar variables de entorno
config({ path: join(dirname(fileURLToPath(import.meta.url)), '../../.env') });

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error('❌ ERROR: DATABASE_URL environment variable is required');
  process.exit(1);
}

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false }
});

async function validateAudit() {
  console.log('🔍 VALIDANDO ESTADO DE AUDITORÍA\n');
  
  const client = await pool.connect();
  
  try {
    // 1. Verificar FKs creadas
    console.log('📊 Foreign Keys:');
    const fkResult = await client.query(`
      SELECT COUNT(*) as count
      FROM pg_constraint
      WHERE contype = 'f' AND connamespace = 'public'::regnamespace
    `);
    console.log(`   Total: ${fkResult.rows[0].count} (esperado: ~85+)`);
    
    // 2. Verificar índices creados
    console.log('\n📊 Índices:');
    const indexResult = await client.query(`
      SELECT COUNT(*) as count
      FROM pg_indexes 
      WHERE schemaname = 'public' AND indexname LIKE 'idx_%'
    `);
    console.log(`   Total: ${indexResult.rows[0].count} (esperado: ~27+)`);
    
    // 3. Verificar data retention config
    console.log('\n📊 Data Retention Configs:');
    const retentionResult = await client.query('SELECT COUNT(*) as count FROM data_retention_config');
    console.log(`   Total: ${retentionResult.rows[0].count} (esperado: ~5)`);
    
    // 4. Verificar encryption keys
    console.log('\n📊 Encryption Keys:');
    const encryptionResult = await client.query('SELECT COUNT(*) as count FROM encryption_keys');
    console.log(`   Total: ${encryptionResult.rows[0].count} (esperado: 1)`);
    
    // 5. Verificar RLS security decisions
    console.log('\n📊 RLS Security Decisions:');
    const rlsResult = await client.query('SELECT COUNT(*) as count FROM rls_security_decisions');
    console.log(`   Total: ${rlsResult.rows[0].count} (esperado: 1)`);
    
    // 6. Listar FKs existentes
    console.log('\n📋 Foreign Keys Existentes:');
    const fkList = await client.query(`
      SELECT 
        tc.constraint_name,
        tc.table_name,
        kcu.column_name,
        ccu.table_name AS foreign_table_name
      FROM information_schema.table_constraints AS tc
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
      WHERE tc.constraint_type = 'FOREIGN KEY' 
        AND tc.table_schema = 'public'
      ORDER BY tc.table_name, tc.constraint_name
      LIMIT 20
    `);
    fkList.rows.forEach(row => {
      console.log(`   ${row.table_name}.${row.column_name} → ${row.foreign_table_name}`);
    });
    
    // 7. Listar índices existentes
    console.log('\n📋 Índices Existentes:');
    const indexList = await client.query(`
      SELECT indexname, tablename
      FROM pg_indexes 
      WHERE schemaname = 'public' AND indexname LIKE 'idx_%'
      ORDER BY indexname
      LIMIT 20
    `);
    indexList.rows.forEach(row => {
      console.log(`   ${row.indexname} on ${row.tablename}`);
    });
    
  } catch (error) {
    console.error('❌ Error validando:', error);
  } finally {
    client.release();
    await pool.end();
  }
}

validateAudit();
