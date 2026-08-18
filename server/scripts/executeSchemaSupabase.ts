/**
 * Ejecutar Schema SQL de Carbon Engine en Supabase
 * usando el endpoint SQL de Supabase
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// SECURITY: All credentials from environment variables (Railway secrets)
// NEVER hardcode secrets in code
const supabaseUrl = process.env.SUPABASE_URL || 'https://mkshoaosrtjhsxvwskxe.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseKey) {
  throw new Error('SUPABASE_SERVICE_ROLE_KEY environment variable is required (set in Railway secrets)');
}

async function executeSchema() {
  console.log('🌍 Ejecutando Carbon Engine Schema en Supabase...');
  
  try {
    const schemaPath = join(__dirname, '../../migrations/carbon_engine_schema.sql');
    const schemaSQL = readFileSync(schemaPath, 'utf-8');
    
    console.log('📄 SQL cargado (', schemaSQL.length, ' caracteres)');
    
    // Dividir el SQL en statements individuales
    const statements = schemaSQL
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));
    
    console.log('📊 Ejecutando', statements.length, 'statements...');
    
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      console.log(`[${i + 1}/${statements.length}] Ejecutando statement...`);
      
      try {
        // Usar el endpoint SQL de Supabase
        const response = await fetch(`${supabaseUrl}/rest/v1/sql`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`,
          },
          body: JSON.stringify({ query: statement })
        });
        
        if (!response.ok) {
          const errorText = await response.text();
          console.warn(`⚠️  Advertencia en statement ${i + 1}:`, response.status, errorText);
        } else {
          console.log(`✅ Statement ${i + 1} ejecutado correctamente`);
        }
      } catch (err: any) {
        console.warn(`⚠️  Error en statement ${i + 1}:`, err.message);
      }
    }
    
    console.log('✅ Ejecución completada');
    
  } catch (error) {
    console.error('❌ Error:', error);
    throw error;
  }
}

executeSchema()
  .then(() => {
    console.log('🎉 Schema ejecutado exitosamente');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Error ejecutando schema:', error);
    process.exit(1);
  });
