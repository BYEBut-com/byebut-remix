#!/usr/bin/env ts-node
/**
 * MIGRATION SCRIPT: Migrate to New Configuration System
 * 
 * This script helps migrate from the old hardcoded system to the new
 * YAML-based configuration system.
 * 
 * Usage:
 *   npm run migrate-config
 * 
 * Created: 2026-09-02
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { obtenerConfigPredeterminada } from '../src/config/schema';

const YAML_TEMPLATE_PATH = path.join(__dirname, '../config/valuation_config.yaml.example');
const YAML_OUTPUT_PATH = path.join(__dirname, '../config/valuation_config.yaml');

function main() {
  console.log('🔄 MIGRATION: Hardcoded Values → YAML Configuration\n');
  
  // Paso 1: Verificar si ya existe config
  if (fs.existsSync(YAML_OUTPUT_PATH)) {
    console.log('⚠️  WARNING: valuation_config.yaml already exists.');
    console.log('   To regenerate, delete it first or use --force flag.\n');
    process.exit(0);
  }
  
  // Paso 2: Copiar template
  console.log('📋 Copying template from valuation_config.yaml.example...');
  const template = fs.readFileSync(YAML_TEMPLATE_PATH, 'utf-8');
  fs.writeFileSync(YAML_OUTPUT_PATH, template, 'utf-8');
  console.log('✅ Created: config/valuation_config.yaml\n');
  
  // Paso 3: Validar que se puede cargar
  console.log('🔍 Validating YAML structure...');
  try {
    yaml.load(template);
    console.log('✅ YAML is valid\n');
  } catch (error) {
    console.error('❌ YAML validation failed:', error);
    process.exit(1);
  }
  
  // Paso 4: Generar config predeterminada como JSON de referencia
  console.log('📝 Generating default config JSON for reference...');
  const defaultConfig = obtenerConfigPredeterminada();
  const jsonPath = path.join(__dirname, '../config/default_config_reference.json');
  fs.writeFileSync(jsonPath, JSON.stringify(defaultConfig, null, 2), 'utf-8');
  console.log('✅ Created: config/default_config_reference.json\n');
  
  // Paso 5: Success
  console.log('✨ MIGRATION COMPLETE!\n');
  console.log('Next steps:');
  console.log('  1. Review config/valuation_config.yaml');
  console.log('  2. Adjust values for your specific scenario');
  console.log('  3. Run: npm run valorate -- --config config/valuation_config.yaml\n');
  console.log('📚 Documentation: See config/valuation_config.yaml.example for details\n');
}

main();
