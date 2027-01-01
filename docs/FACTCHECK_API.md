# ByeBut FactCheck API

Verificación factual soberana multi-país. Estadísticas oficiales nacionales
**frescas y sin Google** (INE Uruguay, BCRA Argentina, BCB Brasil, FRED/BLS
EE.UU., Eurostat UE, World Bank global), RSS por país, evidencia web y
salida **schema.org ClaimReview** lista para SEO.

- **Endpoint**: `POST https://api.byebut.com/api/v1/factcheck` (producción, vía Cloudflare Tunnel → Express :3102 → proxy same-origin → sidecar :8087)
- **Auth**: `Authorization: Bearer <key>` o header `x-api-key` (si el server
  tiene keys configuradas). Sin keys = abierto (dev).
- **Planes**: `free` 10 req/día · `pro` 1000/día · `business` 10K/día ·
  `enterprise` ilimitado · `credits` pay-per-use (wallet, sin límite diario).
- **Rate limit**: por minuto configurable (`BYEBUT_FACTCHECK_RATE_PER_MIN`;
  keys `credits` usan `BYEBUT_FACTCHECK_CREDITS_RATE_PER_MIN`, default 10).
- **Cobertura**: ~110 países, detección automática por claim (es/en).

## Request

```json
{
  "text": "La inflación de Uruguay fue 4.9% en 2026. El desempleo bajó a 5%.",
  "country": "uy",
  "mode": "fast",
  "max_claims": 5,
  "webhook_url": "https://tu-dominio.com/hooks/factcheck"
}
```

También acepta `claims: ["...", "..."]` para saltear la extracción.
`mode: "llm"` agrega veredicto semántico con LLM local (más lento).
`webhook_url` recibe el reporte completo por POST al finalizar.

## Response (extracto)

```json
{
  "status": "ok",
  "claims_found": 1,
  "claims_checked": 1,
  "country": "uy",
  "mode": "fast",
  "sources_retrieved": 3,
  "claims": [
    {
      "claim": "La inflación de Uruguay fue 4.9% en 2026",
      "verdict": "supported",
      "confidence": 0.8,
      "evidence": [
        {
          "source": "INE Uruguay (vía datosUruguay)",
          "url": "...",
          "snippet": "inflación IPC acumulada 12 meses — 2026-10: 4.9%"
        }
      ],
      "notes": ["...dato nacional fresco"]
    }
  ],
  "claim_review": [
    {
      "@context": "https://schema.org",
      "@type": "ClaimReview",
      "claimReviewed": "La inflación de Uruguay fue 4.9% en 2026",
      "reviewRating": {
        "ratingValue": 4,
        "bestRating": 4,
        "worstRating": 1,
        "alternateName": "True"
      },
      "author": { "@type": "Organization", "name": "ByeBut FactCheck" },
      "datePublished": "2026-11-13T16:00:00Z"
    }
  ],
  "checked_at": "2026-11-13T16:00:00Z"
}
```

Veredictos: `supported` · `partially_supported` · `contradicted` ·
`insufficient_evidence` (conservador: sin evidencia no afirma).

El bloque `claim_review[]` se embebe directo en HTML:

```html
<script type="application/ld+json">
  [{/* pegar claim_review[0] acá */}]
</script>
```

## Ejemplos

### curl

```bash
curl -X POST https://api.byebut.com/api/v1/factcheck \
  -H "Content-Type: application/json" \
  -H "x-api-key: TU_KEY" \
  -d '{"claims":["La inflacion de Argentina fue 33% en 2026"],"country":"ar"}'
```

### JavaScript (Node / browser)

```js
const res = await fetch('https://api.byebut.com/api/v1/factcheck', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-api-key': process.env.BYEBUT_KEY,
  },
  body: JSON.stringify({
    text: 'Post o artículo a verificar',
    country: 'uy',
  }),
});
const report = await res.json();
// report.claims[].verdict · report.claim_review[] para schema.org
```

### Python

```python
import requests

r = requests.post(
    "https://api.byebut.com/api/v1/factcheck",
    headers={"x-api-key": "TU_KEY"},
    json={"claims": ["El desempleo en Uruguay fue 7.1% en 2026"], "country": "uy"},
    timeout=120,
)
report = r.json()
for c in report["claims"]:
    print(c["verdict"], c["confidence"], c["claim"])
```

## Otros endpoints

| Método | Ruta                                     | Descripción                              |
| ------ | ---------------------------------------- | ---------------------------------------- |
| GET    | `/api/v1/factcheck`                      | Esta documentación (JSON)                |
| GET    | `/api/v1/factcheck/health`               | Estado del servicio                      |
| GET    | `/api/v1/factcheck/usage`                | Consumo por API key (auth)               |
| GET    | `/api/v1/factcheck/metrics`              | Métricas de producto (auth) — ver abajo  |
| POST   | `/api/v1/factcheck/admin/keys`           | Emitir key (admin)                       |
| GET    | `/api/v1/factcheck/admin/keys`           | Listar keys (admin)                      |
| DELETE | `/api/v1/factcheck/admin/keys/{key}`     | Revocar key (admin)                      |
| GET    | `/api/v1/factcheck/wallet`               | Saldo + ledger de créditos (auth)        |
| POST   | `/api/v1/factcheck/admin/wallet/grant`   | Ajuste manual de créditos (admin)        |
| POST   | `/api/v1/factcheck/admin/billing-events` | Eventos de billing Express→sidecar (adm) |

## Métricas de producto (`GET /metrics`)

Requiere una API key válida (mismo auth que `/usage`). Devuelve:

- `totals` — requests, claims, sources, latencia media, `persisted`.
- `latency_percentiles_ms` — p50/p95/p99 de `verify_claims` (nearest-rank).
- `activated_keys` — keys con ≥1 request (activación).
- `by_key[]` — requests, claims, latencia media, first/last seen por key+plan.
- `billing` — embudo de conversión desde `fc_subscriptions`:
  `checkouts_pending`, `paid`, `cancelled_or_refunded`, `conversion_rate_pct`.
- `quality` — distribución de veredictos + `avg_confidence` +
  `insufficient_evidence_pct`. **Honesto**: es distribución observada, NO
  ground-truth precision (no hay dataset etiquetado aún).
- `credits` — economía del wallet (`credits_summary`): `credits_sold`,
  `credits_consumed`, `credits_refunded_debit`, `credits_granted_adjusted`,
  `outstanding_credits_liability` (pasivo prepago), `low_balance_keys`,
  `negative_balance_keys` (chargebacks pendientes), `low_balance_threshold`.

Los eventos de billing los emite Express (fuente de verdad del dinero):
checkout → `event:"checkout"`, webhook MP approved → `"paid"` (con `api_key`),
refunded/cancelled → `"cancelled"|"refunded"`. Body:
`{external_reference, event, plan?, api_key?, payment_id?, amount?, currency?, payer_email?, credits?}`.

Eventos de créditos (packs pay-per-use): `credits_checkout` →
`credits_purchase` (con `api_key` + `credits`) → `credits_refunded`.
Todos idempotentes por `external_reference` en el ledger.

## Battery / learning

Cada claim verificado se graba fire-and-forget en
`.agents/training/canonical/self_generated/factcheck_learning.jsonl`
(domain `factcheck`, source `agent:factcheck-sidecar`): query = claim,
output = veredicto + confianza + evidencia, metadata = request_id, plan,
country, mode, latency_ms. Dedup por `fc_<request_id>_<idx>`. Nunca bloquea
ni rompe la respuesta del fact-check.

## Persistencia y administración de keys

El servicio persiste en **SQLite** (`BYEBUT_FACTCHECK_DB`, default
`factcheck.db`): API keys con plan, consumo diario por key y log de requests
(auditoría/billing). Sobrevive reinicios — el uso y las keys emitidas por API
no se pierden.

Las keys conviven en dos fuentes: `BYEBUT_FACTCHECK_API_KEYS` (env,
bootstrap) + tabla `fc_api_keys` (runtime). La DB gana en conflicto y los
cambios aplican **en caliente** (se mergean por request).

### Admin (self-serve de keys)

Requiere `BYEBUT_FACTCHECK_ADMIN_KEY` en el server; los endpoints usan
`Authorization: Bearer <admin_key>`:

```bash
# Emitir key nueva (plan free|pro|enterprise, default pro)
curl -X POST https://api.byebut.com/api/v1/factcheck/admin/keys \
  -H "x-api-key: ADMIN_KEY" -H "Content-Type: application/json" \
  -d '{"plan": "pro"}'
# → {"status":"ok","key":"fc_...","plan":"pro"}

# Listar keys (env + sqlite)
curl https://api.byebut.com/api/v1/factcheck/admin/keys -H "x-api-key: ADMIN_KEY"

# Revocar
curl -X DELETE https://api.byebut.com/api/v1/factcheck/admin/keys/fc_... \
  -H "x-api-key: ADMIN_KEY"
```

Si `BYEBUT_FACTCHECK_ADMIN_KEY` no está seteada, los endpoints admin
responden 403 (deshabilitados). Si la DB no abre, el servicio degrada a modo
memoria sin romperse.

## Billing (Mercado Pago) — arquitectura vigente

**La fuente de verdad del dinero es Express (:3002), no el sidecar.**

- Checkout: `POST /api/v1/factcheck/billing/checkout` (Express,
  `server/routes/factcheckBilling.ts`) → preapproval plan mensual en MP con
  `external_reference = fcsub_<plan>_<userId>_<rand>` → `checkout_url`.
- Webhook: `POST /api/payments/webhook` (Express, firma MP verificada) →
  `fcsub_*` approved → `provisionFactCheckKey` → `POST
/api/v1/factcheck/admin/keys` (sidecar) + `factcheck_key_owners` (Supabase);
  refunded/cancelled → revocación. Además emite `billing-events` al sidecar
  para el embudo de conversión.
- El sidecar NO procesa pagos: solo emite/revoca keys (admin API) y registra
  métricas. El módulo `factcheck_billing.rs` (checkout preference única) está
  **desmontado** en `main.rs` — era un flujo legacy contradictorio.

**Precios**: `pro` $49/mes (1.000 req/día) · `business` $299/mes
(10.000 req/día) · `free` 10 req/día · `enterprise` a convenir.

## Créditos pay-per-use (plan `credits`, O2)

Modelo prepago por uso, coexistente con las suscripciones (que no cambian).
Implementado y verificado E2E; **no habilitado comercialmente** hasta que se
active el checkout en producción.

**Tarifa**: `BYEBUT_FACTCHECK_CREDITS_PER_CLAIM` créditos por claim
verificado (default **1**; `BYEBUT_FACTCHECK_CREDITS_PER_CLAIM_LLM` para
`mode:"llm"`). TODO veredicto cobra — incluido `insufficient_evidence`,
porque el cómputo se gastó igual. La reserva es `claims × tarifa` **antes**
de verificar; si se verifican menos claims, la diferencia se reembolsa
(`refund_consume`). Sin saldo → `402 insufficient_credits` con
`credits_required`/`credits_balance`.

**Wallet**: ledger append-only `fc_wallet_ledger` (SQLite). Saldo =
`SUM(delta)`; cada movimiento guarda `reason` (`purchase`, `consume`,
`refund_consume`, `refund_debit`, `grant`, `adjust`), `ref`,
`payment_id` y `balance_after`. Idempotencia por índice único
`(ref, reason)` — webhooks duplicados no duplican movimientos.

**Packs** (server-side, catálogo en `factcheckKeyService.ts`, override
`BYEBUT_FC_CREDIT_PACKS` JSON): `starter` 500cr/$10 · `growth` 2500cr/$40 ·
`scale` 10000cr/$120 USD.

**Checkout**: `POST /api/v1/factcheck/billing/credits/checkout {pack}`
(Express, auth) → preference MP de pago único →
`external_reference = fccred_<pack>_<userId>_<rand>` → webhook `payment`
approved **+ monto validado contra el pack** → `credits_purchase` al
sidecar → acredita la wallet de la key `credits` del usuario
(provisionada on-demand). `refunded`/`charged_back` → `credits_refunded`
→ débito compensatorio; si el saldo queda negativo, el uso queda bloqueado
hasta regularizar.

**Endpoints de usuario (Express, auth de sesión)**:

- `GET /api/v1/factcheck/billing/credits/packs` — catálogo de packs.
- `GET /api/v1/factcheck-keys/credits/wallet` — saldo del usuario sin
  exponer la API key (resuelve la key `credits` interna y proxea al
  sidecar). `has_key:false` si aún no compró.
- UI: sección "Packs de créditos" en `landing-next/src/app/factcheck/
FactCheckLanding.tsx` (precios) — muestra saldo si está logueado y
  redirige a MP checkout.

**Endpoints**:

- `GET /api/v1/factcheck/wallet` — saldo, flag `low_balance`/`negative_balance`,
  últimos 25 movimientos del ledger, tarifa vigente. La key se autentica a
  sí misma; admin puede consultar otra con `?api_key=`.
- `POST /api/v1/factcheck/admin/wallet/grant` — ajuste manual
  `{api_key, credits(±), reason, ref}`; idempotente por `ref`.

**Políticas**: créditos **no vencen** (no hay rollover porque no hay
período — son packs únicos). Overage de suscripciones:
`BYEBUT_FACTCHECK_CREDITS_OVERAGE=on` permite que una key `pro`/`business`
que llegó a su cap diario siga consumiendo del wallet; default **off**
(suscripción y wallet coexisten sin mezclarse).

**Anti-abuso (P4)**: rate limit propio `BYEBUT_FACTCHECK_CREDITS_RATE_PER_MIN`
(default 10 req/min — más estricto que el global), débito previo
(reserva) que impide overspend concurrente, alerta `tracing::warn` +
`low_balance_keys`/`negative_balance_keys` en `/metrics` cuando el saldo
baja de `BYEBUT_FACTCHECK_CREDITS_LOW_BALANCE` (default 10).

**Caveats honestos**: el pipeline webhook→wallet está verificado
end-to-end en modo simulación (Express temporal + webhook firmado +
Supabase real + sidecar) — pendiente solo el cobro real de MP productivo.
`charged_back` de MP se mapea a `refunded`. La validación de monto es
estricta en USD; si MP liquida en otra moneda hay que revisar la config
del pack. Migración `20261123000004` extiende el CHECK de
`factcheck_key_owners.plan` con `'credits'` (aplicada a Supabase remoto).

## Bot WhatsApp/Telegram

Existe un bot de mensajería que consume este API para el usuario final
(verificar forwards virales). Webhooks en Express `:3002`
(`POST /api/v1/bots/whatsapp`, `POST /api/v1/bots/telegram`), cuota gratis
diaria + upsell. Doc completa: `docs/FACTCHECK_BOT.md`.

## Notas honestas

- Las fuentes oficiales nacionales tienen distinto lag: UY/AR/BR/US/UE son
  **mensuales**; el resto del mundo usa World Bank **anual** (~1 año de lag,
  declarado en `notes` de cada claim).
- `insufficient_evidence` no significa "falso": significa que no hay datos
  suficientes para decidir. Política recomendada: bloquear o escalar, nunca
  publicar silenciosamente.
- Benchmark de precisión: `docs/FACTCHECK_BENCHMARK.md` — 47 claims con
  ground truth oficial, reproducible con `scripts/benchmark_factcheck.py`.


---

## Auditoría de frescura — 2026-12-30 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-13
> - Último commit del archivo: 2026-11-22
> - Commits del repo en la ventana de auditoría: 453
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-30T22-11-44Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-31 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-13
> - Último commit del archivo: 2026-12-30
> - Commits del repo en la ventana de auditoría: 428
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-31T00-09-35Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2027-01-01 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-11-13
> - Último commit del archivo: 2026-12-30
> - Commits del repo en la ventana de auditoría: 449
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2027-01-01T00-01-50Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.
