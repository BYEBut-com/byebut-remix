/**
 * ByeBut - Ejecutar Scripts de Auditoría en Supabase usando DATABASE_URL
 * Este script usa psql para ejecutar scripts SQL directamente
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { config } from 'dotenv';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

// Cargar variables de entorno desde .env
config({ path: join(dirname(fileURLToPath(import.meta.url)), '../../.env') });

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Usar DATABASE_URL para conexión directa
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error('❌ ERROR: DATABASE_URL environment variable is required');
  process.exit(1);
}

console.log('✅ DATABASE_URL cargada correctamente');

async function executeSQLScript(scriptPath: string, phaseName: string) {
  console.log(`\n🚀 Ejecutando ${phaseName}...`);
  console.log(`📄 Archivo: ${scriptPath}`);
  
  try {
    const sqlContent = readFileSync(scriptPath, 'utf-8');
    console.log('✅ SQL cargado correctamente');
    
    // Ejecutar usando psql
    const command = `psql "${databaseUrl}" -f "${scriptPath}"`;
    
    console.log('⚙️ Ejecutando comando psql...');
    const { stdout, stderr } = await execAsync(command);
    
    console.log('📊 Salida de psql:');
    console.log(stdout);
    
    if (stderr && !stderr.includes('NOTICE')) {
      console.warn('⚠️ Advertencias:', stderr);
    }
    
    console.log(`✅ ${phaseName} ejecutado exitosamente`);
    return true;
    
  } catch (error) {
    console.error(`❌ Error ejecutando ${phaseName}:`, error);
    return false;
  }
}

async function executeMasterScript() {
  console.log('🎬 INICIANDO EJECUCIÓN DE AUDITORÍA COMPLETA');
  console.log('📅 Proyecto: ByeBut Remix');
  console.log('⏱️ Tiempo estimado: ~1 hora\n');
  
  const projectRoot = join(__dirname, '../..');
  const masterScriptPath = join(projectRoot, 'supabase', 'MASTER_EXECUTION_SCRIPT.sql');
  
  try {
    const success = await executeSQLScript(masterScriptPath, 'MASTER EXECUTION SCRIPT (Fases 2-8)');
    
    if (success) {
      console.log('\n🎉 ¡AUDITORÍA COMPLETADA EXITOSAMENTE!');
      console.log('✅ Todas las fases (2-8) han sido ejecutadas');
      console.log('📊 Por favor, verifica los cambios con las queries de validación');
      console.log('🔍 Verifica: AUDIT_PHASE9_FINAL_REPORT.md → VALIDATION QUERIES');
    } else {
      console.log('\n❌ La auditoría no se completó correctamente');
      console.log('💡 Por favor, revisa los errores arriba y corrige antes de continuar');
      process.exit(1);
    }
    
  } catch (error) {
    console.error('❌ Error crítico:', error);
    process.exit(1);
  }
}

// Ejecutar
executeMasterScript()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
