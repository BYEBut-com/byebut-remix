import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const schemaPath = path.join(repositoryRoot, '.harness', 'strategy', 'portfolio.schema.json');
const portfolioPath = path.join(repositoryRoot, '.harness', 'strategy', 'portfolio.json');

export function validatePortfolio(portfolio, schema) {
  const ajv = new Ajv({ allErrors: true, strict: true });
  const validate = ajv.compile(schema);
  const errors = [];

  if (!validate(portfolio)) {
    errors.push(...(validate.errors ?? []).map((error) => `${error.instancePath || '/'} ${error.message}`));
    return errors;
  }

  const byId = new Map();
  for (const opportunity of portfolio.opportunities) {
    if (byId.has(opportunity.id)) errors.push(`Duplicate opportunity id: ${opportunity.id}`);
    byId.set(opportunity.id, opportunity);

    const optionIds = new Set(opportunity.options.map((option) => option.id));
    if (opportunity.recommended_option_id && !optionIds.has(opportunity.recommended_option_id)) {
      errors.push(`${opportunity.id} recommends an option that does not exist`);
    }
    if (opportunity.status === 'verified' && !opportunity.sources.some((source) => source.evidence_level === 'validated')) {
      errors.push(`${opportunity.id} is verified without validated evidence`);
    }
  }

  for (const opportunity of portfolio.opportunities) {
    if (opportunity.parent_id && !byId.has(opportunity.parent_id)) {
      errors.push(`${opportunity.id} references missing parent ${opportunity.parent_id}`);
      continue;
    }

    const ancestors = new Set([opportunity.id]);
    let parentId = opportunity.parent_id;
    while (parentId) {
      if (ancestors.has(parentId)) {
        errors.push(`${opportunity.id} creates a cycle in the opportunity branches`);
        break;
      }
      ancestors.add(parentId);
      parentId = byId.get(parentId)?.parent_id ?? null;
    }
  }

  return errors;
}

try {
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  const portfolio = JSON.parse(fs.readFileSync(portfolioPath, 'utf8'));
  const errors = validatePortfolio(portfolio, schema);

  if (errors.length > 0) {
    console.error('Strategy portfolio validation failed:');
    for (const error of errors) console.error(`- ${error}`);
    process.exitCode = 1;
  } else {
    console.log(`Strategy portfolio valid (${portfolio.opportunities.length} opportunities).`);
  }
} catch (error) {
  console.error(`Strategy portfolio could not be read: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}