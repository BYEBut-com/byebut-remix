import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { checkContractRequest, repairInstruction } from './delegate-verify-loop.mjs';
import { compressSpec } from './compress-spec.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('contract self-check validates task type and write scope before dispatch', () => {
  const contracts = {
    contracts: [
      {
        agent: 'CodeGenerationAgent',
        task_types: ['code_generation'],
        write_scope: 'workspace_write',
        inputs: ['allowed_files', 'parameters.evidence_files (solo lectura)'],
        parameter_fields: ['instruction', 'allowed_files', 'evidence_files'],
        env_vars: ['BYEBUT_CODEGEN_MODEL'],
      },
    ],
  };
  const valid = checkContractRequest(contracts, {
    agent_name: 'CodeGenerationAgent',
    task_type: 'code_generation',
    parameters: { allowed_files: [{ path: 'src/example.js' }], evidence_files: ['docs/spec.md'] },
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.checks.env_vars, 'available');
  assert.equal(valid.checks.input_schema, 'verified');

  const invalidType = checkContractRequest(contracts, {
    agent_name: 'CodeGenerationAgent',
    task_type: 'verify',
    parameters: { allowed_files: [{ path: 'src/example.js' }] },
  });
  assert.ok(invalidType.errors.some((error) => error.includes('task_type=verify')));

  const invalidWrite = checkContractRequest(contracts, {
    agent_name: 'CodeGenerationAgent',
    task_type: 'code_generation',
    parameters: { allowed_files: [] },
  });
  assert.ok(invalidWrite.errors.some((error) => error.includes('allowed_files')));

  const unsafeWrite = checkContractRequest(contracts, {
    agent_name: 'CodeGenerationAgent',
    task_type: 'code_generation',
    parameters: { allowed_files: [{ path: '../outside.js' }] },
  });
  assert.ok(unsafeWrite.errors.some((error) => error.includes('workspace')));

  const invalidField = checkContractRequest(contracts, {
    agent_name: 'CodeGenerationAgent',
    task_type: 'code_generation',
    parameters: { allowed_files: [{ path: 'src/example.js' }], invented_field: true },
  });
  assert.ok(invalidField.errors.some((error) => error.includes('invented_field')));

  const invalidEnv = checkContractRequest(contracts, {
    agent_name: 'CodeGenerationAgent',
    task_type: 'code_generation',
    required_env_vars: ['MISSING_SECRET'],
    parameters: { allowed_files: [{ path: 'src/example.js' }] },
  });
  assert.ok(invalidEnv.errors.some((error) => error.includes('MISSING_SECRET')));
});

test('contract self-check reports unexposed environment-variable schema instead of assuming it', () => {
  const checked = checkContractRequest({
    contracts: [{
      agent: 'SomeAgent',
      task_types: ['run'],
      write_scope: 'read_only',
      inputs: ['query'],
    }],
  }, {
    agent_name: 'SomeAgent',
    task_type: 'run',
    parameters: { query: 'hello' },
    required_env_vars: ['MISSING_SECRET'],
  });
  assert.equal(checked.ok, false);
  assert.match(checked.errors[0], /no publica env_vars verificables/);
});

test('repair instructions preserve the original goal within the delegate byte limit', () => {
  const prompt = repairInstruction('ñ'.repeat(1000), 'Objetivo original '.repeat(200));
  assert.ok(prompt.includes('Objetivo original:'));
  assert.ok(prompt.includes('Objetivo original '));
  assert.ok(Buffer.byteLength(prompt, 'utf8') <= 2048);
});

test('compresses the capability seed under 2048 UTF-8 bytes and preserves its fields', () => {
  const seed = readFileSync(path.join(ROOT, 'config', 'capabilities.seed.json'), 'utf8');
  const digest = compressSpec(seed);

  assert.ok(Buffer.byteLength(digest, 'utf8') <= 2048);
  for (const field of ['system_capabilities', 'verify_agent', 'verify_params', 'patterns']) {
    assert.ok(digest.includes(field), `el digest debe conservar ${field}`);
  }
});

test('spec compression preserves task routing and verifier field names when present', () => {
  const digest = compressSpec(JSON.stringify({
    task_types: ['asset_discovery', 'inventory'],
    verify_agent: 'WiringAuditAgent',
    verify_params: { section: 'summary' },
    constraints: ['never mutate files'],
  }));
  for (const field of ['task_types', 'asset_discovery', 'verify_agent', 'verify_params', 'constraints']) {
    assert.ok(digest.includes(field), `el digest debe conservar ${field}`);
  }
});

test('delegates repair after verification failure, then records verified outcome', { timeout: 30000 }, async () => {
  const suffix = randomUUID();
  const instructionFile = path.join('reports', `delegate-verify-test-${suffix}.txt`);
  const targetFile = path.join('reports', `delegate-verify-test-${suffix}.mjs`);
  const taskCalls = [];
  const repairInstructions = [];
  const recordedOutcomes = [];
  let server;
  let reportFile;
  let failedReportFile;
  let child;
  let stdout = '';

  mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
  writeFileSync(
    path.join(ROOT, instructionFile),
    `# Exporta una constante booleana\n${'- Preservá el contrato task_types y allowed_files.\n'.repeat(100)}`,
    'utf8',
  );

  server = createServer(async (request, response) => {
    let rawBody = '';
    for await (const chunk of request) rawBody += chunk;
    const body = rawBody ? JSON.parse(rawBody) : {};
    const json = (status, data) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(data));
    };

    if (request.method === 'POST' && request.url === '/api/swarm/nervio/event') {
      json(200, { status: 'ok', decisions: [] });
      return;
    }

    if (request.method === 'GET' && request.url === '/api/v1/subagents/contracts') {
      json(200, {
        contracts: [
          {
            agent: 'CodeGenerationAgent',
            task_types: ['code_generation'],
            write_scope: 'workspace_write',
            inputs: ['allowed_files', 'parameters.evidence_files (solo lectura)'],
            parameter_fields: ['instruction', 'allowed_files', 'evidence_files'],
            env_vars: ['BYEBUT_CODEGEN_MODEL'],
          },
          {
            agent: 'ImprovementDiscoveryAgent',
            task_types: ['improvement'],
            write_scope: 'workspace_write',
            parameter_fields: [
              'mode',
              'max_files',
              'max_proposals',
              'min_score',
              'include_reports',
              'dirs',
              'pattern_id',
              'outcome',
              'allowed_files',
            ],
            env_vars: ['BYEBUT_WORKSPACE_ROOT', 'IMPROVEMENT_STATS_PATH'],
          },
        ],
      });
      return;
    }

    if (request.method === 'POST' && request.url === '/api/v1/subagents/execute') {
      if (body.agent_name === 'CodeGenerationAgent') {
        taskCalls.push(body);
        if (taskCalls.length > 1) repairInstructions.push(body.parameters.instruction);
        writeFileSync(
          path.join(ROOT, targetFile),
          taskCalls.length === 1 ? 'export const verified = ;\n' : 'export const verified = true;\n',
          'utf8',
        );
        json(202, { task_id: body.task_id });
        return;
      }
      if (body.agent_name === 'ImprovementDiscoveryAgent') {
        recordedOutcomes.push(body.parameters);
        json(200, { success: true, result: { recorded: true } });
        return;
      }
    }

    if (request.method === 'GET' && request.url.startsWith('/api/v1/subagents/tasks/')) {
      const taskId = decodeURIComponent(request.url.slice('/api/v1/subagents/tasks/'.length));
      const status = taskId.includes('-failed-status-') ? 'failed' : 'completed';
      json(200, { status, result: { success: true, files_written: [targetFile] } });
      return;
    }

    json(404, { error: 'not found' });
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const args = [
      path.join('scripts', 'strategy', 'delegate-codegen.mjs'),
      '--instruction-file', instructionFile,
      '--allowed', targetFile,
      '--rounds', '2',
      '--task-prefix', `dv-test-${suffix}`,
    ];
    child = spawn(process.execPath, args, {
      cwd: ROOT,
      env: {
        ...process.env,
        BYEBUT_SIDECAR_URL: baseUrl,
        BYEBUT_NERVIO_URL: baseUrl,
        SIDECAR_API_KEY: 'test-key',
        BYEBUT_AGENT_VC: 'test',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    const [exitCode] = await once(child, 'close');

    assert.equal(exitCode, 0, `Loop falló.\nstdout:\n${stdout}\nstderr:\n${stderr}`);
    assert.equal(taskCalls.length, 2, 'debe delegar una reparación tras el fallo de verificación');
    assert.ok(Buffer.byteLength(taskCalls[0].parameters.instruction, 'utf8') <= 2048);
    assert.ok(taskCalls[0].parameters.evidence_files.includes(instructionFile));
    assert.match(repairInstructions[0], /REPARACIÓN DELEGADA/);
    assert.match(repairInstructions[0], /Exporta una constante booleana/);
    assert.match(repairInstructions[0], /verificación/);
    assert.equal(recordedOutcomes.length, 1);
    assert.equal(recordedOutcomes[0].pattern_id, 'delegate_verify_loop');
    assert.equal(recordedOutcomes[0].outcome, 'implemented');
    assert.match(stdout, /final_status=success/);

    const reportMatch = stdout.match(/report=(.+)$/m);
    assert.ok(reportMatch, 'debe anunciar la ruta del reporte');
    reportFile = reportMatch[1].trim();
    const report = JSON.parse(readFileSync(reportFile, 'utf8'));
    assert.equal(report.rounds.length, 2);
    assert.equal(report.rounds[0].verify_ok, false);
    assert.equal(report.rounds[1].verify_ok, true);
    assert.equal(report.record_outcome.ok, true);

    let failedStdout = '';
    let failedStderr = '';
    child = spawn(process.execPath, [
      path.join('scripts', 'strategy', 'delegate-verify-loop.mjs'),
      '--instruction-file', instructionFile,
      '--allowed', targetFile,
      '--rounds', '1',
      '--task-prefix', `dv-failed-status-${suffix}`,
    ], {
      cwd: ROOT,
      env: {
        ...process.env,
        BYEBUT_SIDECAR_URL: baseUrl,
        BYEBUT_NERVIO_URL: baseUrl,
        SIDECAR_API_KEY: 'test-key',
        BYEBUT_AGENT_VC: 'test',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.setEncoding('utf8').on('data', (chunk) => { failedStdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { failedStderr += chunk; });
    const [failedExitCode] = await once(child, 'close');
    assert.equal(failedExitCode, 1, `No debe aceptar una tarea fallida.\nstdout:\n${failedStdout}\nstderr:\n${failedStderr}`);
    assert.match(failedStdout, /final_status=failed/);
    const failedReportMatch = failedStdout.match(/report=(.+)$/m);
    assert.ok(failedReportMatch, 'debe anunciar también el reporte de fallo');
    failedReportFile = failedReportMatch[1].trim();
    const failedReport = JSON.parse(readFileSync(failedReportFile, 'utf8'));
    assert.equal(failedReport.rounds[0].verify_ok, false);
    assert.equal(failedReport.record_outcome.ok, true);
    assert.equal(recordedOutcomes[1].outcome, 'failed');
  } finally {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    if (!reportFile) {
      const reportMatch = stdout.match(/report=(.+)$/m);
      if (reportMatch) reportFile = reportMatch[1].trim();
    }
    rmSync(path.join(ROOT, instructionFile), { force: true });
    rmSync(path.join(ROOT, targetFile), { force: true });
    if (reportFile) rmSync(reportFile, { force: true });
    if (failedReportFile) rmSync(failedReportFile, { force: true });
  }
});
