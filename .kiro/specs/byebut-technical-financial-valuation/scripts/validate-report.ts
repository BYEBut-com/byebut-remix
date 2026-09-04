#!/usr/bin/env ts-node
/**
 * REPORT VALIDATION SCRIPT
 * 
 * Validates that a valuation report is still current with the
 * active configuration. Detects stale reports.
 * 
 * Usage:
 *   npm run validate-report -- reports/valuation_report.md
 * 
 * Created: 2026-09-02
 */

import * as path from 'path';
import { cargarMetadata, validarReporte } from '../src/utils/reportMetadata';
import { cargarConfiguración } from '../src/config/loader';

function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.error('❌ ERROR: No report path provided\n');
    console.error('Usage: npm run validate-report -- <report-path>\n');
    console.error('Example: npm run validate-report -- reports/valuation_report.md');
    process.exit(1);
  }
  
  const reportPath = path.resolve(args[0]);
  const configPath = args[1] || path.join(process.cwd(), 'config/valuation_config.yaml');
  
  console.log('🔍 REPORT VALIDATION\n');
  console.log(`Report: ${reportPath}`);
  console.log(`Config: ${configPath}\n`);
  
  // Cargar metadata del reporte
  console.log('📖 Loading report metadata...');
  const metadata = cargarMetadata(reportPath);
  
  if (!metadata) {
    console.error('❌ ERROR: No metadata found for this report.');
    console.error('   This report was generated with an old version of the tool.');
    console.error('   Please regenerate the report to include metadata.\n');
    process.exit(1);
  }
  
  console.log(`✅ Metadata loaded (Report ID: ${metadata.reportId})\n`);
  
  // Cargar configuración actual
  console.log('⚙️  Loading current configuration...');
  const currentConfig = cargarConfiguración(configPath);
  console.log('✅ Configuration loaded\n');
  
  // Validar reporte
  console.log('🔎 Validating report against current configuration...\n');
  const validation = validarReporte(metadata, currentConfig);
  
  if (validation.isValid) {
    console.log('✅ REPORT IS VALID\n');
    console.log('   The report is up-to-date with the current configuration.');
    console.log(`   ${validation.recommendation}\n`);
    process.exit(0);
  } else {
    console.log('⚠️  REPORT IS STALE\n');
    console.log('   The configuration has changed since this report was generated.\n');
    console.log('   Changes detected:');
    validation.changes.forEach(change => console.log(`     - ${change}`));
    console.log('');
    console.log(`   ${validation.recommendation}\n`);
    console.log('   To update, run:');
    console.log(`     npm run valorate -- --config ${configPath}\n`);
    process.exit(2);
  }
}

main();
