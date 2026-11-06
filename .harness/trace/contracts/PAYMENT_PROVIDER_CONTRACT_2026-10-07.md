# Contract: Provider-Neutral Billing Ingestion — 2026-10-07

**Status**: ✅ COMPLETADO (2026-11-02) — Mercado Pago implementado; Stripe desestimado (no funciona en Uruguay)

## Goal

Persist verified Mercado Pago and Stripe payment events through one provider-neutral billing contract, preserve native transaction amounts/currencies, and admit MRR only for evidenced USD recurring charges with a verified billing interval.

## Non-goals

- Build a customer stored-value wallet or change the existing $BYE Layer 2 wallet.
- Add crypto payment processing or another payment provider.
- Claim Stripe or Mercado Pago account eligibility for Uruguay without provider-account evidence.
- Backfill synthetic or inferred payment records, or enable reporting from unverified amounts.

## In-scope files

- `server/services/revenueService.ts` and its tests
- `server/services/mercadoPago.ts` and focused tests for its live webhook flow
- `server/services/stripe.ts` and focused tests
- `server/services/webhookIdempotency.ts`
- `server/routes/payments.ts` and `server/routes/stripe.ts`
- `supabase/migrations/20261007102446_20261007000003_provider_neutral_billing_events.sql`
- This contract and `.harness/trace/contracts/ACTIVE.md`

Existing user changes in `server/services/mercadoPago/webhooks.ts`, its tests, `server/services/revenueService.ts`, its tests, and `supabase/migrations/20261007102429_20261007000002_fix_mercadopago_subscription_webhook.sql` must be preserved and composed with, not replaced.

## Acceptance

- Focused tests verify provider event idempotency, native amount/currency persistence, provider-derived billing cycle, and USD-only MRR eligibility.
- Both payment webhook routes return a retryable non-2xx response when persistence fails.
- `npm --prefix server run type-check` passes.
- The remote schema contains the migration's added native amount fields and append-only provider event table; no synthetic ledger rows are inserted.
- Uruguay provider eligibility and actual settlement currency are reported only as verified if confirmed by provider account evidence; otherwise remain an explicit operational blocker.

## Verification update — 2026-10-07

- PASS: focused billing and retry suites — 34 tests across revenue, Mercado Pago, Stripe, idempotency, and HTTP webhook responses.
- PASS: Stripe and Mercado Pago webhook routes return HTTP 500 when processing reports a persistence error; failed idempotency results are not cached.
- PASS: remote migrations `20261007000001`, `20261007102429`, and `20261007102446` are recorded; required ledger fields, provider event history, trigger, and USD consistency constraint are present. No billing rows were inserted during verification.
- PASS: `billing_provider_events` grants deny `anon` and deny client writes; `authenticated` has select only; `service_role` has select/insert only. RLS policies restrict authenticated reads to admins and prohibit update/delete.
- BLOCKED: `npm --prefix server run type-check` reports one unrelated existing error in `server/middleware/checksumValidation.ts:29` (`ChecksumRequest.file` conflicts with Express `Request.file`).
- BLOCKED: `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are absent from `server/.env`; Stripe remains in simulation mode and no real signed webhook was exercised. Mercado Pago variables are present, but no real provider transaction was used for this verification.
- OPEN: provider account eligibility and actual settlement currency for Uruguay remain unverified; no real provider transaction was used in the focused tests.

## Rollback

Revert only this contract's code and migration files. For an applied additive migration, use a reviewed follow-up migration; do not drop production data or manually rewrite migration history. Preserve all pre-existing worktree changes.
