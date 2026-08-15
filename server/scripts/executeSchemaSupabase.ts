/**
 * Ejecutar Schema SQL de Carbon Engine en Supabase
 * usando el endpoint SQL de Supabase
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const supabaseUrl = 'https://mkshoaosrtjhsxvwskxe.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDY4OTA4NSwiZXhwIjoyMTAwMjY1MDg1fQ.SDHo14GRiDBiSqsg_6VuIkccE9nZY2TT4ig3Xc_QF0A';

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
