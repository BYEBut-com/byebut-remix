#!/usr/bin/env ts-node
/**
 * AUDIT TRAIL REPORT GENERATOR
 * 
 * Generates a markdown report of all configuration changes
 * recorded in the audit trail.
 * 
 * Usage:
 *   npm run audit-report
 *   npm run audit-report -- --since 2026-09-01
 *   npm run audit-report -- --methodology DCF
 * 
 * Created: 2026-09-02
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  leerAuditTrail,
  leerAuditTrailPorRango,
  leerCambiosPorMetodología,
  generarReporteAuditTrail,
} from '../src/utils/auditTrail';

function parseArgs() {
  const args = process.argv.slice(2);
  const options: {
    since?: Date;
    until?: Date;
    methodology?: string;
    output?: string;
  } = {};
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--since' && args[i + 1]) {
      options.since = new Date(args[i + 1]);
      i++;
    } else if (args[i] === '--until' && args[i + 1]) {
      options.until = new Date(args[i + 1]);
      i++;
    } else if (args[i] === '--methodology' && args[i + 1]) {
      options.methodology = args[i + 1];
      i++;
    } else if (args[i] === '--output' && args[i + 1]) {
      options.output = args[i + 1];
      i++;
    }
  }
  
  return options;
}

function main() {
  console.log('📊 AUDIT TRAIL REPORT GENERATOR\n');
  
  const options = parseArgs();
  
  // Cargar eventos según filtros
  let eventos;
  
  if (options.methodology) {
    console.log(`🔍 Filtering by methodology: ${options.methodology}`);
    eventos = leerCambiosPorMetodología(options.methodology);
  } else if (options.since || options.until) {
    const desde = options.since || new Date(0);
    const hasta = options.until || new Date();
    console.log(`🔍 Filtering by date range: ${desde.toLocaleDateString()} - ${hasta.toLocaleDateString()}`);
    eventos = leerAuditTrailPorRango(desde, hasta);
  } else {
    console.log('📖 Loading all events...');
    eventos = leerAuditTrail();
  }
  
  if (eventos.length === 0) {
    console.log('ℹ️  No events found matching the criteria.\n');
    process.exit(0);
  }
  
  console.log(`✅ Loaded ${eventos.length} events\n`);
  
  // Generar reporte
  console.log('📝 Generating report...');
  const reporte = generarReporteAuditTrail(eventos);
  
  // Guardar o imprimir
  if (options.output) {
    const outputPath = path.resolve(options.output);
    fs.writeFileSync(outputPath, reporte, 'utf-8');
    console.log(`✅ Report saved to: ${outputPath}\n`);
  } else {
    console.log('\n' + '='.repeat(80) + '\n');
    console.log(reporte);
    console.log('='.repeat(80) + '\n');
  }
  
  // Estadísticas
  console.log('📈 STATISTICS\n');
  
  const severityCounts = {
    high: eventos.filter(e => e.impactAnalysis?.severity === 'high').length,
    medium: eventos.filter(e => e.impactAnalysis?.severity === 'medium').length,
    low: eventos.filter(e => e.impactAnalysis?.severity === 'low').length,
  };
  
  console.log(`   Total changes: ${eventos.length}`);
  console.log(`   High severity: ${severityCounts.high} 🔴`);
  console.log(`   Medium severity: ${severityCounts.medium} 🟡`);
  console.log(`   Low severity: ${severityCounts.low} 🟢`);
  console.log('');
  
  const methodologies = new Set<string>();
  eventos.forEach(e => {
    e.impactAnalysis?.affectedMethodologies.forEach(m => methodologies.add(m));
  });
  
  console.log(`   Methodologies affected: ${Array.from(methodologies).join(', ')}`);
  console.log('');
}

main();
