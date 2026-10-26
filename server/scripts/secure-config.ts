/**
 * Configuración segura para scripts de Supabase
 * Todas las credenciales DEBEN venir de variables de entorno
 */

import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync } from 'fs';

// Cargar variables de entorno desde el archivo correcto
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Primero intentar cargar con dotenv estándar
dotenv.config({ path: join(__dirname, '../../.env.local') });

// Si la clave parece truncada, leer directamente del archivo
let supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseServiceKey || supabaseServiceKey.length < 100) {
  try {
    const envContent = readFileSync(join(__dirname, '../../.env.local'), 'utf-8');
    const match = envContent.match(/SUPABASE_SERVICE_ROLE_KEY="([^"]+)"/);
    if (match && match[1]) {
      supabaseServiceKey = match[1];
      process.env.SUPABASE_SERVICE_ROLE_KEY = supabaseServiceKey;
    }
  } catch (error) {
    console.warn('[Secure Config] Could not read .env.local directly:', error);
  }
}

interface SecureConfig {
  supabaseUrl: string;
  supabaseKey: string;
}

function isAllowedSupabaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname.endsWith('.supabase.co')) {
      return true;
    }

    const isProductionRuntime =
      process.env.NODE_ENV === 'production' || Boolean(process.env.RAILWAY_ENVIRONMENT);
    return (
      !isProductionRuntime &&
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

export function getSecureSupabaseConfig(): SecureConfig {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  console.log('[Secure Config] SUPABASE_URL:', supabaseUrl ? 'SET' : 'NOT SET');
  console.log(
    '[Secure Config] SUPABASE_SERVICE_ROLE_KEY:',
    supabaseKey ? `SET (${supabaseKey.length} chars)` : 'NOT SET'
  );

  // SECURITY: NO fallbacks en producción
  if (!supabaseUrl) {
    console.error('❌ SUPABASE_URL environment variable is required');
    console.error(
      '💡 Establecer con: railway variables set SUPABASE_URL=https://your-project.supabase.co'
    );
    process.exit(1);
  }

  if (!supabaseKey) {
    console.error('❌ SUPABASE_SERVICE_ROLE_KEY environment variable is required');
    console.error(
      '💡 Establecer con: railway variables set SUPABASE_SERVICE_ROLE_KEY=your_service_role_key'
    );
    process.exit(1);
  }

  if (!isAllowedSupabaseUrl(supabaseUrl)) {
    console.error('❌ Invalid SUPABASE_URL format');
    process.exit(1);
  }

  // Reducir validación de longitud para claves JWT (que son más cortas que 100 caracteres)
  if (supabaseKey.length < 50) {
    console.error('❌ SUPABASE_SERVICE_ROLE_KEY appears to be invalid (too short)');
    process.exit(1);
  }

  return {
    supabaseUrl,
    supabaseKey,
  };
}

export function validateEnvironment(): void {
  const requiredVars = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];

  const missing = requiredVars.filter((varName) => !process.env[varName]);

  if (missing.length > 0) {
    console.error('❌ Missing required environment variables:');
    missing.forEach((varName) => {
      console.error(`   - ${varName}`);
    });
    console.error('\n💡 Set them with:');
    console.error('   railway variables set VARIABLE_NAME=value');
    process.exit(1);
  }

  console.log('✅ All required environment variables are present');
}
