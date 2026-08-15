/**
 * ByeBut - Ejecutar SQL usando el endpoint SQL de Supabase
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const supabaseUrl = 'https://mkshoaosrtjhsxvwskxe.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDY4OTA4NSwiZXhwIjoyMTAwMjY1MDg1fQ.SDHo14GRiDBiSqsg_6VuIkccE9nZY2TT4ig3Xc_QF0A';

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
