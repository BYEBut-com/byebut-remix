/**
 * ByeBut - Ejecutar SQL usando el endpoint SQL de Supabase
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

async function executeSQL() {
  console.log('🌍 Ejecutando SQL en Supabase...');
  
  try {
    const schemaPath = join(__dirname, '../../migrations/carbon_engine_schema.sql');
    const schemaSQL = readFileSync(schemaPath, 'utf-8');
    
    console.log('📄 SQL cargado');
    
    // Usar el endpoint SQL de Supabase
    const response = await fetch(`${supabaseUrl}/sql`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`,
      },
      body: JSON.stringify({ query: schemaSQL })
    });
    
    if (!response.ok) {
      const error = await response.text();
      console.error('❌ Error:', response.status, error);
      return;
    }
    
    const result = await response.json();
    console.log('✅ Ejecución exitosa');
    console.log('📊 Resultado:', result);
    
  } catch (error) {
    console.error('❌ Error:', error);
  }
}

executeSQL()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
