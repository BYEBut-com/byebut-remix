# ByeBut FactCheck API

Verificación factual soberana multi-país. Estadísticas oficiales nacionales
**frescas y sin Google** (INE Uruguay, BCRA Argentina, BCB Brasil, FRED/BLS
EE.UU., Eurostat UE, World Bank global), RSS por país, evidencia web y
salida **schema.org ClaimReview** lista para SEO.

- **Endpoint**: `POST /api/v1/factcheck`
- **Auth**: `Authorization: Bearer <key>` o header `x-api-key` (si el server
  tiene keys configuradas). Sin keys = abierto (dev).
- **Planes**: `free` 10 req/día · `pro` 1000/día · `enterprise` ilimitado.
- **Rate limit**: por minuto configurable (`BYEBUT_FACTCHECK_RATE_PER_MIN`).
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
curl -X POST https://TU-HOST/api/v1/factcheck \
  -H "Content-Type: application/json" \
  -H "x-api-key: TU_KEY" \
  -d '{"claims":["La inflacion de Argentina fue 33% en 2026"],"country":"ar"}'
```

### JavaScript (Node / browser)

```js
const res = await fetch('https://TU-HOST/api/v1/factcheck', {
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
    "https://TU-HOST/api/v1/factcheck",
    headers={"x-api-key": "TU_KEY"},
    json={"claims": ["El desempleo en Uruguay fue 7.1% en 2026"], "country": "uy"},
    timeout=120,
)
report = r.json()
for c in report["claims"]:
    print(c["verdict"], c["confidence"], c["claim"])
```

## Otros endpoints

| Método | Ruta                                 | Descripción                |
| ------ | ------------------------------------ | -------------------------- |
| GET    | `/api/v1/factcheck`                  | Esta documentación (JSON)  |
| GET    | `/api/v1/factcheck/health`           | Estado del servicio        |
| GET    | `/api/v1/factcheck/usage`            | Consumo por API key (auth) |
| POST   | `/api/v1/factcheck/admin/keys`       | Emitir key (admin)         |
| GET    | `/api/v1/factcheck/admin/keys`       | Listar keys (admin)        |
| DELETE | `/api/v1/factcheck/admin/keys/{key}` | Revocar key (admin)        |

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
curl -X POST https://TU-HOST/api/v1/factcheck/admin/keys \
  -H "x-api-key: ADMIN_KEY" -H "Content-Type: application/json" \
  -d '{"plan": "pro"}'
# → {"status":"ok","key":"fc_...","plan":"pro"}

# Listar keys (env + sqlite)
curl https://TU-HOST/api/v1/factcheck/admin/keys -H "x-api-key: ADMIN_KEY"

# Revocar
curl -X DELETE https://TU-HOST/api/v1/factcheck/admin/keys/fc_... \
  -H "x-api-key: ADMIN_KEY"
```

Si `BYEBUT_FACTCHECK_ADMIN_KEY` no está seteada, los endpoints admin
responden 403 (deshabilitados). Si la DB no abre, el servicio degrada a modo
memoria sin romperse.

## Billing (Mercado Pago)

| Método | Ruta                                 | Descripción                                      |
| ------ | ------------------------------------ | ------------------------------------------------ |
| GET    | `/api/v1/factcheck/billing/plans`    | Precios públicos (público)                       |
| POST   | `/api/v1/factcheck/billing/checkout` | Crea preferencia MP → `checkout_url`             |
| POST   | `/api/v1/factcheck/billing/webhook`  | Callback de MP → activa la key al confirmar pago |

**Flujo**: `checkout {plan:"pro"|"business", email?}` → devuelve
`api_key` dedicada + `checkout_url` de MP → el cliente paga → MP llama al
webhook → verificamos el pago contra la API de MP (nunca confiamos en el
payload solo) → si `approved`, la key se activa con el plan en caliente.

**Precios** (config `BYEBUT_BILLING_CURRENCY`, default USD):
`pro` $49/mes (1.000 req/día) · `business` $299/mes (10.000 req/día).

**Env necesario para cobrar**:

- `BYEBUT_MP_ACCESS_TOKEN` — Access Token de Mercado Pago (prod o test).
- `BYEBUT_PUBLIC_URL` — dominio público (para `notification_url` de MP).

Sin token, checkout/webhook responden `503 billing_not_configured`.
Las suscripciones quedan en `fc_subscriptions` (SQLite): pending → paid.

## Notas honestas

- Las fuentes oficiales nacionales tienen distinto lag: UY/AR/BR/US/UE son
  **mensuales**; el resto del mundo usa World Bank **anual** (~1 año de lag,
  declarado en `notes` de cada claim).
- `insufficient_evidence` no significa "falso": significa que no hay datos
  suficientes para decidir. Política recomendada: bloquear o escalar, nunca
  publicar silenciosamente.
- Benchmark de precisión: `docs/FACTCHECK_BENCHMARK.md` — 47 claims con
  ground truth oficial, reproducible con `scripts/benchmark_factcheck.py`.
