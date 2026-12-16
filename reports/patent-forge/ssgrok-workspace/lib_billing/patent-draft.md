# System and method for mercado-pago-atlas with prior-art differentiation and cryptographic claim synthesis

## Abstract

A computer-implemented system and method directed to mercado-pago-atlas implemented across 266 source units in 8 file(s) under `lib/billing`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.99) and classified under CPC/IPC (A63F 13/00, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 21/55, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Background

The present disclosure relates generally to automated intellectual-property generation from source code, and more particularly to local-first systems that extract technical invariants, evaluate their non-obviousness against prior art, and synthesize patent claims with cryptographic priority anchoring.

## Summary

The disclosed subject matter comprises the technical units clustered under `lib/billing`: 266 public-layer invariants whose aggregate novelty score is 0.58, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Detailed Description

## Detailed Description — Invention Cluster

### `MercadoPagoPayment` (TypeAlias, novelty 0.75)

`type MercadoPagoPayment = {`

File: `src/lib/billing/mercadopago-webhook.ts`

### `MercadoPagoIntentForValidation` (TypeAlias, novelty 0.75)

`type MercadoPagoIntentForValidation = {`

File: `src/lib/billing/mercadopago-webhook.ts`

### `MercadoPagoSubscription` (TypeAlias, novelty 0.75)

`type MercadoPagoSubscription = {`

File: `src/lib/billing/mercadopago-webhook.ts`

### `MercadoPagoSubscriptionIntentForValidation` (TypeAlias, novelty 0.75)

`type MercadoPagoSubscriptionIntentForValidation = MercadoPagoIntentForValidation & {`

File: `src/lib/billing/mercadopago-webhook.ts`

### `MercadoPagoSubscriptionInvoice` (TypeAlias, novelty 0.75)

`type MercadoPagoSubscriptionInvoice = {`

File: `src/lib/billing/mercadopago-webhook.ts`

### `MercadoPagoInvoiceIntentForValidation` (TypeAlias, novelty 0.75)

`type MercadoPagoInvoiceIntentForValidation = {`

File: `src/lib/billing/mercadopago-webhook.ts`

### `mercadoPagoSubscriptionInvoiceMatchesIntent` (Function, novelty 0.75)

`function mercadoPagoSubscriptionInvoiceMatchesIntent(`

File: `src/lib/billing/mercadopago-webhook.ts`

### `mercadoPagoSubscriptionMatchesIntent` (Function, novelty 0.75)

`function mercadoPagoSubscriptionMatchesIntent(`

File: `src/lib/billing/mercadopago-webhook.ts`

### `recurring` (Function, novelty 0.75)

`recurring = subscription.auto_recurring`

File: `src/lib/billing/mercadopago-webhook.ts`

### `expectedFrequency` (Function, novelty 0.75)

`expectedFrequency = intent.interval === "month" ? 1 : 12`

File: `src/lib/billing/mercadopago-webhook.ts`

### `mercadoPagoPaymentDetailsMatchIntent` (Function, novelty 0.75)

`function mercadoPagoPaymentDetailsMatchIntent(`

File: `src/lib/billing/mercadopago-webhook.ts`

### `verifyMercadoPagoWebhookSignature` (Function, novelty 0.75)

`function verifyMercadoPagoWebhookSignature(input: {`

File: `src/lib/billing/mercadopago-webhook.ts`

### `fields` (Function, novelty 0.75)

`fields = new Map<string, string>()`

File: `src/lib/billing/mercadopago-webhook.ts`

### `separator` (Function, novelty 0.75)

`separator = part.indexOf("=")`

File: `src/lib/billing/mercadopago-webhook.ts`

### `timestamp` (Function, novelty 0.75)

`timestamp = fields.get("ts")`

File: `src/lib/billing/mercadopago-webhook.ts`



## Claims

1. A computer-implemented method for mercado-pago-atlas (a) performing mercadoPagoSubscriptionInvoiceMatchesIntent; (b) performing mercadoPagoSubscriptionMatchesIntent; (c) performing mercadoPagoPaymentDetailsMatchIntent; (d) performing mercadoPagoPaymentMatchesIntent; (e) performing fulfillMercadoPagoSubscription; (f) performing fulfillMercadoPagoSubscriptionInvoice; and (g) performing confirmMercadoPagoCheckout

2. A system for mercado-pago-atlas comprising (a) a processing engine

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for mercado-pago-atlas

4. The method of claim 1, wherein the method further comprises a typealias `MercadoPagoPayment` implemented in typescript source (`src/lib/billing/mercadopago-webhook.ts`), operative features including mercado, pago, payment

5. The method of claim 1, wherein the method further comprises a typealias `MercadoPagoIntentForValidation` implemented in typescript source (`src/lib/billing/mercadopago-webhook.ts`), operative features including mercado, pago, intent

6. The method of claim 1, wherein the method further comprises a typealias `MercadoPagoSubscription` implemented in typescript source (`src/lib/billing/mercadopago-webhook.ts`), operative features including mercado, pago, subscription

7. The method of claim 1, wherein the method further comprises a typealias `MercadoPagoSubscriptionIntentForValidation` implemented in typescript source (`src/lib/billing/mercadopago-webhook.ts`), operative features including mercado, pago, subscription

8. The method of claim 1, wherein the method further comprises a typealias `MercadoPagoSubscriptionInvoice` implemented in typescript source (`src/lib/billing/mercadopago-webhook.ts`), operative features including mercado, pago, subscription

9. The method of claim 1, wherein the method further comprises a typealias `MercadoPagoInvoiceIntentForValidation` implemented in typescript source (`src/lib/billing/mercadopago-webhook.ts`), operative features including mercado, pago, invoice

## Enablement Analysis

Sufficient for PHOSITA implementation: **YES**

- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Detailed description does not reference concrete code units.
- ⚠️ No pseudocode/algorithm section — enablement risk under § 112(a).
- ✅ 3 independent claim(s) define the monopoly perimeter.
- ✅ Claim categories cover method, system and computer-readable medium.
- ✅ Independent claim recites a detailed limitation set.
- ✅ 6 dependent claims provide fallback positions.
- ✅ Abstract within 150-word limit (95 words).
- ✅ 266 public-layer units support the claimed subject matter.
