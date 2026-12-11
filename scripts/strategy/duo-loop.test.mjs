import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { unlinkSync } from 'node:fs';
import { once } from 'node:events';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import test from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const scriptUrl = pathToFileURL(path.join(root, 'scripts', 'strategy', 'duo-loop.mjs')).href;
let importSequence = 0;

async function withSidecar(handler, callback) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const previousUrl = process.env.BYEBUT_SIDECAR_URL;
  process.env.BYEBUT_SIDECAR_URL = `http://127.0.0.1:${server.address().port}`;

  try {
    const { runDuoLoop } = await import(`${scriptUrl}?test=${++importSequence}`);
    return await callback(runDuoLoop);
  } finally {
    if (previousUrl === undefined) delete process.env.BYEBUT_SIDECAR_URL;
    else process.env.BYEBUT_SIDECAR_URL = previousUrl;
    if (server.listening) await new Promise((resolve) => server.close(resolve));
  }
}

function respond(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(value));
}

test('sends the selected pair, planning goal, and verifier-specific parameters', async () => {
  let submitted;
  await withSidecar(async (request, response) => {
    if (request.method === 'GET' && request.url === '/api/v1/subagents/duo/pairs') {
      respond(response, 200, {
        pairs: [
          // Shape real de /duo/pairs: verifiers son objetos {agent,...}
          { name: 'plan-verify', task_types: ['duo_plan'], verifiers: [{ agent: 'RepoInspectorAgent' }] },
          { name: 'analysis-duo', task_types: ['duo_analysis'], verifiers: [{ agent: 'RepoInspectorAgent' }] },
        ],
      });
      return;
    }
    if (request.method === 'POST' && request.url === '/api/v1/subagents/duo') {
      let raw = '';
      for await (const chunk of request) raw += chunk;
      submitted = JSON.parse(raw);
      respond(response, 202, { task_id: submitted.task_id, status: 'running' });
      return;
    }
    if (request.method === 'GET' && request.url.startsWith('/api/v1/subagents/tasks/')) {
      respond(response, 200, {
        task_id: 'duo-test-task',
        status: 'completed',
        response: { success: true, result: { converged: true, final_verdict: 'approve' } },
      });
      return;
    }
    respond(response, 404, { error: 'not found' });
  }, async (runDuoLoop) => {
    let reportPath;
    try {
      const report = await runDuoLoop({
        pairName: 'analysis-duo',
        instruction: 'Analizar el contrato del Duo.',
        maxRounds: 1,
        parameters: {
          target_path: 'rust-autonomous-sidecar/src/subagents/duo',
          paths: ['rust-autonomous-sidecar/src/subagents/duo'],
          pattern: 'DuoOrchestrator|verifier_param_overrides',
          regex_mode: true,
        },
      });
      reportPath = report.reportPath;

      assert.equal(report.status, 'completed');
      assert.equal(submitted.task_type, 'duo_analysis');
      assert.equal(submitted.parameters.goal, 'Analizar el contrato del Duo.');
      assert.equal(submitted.parameters.target_path, 'rust-autonomous-sidecar/src/subagents/duo');
      assert.deepEqual(submitted.parameters.paths, ['rust-autonomous-sidecar/src/subagents/duo']);
      assert.equal(submitted.parameters.pattern, 'DuoOrchestrator|verifier_param_overrides');
      assert.equal(submitted.parameters.require_match, true);
      assert.equal(submitted.parameters.duo.pair, 'analysis-duo');
      assert.equal(submitted.parameters.duo.max_rounds, 1);
    } finally {
      if (reportPath) unlinkSync(reportPath);
    }
  });
});

test('requires a scoped pattern for pairs that use RepoInspectorAgent', async () => {
  let executionSubmitted = false;
  await withSidecar(async (request, response) => {
    if (request.method === 'GET' && request.url === '/api/v1/subagents/duo/pairs') {
      respond(response, 200, {
        pairs: [{ name: 'plan-verify', task_types: ['duo_plan'], verifiers: [{ agent: 'RepoInspectorAgent' }] }],
      });
      return;
    }
    if (request.method === 'POST' && request.url === '/api/v1/subagents/duo') executionSubmitted = true;
    respond(response, 404, { error: 'not found' });
  }, async (runDuoLoop) => {
    await assert.rejects(runDuoLoop({ pairName: 'plan-verify' }), /parameters\.pattern y parameters\.paths/);
    assert.equal(executionSubmitted, false);
  });
});

test('rejects unknown pair names instead of silently running a different pair', async () => {
  let executionSubmitted = false;
  await withSidecar(async (request, response) => {
    if (request.method === 'GET' && request.url === '/api/v1/subagents/duo/pairs') {
      respond(response, 200, { pairs: [{ name: 'analysis-duo', task_types: ['duo_analysis'] }] });
      return;
    }
    if (request.method === 'POST' && request.url === '/api/v1/subagents/duo') executionSubmitted = true;
    respond(response, 404, { error: 'not found' });
  }, async (runDuoLoop) => {
    await assert.rejects(runDuoLoop({ pairName: 'missing-pair' }), /Par dúo desconocido o no disponible/);
    assert.equal(executionSubmitted, false);
  });
});
