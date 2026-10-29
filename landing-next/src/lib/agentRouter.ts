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
    endpoint: '/api/v1/subagents/diana/scan',
    confidence: 0.9,
  },
  technical_debt: {
    primary_agent: 'DIANA',
    backup_agent: 'SPARK',
    endpoint: '/api/v1/subagents/diana/scan',
    confidence: 0.85,
  },
  architecture_analysis: {
    primary_agent: 'SPARK',
    backup_agent: 'NEXUS',
    endpoint: '/api/v1/subagents/spark/analyze',
    confidence: 0.9,
  },
  test_generation: {
    primary_agent: 'OMNI-TEST',
    backup_agent: 'DIANA',
    endpoint: '/api/v1/subagents/omni-test/evaluate',
    confidence: 0.9,
  },
  flaky_test_detection: {
    primary_agent: 'OMNI-TEST',
    backup_agent: 'DIANA',
    endpoint: '/api/v1/subagents/omni-test/evaluate',
    confidence: 0.85,
  },
  route_issue: {
    primary_agent: 'NEXUS',
    backup_agent: 'CHRONOS',
    endpoint: '/api/v1/subagents/nexus/route',
    confidence: 0.9,
  },
  orchestration: {
    primary_agent: 'CHRONOS',
    backup_agent: 'NEXUS',
    endpoint: '/api/v1/subagents/chronos/orchestrate',
    confidence: 0.9,
  },
  security_audit: {
    primary_agent: 'GUARDIAN',
    backup_agent: 'DIANA',
    endpoint: '/api/v1/subagents/guardian/audit',
    confidence: 0.95,
  },
  security_remediation: {
    primary_agent: 'GUARDIAN',
    backup_agent: 'DIANA',
    endpoint: '/api/v1/subagents/guardian/remediate',
    confidence: 0.9,
  },
  general: {
    primary_agent: 'AUTO',
    endpoint: '/api/v1/subagents/route',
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

  try {
    const res = await fetch(routing.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task_type: context.task_type,
        context: context.context,
        target_path: context.target_path,
        user_instruction: context.user_instruction,
      }),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    const latency = Date.now() - startTime;

    return {
      success: true,
      agent: routing.primary_agent,
      response: data.response || data.text || 'Task completed',
      metadata: {
        latency,
        tokens: data.tokens || data.token_count,
      },
    };
  } catch (error) {
    // Try backup agent if available
    if (routing.backup_agent) {
      console.warn(
        `[AgentRouter] Primary agent ${routing.primary_agent} failed, trying backup ${routing.backup_agent}`
      );
      // TODO: Implement fallback to backup agent
    }

    return {
      success: false,
      agent: routing.primary_agent,
      response: error instanceof Error ? error.message : 'Unknown error',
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
