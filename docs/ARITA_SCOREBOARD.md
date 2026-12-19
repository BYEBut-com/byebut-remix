# ARITA Scoreboard — métricas verificadas del stack

> Generado por `scripts/arita-bench.mjs` el 2026-12-19T03:39:20.815Z — undefined corridas por sonda.
> Números medidos contra endpoints vivos. No auto-reportados. Regenerar: `npm run arita:bench`.

## Reflejos (latencia /health por sidecar)

| Sidecar | Puerto | p50 ms | p95 ms | max ms | estado |
|---|---|---|---|---|---|
| byebut-sidecar | 8080 | 4 | 7 | 7 | ✅ |
| rust-ws-server | 8085 | 1 | 6 | 6 | ✅ |
| rust-media-sidecar | 8083 | 0 | 1 | 1 | ✅ |
| rust-autonomous-sidecar | 8084 | 0 | 1 | 1 | ✅ |
| rust-prediction-sidecar | 8087 | 1 | 1 | 1 | ✅ |
| rust-sidecar-core | 8091 | 0 | 1 | 1 | ✅ |
| rust-game-dev-sidecar | 8090 | 0 | 1 | 1 | ✅ |
| rust-dev-core-gateway | 4040 | 0 | 1 | 1 | ✅ |
| rust-llm-sidecar | 8092 | 0 | 1 | 1 | ✅ |
| rust-tech-lead-sidecar | 8094 | 0 | 1 | 1 | ✅ |

## Sweep (tick simultáneo — skew del enjambre)

- 10/10 sidecars respondieron en 26ms · **skew 2ms**
- más lento: rust-autonomous-sidecar (7ms)

## Cerebro (smoke de agentes :8084)

_omitido (quick)_

## Web

- Express :3102 — p50 6ms · p95 20ms · fallos 0
- Landing :3100 — HTTP 200 en 46ms

## Datos (TCP connect RTT)

- postgres_54322 — p50 5ms · p95 10ms · ✅
- redis_6379 — p50 3ms · p95 5ms · ✅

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
  "agent.completed": 35986,
  "agent.failed": 1681,
  "agent.gated": 69,
  "agent.pending_approval": 56,
  "containment.halt": 5,
  "containment.reset": 6,
  "duo.completed": 99,
  "duo.round": 103,
  "handoff": 70,
  "maintenance.completed": 7,
  "mission.completed": 447,
  "power.prewarm": 630,
  "power.prewarm_candidate": 384,
  "power.reconcile": 237,
  "power.sleep": 202,
  "power.wake": 174,
  "session.compaction": 182,
  "session.distilled": 390,
  "session.end": 40,
  "session.prompt": 1041,
  "session.start": 263,
  "session.turn_verified": 744,
  "sidecar.recovered": 2,
  "sidecar.unhealthy": 7,
  "silicon.grade_change": 40,
  "smoke.completed": 1784,
  "spec.candidate": 122,
  "uptime.check": 22598,
  "verification.rejected": 12,
  "write_intent": 104
 },
 "by_repo": {
  "abisalis": 1,
  "byebut-com-byebut-remix": 1,
  "byebut-remix": 60763,
  "c-users-byebu-desktop-byebut-remix": 1,
  "opiticode": 2,
  "orbita": 49,
  "smoketest": 1,
  "unscoped": 6667
 },
 "persistence": {
  "autorestore": true,
  "autosave_secs": 300,
  "file": "C:\\Users\\byebu\\Desktop\\ByeBut Remix\\.local-runtime\\event-stats.json",
  "snapshot_exists": true,
  "snapshot_exported_at": "2026-12-19T03:36:25.095740100+00:00"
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
   "timestamp": "2026-12-19T03:39:12.446904500+00:00"
  },
  {
   "agent_name": null,
   "event": "uptime.check",
   "execution_time_ms": null,
   "repo": "byebut-remix",
   "source": "uptime-sentry",
   "success": null,
   "task_type": "uptime_sentry",
   "timestamp": "2026-12-19T03:38:12.389050200+00:00"
  },
  {
   "agent_name": "DocFreshnessAgent",
   "event": "agent.completed",
  
```

---
_Histórico: `.agents/data/arita/bench-*.json`_
