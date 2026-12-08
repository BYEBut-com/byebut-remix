import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = path.join(ROOT, 'scripts', 'strategy', 'prediction-calibration-loop.mjs');

test('dry-run reads calibration but skips anchor and tune mutations', async () => {
  const methods = [];
  const server = createServer((req, res) => {
    methods.push(`${req.method} ${req.url}`);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({
      predictors: [{ id: 'weak-predictor', win_rate: 0.1 }],
    }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'byebut-calibration-dry-run-'));
  try {
    writeFileSync(path.join(tempDir, '.env'), '');
    const child = spawn(process.execPath, [SCRIPT, '--dry-run'], {
      cwd: tempDir,
      env: {
        ...process.env,
        RUST_PREDICTION_SIDECAR_URL: `http://127.0.0.1:${server.address().port}`,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    const [code] = await once(child, 'close');

    assert.equal(code, 0, stderr || stdout);
    assert.deepEqual(methods, ['GET /api/v1/predictions/calibration/latest']);
    const reportPath = stdout.trim().split(/\r?\n/).at(-1);
    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    assert.equal(report.dry_run, true);
    assert.equal(report.anchor.attempted, false);
    assert.equal(report.tune.attempted, false);
    assert.equal(report.tune.skipped, 'dry_run');
  } finally {
    server.close();
    rmSync(tempDir, { recursive: true, force: true });
  }
});
