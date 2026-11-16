/**
 * Agent Router - byebut-excellence integration
 *
 * Detecta tipo de tarea y rutea al agente apropiado:
 * - DIANA: Code quality, technical debt
 * - SPARK: Architecture analysis
 * - OMNI-TEST: Testing, flaky tests
 * - NEXUS: Route orchestration
 * - CHRONOS: Temporal orchestration
 * - GUARDIAN: Security audit
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export type AgentType = 'DIANA' | 'SPARK' | 'OMNI-TEST' | 'NEXUS' | 'CHRONOS' | 'GUARDIAN' | 'AUTO';

export type TaskType =
  | 'code_review'
  | 'technical_debt'
  | 'architecture_analysis'
  | 'test_generation'
  | 'flaky_test_detection'
  | 'route_issue'
  | 'orchestration'
  | 'security_audit'
  | 'security_remediation'
  | 'general';

export interface TaskContext {
  task_type: TaskType;
  context: string;
  target_path?: string;
  user_instruction: string;
}

export interface AgentRouting {
  primary_agent: AgentType;
  backup_agent?: AgentType;
  /** Nombre real del agente en rust-autonomous-sidecar (orchestrator). */
  agent_name?: string;
  /** Agente real de respaldo para retry si el primario falla. */
  backup_agent_name?: string;
  endpoint: string;
  confidence: number;
}

// ─── Task Detection ─────────────────────────────────────────────────────────────

const KEYWORD_PATTERNS: Record<TaskType, RegExp[]> = {
  code_review: [
    /review|analyz(e|ing)|audit|check|inspect/i,
    /quality|clean|refactor|optimize/i,
    /technical debt|debt|cleanup/i,
  ],
  technical_debt: [/debt|cleanup|refactor|legacy|technical/i],
  architecture_analysis: [
    /architecture|design|pattern|structure/i,
    /microservice|api|backend|frontend/i,
    /scalability|performance/i,
  ],
  test_generation: [/test|spec|coverage|assert/i],
  flaky_test_detection: [/flaky|unstable|intermittent|failing/i],
  route_issue: [/route|api|endpoint|url|path/i],
  orchestration: [/orchestrat(e|ing)|workflow|pipeline|sequence/i],
  security_audit: [/security|vulnerability|exploit|attack/i],
  security_remediation: [/fix|patch|remediat(e|ing)|secure/i],
  general: [],
};

function detectTaskType(text: string): TaskType {
  const lowerText = text.toLowerCase();

  for (const [taskType, patterns] of Object.entries(KEYWORD_PATTERNS)) {
    if (taskType === 'general') continue;

    for (const pattern of patterns) {
      if (pattern.test(lowerText)) {
        return taskType as TaskType;
      }
    }
  }

  return 'general';
}

// ─── Agent Routing Table ───────────────────────────────────────────────────────

const ROUTING_TABLE: Record<TaskType, AgentRouting> = {
  code_review: {
    primary_agent: 'DIANA',
    backup_agent: 'SPARK',
    agent_name: 'CodeAnalysisAgent',
    backup_agent_name: 'RepoInspectorAgent',
    endpoint: '/api/v1/subagents/execute',
    confidence: 0.9,
  },
  technical_debt: {
    primary_agent: 'DIANA',
    backup_agent: 'SPARK',
    agent_name: 'DebtTrackerAgent',
    backup_agent_name: 'CodeAnalysisAgent',
    endpoint: '/api/v1/subagents/execute',
    confidence: 0.85,
  },
  architecture_analysis: {
    primary_agent: 'SPARK',
    backup_agent: 'NEXUS',
    agent_name: 'RepoInspectorAgent',
    backup_agent_name: 'NexusAgent',
    endpoint: '/api/v1/subagents/execute',
    confidence: 0.9,
  },
  test_generation: {
    primary_agent: 'OMNI-TEST',
    backup_agent: 'DIANA',
    agent_name: 'UnitTestAgent',
    backup_agent_name: 'IntegrationTestAgent',
    endpoint: '/api/v1/subagents/execute',
    confidence: 0.9,
  },
  flaky_test_detection: {
    primary_agent: 'OMNI-TEST',
    backup_agent: 'DIANA',
    agent_name: 'IntegrationTestAgent',
    backup_agent_name: 'UnitTestAgent',
    endpoint: '/api/v1/subagents/execute',
    confidence: 0.85,
  },
  route_issue: {
    primary_agent: 'NEXUS',
    backup_agent: 'CHRONOS',
    agent_name: 'NexusAgent',
    backup_agent_name: 'ChronosAgent',
    endpoint: '/api/v1/subagents/execute',
    confidence: 0.9,
  },
  orchestration: {
    primary_agent: 'CHRONOS',
    backup_agent: 'NEXUS',
    agent_name: 'ChronosAgent',
    backup_agent_name: 'NexusAgent',
    endpoint: '/api/v1/subagents/execute',
    confidence: 0.9,
  },
  security_audit: {
    primary_agent: 'GUARDIAN',
    backup_agent: 'DIANA',
    agent_name: 'SecurityAgent',
    backup_agent_name: 'SecurityTestAgent',
    endpoint: '/api/v1/subagents/execute',
    confidence: 0.95,
  },
  security_remediation: {
    primary_agent: 'GUARDIAN',
    backup_agent: 'DIANA',
    agent_name: 'AutoRepairAgent',
    backup_agent_name: 'SecurityAgent',
    endpoint: '/api/v1/subagents/execute',
    confidence: 0.9,
  },
  general: {
    primary_agent: 'AUTO',
    endpoint: '/api/v1/subagents/execute',
    confidence: 0.5,
  },
};

// ─── Main Router Function ───────────────────────────────────────────────────────

export function routeTask(context: TaskContext): AgentRouting {
  const taskType = detectTaskType(context.user_instruction);
  const routing = ROUTING_TABLE[taskType];

  return {
    ...routing,
    confidence: taskType === 'general' ? 0.5 : routing.confidence,
  };
}

// ─── Execute Task via Agent ─────────────────────────────────────────────────────

export async function executeTask(
  routing: AgentRouting,
  context: TaskContext
): Promise<{
  success: boolean;
  agent: AgentType;
  response: string;
  metadata?: {
    latency?: number;
    tokens?: number;
  };
}> {
  const startTime = Date.now();

  const buildBody = (agentName?: string) =>
    JSON.stringify({
      task_type: context.task_type === 'general' ? 'chat' : context.task_type,
      agent_name: agentName,
      parameters: {
        instruction: context.user_instruction,
        user_instruction: context.user_instruction,
        prompt: context.user_instruction,
        target_path: context.target_path,
        source: 'ide_agent_panel',
      },
      context: {
        source: 'ide_agent_panel',
        target_path: context.target_path,
      },
    });

  const extractText = (result: unknown): string | null => {
    if (typeof result === 'string' && result.trim()) return result;
    if (result && typeof result === 'object') {
      const obj = result as Record<string, unknown>;
      for (const key of [
        'response',
        'result',
        'output',
        'summary',
        'message',
        'text',
        'analysis',
        'content',
      ]) {
        const v = obj[key];
        if (typeof v === 'string' && v.trim()) return v;
      }
      try {
        return JSON.stringify(result).slice(0, 2000);
      } catch {
        return null;
      }
    }
    return null;
  };

  const attempt = async (agentName?: string) => {
    const res = await fetch(routing.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: buildBody(agentName),
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  };

  const toResult = (ok: boolean, agentName: string | undefined, text: string, latency: number) => ({
    success: ok,
    agent: (agentName as AgentType) || routing.primary_agent,
    response: text,
    metadata: { latency },
  });

  try {
    // Intento primario con el agente real mapeado (si la ruta lo define)
    let { res, data } = await attempt(routing.agent_name);
    let latency = Date.now() - startTime;

    let ok = res.ok && data?.success !== false;
    let text = extractText(data?.result) || data?.response || data?.text || null;

    // Fallback al agente de respaldo si el primario fallo
    if (!ok && routing.backup_agent_name) {
      console.warn(
        `[AgentRouter] Primary agent ${routing.agent_name ?? routing.primary_agent} failed, trying backup ${routing.backup_agent_name}`
      );
      const retry = await attempt(routing.backup_agent_name);
      res = retry.res;
      data = retry.data;
      latency = Date.now() - startTime;
      ok = res.ok && data?.success !== false;
      text = extractText(data?.result) || data?.response || data?.text || null;
    }

    if (!ok) {
      return toResult(
        false,
        data?.agent_name,
        data?.error || text || `HTTP ${res.status}`,
        latency
      );
    }

    // Capa de sintesis: convertir el resultado estructurado del agente
    // en lenguaje natural via byebut-mistral (Ollama). Fallback al
    // extractText si la sintesis no esta disponible.
    let finalText = text || 'Task completed';
    try {
      const synth = await fetch('/api/v1/predictions/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent_name: data?.agent_name,
          task_type: context.task_type,
          user_instruction: context.user_instruction,
          result: data?.result ?? data,
        }),
      });
      if (synth.ok) {
        const sdata = await synth.json();
        if (
          sdata?.synthesized &&
          typeof sdata.response === 'string' &&
          sdata.response.trim()
        ) {
          finalText = sdata.response;
        }
      }
    } catch {
      // Sintesis no disponible — se usa el texto extraido del resultado
    }

    return toResult(true, data?.agent_name, finalText, latency);
  } catch (error) {
    return {
      success: false,
      agent: routing.primary_agent,
      response: error instanceof Error ? error.message : 'Unknown error',
      metadata: { latency: Date.now() - startTime },
    };
  }
}

// ─── Utility Functions ───────────────────────────────────────────────────────────

export function getAgentInfo(agent: AgentType): {
  name: string;
  description: string;
  capabilities: string[];
} {
  const AGENT_INFO: Record<
    AgentType,
    { name: string; description: string; capabilities: string[] }
  > = {
    DIANA: {
      name: 'DIANA',
      description: 'Code quality analysis and technical debt tracking',
      capabilities: ['Code review', 'Technical debt detection', 'Code suggestions', 'Remediation'],
    },
    SPARK: {
      name: 'SPARK',
      description: 'Deep architecture and pattern analysis',
      capabilities: [
        'Architecture review',
        'Pattern detection',
        'Dependency analysis',
        'Scalability assessment',
      ],
    },
    'OMNI-TEST': {
      name: 'OMNI-TEST',
      description: 'Test generation and flaky test detection',
      capabilities: [
        'Test generation',
        'Flaky test detection',
        'Coverage analysis',
        'Test execution',
      ],
    },
    NEXUS: {
      name: 'NEXUS',
      description: 'Route orchestration and microservice mesh management',
      capabilities: ['Route analysis', 'API health checks', 'Mesh management', 'Load balancing'],
    },
    CHRONOS: {
      name: 'CHRONOS',
      description: 'Temporal orchestration and conflict resolution',
      capabilities: [
        'Workflow orchestration',
        'Conflict resolution',
        'Sequential execution',
        'Time management',
      ],
    },
    GUARDIAN: {
      name: 'GUARDIAN',
      description: 'Security audit and vulnerability remediation',
      capabilities: [
        'Security audits',
        'Vulnerability scanning',
        'Remediation',
        'Compliance checks',
      ],
    },
    AUTO: {
      name: 'AUTO',
      description: 'Automatic agent selection',
      capabilities: ['Task classification', 'Agent routing', 'Load balancing', 'Fallback'],
    },
  };

  return AGENT_INFO[agent];
}
