import { afterEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../../next.config';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Next.js API rewrites', () => {
  it('routes WebAuthn API requests to Express before the Rust catch-all', async () => {
    vi.stubEnv('BACKEND_URL', 'https://backend.example');
    vi.stubEnv('RUST_SIDECAR_URL', 'http://rust.example');

    const rewrites = await nextConfig.rewrites?.();
    const entries = Array.isArray(rewrites)
      ? rewrites
      : rewrites
        ? [
            ...(rewrites.beforeFiles ?? []),
            ...(rewrites.afterFiles ?? []),
            ...(rewrites.fallback ?? []),
          ]
        : [];
    const webAuthnIndex = entries.findIndex(
      ({ source }) => source === '/api/v1/auth/webauthn/:path*'
    );
    const catchAllIndex = entries.findIndex(({ source }) => source === '/api/v1/:path*');
    const webAuthnRewrite = entries.find(
      ({ source }) => source === '/api/v1/auth/webauthn/:path*'
    );

    expect(webAuthnIndex).toBeGreaterThanOrEqual(0);
    expect(catchAllIndex).toBeGreaterThan(webAuthnIndex);
    expect(webAuthnRewrite).toEqual({
      source: '/api/v1/auth/webauthn/:path*',
      destination: 'https://backend.example/api/v1/auth/webauthn/:path*',
    });
  });

  it('routes authenticated DRP requests to the Express proxy before the Rust catch-all', async () => {
    vi.stubEnv('BACKEND_URL', 'https://backend.example');
    vi.stubEnv('RUST_SIDECAR_URL', 'http://rust.example');

    const rewrites = await nextConfig.rewrites?.();
    const entries = Array.isArray(rewrites)
      ? rewrites
      : rewrites
        ? [
            ...(rewrites.beforeFiles ?? []),
            ...(rewrites.afterFiles ?? []),
            ...(rewrites.fallback ?? []),
          ]
        : [];
    const drpIndex = entries.findIndex(({ source }) => source === '/api/v1/drp/:path*');
    const catchAllIndex = entries.findIndex(({ source }) => source === '/api/v1/:path*');
    const drpRewrite = entries.find(({ source }) => source === '/api/v1/drp/:path*');

    expect(drpIndex).toBeGreaterThanOrEqual(0);
    expect(catchAllIndex).toBeGreaterThan(drpIndex);
    expect(drpRewrite).toEqual({
      source: '/api/v1/drp/:path*',
      destination: 'https://backend.example/api/v1/drp/:path*',
    });
  });

  it('routes agent and subagent APIs through Express before the Rust catch-all', async () => {
    vi.stubEnv('BACKEND_URL', 'https://backend.example');
    vi.stubEnv('RUST_SIDECAR_URL', 'http://rust.example');

    const rewrites = await nextConfig.rewrites?.();
    const entries = Array.isArray(rewrites)
      ? rewrites
      : rewrites
        ? [
            ...(rewrites.beforeFiles ?? []),
            ...(rewrites.afterFiles ?? []),
            ...(rewrites.fallback ?? []),
          ]
        : [];
    const catchAllIndex = entries.findIndex(({ source }) => source === '/api/v1/:path*');
    const agentIndex = entries.findIndex(({ source }) => source === '/api/agent/:path*');
    const subagentsIndex = entries.findIndex(({ source }) => source === '/api/v1/subagents/:path*');

    expect(agentIndex).toBeGreaterThanOrEqual(0);
    expect(subagentsIndex).toBeGreaterThanOrEqual(0);
    expect(subagentsIndex).toBeLessThan(catchAllIndex);
    expect(entries[agentIndex]).toEqual({
      source: '/api/agent/:path*',
      destination: 'https://backend.example/api/agent/:path*',
    });
    expect(entries[subagentsIndex]).toEqual({
      source: '/api/v1/subagents/:path*',
      destination: 'https://backend.example/api/v1/subagents/:path*',
    });
  });
});
