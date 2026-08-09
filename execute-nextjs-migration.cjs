const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

// Cargar variables de entorno
require('dotenv').config({ path: path.join(__dirname, '.env') });

// Usar DATABASE_URL directamente - tiene el formato correcto de Supabase
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('Error: DATABASE_URL es requerido en .env');
  process.exit(1);
}

async function executeMigration() {
  const client = new Client({
    connectionString: DATABASE_URL,
    ssl: {
      rejectUnauthorized: false
    }
  });

  try {
    console.log('🚀 Conectando a PostgreSQL...');
    await client.connect();
    console.log('✅ Conectado exitosamente');
    
    // Verificar que la tabla organizations existe
    const { rows: orgCheck } = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'organizations'
      );
    `);
    
    if (!orgCheck[0].exists) {
      console.error('❌ La tabla organizations no existe en la base de datos');
      process.exit(1);
    }
    console.log('✅ Tabla organizations verificada');
    
    // Ejecutar ALTER TABLE statements
    const alterStatements = [
      'ALTER TABLE organizations ADD COLUMN IF NOT EXISTS industry VARCHAR(100)',
      'ALTER TABLE organizations ADD COLUMN IF NOT EXISTS size INTEGER DEFAULT 1',
      'ALTER TABLE organizations ADD COLUMN IF NOT EXISTS timezone VARCHAR(50) DEFAULT \'America/Montevideo\'',
      'ALTER TABLE organizations ADD COLUMN IF NOT EXISTS total_members INTEGER DEFAULT 0',
      'ALTER TABLE organizations ADD COLUMN IF NOT EXISTS active_users_30d INTEGER DEFAULT 0'
    ];
    
    console.log(`📊 ${alterStatements.length} ALTER statements a ejecutar`);
    
    for (let i = 0; i < alterStatements.length; i++) {
      const statement = alterStatements[i];
      try {
        await client.query(statement);
        console.log(`✅ Statement ${i + 1}/${alterStatements.length} ejecutado`);
      } catch (err) {
        if (err.message.includes('already exists') || err.message.includes('duplicate column')) {
          console.log(`⚠️  Statement ${i + 1}/${alterStatements.length} ya existe (OK)`);
        } else {
          console.warn(`⚠️  Statement ${i + 1}/${alterStatements.length} falló:`, err.message);
        }
      }
    }
    
    // Crear índices
    const indexStatements = [
      'CREATE INDEX IF NOT EXISTS idx_organizations_industry ON organizations(industry)',
      'CREATE INDEX IF NOT EXISTS idx_organizations_size ON organizations(size)',
      'CREATE INDEX IF NOT EXISTS idx_organizations_timezone ON organizations(timezone)'
    ];
    
    console.log(`📊 ${indexStatements.length} índices a crear`);
    
    for (let i = 0; i < indexStatements.length; i++) {
      const statement = indexStatements[i];
      try {
        await client.query(statement);
        console.log(`✅ Índice ${i + 1}/${indexStatements.length} creado`);
      } catch (err) {
        console.warn(`⚠️  Índice ${i + 1}/${indexStatements.length} falló:`, err.message);
      }
    }
    
    console.log('✨ Migración completada exitosamente');
    
  } catch (error) {
    console.error('❌ Error ejecutando migración:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

executeMigration();
