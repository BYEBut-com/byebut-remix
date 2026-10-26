/** @vitest-environment node */

import { createServer } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { RustSidecarBridge } from './rustBridge.js';

describe('RustSidecarBridge agent liveness', () => {
  let server: ReturnType<typeof createServer> | undefined;

  afterEach(async () => {
    if (!server) return;

    await new Promise<void>((resolve, reject) => {
      server?.close((error) => (error ? reject(error) : resolve()));
    });
    server = undefined;
  });

  it('reports the core sidecar as connected using its health endpoint', async () => {
    server = createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(
        JSON.stringify({
          status: 'healthy',
          service: 'rust-sidecar-core',
          version: '0.1.0',
        })
      );
    });

    await new Promise<void>((resolve, reject) => {
      server?.once('error', reject);
      server?.listen(0, '127.0.0.1', resolve);
    });

    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Health test server did not bind to a TCP port');
    }

    const bridge = new RustSidecarBridge(
      `http://localhost:${address.port}`,
      { timeout: 1000 }
    );
    const status = await bridge.getAgentStatus();

    expect(status).toMatchObject({
      agent_active: true,
      status: 'connected',
      health_only: true,
      health_status: 'healthy',
      service: 'rust-sidecar-core',
      version: '0.1.0',
    });
  });
});
