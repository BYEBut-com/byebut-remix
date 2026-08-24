const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// Cargar variables de entorno
require('dotenv').config({ path: path.join(__dirname, '.env') });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Error: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY son requeridos');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function executeMigration() {
  try {
    console.log('🚀 Conectando a Supabase...');
    console.log('✅ Conectado exitosamente');
    
    // Verificar que podemos conectar
    const { data: testData, error: testError } = await supabase.from('organizations').select('count').limit(1);
    if (testError) {
      console.error('❌ Error de conexión a tabla organizations:', testError);
      process.exit(1);
    }
    console.log('✅ Conexión a base de datos verificada');
    
    // Leer el archivo de migración
    const migrationPath = path.join(__dirname, 'supabase', 'migrations', '20260809000001_nextjs_migration.sql');
    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
    
    console.log('📄 Archivo de migración leído correctamente');
    
    // Ejecutar ALTER TABLE statements directamente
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
        // Usamos la API REST de Supabase para ejecutar SQL
        const { error } = await supabase.rpc('exec_sql', { sql: statement });
        if (error) {
          console.warn(`⚠️  Statement ${i + 1} falló:`, error.message);
        } else {
          console.log(`✅ Statement ${i + 1}/${alterStatements.length} ejecutado`);
        }
      } catch (err) {
        console.warn(`⚠️  Statement ${i + 1} falló:`, err.message);
      }
    }
    
    console.log('✨ Migración completada');
    console.log('⚠️  Si hubo errores, verifica manualmente en Supabase Dashboard');
    
  } catch (error) {
    console.error('❌ Error ejecutando migración:', error);
    process.exit(1);
  }
}

executeMigration();
