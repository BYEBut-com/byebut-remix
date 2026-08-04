/**
 * Script para ejecutar migraciones de PostgreSQL directamente
 * Uso: node run-migration.cjs <ruta-del-archivo-sql>
 */

const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const DATABASE_URL = 'postgresql://postgres:r_g8QxQ.7V4E2cD@db.mkshoaosrtjhsxvwskxe.supabase.co:5432/postgres';

async function runMigration(sqlFilePath) {
  const client = new Client({
    connectionString: DATABASE_URL,
  });

  try {
    console.log('Conectando a la base de datos...');
    await client.connect();
    console.log('Conexión exitosa.');

    // Listar tablas existentes primero
    const tables = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);
    
    console.log('\n📋 Tablas existentes en la base de datos:');
    tables.rows.forEach(row => {
      console.log(`  - ${row.table_name}`);
    });
    console.log('');
    
    // Verificar estructura de la tabla 'devices'
    const devicesColumns = await client.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'devices' 
      ORDER BY ordinal_position;
    `);
    
    console.log('\n📋 Estructura de la tabla "devices":');
    devicesColumns.rows.forEach(col => {
      console.log(`  - ${col.column_name}: ${col.data_type}`);
    });
    
    // Verificar estructura de la tabla 'children'
    const childrenColumns = await client.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'children' 
      ORDER BY ordinal_position;
    `);
    
    console.log('\n📋 Estructura de la tabla "children":');
    childrenColumns.rows.forEach(col => {
      console.log(`  - ${col.column_name}: ${col.data_type}`);
    });
    console.log('');

    // Leer el archivo SQL
    const absolutePath = path.resolve(sqlFilePath);
    console.log(`Leyendo archivo: ${absolutePath}`);
    
    const sql = fs.readFileSync(absolutePath, 'utf8');
    
    console.log('Ejecutando migración...');
    await client.query(sql);
    
    console.log('✅ Migración ejecutada exitosamente.');
    
    // Verificar que la tabla fue creada
    const checkTable = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'device_unlock_tokens'
      );
    `);
    
    if (checkTable.rows[0].exists) {
      console.log('✅ Tabla device_unlock_tokens verificada.');
    } else {
      console.log('⚠️  Advertencia: Tabla no encontrada después de la migración.');
    }
    
  } catch (error) {
    console.error('❌ Error ejecutando la migración:', error.message);
    process.exit(1);
  } finally {
    await client.end();
    console.log('Conexión cerrada.');
  }
}

// Obtener el argumento de línea de comandos
const sqlFile = process.argv[2] || 'migrations/058_device_unlock_tokens.sql';

runMigration(sqlFile);
