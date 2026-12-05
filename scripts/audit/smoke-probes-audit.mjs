import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONTRACTS_FILE = path.join(ROOT, 'rust-autonomous-sidecar', 'src', 'agent_contracts.rs');
const REGISTRY_DOC = path.join(ROOT, 'docs', 'SUBAGENT_REGISTRY.md');

const REGISTRY_ONLY_REASONS = new Map([
  ['AccessibilityTestAgent', 'Requiere browser y runner axe/Lighthouse; no hay fixture barato.'],
  ['CodeGenerationAgent', 'Puede escribir archivos y requiere capability gate.'],
  ['DocFreshnessAgent', 'Puede escribir reportes o addendums en el workspace.'],
  ['E2ETestAgent', 'Ejecuta Playwright/Cypress y depende de browsers instalados.'],
  ['ImprovementDiscoveryAgent', 'El modo de outcomes persiste stats; el contrato permite escritura.'],
  ['IntegrationTestAgent', 'Puede ejecutar pruebas contra APIs, DB y servicios.'],
  ['PatchAgent', 'Aplica cambios al workspace.'],
  ['PerformanceTestAgent', 'Puede ejecutar pruebas de carga con impacto de recursos.'],
  ['PredictionValidationAgent', 'El flujo default ejecuta cargo check del predictor.'],
  ['SecurityTestAgent', 'La auditoría puede ejecutar scanners sobre el workspace.'],
  ['SemanticReviewAgent', 'Escribe reportes en reports/.'],
  ['ServiceGuardianAgent', 'Incluye operaciones de control/reinicio de servicios.'],
  ['UptimeSentryAgent', 'El contrato permite probes/control de servicios.'],
  ['TestExecutionAgent', 'Puede ejecutar cualquier runner configurado bajo target_path.'],
  ['UnitTestAgent', 'Ejecuta Cargo tests; requiere scope y presupuesto por tarea.'],
  ['WarningCleanerAgent', 'Puede ejecutar clippy --fix y modificar fuentes.'],
  ['WorkspaceWriterAgent', 'Escribe archivos del workspace.'],
]);

function extractSection(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  if (start < 0 || end < 0) {
    throw new Error(`No se pudo encontrar la sección Rust entre "${startMarker}" y "${endMarker}"`);
  }
  return source.slice(start, end);
}

function extractBlocks(source, type) {
  const pattern = new RegExp(`${type}\\s*\\{([\\s\\S]*?)\\n    \\},`, 'g');
  return [...source.matchAll(pattern)].map(([, body]) => body);
}

function readStringField(body, field) {
  return body.match(new RegExp(`${field}:\\s*"([^"]+)"`))?.[1];
}

function readStringArrayField(body, field) {
  const contents = body.match(new RegExp(`${field}:\\s*&\\[(.*?)\\]`, 's'))?.[1] ?? '';
  return [...contents.matchAll(/"([^"]+)"/g)].map(([, value]) => value);
}

function parseContracts(source) {
  const section = extractSection(source, 'pub const CONTRACTS:', 'pub fn contract_for');
  return extractBlocks(section, 'AgentContract').map((body) => ({
    agent: readStringField(body, 'agent'),
    writeScope: readStringField(body, 'write_scope'),
    taskTypes: readStringArrayField(body, 'task_types'),
  }));
}

function parseProbes(source, startMarker, endMarker, catalog) {
  const section = extractSection(source, startMarker, endMarker);
  return extractBlocks(section, 'SmokeProbe').map((body) => {
    const rawParameters = body.match(/parameters:\s*r#"(.*?)"#\s*,/s)?.[1];
    let parameters;
    let parametersError;
    try {
      parameters = JSON.parse(rawParameters);
    } catch (error) {
      parametersError = error.message;
    }

    return {
      agent: readStringField(body, 'agent'),
      taskType: readStringField(body, 'task_type'),
      parameters,
      parametersError,
      catalog,
    };
  });
}

export function readAuditInputs() {
  return {
    contractSource: readFileSync(CONTRACTS_FILE, 'utf8'),
    registryDoc: readFileSync(REGISTRY_DOC, 'utf8'),
  };
}

export function auditSmokeProbes({ contractSource, registryDoc }) {
  const contracts = parseContracts(contractSource);
  const smokeProbes = parseProbes(
    contractSource,
    'pub const SMOKE_PROBES:',
    'pub fn smoke_probe_for',
    'smoke',
  );
  const maintenanceProbes = parseProbes(
    contractSource,
    'pub const MAINTENANCE_PROBES:',
    'pub fn maintenance_probe_for',
    'maintenance',
  );
  const errors = [];
  const contractsByName = new Map();

  for (const contract of contracts) {
    if (!contract.agent || !contract.writeScope || contractsByName.has(contract.agent)) {
      errors.push(`Contrato inválido o duplicado: ${contract.agent ?? '(sin nombre)'}`);
      continue;
    }
    contractsByName.set(contract.agent, contract);
    if (contract.taskTypes.length === 0) {
      errors.push(`${contract.agent}: falta task_type para la sonda de registro`);
    }
  }

  const seenProbes = new Set();
  const coveredAgents = new Set();
  const smokeAgents = new Set();
  const maintenanceAgents = new Set();

  for (const probe of [...smokeProbes, ...maintenanceProbes]) {
    const contract = contractsByName.get(probe.agent);
    if (!contract) {
      errors.push(`${probe.catalog}: probe para agente sin contrato: ${probe.agent ?? '(sin nombre)'}`);
      continue;
    }
    if (seenProbes.has(probe.agent)) {
      errors.push(`${probe.agent}: aparece en más de un catálogo de probes`);
    }
    seenProbes.add(probe.agent);
    coveredAgents.add(probe.agent);
    if (probe.catalog === 'smoke') {
      smokeAgents.add(probe.agent);
    } else {
      maintenanceAgents.add(probe.agent);
    }

    if (!probe.taskType || !contract.taskTypes.includes(probe.taskType)) {
      errors.push(`${probe.agent}: task_type "${probe.taskType ?? ''}" no declarado en su contrato`);
    }
    if (probe.parametersError || !probe.parameters || Array.isArray(probe.parameters)
      || typeof probe.parameters !== 'object') {
      errors.push(
        `${probe.catalog} ${probe.agent}: parameters debe ser un objeto JSON válido`
        + (probe.parametersError ? ` (${probe.parametersError})` : ''),
      );
    }
    if (!['delegates_http', 'read_only', 'llm_generate'].includes(contract.writeScope)) {
      errors.push(`${probe.agent}: scope ${contract.writeScope} no es seguro para una sonda no mutante`);
    }
  }

  const uncoveredAgents = contracts
    .map((c) => c.agent)
    .filter((agent) => !coveredAgents.has(agent));

  const knownAgents = new Set(contractsByName.keys());
  for (const agent of uncoveredAgents) {
    if (!REGISTRY_ONLY_REASONS.has(agent)) {
      errors.push(`${agent}: sin sonda de ejecución ni razón para sonda de registro`);
    }
  }
  for (const agent of REGISTRY_ONLY_REASONS.keys()) {
    if (!knownAgents.has(agent)) {
      errors.push(`Perfil de sonda de registro sin contrato: ${agent}`);
    } else if (!uncoveredAgents.includes(agent)) {
      errors.push(`${agent}: perfil de sonda de registro obsoleto; ya tiene sonda de ejecución`);
    }
  }
  const registryProbes = uncoveredAgents
    .filter((agent) => REGISTRY_ONLY_REASONS.has(agent))
    .map((agent) => ({
      agent,
      taskType: contractsByName.get(agent).taskTypes[0],
      reason: REGISTRY_ONLY_REASONS.get(agent),
    }));
  const allCoveredAgents = new Set([...coveredAgents, ...registryProbes.map((probe) => probe.agent)]);
  const missingProbeCoverage = contracts
    .map((contract) => contract.agent)
    .filter((agent) => !allCoveredAgents.has(agent));

  const documentedProfiles = [...registryDoc.matchAll(/^## Subagent: ([A-Za-z0-9_]+)/gm)]
    .map(([, agent]) => agent);
  const unknownDocumentedAgents = documentedProfiles.filter((agent) => !knownAgents.has(agent));
  for (const agent of unknownDocumentedAgents) {
    errors.push(`docs/SUBAGENT_REGISTRY.md documenta un agente sin contrato: ${agent}`);
  }

  return {
    contracts,
    smokeProbes,
    maintenanceProbes,
    registryProbes,
    executionProbeAgents: Array.from(coveredAgents),
    coveredAgents: Array.from(allCoveredAgents),
    uncoveredAgents: missingProbeCoverage,
    uncoveredContracts: missingProbeCoverage,
    registryOnlyAgents: registryProbes.map((probe) => probe.agent),
    documentedProfiles,
    unknownDocumentedAgents,
    smokeAgents: Array.from(smokeAgents),
    maintenanceAgents: Array.from(maintenanceAgents),
    errors,
  };
}

function main() {
  const report = auditSmokeProbes(readAuditInputs());
  const result = {
    status: report.errors.length === 0 ? 'ok' : 'failed',
    contract_agents: report.contracts.length,
    coverage_agents: report.coveredAgents.length,
    execution_probes: report.smokeProbes.length,
    maintenance_probes: report.maintenanceProbes.length,
    registry_probes: report.registryProbes.length,
    execution_coverage_agents: report.executionProbeAgents.length,
    uncovered_agents: report.uncoveredContracts,
    documented_profiles: report.documentedProfiles.length,
    errors: report.errors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (report.errors.length > 0) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}