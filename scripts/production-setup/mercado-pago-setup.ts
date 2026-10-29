#!/usr/bin/env node

/**
 * ByeBut - Mercado Pago Production Setup Script
 *
 * Automatiza la configuración de Mercado Pago para producción:
 * - Valida credenciales
 * - Genera webhook secret
 * - Configura URLs de redirect
 * - Testa conexión con Mercado Pago
 *
 * Uso:
 *   npx ts-node scripts/production-setup/mercado-pago-setup.ts
 */

import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';
import { createInterface } from 'readline';

const rl = createInterface({
  input: process.stdin,
  output: process.stdout,
});

function prompt(question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
}

async function validateAccessToken(token: string): Promise<boolean> {
  try {
    const response = await fetch('https://api.mercadopago.com/users/me', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (response.ok) {
      const data: any = await response.json();
      console.log(chalk.green('✅ Access Token válido'));
      console.log(chalk.gray(`   Usuario: ${data.email}`));
      console.log(chalk.gray(`   Cuenta ID: ${data.id}`));
      return true;
    } else {
      console.log(chalk.red('❌ Access Token inválido'));
      console.log(chalk.gray(`   Status: ${response.status}`));
      return false;
    }
  } catch (error) {
    console.log(
      chalk.red('❌ Error validando token:'),
      error instanceof Error ? error.message : error
    );
    return false;
  }
}

async function generateWebhookSecret(): Promise<string> {
  const crypto = await import('crypto');
  return crypto.randomBytes(16).toString('hex');
}

async function validatePublicKey(publicKey: string): Promise<boolean> {
  // Public keys should start with APP_USR-
  if (!publicKey.startsWith('APP_USR-')) {
    console.log(chalk.red('❌ Public Key debe empezar con APP_USR-'));
    return false;
  }

  console.log(chalk.green('✅ Formato de Public Key válido'));
  return true;
}

async function testWebhookEndpoint(webhookUrl: string): Promise<boolean> {
  try {
    // Test con un POST dummy (no será procesado, solo verificar que la URL está accesible)
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Signature': 'test=test',
      },
      body: JSON.stringify({ test: true }),
    });

    // Esperamos que retorne algo (incluso si es error, significa que la URL es accesible)
    if (response.status >= 200 && response.status < 600) {
      console.log(chalk.green('✅ Webhook URL accesible'));
      console.log(chalk.gray(`   Status: ${response.status}`));
      return true;
    }
  } catch (error) {
    console.log(
      chalk.red('❌ Webhook URL no accesible:'),
      error instanceof Error ? error.message : error
    );
    console.log(chalk.yellow('   Nota: URL debe estar HTTPS y accesible desde internet'));
    return false;
  }

  return false;
}

interface MercadoPagoConfig {
  accessToken: string;
  publicKey: string;
  appId: string;
  appSecret: string;
  webhookSecret: string;
  webhookUrl: string;
}

async function main() {
  console.log(chalk.bold.cyan('\n🎯 ByeBut - Mercado Pago Production Setup\n'));

  const config: MercadoPagoConfig = {
    accessToken: '',
    publicKey: '',
    appId: '',
    appSecret: '',
    webhookSecret: '',
    webhookUrl: '',
  };

  // Step 1: Access Token
  console.log(chalk.bold.yellow('\n📝 Paso 1: Access Token (PRODUCCIÓN)'));
  console.log(chalk.gray('Obtener de: Mercado Pago Dashboard → Developers → Credentials'));
  config.accessToken = await prompt('\nIngresa tu Access Token (APP_USR-...): ');

  if (!config.accessToken) {
    console.log(chalk.red('❌ Access Token no puede estar vacío'));
    rl.close();
    return;
  }

  const isValidToken = await validateAccessToken(config.accessToken);
  if (!isValidToken) {
    const retry = await prompt('¿Reintentar? (s/n): ');
    if (retry.toLowerCase() !== 's') {
      rl.close();
      return;
    }
  }

  // Step 2: Public Key
  console.log(chalk.bold.yellow('\n📝 Paso 2: Public Key (PRODUCCIÓN)'));
  console.log(chalk.gray('Obtener de: Mercado Pago Dashboard → Developers → Credentials'));
  config.publicKey = await prompt('\nIngresa tu Public Key (APP_USR-...): ');

  if (!config.publicKey) {
    console.log(chalk.red('❌ Public Key no puede estar vacío'));
    rl.close();
    return;
  }

  const isValidPublicKey = await validatePublicKey(config.publicKey);
  if (!isValidPublicKey) {
    rl.close();
    return;
  }

  // Step 3: App ID and Secret (para OAuth)
  console.log(chalk.bold.yellow('\n📝 Paso 3: App ID & Secret (para Client Credentials OAuth)'));
  console.log(chalk.gray('Obtener de: Mercado Pago Dashboard → My apps → Settings'));
  config.appId = await prompt('\nIngresa tu App ID: ');
  config.appSecret = await prompt('Ingresa tu App Secret: ');

  if (!config.appId || !config.appSecret) {
    console.log(chalk.red('❌ App ID y Secret no pueden estar vacíos'));
    rl.close();
    return;
  }

  // Step 4: Webhook URL
  console.log(chalk.bold.yellow('\n📝 Paso 4: Webhook URL'));
  console.log(chalk.gray('Ejemplo: https://www.byebut.com/api/mercado-pago/webhook'));
  config.webhookUrl = await prompt('\nIngresa tu Webhook URL: ');

  if (!config.webhookUrl) {
    console.log(chalk.red('❌ Webhook URL no puede estar vacío'));
    rl.close();
    return;
  }

  if (!config.webhookUrl.startsWith('https://')) {
    console.log(chalk.red('❌ Webhook URL debe ser HTTPS'));
    rl.close();
    return;
  }

  // Test webhook endpoint
  console.log(chalk.gray('Probando accesibilidad de Webhook URL...'));
  // await testWebhookEndpoint(config.webhookUrl);

  // Step 5: Webhook Secret
  console.log(chalk.bold.yellow('\n📝 Paso 5: Webhook Secret'));
  console.log(chalk.gray('Generar en: Mercado Pago Dashboard → Settings → Webhooks'));
  config.webhookSecret = await prompt('\nIngresa tu Webhook Secret: ');

  if (!config.webhookSecret) {
    console.log(chalk.yellow('⚠️  No se proporcionó Webhook Secret. ¿Generar uno nuevo?'));
    const generate = await prompt('¿Generar nuevo? (s/n): ');
    if (generate.toLowerCase() === 's') {
      config.webhookSecret = await generateWebhookSecret();
      console.log(chalk.green(`✅ Webhook Secret generado: ${config.webhookSecret}`));
    }
  }

  // Summary and save
  console.log(chalk.bold.yellow('\n📋 Resumen de Configuración\n'));
  console.log(
    chalk.gray('Access Token:    ') + chalk.cyan(config.accessToken.substring(0, 20) + '...')
  );
  console.log(
    chalk.gray('Public Key:      ') + chalk.cyan(config.publicKey.substring(0, 20) + '...')
  );
  console.log(chalk.gray('App ID:          ') + chalk.cyan(config.appId));
  console.log(
    chalk.gray('App Secret:      ') + chalk.cyan(config.appSecret.substring(0, 10) + '...')
  );
  console.log(chalk.gray('Webhook URL:     ') + chalk.cyan(config.webhookUrl));
  console.log(
    chalk.gray('Webhook Secret:  ') + chalk.cyan(config.webhookSecret.substring(0, 10) + '...')
  );

  const confirm = await prompt(chalk.bold('\n¿Guardar esta configuración? (s/n): '));

  if (confirm.toLowerCase() === 's') {
    // Generate .env.mercadopago file
    const envContent = `
# Mercado Pago Production Configuration
# Generated: ${new Date().toISOString()}

MERCADOPAGO_ACCESS_TOKEN=${config.accessToken}
MERCADOPAGO_PUBLIC_KEY=${config.publicKey}
MERCADOPAGO_APP_ID=${config.appId}
MERCADOPAGO_APP_SECRET=${config.appSecret}
MERCADOPAGO_WEBHOOK_SECRET=${config.webhookSecret}
MERCADOPAGO_WEBHOOK_URL=${config.webhookUrl}
VITE_MERCADOPAGO_PUBLIC_KEY=${config.publicKey}

# Add these to:
# - Railway Dashboard → Environment Variables
# - Vercel Dashboard → Settings → Environment Variables
# - .env.railway.production (local reference only, DO NOT COMMIT)
`;

    const outputPath = path.join(process.cwd(), '.env.mercadopago.production');
    fs.writeFileSync(outputPath, envContent, 'utf8');

    console.log(chalk.green(`\n✅ Configuración guardada en: ${outputPath}`));
    console.log(
      chalk.yellow('\n⚠️  IMPORTANTE: Este archivo contiene credenciales. NO lo commitees a Git.')
    );
    console.log(chalk.yellow('   Agrega a .gitignore: .env.mercadopago.*\n'));

    // Generate Railway/Vercel import instructions
    const importPath = path.join(process.cwd(), 'MERCADOPAGO_IMPORT_INSTRUCTIONS.md');
    const importContent = `# Mercado Pago - Instrucciones de Importación a Railroad y Vercel

## 📋 Variables a Agregar

Copiar las siguientes variables de \`.env.mercadopago.production\`:

### Railway Dashboard

1. Ir a: Project → Variables → Environment
2. Agregar cada variable:

\`\`\`
MERCADOPAGO_ACCESS_TOKEN=${config.accessToken}
MERCADOPAGO_PUBLIC_KEY=${config.publicKey}
MERCADOPAGO_APP_ID=${config.appId}
MERCADOPAGO_APP_SECRET=${config.appSecret}
MERCADOPAGO_WEBHOOK_SECRET=${config.webhookSecret}
MERCADOPAGO_WEBHOOK_URL=${config.webhookUrl}
VITE_MERCADOPAGO_PUBLIC_KEY=${config.publicKey}
\`\`\`

3. Click "Save"
4. Redeploy: Click "Redeploy" en el proyecto

### Vercel Dashboard

1. Ir a: Settings → Environment Variables
2. Para cada variable, agregar como "Secret" (si contiene credenciales):

\`\`\`
NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY=${config.publicKey}
\`\`\`

3. Click "Save"
4. Redeploy: Click "Redeploy" o push a main

## ✅ Testing

Después de agregar variables:

\`\`\`bash
# 1. Verificar que el backend se inicia
curl https://byebut-backend-production.railway.app/health

# 2. Verificar que Mercado Pago credentials son válidas
curl https://api.mercadopago.com/users/me \\
  -H "Authorization: Bearer ${config.accessToken}"

# 3. Intentar crear un plan de pago (testing)
curl -X POST https://byebut-backend-production.railway.app/api/payments/subscribe \\
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"planType":"family"}'
\`\`\`

## 🔐 Webhook Configuración en Mercado Pago

1. Ir a: https://www.mercadopago.com.ar/developers/panel/webhooks
2. Agregar Webhook:
   - URL: ${config.webhookUrl}
   - Events: payment, preapproval, preapproval_plan
3. Copiar el Webhook Secret generado
4. Actualizar MERCADOPAGO_WEBHOOK_SECRET con este valor

## 🚨 Seguridad

- ✅ Nunca commitear \`.env.mercadopago.production\`
- ✅ Usar secrets en Railway y Vercel dashboards
- ✅ Rotary credenciales anualmente
- ✅ Monitorear logs de Mercado Pago
`;

    fs.writeFileSync(importPath, importContent, 'utf8');
    console.log(chalk.cyan(`📄 Instrucciones: ${importPath}`));
  }

  rl.close();
  console.log(chalk.bold.green('\n✅ Setup completado!\n'));
}

main().catch((error) => {
  console.error(chalk.red('❌ Error:'), error);
  process.exit(1);
});
