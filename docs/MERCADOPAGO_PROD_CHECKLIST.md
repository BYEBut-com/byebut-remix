# Mercado Pago Production Checklist

## Flow map

1. Frontend user actions happen in `landing-next`.
2. `landing-next/src/components/payment/SubscriptionManager.tsx` creates the family checkout flow.
3. `landing-next/src/components/admin/PaymentsModule.tsx` and `OverviewModule.tsx` read payment data from the backend.
4. `landing-next/src/app/api/mercado-pago/webhook/route.ts` receives Mercado Pago webhooks and forwards them to the backend.
5. Backend payment logic lives in `server/routes/payments.ts` and `server/services/mercadoPago/`.
6. Railway service of record is `byebut-remix`.

## Production env vars

Set these names only. Keep actual values in Railway/Vercel secrets:

- `FRONTEND_URL`
- `NEXT_PUBLIC_API_URL`
- `BACKEND_URL`
- `MERCADOPAGO_ACCESS_TOKEN`
- `MERCADOPAGO_PUBLIC_KEY`
- `MERCADOPAGO_WEBHOOK_SECRET`
- `MERCADOPAGO_WEBHOOK_URL`
- `REDIS_URL`

## Canonical URLs

- Backend: `https://byebut-remix-production.up.railway.app`
- Webhook proxy: `https://www.byebut.com/api/mercado-pago/webhook`

## Checklist

- Confirm `byebut-remix` is redeployed with the static `/api/health/redis` route.
- Confirm `REDIS_URL` points to the Railway Redis addon for the BYEBUT project.
- Confirm `MERCADOPAGO_WEBHOOK_URL` points to the frontend webhook proxy, not the backend directly.
- Confirm `NEXT_PUBLIC_API_URL` and `BACKEND_URL` both resolve to the Railway backend in production.
- Confirm `FRONTEND_URL` matches the public site used in Mercado Pago return URLs.
- Confirm `MERCADOPAGO_WEBHOOK_SECRET` is configured in the backend and matches Mercado Pago.
- Confirm simulation/test mode is only enabled when intentionally testing.

## What to smoke

- `GET /api/payments/config`
- `GET /api/payments/subscription/status?external_reference=SMOKE-REFERENCE-001`
- `GET /api/payments/metrics/approval-rate?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`
- `GET /api/mercado-pago/webhook` on the frontend proxy
- Optional with admin auth:
  - `GET /api/payments/search`
  - `GET /api/reports/financial/export/account-money`

## What is still a gap

- Search, refunds, and export flows still need an authenticated production smoke.
- Webhook end-to-end validation still depends on a live Mercado Pago event.
- There is no evidence here that real production credentials are active; only the wiring is verified.
- If `/api/health/redis` is still 404 in prod, infra is not closed yet.
