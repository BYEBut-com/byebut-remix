import net from 'node:net';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const FIRST_UNPRIVILEGED_PORT = 1024;
const LAST_PORT = 65535;

function canBindLoopback(port) {
  return new Promise((resolveAvailability) => {
    const server = net.createServer();
    server.once('error', () => resolveAvailability(false));
    server.listen({ host: '127.0.0.1', port, exclusive: true }, () => {
      server.close(() => resolveAvailability(true));
    });
  });
}

export async function findAvailablePort(preferredPort, reservedPorts = [], attempts = 128) {
  if (!Number.isInteger(preferredPort) || preferredPort < FIRST_UNPRIVILEGED_PORT || preferredPort > LAST_PORT) {
    throw new RangeError(`Invalid preferred port: ${preferredPort}`);
  }

  const reserved = new Set(reservedPorts);
  const portCount = LAST_PORT - FIRST_UNPRIVILEGED_PORT + 1;

  for (let offset = 0; offset < attempts; offset += 1) {
    const candidate = FIRST_UNPRIVILEGED_PORT + ((preferredPort - FIRST_UNPRIVILEGED_PORT + offset) % portCount);
    if (!reserved.has(candidate) && (await canBindLoopback(candidate))) {
      return candidate;
    }
  }

  throw new Error(`No free loopback port found near ${preferredPort}`);
}

export async function allocateLocalPorts() {
  const frontend = await findAvailablePort(3100);
  const backend = await findAvailablePort(3102, [frontend]);
  const rust = await findAvailablePort(8080, [frontend, backend]);

  return { frontend, backend, rust };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  allocateLocalPorts()
    .then((ports) => {
      if (process.argv.includes('--tsv')) {
        console.log(`${ports.frontend}\t${ports.backend}\t${ports.rust}`);
        return;
      }
      console.log(JSON.stringify(ports));
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}