# Strategy Portfolio

`portfolio.json` is the durable, version-controlled portfolio of product and engineering opportunities. It is not a fixed roadmap or permission to execute work.

The portfolio separates stable direction and invariants from changeable opportunities; observed evidence from inference, proposals, and validated outcomes; and alternative branches from the human decision to promote one. It is distinct from `.harness/trace/contracts/ACTIVE_AGENT_FACTORY.md`, which governs an individual implementation run.

New evidence may add branches or change what deserves attention. Preserve existing records and decision rationale; do not silently change the north star, mark a proposal verified, edit public claims, or trigger a deploy. Material changes to goals, public behavior, spend, secrets, migrations, or destructive operations require explicit approval.

## Editing

Add a stable kebab-case ID, a falsifiable hypothesis, dated evidence sources, at least two options, benefits/costs/risks, a reversible low-cost experiment where possible, acceptance checks, and a stop condition. Set `parent_id` when an idea branches from another opportunity. Use ranges or qualitative estimates when no measured values exist.

Evidence levels:

- `observed`: directly read from repository, tests, logs, or runtime.
- `inferred`: reasoned conclusion derived from observations.
- `proposed`: untested idea.
- `validated`: reproducible check or experiment supports the claim.

Run `npm run validate:strategy` before submitting changes. CI validates structure and evidence references; it does not decide what to build or verify external services.