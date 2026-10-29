import fs from 'node:fs';
import path from 'node:path';

interface VariableContract {
  scope: 'all' | 'backend' | 'frontend';
  required: boolean;
  secret?: boolean;
  example: string;
}

interface EnvContract {
  publicFiles: string[];
  variables: Record<string, VariableContract>;
}

const root = process.cwd();
const contract = JSON.parse(
  fs.readFileSync(path.join(root, 'config/env-contract.json'), 'utf8')
) as EnvContract;

const assignmentPattern = /^([A-Za-z_][A-Za-z0-9_]*)=/;

function readKeys(filePath: string): Set<string> {
  if (!fs.existsSync(filePath)) return new Set();
  return new Set(
    fs
      .readFileSync(filePath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.match(assignmentPattern)?.[1])
      .filter((key): key is string => Boolean(key))
  );
}

function syncTemplate(relativePath: string): boolean {
  const filePath = path.join(root, relativePath);
  if (!fs.existsSync(filePath)) {
    console.error(`Missing public template: ${relativePath}`);
    return false;
  }

  const existing = readKeys(filePath);
  const missing = Object.entries(contract.variables)
    .filter(
      ([, variable]) =>
        variable.scope === 'all' || variable.scope === 'backend' || variable.scope === 'frontend'
    )
    .filter(([name]) => !existing.has(name));

  if (missing.length === 0) {
    console.log(`OK ${relativePath}`);
    return true;
  }

  const additions = missing.map(([name, variable]) => `${name}=${variable.example}`).join('\n');
  fs.appendFileSync(
    filePath,
    `\n# Added by config:sync; replace placeholders in the secret manager.\n${additions}\n`,
    'utf8'
  );
  console.log(`UPDATED ${relativePath}: added ${missing.length} contract variables`);
  return true;
}

const failed = contract.publicFiles.map(syncTemplate).some((result) => !result);
if (failed) process.exitCode = 1;
