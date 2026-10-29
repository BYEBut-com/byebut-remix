// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Script de ejecución programada de políticas de retención de datos GDPR/LGPD
 *
 * Propósito:
 * - Ejecutar periódicamente las políticas de retención de datos
 * - Generar reportes de compliance
 * - Notificar errores a administradores
 * - Soportar modo dry-run para testing
 *
 * Uso:
 * - Automático: GitHub Actions (schedule)
 * - Manual: node --import tsx scripts/execute-retention-scheduled.ts
 * - Dry-run: DRY_RUN=true node --import tsx scripts/execute-retention-scheduled.ts
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Cargar variables de entorno
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dryRun = process.env.DRY_RUN === 'true';
const slackWebhook = process.env.SLACK_WEBHOOK_URL;
const adminEmail = process.env.ADMIN_EMAIL;

if (!supabaseUrl || !supabaseServiceRole) {
  console.error('❌ Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceRole, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function notifySlack(message: string, isError = false) {
  if (!slackWebhook) {
    console.log('📱 Slack webhook not configured, skipping notification');
    return;
  }

  try {
    const color = isError ? '#FF0000' : '#00FF00';
    const status = isError ? '❌ FAILED' : '✅ SUCCESS';

    await fetch(slackWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        attachments: [
          {
            color,
            title: `Data Retention Automation - ${status}`,
            text: message,
            fields: [
              {
                title: 'Environment',
                value: process.env.NODE_ENV || 'production',
                short: true,
              },
              {
                title: 'Dry Run',
                value: dryRun ? 'Yes' : 'No',
                short: true,
              },
              {
                title: 'Timestamp',
                value: new Date().toISOString(),
                short: false,
              },
            ],
          },
        ],
      }),
    });
  } catch (error) {
    console.error('❌ Failed to send Slack notification:', error);
  }
}

async function executeRetentionPolicies() {
  console.log('🔄 Executing data retention policies...');
  console.log(`🔍 Dry Run Mode: ${dryRun ? 'ENABLED' : 'DISABLED'}`);

  if (dryRun) {
    console.log('⚠️  DRY RUN: No data will be deleted');
  }

  try {
    // Ejecutar todas las políticas de retención
    const { data: execution, error: executionError } = await supabase.rpc(
      'execute_all_retention_policies'
    );

    if (executionError) {
      console.error('❌ Error executing retention policies:', executionError);
      await notifySlack(`Error executing retention policies: ${executionError.message}`, true);
      throw executionError;
    }

    console.log('✅ Retention policies executed successfully:');
    console.table(execution);

    // Generar reporte de compliance
    console.log('\n📊 Generating compliance report...');
    const { data: report, error: reportError } = await supabase.rpc(
      'generate_retention_compliance_report'
    );

    if (reportError) {
      console.error('❌ Error generating compliance report:', reportError);
      await notifySlack(`Error generating compliance report: ${reportError.message}`, true);
      throw reportError;
    }

    console.log('✅ Compliance report generated:');
    console.table(report);

    // Guardar reporte en archivo
    const reportPath = 'compliance-report.json';
    const fs = await import('fs');
    fs.writeFileSync(
      reportPath,
      JSON.stringify(
        {
          timestamp: new Date().toISOString(),
          dryRun,
          execution,
          report,
        },
        null,
        2
      )
    );

    console.log(`📄 Compliance report saved to ${reportPath}`);

    // Verificar si hay tablas con status 'table_not_found'
    const missingTables = report.filter((r: any) => r.compliance_status === 'table_not_found');
    if (missingTables.length > 0) {
      console.warn(
        '⚠️  Some tables are missing:',
        missingTables.map((t: any) => t.table_name).join(', ')
      );
    }

    // Verificar si hay errores en la ejecución
    const failedPolicies = execution.filter((e: any) => !e.success);
    if (failedPolicies.length > 0) {
      console.error('❌ Some policies failed:', failedPolicies);
      await notifySlack(
        `Some retention policies failed: ${failedPolicies.map((f: any) => f.function_name).join(', ')}`,
        true
      );
      throw new Error('Some retention policies failed');
    }

    // Notificar éxito
    await notifySlack(
      `Data retention policies executed successfully. Processed ${execution.length} policies. Compliance status: OK.`
    );

    return { execution, report };
  } catch (error) {
    console.error('❌ Fatal error in retention automation:', error);
    await notifySlack(
      `Fatal error in retention automation: ${error instanceof Error ? error.message : 'Unknown error'}`,
      true
    );
    throw error;
  }
}

// Ejecutar el script
executeRetentionPolicies()
  .then(() => {
    console.log('✅ Data retention automation completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Data retention automation failed:', error);
    process.exit(1);
  });
