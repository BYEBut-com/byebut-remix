# Manual de Producto — ByeBut

> **Qué es**: qué vende la plataforma, a quién, cómo se monetiza y qué puede afirmarse públicamente.
> **Regla madre**: claims públicos solo con evidencia en código/tests (AGENTS.md §4.0b, Mock Transparency). Este manual indexa fuentes — no reemplaza `docs/PRODUCT_VISION.md` ni `.harness/steering/product-truth.md`.
> **Invalidan este manual**: nuevo vertical público, cambio de pasarela de pago, pivot de pricing, certificación real obtenida.

## 1. Qué es ByeBut (en una línea)

Plataforma ecosistémica multi-vertical: control parental/familiar como núcleo, extendida a verticales B2B/B2G (escuela, empresa, salud, gobierno, retail, hotelería, logística, manufactura, deportes, energía, ESG, finanzas, legal, marketing, ONG, inmobiliaria, revenue, ventas, servicios) — cada una con dashboard propio.

## 2. Superficies de producto

- **Público**: landing + `/dashboard/*` (catálogo GENERATED en `docs/MANUALES/ARQUITECTURA.md` §4) + páginas de marketing/legal.
- **Interno**: `/ide`, `/admin/internal/*`, `/studio`, `/games/casino` — NUNCA exponer al usuario final.
- **5 Superpoderes Rust** (usuario final): Local AI NLP, Crypto Envelope, Rule Engine, CO2 Tracker, Security Sentry.
- **Swarm Orchestrator**: CurfewAgent, Co2Agent, SecurityAgent, RelayAgent.

## 3. Monetización

- **Pasarela activa: Mercado Pago + $BYE** (UY). VETO permanente a nombrar otra pasarela en artefactos (AGENTS.md §8.9).
- Billing: `/dashboard/billing`, checkout (`/checkout/*`), suscripciones, dunning/upsell/retention (migraciones `migrate:dunning|upsell|retention`).
- Docs de estrategia (referencia, NO estado vigente): `docs/MONETIZATION_STRATEGY.md`, `docs/ESTRATEGIA_PRICING.md`, `docs/PRICING_TENANCY_STRATEGY.md`, `docs/VALUATION_CURRENT.md`, `docs/TASACION_PRODUCT_SPEC.md`.
- **ByeBut Bench** (`docs/BENCH_PRODUCT_SPEC.md`): benchmarking/auditoría como producto — API keys `bb_*`, suites certificadas con commit-reveal NIST beacon, página pública `/bench/verify/[runId]`.

## 4. Posicionamiento y visión

- `docs/PRODUCT_VISION.md` — posicionamiento.
- Portfolio estratégico: `.harness/strategy/portfolio.json` (4 objetivos: revenue 30 / tracción 25 / funding ANII 25 / deuda técnica 20) — ver `docs/MANUALES/INNOVACION.md` §1.
- Auditoría de claims: `docs/CLAIMS_AUDIT_2026-11-22.md` — qué se puede afirmar y qué no.

## 5. Datos duros del producto

- Devices: `devices_unified` (ver `docs/MANUALES/DATOS.md`).
- Device-agent Python corre en el dispositivo del menor (psutil, APScheduler) → telemetría parental.
- Storage modes `local|cloud|hybrid` (default `cloud`).

## 6. Lo que NO se afirma sin evidencia

- Certificaciones, E2E completo, "Local-First" como estado, números de usuarios/tracción, integraciones configuradas (ej. YouTube `configured:false` hasta tener OAuth).
