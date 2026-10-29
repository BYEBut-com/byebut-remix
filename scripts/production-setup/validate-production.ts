#!/usr/bin/env node

/**
 * ByeBut - Production Validation Script
 *
 * Valida que toda la configuración de producción está correcta:
 * - Environment variables
 * - Conectividad con servicios externos
 * - Credenciales válidas
 * - Health checks
 *
 * Uso:
 *   npx ts-node scripts/production-setup/validate-production.ts
 */

import chalk from 'chalk';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

interface ValidationResult {
  name: string;
  status: 'pass' | 'fail' | 'warn';
  message: string;
}

const results: ValidationResult[] = [];

function logResult(name: string, status: 'pass' | 'fail' | 'warn', message: string) {
  results.push({ name, status, message });

  const icon = status === 'pass' ? '✅' : status === 'fail' ? '❌' : '⚠️ ';
  const color = status === 'pass' ? chalk.green : status === 'fail' ? chalk.red : chalk.yellow;

  console.log(color(`${icon} ${name}`));
  console.log(chalk.gray(`   ${message}`));
}

async function validateEnvironmentVariables() {
  console.log(chalk.bold.cyan('\n🔍 Validando Environment Variables\n'));

  // Load .env files
  dotenv.config({ path: '.env' });
  dotenv.config({ path: '.env.production' });
  dotenv.config({ path: '.env.railway.production' });

  const required = [
    'NODE_ENV',
    'PORT',
    'FRONTEND_URL',
    'SUPABASE_URL',
    'SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'MERCADOPAGO_ACCESS_TOKEN',
    'MERCADOPAGO_PUBLIC_KEY',
    'MERCADOPAGO_WEBHOOK_SECRET',
    'ALLOWED_ORIGINS',
    'JWT_SECRET',
  ];

  const optional = ['REDIS_URL', 'SENTRY_DSN', 'SENDGRID_API_KEY', 'TWILIO_ACCOUNT_SID'];

  for (const varName of required) {
    const value = process.env[varName];
    if (!value) {
      logResult(`${varName} (REQUIRED)`, 'fail', 'No configurada');
    } else if (varName.includes('SECRET') || varName.includes('KEY') || varName.includes('TOKEN')) {
      logResult(`${varName} (REQUIRED)`, 'pass', `Configurada (${value.substring(0, 10)}...)`);
    } else {
      logResult(`${varName} (REQUIRED)`, 'pass', `Configurada`);
    }
  }

  for (const varName of optional) {
    const value = process.env[varName];
    if (!value) {
      logResult(`${varName} (OPTIONAL)`, 'warn', 'No configurada (pero opcional)');
    } else {
      logResult(`${varName} (OPTIONAL)`, 'pass', 'Configurada');
    }
  }
}

async function validateSecurity() {
  console.log(chalk.bold.cyan('\n🔐 Validando Seguridad\n'));

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    logResult('JWT_SECRET', 'fail', 'Debe tener mínimo 32 caracteres');
  } else {
    logResult('JWT_SECRET', 'pass', 'Longitud adecuada (32+ chars)');
  }

  const nodeEnv = process.env.NODE_ENV;
  if (nodeEnv === 'development') {
    logResult('NODE_ENV', 'warn', 'Configurado en development (debe ser production)');
  } else if (nodeEnv === 'production') {
    logResult('NODE_ENV', 'pass', 'Configurado en production');
  }

  const frontendUrl = process.env.FRONTEND_URL;
  if (frontendUrl && frontendUrl.startsWith('http://')) {
    logResult('FRONTEND_URL', 'warn', 'Usando HTTP (debe ser HTTPS)');
  } else {
    logResult('FRONTEND_URL', 'pass', 'Usando HTTPS');
  }
}

async function validateExternalServices() {
  console.log(chalk.bold.cyan('\n🌐 Validando Servicios Externos\n'));

  // Test Supabase
  try {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;

    if (supabaseUrl && supabaseKey) {
      const response = await fetch(`${supabaseUrl}/rest/v1/`, {
        headers: {
          apikey: supabaseKey,
        },
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) {
        logResult('Supabase Connectivity', 'pass', 'Supabase accesible');
      } else {
        logResult('Supabase Connectivity', 'fail', `Status ${response.status}`);
      }
    }
  } catch (error) {
    logResult(
      'Supabase Connectivity',
      'fail',
      error instanceof Error ? error.message : String(error)
    );
  }

  // Test Mercado Pago
  try {
    const mpToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
    if (mpToken) {
      const response = await fetch('https://api.mercadopago.com/users/me', {
        headers: {
          Authorization: `Bearer ${mpToken}`,
        },
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) {
        logResult('Mercado Pago Connectivity', 'pass', 'Mercado Pago accesible');
      } else {
        logResult('Mercado Pago Connectivity', 'fail', `Status ${response.status}`);
      }
    }
  } catch (error) {
    logResult(
      'Mercado Pago Connectivity',
      'fail',
      error instanceof Error ? error.message : String(error)
    );
  }

  // Test Redis (if configured)
  const redisUrl = process.env.REDIS_URL;
  if (redisUrl) {
    try {
      // Simple test: try to parse URL
      const url = new URL(redisUrl);
      logResult('Redis Configuration', 'pass', `Redis URL válida (${url.hostname})`);
    } catch (error) {
      logResult('Redis Configuration', 'fail', 'Redis URL inválida');
    }
  } else {
    logResult('Redis Configuration', 'warn', 'Redis no configurado (usando memory store)');
  }
}

async function validateFiles() {
  console.log(chalk.bold.cyan('\n📁 Validando Archivos\n'));

  // Check .env files
  const envFiles = ['.env', '.env.production', '.env.railway.production'];

  for (const file of envFiles) {
    if (fs.existsSync(file)) {
      logResult(file, 'pass', 'Existe');
    } else {
      logResult(file, 'warn', 'No existe');
    }
  }

  // Check migrations
  const migrationsDir = path.join(process.cwd(), 'supabase', 'migrations');
  if (fs.existsSync(migrationsDir)) {
    const migrations = fs.readdirSync(migrationsDir).length;
    logResult(`Supabase Migrations`, 'pass', `${migrations} migraciones encontradas`);
  } else {
    logResult(`Supabase Migrations`, 'fail', 'Directorio de migraciones no encontrado');
  }
}

async function generateReport() {
  console.log(chalk.bold.cyan('\n📊 REPORTE DE VALIDACIÓN\n'));

  const passed = results.filter((r) => r.status === 'pass').length;
  const failed = results.filter((r) => r.status === 'fail').length;
  const warned = results.filter((r) => r.status === 'warn').length;
  const total = results.length;

  console.log(chalk.green(`✅ Pasadas: ${passed}/${total}`));
  console.log(chalk.red(`❌ Fallos: ${failed}/${total}`));
  console.log(chalk.yellow(`⚠️  Advertencias: ${warned}/${total}`));

  if (failed > 0) {
    console.log(chalk.bold.red('\n🚨 PROBLEMAS CRÍTICOS:'));
    results
      .filter((r) => r.status === 'fail')
      .forEach((r) => {
        console.log(chalk.red(`   ❌ ${r.name}: ${r.message}`));
      });
  }

  if (warned > 0) {
    console.log(chalk.bold.yellow('\n⚠️  ADVERTENCIAS:'));
    results
      .filter((r) => r.status === 'warn')
      .forEach((r) => {
        console.log(chalk.yellow(`   ⚠️  ${r.name}: ${r.message}`));
      });
  }

  console.log(chalk.bold.green('\n💡 RECOMENDACIONES:'));
  if (failed === 0 && warned === 0) {
    console.log(chalk.green('   ✅ Todo está listo para producción!'));
  } else if (failed > 0) {
    console.log(chalk.red('   ❌ Corrige los problemas críticos antes de deployar'));
  } else {
    console.log(chalk.yellow('   ⚠️  Revisa las advertencias'));
  }

  // Save report
  const reportPath = path.join(process.cwd(), 'VALIDATION_REPORT.json');
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2), 'utf8');
  console.log(chalk.cyan(`\n📄 Reporte completo guardado en: ${reportPath}`));
}

async function main() {
  console.log(chalk.bold.cyan('🚀 ByeBut - Production Validation\n'));

  await validateEnvironmentVariables();
  await validateSecurity();
  await validateExternalServices();
  await validateFiles();
  await generateReport();

  const failedCount = results.filter((r) => r.status === 'fail').length;
  process.exit(failedCount > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error(chalk.red('❌ Error:'), error);
  process.exit(1);
});
