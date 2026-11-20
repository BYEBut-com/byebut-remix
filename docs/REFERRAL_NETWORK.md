# Kinship — Red de Referidos Multi-Marca

> Sistema único de referidos para TODAS las identidades/motores de ByeBut.
> No es "código de referido" — es una **red de identidades**: cada marca es
> un nodo y puede referir a cualquier otra. Mismo código, misma lógica,
> N identidades.

## Concepto

```
ByeBut Games ──link──▶ Plan Familia
Plan Familia ──link──▶ Empire Game
Empire Game   ──link──▶ FactCheck API
FactCheck API ──link──▶ ByeBut Games   (cierra el grafo)
```

Cada identidad (nodo) emite links `{brand}-{CODE8}` que apuntan a
cualquier `target_identity`. El crecimiento de una marca alimenta a todas.

## Endpoints (`rust-game-dev-sidecar` :8090)

| Método | Path                                     | Auth          | Descripción                                                          |
| ------ | ---------------------------------------- | ------------- | -------------------------------------------------------------------- |
| POST   | `/api/v1/referrals/links`                | x-sidecar-key | Crear link `{brand, target_identity, target_url, owner_id?, label?}` |
| GET    | `/api/v1/referrals/links/{code}`         | x-sidecar-key | Info pública (sin owner_id)                                          |
| GET    | `/api/v1/referrals/links/{code}/stats`   | x-sidecar-key | clicks + conversions                                                 |
| GET    | `/api/v1/referrals/r/{code}`             | **público**   | Click + redirect 302 al target                                       |
| POST   | `/api/v1/referrals/links/{code}/click`   | x-sidecar-key | Click server-to-server                                               |
| POST   | `/api/v1/referrals/links/{code}/convert` | x-sidecar-key | Conversión idempotente                                               |

## Modelo

- `ReferralLink {code, owner_id, brand, target_identity, target_url, created_at, label}`
- `ReferralClick {code, ts, visitor_hash, referer_host}` — sin PII
- `ReferralConversion {code, conversion_id, ts, value_cents, currency, subject_hash}`

## Privacidad y anti-fraude

- `visitor_hash = blake3(ip|user-agent)[..16]` — dedupe sin guardar IP/UA.
- `conversion_id` idempotente: duplicados no re-cuentan ni re-emiten.
- `owner_id`/`subject_hash` son ids opacos — nunca email/teléfono.
- Solo se persiste dominio del referer, no URL completa.

## Persistencia

JSONL append-only en `reports/referrals/` (override: `BYEBUT_REFERRALS_DIR`):
`links.jsonl`, `clicks.jsonl`, `conversions.jsonl`. Contadores se
reconstruyen al boot → sobrevive restarts sin DB.

## Pendiente para producción

- DB real (Postgres) cuando el volumen lo justifique — el modelo ya es
  el mismo, solo cambia el store.
- Anti-fraude más fuerte (device fingerprinting, velocity limits).
- Dashboard de red: grafo marca→marca con conversión atribulada.
- Atribución multi-toque (cookie first/last-click window).
- Integración con billing: `value_cents`+`currency` ya viajan listos.
