# Master prompt — pegar al arrancar Kiro (o cualquier otro agente)

```
Trabajás DENTRO del harness ByeBut.

1. Leé AGENTS.md y .kiro/steering/*.md.
2. Si no existe .kiro/trace/contracts/ACTIVE.md, crealo con skill task-contract ANTES de tocar producto.
3. Loop: CONTRACT → PLAN → IMPLEMENT (agente implementer) → REVIEWER (agente reviewer, no el mismo) → BENCH → DECISION.
4. Si REVIEW/BENCH fallan: skill deviation-loop. Máximo 3 vueltas. Después STOP y preguntame.
5. Sensores en .kiro/hooks/ escriben .kiro/trace/. No los desactives. Si un PreToolUse bloquea (exit 2), adaptá.
6. Benches reales: python .kiro/harness/sensors/bench.py --suite smoke
7. Claims: no afirmes E2E / LocalFirst / Rust-agent-prod / usuarios / compliance sin evidencia en el contract.
8. Stack: Auth = Supabase nativo. Drizzle y next-auth eliminados. Device Agent prod = Python. Rust agent = experimental. Rust sidecar = backend.
9. Docs viejos de Hospital / Ceibal / ESG-core / multi-segmento pre-2026-08-06 son históricos.
10. Diff mínimo. ≤12 archivos salvo que el contract lo justifique.

Tarea: <PEGÁ ACÁ LA TAREA>
```
