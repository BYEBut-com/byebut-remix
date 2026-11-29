import net from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';

import { allocateLocalPorts, findAvailablePort } from '../../../scripts/setup/local-ports.mjs';

describe('local development port allocation', () => {
  let occupiedServer: net.Server | undefined;

  afterEach(async () => {
    if (occupiedServer?.listening) {
      await new Promise<void>((resolve, reject) => {
        occupiedServer?.close((error) => (error ? reject(error) : resolve()));
      });
    }
    occupiedServer = undefined;
  });

  it('selects an alternative without disturbing a listener on the preferred port', async () => {
    occupiedServer = net.createServer();
    await new Promise<void>((resolve, reject) => {
      occupiedServer?.once('error', reject);
      occupiedServer?.listen(0, '127.0.0.1', resolve);
    });

    const address = occupiedServer.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP port');

    const selected = await findAvailablePort(address.port);

    expect(selected).not.toBe(address.port);
    expect(occupiedServer.listening).toBe(true);
  });

  it('assigns distinct ports for the frontend, backend, and Rust sidecar', async () => {
    const ports = await allocateLocalPorts();

    expect(new Set(Object.values(ports)).size).toBe(3);
    expect(Object.values(ports).every((port) => port >= 1024 && port <= 65535)).toBe(true);
  });
});
