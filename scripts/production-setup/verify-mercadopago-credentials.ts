#!/usr/bin/env ts-node

/**
 * Script para VERIFICAR credenciales de Mercado Pago en producción
 *
 * Este script NO modifica nada, solo verifica:
 * 1. Credenciales en .env.railway.production son válidas
 * 2. Formato correcto (APP_USR- para producción)
 * 3. Conectividad con la API de Mercado Pago
 * 4. Permisos de la cuenta
 */

import { readFileSync } from 'fs';
import { join } from 'path';

interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  info: string[];
}

async function loadProductionEnv(): Promise<Record<string, string>> {
  console.log('📂 Cargando configuración de producción...\n');

  try {
    const envPath = join(process.cwd(), '.env.railway.production');
    const envContent = readFileSync(envPath, 'utf-8');

    const env: Record<string, string> = {};

    envContent.split('\n').forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;

      const [key, ...valueParts] = trimmed.split('=');
      if (key && valueParts.length > 0) {
        env[key.trim()] = valueParts.join('=').trim();
      }
    });

    return env;
  } catch (error) {
    console.error(
      '❌ Error cargando .env.railway.production:',
      error instanceof Error ? error.message : String(error)
    );
    throw error;
  }
}

async function validateCredentialFormat(env: Record<string, string>): Promise<ValidationResult> {
  const result: ValidationResult = {
    isValid: true,
    errors: [],
    warnings: [],
    info: [],
  };

  console.log('🔍 Validando formato de credenciales...\n');

  // 1. Verificar ACCESS_TOKEN
  const accessToken = env.MERCADOPAGO_ACCESS_TOKEN;
  if (!accessToken) {
    result.errors.push('MERCADOPAGO_ACCESS_TOKEN no está definido');
    result.isValid = false;
  } else if (accessToken.startsWith('TEST-')) {
    result.errors.push('MERCADOPAGO_ACCESS_TOKEN es de TEST (debe ser APP_USR- para producción)');
    result.isValid = false;
  } else if (!accessToken.startsWith('APP_USR-')) {
    result.errors.push(
      `MERCADOPAGO_ACCESS_TOKEN tiene formato inválido: ${accessToken.substring(0, 10)}...`
    );
    result.isValid = false;
  } else {
    result.info.push(`✅ ACCESS_TOKEN formato correcto: ${accessToken.substring(0, 20)}...`);
  }

  // 2. Verificar PUBLIC_KEY
  const publicKey = env.MERCADOPAGO_PUBLIC_KEY;
  if (!publicKey) {
    result.errors.push('MERCADOPAGO_PUBLIC_KEY no está definido');
    result.isValid = false;
  } else if (publicKey.startsWith('TEST-')) {
    result.errors.push('MERCADOPAGO_PUBLIC_KEY es de TEST (debe ser APP_USR- para producción)');
    result.isValid = false;
  } else if (!publicKey.startsWith('APP_USR-')) {
    result.errors.push(
      `MERCADOPAGO_PUBLIC_KEY tiene formato inválido: ${publicKey.substring(0, 10)}...`
    );
    result.isValid = false;
  } else {
    result.info.push(`✅ PUBLIC_KEY formato correcto: ${publicKey.substring(0, 20)}...`);
  }

  // 3. Verificar APP_ID
  const appId = env.MERCADOPAGO_APP_ID;
  if (!appId) {
    result.warnings.push('MERCADOPAGO_APP_ID no está definido (opcional pero recomendado)');
  } else if (!/^\d+$/.test(appId)) {
    result.errors.push(`MERCADOPAGO_APP_ID debe ser numérico: ${appId}`);
    result.isValid = false;
  } else {
    result.info.push(`✅ APP_ID formato correcto: ${appId}`);
  }

  // 4. Verificar USER_ID
  const userId = env.MERCADOPAGO_USER_ID;
  if (!userId) {
    result.warnings.push('MERCADOPAGO_USER_ID no está definido (opcional)');
  } else if (!/^\d+$/.test(userId)) {
    result.errors.push(`MERCADOPAGO_USER_ID debe ser numérico: ${userId}`);
    result.isValid = false;
  } else {
    result.info.push(`✅ USER_ID formato correcto: ${userId}`);
  }

  // 5. Verificar WEBHOOK_SECRET
  const webhookSecret = env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!webhookSecret) {
    result.errors.push('MERCADOPAGO_WEBHOOK_SECRET no está definido (CRÍTICO para producción)');
    result.isValid = false;
  } else if (webhookSecret.includes('REEMPLAZAR') || webhookSecret.includes('PLACEHOLDER')) {
    result.errors.push(
      'MERCADOPAGO_WEBHOOK_SECRET es un placeholder, debe reemplazarse con el valor real del dashboard'
    );
    result.isValid = false;
  } else if (webhookSecret.length < 20) {
    result.warnings.push(
      'MERCADOPAGO_WEBHOOK_SECRET parece ser muy corto (recomendado: 32+ caracteres)'
    );
  } else {
    result.info.push(
      `✅ WEBHOOK_SECRET definido: ${webhookSecret.substring(0, 10)}... (${webhookSecret.length} caracteres)`
    );
  }

  // 6. Verificar FORCE_SIMULATION_MODE
  const simMode = env.FORCE_SIMULATION_MODE;
  if (simMode === 'true') {
    result.warnings.push('FORCE_SIMULATION_MODE=true (desactivar para producción real)');
  } else if (simMode === 'false') {
    result.info.push('✅ FORCE_SIMULATION_MODE=false (modo producción)');
  } else {
    result.warnings.push(`FORCE_SIMULATION_MODE tiene valor inesperado: ${simMode}`);
  }

  return result;
}

async function validateAPIConnectivity(env: Record<string, string>): Promise<ValidationResult> {
  const result: ValidationResult = {
    isValid: true,
    errors: [],
    warnings: [],
    info: [],
  };

  console.log('\n🌐 Verificando conectividad con API de Mercado Pago...\n');

  const accessToken = env.MERCADOPAGO_ACCESS_TOKEN;

  if (!accessToken || !accessToken.startsWith('APP_USR-')) {
    result.errors.push('No se puede validar API sin ACCESS_TOKEN válido');
    result.isValid = false;
    return result;
  }

  try {
    // Test 1: Obtener información de la cuenta
    console.log('   Probando endpoint: GET /users/me');
    const userResponse = await fetch('https://api.mercadopago.com/users/me', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    });

    if (!userResponse.ok) {
      result.errors.push(`Error en /users/me: HTTP ${userResponse.status}`);
      result.isValid = false;

      if (userResponse.status === 401) {
        result.errors.push('ACCESS_TOKEN inválido o expirado');
      }

      return result;
    }

    const userData = await userResponse.json();
    result.info.push(`✅ API conectada exitosamente`);
    result.info.push(`   User ID: ${userData.id}`);
    result.info.push(`   Email: ${userData.email || 'N/A'}`);
    result.info.push(`   Site: ${userData.site_id || 'N/A'}`);
    result.info.push(`   País: ${userData.country_id || 'N/A'}`);

    // Test 2: Verificar permisos de pagos
    console.log('   Probando endpoint: GET /v1/payment_methods');
    const paymentMethodsResponse = await fetch('https://api.mercadopago.com/v1/payment_methods', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    });

    if (paymentMethodsResponse.ok) {
      const methods = await paymentMethodsResponse.json();
      result.info.push(`✅ Permisos de pagos verificados (${methods.length} métodos disponibles)`);
    } else {
      result.warnings.push(
        `Advertencia: No se pudieron obtener métodos de pago (HTTP ${paymentMethodsResponse.status})`
      );
    }
  } catch (error) {
    result.errors.push(
      `Error de conectividad: ${error instanceof Error ? error.message : String(error)}`
    );
    result.isValid = false;
  }

  return result;
}

async function printResults(
  formatResult: ValidationResult,
  apiResult: ValidationResult
): Promise<void> {
  console.log('\n' + '='.repeat(70));
  console.log('📊 RESUMEN DE VALIDACIÓN');
  console.log('='.repeat(70) + '\n');

  // Errores críticos
  const allErrors = [...formatResult.errors, ...apiResult.errors];
  if (allErrors.length > 0) {
    console.log('❌ ERRORES CRÍTICOS:');
    allErrors.forEach((err) => console.log(`   • ${err}`));
    console.log('');
  }

  // Advertencias
  const allWarnings = [...formatResult.warnings, ...apiResult.warnings];
  if (allWarnings.length > 0) {
    console.log('⚠️  ADVERTENCIAS:');
    allWarnings.forEach((warn) => console.log(`   • ${warn}`));
    console.log('');
  }

  // Información
  const allInfo = [...formatResult.info, ...apiResult.info];
  if (allInfo.length > 0) {
    console.log('ℹ️  INFORMACIÓN:');
    allInfo.forEach((info) => console.log(`   ${info}`));
    console.log('');
  }

  // Estado final
  const isValid = formatResult.isValid && apiResult.isValid;

  console.log('='.repeat(70));
  if (isValid) {
    console.log('✅ VALIDACIÓN EXITOSA');
    console.log('='.repeat(70));
    console.log('\n🎉 Las credenciales de Mercado Pago están configuradas correctamente');
    console.log('   y listas para usar en producción.\n');

    if (allWarnings.length > 0) {
      console.log('💡 Revisa las advertencias anteriores antes de desplegar.\n');
    }
  } else {
    console.log('❌ VALIDACIÓN FALLIDA');
    console.log('='.repeat(70));
    console.log('\n⚠️  Corrige los errores antes de desplegar a producción.\n');
    console.log('📋 Pasos recomendados:');
    console.log('   1. Verificar credenciales en: https://www.mercadopago.com/developers/panel');
    console.log('   2. Asegurarse de usar credenciales de PRODUCCIÓN (no TEST)');
    console.log('   3. Configurar WEBHOOK_SECRET desde el dashboard de MP');
    console.log('   4. Volver a ejecutar este script\n');
  }
}

async function main(): Promise<void> {
  console.log('🚀 Verificador de Credenciales de Mercado Pago');
  console.log('='.repeat(70));
  console.log('Archivo: .env.railway.production\n');

  try {
    // 1. Cargar variables de entorno
    const env = await loadProductionEnv();

    // 2. Validar formato de credenciales
    const formatResult = await validateCredentialFormat(env);

    // 3. Validar conectividad con API (solo si el formato es válido)
    let apiResult: ValidationResult = {
      isValid: true,
      errors: [],
      warnings: [],
      info: [],
    };

    if (formatResult.isValid) {
      apiResult = await validateAPIConnectivity(env);
    } else {
      console.log('\n⚠️  Saltando validación de API debido a errores de formato\n');
    }

    // 4. Imprimir resultados
    await printResults(formatResult, apiResult);

    // 5. Exit code según resultado
    const isValid = formatResult.isValid && apiResult.isValid;
    process.exit(isValid ? 0 : 1);
  } catch (error) {
    console.error('\n❌ Error fatal:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

// Ejecutar si es el script principal
if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.includes('verify-mercadopago-credentials')
) {
  main().catch((err) => {
    console.error('Error fatal:', err);
    process.exit(1);
  });
}

// Export para testing
export { validateCredentialFormat, validateAPIConnectivity };
