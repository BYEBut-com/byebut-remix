---
name: byebut-excellence
version: 2.2.2
created: 2026-11-18
last_verified: 2026-11-18
last_sync: 2026-12-27
sync_source: autonomous-sidecar
sync_status: current
description: USE WHEN routing a task to ByeBut's specialized Rust agents (DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS, GUARDIAN, PlanningAgent, AutoRepairAgent) via the autonomous sidecar :8084, executing subagent pipelines/goals, or delegating analysis to the swarm. NOT for direct file edits — for that use byebut-nervio or edit directly.
---

# Byebut Excellence Framework - Orchestrator Wrapper

**Use `AGENTS.md` as the canonical repository policy.** This skill routes tasks to ByeBut's specialized agents via the autonomous sidecar system.

## Architecture

This skill acts as an intelligent router that delegates work to ByeBut's Rust-based autonomous agents:

- **DIANA** - Code quality analysis, technical debt tracking, remediation
- **SPARK** - Deep analysis of architecture, patterns, dependencies
- **OMNI-TEST** - Test generation, flaky detection, coverage analysis
- **NEXUS** - Route orchestration, microservice mesh management
- **CHRONOS** - Temporal orchestration, conflict resolution, sequential execution
- **GUARDIAN** - Security audits, vulnerability remediation
- **PlanningAgent** - Strategic plan generation from high-level goals
- **AutoRepairAgent** - Automatic issue fixing
- **TestExecutionAgent** - Test execution and reporting

All agents run in `rust-autonomous-sidecar` (port 8084) and are accessible via Express proxy endpoints.

## Core Principles (Retained)

### 1. Zero Technical Debt & Solid Code

- Do not leave "TODOs" or unfinished features without explicit authorization.
- Do not refactor a file merely because it is large; make structural changes only when the task and evidence justify them.
- Do not suppress linting or type errors. Fix the underlying issue.

### 2. Mock Transparency (Ethics & Truthfulness)

- Never simulate or mock a feature (e.g., Carbon Hash Rate calculation, LLM responses, external API calls) and present it as "production-ready".
- If a mock is necessary for development, it MUST be clearly documented with `[SIMULATED]` in the UI and a warning comment in the backend code.
- Honesty towards the user and the system's state is paramount.

### 3. Mathematical Precision & Logic

- When performing calculations (e.g., Valuation, CO2 reduction, XP gamification), apply strict mathematical practices.
- Keep calculations in the existing owning module unless the live architecture and measured requirements justify moving them.
- Deconstruct problems: Observe, question, apply logic, use mathematical rigor, and return an exact result. Do not guess.

### 4. Performance and Security Claims

- Make performance and security claims only when supported by current measurements or tests.
- Follow the language and performance patterns already used by the owning module.

## Agent Routing System

### Task Detection & Routing

When a task is received, analyze the intent and route to the appropriate agent:

| Task Type                        | Primary Agent   | Backup Agent    | Express Endpoint                                             |
| -------------------------------- | --------------- | --------------- | ------------------------------------------------------------ |
| Code review / quality issues     | DIANA           | SPARK           | `POST /api/v1/subagents/diana/scan`                          |
| Technical debt analysis          | DIANA           | PlanningAgent   | `POST /api/v1/subagents/diana/scan`                          |
| Architecture analysis            | SPARK           | NEXUS           | `POST /api/v1/subagents/spark/analyze`                       |
| Test generation / flaky tests    | OMNI-TEST       | DIANA           | `POST /api/v1/subagents/omni-test/evaluate`                  |
| Route / API issues               | NEXUS           | CHRONOS         | `POST /api/v1/subagents/nexus/route`                         |
| Orchestration / conflicts        | CHRONOS         | NEXUS           | `POST /api/v1/subagents/chronos/orchestrate`                 |
| Security audit / vulnerabilities | GUARDIAN        | DIANA           | `POST /api/v1/subagents/guardian/audit`                      |
| Security remediation             | GUARDIAN        | AutoRepairAgent | `POST /api/v1/subagents/guardian/remediate`                  |
| Strategic planning               | PlanningAgent   | SPARK           | `POST /api/v1/autonomous-rust/agents/planning/generate-plan` |
| Auto-fix issues                  | AutoRepairAgent | DIANA           | `POST /api/v1/autonomous-rust/agents/auto-repair/fix`        |
| General autonomous execution     | AutoRouter      | -               | `POST /api/v1/subagents/route`                               |

### General Execution Endpoints

For complex tasks that require agent coordination, use:

1. **Route to best agent**: `POST /api/v1/subagents/route`
   - Body: `{ task_type, context, target_path, user_instruction }`
   - Autonomous sidecar selects the best agent based on performance metrics

2. **Direct agent execution**: `POST /api/v1/subagents/execute`
   - Body: `{ agent_name, task_type, parameters }`
   - Execute with a specific named agent

3. **Submit autonomous task**: `POST /api/v1/subagents/task`
   - Body: `{ task_description, domain, priority }`
   - Autonomous sidecar manages full lifecycle

4. **Suggest best agent**: `POST /api/v1/subagents/suggest`
   - Body: `{ task_type, context }`
   - Get recommendation before execution

### Agent Health & Status

- **List all agents**: `GET /api/v1/subagents/agents` (requiere header `X-Sidecar-Key`)
- **Agent health**: `GET /api/v1/subagents/health`
- **Learning metrics**: `GET /api/v1/subagents/learning/metrics`

## Usage Patterns

### Pattern 1: Code Quality Task

```markdown
User: "Review this file for technical debt"
→ Detect: Code quality / debt analysis
→ Route: DIANA (via POST /api/v1/subagents/diana/scan)
→ Execute: DIANA analyzes the file, identifies debt, suggests remediation
→ Fallback: If DIANA unavailable, use SPARK for analysis
```

### Pattern 2: Security Audit

```markdown
User: "Audit this code for security vulnerabilities"
→ Detect: Security audit
→ Route: GUARDIAN (via POST /api/v1/subagents/guardian/audit)
→ Execute: GUARDIAN scans for vulnerabilities, reports findings
→ Follow-up: Use /remediate endpoint to apply fixes
```

### Pattern 3: Complex Orchestration

```markdown
User: "Implement this feature with tests"
→ Detect: Multi-domain task (implementation + testing)
→ Route: AutoRouter (via POST /api/v1/subagents/route)
→ Autonomous sidecar: Coordinates DIANA (quality) + OMNI-TEST (tests) + SPARK (architecture)
→ Execution: Sequential pipeline with learning feedback
```

### Pattern 4: Strategic Planning

```markdown
User: "Create a plan to migrate to ByeBut Chain L1"
→ Detect: High-level strategic goal
→ Route: PlanningAgent (via POST /api/v1/autonomous-rust/agents/planning/generate-plan)
→ Execute: PlanningAgent generates step-by-step roadmap
→ Coordinate: Use CHRONOS for temporal orchestration of the plan
```

## Integration with AGENTS.md

This skill supplements AGENTS.md by:

1. Providing dynamic agent routing instead of static rules
2. Leveraging the autonomous sidecar's learning engine for agent selection
3. Coordinating multiple agents for complex tasks
4. Maintaining the core principles (ethics, precision, zero debt)

**Precedence**: AGENTS.md > this skill > autonomous sidecar routing

## Product Scope

- Treat ESG as an optional product area unless the current request and live product contracts say otherwise.
- For ESG-specific tasks, route to ESG Reporting Engine via DRP Orchestrator endpoints if available.

## Troubleshooting

### "Autonomous sidecar unavailable"

→ Check if `rust-autonomous-sidecar` is running on port 8084
→ Verify Express server proxy configuration in `server/routes/autonomous-rust.ts`
→ Fall back to direct implementation if sidecar is down

### "Agent not found"

→ Verify agent is registered in autonomous sidecar
→ Check agent registration logs in `.agents/data/`
→ Use `GET /api/v1/subagents/agents` to see available agents (requiere `X-Sidecar-Key`)

### "Agent execution failed"

→ Check agent-specific logs in autonomous sidecar
→ Review learning metrics to see if agent has been improving
→ Try backup agent from routing table

### "Task classification unclear"

→ Use `POST /api/v1/subagents/suggest` to get agent recommendation
→ If still unclear, execute with PlanningAgent for task decomposition
→ Default to DIANA for code-related tasks, SPARK for architecture tasks
