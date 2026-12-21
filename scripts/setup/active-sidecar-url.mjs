import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEFAULT_URL = 'http://127.0.0.1:8084';

function readActiveUrl(root) {
  const activePath = path.join(root, '.local-runtime', 'subagent-active.json');
  if (!existsSync(activePath)) return null;

  let routes;
  try {
    routes = JSON.parse(readFileSync(activePath, 'utf8'));
  } catch (cause) {
    throw new Error(`No se pudo leer el slot autónomo activo: ${activePath}`, { cause });
  }

  const activeUrl = routes?.active?.['rust-autonomous-sidecar'];
  if (typeof activeUrl !== 'string' || !activeUrl.trim()) {
    throw new Error(`El archivo de slots no declara rust-autonomous-sidecar: ${activePath}`);
  }
  return activeUrl.trim();
}

function normalizeBaseUrl(rawUrl, source) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch (cause) {
    throw new Error(`URL inválida para el sidecar autónomo (${source})`, { cause });
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error(`URL no permitida para el sidecar autónomo (${source})`);
  }
  return url.href.replace(/\/$/, '');
}

export function resolveAutonomousSidecarBaseUrl({
  root = ROOT,
  explicitUrl,
  envUrl,
  fallbackUrl = DEFAULT_URL,
} = {}) {
  if (explicitUrl) return normalizeBaseUrl(explicitUrl, 'BYEBUT_SIDECAR_URL');

  const activeUrl = readActiveUrl(root);
  if (activeUrl) return normalizeBaseUrl(activeUrl, 'active slot');

  if (envUrl) return normalizeBaseUrl(envUrl, 'RUST_AUTONOMOUS_SIDECAR_URL');
  return normalizeBaseUrl(fallbackUrl, 'default');
}
