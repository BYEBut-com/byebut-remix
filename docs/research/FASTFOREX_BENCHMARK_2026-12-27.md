# Benchmark fastFOREX + Python Requests → ByeBut

> **Creado**: 2026-12-27 · **Estado**: ✅ analizado y absorbido
> **Material**: pricing page de fastFOREX (`fastforex.io/pricing`, markdown
> canónico provisto por el usuario) + documentación "Uso avanzado" de
> Python Requests (español).
> **Veredicto**: no contratar fastFOREX hoy; queda catalogado como fuente
> paga P2. Requests: revisado, no aplicable al stack.

---

## 1. Qué es fastFOREX

API paga de datos financieros: FX (2.300+ pares con bid/ask), 500+ crypto,
170+ monedas fiat, metales preciosos y básicos (oro, plata, platino,
paladio, cobre, aluminio, plomo, níquel, zinc). Cuatro planes
($18 / $36 / $54 / $83 USD mes) que se diferencian por **velocidad de
updates** (60s → 30s → 1s realtime) y **profundidad** (midpoint → bid/ask
→ OHLC + metals), todos con 1M calls/mes incluidos. WebSocket streaming
es un tier aparte (no add-on). Billing vía Paddle (Merchant of Record).
Trial 7 días sin tarjeta. SLA 99.95% con compensación en renovación.

## 2. Tabla comparativa: fastFOREX ↔ ByeBut

| Capacidad fastFOREX                          | ¿Lo tenemos? | Dónde / gap |
| -------------------------------------------- | ------------ | ----------- |
| FX fiat daily (170+ monedas)                 | ✅           | `fx_frankfurter` (219 monedas, diario) + `uy_bcu_fx` (BCU UYU) |
| FX bid/ask realtime (2.300 pares)            | ❌           | No hay fuente spot intradía; para oráculos predict→resolve el daily alcanza |
| OHLC / candlesticks 55 años                  | ❌           | No tenemos histórico OHLC; sería útil como *features* del ensemble, no como scalar |
| Crypto precios (500+)                        | ✅ parcial   | `finance_binance_btc` + `finance_coingecko` (BTC/ETH majors; no 500 pares) |
| Metales XAU/XAG spot                         | ✅           | `metals_xau` vía xaus.com (gratis, sin key) |
| Metales extra (PTA, palladium, cobre, etc.)  | ❌           | Gap real — Stooq tendría `PL=F`, `PA=F`, `HG=F` gratis pero el oráculo `indices_stooq` está caído por anti-bot (deviation 2026-11-19) |
| WebSocket streaming                          | ❌           | No aplica al modelo predict→resolve (batch diario/horario) |
| API keys + Console + billing                 | ✅           | `DATA_PRICING.apiAccess` (apiCallsIncluded + overagePerCallUSD) — mismo esquema que fastFOREX |
| MCP Server para LLMs                         | ✅ análogo    | Nuestro swarm expone `/api/v1/subagents/*` y oráculos consumibles por agentes; no hace falta MCP externo |

## 3. Veredicto

**No contratar.** El grid de oráculos cubre gratis ~80% del caso de uso
real: los oráculos son predict→resolve con cadencia horaria/diaria; no
necesitamos bid/ask realtime ni streaming. Lo que fastFOREX vende como
Premium ($54/mes) nosotros lo obtenemos a $0 con xaus + Frankfurter +
datosuruguay + Binance + CoinGecko.

**Disparadores para reevaluar** (cualquiera justifica el gasto):
- Un producto necesita quotes FX/metal **intradía** (dashboard trading,
  feature de "precio ahora" en vertical fintech — hoy bloqueada por
  legal-gate de todas formas).
- `indices_stooq` no se revive y se necesita amplitud de metales
  (platino/paladio/cobre) como oráculos — fastFOREX Premium sería la
  fuente más barata con SLA.
- Se construye un producto de datos B2B donde el cliente exija OHLC
  histórico de 55 años.

**P2 documentado** en `docs/ORACLE_CATALOG.md` §"NO son oráculos" →
fuentes pagas evaluadas.

## 4. Lecciones de pricing absorbidas

fastFOREX estructura el precio por **velocidad de datos + profundidad**,
no por cantidad de features. Análogos que ya tenemos o podemos copiar:

| Patrón fastFOREX                          | Estado ByeBut |
| ----------------------------------------- | ------------- |
| Trial 7 días, sin tarjeta, solo email     | ✅ `trialDays` en FAMILY_PRICING / SCHOOL pilot 60 días |
| Descuento anual ~17%                      | ✅ `annualSavingsPct` en CORPORATE_TIERS / FAMILY_PRICING |
| 1M calls incluidos + precio por volumen   | ✅ `DATA_PRICING.apiAccess.apiCallsIncluded` + `overagePerCallUSD` — mismo modelo |
| WebSocket como **tier separado**, no add-on | 📌 Lección: si algún día vendemos streaming/datafeed, va como plan propio, no como feature regalada del plan base |
| Volume pricing escalonado (>6M calls −5%) | 📌 Si `apiAccess` escala, copiar la tabla de volumen en vez de overage lineal |
| Merchant of Record (Paddle)               | 📌 Opción futura para billing USD global; hoy Mercado Pago UY cubre el mercado objetivo |
| SLA con compensación en renovación        | 📌 Si se vende API datafeed B2B, incluir SLA verificable en el contrato |

## 5. Python Requests (docs "Uso avanzado")

Revisado: sesiones persistentes, `PreparedRequest`, hooks de respuesta,
streaming, proxies, timeouts connect/read, transport adapters, auth
custom. **No aplicable**: el repo es Rust (sidecars) + TypeScript/Next
(server y landing); los scripts de automatización son `.mjs` (Node).
Los conceptos útiles ya están cubiertos por `reqwest` + `http_get_*`
en `oracles/mod.rs` (client compartido, semáforo de concurrencia,
retry con `Retry-After`, timeouts). Se archiva esta nota; no genera
tareas.

## 6. Fix aplicado en esta sesión

`packages/pricing/src/helpers.ts` tenía `DEFAULT_EXCHANGE_RATES`
hardcodeadas y desactualizadas (UYU=40 cuando el BCU marca 41.3;
ARS=900 cuando el real es ~1629 — error del ~80%). Consumida por
`convertCurrency`/`getExchangeRate` → `pricing-view.ts`,
`GlobalUniversalCheckoutModal.tsx`, `CheckoutContent.tsx`.

Fix (vía PatchAgent del swarm):
- Tasas refrescadas al 2026-12-27: UYU 41.3 (BCU 2026-12-24), EUR 0.935,
  ARS 1629, BRL 5.65, MXN 19.92, CLP 1015, COP 3400, PEN 3.49
  (Frankfurter/ECB).
- Override por env `BYEBUT_FX_RATE_<MONEDA>` (ej. `BYEBUT_FX_RATE_UYU`)
  sin necesidad de deploy.
- Comentario honesto: sigue siendo snapshot estático.

**Follow-up P1** (no hecho, queda para otra sesión): rate vivo —
exponer la última observación `uy_indices:exchange-rates/usd:usd` del
market_data (`GET /api/v1/market-data/series/.../history`) vía API route
de Next o fetch server-side en pricing-view. Requiere hacer async la
cadena de view-models; evaluar costo/beneficio antes (los precios UYU
nativos de planes familiares ya son correctos vía `monthlyUYU`).

## 7. Verificación

- [x] Tasa BCU real verificada contra `datosuruguay.com/api/v1/exchange-rates` (USD=41.3, 2026-12-24)
- [x] Tasas LatAm verificadas contra `api.frankfurter.dev/v2/rates` (2026-12-27)
- [x] Fix aplicado por **PatchAgent** (swarm, task `5c5550ce`) — diff verificado en disco
- [x] `npm run build` + `type-check` de `packages/pricing` limpios; `dist/` rebuildeado
- [x] Smoke: `convertCurrency(10,'UYU')` → 413; `BYEBUT_FX_RATE_UYU=50` → 500 (override OK)
- [x] `npm run docs:verify` → 0 errores (tras `docs:gen` regenerar facts.json)
