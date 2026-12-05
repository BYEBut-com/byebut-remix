import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import path from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { buildRequest, isApproved, parseArgs } from './codegen-with-duo.mjs';

test('builds a namespaced code verification request with the codegen capability', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const tempDir = mkdtempSync(path.join(root, '.tmp-codegen-duo-'));
  const instructionFile = path.relative(root, path.join(tempDir, 'change.txt'));
  writeFileSync(path.join(tempDir, 'change.txt'), 'Implementa el cambio');
  try {
    const options = parseArgs([
      '--instruction-file',
      instructionFile,
      '--allowed',
      'src\\first.js,src\\second.js',
      '--task',
      'codegen-test',
    ]);
    const request = buildRequest(options, 'Implementa el cambio');

    assert.equal(request.task_type, 'duo_code_verification');
    assert.equal(request.required_capability, 'local_code_generation');
    assert.equal(request.parameters.instruction, 'Implementa el cambio');
    assert.deepEqual(request.parameters.allowed_files, [
      { path: 'src\\first.js', mode: 'Create' },
      { path: 'src\\second.js', mode: 'Create' },
    ]);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('only reports completed and converged approve outcomes as successful', () => {
  assert.equal(
    isApproved({
      status: 'completed',
      response: { success: true, result: { converged: true, final_verdict: 'approve' } },
    }),
    true
  );
  assert.equal(
    isApproved({
      status: 'completed',
      response: { success: true, result: { converged: false, final_verdict: 'revise_exhausted' } },
    }),
    false
  );
  assert.equal(
    isApproved({
      status: 'failed',
      response: { success: false, result: { converged: true, final_verdict: 'approve' } },
    }),
    false
  );
});

test(
  'dispatches the codegen task to Duo and exits only after approval',
  { timeout: 15000 },
  async () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    const tempDir = mkdtempSync(path.join(root, '.tmp-codegen-duo-'));
    const instructionPath = path.join(tempDir, 'change.txt');
    const relativeInstructionPath = path.relative(root, instructionPath);
    const scriptPath = path.join(root, 'scripts', 'strategy', 'codegen-with-duo.mjs');
    let requestBody;
    const server = createServer(async (request, response) => {
      let raw = '';
      for await (const chunk of request) raw += chunk;
      const json = (status, body) => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(body));
      };

      if (request.method === 'POST' && request.url === '/api/v1/subagents/duo') {
        requestBody = JSON.parse(raw);
        json(202, { task_id: requestBody.task_id, status: 'running' });
        return;
      }
      if (request.method === 'GET' && request.url.startsWith('/api/v1/subagents/tasks/')) {
        json(200, {
          task_id: requestBody.task_id,
          status: 'completed',
          response: {
            success: true,
            result: {
              converged: true,
              final_verdict: 'approve',
              trace_path: '.agents/data/duo/test.json',
            },
          },
        });
        return;
      }
      json(404, { error: 'not found' });
    });

    writeFileSync(instructionPath, 'Genera un módulo de ejemplo.', 'utf8');
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    const child = spawn(
      process.execPath,
      [
        scriptPath,
        '--instruction-file',
        relativeInstructionPath,
        '--allowed',
        'src\\generated-example.js',
        '--task',
        'codegen-duo-test',
      ],
      {
        cwd: root,
        env: {
          ...process.env,
          BYEBUT_SIDECAR_URL: `http://127.0.0.1:${address.port}`,
          BYEBUT_AGENT_VC: 'test',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.setEncoding('utf8').on('data', (chunk) => {
      stderr += chunk;
    });

    try {
      const [exitCode] = await once(child, 'close');
      assert.equal(exitCode, 0, `El runner falló.\nstdout:\n${stdout}\nstderr:\n${stderr}`);
      assert.equal(requestBody.task_type, 'duo_code_verification');
      assert.equal(requestBody.required_capability, 'local_code_generation');
      assert.match(stdout, /final_verdict=approve/);
    } finally {
      if (server.listening) await new Promise((resolve) => server.close(resolve));
      rmSync(tempDir, { recursive: true, force: true });
    }
  }
);
