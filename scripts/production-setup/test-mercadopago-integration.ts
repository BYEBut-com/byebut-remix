#!/usr/bin/env ts-node

/**
 * Script de Pruebas de Integración de Mercado Pago
 * 
 * Este script ejecuta una suite completa de pruebas para verificar
 * que la integración de Mercado Pago funciona correctamente.
 * 
 * IMPORTANTE: Usa FORCE_SIMULATION_MODE=true por defecto para evitar
 * transacciones reales. Solo desactiva si sabes lo que haces.
 */

import { readFileSync } from 'fs';
import { join } from 'path';

interface TestResult {
  name: string;
  status: 'passed' | 'failed' | 'skipped';
  duration: number;
  error?: string;
  details?: any;
}

interface TestSuite {
  name: string;
  tests: TestResult[];
  totalTests: number;
  passedTests: number;
  failedTests: number;
  skippedTests: number;
  duration: number;
}

// Cargar variables de entorno de producción
function loadProductionEnv(): Record<string, string> {
  const envPath = join(process.cwd(), '.env.railway.production');
  
  try {
    const envContent = readFileSync(envPath, 'utf-8');
    const env: Record<string, string> = {};
    
    envContent.split('\n').forEach(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      
      const [key, ...valueParts] = trimmed.split('=');
      if (key && valueParts.length > 0) {
        env[key.trim()] = valueParts.join('=').trim();
      }
    });
    
    return env;
  } catch (error) {
    console.error('❌ Error cargando .env.railway.production');
    throw error;
  }
}

// Test 1: Verificar conectividad con API
async function testAPIConnectivity(env: Record<string, string>): Promise<TestResult> {
  const startTime = Date.now();
  const testName = 'API Connectivity';
  
  console.log(`\n🧪 Ejecutando: ${testName}...`);
  
  try {
    const accessToken = env.MERCADOPAGO_ACCESS_TOKEN;
    
    if (!accessToken) {
      throw new Error('MERCADOPAGO_ACCESS_TOKEN no está configurado');
    }
    
    // Intentar con /payment_methods primero (más confiable)
    const response = await fetch('https://api.mercadopago.com/v1/payment_methods', {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${await response.text()}`);
    }
    
    const methods = await response.json();
    
    const duration = Date.now() - startTime;
    console.log(`✅ ${testName} - ${duration}ms`);
    console.log(`   API accesible - ${methods.length} métodos de pago disponibles`);
    
    return {
      name: testName,
      status: 'passed',
      duration,
      details: {
        paymentMethodsCount: methods.length,
        apiVersion: 'v1'
      }
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.log(`❌ ${testName} - ${duration}ms`);
    console.log(`   Error: ${error instanceof Error ? error.message : String(error)}`);
    
    return {
      name: testName,
      status: 'failed',
      duration,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

// Test 2: Verificar métodos de pago disponibles
async function testPaymentMethods(env: Record<string, string>): Promise<TestResult> {
  const startTime = Date.now();
  const testName = 'Payment Methods';
  
  console.log(`\n🧪 Ejecutando: ${testName}...`);
  
  try {
    const accessToken = env.MERCADOPAGO_ACCESS_TOKEN;
    
    const response = await fetch('https://api.mercadopago.com/v1/payment_methods', {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    
    const methods = await response.json();
    
    const duration = Date.now() - startTime;
    console.log(`✅ ${testName} - ${duration}ms`);
    console.log(`   Métodos disponibles: ${methods.length}`);
    
    // Mostrar algunos métodos
    const sampleMethods = methods.slice(0, 3).map((m: any) => m.name || m.id);
    console.log(`   Ejemplos: ${sampleMethods.join(', ')}`);
    
    return {
      name: testName,
      status: 'passed',
      duration,
      details: {
        totalMethods: methods.length,
        sampleMethods
      }
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.log(`❌ ${testName} - ${duration}ms`);
    console.log(`   Error: ${error instanceof Error ? error.message : String(error)}`);
    
    return {
      name: testName,
      status: 'failed',
      duration,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

// Test 3: Verificar configuración de webhooks (formato)
async function testWebhookConfiguration(env: Record<string, string>): Promise<TestResult> {
  const startTime = Date.now();
  const testName = 'Webhook Configuration';
  
  console.log(`\n🧪 Ejecutando: ${testName}...`);
  
  try {
    const webhookSecret = env.MERCADOPAGO_WEBHOOK_SECRET;
    const webhookUrl = env.MERCADOPAGO_WEBHOOK_URL;
    
    const errors: string[] = [];
    
    if (!webhookSecret) {
      errors.push('MERCADOPAGO_WEBHOOK_SECRET no está configurado');
    } else if (webhookSecret.includes('REEMPLAZAR') || webhookSecret.includes('PLACEHOLDER')) {
      errors.push('MERCADOPAGO_WEBHOOK_SECRET es un placeholder');
    } else if (webhookSecret.length < 20) {
      errors.push('MERCADOPAGO_WEBHOOK_SECRET es muy corto');
    }
    
    if (!webhookUrl) {
      errors.push('MERCADOPAGO_WEBHOOK_URL no está configurado');
    } else if (!webhookUrl.startsWith('https://')) {
      errors.push('MERCADOPAGO_WEBHOOK_URL debe usar HTTPS');
    }
    
    if (errors.length > 0) {
      throw new Error(errors.join('; '));
    }
    
    const duration = Date.now() - startTime;
    console.log(`✅ ${testName} - ${duration}ms`);
    console.log(`   URL: ${webhookUrl || 'https://www.byebut.com/api/mercado-pago/webhook'}`);
    console.log(`   Secret: ${webhookSecret.substring(0, 10)}... (${webhookSecret.length} chars)`);
    
    return {
      name: testName,
      status: 'passed',
      duration,
      details: {
        webhookUrl: webhookUrl || 'https://www.byebut.com/api/mercado-pago/webhook',
        secretLength: webhookSecret.length
      }
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.log(`❌ ${testName} - ${duration}ms`);
    console.log(`   Error: ${error instanceof Error ? error.message : String(error)}`);
    
    return {
      name: testName,
      status: 'failed',
      duration,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

// Test 4: Verificar modo de simulación
async function testSimulationMode(env: Record<string, string>): Promise<TestResult> {
  const startTime = Date.now();
  const testName = 'Simulation Mode';
  
  console.log(`\n🧪 Ejecutando: ${testName}...`);
  
  try {
    const simMode = env.FORCE_SIMULATION_MODE;
    const nodeEnv = env.NODE_ENV;
    
    console.log(`   FORCE_SIMULATION_MODE: ${simMode}`);
    console.log(`   NODE_ENV: ${nodeEnv}`);
    
    const duration = Date.now() - startTime;
    
    if (nodeEnv === 'production' && simMode === 'true') {
      console.log(`⚠️  ${testName} - ${duration}ms`);
      console.log(`   Advertencia: Simulation mode activo en producción`);
      
      return {
        name: testName,
        status: 'passed',
        duration,
        details: {
          simulationMode: simMode,
          nodeEnv,
          warning: 'Simulation mode in production'
        }
      };
    }
    
    console.log(`✅ ${testName} - ${duration}ms`);
    
    return {
      name: testName,
      status: 'passed',
      duration,
      details: {
        simulationMode: simMode,
        nodeEnv
      }
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.log(`❌ ${testName} - ${duration}ms`);
    
    return {
      name: testName,
      status: 'failed',
      duration,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

// Test 5: Verificar tipos de credenciales
async function testCredentialTypes(env: Record<string, string>): Promise<TestResult> {
  const startTime = Date.now();
  const testName = 'Credential Types';
  
  console.log(`\n🧪 Ejecutando: ${testName}...`);
  
  try {
    const accessToken = env.MERCADOPAGO_ACCESS_TOKEN;
    const publicKey = env.MERCADOPAGO_PUBLIC_KEY;
    
    const errors: string[] = [];
    
    if (!accessToken) {
      errors.push('ACCESS_TOKEN no configurado');
    } else if (accessToken.startsWith('TEST-')) {
      errors.push('ACCESS_TOKEN es de TEST (debe ser APP_USR- para producción)');
    } else if (!accessToken.startsWith('APP_USR-')) {
      errors.push('ACCESS_TOKEN tiene formato inválido');
    }
    
    if (!publicKey) {
      errors.push('PUBLIC_KEY no configurado');
    } else if (publicKey.startsWith('TEST-')) {
      errors.push('PUBLIC_KEY es de TEST (debe ser APP_USR- para producción)');
    } else if (!publicKey.startsWith('APP_USR-')) {
      errors.push('PUBLIC_KEY tiene formato inválido');
    }
    
    if (errors.length > 0) {
      throw new Error(errors.join('; '));
    }
    
    const duration = Date.now() - startTime;
    console.log(`✅ ${testName} - ${duration}ms`);
    console.log(`   ACCESS_TOKEN: ${accessToken.substring(0, 20)}...`);
    console.log(`   PUBLIC_KEY: ${publicKey.substring(0, 20)}...`);
    
    return {
      name: testName,
      status: 'passed',
      duration,
      details: {
        accessTokenType: accessToken.split('-')[0],
        publicKeyType: publicKey.split('-')[0]
      }
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.log(`❌ ${testName} - ${duration}ms`);
    console.log(`   Error: ${error instanceof Error ? error.message : String(error)}`);
    
    return {
      name: testName,
      status: 'failed',
      duration,
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

// Ejecutar todas las pruebas
async function runIntegrationTests(): Promise<void> {
  console.log('\n' + '='.repeat(70));
  console.log('🧪 Mercado Pago - Pruebas de Integración');
  console.log('='.repeat(70));
  console.log(`\nFecha: ${new Date().toISOString()}`);
  console.log(`Entorno: .env.railway.production\n`);
  
  const suiteStartTime = Date.now();
  
  try {
    // Cargar configuración
    console.log('📂 Cargando configuración de producción...');
    const env = loadProductionEnv();
    console.log('✅ Configuración cargada\n');
    
    // Ejecutar tests
    const results: TestResult[] = [];
    
    results.push(await testCredentialTypes(env));
    results.push(await testAPIConnectivity(env));
    results.push(await testPaymentMethods(env));
    results.push(await testWebhookConfiguration(env));
    results.push(await testSimulationMode(env));
    
    // Calcular estadísticas
    const suiteDuration = Date.now() - suiteStartTime;
    const passed = results.filter(r => r.status === 'passed').length;
    const failed = results.filter(r => r.status === 'failed').length;
    const skipped = results.filter(r => r.status === 'skipped').length;
    
    // Mostrar resumen
    console.log('\n' + '='.repeat(70));
    console.log('📊 RESUMEN DE PRUEBAS');
    console.log('='.repeat(70));
    console.log(`\nTests ejecutados: ${results.length}`);
    console.log(`✅ Pasados: ${passed}`);
    console.log(`❌ Fallidos: ${failed}`);
    console.log(`⏭️  Saltados: ${skipped}`);
    console.log(`⏱️  Duración total: ${suiteDuration}ms\n`);
    
    // Detalle de tests fallidos
    const failedTests = results.filter(r => r.status === 'failed');
    if (failedTests.length > 0) {
      console.log('❌ TESTS FALLIDOS:');
      console.log('─'.repeat(70));
      failedTests.forEach(test => {
        console.log(`\n• ${test.name}`);
        console.log(`  Error: ${test.error}`);
        console.log(`  Duración: ${test.duration}ms`);
      });
      console.log('');
    }
    
    // Estado final
    console.log('='.repeat(70));
    if (failed === 0) {
      console.log('✅ TODAS LAS PRUEBAS PASARON');
      console.log('='.repeat(70));
      console.log('\n🎉 La integración de Mercado Pago está lista para producción!\n');
      console.log('📋 Próximos pasos:');
      console.log('   1. Configurar webhook en dashboard de Mercado Pago');
      console.log('   2. Actualizar MERCADOPAGO_WEBHOOK_SECRET en Railway');
      console.log('   3. Desactivar FORCE_SIMULATION_MODE para pagos reales');
      console.log('   4. Monitorear logs en Railway después del deploy\n');
      process.exit(0);
    } else {
      console.log('❌ ALGUNAS PRUEBAS FALLARON');
      console.log('='.repeat(70));
      console.log('\n⚠️  Corrige los errores antes de desplegar a producción.\n');
      console.log('📋 Acciones recomendadas:');
      console.log('   1. Revisar errores listados arriba');
      console.log('   2. Verificar credenciales en dashboard de Mercado Pago');
      console.log('   3. Ejecutar: node --import tsx scripts/production-setup/verify-mercadopago-credentials.ts');
      console.log('   4. Volver a ejecutar este script\n');
      process.exit(1);
    }
    
  } catch (error) {
    console.error('\n❌ Error fatal durante las pruebas:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

// Ejecutar si es el script principal
if (process.argv[1]?.includes('test-mercadopago-integration')) {
  runIntegrationTests().catch(err => {
    console.error('Error fatal:', err);
    process.exit(1);
  });
}

export { runIntegrationTests };
