/**
 * ByeBut - Ejecutar Scripts de Auditoría en Supabase
 * Este script ejecuta los scripts SQL de auditoría en la base de datos de Supabase
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';

// Cargar variables de entorno desde .env
config({ path: join(dirname(fileURLToPath(import.meta.url)), '../../.env') });

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// SECURITY: All credentials from environment variables (Railway secrets)
const supabaseUrl = process.env.SUPABASE_URL || 'https://mkshoaosrtjhsxvwskxe.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseKey) {
  console.error('❌ ERROR: SUPABASE_SERVICE_ROLE_KEY environment variable is required');
  console.error('❌ Por favor, configura esta variable de entorno en Railway o en tu terminal');
  console.error('💡 Puedes obtenerla desde: https://app.supabase.com → Settings → API → service_role');
  process.exit(1);
}

const supabaseKeyFinal = supabaseKey; // TypeScript non-null assertion

console.log('✅ Credenciales cargadas correctamente');
console.log('🔗 Supabase URL:', supabaseUrl);

// Crear cliente de Supabase con service role key
const supabase = createClient(supabaseUrl, supabaseKeyFinal);

async function executeSQLScript(scriptPath: string, phaseName: string) {
  console.log(`\n🚀 Ejecutando ${phaseName}...`);
  console.log(`📄 Archivo: ${scriptPath}`);
  
  try {
    const sqlContent = readFileSync(scriptPath, 'utf-8');
    console.log('✅ SQL cargado correctamente');
    
    // Dividir el SQL en statements individuales (por ;)
    const statements = sqlContent
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--') && !s.startsWith('\\'));
    
    console.log(`📊 Total de statements a ejecutar: ${statements.length}`);
    
    let successCount = 0;
    let errorCount = 0;
    
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      if (!statement || statement.startsWith('--') || statement.startsWith('\\echo')) {
        continue;
      }
      
      try {
        console.log(`  ⚙️ Ejecutando statement ${i + 1}/${statements.length}...`);
        
        // Usar el endpoint RPC para ejecutar SQL
        const { data, error } = await supabase.rpc('exec_sql', { 
          sql: statement 
        });
        
        if (error) {
          console.error(`  ❌ Error en statement ${i + 1}:`, error.message);
          errorCount++;
          // Continuar con el siguiente statement
        } else {
          console.log(`  ✅ Statement ${i + 1} ejecutado correctamente`);
          successCount++;
        }
      } catch (stmtError) {
        console.error(`  ❌ Error ejecutando statement ${i + 1}:`, stmtError);
        errorCount++;
      }
    }
    
    console.log(`\n📊 Resumen de ${phaseName}:`);
    console.log(`  ✅ Exitosos: ${successCount}`);
    console.log(`  ❌ Errores: ${errorCount}`);
    
    if (errorCount > 0) {
      console.warn(`⚠️ ${phaseName} completado con ${errorCount} errores`);
      return false;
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
  console.log('🔗 URL Supabase:', supabaseUrl);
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

// Ejecutar fases individualmente si se pasa un argumento
const phaseArg = process.argv[2];

if (phaseArg) {
  const phaseMap: Record<string, string> = {
    '2': 'PHASE2_users_consolidation.sql',
    '3': 'PHASE3_foreign_keys.sql',
    '4': 'PHASE4_timestamps_standardization.sql',
    '5': 'PHASE5_critical_indexes.sql',
    '6': 'PHASE6_RLS_audit_hardening.sql',
    '7': 'PHASE7_data_retention_policies.sql',
    '8': 'PHASE8_encrypt_sensitive_jsonb.sql'
  };
  
  const scriptFile = phaseMap[phaseArg];
  if (!scriptFile) {
    console.error('❌ Fase inválida. Usa: 2, 3, 4, 5, 6, 7, 8');
    console.error('💡 O no pases argumentos para ejecutar el script master completo');
    process.exit(1);
  }
  
  const projectRoot = join(__dirname, '../..');
  const scriptPath = join(projectRoot, 'supabase', scriptFile);
  executeSQLScript(scriptPath, `FASE ${phaseArg}`)
    .then(success => process.exit(success ? 0 : 1))
    .catch(() => process.exit(1));
} else {
  executeMasterScript()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}
