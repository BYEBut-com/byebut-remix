#!/usr/bin/env ts-node

/**
 * Script para validar que el entorno esté configurado de forma segura
 * Verifica que no haya secretos hardcodeados y que todas las variables estén presentes
 */

import { existsSync, readFileSync } from 'fs';
import { glob } from 'glob';
import { join } from 'path';
import { config } from 'dotenv';
import { fileURLToPath } from 'url';

// Cargar variables de entorno
config();

interface ValidationResult {
  passed: boolean;
  message: string;
  severity: 'error' | 'warning' | 'info';
}

class EnvironmentValidator {
  private results: ValidationResult[] = [];

  addResult(
    message: string,
    passed: boolean,
    severity: 'error' | 'warning' | 'info' = 'error'
  ): void {
    this.results.push({ message, passed, severity });
  }

  async validateRequiredEnvironmentVariables(): Promise<void> {
    const requiredVars = [
      'SUPABASE_URL',
      'SUPABASE_SERVICE_ROLE_KEY',
      'JWT_SECRET',
      'MERCADOPAGO_ACCESS_TOKEN',
      'MERCADOPAGO_PUBLIC_KEY',
      'SENDGRID_API_KEY',
    ];

    console.log('🔍 Validando variables de entorno requeridas...');

    for (const varName of requiredVars) {
      const value = process.env[varName];
      if (!value) {
        this.addResult(`Variable ${varName} no está definida`, false);
      } else if (
        value.includes('placeholder') ||
        value.includes('change-me') ||
        value.includes('your_')
      ) {
        this.addResult(`Variable ${varName} contiene placeholder, no un valor real`, false);
      } else {
        this.addResult(`Variable ${varName} está configurada correctamente`, true, 'info');
      }
    }
  }

  async validateJWTSecret(): Promise<void> {
    console.log('🔐 Validando JWT_SECRET...');

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      this.addResult('JWT_SECRET no está definido', false);
      return;
    }

    if (jwtSecret.includes('dev-secret') || jwtSecret.includes('change-in-production')) {
      this.addResult(
        'JWT_SECRET contiene valor de desarrollo, debe ser cambiado para producción',
        false
      );
    } else if (jwtSecret.length < 32) {
      this.addResult('JWT_SECRET es demasiado corto (mínimo 32 caracteres)', false);
    } else {
      this.addResult('JWT_SECRET tiene longitud adecuada', true, 'info');
    }
  }

  async validateMercadoPagoCredentials(): Promise<void> {
    console.log('💳 Validando credenciales de Mercado Pago...');

    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
    const publicKey = process.env.MERCADOPAGO_PUBLIC_KEY;

    if (accessToken && accessToken.startsWith('TEST-')) {
      this.addResult('MERCADOPAGO_ACCESS_TOKEN es de TEST, no de producción', false);
    } else if (accessToken && accessToken.startsWith('APP_USR-')) {
      this.addResult('MERCADOPAGO_ACCESS_TOKEN parece ser de producción', true, 'info');
    }

    if (publicKey && publicKey.startsWith('TEST-')) {
      this.addResult('MERCADOPAGO_PUBLIC_KEY es de TEST, no de producción', false);
    } else if (publicKey && publicKey.startsWith('APP_USR-')) {
      this.addResult('MERCADOPAGO_PUBLIC_KEY parece ser de producción', true, 'info');
    }
  }

  async scanForHardcodedSecrets(): Promise<void> {
    console.log('🔍 Escaneando archivos por secretos hardcodeados...');

    const patterns = [
      /https:\/\/[a-z]+\.supabase\.co/g,
      /APP_USR-[A-Za-z0-9-]+/g,
      /TEST-[A-Za-z0-9-]+/g,
      /SG\.[A-Za-z0-9_-]+/g,
      /sk_[a-z]+_[A-Za-z0-9]+/g, // Stripe keys
      /pk_[a-z]+_[A-Za-z0-9]+/g, // Stripe publishable keys
    ];

    const filesToScan = [
      'server/**/*.ts',
      'server/**/*.js',
      'scripts/**/*.ts',
      'landing-next/**/*.ts',
      'landing-next/**/*.js',
      '*.json',
      '!node_modules/**',
      '!**/target/**',
      '!**/.git/**',
    ];

    try {
      const files = await glob(filesToScan);

      for (const file of files) {
        if (file.includes('node_modules') || file.includes('.git')) continue;

        try {
          const content = readFileSync(file, 'utf-8');

          for (const pattern of patterns) {
            const matches = content.match(pattern);
            if (matches) {
              this.addResult(
                `Posible secreto hardcodeado encontrado en ${file}: ${matches[0].substring(0, 20)}...`,
                false
              );
            }
          }
        } catch (error) {
          // Skip binary files or files that can't be read
        }
      }
    } catch (error) {
      this.addResult('Error escaneando archivos por secretos', false, 'warning');
    }
  }

  async validateSecureConfigurations(): Promise<void> {
    console.log('⚙️ Validando configuraciones de seguridad...');

    // Verificar que ignoreBuildErrors no esté presente
    const nextConfigPath = 'landing-next/next.config.ts';
    if (existsSync(nextConfigPath)) {
      const nextConfig = readFileSync(nextConfigPath, 'utf-8');
      if (nextConfig.includes('ignoreBuildErrors: true')) {
        this.addResult(
          'next.config.ts contiene ignoreBuildErrors: true, esto oculta errores de TypeScript',
          false
        );
      } else {
        this.addResult('next.config.ts no contiene ignoreBuildErrors', true, 'info');
      }
    }

    // Verificar .gitignore
    if (existsSync('.gitignore')) {
      const gitignore = readFileSync('.gitignore', 'utf-8');
      const criticalEntries = ['.env', '.env.*', '.codeium/', 'secrets/'];

      for (const entry of criticalEntries) {
        if (!gitignore.includes(entry)) {
          this.addResult(`.gitignore no incluye ${entry}`, false, 'warning');
        }
      }
    }
  }

  printResults(): void {
    console.log('\n📊 RESULTADO DE LA VALIDACIÓN');
    console.log('==============================\n');

    const errors = this.results.filter((r) => !r.passed && r.severity === 'error');
    const warnings = this.results.filter((r) => !r.passed && r.severity === 'warning');
    const successes = this.results.filter((r) => r.passed);

    if (errors.length > 0) {
      console.log('❌ ERRORES CRÍTICOS:');
      errors.forEach((r) => console.log(`   • ${r.message}`));
      console.log('');
    }

    if (warnings.length > 0) {
      console.log('⚠️  ADVERTENCIAS:');
      warnings.forEach((r) => console.log(`   • ${r.message}`));
      console.log('');
    }

    if (successes.length > 0) {
      console.log('✅ CONFIGURACIONES CORRECTAS:');
      successes.forEach((r) => console.log(`   • ${r.message}`));
      console.log('');
    }

    console.log('📈 RESUMEN:');
    console.log(`   ✅ Exitosos: ${successes.length}`);
    console.log(`   ⚠️  Advertencias: ${warnings.length}`);
    console.log(`   ❌ Errores: ${errors.length}`);

    if (errors.length === 0) {
      console.log('\n🎉 VALIDACIÓN EXITOSA - El entorno está configurado de forma segura');
      process.exit(0);
    } else {
      console.log('\n❌ VALIDACIÓN FALLIDA - Corrige los errores antes de continuar');
      console.log('\n💡 Ejecuta: npm run setup:env para configurar el entorno de forma segura');
      process.exit(1);
    }
  }

  async validate(): Promise<void> {
    console.log('🔐 VALIDACIÓN DE SEGURIDAD DEL ENTORNO');
    console.log('======================================\n');

    await this.validateRequiredEnvironmentVariables();
    await this.validateJWTSecret();
    await this.validateMercadoPagoCredentials();
    await this.scanForHardcodedSecrets();
    await this.validateSecureConfigurations();

    this.printResults();
  }
}

async function main(): Promise<void> {
  const validator = new EnvironmentValidator();
  await validator.validate();
}

const __filename = fileURLToPath(import.meta.url);
const isMain = process.argv[1] === __filename;

if (isMain) {
  main().catch((error) => {
    console.error('❌ Error durante la validación:', error);
    process.exit(1);
  });
}
