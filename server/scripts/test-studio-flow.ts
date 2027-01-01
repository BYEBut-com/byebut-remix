/**
 * Studio Flow Test — Ejecuta el flujo completo sin HTTP
 * Simula: interpret → generate → verify
 */

import { interpretPrompt } from '../services/promptInterpreter.js';
import { GeneratorEngine } from '../services/generatorEngine.js';
import { logger } from '../services/logger.js';

async function testStudioFlow() {
  console.log('=== STUDIO FLOW TEST ===\n');

  // Test 1: Interpret prompt
  console.log('1. Testing /interpret...');
  const prompt =
    'app de turnos para peluquería con reservas online, recordatorios por email y panel del dueño';

  let interpretation: any;
  try {
    interpretation = await interpretPrompt(prompt, {
      region: 'latam',
      style: 'minimalista',
    });

    console.log('✅ Interpret OK');
    console.log('   Source:', interpretation.source);
    console.log('   Blueprint name:', interpretation.blueprint.name);
    console.log('   Pages:', interpretation.blueprint.pages.length);
    console.log('   Endpoints:', interpretation.blueprint.endpoints.length);
    console.log('   Entities:', interpretation.blueprint.entities.length);
    console.log(
      '   Capabilities:',
      interpretation.blueprint.capabilities.map((c: any) => c.id).join(', ')
    );
    console.log('');
  } catch (error) {
    console.error('❌ Interpret failed:', error);
    return;
  }

  // Test 2: Generate app
  console.log('2. Testing /generate...');

  try {
    const files = await GeneratorEngine.generateFromBlueprint(interpretation.blueprint);

    console.log('✅ Generate OK');
    console.log('   Files:', files.size);
    console.log('   File list:', Array.from(files.keys()).slice(0, 10).join(', '));
    console.log('');
  } catch (error) {
    console.error('❌ Generate failed:', error);
    return;
  }

  console.log('=== STUDIO FLOW TEST COMPLETE ===');
}

testStudioFlow().catch(console.error);
