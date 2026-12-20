import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { appendProposal, synthesizePublicPattern } from './public-pattern-loop.mjs';

const sourceText =
  'A long public-source observation describes a workflow that lets people compare options before committing, reducing uncertainty without forcing a premature decision.';

function fakeFetch({ synthesis, sourceData = sourceText } = {}) {
  const calls = [];
  const responses = [
    {
      ok: true,
      status: 200,
      body: {
        sources: [{
          name: 'Public research source',
          provider: 'fixture-provider',
          url: 'https://api.github.com/repos/octocat/Hello-World',
          retrieval_date: '2026-12-20T12:00:00Z',
          data_points: [sourceData],
        }],
      },
    },
    {
      ok: true,
      status: 200,
      body: {
        choices: [{ message: { content: JSON.stringify(synthesis) } }],
      },
    },
  ];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    const response = responses.shift();
    return {
      ok: response.ok,
      status: response.status,
      text: async () => JSON.stringify(response.body),
    };
  };
  return { calls, fetchImpl };
}

const validSynthesis = {
  pattern: 'Previews before a decision can reduce uncertainty in complex flows.',
  rationale: 'A reversible first step helps users understand trade-offs early.',
  original_adaptation: 'Offer a small, testable preview tailored to the current ByeBut workflow.',
  testable_hypothesis: 'A preview increases successful completion without raising abandonment.',
  implementation_outline: ['Choose one flow', 'Add a preview state', 'Measure completion'],
};

test('research is read-only and the staged proposal stores citations, not source text', async () => {
  const { calls, fetchImpl } = fakeFetch({ synthesis: validSynthesis });
  const proposal = await synthesizePublicPattern({
    query: 'reversible previews in product onboarding',
    fetchImpl,
    researchUrl: 'http://127.0.0.1:8087',
    llmUrl: 'http://127.0.0.1:8092',
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].body.learn, false);
  assert.equal(calls[0].body.interpret, false);
  assert.equal(calls[0].body.mode, 'fast');
  assert.equal(proposal.status, 'awaiting_implementation');
  assert.equal(proposal.sources[0].url, 'https://api.github.com/repos/octocat/Hello-World');
  assert.equal(JSON.stringify(proposal).includes(sourceText), false);
  assert.equal(proposal.query_sha256.length, 64);
  assert.equal(JSON.stringify(proposal).includes('reversible previews in product onboarding'), false);
});

test('sends sidecar and product credentials only to their configured local services', async () => {
  const { calls, fetchImpl } = fakeFetch({ synthesis: validSynthesis });
  const proposal = await synthesizePublicPattern({
    query: 'reversible previews in product onboarding',
    fetchImpl,
    researchUrl: 'http://127.0.0.1:8087',
    llmUrl: 'http://127.0.0.1:8092',
    auth: {
      sidecarKey: 'test-sidecar-key',
      researchApiKey: 'test-research-key',
      llmApiKey: 'test-llm-key',
    },
  });

  assert.deepEqual(calls[0].options.headers, {
    'Content-Type': 'application/json',
    'x-sidecar-key': 'test-sidecar-key',
    'x-api-key': 'test-research-key',
  });
  assert.deepEqual(calls[1].options.headers, {
    'Content-Type': 'application/json',
    Authorization: 'Bearer test-llm-key',
  });
  assert.equal(JSON.stringify(proposal).includes('test-sidecar-key'), false);
  assert.equal(JSON.stringify(proposal).includes('test-research-key'), false);
  assert.equal(JSON.stringify(proposal).includes('test-llm-key'), false);
});

test('rejects source material that the synthesis repeats verbatim', async () => {
  const { fetchImpl } = fakeFetch({
    synthesis: {
      ...validSynthesis,
      pattern: sourceText,
    },
  });

  await assert.rejects(
    synthesizePublicPattern({
      query: 'reversible previews in product onboarding',
      fetchImpl,
      researchUrl: 'http://127.0.0.1:8087',
      llmUrl: 'http://127.0.0.1:8092',
    }),
    /reutiliza una frase extensa/,
  );
});

test('reports research-service errors instead of fabricating a proposal', async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 503,
    text: async () => 'service unavailable',
  });

  await assert.rejects(
    synthesizePublicPattern({
      query: 'reversible previews in product onboarding',
      fetchImpl,
      researchUrl: 'http://127.0.0.1:8087',
      llmUrl: 'http://127.0.0.1:8092',
    }),
    /HTTP 503/,
  );
});

test('proposal output is deduplicated and constrained to its research workspace', async () => {
  const { fetchImpl } = fakeFetch({ synthesis: validSynthesis });
  const proposal = await synthesizePublicPattern({
    query: 'reversible previews in product onboarding',
    fetchImpl,
    researchUrl: 'http://127.0.0.1:8087',
    llmUrl: 'http://127.0.0.1:8092',
  });
  const root = mkdtempSync(join(tmpdir(), 'public-pattern-'));
  const output = join(root, 'proposals.jsonl');
  try {
    assert.equal(appendProposal(proposal, output, root), true);
    assert.equal(appendProposal(proposal, output, root), false);
    assert.equal(JSON.parse(readFileSync(output, 'utf8')).proposal_id, proposal.proposal_id);
    assert.throws(() => appendProposal(proposal, resolve(root, '..', 'outside.jsonl'), root), /dentro del workspace/);
  } finally {
    if (existsSync(output)) rmSync(output);
    rmdirSync(root);
  }
});
