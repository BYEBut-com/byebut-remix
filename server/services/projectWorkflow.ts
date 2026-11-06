import { z } from 'zod';

const textList = z.array(z.string().trim().min(1).max(500)).max(30);

export const ProjectBriefSchema = z
  .object({
    industry: z.string().trim().min(1).max(120),
    market: z.string().trim().min(1).max(120),
    business_model: z.string().trim().min(1).max(120),
    requirements: textList.default([]),
    user_stories: textList.default([]),
    acceptance_criteria: textList.default([]),
    architecture_notes: z.string().trim().max(2000).default(''),
    ux_notes: z.string().trim().max(2000).default(''),
    integrations: textList.default([]),
    compliance_targets: textList.default([]),
    launch_goals: textList.default([]),
  })
  .strict();

export type ProjectBrief = z.infer<typeof ProjectBriefSchema>;

export type WorkflowStageStatus =
  | 'captured'
  | 'partial'
  | 'generated'
  | 'generated_not_run'
  | 'verified'
  | 'failed'
  | 'not_run'
  | 'not_implemented';

export interface ProjectWorkflowStage {
  step: number;
  title: string;
  status: WorkflowStageStatus;
  details: string;
}

export interface ProjectWorkflowReport {
  stages: ProjectWorkflowStage[];
  prediction_engines: Array<{ name: string; status: string }>;
  unsupported_feature_ids: string[];
  markdown: string;
}

interface CreateProjectWorkflowReportOptions {
  brief: ProjectBrief;
  template: string;
  requestedFeatures: string[];
  supportedFeatures: readonly string[];
  generatedFiles: ReadonlyMap<string, string>;
  passedChecks: readonly string[];
  failedChecks: readonly string[];
  predictionEngines?: Array<{ engine: string; engine_status: string }>;
}

function escapeMarkdown(value: string): string {
  return Array.from(value, (character) =>
    '\\`*_{}[]()#+.!|>'.includes(character) ? `\\${character}` : character
  )
    .join('')
    .replace(/\r?\n/g, ' ');
}

function formatList(values: string[]): string {
  return values.length > 0
    ? values.map((value) => `- ${escapeMarkdown(value)}`).join('\n')
    : '- Not provided';
}

export function createProjectWorkflowReport({
  brief,
  template,
  requestedFeatures,
  supportedFeatures,
  generatedFiles,
  passedChecks,
  failedChecks,
  predictionEngines = [],
}: CreateProjectWorkflowReportOptions): ProjectWorkflowReport {
  const passed = new Set(passedChecks);
  const failed = new Set(failedChecks);
  const has = (filepath: string) => generatedFiles.has(filepath);

  const stages: ProjectWorkflowStage[] = [
    {
      step: 1,
      title: 'Industry, market and business model',
      status: 'captured',
      details: `${brief.industry} / ${brief.market} / ${brief.business_model}`,
    },
    {
      step: 2,
      title: 'Requirements and acceptance criteria',
      status: 'captured',
      details: `${brief.requirements.length} requirements, ${brief.user_stories.length} user stories and ${brief.acceptance_criteria.length} acceptance criteria recorded.`,
    },
    {
      step: 3,
      title: 'Technical architecture',
      status: 'captured',
      details:
        `Template: ${template}. Generated stack: Next.js 14/React 18, Express, PostgreSQL, REST and a Rust feature stub. ${brief.architecture_notes || 'No extra architecture constraints.'}`,
    },
    {
      step: 4,
      title: 'UI/UX design',
      status: 'partial',
      details: brief.ux_notes
        ? `Design notes captured; visual wireframes and interactive prototypes are not generated. ${brief.ux_notes}`
        : 'No design notes supplied; wireframes and interactive prototypes are not generated.',
    },
    {
      step: 5,
      title: 'Frontend development',
      status: has('app/page.tsx') ? 'generated' : 'failed',
      details: has('app/page.tsx')
        ? 'Next.js pages and shared frontend scaffold generated.'
        : 'The expected Next.js entry page was not generated.',
    },
    {
      step: 6,
      title: 'Backend development',
      status: has('backend/src/index.ts') ? 'generated' : 'failed',
      details: has('backend/src/index.ts')
        ? 'Express backend and REST route scaffolds generated.'
        : 'The expected Express entry point was not generated.',
    },
    {
      step: 7,
      title: 'Database design',
      status: has('backend/migrations/001_initial_schema.sql')
        ? 'generated_not_run'
        : 'partial',
      details: has('backend/migrations/001_initial_schema.sql')
        ? 'PostgreSQL schema migration generated; it has not been applied to a database.'
        : 'Database schema migration was not generated.',
    },
    {
      step: 8,
      title: 'API development',
      status: 'generated',
      details: 'REST route scaffolds generated; review and connect each operation to domain logic before launch.',
    },
    {
      step: 9,
      title: 'Authentication and authorization',
      status: 'partial',
      details:
        'HS256 JWT verification and per-owner CRUD data scoping are generated. Identity-provider integration, token issuance, role-based authorization, OAuth and SSO are not configured.',
    },
    {
      step: 10,
      title: 'Testing',
      status: passed.has('full_verification')
        ? 'verified'
        : failed.has('full_verification')
          ? 'failed'
          : 'generated_not_run',
      details: passed.has('full_verification')
        ? 'Generated tests and the configured verification pipeline passed.'
        : failed.has('full_verification')
          ? 'Verification ran and reported failures; inspect the verification output.'
          : 'Test files are generated; successful execution has not been reported.',
    },
    {
      step: 11,
      title: 'Deployment',
      status:
        passed.has('docker_generation') && passed.has('cicd_generation')
          ? 'generated'
          : failed.has('docker_generation') || failed.has('cicd_generation')
            ? 'failed'
            : 'not_run',
      details:
        passed.has('docker_generation') && passed.has('cicd_generation')
          ? 'Docker and CI/CD configuration files generated; no deployment was performed.'
          : 'Docker/CI configuration generation did not complete.',
    },
    {
      step: 12,
      title: 'Monitoring and observability',
      status: passed.has('logging_generation')
        ? 'partial'
        : failed.has('logging_generation')
          ? 'failed'
          : 'not_run',
      details: passed.has('logging_generation')
        ? 'Logging configuration generated; metrics and distributed tracing are not configured.'
        : 'Logging configuration generation did not complete; metrics and distributed tracing are not configured.',
    },
    {
      step: 13,
      title: 'Security',
      status: passed.has('security_scan')
        ? 'partial'
        : failed.has('security_scan')
          ? 'failed'
          : 'not_run',
      details: passed.has('security_scan')
        ? 'The configured static security scan completed; penetration testing was not performed.'
        : 'No successful static security scan is reported; penetration testing was not performed.',
    },
    {
      step: 14,
      title: 'Compliance',
      status: 'not_implemented',
      details: brief.compliance_targets.length
        ? `Targets recorded, not assessed or certified: ${brief.compliance_targets.join(', ')}.`
        : 'No compliance assessment or certification is performed.',
    },
    {
      step: 15,
      title: 'Launch and optimization',
      status: 'not_implemented',
      details: brief.launch_goals.length
        ? `Launch goals recorded; analytics, A/B tests and optimization are not implemented: ${brief.launch_goals.join('; ')}.`
        : 'Analytics, A/B tests, launch and optimization are not implemented.',
    },
  ];

  const predictionResults = predictionEngines.map(({ engine, engine_status }) => ({
    name: engine,
    status: engine_status,
  }));
  const supportedFeatureIds = new Set(supportedFeatures);
  const unsupportedFeatureIds = requestedFeatures.filter((feature) => !supportedFeatureIds.has(feature));
  const predictionSection =
    predictionResults.length > 0
      ? predictionResults.map(({ name, status }) => `- ${name}: ${status}`).join('\n')
      : '- No prediction engine result was returned.';

  const markdown = `# Project workflow: ${escapeMarkdown(brief.industry)} application

## Project brief

- **Industry:** ${escapeMarkdown(brief.industry)}
- **Market:** ${escapeMarkdown(brief.market)}
- **Business model:** ${escapeMarkdown(brief.business_model)}
- **Generator template:** ${escapeMarkdown(template)}

### Requested capability IDs
${formatList(requestedFeatures)}

${unsupportedFeatureIds.length > 0 ? `Unsupported by a built-in emitter (not generated):\n${formatList(unsupportedFeatureIds)}\n` : 'All requested capability IDs have built-in emitters.\n'}

### Requirements
${formatList(brief.requirements)}

### User stories
${formatList(brief.user_stories)}

### Acceptance criteria
${formatList(brief.acceptance_criteria)}

### Architecture constraints
${escapeMarkdown(brief.architecture_notes || 'None supplied.')}

### UI/UX notes
${escapeMarkdown(brief.ux_notes || 'None supplied.')}

### Integrations
${formatList(brief.integrations)}

### Compliance targets (not assessed)
${formatList(brief.compliance_targets)}

### Launch goals (not implemented)
${formatList(brief.launch_goals)}

## Workflow status

| Step | Stage | Status | Evidence / limitation |
|---:|---|---|---|
${stages.map((stage) => `| ${stage.step} | ${stage.title} | ${stage.status} | ${escapeMarkdown(stage.details)} |`).join('\n')}

## Prediction engines

${predictionSection}

## Agent and learning limitations

When advanced verification is enabled, the existing generator may make up to three heuristic correction attempts after a failed verification. This is not execution by AutoRepairAgent, CompilerFixAgent or DependencyFixAgent, and the report does not imply that a correction was applied.

This generator request does not execute the SubagentOrchestrator or 43-agent autonomous swarm, CohesionBridge learning loop, Multiverse Router, Quantum Swarm, Quantum Speculative Engine or Fusion Divina. Only prediction results returned by the connected prediction integration are listed above. No cross-agent learning, deployment, penetration test or compliance certification is implied by this report.
`;

  return {
    stages,
    prediction_engines: predictionResults,
    unsupported_feature_ids: unsupportedFeatureIds,
    markdown,
  };
}
