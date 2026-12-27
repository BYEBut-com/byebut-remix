// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Script para generar reporte de compliance GDPR/LGPD
 *
 * Propósito:
 * - Generar reporte detallado de compliance de retención de datos
 * - Guardar reporte en formato JSON para auditoría
 * - Subir como artifact en GitHub Actions
 *
 * Uso:
 * - Manual: node --import tsx scripts/generate-compliance-report.ts
 * - Automático: GitHub Actions (after retention execution)
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Cargar variables de entorno
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;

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

async function generateComplianceReport() {
  try {
    console.log('📊 Generating GDPR/LGPD compliance report...');

    const { data: report, error } = await supabase.rpc('generate_retention_compliance_report');

    if (error) {
      console.error('❌ Error generating compliance report:', error);
      throw error;
    }

    console.log('✅ Compliance report generated:');
    console.table(report);

    // Guardar reporte en archivo
    const fs = await import('fs');
    const reportPath = 'compliance-report.json';

    const complianceReport = {
      timestamp: new Date().toISOString(),
      generated_by: 'GitHub Actions',
      environment: process.env.NODE_ENV || 'production',
      report,
      summary: {
        total_tables: report.length,
        compliant_tables: report.filter((r: any) => r.compliance_status === 'compliant').length,
        action_required: report.filter((r: any) => r.compliance_status === 'action_required')
          .length,
        non_compliant: report.filter((r: any) => r.compliance_status === 'non_compliant').length,
        tables_not_found: report.filter((r: any) => r.compliance_status === 'table_not_found')
          .length,
      },
    };

    fs.writeFileSync(reportPath, JSON.stringify(complianceReport, null, 2));
    console.log(`📄 Compliance report saved to ${reportPath}`);

    return complianceReport;
  } catch (error) {
    console.error('❌ Error generating compliance report:', error);
    throw error;
  }
}

// Ejecutar el script
generateComplianceReport()
  .then(() => {
    console.log('✅ Compliance report generated successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Compliance report generation failed:', error);
    process.exit(1);
  });
