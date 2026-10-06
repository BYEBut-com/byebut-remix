import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

interface VariableContract {
  scope: 'all' | 'backend' | 'frontend';
  required: boolean;
  secret?: boolean;
  minLength?: number;
  example: string;
}

interface EnvContract {
  publicFiles: string[];
  runtimeFiles: string[];
  variables: Record<string, VariableContract>;
}

const root = process.cwd();
const contract = JSON.parse(
  fs.readFileSync(path.join(root, 'config/env-contract.json'), 'utf8')
) as EnvContract;
const assignmentPattern = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/;
const placeholderPattern =
  /(<[^>]+>|your[_-]?|change[_-]?me|replace[_-]?me|set[_-]?in|generate|localhost|YOUR-PASSWORD|:password@)/i;
const errors: string[] = [];

function readEnv(relativePath: string): Map<string, string> {
  const filePath = path.join(root, relativePath);
  if (!fs.existsSync(filePath)) return new Map();
  return new Map(
    fs
      .readFileSync(filePath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.match(assignmentPattern))
      .filter((match): match is RegExpMatchArray => Boolean(match))
      .map((match) => [match[1], match[2].trim()])
  );
}

function checkTemplates(): void {
  for (const relativePath of contract.publicFiles) {
    const values = readEnv(relativePath);
    for (const [name, variable] of Object.entries(contract.variables)) {
      if (
        (variable.scope === 'all' ||
          variable.scope === 'backend' ||
          variable.scope === 'frontend') &&
        !values.has(name)
      ) {
        errors.push(`${relativePath}: missing ${name}`);
      }
    }
    for (const [name, value] of values) {
      const variable = contract.variables[name];
      if (variable?.secret && !placeholderPattern.test(value)) {
        errors.push(
          `${relativePath}: secret-like value must stay out of public templates (${name})`
        );
      }
    }
  }
}

function checkRuntime(): void {
  if (process.env.CHECK_ENV_RUNTIME !== 'true') return;
  for (const [name, variable] of Object.entries(contract.variables)) {
    if (!variable.required) continue;
    const value = process.env[name];
    if (!value || placeholderPattern.test(value))
      errors.push(`runtime: missing or placeholder ${name}`);
    if (variable.minLength && value && value.length < variable.minLength) {
      errors.push(`runtime: ${name} is shorter than ${variable.minLength} characters`);
    }
  }
  if (process.env.JWT_SECRET && process.env.JWT_SECRET === process.env.DEVICE_JWT_SECRET) {
    errors.push('runtime: JWT_SECRET and DEVICE_JWT_SECRET must be different');
  }
}

function checkTrackedSecretFiles(): void {
  let tracked: string[] = [];
  try {
    tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean);
  } catch {
    errors.push('git: unable to inspect tracked files');
    return;
  }
  for (const relativePath of tracked.filter(
    (file) => /(^|\/)\.env(\.|$)/.test(file) && !file.endsWith('.example')
  )) {
    errors.push(`git: runtime env file must not be tracked (${relativePath})`);
  }
}

checkTemplates();
checkRuntime();
checkTrackedSecretFiles();

if (errors.length) {
  console.error(`Environment contract failed with ${errors.length} issue(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log('Environment contract passed.');
}
