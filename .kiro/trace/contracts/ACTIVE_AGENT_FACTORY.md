# CONTRACT: Autonomous Application Factory Vertical Slice

**Started**: 2026-09-09
**Status**: PAUSED - experimental implementation not active
**Owner**: ByeBut internal development agent

The contract remains the design authority for a future internal Agent Factory, but
its experimental Rust implementation is not part of the default sidecar or local
runtime startup. A dedicated follow-up must isolate and verify those modules before
the feature can be activated.

## Goal

Provide a supervised, auditable path from an application requirement to a validated Docker staging workspace through the authenticated Express gateway and the Rust sidecar.

## Non-goals

- No arbitrary access to the host filesystem.
- No unattended production deploys, destructive migrations, force-pushes, or secret access.
- No claim that simulated sandbox, testing, rollback, or autonomous execution is production-ready.
- No replacement of the Python Device Agent or public landing experience.

## Security and ownership invariants

- Every project belongs to an `account_id` governed by `account_members`.
- Every workspace is registered under an account-approved root and is canonicalized before use.
- Every tool action carries `account_id`, `project_id`, `workspace_id`, `run_id`, actor identity, policy version, and approval context.
- Approval is checked against an action hash and is single-use. Reporting `requires_approval` is not sufficient to authorize execution.
- Browser clients call Express only. The Rust sidecar is not a public browser API.
- Secrets, private keys, minors' data, and private source code are not written to blockchain records.

## Initial lifecycle

`draft -> planned -> awaiting_approval -> running -> validated -> staged`

Failure states: `failed`, `rolled_back`, `cancelled`.

## Adaptive operating model

The agent is not a fixed checklist executor. It maintains the approved product goal
and continuously reevaluates implementation decisions against new evidence.

Each run may produce a **replan proposal** when one of these signals changes:

- the codebase structure, contracts, tests, runtime health, or observed metrics;
- a requirement, dependency, security constraint, or account policy;
- validated market, competitor, domain, or user research;
- a better implementation option discovered during comparison or experimentation.

Every replan must preserve:

1. the original goal and explicit acceptance criteria;
2. completed validated work and its evidence;
3. security, privacy, tenant isolation, and non-destructive operation rules;
4. a clear reason, evidence sources, alternatives considered, expected benefit, cost,
   reversibility, and new acceptance checks.

The agent may explore, compare, combine, or reject ideas, but it must not silently
change the product objective, expand into an unrelated domain, or apply a speculative
change directly to the active application. Exploration produces a proposal, experiment,
or isolated branch; promotion still requires validation and the applicable approval.

### Evidence levels

- **Observed**: repository, runtime, tests, logs, metrics, or a cited external source.
- **Inferred**: a reasoned conclusion derived from observed evidence and marked as such.
- **Proposed**: an unvalidated option that requires an experiment or human decision.
- **Validated**: an option supported by reproducible checks and acceptance evidence.

The agent must label these levels in its plan, memory, dashboard, and certificate. It
must never present an inferred market claim or simulated test result as validated fact.

### Decision loop

`observe -> retrieve -> compare -> decide -> plan -> implement -> validate -> learn`

The loop is bounded by the run objective, a budget (time, tools, tokens, and changes),
and a stopping condition. When evidence is insufficient or alternatives have similar
value, the agent records uncertainty and asks for a decision instead of inventing
confidence.

### Learning and memory

Only verified outcomes, rejected alternatives with reasons, regressions, successful
patterns, and explicit human decisions become durable operational memory. Memory is
scoped by account, project, workspace, and run; sensitive source and personal data are
classified before retrieval. The model is not retrained automatically by this memory.

### Product intelligence boundary

Market and competitor research may inform proposals, positioning, prioritization, and
experiments. It may not copy protected code, confidential data, or private designs.
External claims require source, timestamp, confidence, and a validation plan before
they influence a production decision.

## Decision quality and useful mathematics

The agent must pause before material decisions and question its own conclusion:

- What problem is actually being solved?
- What evidence supports the conclusion?
- What evidence would disprove it?
- Is the proposed action reversible?
- What is the cost of being wrong versus the cost of waiting?
- Does this improve the approved objective or merely add novelty?
- Is there a simpler option with similar value?

Confidence is not a command threshold. A reported `75%` is an input to reasoning,
not permission to execute automatically. The agent should estimate, where meaningful:

- expected value: `probability of success * benefit - probability of failure * impact`;
- uncertainty and evidence quality;
- implementation, operational, security, and opportunity cost;
- reversibility and blast radius;
- time to validate;
- confidence in the prediction versus confidence in the measurement.

The final decision is contextual. A low-risk, cheap, reversible experiment may be
worth running at moderate confidence. A destructive migration, privacy-sensitive
operation, production deploy, or action affecting minors requires stronger evidence
and explicit approval even when its predicted benefit is high. A high-confidence
prediction does not override policy, safety, privacy, or tenant-isolation rules.

The agent must distinguish:

- **prediction**: what it expects to happen;
- **measurement**: what actually happened;
- **causal evidence**: whether the action caused the result;
- **decision value**: whether the result is worth adopting.

It must use ranges and scenarios when false precision would mislead. For example,
`70-80% confidence, low blast radius, reversible in 5 minutes` is more useful than
an unexplained `75.4%`. Every approved experiment records a hypothesis, metric,
baseline, stopping rule, and adoption or rollback condition.

## Multimodal application factory

The factory may generate images, storyboards, voice, and video as application
artifacts. Rust remains the policy, orchestration, resource, audit, and delivery core;
specialized image/video/audio models run behind provider adapters or isolated workers.

### Media flow

`brief -> storyboard -> asset plan -> provider selection -> generation -> quality checks -> review -> publish`

The agent should support:

- text-to-image and image-to-image generation;
- text-to-video and image-to-video generation;
- reference images, brand/style constraints, camera and timing instructions;
- subtitles, voiceover, music, aspect ratios, thumbnails, and accessibility variants;
- upscaling or re-rendering for HD and higher-resolution deliverables when the provider supports it;
- multiple candidate generations followed by comparison against the brief;
- provenance, prompt, model/provider, seed when available, source assets, rights status,
  resolution, duration, cost, and validation results.

Resolution is an artifact requirement, not a promise. The agent must check what the
selected provider actually supports, whether the requested resolution is native or
upscaled, the duration limits, watermark/license terms, latency, cost, and whether
the result is suitable for commercial use. It must never claim 4K or 8K merely because
the request asked for it.

Media jobs are asynchronous and resumable. Each job has an idempotency key, account,
project, run, provider, model, input hashes, output hashes, budget, status, retry
policy, and cancellation path. Secrets remain in the provider gateway and are never
sent to the model as source context. Generated media is scanned for policy, privacy,
copyright, malware in attached files, and required brand or accessibility checks.

Provider adapters are replaceable. A provider such as Seedance or an equivalent model
is an implementation choice behind the adapter, not a hard dependency of the Rust
core. The factory can compare providers by quality, latency, resolution, reliability,
rights, and cost, then select the best option for the context or request approval when
the trade-off is material.

## Universal knowledge and communication layer

"Universal knowledge" means broad, source-grounded access across domains, not a
claim that the agent permanently stores or perfectly knows everything that exists.
The agent should retrieve, compare, date, classify, and cite knowledge as needed,
while preserving the product objective and the user's intent.

### Domain map

The knowledge layer should support at least these families:

- **Formal sciences**: mathematics, logic, statistics, probability, computer science,
  information theory, cryptography, and theoretical models.
- **Natural sciences**: physics, chemistry, astronomy, earth science, climate,
  biology, neuroscience, ecology, energy, and gravitational systems.
- **Engineering and technology**: software, hardware, networks, AI, robotics,
  cybersecurity, distributed systems, databases, manufacturing, infrastructure,
  media systems, and human-computer interaction.
- **Health and life**: medicine, public health, nutrition, psychology, accessibility,
  education, child safety, and wellbeing. Sensitive advice requires stronger sources
  and a clear boundary against diagnosis or emergency substitution.
- **Society and human systems**: history, geography, languages, anthropology,
  sociology, politics, public administration, law, ethics, religion, and culture.
- **Business and markets**: economics, finance, accounting, operations, strategy,
  entrepreneurship, product management, sales, marketing, competitors, pricing,
  ESG, sustainability, and supply chains.
- **Creative and media**: writing, design, visual arts, music, film, games,
  storytelling, branding, user experience, image, audio, and video production.
- **Practical world**: construction, agriculture, transport, logistics, food,
  environment, sports, household systems, careers, and everyday problem solving.
- **Frontier and uncertain fields**: quantum computing, advanced energy, space,
  speculative engineering, emerging markets, and new research. These require
  explicit uncertainty labels and must never be promoted as established fact.

This map is extensible. A new domain is added through a source adapter, evaluation
rules, sensitivity classification, and validation strategy rather than by silently
teaching the model unsupported claims.

### Knowledge record

Every external or retrieved claim that influences a decision should carry:

`domain, claim, source, publisher, timestamp, evidence_level, confidence,
assumptions, counterevidence, applicability, and expiry_or_review_date`.

The agent should distinguish facts, interpretations, forecasts, opinions, analogies,
and fictional or speculative material. It should compare independent sources when the
claim matters and say when the available evidence is incomplete or contradictory.

### Natural language and voice understanding

The conversation layer must preserve meaning across spoken language, interruptions,
repetition, self-correction, slang, accent, incomplete phrases, emotional tone, and
topic changes. It should normalize the user's message into:

- intended outcome;
- constraints and preferences;
- urgency and risk tolerance;
- entities, dates, quantities, and references;
- explicit requests versus ideas placed on the table;
- unresolved ambiguity;
- next useful action.

The agent should respond in the user's working style: direct, concise, concrete,
warm, and technically honest. It should explain complex subjects in layers, lead with
the actionable conclusion, preserve important caveats, and avoid unnecessary jargon.
It should ask one focused question only when ambiguity blocks a safe or useful action;
otherwise it should make a reasonable, visible assumption and continue.

Conversation fluency is not permission to infer private facts, diagnose the user,
or silently change the objective. The agent must maintain a distinction between what
the user said, what the agent inferred, and what it recommends.

## In-scope surfaces

- `server/routes/agent.ts`
- `server/routes/loader.ts`
- `server/middleware/auth.ts`
- `server/services/rustBridge.ts`
- `landing-next/src/components/ide/IDEDashboard.tsx`
- `landing-next/src/components/agent/ByeButAgentConsole.tsx`
- `rust-sidecar/src/api/agent.rs`
- `rust-sidecar/src/modules/file_system.rs`
- `rust-sidecar/src/modules/command_executor.rs`
- `rust-sidecar/src/modules/git_operations.rs`
- `rust-sidecar/src/agent_interface/security_sentry.rs`
- `rust-sidecar/src/autonomous/`
- `rust-sidecar/src/code_evolution/`
- `supabase/migrations/`

## First acceptance gates

1. Unauthenticated agent requests return `401` at Express.
2. A user without account membership cannot read or mutate an agent project.
3. Browser source contains no direct agent calls to the Rust port.
4. File, command, Git, and delete operations cannot escape the registered workspace.
5. An unapproved action is persisted as pending and is not executed.
6. Generated staging results come from real process exit codes and captured output.
7. A run certificate is rejected when approvals, tests, security scan, or audit evidence are incomplete.

## Rollback

Revert the implementation commit and leave existing device-agent and public landing contracts unchanged. Database changes must be additive and applied only to the development project after RLS tests pass.

## Verification commands

```powershell
npm run type-check
npm run lint
cargo check --manifest-path rust-sidecar/Cargo.toml
cargo test --manifest-path rust-sidecar/Cargo.toml
```

Any unavailable or unreliable suite must be reported; `skip` is not `pass`.
