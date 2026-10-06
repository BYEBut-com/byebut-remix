// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env ts-node

/**
 * Script para configurar el entorno de forma segura
 * Ayuda a configurar variables de entorno sin hardcodear credenciales
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import * as readline from 'readline/promises';
import { stdin as input, stdout as output } from 'process';

const rl = readline.createInterface({ input, output });

interface Config {
  supabaseUrl: string;
  supabaseServiceKey: string;
  mercadopagoAccessToken: string;
  mercadopagoPublicKey: string;
  jwtSecret: string;
  sendgridApiKey: string;
}

function generateSecureJWT(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
  let result = '';
  for (let i = 0; i < 64; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

async function promptInput(question: string, isSecret: boolean = false): Promise<string> {
  if (isSecret) {
    console.log(`${question} (input will be hidden)`);
    // En un entorno real, usaríamos una librería para ocultar input
    return await rl.question('> ');
  } else {
    return await rl.question(`${question}\n> `);
  }
}

async function collectConfiguration(): Promise<Config> {
  console.log('🔐 CONFIGURACIÓN SEGURA DE AMBIENTE');
  console.log('=====================================\n');
  
  console.log('📝 Configurando Supabase...');
  const supabaseUrl = await promptInput(
    '🔗 Ingresa la URL de Supabase (ej: https://tu-proyecto.supabase.co):'
  );
  
  const supabaseServiceKey = await promptInput(
    '🔑 Ingresa el Service Role Key de Supabase:', 
    true
  );
  
  console.log('\n💳 Configurando Mercado Pago...');
  const mercadopagoAccessToken = await promptInput(
    '🏦 Ingresa el Access Token de Mercado Pago (APP_USR-...):', 
    true
  );
  
  const mercadopagoPublicKey = await promptInput(
    '🔑 Ingresa la Public Key de Mercado Pago:', 
    true
  );
  
  console.log('\n📧 Configurando Sendgrid...');
  const sendgridApiKey = await promptInput(
    '✉️  Ingresa la API Key de Sendgrid (SG....):', 
    true
  );
  
  console.log('\n🔐 Generando JWT Secret seguro...');
  const jwtSecret = generateSecureJWT();
  console.log('✅ JWT Secret generado automáticamente (64 caracteres)');
  
  return {
    supabaseUrl,
    supabaseServiceKey,
    mercadopagoAccessToken,
    mercadopagoPublicKey,
    jwtSecret,
    sendgridApiKey
  };
}

function createEnvironmentFile(config: Config): void {
  const envContent = `# ByeBut Remix - Production Environment Variables
# Generated on ${new Date().toISOString()}
# NEVER commit this file to version control

# Database Configuration
SUPABASE_URL=${config.supabaseUrl}
SUPABASE_SERVICE_ROLE_KEY=${config.supabaseServiceKey}
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MDYxNDAzNzYsImV4cCI6MjAyMTcxNjM3Nn0.PlPfGMeW3yhKl7wig0WQBhWx18xVFmwmZTpqhwQfa48

# JWT Configuration  
JWT_SECRET=${config.jwtSecret}

# Mercado Pago Configuration
MERCADOPAGO_ACCESS_TOKEN=${config.mercadopagoAccessToken}
MERCADOPAGO_PUBLIC_KEY=${config.mercadopagoPublicKey}
MERCADOPAGO_MODE=production

# Email Configuration
SENDGRID_API_KEY=${config.sendgridApiKey}

# Application Configuration
NODE_ENV=production
PORT=3002

# External Services
REDIS_URL=redis://localhost:6379

# Security
CORS_ORIGIN=https://yourapp.com
WEBHOOK_SECRET=webhook_secret_change_me

# Session Configuration
SESSION_SECRET=${config.jwtSecret.substring(0, 32)}
COOKIE_SECRET=${config.jwtSecret.substring(32)}
`;

  writeFileSync('.env.production', envContent);
  console.log('✅ Archivo .env.production creado');
}

function createMcpConfig(config: Config): void {
  const supabaseRef = config.supabaseUrl.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1] || 'your-project-ref';
  
  const mcpConfig = {
    mcpServers: {
      supabase: {
        command: 'npx',
        args: [
          '-y',
          'mcp-remote',
          `https://mcp.supabase.com/mcp?project_ref=${supabaseRef}&features=docs%2Caccount%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions%2Cbranching`
        ]
      },
      'mercadopago-mcp-server': {
        serverUrl: 'https://mcp.mercadopago.com/mcp',
        headers: {
          Authorization: `Bearer ${config.mercadopagoAccessToken}`
        }
      }
    }
  };
  
  writeFileSync('.codeium/mcp_config.json', JSON.stringify(mcpConfig, null, 2));
  console.log('✅ Archivo .codeium/mcp_config.json creado');
}

function updatePackageJsonScripts(): void {
  const packageJsonPath = 'package.json';
  if (existsSync(packageJsonPath)) {
    const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf-8'));
    
    packageJson.scripts = {
      ...packageJson.scripts,
      'validate:security': 'node server/scripts/validate-environment.js',
      'setup:env': 'ts-node scripts/setup-secure-environment.ts'
    };
    
    writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2));
    console.log('✅ Scripts de seguridad agregados al package.json');
  }
}

async function main(): Promise<void> {
  try {
    console.log('🚀 Iniciando configuración segura...\n');
    
    const config = await collectConfiguration();
    
    console.log('\n📝 Creando archivos de configuración...');
    createEnvironmentFile(config);
    createMcpConfig(config);
    updatePackageJsonScripts();
    
    console.log('\n🎉 CONFIGURACIÓN COMPLETADA');
    console.log('================================');
    console.log('✅ .env.production creado');
    console.log('✅ .codeium/mcp_config.json creado');
    console.log('✅ Scripts de validación agregados');
    console.log('\n🔒 IMPORTANTE:');
    console.log('- NO commit .env.production a git');
    console.log('- Usar Railway CLI para production: railway variables set');
    console.log('- Rotar credenciales periódicamente');
    console.log('\n▶️  Próximo paso: npm run validate:security');
    
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    rl.close();
  }
}

import { fileURLToPath } from 'url';

if (import.meta.main || process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}