# Especificación — Monetización interna de ByeBut (pagos, wallet, token)

> Estado: **borrador de diseño** (2026-12-13). El oráculo/predictor (:8087)
> queda **INTERNO** — la monetización es dentro de la plataforma, no API pública.
> Fuentes: auditoría de código (este doc), búsqueda web verificada (MP UY + BCU),
> prueba de delegación al swarm (:8084).

## 1. Lo que YA existe (verificado en disco — no es stub)

| Pieza | Estado | Path |
|-------|--------|------|
| Servicio Mercado Pago completo | ✅ implementado | `server/services/mercadoPago.ts` — checkout, preapproval (suscripciones), refunds, búsqueda, métricas de revenue, validación de tarjeta |
| Rutas de pagos | ✅ implementado | `server/routes/payments.ts` — subscription-plan, family-subscription, checkout, webhook (con verificación de firma), config |
| Billing ledger + state engine | ✅ implementado | `server/services/webhookPaymentProcessor.ts`, `paymentStateEngine.ts`, `webhookEventLogger.ts` (idempotencia de webhooks) |
| Dunning (cobros fallidos) | ✅ implementado | `server/services/dunningService.ts` — reintentos preapproval MP |
| Pricing SSOT | ✅ implementado | `packages/pricing/` — family, corporate, school, performance, hybrid, ESG, data, mediaforge, consulting, TV |
| Webhook MP en frontend | ✅ proxy | `landing-next/src/app/api/mercado-pago/webhook/route.ts` → Express `/api/payments/webhook` |
| Token BYE (off-chain) | ✅ parcial | `server/services/byeTokenService.ts` — rewards, staking, APY, treasury alerts; `tx_hash` null en modo off-chain |
| L1 token engine | ✅ existe | `rust-sidecar/src/modules/blockchain/layer1_token_engine.rs` |
| Dashboards | ✅ existen | `/dashboard/wallet`, `/dashboard/billing`, componentes `payment/` (CardPaymentForm, UniversalCheckoutModal, InvoiceGenerator) |
| Suscripciones | ✅ parcial | family-subscription, corporate tiers, dunning — falta verificar wiring end-to-end con MP real |

**Conclusión**: la tubería de dinero real (MP → webhook → ledger → suscripción)
ya está construida. Lo que falta es el **modelo de negocio encima** y la
**capa de créditos internos** que convierta pagos en consumibles de plataforma.

## 2. Marco legal Uruguay (verificado)

Leyes: **19.210** (inclusión financiera), **19.731** (medios de pago
electrónicos), **Decreto 353/23**, **Ley 19.574** (prevención de lavado),
facturación electrónica **DGI/CFE**, defensa del consumidor **Ley 17.250**.

### La línea divisoria crítica

| Modelo | Tratamiento BCU | Viabilidad |
|--------|-----------------|------------|
| **Créditos cerrados no canjeables** (se compran con dinero real, solo se gastan en servicios ByeBut, no transferibles, no reembolsables) | Instrumento prepago de circuito cerrado — **no es dinero electrónico**, no requiere autorización IEDE | ✅ viable sin BCU |
| **Billetera con saldo en moneda legal canjeable** | Dinero electrónico → **IEDE**: registro BCU, autorización, solvencia, fondos segregados, solo emisión contra recepción previa de fondos | ❌ requiere autorización BCU (proceso largo) |
| **Token BYE/BAI transferible/negociable/redeemable** | Si tiene valor canjeable o se opera entre usuarios → entra en IEDE o peor (value token / posible CMSP) | ⚠️ zona gris — NO hacerlo redeemable |
| **PSP/cobros para terceros** | Registro en Libro IX BCU (Servicios de Pago y Cobranza) | Solo si se cobra para terceros — ByeBut cobra para sí mismo, no aplica |

**Regla de diseño**: el token interno debe ser **utility token de circuito
cerrado** — se gana/us consumen dentro de la plataforma, nunca se canjea por
dinero ni se transfiere P2P. Eso lo mantiene fuera del perímetro IEDE.
Si algún día se quiere canjeable → hay que tramitar IEDE ante BCU (¡meses!).

### Otras obligaciones (aplican igual)

- **Facturación DGI**: toda venta de servicios digitales necesita CFE — el
  `InvoiceGenerator` existe; verificar que emita comprobante fiscal válido.
- **AML 19.574**: si se custodian fondos de usuarios → debida diligencia.
  Con créditos cerrados de bajo monto el riesgo es menor pero no cero.
- **Consumidor 17.250**: suscripciones requieren consentimiento expreso,
  información clara del precio, cancelación accesible — el dunning service
  debe incluir opt-out claro.
- **Datos personales**: ley 18.331 — los datos de pago no deben tocar
  el oráculo ni logs.

## 3. Mercado Pago Uruguay (verificado)

- **Disponibilidad UY**: Checkout Pro, Checkout API, Checkout Bricks,
  Suscripciones (preapproval), Payment Links — todos ✔.
- **Comisiones** (publicadas 2026, verificar vigentes): ~3.99-5.99% + IVA
  según plazo de acreditación; retiro a banco local gratis.
- **Suscripciones**: preapproval con reintentos automáticos, prueba gratis,
  frecuencia personalizada — exactamente lo que `dunningService` ya usa.
- **Offline**: acepta Abitab/Red Pagos — relevante para UY.
- **Webhooks**: notificaciones + firma `x-signature` — el código ya verifica.

## 4. Arquitectura propuesta — flujo del dinero

```
Usuario → [MP Checkout/Subscription] → dinero real a cuenta MP de ByeBut
                                              │
                                    webhook firmado → billing ledger
                                              │
                                    acredita CRÉDITOS internos (BCU-safe:
                                    prepago cerrado, no canjeable)
                                              │
                    ┌─────────────────────────┼──────────────────────────┐
                    ▼                         ▼                          ▼
              Suscripción tier          Consumo de features       Rewards BYE
              (family/corporate/...)    (créditos por uso:          (earn/spend
                                        predictions internas,       dentro de la
                                        generación de contenido,   plataforma —
                                        compute, storage)          NUNCA canjeable)
                                              │
                                    blockchain L1: ancla de
                                    saldos/txs (proof, no custodia)
```

### Reglas duras

1. **Créditos internos ≠ dinero**: denominados en "créditos ByeBut", no
   prometen valor de reembolso en efectivo (o reembolso solo al precio
   pagado, nunca con interés).
2. **BYE token**: utility token — se emite por acciones (rewards existentes)
   y se quema/consume por features premium. Jamás redeemable por UYU.
3. **L1 blockchain**: registra hashes/saldos como prueba (KeepHonest),
   NO custodia fondos — la custodia real queda en MP/banco.
4. **Oráculo interno**: el consumo de predictions entra como "créditos
   compute" — el usuario paga por usar la inteligencia, no accede a la API.

## 5. Fases de implementación

| Fase | Contenido | Esfuerzo |
|------|-----------|----------|
| **P1** | Auditar wiring MP real: ¿los webhooks llegan? ¿suscripciones crean registros? Test end-to-end con credenciales sandbox | Bajo — verificar, no construir |
| **P2** | ✅ Capa de créditos = **$BYE spend** (implementado 2026-12-13): `bye_spend_events` + RPC `wallet_bye_spend_atomic` (débito atómico a Treasury, idempotente por reference_id) + `server/services/byeSpend.ts` (catálogo SSOT: oracle_prediction 2 BYE, oracle_scenario 5, oracle_correlations 3, content_generation 1) + endpoints `/api/v1/tokens/spend{,/catalog,/history}`. Migración aplicada a Supabase remoto, 8 tests verdes. | ~~Medio~~ hecho |
| **P3** | Metering de consumo: cada feature premium descuenta créditos (oráculo interno = "oracle_credits" por predicción) | Medio |
| **P4** | BYE token economy: conectar byeTokenService con el ledger — earn por uso, spend por premium, treasury alerts ya existen | Medio |
| **P5** | Anchoring L1: hashes de creditos_ledger al bloque ByeBut (prueba de solvencia interna) | Bajo (infra existe) |
| **P6** | PayPal: solo si MP no cubre un mercado — PayPal en UY tiene limitaciones para recibir; evaluar LatAm | Bajo |

## 6. Decisiones tomadas (2026-12-13)

1. **Créditos: NO canjeables por dinero — decisión tomada.** Prepago
   cerrado. Única excepción: reembolso al valor pagado, una sola vez,
   solo por la parte nunca consumida (nunca por rewards/BYE ganados).
   Nunca transferibles P2P, nunca con interés, nunca mercado secundario.
   Referente de diseño: Telegram Stars (misma estructura — moneda virtual
   cerrada no canjeable por el usuario; el payout de creators de ellos
   va por crypto/Fragment, equivalente ByeBut sería fee B2B en UYU).
2. **BYE token**: utility token puro — earn dentro, spend dentro,
   cero P2P, jamás canjeable por UYU. Fuera del perímetro IEDE.
3. **Oráculo como feature**: consumo vía créditos internos
   ("oracle_credits" por predicción) — suscripción, no API pública.
4. **Validación legal**: consulta con abogado uruguayo (~USD 300)
   antes de lanzar la capa de créditos — perímetro exacto del prepago
   cerrado + factura DGI de créditos.

## 7. Resultado de la prueba de delegación al swarm (:8084)

- **Containment fix verificado**: rebuild blue-green completo, reset #18,
  3 tasks ejecutadas sin re-trip. El fix del `write_scope` aguanta — el
  slot viejo (blue) era el que seguía generando `OutputTransformerAgent|verify`.
- **Hallazgo estructural**: los agentes del swarm son buenos en tareas
  **contract-bound** (math primitives, repo inspect, verify) pero pobres
  en **research abierto**: WebSearchAgent busca solo papers académicos
  (arxiv/OpenAlex/Crossref — ignoró Mercado Pago y BCU por completo) y
  PlanningAgent devolvió un plan genérico de 4 pasos sin sustancia.
- **Conclusión**: el swarm delega bien ejecución acotada; para diseño/legal
  la investigación la hago yo (web_search) y el humano decide.
