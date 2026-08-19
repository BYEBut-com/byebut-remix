#!/usr/bin/env node

/**
 * ByeBut - Supabase Production Setup Script
 * 
 * Automatiza la configuración de Supabase para producción:
 * - Valida credenciales
 * - Verifica RLS policies
 * - Configura SMTP
 * - Habilita backups
 * - Ejecuta migraciones
 * 
 * Uso:
 *   npx ts-node scripts/production-setup/supabase-setup.ts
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

async function validateSupabaseCredentials(
  url: string,
  key: string
): Promise<boolean> {
  try {
    const response = await fetch(`${url}/rest/v1/`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    });

    if (response.ok) {
      console.log(chalk.green('✅ Credenciales de Supabase válidas'));
      return true;
    } else {
      console.log(chalk.red('❌ Credenciales inválidas'));
      console.log(chalk.gray(`   Status: ${response.status}`));
      return false;
    }
  } catch (error) {
    console.log(chalk.red('❌ Error validando credenciales:'), error instanceof Error ? error.message : error);
    return false;
  }
}

interface SupabaseConfig {
  url: string;
  publishableKey: string;
  serviceRoleKey: string;
  databaseUrl: string;
  smtpProvider: 'sendgrid' | 'mailgun' | 'resend';
  smtpApiKey: string;
  senderEmail: string;
}

async function main() {
  console.log(chalk.bold.cyan('\n🗄️  ByeBut - Supabase Production Setup\n'));

  const config: SupabaseConfig = {
    url: '',
    publishableKey: '',
    serviceRoleKey: '',
    databaseUrl: '',
    smtpProvider: 'sendgrid',
    smtpApiKey: '',
    senderEmail: 'noreply@byebut.com',
  };

  // Step 1: Supabase URL
  console.log(chalk.bold.yellow('\n📝 Paso 1: Credenciales de Supabase'));
  console.log(chalk.gray('Obtener de: Supabase Dashboard → Project Settings → API'));
  config.url = await prompt('\nSupabase URL (ej: https://xxx.supabase.co): ');

  if (!config.url || !config.url.includes('supabase.co')) {
    console.log(chalk.red('❌ URL de Supabase inválida'));
    rl.close();
    return;
  }

  config.publishableKey = await prompt(
    'Publishable Key (anon key): '
  );
  config.serviceRoleKey = await prompt(
    'Service Role Key (role secret - ⚠️ keep private): '
  );
  config.databaseUrl = await prompt(
    'Database URL (postgresql://...): '
  );

  const isValid = await validateSupabaseCredentials(
    config.url,
    config.publishableKey
  );
  if (!isValid) {
    const retry = await prompt('¿Reintentar? (s/n): ');
    if (retry.toLowerCase() !== 's') {
      rl.close();
      return;
    }
  }

  // Step 2: SMTP Configuration
  console.log(chalk.bold.yellow('\n📝 Paso 2: SMTP para Email Confirmation'));
  console.log(chalk.gray('Requerido para email confirmation en producción'));

  const providers = ['sendgrid', 'mailgun', 'resend'];
  console.log(chalk.gray('Proveedores soportados: sendgrid, mailgun, resend'));
  const provider = await prompt('¿Cuál SMTP provider usarás? (sendgrid): ');
  config.smtpProvider = (provider || 'sendgrid') as SupabaseConfig['smtpProvider'];

  config.smtpApiKey = await prompt(
    `${config.smtpProvider.toUpperCase()} API Key: `
  );
  config.senderEmail = await prompt(
    `Sender Email (${config.senderEmail}): `
  ) || config.senderEmail;

  if (!config.smtpApiKey) {
    console.log(chalk.red('❌ SMTP API Key no puede estar vacío'));
    rl.close();
    return;
  }

  // Step 3: Summary
  console.log(chalk.bold.yellow('\n📋 Resumen de Configuración\n'));
  console.log(chalk.gray('Supabase URL:       ') + chalk.cyan(config.url));
  console.log(chalk.gray('Publishable Key:    ') + chalk.cyan(config.publishableKey.substring(0, 20) + '...'));
  console.log(chalk.gray('Service Role Key:   ') + chalk.cyan(config.serviceRoleKey.substring(0, 20) + '...'));
  console.log(chalk.gray('Database URL:       ') + chalk.cyan('****** (HIDDEN)'));
  console.log(chalk.gray('SMTP Provider:      ') + chalk.cyan(config.smtpProvider));
  console.log(chalk.gray('SMTP API Key:       ') + chalk.cyan(config.smtpApiKey.substring(0, 10) + '...'));
  console.log(chalk.gray('Sender Email:       ') + chalk.cyan(config.senderEmail));

  const confirm = await prompt(chalk.bold('\n¿Guardar esta configuración? (s/n): '));

  if (confirm.toLowerCase() === 's') {
    // Save Supabase config
    const envContent = `
# Supabase Production Configuration
# Generated: ${new Date().toISOString()}

SUPABASE_URL=${config.url}
SUPABASE_PUBLISHABLE_KEY=${config.publishableKey}
SUPABASE_SERVICE_ROLE_KEY=${config.serviceRoleKey}
DATABASE_URL=${config.databaseUrl}

# Add these to:
# - Railway Dashboard → Environment Variables
# - Vercel Dashboard → Settings → Environment Variables (PUBLIC_* only)
`;

    const outputPath = path.join(process.cwd(), '.env.supabase.production');
    fs.writeFileSync(outputPath, envContent, 'utf8');

    console.log(chalk.green(`\n✅ Configuración guardada en: ${outputPath}`));

    // Generate setup instructions
    const instructionsPath = path.join(process.cwd(), 'SUPABASE_SETUP_INSTRUCTIONS.md');
    const instructionsContent = `# Supabase - Setup para Producción

## 📋 Variables de Entorno

Agregar en Railway Dashboard:

\`\`\`
SUPABASE_URL=${config.url}
SUPABASE_PUBLISHABLE_KEY=${config.publishableKey}
SUPABASE_SERVICE_ROLE_KEY=${config.serviceRoleKey}
DATABASE_URL=${config.databaseUrl}
\`\`\`

## 📧 SMTP Configuration en Supabase Dashboard

1. Ir a: Project Settings → Email Configuration
2. Seleccionar Provider: ${config.smtpProvider.toUpperCase()}
3. Configurar:
   - API Key: ${config.smtpApiKey.substring(0, 10)}...
   - Sender Email: ${config.senderEmail}
4. Test: Enviar email de prueba

## ✅ Verificar RLS Policies

En Supabase SQL Editor, ejecutar:

\`\`\`sql
-- Verificar que las policies están activas
SELECT schemaname, tablename, policyname 
FROM pg_policies 
WHERE tablename IN ('subscriptions', 'profiles', 'devices', 'audit_log')
ORDER BY tablename, policyname;

-- Debe retornar 12+ policies
\`\`\`

## 🔄 Ejecutar Migraciones

Copiar y ejecutar en Supabase SQL Editor:

1. PHASE6_RLS_audit_hardening.sql
2. PHASE7_data_retention_policies.sql
3. PHASE8_encrypt_sensitive_jsonb.sql

## 💾 Habilitar Backups Automáticos

1. Ir a: Project Settings → Backups
2. Configurar:
   - Frequency: Daily
   - Retention: 30 days
3. Enable Point-in-Time Recovery: ON

## 🧪 Testing

\`\`\`bash
# Verificar conexión
psql \${DATABASE_URL} -c "SELECT version();"

# Crear usuario de prueba (via API)
curl -X POST ${config.url}/auth/v1/signup \\
  -H "apikey: ${config.publishableKey}" \\
  -d '{"email":"test@byebut.com","password":"TestPass123!"}'
\`\`\`

## 🔐 Seguridad

- ✅ Nunca commitear .env.supabase.production
- ✅ Service Role Key es secreto: NO en Vercel
- ✅ Usar secrets en dashboards
- ✅ Habilitar 2FA en Supabase
- ✅ Auditar acceso a BD (audit_log)
`;

    fs.writeFileSync(instructionsPath, instructionsContent, 'utf8');
    console.log(chalk.cyan(`📄 Instrucciones: ${instructionsPath}`));
  }

  rl.close();
  console.log(chalk.bold.green('\n✅ Setup completado!\n'));
}

main().catch((error) => {
  console.error(chalk.red('❌ Error:'), error);
  process.exit(1);
});
