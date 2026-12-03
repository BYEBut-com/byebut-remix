# KeepHonest Agent — Spec Implementable (v1)

> Fecha: 2026-12-02 · Estado: MVP implementado en `scripts/keep-honest/`
> Mandato: verificar que **lo que el sistema afirma de sí mismo** siga siendo verdad.

## Los tres lentes (un solo registry, un solo runner)

| Lente         | Pregunta                  | Probe típico                                                        |
| ------------- | ------------------------- | ------------------------------------------------------------------- |
| **Wiring**    | ¿Está conectado?          | HTTP 200 en ruta canónica, file_contains del mount/proxy            |
| **Freshness** | ¿El valor es actual?      | `last_verified_at` vs `ttl_days`, re-fetch desde `source` declarado |
| **Claims**    | ¿La afirmación es cierta? | docs/reportes/configs contra disco y endpoints vivos                |

## Arquitectura

```
scripts/keep-honest/
  claims.json        ← registry: cada afirmación declara su probe y TTL
  keep-honest.mjs    ← runner: evalúa probes, reporta drift, aplica fixes whitelisted
```

### Formato de claim

```json
{
  "id": "bridge-automation-metrics",
  "claim": "automation metrics viven en :8080/api/v1/automation/metrics",
  "lense": "wiring|freshness|claims",
  "severity": "critical|high|medium|low",
  "probe": { "type": "http|file_contains|file_not_contains|cmd", ... },
  "expect": "...",
  "fix": { "type": "...", "...": "..." },   // opcional, solo whitelist
  "ttl_days": 7                                 // opcional: recheck de riesgos aceptados
}
```

### Probes v1

- `http`: GET/POST a URL (soporta `${SIDECAR_API_KEY}` → header `x-sidecar-key`). Expect: status code o regex sobre body.
- `file_contains` / `file_not_contains`: regex sobre archivo del repo.
- `cmd`: comando shell; expect = exit code 0 o regex sobre stdout.

### Auto-fix whitelist (v1)

Solo fixes **acotados y reversibles**: `append_env_example` (agrega var comentada a `.env.example`).
Todo lo demás → `drift` reportado, nunca auto-modificado. Wiring de código real lo hace
Devin/swarm con review — el agente detecta y propone, no reescribe lógica.

### Guardarraíles

- Ningún probe muta estado del sistema (solo GETs, reads, comandos read-only).
- `cmd` corre con timeout 30s y solo comandos del registry (no arbitrarios).
- Riesgos aceptados (`ttl_days`) se re-evalúan automáticamente: cuando upstream
  cambia (ej: actix-web libera fix de cookie), el claim pasa a `drift` y se revisa.
- El propio registry es un claim: `claims-registry-valid` verifica que el JSON parsea
  y que todo claim tiene probe+expect (el watcher se mira al espejo).

## Roadmap

- v1 (hecho): registry + 5 claims semilla + runner CLI.
- v2: scheduler (cron/pm2 o mission :8084 periódica), salida a Compass/Escuadra.
- v3: lens `freshness` con sources api/db y TTL real (precio USD, APY, accuracy).
- v4: integración con Duo verify — drift crítico exige segundo agente antes de fix.
