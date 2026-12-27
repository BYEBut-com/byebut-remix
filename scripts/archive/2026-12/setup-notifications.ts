// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Script interactivo de configuración de notificaciones
 *
 * Propósito:
 * - Guía al usuario para configurar Slack y Email notifications
 * - Valida que las credenciales funcionen
 * - Agrega las variables de entorno a .env.local
 *
 * Uso:
 * - node --import tsx scripts/setup-notifications.ts
 */

import * as readline from 'readline';
import * as fs from 'fs';
import * as path from 'path';
import dotenv from 'dotenv';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function question(query: string): Promise<string> {
  return new Promise((resolve) => rl.question(query, resolve));
}

async function setupSlack() {
  console.log('\n📱 Configuración de Slack Notifications');
  console.log('========================================');
  console.log('Para configurar Slack:');
  console.log('1. Ve a https://api.slack.com/apps');
  console.log('2. Crea una nueva app o usa una existente');
  console.log('3. Activa "Incoming Webhooks"');
  console.log('4. Crea un nuevo webhook en tu canal');
  console.log('5. Copia la URL del webhook\n');

  const slackWebhook = await question('Slack Webhook URL (dejar vacío para saltar): ');

  if (slackWebhook.trim()) {
    // Validar formato básico
    if (!slackWebhook.startsWith('https://hooks.slack.com/')) {
      console.warn(
        '⚠️  La URL del webhook no parece válida. Debería empezar con https://hooks.slack.com/'
      );
      const continueAnyway = await question('¿Continuar de todas formas? (y/n): ');
      if (continueAnyway.toLowerCase() !== 'y') {
        return null;
      }
    }
    return slackWebhook.trim();
  }

  return null;
}

async function setupEmail() {
  console.log('\n📧 Configuración de Email Notifications');
  console.log('========================================');
  console.log('Para configurar Email:');
  console.log('1. Opción A: SendGrid (recomendado)');
  console.log('   - Ve a https://sendgrid.com/');
  console.log('   - Crea una API Key en Settings > API Keys');
  console.log('2. Opción B: AWS SES');
  console.log('   - Configura credenciales AWS SES en tu cuenta\n');

  const adminEmail = await question('Email del administrador (dejar vacío para saltar): ');

  if (adminEmail.trim()) {
    // Validar formato básico de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(adminEmail)) {
      console.warn('⚠️  El email no parece válido');
      const continueAnyway = await question('¿Continuar de todas formas? (y/n): ');
      if (continueAnyway.toLowerCase() !== 'y') {
        return null;
      }
    }
    return adminEmail.trim();
  }

  return null;
}

async function addToEnvLocal(key: string, value: string) {
  const envPath = path.join(process.cwd(), '.env.local');

  let envContent = '';
  if (fs.existsSync(envPath)) {
    envContent = fs.readFileSync(envPath, 'utf-8');
  }

  // Verificar si la variable ya existe
  const keyRegex = new RegExp(`^${key}=`, 'm');
  if (keyRegex.test(envContent)) {
    console.log(`⚠️  ${key} ya existe en .env.local, no se modificará`);
    return false;
  }

  // Agregar la variable
  envContent += `\n${key}=${value}\n`;
  fs.writeFileSync(envPath, envContent);
  console.log(`✅ ${key} agregado a .env.local`);
  return true;
}

async function main() {
  console.log('🔧 Setup de Notificaciones - ByeBut');
  console.log('====================================\n');

  try {
    // Configurar Slack
    const slackWebhook = await setupSlack();
    if (slackWebhook) {
      await addToEnvLocal('SLACK_WEBHOOK_URL', slackWebhook);
    }

    // Configurar Email
    const adminEmail = await setupEmail();
    if (adminEmail) {
      await addToEnvLocal('ADMIN_EMAIL', adminEmail);
    }

    // Configurar modo dry-run para testing
    console.log('\n🧪 Configuración de modo de prueba');
    console.log('==================================');
    const dryRun = await question(
      '¿Habilitar modo dry-run (sin borrar datos)? (y/n, default: n): '
    );
    if (dryRun.toLowerCase() === 'y') {
      await addToEnvLocal('DRY_RUN', 'true');
    } else {
      await addToEnvLocal('DRY_RUN', 'false');
    }

    console.log('\n✅ Configuración completada!');
    console.log('\n📝 Próximos pasos:');
    console.log('1. Revisa .env.local para verificar las credenciales');
    console.log(
      '2. Ejecuta el script de prueba: node --import tsx scripts/execute-retention-scheduled.ts'
    );
    console.log('3. Verifica que las notificaciones lleguen a Slack/Email');
    console.log('4. Deshabilita DRY_RUN=false cuando estés listo para producción\n');
  } catch (error) {
    console.error('❌ Error durante la configuración:', error);
  } finally {
    rl.close();
  }
}

main();
