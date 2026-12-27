# Decisión: Paddle (Merchant of Record) — evaluado, NO implementado aún

> **Fecha**: 2026-12-27 · **Estado**: ✅ decisión tomada (diferir)
> **Material**: homepage + pricing de paddle.com relevados en vivo.

## Contexto

ByeBut cobra hoy **100% vía Mercado Pago** (`server/routes/payments.ts`,
`primaryProvider: 'mercadopago'`): suscripciones familiares UYU-nativas
(`family-subscription`), checkout único y planes corporativos. Precios
globales se muestran en USD pero el cobro real es MP.

Paddle es un **Merchant of Record (MoR)**: vende *ellos* al cliente final
y nosotros le facturamos a Paddle. Ellos absorben pagos, suscripciones,
checkout localizado, **impuestos (sales tax/VAT) y compliance en 300+
mercados**, fraude, chargebacks y soporte de billing al comprador.
Precio: **5% + $0.50 USD por transacción**, todo incluido, sin cuota
mensual. Custom para alto volumen / tickets <$10.

## Análisis costo-beneficio

| Factor | Mercado Pago (hoy) | Paddle (MoR) |
| ------ | ------------------ | ------------ |
| Fee | ~6-7% según plan MP UY (referencial) | 5% + $0.50 fijo |
| Ticket familiar UYU (~$9.5 USD) | ~$0.60-0.70 | ~$0.98 (**~10%**) — el fijo duele en tickets bajos |
| Impuestos globales | Nosotros somos el vendedor → VAT/sales tax en cada jurisdicción donde vendamos | Paddle es el vendedor → cero carga fiscal para nosotros |
| Cobertura | UY/LatAm excelente (MP es dominante local) | 300+ mercados, tarjetas + métodos locales según región; débil en UY vs MP |
| Payout | UYU a banco local | USD/EUR/etc. (Payoneer/wire) — fricción para una operación uruguaya |
| Billing avanzado | Suscripciones básicas MP | Subscriptions + Retain (dunning) + ProfitWell Metrics (gratis) + Invoicing B2B |
| Compliance | Nosotros gestionamos | Todo delegado al MoR |

## Decisión

**Diferir Paddle; MP sigue siendo el provider primario para UY/LatAm.**

Razones:
1. **Costo**: para tickets UYU bajos, Paddle (5% + fijo $0.50) es *más*
   caro que MP. El fijo penaliza suscripciones familiares.
2. **Mercado**: el mercado objetivo hoy es Uruguay/Escuelas UY — MP es el
   rail dominante; Paddle no aporta métodos locales que MP no tenga.
3. **Complejidad**: integrar un segundo provider (webhooks, reconciliación
   `billing_ledger`, refunds) no se justifica sin demanda USD real.

## Disparadores para reevaluar (cualquiera activa el análisis)

- **Venta USD/EUR real a clientes fuera de LatAm** (Carbon API B2B,
  Studio appgen, familias internacionales). Ahí el MoR paga solo:
  VAT/sales tax global deja de ser un problema legal-gate.
- Vertical fintech/wallet/nft desbloqueada por legal-gate que venda
  globalmente.
- Volumen suficiente para precio custom de Paddle (< 5% + $0.50).
- Necesidad de dunning/retención seria (hoy `dunningService.ts` es
  propio y básico; Paddle Retain sería upgrade natural).

## Si se implementa (path ya imaginado)

- Paddle Billing API corre **en paralelo** a MP: `payments.ts` ya tiene
  `primaryProvider` y rutas separadas por producto — agregar
  `POST /api/payments/paddle-checkout` + webhook
  `/api/payments/paddle-webhook` (signature verification Paddle-Signature).
- Routing por producto/moneda: UYU → MP; USD/EUR fuera de LatAm → Paddle.
- No reemplazar MP: MP sigue para UY.

## Referencias

- Pricing oficial: https://www.paddle.com/pricing (5% + 50¢, all-inclusive)
- Docs: https://developer.paddle.com
- Código actual: `server/routes/payments.ts`, `server/routes/subscriptions.ts`,
  `server/services/dunningService.ts`
