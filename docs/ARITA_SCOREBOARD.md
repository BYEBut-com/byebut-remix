# ARITA Scoreboard — métricas verificadas del stack

> Generado por `scripts/arita-bench.mjs` el 2026-12-19T18:57:08.218Z — undefined corridas por sonda.
> Números medidos contra endpoints vivos. No auto-reportados. Regenerar: `npm run arita:bench`.

## Reflejos (latencia /health por sidecar)

| Sidecar | Puerto | p50 ms | p95 ms | max ms | estado |
|---|---|---|---|---|---|
| byebut-sidecar | 8080 | 3 | 9 | 9 | ✅ |
| rust-ws-server | 8085 | 1 | 1 | 1 | ✅ |
| rust-media-sidecar | 8083 | 1 | 1 | 1 | ✅ |
| rust-autonomous-sidecar | 8084 | 0 | 1 | 1 | ✅ |
| rust-prediction-sidecar | 8087 | 0 | 1 | 1 | ✅ |
| rust-sidecar-core | 8091 | 0 | 1 | 1 | ✅ |
| rust-game-dev-sidecar | 8090 | 1 | 1 | 1 | ✅ |
| rust-dev-core-gateway | 4040 | 0 | 1 | 1 | ✅ |
| rust-llm-sidecar | 8092 | 0 | 1 | 1 | ✅ |
| rust-tech-lead-sidecar | 8094 | 0 | 1 | 1 | ✅ |

## Sweep (tick simultáneo — skew del enjambre)

- 10/10 sidecars respondieron en 31ms · **skew 4ms**
- más lento: rust-ws-server (8ms)

## Cerebro (smoke de agentes :8084)

- Sondas: **75/75** ok · wall total 4448ms · agent p50 0ms · p95 2694ms · max 4278ms

| Agente | wall_ms | estado |
|---|---|---|
| AccessibilityTestAgent | 0 | ✅ |
| ArgosAgent | 0 | ✅ |
| AssetDiscoveryAgent | 0 | ✅ |
| AssetGeneratorAgent | 1950 | ✅ |
| AutoDiscoveryAgent | 0 | ✅ |
| AutoRepairAgent | 0 | ✅ |
| BrowserAgent | 2505 | ✅ |
| CasinoGameAgent | 1049 | ✅ |
| ChiefOfStaffAgent | 0 | ✅ |
| ChronosAgent | 0 | ✅ |
| CiDoctorAgent | 0 | ✅ |
| CoachAgent | 0 | ✅ |
| CodeAnalysisAgent | 0 | ✅ |
| CodeGenerationAgent | 0 | ✅ |
| CodeHealthAgent | 0 | ✅ |
| CommandExecAgent | 0 | ✅ |
| CompassAgent | 1980 | ✅ |
| CompilerFixAgent | 0 | ✅ |
| ComplianceAgent | 0 | ✅ |
| ContextAgent | 0 | ✅ |
| ContextBrokerAgent | 2904 | ✅ |
| CreativityAgent | 0 | ✅ |
| DataAnalystAgent | 0 | ✅ |
| DebtTrackerAgent | 0 | ✅ |
| DiffReviewAgent | 0 | ✅ |
| DocFreshnessAgent | 0 | ✅ |
| DocsVerifierAgent | 3449 | ✅ |
| DocumentationAgent | 2694 | ✅ |
| DuoSimAgent | 891 | ✅ |
| E2ETestAgent | 0 | ✅ |
| EnvMeshAgent | 0 | ✅ |
| FusionDelegateAgent | 973 | ✅ |
| GapAnalyzerAgent | 0 | ✅ |
| GroundTruthAgent | 0 | ✅ |
| GuardianBriefingAgent | 0 | ✅ |
| ImprovementDiscoveryAgent | 0 | ✅ |
| InsightsAgent | 0 | ✅ |
| IntegrationTestAgent | 0 | ✅ |
| InternalToolsAgent | 0 | ✅ |
| MarketAgent | 0 | ✅ |
| MathPrimitivesAgent | 899 | ✅ |
| MigrationEngineerAgent | 0 | ✅ |
| MigrationValidatorAgent | 0 | ✅ |
| NexusAgent | 0 | ✅ |
| ObservabilityAgent | 2501 | ✅ |
| OracleScribeAgent | 0 | ✅ |
| OutputTransformerAgent | 0 | ✅ |
| PatchAgent | 0 | ✅ |
| PatentForgeAgent | 0 | ✅ |
| PerfOptimizerAgent | 0 | ✅ |
| PerformanceTestAgent | 0 | ✅ |
| PlanningAgent | 0 | ✅ |
| PluginBuilderAgent | 1734 | ✅ |
| PrShepherdAgent | 0 | ✅ |
| PredictionValidationAgent | 0 | ✅ |
| PredictionsAgent | 950 | ✅ |
| ReleaseTesterAgent | 923 | ✅ |
| RepoInspectorAgent | 0 | ✅ |
| RepoProfilerAgent | 0 | ✅ |
| RevenueValidatorAgent | 0 | ✅ |
| SecurityAgent | 0 | ✅ |
| SecurityTestAgent | 0 | ✅ |
| SemanticReviewAgent | 0 | ✅ |
| ServiceGuardianAgent | 0 | ✅ |
| SimScenarioAgent | 895 | ✅ |
| TechnologyAgent | 0 | ✅ |
| TestExecutionAgent | 0 | ✅ |
| UnitTestAgent | 0 | ✅ |
| UptimeSentryAgent | 0 | ✅ |
| WarningCleanerAgent | 0 | ✅ |
| WebSearchAgent | 4278 | ✅ |
| WiringAuditAgent | 933 | ✅ |
| WorkflowAgent | 0 | ✅ |
| WorkflowImporterAgent | 0 | ✅ |
| WorkspaceWriterAgent | 0 | ✅ |

## Web

- Express :3102 — p50 5ms · p95 22ms · fallos 0
- Landing :3100 — HTTP 200 en 56ms

## Datos (TCP connect RTT)

- postgres_54322 — p50 6ms · p95 11ms · ✅
- redis_6379 — p50 2ms · p95 6ms · ✅

## Enjambre (event bus :8084)

```json
{
 "raw_keys": [
  "by_event",
  "by_repo",
  "persistence",
  "recent_events",
  "stream",
  "timestamp",
  "top_failing_agents",
  "total_events"
 ],
 "by_event": {
  "agent.completed": 36817,
  "agent.failed": 1724,
  "agent.gated": 110,
  "agent.pending_approval": 56,
  "containment.halt": 5,
  "containment.reset": 6,
  "duo.completed": 100,
  "duo.round": 104,
  "handoff": 72,
  "maintenance.completed": 7,
  "mission.completed": 480,
  "power.prewarm": 630,
  "power.prewarm_candidate": 509,
  "power.reconcile": 237,
  "power.sleep": 202,
  "power.wake": 174,
  "session.compaction": 185,
  "session.distilled": 412,
  "session.end": 42,
  "session.prompt": 1058,
  "session.start": 270,
  "session.turn_verified": 756,
  "sidecar.recovered": 2,
  "sidecar.unhealthy": 7,
  "silicon.grade_change": 46,
  "smoke.completed": 1802,
  "spec.candidate": 124,
  "uptime.check": 23261,
  "verification.rejected": 14,
  "write_intent": 121
 },
 "by_repo": {
  "abisalis": 1,
  "byebut-com-byebut-remix": 1,
  "byebut-remix": 62370,
  "c-users-byebu-desktop-byebut-remix": 1,
  "opiticode": 2,
  "orbita": 49,
  "smoketest": 1,
  "unscoped": 6908
 },
 "persistence": {
  "autorestore": true,
  "autosave_secs": 300,
  "file": "C:\\Users\\byebu\\Desktop\\ByeBut Remix\\.local-runtime\\event-stats.json",
  "snapshot_exists": true,
  "snapshot_exported_at": "2026-12-19T18:53:26.192694900+00:00"
 },
 "recent_events": [
  {
   "agent_name": null,
   "event": "uptime.check",
   "execution_time_ms": null,
   "repo": "byebut-remix",
   "source": "uptime-sentry",
   "success": null,
   "task_type": "uptime_sentry",
   "timestamp": "2026-12-19T18:56:56.951286500+00:00"
  },
  {
   "agent_name": null,
   "event": "uptime.check",
   "execution_time_ms": null,
   "repo": "byebut-remix",
   "source": "uptime-sentry",
   "success": null,
   "task_type": "uptime_sentry",
   "timestamp": "2026-12-19T18:56:05.995275300+00:00"
  },
  {
   "agent_name": null,
   "event": "uptime.check",
   "execution_time
```

---
_Histórico: `.agents/data/arita/bench-*.json`_
