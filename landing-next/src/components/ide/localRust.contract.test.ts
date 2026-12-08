import { afterEach, describe, expect, it, vi } from 'vitest';

import nextConfig from '../../../next.config';
import { ingestLocalRustEvidence } from './localRust';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('ingestLocalRustEvidence', () => {
  it('records only reported connector data as observed evidence', () => {
    const controlPlane = {
      tools: ['filesystem'],
      modes: [
        { id: 'chat', evidence_level: 'observed' },
        { id: 'operator', evidence_level: 'inferred' },
        { id: 'validation', evidence_level: 'validated' },
      ],
      connectors: [
        { id: 'rust-sidecar', kind: 'runtime', source: 'localhost:8080', status: 'online' },
        { id: 'supabase', kind: 'data', source: 'configured-by-environment', status: 'gated' },
      ],
      private_user_data: 'must not enter the evidence summary',
    };

    const summary = ingestLocalRustEvidence(controlPlane, '2026-10-06T12:00:00.000Z');

    expect(summary.readOnly).toBe(true);
    expect(summary.metrics).toEqual({ observed: 2, inferred: 0, proposed: 0, validated: 0 });
    expect(summary.evidence).toEqual([
      {
        subject: 'rust-sidecar',
        level: 'observed',
        source: 'rust-sidecar/control-plane',
        status: 'online',
        observedAt: '2026-10-06T12:00:00.000Z',
      },
      {
        subject: 'supabase',
        level: 'observed',
        source: 'rust-sidecar/control-plane',
        status: 'gated',
        observedAt: '2026-10-06T12:00:00.000Z',
      },
    ]);
    expect(JSON.stringify(summary)).not.toContain('must not enter');
    expect(summary.notes).toHaveLength(2);
  });

  it('does not claim read-only when a mutating capability is reported', () => {
    const summary = ingestLocalRustEvidence({ tools: ['command_executor'] });

    expect(summary.readOnly).toBe(false);
    expect(summary.metrics).toEqual({ observed: 0, inferred: 0, proposed: 0, validated: 0 });
  });

  it('ignores malformed payload data and bounds imported text', () => {
    const summary = ingestLocalRustEvidence({
      tools: ['filesystem', null, 42],
      connectors: [null, 'invalid', { id: 'x'.repeat(200), extra: 'not imported' }],
    });

    expect(summary.connectors).toEqual([
      { id: 'x'.repeat(120), kind: 'connector', status: 'unknown', source: 'local' },
    ]);
    expect(summary.evidence[0].subject).toBe('x'.repeat(120));
  });

  it('routes control-plane through Express before the Rust agent wildcard', async () => {
    const rewrites = await nextConfig.rewrites?.();
    if (!Array.isArray(rewrites)) {
      throw new Error('Expected Next.js rewrites to be an ordered list');
    }

    const controlPlaneIndex = rewrites.findIndex(
      (rewrite) => rewrite.source === '/api/agent/control-plane'
    );
    const rustAgentWildcardIndex = rewrites.findIndex(
      (rewrite) => rewrite.source === '/api/agent/:path*'
    );

    expect(controlPlaneIndex).toBeGreaterThanOrEqual(0);
    expect(rewrites[controlPlaneIndex].destination).toMatch(/\/api\/agent\/control-plane$/);
    expect(rustAgentWildcardIndex).toBeGreaterThan(controlPlaneIndex);
  });

  it('does not rewrite sidecar surfaces directly — they fall through to authenticated Express', async () => {
    vi.stubEnv('RUST_SIDECAR_URL', 'http://127.0.0.1:8188');
    vi.stubEnv('RUST_SIDECAR_CORE_URL', 'http://127.0.0.1:8191');
    const rewrites = await nextConfig.rewrites?.();
    if (!Array.isArray(rewrites)) {
      throw new Error('Expected Next.js rewrites to be an ordered list');
    }

    // Los rewrites directos a sidecars bypaseaban la auth de Express y no
    // podían inyectar x-sidecar-key. analyze/co2/zkp tienen rutas Express
    // autenticadas; udlp/presentation/crypto/blind-relay no tienen callers.
    for (const source of [
      '/api/v1/analyze/:path*',
      '/api/v1/co2/:path*',
      '/api/v1/zkp/:path*',
      '/api/v1/udlp/:path*',
      '/api/v1/presentation/:path*',
      '/api/v1/crypto/:path*',
      '/api/v1/blind-relay/:path*',
    ]) {
      expect(rewrites.find((rewrite) => rewrite.source === source)).toBeUndefined();
    }

    // Solo queda el rewrite al LLM sidecar, que tiene su propio modelo de auth
    // por API key de usuario (x-api-key / Bearer → plan).
    const llmRewrite = rewrites.find((rewrite) => rewrite.source === '/api/llm/:path*');
    expect(llmRewrite?.destination).toMatch(/:8092\/api\/:path\*$|\/api\/:path\*$/);
  });
});
