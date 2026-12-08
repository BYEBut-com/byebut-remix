import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  buildSubtasks,
  extractCompressedPatterns,
  splitMarkdownSections,
} from './large-spec-workflow.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('splits Markdown headings while ignoring headings inside fenced code', () => {
  const sections = splitMarkdownSections([
    '# First',
    'Requirement: must keep the API stable.',
    '```md',
    '# Not a section',
    '```',
    '# Second',
    'Details.',
  ].join('\n'));

  assert.deepEqual(sections.map((section) => section.heading), ['First', 'Second']);
  assert.match(sections[0].body, /# Not a section/);
});

test('extracts compressed requirements deterministically', () => {
  const markdown = [
    '# API',
    '- Must preserve the public contract.',
    '- Must preserve the public contract.',
    '```text',
    'must ignore code block instructions',
    '```',
  ].join('\n');
  const digest = extractCompressedPatterns(markdown);

  assert.deepEqual(digest.patterns, ['# API', '- Must preserve the public contract.']);
  assert.equal(digest.omitted, 0);
});

test('requires a one-to-one mapping between spec sections and output files', () => {
  const suffix = randomUUID();
  const specFile = path.join('reports', `large-spec-plan-test-${suffix}.md`);
  const markdown = '# API\nCreate one endpoint.\n\n# UI\nCreate one component.';
  const planSections = [
    { heading: 'API', allowed_files: ['reports/example.ts'] },
    { heading: 'UI', allowed_files: ['reports/example.ts'] },
  ];
  mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
  writeFileSync(path.join(ROOT, specFile), markdown, 'utf8');
  try {
    assert.throws(() => buildSubtasks({
      specFile,
      markdown,
      planSections,
    }), /única sección/i);
  } finally {
    rmSync(path.join(ROOT, specFile), { force: true });
  }
});

test('compresses oversized sections while attaching the source spec as evidence', () => {
  const suffix = randomUUID();
  const specFile = path.join('reports', `large-spec-compress-${suffix}.md`);
  const sectionBody = Array.from(
    { length: 28 },
    (_, index) => `- Must preserve requirement ${index} and maintain the public contract.`,
  ).join('\n');
  const markdown = `# API\n${sectionBody}`;
  mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
  writeFileSync(path.join(ROOT, specFile), markdown, 'utf8');
  try {
    const [subtask] = buildSubtasks({
      specFile,
      markdown,
      planSections: [{ heading: 'API', allowed_files: ['reports/compressed-api.ts'] }],
    });
    assert.equal(subtask.section_compressed, true);
    assert.ok(subtask.instruction_bytes <= 2048);
    assert.ok(subtask.evidence_files.includes(specFile));
    assert.match(subtask.instruction, /spec completa está adjunta/);
  } finally {
    rmSync(path.join(ROOT, specFile), { force: true });
  }
});

test('delegates each bounded section with evidence and records outcomes', { timeout: 30000 }, async () => {
  const suffix = randomUUID();
  const specFile = path.join('reports', `large-spec-test-${suffix}.md`);
  const planFile = path.join('reports', `large-spec-plan-${suffix}.json`);
  const evidenceFile = path.join('reports', `large-spec-evidence-${suffix}.md`);
  const outputs = [
    path.join('reports', `large-spec-api-${suffix}.ts`),
    path.join('reports', `large-spec-ui-${suffix}.tsx`),
  ];
  const requests = [];
  let server;
  let reportFile;
  let loopReportFiles = [];
  let stdout = '';

  mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
  const sectionBody = (topic) => [
    `- Must preserve the ${topic} contract and reject invalid input.`,
    `Implementation details for ${topic}. `.repeat(45),
  ].join('\n');
  const spec = `# API\n${sectionBody('API')}\n\n# UI\n${sectionBody('UI')}\n`;
  writeFileSync(path.join(ROOT, specFile), spec, 'utf8');
  writeFileSync(path.join(ROOT, evidenceFile), 'Existing interfaces and type context.', 'utf8');
  writeFileSync(path.join(ROOT, planFile), JSON.stringify({
    sections: [
      { heading: 'API', allowed_files: [outputs[0]] },
      { heading: 'UI', allowed_files: [outputs[1]] },
    ],
  }), 'utf8');
  assert.ok(Buffer.byteLength(spec, 'utf8') > 2048);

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
        contracts: [{
          agent: 'CodeGenerationAgent',
          task_types: ['code_generation'],
          write_scope: 'workspace_write',
          limits: ['Capability large_spec_handling with evidence_files'],
        }],
      });
      return;
    }

    if (request.method === 'POST' && request.url === '/api/v1/subagents/execute') {
      if (body.agent_name === 'ImprovementDiscoveryAgent') {
        json(200, { success: true });
      } else {
        requests.push(body);
        json(202, { task_id: body.task_id });
      }
      return;
    }

    if (request.method === 'GET' && request.url.startsWith('/api/v1/subagents/tasks/')) {
      const taskId = decodeURIComponent(request.url.slice('/api/v1/subagents/tasks/'.length));
      const codegen = requests.find((entry) => entry.task_id === taskId);
      assert.ok(codegen, `no se encontró request para ${taskId}`);
      const files = codegen.parameters.allowed_files.map((entry) => entry.path);
      for (const file of files) {
        const outputPath = path.join(ROOT, file);
        mkdirSync(path.dirname(outputPath), { recursive: true });
        writeFileSync(outputPath, 'export const generated = true;\n', 'utf8');
      }
      json(200, {
        status: 'completed',
        result: { success: true, files_written: files },
      });
      return;
    }
    json(404, { error: 'not found' });
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();

  try {
    const args = [
      path.join('scripts', 'strategy', 'large-spec-workflow.mjs'),
      '--spec-file', specFile,
      '--section-plan', planFile,
      '--evidence-files', evidenceFile,
      '--poll-interval-ms', '10',
      '--task-prefix', `large-spec-test-${suffix}`,
    ];
    const child = spawn(process.execPath, args, {
      cwd: ROOT,
      env: {
        ...process.env,
        BYEBUT_SIDECAR_URL: `http://127.0.0.1:${port}`,
        BYEBUT_NERVIO_URL: `http://127.0.0.1:${port}`,
        SIDECAR_API_KEY: 'test',
        BYEBUT_AGENT_VC: 'test',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    const [exitCode] = await once(child, 'close');

    assert.equal(exitCode, 0, `Workflow falló.\nstdout:\n${stdout}\nstderr:\n${stderr}`);
    assert.equal(requests.length, 2);
    for (const [index, request] of requests.entries()) {
      assert.equal(request.agent_name, 'CodeGenerationAgent');
      assert.equal(request.required_capability, 'large_spec_handling');
      assert.ok(Buffer.byteLength(request.parameters.instruction, 'utf8') <= 2048);
      assert.deepEqual(
        request.parameters.evidence_files.sort(),
        [evidenceFile, specFile].sort(),
      );
      assert.equal(request.parameters.allowed_files.length, 1);
      assert.equal(request.parameters.allowed_files[0].path, outputs[index]);
    }
    assert.match(stdout, /final_status=success/);

    loopReportFiles = [...stdout.matchAll(/^\s*report=(.+)$/gm)]
      .map((match) => match[1].trim());
    const reportMatch = stdout.match(/\[LargeSpecWorkflow\].*report=(.+)$/m);
    assert.ok(reportMatch, 'debe anunciar la ruta del reporte');
    reportFile = reportMatch[1].trim();
    const report = JSON.parse(readFileSync(reportFile, 'utf8'));
    assert.equal(report.proposal.sections.length, 2);
    assert.equal(report.proposal.compressed_patterns_count > 0, true);
    assert.deepEqual(report.results.map((result) => result.heading), ['API', 'UI']);
    assert.ok(report.results.every((result) => result.ok));
  } finally {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    for (const file of [specFile, planFile, evidenceFile, ...outputs]) {
      rmSync(path.join(ROOT, file), { force: true });
    }
    if (!reportFile) {
      const reportMatch = stdout.match(/\[LargeSpecWorkflow\].*report=(.+)$/m);
      if (reportMatch) reportFile = reportMatch[1].trim();
    }
    if (reportFile) rmSync(reportFile, { force: true });
    for (const file of loopReportFiles) rmSync(file, { force: true });
  }
});
