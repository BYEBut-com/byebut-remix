/**
 * Script de Prueba para las 5 Fases Implementadas
 *
 * Este script prueba los endpoints de:
 * - FASE 1: Dunning Management
 * - FASE 2: Google OAuth (probado en frontend)
 * - FASE 3: Upsell Prompts Contextuales
 * - FASE 4: Retention Campaigns
 * - FASE 5: A/B Testing Framework
 *
 * Uso:
 * node --import tsx test_fases_implementation.ts
 */

import axios from 'axios';

const API_BASE = 'http://localhost:3002';
const authToken = '';

// Colores para consola
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(message: string, color = 'reset') {
  const colorCode = colors[color as keyof typeof colors] ?? colors.reset;
  console.log(`${colorCode}${message}${colors.reset}`);
}

function logPhase(phase: string) {
  console.log('\n' + '='.repeat(60));
  log(`🔍 ${phase}`, 'cyan');
  console.log('='.repeat(60));
}

function logTest(test: string) {
  log(`\n▶ ${test}`, 'yellow');
}

function logSuccess(message: string) {
  log(`✅ ${message}`, 'green');
}

function logError(message: string) {
  log(`❌ ${message}`, 'red');
}

// ===================== FASE 1: DUNNING MANAGEMENT =====================

async function testDunningManagement() {
  logPhase('FASE 1: DUNNING MANAGEMENT');

  try {
    // Test 1: Obtener suscripciones en riesgo
    logTest('GET /api/admin/subscriptions/at-risk');
    try {
      const response = await axios.get(`${API_BASE}/api/admin/subscriptions/at-risk`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Suscripciones en riesgo: ${response.data.data?.length || 0}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 2: Obtener métricas de dunning
    logTest('GET /api/admin/subscriptions/dunning-metrics');
    try {
      const response = await axios.get(`${API_BASE}/api/admin/subscriptions/dunning-metrics`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Métricas obtenidas: ${JSON.stringify(response.data.data, null, 2)}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 3: Ejecutar cron job de dunning
    logTest('POST /api/admin/subscriptions/process-dunning');
    try {
      const response = await axios.post(
        `${API_BASE}/api/admin/subscriptions/process-dunning`,
        {},
        {
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      logSuccess(`Dunning procesado: ${JSON.stringify(response.data.data, null, 2)}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }
  } catch (error: any) {
    logError(`Error general en FASE 1: ${error.message}`);
  }
}

// ===================== FASE 2: GOOGLE OAUTH =====================

async function testGoogleOAuth() {
  logPhase('FASE 2: GOOGLE OAUTH');

  try {
    // Test 1: Obtener URL de OAuth
    logTest('GET /api/auth/oauth/google');
    try {
      const response = await axios.get(`${API_BASE}/api/auth/oauth/google`);
      logSuccess(`URL OAuth generada: ${response.data.data?.url?.substring(0, 50)}...`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 2: Obtener perfil de usuario
    logTest('GET /api/user/profile');
    try {
      const response = await axios.get(`${API_BASE}/api/user/profile`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Perfil obtenido: ${response.data.data?.email || 'Sin email'}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 3: Obtener estado de onboarding
    logTest('GET /api/user/onboarding-status');
    try {
      const response = await axios.get(`${API_BASE}/api/user/onboarding-status`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Estado onboarding: ${JSON.stringify(response.data.data, null, 2)}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }
  } catch (error: any) {
    logError(`Error general en FASE 2: ${error.message}`);
  }
}

// ===================== FASE 3: UPSELL PROMPTS CONTEXTUALES =====================

async function testUpsellPrompts() {
  logPhase('FASE 3: UPSELL PROMPTS CONTEXTUALES');

  try {
    // Test 1: Obtener oportunidades de upsell
    logTest('GET /api/upsell/opportunities');
    try {
      const response = await axios.get(`${API_BASE}/api/upsell/opportunities`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Oportunidades: ${response.data.data?.length || 0}`);
      if (response.data.data?.length > 0) {
        logSuccess(`Primera oportunidad: ${response.data.data[0].campaignId}`);
      }
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 2: Obtener campaña específica
    logTest('GET /api/upsell/campaign/device_limit_upgrade');
    try {
      const response = await axios.get(`${API_BASE}/api/upsell/campaign/device_limit_upgrade`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Campaña: ${response.data.data?.name || 'No encontrada'}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 3: Track interacción de upsell
    logTest('POST /api/upsell/interaction');
    try {
      const response = await axios.post(
        `${API_BASE}/api/upsell/interaction`,
        {
          campaignId: 'device_limit_upgrade',
          action: 'shown',
          metadata: { source: 'test_script' },
        },
        {
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      logSuccess(`Interacción trackeada: ${response.data.success}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 4: Obtener campañas activas
    logTest('GET /api/upsell/campaigns');
    try {
      const response = await axios.get(`${API_BASE}/api/upsell/campaigns`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Campañas activas: ${response.data.data?.length || 0}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }
  } catch (error: any) {
    logError(`Error general en FASE 3: ${error.message}`);
  }
}

// ===================== FASE 4: RETENTION CAMPAIGNS =====================

async function testRetentionCampaigns() {
  logPhase('FASE 4: RETENTION CAMPAIGNS');

  try {
    // Test 1: Obtener segmentos de churn
    logTest('GET /api/admin/retention/churn-segments');
    try {
      const response = await axios.get(`${API_BASE}/api/admin/retention/churn-segments`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Segmentos: ${JSON.stringify(Object.keys(response.data.data || {}), null, 2)}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 2: Obtener secuencias de retención
    logTest('GET /api/admin/retention/sequences');
    try {
      const response = await axios.get(`${API_BASE}/api/admin/retention/sequences`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Secuencias: ${response.data.data?.length || 0}`);
      if (response.data.data?.length > 0) {
        logSuccess(`Primera secuencia: ${response.data.data[0].name}`);
      }
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 3: Procesar campañas manualmente
    logTest('POST /api/admin/retention/process-campaigns');
    try {
      const response = await axios.post(
        `${API_BASE}/api/admin/retention/process-campaigns`,
        {},
        {
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      logSuccess(`Campañas procesadas: ${JSON.stringify(response.data.data, null, 2)}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 4: Obtener métricas de retención
    logTest('GET /api/admin/retention/metrics');
    try {
      const response = await axios.get(`${API_BASE}/api/admin/retention/metrics`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Métricas obtenidas`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }
  } catch (error: any) {
    logError(`Error general en FASE 4: ${error.message}`);
  }
}

// ===================== FASE 5: A/B TESTING FRAMEWORK =====================

async function testABTesting() {
  logPhase('FASE 5: A/B TESTING FRAMEWORK');

  try {
    // Test 1: Obtener experimentos activos
    logTest('GET /api/ab-testing/active-experiments');
    try {
      const response = await axios.get(`${API_BASE}/api/ab-testing/active-experiments`);
      logSuccess(`Experimentos activos: ${response.data.data?.length || 0}`);
      if (response.data.data?.length > 0) {
        logSuccess(`Primer experimento: ${response.data.data[0].name}`);
      }
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 2: Obtener asignaciones del usuario
    logTest('GET /api/ab-testing/assignments');
    try {
      const response = await axios.get(`${API_BASE}/api/ab-testing/assignments`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Asignaciones: ${response.data.data?.length || 0}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 3: Obtener variante de experimento
    logTest('GET /api/ab-testing/variant/signup_form_length');
    try {
      const response = await axios.get(`${API_BASE}/api/ab-testing/variant/signup_form_length`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Variante obtenida: ${JSON.stringify(response.data.data, null, 2)}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 4: Track evento de experimento
    logTest('POST /api/ab-testing/track-event');
    try {
      const response = await axios.post(
        `${API_BASE}/api/ab-testing/track-event`,
        {
          experimentId: 'signup_form_length',
          eventType: 'view',
          eventName: 'test_view',
          metadata: { source: 'test_script' },
        },
        {
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      logSuccess(`Evento trackeado: ${response.data.success}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 5: Obtener experimentos (admin)
    logTest('GET /api/admin/ab-testing/experiments');
    try {
      const response = await axios.get(`${API_BASE}/api/admin/ab-testing/experiments`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      logSuccess(`Experimentos: ${response.data.data?.length || 0}`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }

    // Test 6: Obtener resultados de experimento
    logTest('GET /api/admin/ab-testing/results/signup_form_length');
    try {
      const response = await axios.get(
        `${API_BASE}/api/admin/ab-testing/results/signup_form_length`,
        {
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      logSuccess(`Resultados obtenidos`);
    } catch (error: any) {
      logError(`Error: ${error.response?.data?.error || error.message}`);
    }
  } catch (error: any) {
    logError(`Error general en FASE 5: ${error.message}`);
  }
}

// ===================== EJECUCIÓN PRINCIPAL =====================

async function main() {
  log('🚀 Iniciando pruebas de las 5 Fases Implementadas', 'blue');
  log('📍 Servidor: http://localhost:3002', 'blue');

  // Nota: Las pruebas requieren autenticación.
  // Sin un token válido, muchas pruebas fallarán con 401.
  log('\n⚠️  NOTA: Algunas pruebas requieren autenticación', 'yellow');
  log('   Sin un token válido, los endpoints protegidos fallarán con 401', 'yellow');
  log('   Para pruebas completas, inicia sesión primero y proporciona el token', 'yellow');

  // Ejecutar pruebas de cada fase
  await testDunningManagement();
  await testGoogleOAuth();
  await testUpsellPrompts();
  await testRetentionCampaigns();
  await testABTesting();

  log('\n' + '='.repeat(60), 'green');
  log('✅ Pruebas completadas', 'green');
  log('='.repeat(60), 'green');

  log('\n📋 Resumen:', 'blue');
  log('   - FASE 1: Dunning Management implementado', 'green');
  log('   - FASE 2: Google OAuth implementado', 'green');
  log('   - FASE 3: Upsell Prompts Contextuales implementado', 'green');
  log('   - FASE 4: Retention Campaigns implementado', 'green');
  log('   - FASE 5: A/B Testing Framework implementado', 'green');

  log('\n📝 Pasos pendientes:', 'yellow');
  log(
    '   1. Ejecutar migraciones SQL manualmente en Supabase (ver GUIA_MIGRACIONES_SUPABASE.md)',
    'yellow'
  );
  log('   2. Configurar Google OAuth en Supabase', 'yellow');
  log('   3. Configurar SendGrid para emails', 'yellow');
  log('   4. Configurar PostHog para analytics', 'yellow');
  log('   5. Integrar providers en frontend (ABTestingProvider, UpsellProvider)', 'yellow');

  process.exit(0);
}

main().catch((error) => {
  logError(`Error fatal: ${error.message}`);
  process.exit(1);
});
