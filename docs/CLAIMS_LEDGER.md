# Claims Ledger — Promesa pública ↔ Realidad verificable

> Creado: 2026-12-24 · Última verificación: ver `reports/claims-latest.md`
>
> **Regla de oro**: todo lo que el sitio, las landings, los docs públicos o los
> dashboards prometen como servicio/producto debe tener una entrada en
> `.harness/claims-ledger.json` con evidencia sondeable. Si la evidencia falla,
> el claim no se publica — o se arregla el producto, o se baja el claim a
> "en desarrollo".

## Por qué existe

El wiring-gate verifica que el frontend *llame* a endpoints existentes; NO
verifica que la promesa comercial sea cierta. Este ledger cierra ese gap:
cada claim publicado tiene un probe (endpoint, página, o atestación manual
con fecha) y un estado de madurez declarado.

## Estados de madurez

| status | Significado |
|---|---|
| `verified` | E2E verificado con evidencia real (testeado live, datos en DB, etc.) |
| `wired` | Endpoint/ruta existe y wiring-gate pasa; sin E2E de punta a punta |
| `dev` | Parcial, demo o en construcción — el copy público NO debe venderlo como terminado |
| `unverified` | Promesa sin evidencia — bloquea publicación |

## Veredictos del verificador

| Veredicto | Significado | Acción |
|---|---|---|
| ✅ PASS | Evidencia responde | Nada |
| ⚠️ WARN | Evidencia viva pero madurez declarada baja | Subir `status` si hay E2E, o bajar el copy |
| ❌ FAIL | Claim publicado cuya evidencia no responde | **Romper el build mental**: arreglar producto o claim |
| ⏭️ SKIP | No sondeable en este modo | Revisar manual |

## Uso

```bash
npm run claims:verify          # todos los claims contra local (:3100/:3102)
npm run claims:verify -- --prod   # contra producción (api.byebut.com / byebut.com)
npm run claims:verify -- --md     # además escribe reports/claims-latest.md
npm run claims:verify -- --json   # salida JSON
npm run claims:mine           # dry-run: qué claims faltan según landing-content.json
npm run claims:mine -- --write   # mergea los faltantes al ledger
npm run claims:mine -- --check   # gate: copy público sin claim = exit 1
```

Exit 1 si hay al menos un FAIL — usar como gate antes de deploy o antes de
agregar claims nuevos al copy de `server/seed/landing-content.json` o landings.

## Dónde corre automáticamente (cableado end-to-end)

| Punto | Qué hace |
|---|---|
| `session:check` | sección `claims` + `legal-gate` (warn, no crítico) |
| `session:next` | claims rotos y bloqueos legales entran al plan priorizado |
| `session-hook` SessionStart | el recordatorio menciona `session:next` |
| **deploy orchestrator** | si el deploy toca web o api → `claims:verify` es **gate duro** (FAIL aborta; `BYEBUT_DEPLOY_SKIP_CLAIMS=1` bypasea) + `legal:check` warn |
| `.local-runtime/claims-latest.json` | resultado persistido del último verify (session-check/next lo leen sin re-probear) |

## Cómo agregar un claim

1. Al escribir copy público nuevo (landing, landing-content.json, dashboard,
   docs públicas), agregar entrada en `.harness/claims-ledger.json`:

```json
{
  "id": "vertical.<nombre>",
  "surface": "landing:<seccion>",
  "claim": "lo que se promete, textual",
  "kind": "cta|feature|vertical|metric|compliance",
  "published": true,
  "status": "wired",
  "evidence": {
    "type": "route",
    "route": "/dashboard/<vertical>",
    "note": "qué prueba"
  },
  "verified_at": null,
  "owner": "<area>"
}
```

2. `evidence.type`: `http` (GET con expect_status, soporta `prod_url`),
   `route` (page.tsx existe + GET a la landing), `manual` (atestación con
   `verified_at` obligatorio para PASS).
3. Correr `npm run claims:verify` antes de mergear.

## Relación con otros gates

- **wiring-gate** (`npm run audit:wiring`): ¿el frontend llama endpoints que
  existen? → conexión.
- **claims:verify**: ¿la promesa pública corresponde a algo real? → verdad.
- **session-proof**: ¿el código nuevo tiene verify posterior? → proceso.
- **LEGAL_GATE.md**: ¿el claim cumple requisitos legales por vertical? → legal.
