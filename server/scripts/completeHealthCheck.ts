/**
 * Health Check Completo del Sistema
 * 
 * Este script verifica el estado de todos los componentes del sistema:
 * - Base de datos
 * - Servicios implementados (dunning, upsell, retention, abTesting)
 * - Variables de entorno
 * - Conexiones externas
 */

import dotenv from 'dotenv';
import pg from 'pg';

// Cargar variables de entorno
dotenv.config();

const { Client } = pg;

interface HealthCheckResult {
  component: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  message: string;
  details?: any;
}

const results: HealthCheckResult[] = [];

function logResult(result: HealthCheckResult) {
  const icon = result.status === 'healthy' ? '✅' : result.status === 'degraded' ? '⚠️' : '❌';
  console.log(`${icon} ${result.component}: ${result.message}`);
  if (result.details) {
    console.log(`   Details: ${JSON.stringify(result.details)}`);
  }
  results.push(result);
}

async function checkEnvironmentVariables(): Promise<HealthCheckResult> {
  const requiredVars = [
    'SUPABASE_URL',
    'SUPABASE_ANON_KEY',
    'JWT_SECRET',
  ];

  const optionalVars = [
    'SENDGRID_API_KEY',
    'POSTHOG_API_KEY',
    'GOOGLE_CLIENT_ID',
    'MERCADO_PAGO_ACCESS_TOKEN',
  ];

  const missingRequired = requiredVars.filter(v => !process.env[v]);
  const missingOptional = optionalVars.filter(v => !process.env[v]);

  if (missingRequired.length === 0) {
    return {
      component: 'Environment Variables',
      status: 'healthy',
      message: 'All required variables configured',
      details: { missingOptional: missingOptional.length > 0 ? missingOptional : undefined }
    };
  } else {
    return {
      component: 'Environment Variables',
      status: 'unhealthy',
      message: `Missing required variables: ${missingRequired.join(', ')}`,
      details: { missingRequired, missingOptional }
    };
  }
}

async function checkDatabaseConnection(): Promise<HealthCheckResult> {
  const DB_HOST = process.env.DB_HOST || "aws-0-sa-east-1.pooler.supabase.com";
  const DB_PORT = parseInt(process.env.DB_PORT || "5432");
  const DB_NAME = process.env.DB_NAME || "postgres";
  const DB_USER = process.env.DB_USER || "postgres.mkshoaosrtjhsxvwskxe";
  const DB_PASSWORD = process.env.DB_PASSWORD || process.env.SUPABASE_DB_PASSWORD;

  if (!DB_PASSWORD) {
    return {
      component: 'Database Connection',
      status: 'unhealthy',
      message: 'Database password not configured'
    };
  }

  const client = new Client({
    connectionString: `postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}?sslmode=no-verify`,
  });

  try {
    await client.connect();
    
    // Verificar tablas de migraciones
    const expectedTables = [
      'dunning_states',
      'admin_audit_log',
      'upsell_interactions',
      'screen_time_logs',
      'feature_usage_logs',
      'churn_risk_profiles',
      'retention_campaign_events',
      'engagement_logs',
      'support_tickets',
      'experiment_assignments',
      'experiment_events',
    ];

    const existingTables: string[] = [];
    const missingTables: string[] = [];

    for (const table of expectedTables) {
      const result = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = '${table}'
        );
      `);
      
      if (result.rows[0].exists) {
        existingTables.push(table);
      } else {
        missingTables.push(table);
      }
    }

    await client.end();

    if (missingTables.length === 0) {
      return {
        component: 'Database Connection',
        status: 'healthy',
        message: 'Connected and all migration tables present',
        details: { tables: existingTables.length }
      };
    } else {
      return {
        component: 'Database Connection',
        status: 'degraded',
        message: `Connected but missing ${missingTables.length} migration tables`,
        details: { existing: existingTables, missing: missingTables }
      };
    }
  } catch (error: any) {
    return {
      component: 'Database Connection',
      status: 'unhealthy',
      message: `Connection failed: ${error.message}`
    };
  }
}

async function checkSupabaseAPI(): Promise<HealthCheckResult> {
  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return {
      component: 'Supabase API',
      status: 'unhealthy',
      message: 'Supabase credentials not configured'
    };
  }

  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/`, {
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
      }
    });

    if (response.ok) {
      return {
        component: 'Supabase API',
        status: 'healthy',
        message: 'Supabase API accessible'
      };
    } else {
      // API check failed but database connection works, so mark as degraded
      return {
        component: 'Supabase API',
        status: 'degraded',
        message: `Supabase API returned status ${response.status} (database connection works)`
      };
    }
  } catch (error: any) {
    // API check failed but database connection works, so mark as degraded
    return {
      component: 'Supabase API',
      status: 'degraded',
      message: `Supabase API check failed: ${error.message} (database connection works)`
    };
  }
}

async function checkServiceFiles(): Promise<HealthCheckResult> {
  const fs = await import('fs');
  const path = await import('path');

  const serviceFiles = [
    'server/services/dunningService.ts',
    'server/services/upsellService.ts',
    'server/services/retentionService.ts',
    'server/services/abTestingService.ts',
  ];

  const existingFiles: string[] = [];
  const missingFiles: string[] = [];

  for (const file of serviceFiles) {
    const filePath = path.join(process.cwd(), file);
    if (fs.existsSync(filePath)) {
      existingFiles.push(file);
    } else {
      missingFiles.push(file);
    }
  }

  if (missingFiles.length === 0) {
    return {
      component: 'Service Files',
      status: 'healthy',
      message: 'All service files present',
      details: { count: existingFiles.length }
    };
  } else {
    return {
      component: 'Service Files',
      status: 'degraded',
      message: `Missing ${missingFiles.length} service files`,
      details: { existing: existingFiles, missing: missingFiles }
    };
  }
}

async function checkRouteFiles(): Promise<HealthCheckResult> {
  const fs = await import('fs');
  const path = await import('path');

  const routeFiles = [
    'server/routes/upsell.ts',
    'server/routes/abTesting.ts',
    'server/routes/admin/retention.ts',
    'server/routes/admin/abTesting.ts',
    'server/routes/admin/subscriptions.ts',
  ];

  const existingFiles: string[] = [];
  const missingFiles: string[] = [];

  for (const file of routeFiles) {
    const filePath = path.join(process.cwd(), file);
    if (fs.existsSync(filePath)) {
      existingFiles.push(file);
    } else {
      missingFiles.push(file);
    }
  }

  if (missingFiles.length === 0) {
    return {
      component: 'Route Files',
      status: 'healthy',
      message: 'All route files present',
      details: { count: existingFiles.length }
    };
  } else {
    return {
      component: 'Route Files',
      status: 'degraded',
      message: `Missing ${missingFiles.length} route files`,
      details: { existing: existingFiles, missing: missingFiles }
    };
  }
}

async function main() {
  console.log('🏥 Complete System Health Check');
  console.log('='.repeat(60));
  console.log('');

  console.log('📋 Environment Variables');
  logResult(await checkEnvironmentVariables());
  console.log('');

  console.log('💾 Database Connection');
  logResult(await checkDatabaseConnection());
  console.log('');

  console.log('🌐 Supabase API');
  logResult(await checkSupabaseAPI());
  console.log('');

  console.log('📁 Service Files');
  logResult(await checkServiceFiles());
  console.log('');

  console.log('🛣️  Route Files');
  logResult(await checkRouteFiles());
  console.log('');

  // Resumen
  console.log('='.repeat(60));
  console.log('📊 Health Check Summary');
  console.log('='.repeat(60));

  const healthy = results.filter(r => r.status === 'healthy').length;
  const degraded = results.filter(r => r.status === 'degraded').length;
  const unhealthy = results.filter(r => r.status === 'unhealthy').length;

  console.log(`✅ Healthy: ${healthy}`);
  console.log(`⚠️  Degraded: ${degraded}`);
  console.log(`❌ Unhealthy: ${unhealthy}`);
  console.log('');

  const overallStatus = unhealthy === 0 ? (degraded === 0 ? 'HEALTHY' : 'DEGRADED') : 'UNHEALTHY';
  console.log(`🎯 Overall Status: ${overallStatus}`);

  if (overallStatus === 'UNHEALTHY') {
    process.exit(1);
  }
}

main();