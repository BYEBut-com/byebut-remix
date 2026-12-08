import assert from 'node:assert/strict';
import test from 'node:test';
import { auditSmokeProbes, readAuditInputs } from './smoke-probes-audit.mjs';
import { createSmokeProbeStub } from './generate-smoke-probe.mjs';

test('todos los contratos tienen cobertura ejecutable o una sonda de registro explícita', () => {
  const report = auditSmokeProbes(readAuditInputs());

  assert.ok(Array.isArray(report.contracts));
  assert.ok(Array.isArray(report.smokeProbes));
  assert.ok(Array.isArray(report.uncoveredContracts));
  assert.equal(report.contracts.length, 53);
  assert.equal(report.executionProbeAgents.length, 36);
  assert.equal(report.registryProbes.length, 17);
  assert.equal(report.coveredAgents.length, 53);
  assert.deepEqual(report.uncoveredContracts, []);
  assert.deepEqual(report.errors, []);

  assert.ok(report.maintenanceProbes.some((probe) => probe.agent === 'AssetDiscoveryAgent'));
  assert.ok(report.maintenanceProbes.some((probe) => probe.agent === 'RevenueValidatorAgent'));
  for (const agent of ['EnvMeshAgent', 'GapAnalyzerAgent', 'GroundTruthAgent', 'GuardianBriefingAgent']) {
    assert.ok(report.maintenanceProbes.some((probe) => probe.agent === agent));
  }
});

test('una nueva brecha sin perfil seguro sigue bloqueando la auditoría', () => {
  const inputs = readAuditInputs();
  const contractSource = inputs.contractSource.replace(
    'pub fn contract_for',
    `AgentContract {\n        agent: "UnprobedAgent",\n        write_scope: "read_only",\n        task_types: &["inspect"],\n    },\n\npub fn contract_for`,
  );
  const report = auditSmokeProbes({ ...inputs, contractSource });

  assert.ok(report.errors.some((error) => error.includes(
    'UnprobedAgent: sin sonda de ejecución ni razón para sonda de registro',
  )));
});

test('la auditoría rechaza parámetros mal formados en vez de contarlos como sondas válidas', () => {
  const inputs = readAuditInputs();
  const brokenSource = inputs.contractSource.replace(
    'parameters: r#"{"scan_dirs":["scripts/strategy"],"max_files":50}"#',
    'parameters: r#"{"scan_dirs":}"#',
  );
  const report = auditSmokeProbes({ ...inputs, contractSource: brokenSource });

  assert.ok(report.errors.some((error) => error.includes('AssetDiscoveryAgent')));
});

test('la auditoría rechaza sondas de agentes con scope mutante o control de procesos', () => {
  const inputs = readAuditInputs();
  const contractSource = inputs.contractSource.replace(
    'agent: "AutoDiscoveryAgent",\n        task_type: "discover"',
    'agent: "CodeGenerationAgent",\n        task_type: "discover"',
  );
  const report = auditSmokeProbes({ ...inputs, contractSource });

  assert.ok(report.errors.some((error) => error.includes('scope workspace_write')
    && error.includes('sonda no mutante')));
});

test('el generador deriva el tipo de tarea del contrato y marca los parámetros como stub', () => {
  const report = auditSmokeProbes(readAuditInputs());
  const contract = report.contracts.find((entry) => entry.agent === 'CodeGenerationAgent');
  const stub = createSmokeProbeStub(contract);

  assert.match(stub, /agent: "CodeGenerationAgent"/);
  assert.match(stub, /task_type: "code_generation"/);
  assert.match(stub, /parameters: r#"\{\}"#/);
  assert.match(stub, /completar parámetros seguros/);
});

test('detecta sondas duplicadas para el mismo agente', () => {
  const inputs = readAuditInputs();
  const probe = inputs.contractSource.match(
    /SmokeProbe\s*\{\s*agent: "AssetDiscoveryAgent",[\s\S]*?\n    \},/,
  )?.[0];
  assert.ok(probe, 'AssetDiscoveryAgent debe tener una sonda fuente');
  const contractSource = inputs.contractSource.replace(
    'pub fn maintenance_probe_for',
    `${probe}\n\npub fn maintenance_probe_for`,
  );
  const report = auditSmokeProbes({ ...inputs, contractSource });

  assert.ok(report.errors.some((error) => error.includes('AssetDiscoveryAgent')
    && error.includes('más de un catálogo')));
});

test('detecta contratos duplicados en la fuente', () => {
  const inputs = readAuditInputs();
  const contract = inputs.contractSource.match(
    /AgentContract\s*\{\s*agent: "AccessibilityTestAgent",[\s\S]*?\n    \},/,
  )?.[0];
  assert.ok(contract, 'AccessibilityTestAgent debe tener contrato fuente');
  const contractSource = inputs.contractSource.replace(
    'pub fn contract_for',
    `${contract}\n\npub fn contract_for`,
  );
  const report = auditSmokeProbes({ ...inputs, contractSource });

  assert.ok(report.errors.some((error) => error.includes(
    'Contrato inválido o duplicado: AccessibilityTestAgent',
  )));
});