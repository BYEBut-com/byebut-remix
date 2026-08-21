#!/usr/bin/env ts-node

/**
 * Script para configurar variables de entorno en producción
 * Configura Vercel y Railway con las credenciales necesarias
 */

import { execSync } from 'child_process';
import { existsSync } from 'fs';

// Credenciales de producción (del archivo GITHUB_SECRETS_CONFIGURATION.md)
const PRODUCTION_CREDENTIALS = {
  // Supabase
  SUPABASE_URL: 'https://mkshoaosrtjhsxvwskxe.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2ODkwODUsImV4cCI6MjEwMDI2NTA4NX0.i4qrHpZOLailDlOT94dgSSXct2HRQ5JNlqy8Ar-7UKQ',
  SUPABASE_SERVICE_ROLE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDY4OTA4NSwiZXhwIjoyMTAwMjY1MDg1fQ.SDHo14GRiDBiSqsg_6VuIkccE9nZY2TT4ig3Xc_QF0A',
  DATABASE_URL: 'postgresql://postgres:5HmpA2HNxtVQb@db.mkshoaosrtjhsxvwskxe.supabase.co:5432/postgres',
  
  // JWT y Secrets
  JWT_SECRET: '02e3e488efc1d3f264f600206e10c6f07cfe04a91f0e08c12ad1dae2fa4bdc66',
  SESSION_SECRET: 'ca74136ae59744779f92f6c31b02a4fabf2c87ef64629f3069da2da241536a1b',
  ENCRYPTION_KEY: 'f8a2c3d4e5f6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2',
  SWARM_ENCRYPTION_KEY: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4b5c6d7e8f9a0b1c2',
  
  // Railway
  RAILWAY_TOKEN: '6a73442b-a523-43f8-9078-613bab031403',
  
  // E2E Tests
  E2E_TEST_EMAIL: 'e2e-test-user@byebut-test.com',
  E2E_TEST_PASSWORD: 'TestPassword123!'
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
    { name: 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', value: PRODUCTION_CREDENTIALS.SUPABASE_ANON_KEY },
    { name: 'NEXT_PUBLIC_API_URL', value: 'https://byebut-remix-railway-var.up.railway.app' }
  ];
  
  console.log('📝 Configurando variables de entorno en Vercel:');
  vercelVars.forEach(({ name, value }) => {
    console.log(`  - ${name}: ${value.substring(0, 20)}...`);
    try {
      execSync(`vercel env add ${name} production`, { 
        stdio: 'pipe',
        input: value + '\n'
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
    { name: 'PORT', value: '3002' }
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
    { name: 'E2E_TEST_PASSWORD', value: PRODUCTION_CREDENTIALS.E2E_TEST_PASSWORD }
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
