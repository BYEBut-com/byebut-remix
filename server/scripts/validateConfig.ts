/**
 * Validación de Configuración del Sistema
 *
 * Este script valida que todas las configuraciones necesarias estén correctas
 * y proporciona recomendaciones para mejoras
 */

import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

// Cargar variables de entorno
dotenv.config();

interface ValidationResult {
  valid: boolean;
  category: string;
  message: string;
  recommendation?: string;
}

const results: ValidationResult[] = [];

function logResult(result: ValidationResult) {
  const icon = result.valid ? '✅' : '❌';
  console.log(`${icon} [${result.category}] ${result.message}`);
  if (result.recommendation) {
    console.log(`   💡 ${result.recommendation}`);
  }
  results.push(result);
}

function validateRequiredEnvVar(varName: string, category: string): ValidationResult {
  const value = process.env[varName];
  const isValid = value !== undefined && value !== '' && value !== 'your_' + varName.toLowerCase();

  if (!isValid) {
    return {
      valid: false,
      category,
      message: `${varName} is not configured`,
      recommendation: `Set ${varName} in your .env file`,
    };
  }

  return {
    valid: true,
    category,
    message: `${varName} is configured`,
  };
}

function validateOptionalEnvVar(varName: string, category: string): ValidationResult {
  const value = process.env[varName];
  const isConfigured =
    value !== undefined && value !== '' && value !== 'your_' + varName.toLowerCase();

  if (!isConfigured) {
    return {
      valid: true,
      category,
      message: `${varName} is not configured (optional)`,
      recommendation: `Consider setting ${varName} for full functionality`,
    };
  }

  return {
    valid: true,
    category,
    message: `${varName} is configured`,
  };
}

function validateFileExists(filePath: string, category: string): ValidationResult {
  const fullPath = path.join(process.cwd(), filePath);
  const exists = fs.existsSync(fullPath);

  if (!exists) {
    return {
      valid: false,
      category,
      message: `${filePath} does not exist`,
      recommendation: `Create ${filePath} or ensure the path is correct`,
    };
  }

  return {
    valid: true,
    category,
    message: `${filePath} exists`,
  };
}

function validateEnvFile(): ValidationResult {
  const envPath = path.join(process.cwd(), '.env');
  const envExamplePath = path.join(process.cwd(), '.env.example');

  const envExists = fs.existsSync(envPath);
  const envExampleExists = fs.existsSync(envExamplePath);

  if (!envExists) {
    return {
      valid: false,
      category: 'Environment',
      message: '.env file does not exist',
      recommendation: 'Copy .env.example to .env and configure your values',
    };
  }

  if (!envExampleExists) {
    return {
      valid: true,
      category: 'Environment',
      message: '.env exists but .env.example is missing',
      recommendation: 'Create .env.example for documentation purposes',
    };
  }

  return {
    valid: true,
    category: 'Environment',
    message: '.env and .env.example both exist',
  };
}

function validatePortConfiguration(): ValidationResult {
  const port = parseInt(process.env.PORT || '3002');
  const wsPort = parseInt(process.env.WS_PORT || '8082');

  if (port === wsPort) {
    return {
      valid: false,
      category: 'Network',
      message: 'PORT and WS_PORT are the same',
      recommendation: 'Use different ports for HTTP and WebSocket servers',
    };
  }

  if (port < 1 || port > 65535 || wsPort < 1 || wsPort > 65535) {
    return {
      valid: false,
      category: 'Network',
      message: 'Invalid port numbers',
      recommendation: 'Use ports between 1 and 65535',
    };
  }

  return {
    valid: true,
    category: 'Network',
    message: `PORT: ${port}, WS_PORT: ${wsPort} (valid)`,
  };
}

function validateDatabaseURL(): ValidationResult {
  const dbUrl = process.env.DATABASE_URL;

  if (!dbUrl) {
    return {
      valid: false,
      category: 'Database',
      message: 'DATABASE_URL is not configured',
      recommendation: 'Set DATABASE_URL in your .env file',
    };
  }

  try {
    const url = new URL(dbUrl);

    if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
      return {
        valid: false,
        category: 'Database',
        message: 'DATABASE_URL protocol is not postgresql',
        recommendation: 'Use postgresql:// protocol for DATABASE_URL',
      };
    }

    return {
      valid: true,
      category: 'Database',
      message: 'DATABASE_URL format is valid',
    };
  } catch {
    return {
      valid: false,
      category: 'Database',
      message: 'DATABASE_URL format is invalid',
      recommendation: 'Use format: postgresql://user:password@host:port/database',
    };
  }
}

function validateJWTSecret(): ValidationResult {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    return {
      valid: false,
      category: 'Security',
      message: 'JWT_SECRET is not configured',
      recommendation: 'Set a strong JWT_SECRET in your .env file',
    };
  }

  if (jwtSecret.length < 32) {
    return {
      valid: false,
      category: 'Security',
      message: 'JWT_SECRET is too weak (less than 32 characters)',
      recommendation: 'Use a stronger JWT_SECRET (at least 32 characters)',
    };
  }

  if (jwtSecret === 'your_jwt_secret_key' || jwtSecret === 'secret') {
    return {
      valid: false,
      category: 'Security',
      message: 'JWT_SECRET is using a default value',
      recommendation: 'Use a unique, strong JWT_SECRET',
    };
  }

  return {
    valid: true,
    category: 'Security',
    message: 'JWT_SECRET is properly configured',
  };
}

function main() {
  console.log('🔍 Configuration Validation');
  console.log('='.repeat(60));
  console.log('');

  // Environment File
  console.log('📄 Environment Files');
  logResult(validateEnvFile());
  console.log('');

  // Required Variables
  console.log('🔑 Required Variables');
  logResult(validateRequiredEnvVar('SUPABASE_URL', 'Supabase'));
  logResult(validateRequiredEnvVar('SUPABASE_ANON_KEY', 'Supabase'));
  logResult(validateRequiredEnvVar('JWT_SECRET', 'Security'));
  console.log('');

  // Database Configuration
  console.log('💾 Database Configuration');
  logResult(validateDatabaseURL());
  logResult(validatePortConfiguration());
  console.log('');

  // Optional Variables
  console.log('📋 Optional Variables');
  logResult(validateOptionalEnvVar('SENDGRID_API_KEY', 'Email'));
  logResult(validateOptionalEnvVar('GOOGLE_CLIENT_ID', 'OAuth'));
  logResult(validateOptionalEnvVar('MERCADO_PAGO_ACCESS_TOKEN', 'Payments'));
  console.log('');

  // Migration Files
  console.log('📁 Migration Files');
  logResult(
    validateFileExists(
      'supabase/_archive/legacy_root_migrations/create_dunning_states_table.sql',
      'Migrations'
    )
  );
  logResult(
    validateFileExists(
      'supabase/_archive/legacy_root_migrations/create_upsell_tables.sql',
      'Migrations'
    )
  );
  logResult(
    validateFileExists(
      'supabase/_archive/legacy_root_migrations/create_retention_tables.sql',
      'Migrations'
    )
  );
  logResult(
    validateFileExists(
      'supabase/_archive/legacy_root_migrations/create_ab_testing_tables.sql',
      'Migrations'
    )
  );
  console.log('');

  // Service Files
  console.log('🛠️  Service Files');
  logResult(validateFileExists('server/services/dunningService.ts', 'Services'));
  logResult(validateFileExists('server/services/upsellService.ts', 'Services'));
  logResult(validateFileExists('server/services/retentionService.ts', 'Services'));
  logResult(validateFileExists('server/services/abTestingService.ts', 'Services'));
  console.log('');

  // Summary
  console.log('='.repeat(60));
  console.log('📊 Validation Summary');
  console.log('='.repeat(60));

  const valid = results.filter((r) => r.valid).length;
  const invalid = results.filter((r) => !r.valid).length;

  console.log(`✅ Valid: ${valid}`);
  console.log(`❌ Invalid: ${invalid}`);
  console.log('');

  if (invalid === 0) {
    console.log('🎉 All configurations are valid!');
  } else {
    console.log('⚠️  Some configurations need attention. Please review the recommendations above.');
    process.exit(1);
  }
}

main();
