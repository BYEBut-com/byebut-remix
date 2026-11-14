#!/usr/bin/env ts-node

/**
 * Script para configurar variables de entorno en producción
 * Configura Vercel y Railway con las credenciales necesarias
 */

import { execSync } from 'child_process';
import { existsSync } from 'fs';

// Credenciales de producción — LEER DE ENV, nunca hardcodear.
// Setear antes de correr: SUPABASE_URL, SUPABASE_ANON_KEY,
// SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL, JWT_SECRET, SESSION_SECRET,
// ENCRYPTION_KEY, SWARM_ENCRYPTION_KEY, RAILWAY_TOKEN,
// E2E_TEST_EMAIL, E2E_TEST_PASSWORD.
function reqEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`❌ Falta variable de entorno requerida: ${name}`);
    process.exit(1);
  }
  return v;
}

const PRODUCTION_CREDENTIALS = {
  SUPABASE_URL: reqEnv('SUPABASE_URL'),
  SUPABASE_ANON_KEY: reqEnv('SUPABASE_ANON_KEY'),
  SUPABASE_SERVICE_ROLE_KEY: reqEnv('SUPABASE_SERVICE_ROLE_KEY'),
  DATABASE_URL: reqEnv('DATABASE_URL'),
  JWT_SECRET: reqEnv('JWT_SECRET'),
  SESSION_SECRET: reqEnv('SESSION_SECRET'),
  ENCRYPTION_KEY: reqEnv('ENCRYPTION_KEY'),
  SWARM_ENCRYPTION_KEY: reqEnv('SWARM_ENCRYPTION_KEY'),
  RAILWAY_TOKEN: reqEnv('RAILWAY_TOKEN'),
  E2E_TEST_EMAIL: reqEnv('E2E_TEST_EMAIL'),
  E2E_TEST_PASSWORD: reqEnv('E2E_TEST_PASSWORD'),
};

function checkCommand(command: string): boolean {
  try {
    execSync(`${command} --version`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function configureVercel(): void {
  console.log('🔧 Configurando Vercel...');

  if (!checkCommand('vercel')) {
    console.log('⚠️  Vercel CLI no instalado. Instalando...');
    execSync('npm install -g vercel', { stdio: 'inherit' });
  }

  // Variables para Vercel (Frontend Next.js)
  const vercelVars = [
    { name: 'NEXT_PUBLIC_SUPABASE_URL', value: PRODUCTION_CREDENTIALS.SUPABASE_URL },
    {
      name: 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      value: PRODUCTION_CREDENTIALS.SUPABASE_ANON_KEY,
    },
    { name: 'NEXT_PUBLIC_API_URL', value: 'https://byebut-remix-railway-var.up.railway.app' },
  ];

  console.log('📝 Configurando variables de entorno en Vercel:');
  vercelVars.forEach(({ name, value }) => {
    console.log(`  - ${name}: ${value.substring(0, 20)}...`);
    try {
      execSync(`vercel env add ${name} production`, {
        stdio: 'pipe',
        input: value + '\n',
      });
    } catch (error) {
      console.log(`  ⚠️  Error configurando ${name}, puede que ya exista`);
    }
  });

  console.log('✅ Vercel configurado');
}

function configureRailway(): void {
  console.log('🔧 Configurando Railway...');

  if (!checkCommand('railway')) {
    console.log('⚠️  Railway CLI no instalado. Instalando...');
    execSync('npm install -g @railway/cli', { stdio: 'inherit' });
  }

  // Login a Railway
  try {
    execSync(`railway login --token ${PRODUCTION_CREDENTIALS.RAILWAY_TOKEN}`, { stdio: 'inherit' });
  } catch (error) {
    console.log('⚠️  Error en login a Railway, puede que ya estés logueado');
  }

  // Variables para Railway (Backend Node.js)
  const railwayVars = [
    { name: 'SUPABASE_URL', value: PRODUCTION_CREDENTIALS.SUPABASE_URL },
    { name: 'SUPABASE_ANON_KEY', value: PRODUCTION_CREDENTIALS.SUPABASE_ANON_KEY },
    { name: 'SUPABASE_SERVICE_ROLE_KEY', value: PRODUCTION_CREDENTIALS.SUPABASE_SERVICE_ROLE_KEY },
    { name: 'DATABASE_URL', value: PRODUCTION_CREDENTIALS.DATABASE_URL },
    { name: 'JWT_SECRET', value: PRODUCTION_CREDENTIALS.JWT_SECRET },
    { name: 'SESSION_SECRET', value: PRODUCTION_CREDENTIALS.SESSION_SECRET },
    { name: 'ENCRYPTION_KEY', value: PRODUCTION_CREDENTIALS.ENCRYPTION_KEY },
    { name: 'SWARM_ENCRYPTION_KEY', value: PRODUCTION_CREDENTIALS.SWARM_ENCRYPTION_KEY },
    { name: 'NODE_ENV', value: 'production' },
    { name: 'PORT', value: '3002' },
  ];

  console.log('📝 Configurando variables de entorno en Railway:');
  railwayVars.forEach(({ name, value }) => {
    console.log(`  - ${name}: ${value.substring(0, 20)}...`);
    try {
      execSync(`railway variables set ${name}="${value}"`, { stdio: 'inherit' });
    } catch (error) {
      console.log(`  ⚠️  Error configurando ${name}`);
    }
  });

  console.log('✅ Railway configurado');
}

function configureGitHubSecrets(): void {
  console.log('🔧 Instrucciones para configurar GitHub Secrets:');
  console.log('===============================================');
  console.log('');
  console.log('1. Ir a: https://github.com/ByeBut/byebut-remix/settings/secrets/actions');
  console.log('2. Agregar los siguientes secrets:');
  console.log('');

  const githubSecrets = [
    { name: 'RAILWAY_TOKEN', value: PRODUCTION_CREDENTIALS.RAILWAY_TOKEN },
    { name: 'SUPABASE_URL', value: PRODUCTION_CREDENTIALS.SUPABASE_URL },
    { name: 'SUPABASE_ANON_KEY', value: PRODUCTION_CREDENTIALS.SUPABASE_ANON_KEY },
    { name: 'SUPABASE_SERVICE_ROLE_KEY', value: PRODUCTION_CREDENTIALS.SUPABASE_SERVICE_ROLE_KEY },
    { name: 'DATABASE_URL', value: PRODUCTION_CREDENTIALS.DATABASE_URL },
    { name: 'JWT_SECRET', value: PRODUCTION_CREDENTIALS.JWT_SECRET },
    { name: 'E2E_TEST_EMAIL', value: PRODUCTION_CREDENTIALS.E2E_TEST_EMAIL },
    { name: 'E2E_TEST_PASSWORD', value: PRODUCTION_CREDENTIALS.E2E_TEST_PASSWORD },
  ];

  githubSecrets.forEach(({ name, value }) => {
    console.log(`  ${name}=${value}`);
  });

  console.log('');
  console.log('✅ Instrucciones generadas');
}

async function main(): Promise<void> {
  console.log('🚀 CONFIGURACIÓN DE VARIABLES DE ENTORNO EN PRODUCCIÓN');
  console.log('=====================================================\n');

  try {
    // Configurar Vercel
    configureVercel();
    console.log('');

    // Configurar Railway
    configureRailway();
    console.log('');

    // Instrucciones para GitHub
    configureGitHubSecrets();

    console.log('\n🎉 CONFIGURACIÓN COMPLETADA');
    console.log('================================');
    console.log('✅ Vercel configurado con variables de Supabase');
    console.log('✅ Railway configurado con todas las variables necesarias');
    console.log('✅ Instrucciones generadas para GitHub Secrets');
    console.log('\n📝 Próximos pasos:');
    console.log('1. Verificar configuración en Vercel dashboard');
    console.log('2. Verificar configuración en Railway dashboard');
    console.log('3. Configurar GitHub Secrets manualmente siguiendo las instrucciones');
    console.log('4. Hacer un push para activar CI/CD');
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

main();
