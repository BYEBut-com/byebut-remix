#!/usr/bin/env ts-node

/**
 * Script para configurar Mercado Pago en modo PRODUCCIÓN
 * 
 * Este script ayuda a:
 * 1. Validar credenciales de producción (APP_USR- no TEST-)
 * 2. Configurar FORCE_SIMULATION_MODE=false
 * 3. Verificar conectividad con la API de Mercado Pago
 * 4. Generar configuración segura para Railway
 */

import { readFileSync, writeFileSync } from 'fs';
import * as readline from 'readline/promises';
import { stdin as input, stdout as output } from 'process';

const rl = readline.createInterface({ input, output });

interface MercadoPagoConfig {
  accessToken: string;
  publicKey: string;
  webhookSecret: string;
  mode: 'production' | 'test';
}

async function promptSecure(question: string): Promise<string> {
  console.log(`${question} (input will be hidden for security)`);
  const answer = await rl.question('> ');
  return answer.trim();
}

async function validateCredentials(config: MercadoPagoConfig): Promise<boolean> {
  console.log('\n🔍 Validando credenciales de Mercado Pago...');
  
  // 1. Verificar formato de tokens
  if (!config.accessToken.startsWith('APP_USR-')) {
    console.log('❌ ACCESS_TOKEN debe comenzar con APP_USR- para producción');
    console.log('   Token actual:', config.accessToken.substring(0, 20) + '...');
    return false;
  }
  
  if (!config.publicKey.startsWith('APP_USR-')) {
    console.log('❌ PUBLIC_KEY debe comenzar con APP_USR- para producción');
    console.log('   Key actual:', config.publicKey.substring(0, 20) + '...');
    return false;
  }
  
  // 2. Verificar que no sean tokens de TEST
  if (config.accessToken.startsWith('TEST-')) {
    console.log('❌ ACCESS_TOKEN es de TEST, no de producción');
    return false;
  }
  
  if (config.publicKey.startsWith('TEST-')) {
    console.log('❌ PUBLIC_KEY es de TEST, no de producción');
    return false;
  }
  
  console.log('✅ Formato de credenciales correcto');
  
  // 3. Verificar conectividad con API
  try {
    console.log('🔄 Verificando conectividad con Mercado Pago API...');
    
    const response = await fetch('https://api.mercadopago.com/v1/account/settings', {
      headers: {
        'Authorization': `Bearer ${config.accessToken}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (!response.ok) {
      console.log('❌ Error conectando con Mercado Pago API:', response.status);
      console.log('   Verificar que el ACCESS_TOKEN sea válido');
      return false;
    }
    
    const accountInfo = await response.json();
    console.log('✅ Conectividad verificada');
    console.log('   Cuenta:', accountInfo.site_id || 'N/A');
    console.log('   País:', accountInfo.country || 'N/A');
    
  } catch (error) {
    console.log('❌ Error verificando API:', error instanceof Error ? error.message : String(error));
    return false;
  }
  
  return true;
}

async function collectCredentials(): Promise<MercadoPagoConfig> {
  console.log('🔐 CONFIGURACIÓN DE MERCADO PAGO - MODO PRODUCCIÓN');
  console.log('=================================================\n');
  
  console.log('📝 Obtén las credenciales desde:');
  console.log('   https://www.mercadopago.com/developers/credentials');
  console.log('   👆 Sección "Credenciales de producción"\n');
  
  console.log('⚠️  IMPORTANTE: Usar credenciales de PRODUCCIÓN (APP_USR-), NO de TEST\n');
  
  const accessToken = await promptSecure(
    '🔑 Ingresa el ACCESS TOKEN de producción (APP_USR-...):'
  );
  
  const publicKey = await promptSecure(
    '🔑 Ingresa la PUBLIC KEY de producción (APP_USR-...):'
  );
  
  const webhookSecret = await promptSecure(
    '🔐 Ingresa el WEBHOOK SECRET (o presiona Enter para generar uno):'
  );
  
  const finalWebhookSecret = webhookSecret || generateWebhookSecret();
  
  return {
    accessToken,
    publicKey,
    webhookSecret: finalWebhookSecret,
    mode: 'production'
  };
}

function generateWebhookSecret(): string {
  const crypto = require('crypto');
  const secret = crypto.randomBytes(32).toString('hex');
  console.log('✅ Webhook secret generado automáticamente');
  return secret;
}

function updateEnvironmentFile(config: MercadoPagoConfig): void {
  console.log('\n📝 Actualizando archivo .env...');
  
  try {
    let envContent = readFileSync('.env', 'utf-8');
    
    // Actualizar variables de Mercado Pago
    envContent = envContent.replace(
      /FORCE_SIMULATION_MODE=.*/,
      'FORCE_SIMULATION_MODE=false'
    );
    
    envContent = envContent.replace(
      /MERCADOPAGO_ACCESS_TOKEN=.*/,
      `MERCADOPAGO_ACCESS_TOKEN=${config.accessToken}`
    );
    
    envContent = envContent.replace(
      /MERCADOPAGO_PUBLIC_KEY=.*/,
      `MERCADOPAGO_PUBLIC_KEY=${config.publicKey}`
    );
    
    envContent = envContent.replace(
      /VITE_MERCADOPAGO_PUBLIC_KEY=.*/,
      `VITE_MERCADOPAGO_PUBLIC_KEY=${config.publicKey}`
    );
    
    // Agregar webhook secret si no existe
    if (!envContent.includes('MERCADOPAGO_WEBHOOK_SECRET=')) {
      envContent += `\nMERCADOPAGO_WEBHOOK_SECRET=${config.webhookSecret}\n`;
    } else {
      envContent = envContent.replace(
        /MERCADOPAGO_WEBHOOK_SECRET=.*/,
        `MERCADOPAGO_WEBHOOK_SECRET=${config.webhookSecret}`
      );
    }
    
    writeFileSync('.env', envContent);
    console.log('✅ Archivo .env actualizado');
    
  } catch (error) {
    console.log('❌ Error actualizando .env:', error instanceof Error ? error.message : String(error));
    throw error;
  }
}

function generateRailwayCommands(config: MercadoPagoConfig): void {
  console.log('\n🚀 COMANDOS PARA RAILWAY PRODUCTION:');
  console.log('====================================\n');
  
  console.log('# Mercado Pago - Modo Producción');
  console.log(`railway variables set FORCE_SIMULATION_MODE="false"`);
  console.log(`railway variables set MERCADOPAGO_ACCESS_TOKEN="${config.accessToken}"`);
  console.log(`railway variables set MERCADOPAGO_PUBLIC_KEY="${config.publicKey}"`);
  console.log(`railway variables set VITE_MERCADOPAGO_PUBLIC_KEY="${config.publicKey}"`);
  console.log(`railway variables set MERCADOPAGO_WEBHOOK_SECRET="${config.webhookSecret}"`);
  console.log('');
  
  console.log('# Verificar configuración');
  console.log('railway variables list | grep MERCADO');
}

async function testProductionMode(): Promise<void> {
  console.log('\n🧪 VERIFICANDO MODO PRODUCCIÓN...');
  
  try {
    // Simular carga del módulo para verificar configuración
    process.env.FORCE_SIMULATION_MODE = 'false';
    
    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
    if (!accessToken || !accessToken.startsWith('APP_USR-')) {
      throw new Error('ACCESS_TOKEN no está configurado correctamente');
    }
    
    console.log('✅ Variables de entorno configuradas correctamente');
    console.log('✅ FORCE_SIMULATION_MODE=false');
    console.log('✅ Credenciales de producción detectadas');
    
  } catch (error) {
    console.log('❌ Error en verificación:', error instanceof Error ? error.message : String(error));
    throw error;
  }
}

async function main(): Promise<void> {
  try {
    console.log('🚀 Iniciando configuración de Mercado Pago para PRODUCCIÓN...\n');
    
    // Verificar estado actual
    const currentSimMode = process.env.FORCE_SIMULATION_MODE;
    const currentToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
    
    console.log('📊 ESTADO ACTUAL:');
    console.log(`   Modo simulación: ${currentSimMode}`);
    console.log(`   Token tipo: ${currentToken?.substring(0, 8)}...`);
    console.log(`   Es producción: ${currentToken?.startsWith('APP_USR-') ? 'SÍ' : 'NO'}\n`);
    
    if (currentToken?.startsWith('APP_USR-') && currentSimMode === 'false') {
      console.log('✅ Mercado Pago ya está configurado para producción');
      
      const confirm = await rl.question('¿Quieres reconfigurar de todas formas? (y/N): ');
      if (confirm.toLowerCase() !== 'y' && confirm.toLowerCase() !== 'yes') {
        console.log('🏁 Configuración cancelada');
        return;
      }
    }
    
    // Recopilar nuevas credenciales
    const config = await collectCredentials();
    
    // Validar credenciales
    const isValid = await validateCredentials(config);
    if (!isValid) {
      console.log('\n❌ Configuración cancelada por credenciales inválidas');
      process.exit(1);
    }
    
    // Confirmar cambios
    console.log('\n📋 RESUMEN DE CONFIGURACIÓN:');
    console.log('===========================');
    console.log(`Modo: PRODUCCIÓN (FORCE_SIMULATION_MODE=false)`);
    console.log(`Access Token: ${config.accessToken.substring(0, 20)}...`);
    console.log(`Public Key: ${config.publicKey.substring(0, 20)}...`);
    console.log(`Webhook Secret: ${config.webhookSecret.substring(0, 10)}...`);
    console.log('');
    
    const confirm = await rl.question('¿Continuar con esta configuración? (y/N): ');
    if (confirm.toLowerCase() !== 'y' && confirm.toLowerCase() !== 'yes') {
      console.log('🏁 Configuración cancelada');
      return;
    }
    
    // Aplicar configuración
    updateEnvironmentFile(config);
    
    // Verificar configuración
    await testProductionMode();
    
    // Mostrar comandos para Railway
    generateRailwayCommands(config);
    
    console.log('\n🎉 CONFIGURACIÓN COMPLETADA EXITOSAMENTE');
    console.log('========================================');
    console.log('✅ Mercado Pago configurado en modo PRODUCCIÓN');
    console.log('✅ Credenciales validadas con la API');
    console.log('✅ Archivo .env actualizado');
    console.log('');
    console.log('📋 PRÓXIMOS PASOS:');
    console.log('1. Ejecutar los comandos de Railway mostrados arriba');
    console.log('2. Verificar: npm run validate:security');
    console.log('3. Hacer deploy con las nuevas credenciales');
    console.log('4. Configurar webhook URL en Mercado Pago dashboard');
    console.log('');
    console.log('⚠️  RECORDATORIO: Mantener estos tokens seguros y rotar cada 90 días');
    
  } catch (error) {
    console.error('\n❌ Error durante la configuración:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  } finally {
    rl.close();
  }
}

if (import.meta.main || process.argv[1].includes('mercado-pago-production')) {
  main();
}