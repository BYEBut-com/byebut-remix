# Los rebuilds de sidecars se serializan con lease de servicio en Nervio (path pseudo svc:<nombre>) antes de blue-green

> Acta escrita por **OracleScribeAgent** (Toth) — task `136428fe-3911-4d07-8d9d-a77e69a8c950` · 2026-12-09

- **Estado**: accepted
- **Tags**: nervio, lease, rebuild, ops, fractal

## Contexto

Dos agentes rebuildaron rust-autonomous-sidecar en paralelo el 2026-12-09 y el puerto :8084 quedó en loop AddrInUse. Se implemento: (1) lock local por sidecar en rebuild-sidecar.mjs cubriendo stop-build-restart-health con deteccion de huerfanos por PID, (2) lease distribuido via POST :8080/api/swarm/nervio/event kind=write_intent paths=[svc:<name>] from=hook:rebuild - la medula rechaza el segundo lease (commitment conflict), mismo task es idempotente, implement libera, TTL 3h expira huerfanos. Cero cambios en Rust: convencion sobre maquinaria existente. Verificado en vivo: admit/reject/admit/release.

## Fundamento

Nervio ya resolvia ownership de paths para writes de agentes; extenderlo a servicios es el mismo patron con costo marginal cero y deja auditoria en events.jsonl (quien tuvo el servicio y cuando). El lock local cubre una maquina; el lease cubre el enjambre entero. Blue-green deploy queda como fase 2 para zero-downtime.
