import path from 'node:path';

function normalized(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function strings(value) {
  if (typeof value === 'string') return [value];
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (typeof entry === 'string') return [entry];
    if (entry && typeof entry === 'object') return [entry.id, entry.name, entry.agent].filter((item) => typeof item === 'string');
    return [];
  });
}

export function improvementWriteScope(parameters) {
  const allowedFiles = parameters.mode === 'record_outcome'
    ? ['reports/improvement-pattern-stats.json']
    : parameters.mode === 'scan' || parameters.mode === undefined
      ? ['reports/improvements-latest.json']
      : null;
  return allowedFiles ? { ...parameters, allowed_files: allowedFiles } : parameters;
}

export function matchesCapability(capability, proposal) {
  const improvement = capability.improve_with;
  const patterns = Array.isArray(improvement)
    ? improvement
    : strings(improvement?.patterns);
  const agents = strings(capability.agents);
  const selectors = [
    capability.id,
    capability.title,
    ...agents,
    ...patterns,
  ].map(normalized).filter(Boolean);
  const labels = [
    proposal.capability_id,
    proposal.capability,
    proposal.target_capability,
    ...strings(proposal.capabilities),
    ...strings(proposal.related_capabilities),
  ].map(normalized).filter(Boolean);

  if (labels.some((label) => selectors.includes(label))) return true;
  if (patterns.some((pattern) => normalized(pattern) === normalized(proposal.pattern_id))) return true;

  const executors = [
    proposal.suggested_executor,
    ...strings(proposal.verify_with),
    ...strings(improvement?.agents),
    improvement?.verify_agent,
  ].map(normalized).filter(Boolean);
  return agents.some((agent) => executors.includes(normalized(agent)));
}

export function paramsFor(execName, proposal, root = process.cwd()) {
  const rawFile = Array.isArray(proposal.files)
    ? proposal.files[0]
    : (Array.isArray(proposal.evidence?.files) ? proposal.evidence.files[0] : null);
  const file = typeof rawFile === 'string' ? rawFile.split(' (')[0] : null;
  const crateRoot = file ? file.split('/')[0] : null;
  const crateSrc = file ? file.split('/').slice(0, 2).join('/') : null;

  switch (execName) {
    case 'AutoRepairAgent':
      return { agent: 'AutoRepairAgent', type: 'auto_repair', params: { proposal, mode: 'propose', file_path: file || undefined } };
    case 'SemanticReviewAgent':
      return { agent: 'SemanticReviewAgent', type: 'semantic_review', params: { max_files: 400 } };
    case 'CodeAnalysisAgent':
      return { agent: 'CodeAnalysisAgent', type: 'code_analysis', params: { target_path: path.join(root, crateSrc || crateRoot || '.') } };
    case 'UnitTestAgent': {
      const isRustSidecar = crateRoot === 'rust-sidecar';
      return {
        agent: 'UnitTestAgent',
        type: 'unit_test',
        params: {
          target_path: crateRoot || '.',
          test_filter: file ? file.split('/').pop().replace(/\.(rs|ts|tsx|js|jsx)$/, '') : undefined,
          timeout_secs: isRustSidecar ? 120 : 90,
          ...(file?.endsWith('.rs') ? { ecosystem: 'cargo', test_scope: 'lib' } : {}),
          ...(isRustSidecar && crateSrc ? { test_target: crateSrc.split('/').pop() } : {}),
        },
      };
    }
    case 'WarningCleanerAgent':
      return {
        agent: 'WarningCleanerAgent',
        type: 'warning_clean',
        params: { target_path: path.join(root, crateRoot || '.') },
      };
    case 'PatchAgent':
      return { agent: 'PatchAgent', type: 'patch', params: { proposal } };
    default:
      return null;
  }
}

export function classifyExecutionOutcome(execution, result = {}) {
  if (!execution.ok) return 'failed';
  const changedFiles = [
    ...strings(result.files_written),
    ...strings(result.changed_files),
    ...strings(result.applied_files),
  ];
  if (result.applied === true || result.write_applied === true || result.edits_applied > 0 || changedFiles.length > 0) {
    return 'implemented';
  }
  return 'rejected';
}
