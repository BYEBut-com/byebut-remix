import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from project root
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAccessToken = process.env.SUPABASE_ACCESS_TOKEN;

if (!supabaseUrl || !supabaseAccessToken) {
  console.error('Missing required environment variables: SUPABASE_URL, SUPABASE_ACCESS_TOKEN');
  process.exit(1);
}

async function main() {
  console.log('🚀 Migraciones de Organizaciones - Multi-tenant Enterprise (via Supabase Management API)\n');
  
  const projectRef = supabaseUrl.replace('https://', '').replace('.supabase.co', '');
  const managementUrl = `https://api.supabase.com/v1/projects/${projectRef}/database/query`;

  const migrations = [
    '057_create_carbon_purchases_table.sql',
  ];

  let successCount = 0;
  let failCount = 0;

  for (const migration of migrations) {
    const filePath = path.join(__dirname, migration);
    const sql = fs.readFileSync(filePath, 'utf8');
    console.log(`Ejecutando ${migration}...`);
    
    try {
      const response = await fetch(managementUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${supabaseAccessToken}`,
        },
        body: JSON.stringify({ query: sql }),
      });

      const data = await response.json();
      
      if (!response.ok) {
        console.error(`❌ ERROR en ${migration}:`, data);
        failCount++;
      } else {
        console.log(`✅ OK: ${migration}`);
        if (data && data.length > 0) {
          console.log('Resultado:', JSON.stringify(data, null, 2));
        }
        successCount++;
      }
    } catch (error) {
      console.error(`❌ ERROR en ${migration}:`, error.message);
      failCount++;
    }
  }

  console.log('\n=== RESUMEN ===');
  console.log(`✅ Exitosas: ${successCount}`);
  console.log(`❌ Fallidas: ${failCount}`);
  console.log('=== PROCESO COMPLETADO ===');
}

main().catch(err => {
  console.error('FATAL:', err.message);
  process.exit(1);
});
