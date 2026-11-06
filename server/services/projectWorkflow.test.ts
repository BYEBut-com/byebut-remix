import { describe, expect, it } from 'vitest';
import { createProjectWorkflowReport, ProjectBriefSchema } from './projectWorkflow.js';

const brief = ProjectBriefSchema.parse({
  industry: 'Education',
  market: 'LATAM',
  business_model: 'Subscription',
  requirements: ['Manage courses'],
  user_stories: ['As a learner, I can view my courses'],
  acceptance_criteria: ['A learner sees only enrolled courses'],
  architecture_notes: '',
  ux_notes: 'Simple dashboard',
  integrations: ['Payment provider'],
  compliance_targets: ['GDPR'],
  launch_goals: ['Measure activation'],
});

describe('Project workflow report', () => {
  it('rejects invalid and excessive project briefs', () => {
    expect(ProjectBriefSchema.safeParse({ ...brief, unexpected: true }).success).toBe(false);
    expect(
      ProjectBriefSchema.safeParse({ ...brief, requirements: Array(31).fill('item') }).success
    ).toBe(false);
  });

  it('reports generated outputs without claiming unimplemented stages', () => {
    const report = createProjectWorkflowReport({
      brief,
      template: 'wellness',
      requestedFeatures: ['search', 'missing_capability'],
      supportedFeatures: ['search'],
      generatedFiles: new Map([
        ['app/page.tsx', ''],
        ['backend/src/index.ts', ''],
        ['backend/migrations/001_initial_schema.sql', ''],
      ]),
      passedChecks: ['security_scan', 'docker_generation', 'cicd_generation'],
      failedChecks: [],
      predictionEngines: [{ engine: 'technology', engine_status: 'error' }],
    });

    expect(report.stages).toHaveLength(15);
    expect(report.stages[4].status).toBe('generated');
    expect(report.stages[6].status).toBe('generated_not_run');
    expect(report.stages[12].status).toBe('partial');
    expect(report.stages[13].status).toBe('not_implemented');
    expect(report.stages[14].status).toBe('not_implemented');
    expect(report.prediction_engines).toEqual([{ name: 'technology', status: 'error' }]);
    expect(report.unsupported_feature_ids).toEqual(['missing_capability']);
    expect(report.markdown).toContain('Unsupported by a built-in emitter (not generated)');
    expect(report.markdown).toContain('per-owner CRUD data scoping');
    expect(report.markdown).toContain('penetration testing was not performed');
    expect(report.markdown).toContain(
      'does not execute the SubagentOrchestrator or 43-agent autonomous swarm'
    );
  });
});
