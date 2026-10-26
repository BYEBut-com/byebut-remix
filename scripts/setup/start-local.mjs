import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseDotenv } from 'dotenv';
import { prepareLocalEnvironment } from './local-env.mjs';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const envValues = new Map(
  Object.entries(process.env).filter(([, value]) => typeof value === 'string' && value.trim())
);
const envFilePath = resolve(root, '.env');

if (existsSync(envFilePath)) {
  for (const [name, value] of Object.entries(parseDotenv(readFileSync(envFilePath)))) {
    if (!envValues.has(name) && value.trim()) {
      envValues.set(name, value);
      process.env[name] = value;
    }
  }
}

const preparedEnvironment = prepareLocalEnvironment(Object.fromEntries(envValues));
for (const [name, value] of Object.entries(preparedEnvironment)) {
  if (typeof value === 'string') {
    envValues.set(name, value);
    process.env[name] = value;
  }
}

const requiredEnv = [
  'JWT_SECRET',
  'DATABASE_URL',
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SWARM_ENCRYPTION_KEY',
];
const isPlaceholder = (name, value) => {
  if (/your[-_]|placeholder|replace[-_ ]?me|change[-_ ]?me|^generate[-_ ]/i.test(value)) {
    return true;
  }
  if (name === 'DATABASE_URL') {
    try {
      return new URL(value).password === 'password';
    } catch {
      return true;
    }
  }
  return false;
};
const missingEnv = requiredEnv.filter((name) => {
  const value = envValues.get(name);
  return !value || isPlaceholder(name, value);
});

if (missingEnv.length > 0) {
  console.error(`No se inició ningún servicio. Faltan variables: ${missingEnv.join(', ')}`);
  console.error('Configuralas en .env con credenciales exclusivas de desarrollo.');
  process.exit(1);
}

const loopbackHosts = new Set(['localhost', '127.0.0.1', '::1']);
const remoteDataServices = ['DATABASE_URL', 'SUPABASE_URL'].filter((name) => {
  try {
    return !loopbackHosts.has(new URL(envValues.get(name)).hostname.toLowerCase());
  } catch {
    return true;
  }
});

if (envValues.get('BYEBUT_ALLOW_REMOTE_DEV_SERVICES') !== 'true') {
  console.log(
    'Modo local aislado: se usan credenciales efímeras y servicios de datos en loopback; no se usan credenciales del .env para DB/Supabase.'
  );
}

if (remoteDataServices.length > 0 && envValues.get('BYEBUT_ALLOW_REMOTE_DEV_SERVICES') !== 'true') {
  console.error(
    `No se inició ningún servicio. ${remoteDataServices.join(', ')} apunta a un host remoto.`
  );
  console.error(
    'Usá recursos de desarrollo/staging; para autorizarlos explícitamente, define BYEBUT_ALLOW_REMOTE_DEV_SERVICES=true.'
  );
  process.exit(1);
}

const isWindows = process.platform === 'win32';
const command = isWindows ? 'pwsh' : 'bash';
const args = isWindows
  ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', resolve(root, 'scripts/setup/start-local.ps1')]
  : [resolve(root, 'scripts/setup/start-local.sh')];

const supervisor = spawn(command, args, { cwd: root, stdio: 'inherit' });

supervisor.on('error', (error) => {
  console.error(`Could not start local development supervisor: ${error.message}`);
  process.exitCode = 1;
});

supervisor.on('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => supervisor.kill(signal));
}