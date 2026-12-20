import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('mission bridge reports sidecar HTTP errors instead of showing an empty queue', { timeout: 10000 }, async (t) => {
  const server = createServer((_request, response) => {
    response.writeHead(503, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: 'temporarily unavailable' }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const address = server.address();
  const child = spawn(process.execPath, ['scripts/mission-bridge.mjs', 'pending'], {
    cwd: ROOT,
    env: {
      ...process.env,
      SIDECAR_URL: `http://127.0.0.1:${address.port}`,
      SIDECAR_API_KEY: 'test-key',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  const [exitCode] = await once(child, 'close');

  assert.notEqual(exitCode, 0);
  assert.match(output, /HTTP 503/);
  assert.match(output, /repair-approvals/);
  assert.doesNotMatch(output, /Sin aprobaciones pendientes/);
});
