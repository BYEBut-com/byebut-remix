/**
 * Configuración segura para scripts de Supabase
 * Todas las credenciales DEBEN venir de variables de entorno
 */

interface SecureConfig {
  supabaseUrl: string;
  supabaseKey: string;
}

export function getSecureSupabaseConfig(): SecureConfig {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  // SECURITY: NO fallbacks en producción
  if (!supabaseUrl) {
    console.error('❌ SUPABASE_URL environment variable is required');
    console.error('💡 Establecer con: railway variables set SUPABASE_URL=https://your-project.supabase.co');
    process.exit(1);
  }

  if (!supabaseKey) {
    console.error('❌ SUPABASE_SERVICE_ROLE_KEY environment variable is required');
    console.error('💡 Establecer con: railway variables set SUPABASE_SERVICE_ROLE_KEY=your_service_role_key');
    process.exit(1);
  }

  // Validar formato básico
  if (!supabaseUrl.includes('supabase.co')) {
    console.error('❌ Invalid SUPABASE_URL format');
    process.exit(1);
  }

  if (supabaseKey.length < 100) {
    console.error('❌ SUPABASE_SERVICE_ROLE_KEY appears to be invalid (too short)');
    process.exit(1);
  }

  return {
    supabaseUrl,
    supabaseKey
  };
}

export function validateEnvironment(): void {
  const requiredVars = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY'
  ];

  const missing = requiredVars.filter(varName => !process.env[varName]);
  
  if (missing.length > 0) {
    console.error('❌ Missing required environment variables:');
    missing.forEach(varName => {
      console.error(`   - ${varName}`);
    });
    console.error('\n💡 Set them with:');
    console.error('   railway variables set VARIABLE_NAME=value');
    process.exit(1);
  }

  console.log('✅ All required environment variables are present');
}