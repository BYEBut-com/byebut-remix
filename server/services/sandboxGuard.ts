/**
 * Sandbox Guard — capa local de contención para ejecución aislada (zero-cost)
 *
 * Complementa la contención lógica del enjambre (`rust-autonomous-sidecar/src/containment.rs`)
 * con guardrails concretos a nivel de filesystem, variables de entorno y comandos
 * para workspaces temporales (ej. `livePreview.ts` o futuras ejecuciones de código generado).
 *
 * Nota: esto NO reemplaza aislamiento por kernel/VM (Docker/Firecracker/microVM) para
 * código arbitrario de terceros en producción multi-tenant.
 */

import path from 'node:path';

export interface SandboxLimits {
  timeoutMs: number;
  maxOutputBytes: number;
  maxConcurrent: number;
}

export const DEFAULT_SANDBOX_LIMITS: SandboxLimits = {
  timeoutMs: 30_000,
  maxOutputBytes: 1024 * 1024, // 1 MiB
  maxConcurrent: 4,
};

export const DEFAULT_ALLOWED_COMMANDS = new Set<string>(['node', 'npm', 'npx', 'tsx']);

const SAFE_ENV_KEYS = new Set<string>([
  'PATH',
  'PATHEXT',
  'SYSTEMROOT',
  'WINDIR',
  'COMSPEC',
  'TEMP',
  'TMP',
  'TMPDIR',
  'HOME',
  'USERPROFILE',
  'LANG',
  'LC_ALL',
  'TZ',
  'NODE_ENV',
]);

const SECRET_ENV_PATTERN =
  /(secret|token|key|password|passwd|credential|database_url|postgres|redis_url|supabase|mercadopago|dlocal|twilio|sendgrid|stripe|openai|anthropic|gemini|aws_|r2_|jwt|private)/i;

/**
 * Resuelve un path relativo dentro de `sandboxRoot` y bloquea path traversal,
 * rutas absolutas y null bytes.
 */
export function resolveSandboxPath(sandboxRoot: string, relativePath: string): string {
  if (!relativePath || relativePath.includes('\0')) {
    throw new Error('Sandbox path inválido: vacío o con null byte');
  }
  if (path.isAbsolute(relativePath)) {
    throw new Error(`Sandbox path inválido: no se permiten rutas absolutas (${relativePath})`);
  }

  const rootResolved = path.resolve(sandboxRoot);
  const targetResolved = path.resolve(rootResolved, relativePath);
  const rel = path.relative(rootResolved, targetResolved);

  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Sandbox escape bloqueado: ${relativePath}`);
  }

  return targetResolved;
}

/**
 * Construye un entorno mínimo para subprocesos aislados, eliminando secretos
 * y credenciales del proceso padre.
 */
export function buildSandboxedEnv(
  baseEnv: NodeJS.ProcessEnv = process.env,
  extraAllowedKeys: string[] = []
): NodeJS.ProcessEnv {
  const allowed = new Set<string>([
    ...SAFE_ENV_KEYS,
    ...extraAllowedKeys.map((k) => k.toUpperCase()),
  ]);
  const out: NodeJS.ProcessEnv = {};

  for (const [key, value] of Object.entries(baseEnv)) {
    if (value === undefined) continue;
    const upper = key.toUpperCase();
    if (!allowed.has(upper)) continue;
    if (SECRET_ENV_PATTERN.test(key) && !extraAllowedKeys.includes(key)) continue;
    out[key] = value;
  }

  if (!out.NODE_ENV) {
    out.NODE_ENV = 'production';
  }
  return out;
}

/**
 * Verifica que el comando a ejecutar esté en la allowlist declarada.
 */
export function assertAllowedCommand(
  command: string,
  allowlist: Set<string> = DEFAULT_ALLOWED_COMMANDS
): string {
  const normalized = path
    .basename(command)
    .replace(/\.(cmd|exe|bat)$/i, '')
    .toLowerCase();
  if (!allowlist.has(normalized)) {
    throw new Error(`Comando bloqueado en sandbox: ${command}`);
  }
  return normalized;
}
