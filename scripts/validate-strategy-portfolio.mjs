import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const schemaPath = path.join(repositoryRoot, '.harness', 'strategy', 'portfolio.schema.json');
const portfolioPath = path.join(repositoryRoot, '.harness', 'strategy', 'portfolio.json');

const OBJECTIVE_KEYS = ['revenue', 'traction', 'funding_anii', 'tech_debt'];
const AXIS_KEYS = ['revenue', 'traction', 'funding', 'debt'];

export function weightedScore(opportunity, objectives) {
  const weightFor = { revenue: 'revenue', traction: 'traction', funding: 'funding_anii', debt: 'tech_debt' };
  let total = 0;
  for (const axis of AXIS_KEYS) {
    total += (opportunity.axes[axis] ?? 0) * (objectives[weightFor[axis]] ?? 0);
  }
  // axes 0-5, weights suman 100 → escala 0-100
  return Math.round((total / 5) * 10) / 10;
}

export function validatePortfolio(portfolio, schema) {
  const ajv = new Ajv({ allErrors: true, strict: true });
  const validate = ajv.compile(schema);
  const errors = [];
  const warnings = [];

  if (!validate(portfolio)) {
    errors.push(...(validate.errors ?? []).map((error) => `${error.instancePath || '/'} ${error.message}`));
    return { errors, warnings };
  }

  const objectives = portfolio.objectives ?? {};
  const weightSum = OBJECTIVE_KEYS.reduce((sum, key) => sum + (objectives[key] ?? 0), 0);
  if (weightSum !== 100) {
    errors.push(`objectives weights must sum to 100, got ${weightSum}`);
  }

  const today = new Date().toISOString().slice(0, 10);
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
    if (opportunity.next_review_at && opportunity.next_review_at < today) {
      warnings.push(`${opportunity.id} review overdue since ${opportunity.next_review_at} (status: ${opportunity.status})`);
    }
    if (opportunity.axes && opportunity.match_terms) {
      const score = weightedScore(opportunity, objectives);
      if (score === 0 && !['rejected', 'retired', 'parked'].includes(opportunity.status)) {
        warnings.push(`${opportunity.id} has zero strategic score but status '${opportunity.status}' — candidate for parking`);
      }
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

  return { errors, warnings };
}

function printReport(portfolio) {
  const objectives = portfolio.objectives ?? {};
  const ranked = portfolio.opportunities
    .map((opportunity) => ({ ...opportunity, score: weightedScore(opportunity, objectives) }))
    .sort((a, b) => b.score - a.score);

  console.log(`\nStrategy report — ${portfolio.portfolio_id} (updated ${portfolio.updated_at})`);
  console.log(`Objectives: revenue=${objectives.revenue} traction=${objectives.traction} funding=${objectives.funding_anii} debt=${objectives.tech_debt}\n`);
  console.log('North star metrics:');
  for (const metric of portfolio.north_star_metrics ?? []) {
    console.log(`  [${metric.objective}] ${metric.id}: ${metric.current}`);
  }
  console.log('\nOpportunities ranked by weighted score:');
  for (const op of ranked) {
    console.log(
      `  ${String(op.score).padStart(5)}  ${op.status.padEnd(11)} ${op.id} — ${op.title}`
    );
  }
  const stale = portfolio.opportunities.filter((op) => op.next_review_at < new Date().toISOString().slice(0, 10));
  if (stale.length > 0) {
    console.log(`\nStale reviews (${stale.length}): ${stale.map((op) => `${op.id}@${op.next_review_at}`).join(', ')}`);
  }
}

try {
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  const portfolio = JSON.parse(fs.readFileSync(portfolioPath, 'utf8'));
  const { errors, warnings } = validatePortfolio(portfolio, schema);

  for (const warning of warnings) console.warn(`warning: ${warning}`);

  if (process.argv.includes('--report')) {
    printReport(portfolio);
  }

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
