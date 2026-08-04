import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from project root
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const BACKEND_URL = process.env.FRONTEND_URL?.replace('3000', '3001') || 'http://localhost:3001';

async function runMigration(fileName) {
  const filePath = path.join(__dirname, fileName);
  const sql = fs.readFileSync(filePath, 'utf8');
  console.log(`Ejecutando ${fileName}...`);
  
  try {
    const response = await fetch(`${BACKEND_URL}/api/migrations/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sql }),
    });

    const data = await response.json();
    
    if (!response.ok) {
      console.error(`❌ ERROR en ${fileName}:`, data);
      return false;
    }
    
    console.log(`✅ OK: ${fileName}`);
    return true;
  } catch (error) {
    console.error(`❌ ERROR en ${fileName}:`, error.message);
    console.error('Detalle:', error);
    return false;
  }
}

async function main() {
  console.log('🚀 Migraciones de Organizaciones - Multi-tenant Enterprise (via Backend API)\n');
  console.log(`Backend URL: ${BACKEND_URL}\n`);
  
  const migrations = [
    '029_organizations.sql',
    '030_organization_members.sql',
    '031_organization_metrics.sql',
    '032_esg_reports.sql',
    '033_organizations_rls.sql',
    '034_create_organization_function.sql',
  ];

  let successCount = 0;
  let failCount = 0;

  for (const migration of migrations) {
    const success = await runMigration(migration);
    if (success) {
      successCount++;
    } else {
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
