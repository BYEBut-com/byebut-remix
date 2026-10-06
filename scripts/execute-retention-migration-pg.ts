// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Script para ejecutar migración de retención de datos usando PostgreSQL directo
 */

import { Pool } from 'pg';
import { readFileSync } from 'fs';
import dotenv from 'dotenv';

// Cargar variables de entorno
dotenv.config();

const databaseUrl = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;

if (!databaseUrl) {
  console.error('❌ Missing DATABASE_URL or SUPABASE_DB_URL');
  process.exit(1);
}

// Agregar configuración SSL para Supabase
const connectionStringWithSSL = databaseUrl.includes('sslmode') 
  ? databaseUrl 
  : `${databaseUrl}?sslmode=require`;

async function executeMigration() {
  const pool = new Pool({ 
    connectionString: connectionStringWithSSL,
    ssl: {
      rejectUnauthorized: false // Para Supabase
    }
  });
  
  try {
    console.log('🚀 Ejecutando migración de retención de datos GDPR/LGPD...');
    
    // Leer el archivo SQL
    const sqlContent = readFileSync('./supabase/migrations/20260921000001_enhanced_data_retention_gdpr.sql', 'utf-8');
    
    // Ejecutar el SQL
    const client = await pool.connect();
    try {
      await client.query(sqlContent);
      console.log('✅ Migración ejecutada exitosamente');
      
      // Probar las funciones
      console.log('🧪 Probando funciones de retención...');
      
      const reportResult = await client.query('SELECT * FROM generate_retention_compliance_report()');
      console.log('📋 Reporte de compliance:');
      console.table(reportResult.rows);
      
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('❌ Error en ejecución:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

executeMigration();