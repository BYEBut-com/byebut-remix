---
name: byebut-domain
description: USE WHEN generating or touching ANY public URL in this repo — emails, links, webhooks, ClaimReview JSON-LD, SEO canonical/OG/sitemap, docs URLs, deploy config, OAuth redirects, payment return URLs, or any place a domain literal could appear. The canonical domain is byebut.com; never hardcode provisional domains in production paths.
last_sync: 2026-12-27
sync_status: current
version: 1.0.1
---

# ByeBut Domain — byebut.com es EL dominio canónico

SSOT completo: `docs/DOMAIN.md`. Registrado 2026-11-19.

## Reglas duras

- Dominio raíz: `byebut.com`. Nunca `byebut.app`, `*.railway.app`,
  `*.vercel.app`, `localhost`, `*.example.*` en código productivo.
- Resolver URLs en este orden: `BYEBUT_PUBLIC_URL` →
  `https://{BYEBUT_DOMAIN}` → no hardcodear.
- Subdominios reservados (ver tabla en `docs/DOMAIN.md`):
  `app`, `api`, `api-staging`, `docs`, `status`, `cdn`, `updates`,
  `unsub`, `payment`, `help`.
- Todo lo indexable/canónico (ClaimReview del factcheck, sitemap,
  OG tags, emails) DEBE usar `byebut.com`.
- Si creás un subdominio nuevo → agregarlo a `docs/DOMAIN.md` en el
  mismo commit.

## Consumidores conocidos

- `rust-prediction-sidecar/src/api/factcheck.rs` → `BYEBUT_PUBLIC_URL`
  alimenta `claim_review[]` JSON-LD.
- Landing `landing-next` → canonical/OG metadata.
- Webhooks MercadoPago/Solana → return URLs.
- Emails (Resend/Postmark) → remitente `@byebut.com` (requiere SPF/DKIM
  en DNS — checklist en `docs/DOMAIN.md` §Checklist externo).

## Anti-patrones

- NO escribir `https://byebut.com` literal en un handler nuevo si ya
  existe un env var que lo resuelva.
- NO usar dominios `.railway.app`/`.vercel.app` en emails, SEO o
  webhooks productivos — son provisionales.
- NO asumir que `byebut.network`/`byebut.app` son el dominio de
  producto — son namespaces hermanos del proyecto blockchain.
