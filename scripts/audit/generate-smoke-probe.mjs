import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditSmokeProbes, readAuditInputs } from './smoke-probes-audit.mjs';

function parseArgs(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (!['--agent', '--out'].includes(flag) || !args[index + 1]) {
      throw new Error('Uso: node scripts/audit/generate-smoke-probe.mjs --agent <AgentName> [--out <archivo.rs>]');
    }
    options[flag] = args[index + 1];
    index += 1;
  }
  if (!options['--agent']) {
    throw new Error('Falta --agent <AgentName>');
  }
  return options;
}

export function createSmokeProbeStub(contract) {
  if (!contract?.agent || !contract.taskTypes?.[0]) {
    throw new Error('El contrato necesita agent y al menos un task_type');
  }
  return [
    '// Stub: completar parámetros seguros y validar el scope antes de habilitar.',
    'SmokeProbe {',
    `    agent: "${contract.agent}",`,
    `    task_type: "${contract.taskTypes[0]}",`,
    '    parameters: r#"{}"#,',
    '},',
    '',
  ].join('\n');
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const report = auditSmokeProbes(readAuditInputs());
  const contract = report.contracts.find((entry) => entry.agent === options['--agent']);
  if (!contract) {
    throw new Error(`No existe contrato para ${options['--agent']}`);
  }
  if (report.smokeProbes.some((probe) => probe.agent === contract.agent)) {
    throw new Error(`${contract.agent} ya tiene una sonda de ejecución`);
  }

  const stub = createSmokeProbeStub(contract);
  if (!options['--out']) {
    process.stdout.write(stub);
    return;
  }

  const output = path.resolve(options['--out']);
  mkdirSync(path.dirname(output), { recursive: true });
  writeFileSync(output, stub, { encoding: 'utf8', flag: 'wx' });
  console.log(`stub=${output}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
