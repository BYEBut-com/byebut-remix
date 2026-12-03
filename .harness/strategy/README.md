# Strategy Portfolio

`portfolio.json` is the durable, version-controlled portfolio of product and engineering opportunities. It is not a fixed roadmap or permission to execute work.

The portfolio separates stable direction and invariants from changeable opportunities; observed evidence from inference, proposals, and validated outcomes; and alternative branches from the human decision to promote one. It is distinct from `.harness/trace/contracts/ACTIVE_AGENT_FACTORY.md`, which governs an individual implementation run.

New evidence may add branches or change what deserves attention. Preserve existing records and decision rationale; do not silently change the north star, mark a proposal verified, edit public claims, or trigger a deploy. Material changes to goals, public behavior, spend, secrets, migrations, or destructive operations require explicit approval.

## Editing

Add a stable kebab-case ID, a falsifiable hypothesis, dated evidence sources, at least two options, benefits/costs/risks, a reversible low-cost experiment where possible, acceptance checks, and a stop condition. Set `parent_id` when an idea branches from another opportunity. Use ranges or qualitative estimates when no measured values exist.

Schema v2 adds the selection-pressure layer:

- `objectives`: weights (0-100, must sum to 100) for `revenue`, `traction`, `funding_anii`, `tech_debt`. Changing weights is a business decision — requires human approval.
- `north_star_metrics`: measurable targets with `current` values updated from real data only.
- Per opportunity: `axes` scores each objective 0-5; `match_terms` are the keywords the Rust `StrategyGate` uses to map runtime tasks to this opportunity (keep them concrete: endpoint names, feature names, Spanish/English variants).
- Weighted score = `Σ axes[i] × weight[i] / 5` on a 0-100 scale. See `node scripts/validate-strategy-portfolio.mjs --report` for the live ranking.

Evidence levels:

- `observed`: directly read from repository, tests, logs, or runtime.
- `inferred`: reasoned conclusion derived from observations.
- `proposed`: untested idea.
- `validated`: reproducible check or experiment supports the claim.
- `evidence`: optional dated status notes; `sources` remain the traceable evidence references used to support claims.

Run `npm run validate:strategy` before submitting changes. Current workflows do not invoke this validator, and it does not verify external services. `--report` prints the weighted ranking and overdue reviews — use it in the weekly strategy review; an overdue `next_review_at` means re-score, promote, or park/retire the opportunity.