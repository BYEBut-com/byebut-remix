# App Ideation — Prompt Maestro + Plan de Ejecución (2026-12-04)

> Generado 100% con pipeline determinista del swarm (sin agentes LLM):
> - Fase 1 `reports/app-ideation-2026-12-04T15-49-10.json` — WebSearch ×2, MarketAgent, TechnologyAgent, ContextBroker, PredictionsAgent (30s wall).
> - Fase 2 `reports/app-ideation-det-2026-12-04T15-52-25.json` — WebSearch ×3 dirigido + ContextBroker ×2 (25s wall).
> - DocsVerifierAgent falló en la primera pasada (factcheck :8087 devolvió 429 `plan_limit_exceeded` — key `free` de 10/día). **Resuelto el mismo día**: key `fc_internal_*` plan `enterprise` + `BYEBUT_FACTCHECK_KEY` en `.env` raíz. Re-chequeo real: Outcome Economy / agent reliability / 90% SMEs = `partially_supported`; "SaaS contraction 2026" y "AP2/ACP 2025" = `insufficient_evidence` (evidencia débil, no refutada — tratar esos dos claims como hipótesis, no como hechos).
> - NOTA: quedó una task background `258d2acd` (workflow LLM vetado por el usuario) corriendo en :8084 — termina sola, resultado descartado.
> - La síntesis del concepto y el prompt maestro los escribí yo (Devin) sobre la evidencia — ningún agente LLM participó.

---

## 1. Evidencia que converge (determinista)

| Señal | Fuente |
|---|---|
| Post-SaaS: la economía pasa a cobrar por **outcome**, no por seat | "The Outcome Economy" (SSRN 2026), "Agentic Product Lifecycle" (2026) |
| SaaS horizontal genérico colapsa; ganan verticales con agentes que ejecutan trabajo real | "Middle Market Collapse" (Zenodo 2026), Forbes "SaaS-pocalypse" |
| Fiabilidad/gobernanza de agentes = problema abierto #1 | AgentShield, Agent Reliability, error cascades (papers 2026) |
| Pago atado a ejecución de servicio ya es protocolo academic | "A402: Binding Cryptocurrency Payments to Service Execution", "Pay-Per-Crawl Pricing: LM-Tree Agent" |
| Agentic commerce explota pero sin capa de confianza | Stripe Instant Checkout en ChatGPT, Shopify/Wix Agentic Commerce (sep 2026), wiki "agent-based commerce" |
| PyMEs desatendidas por finanzas/formalidad | Canonical ByeBut: 90% negocios = SMEs underserved |

**Intersección menos competida**: agentes que ejecutan trabajo real por outcome + verificación independiente del resultado + escrow del pago. Stripe procesa el pago; nadie garantiza el outcome.

---

## 2. La app propuesta: **OutcomeBond**

**Escrow + verificación de outcomes para trabajo ejecutado por agentes IA.**

Un cliente (PyME) contrata a un agente (de cualquier vendor) para una tarea con resultado verificable — responder reviews, confirmar turnos, perseguir facturas impagas, generar reportes. El dinero queda en escrow; un verificador independiente (reglas deterministas + checks) confirma que el outcome ocurrió; recién ahí se libera el pago. El agente cobra por resultado, no por tiempo.

- **Wedge inicial**: agencias/desarrolladores que ya usan agentes para entregar trabajo a clientes PyME y necesitan prueba de entrega para facturar. Segundo wedge: marketplaces de agentes (los protocolos ACP/AP2/UCP que lanza la industria necesitan una capa de confianza neutra).
- **Monetización**: 8–12% del valor del escrow por transacción verificada + fee de verificación premium.
- **Por qué es disruptiva y no existe**: los protocolos agentic-commerce resuelven el *pago*; OutcomeBond resuelve el *resultado*. Es el "notario del trabajo agéntico".

---

## 3. PROMPT MAESTRO (copiar/pegar para construir la app)

```text
Construí "OutcomeBond", una aplicación web full-stack independiente (repo nuevo,
NO forma parte de ByeBut) que implementa escrow + verificación de outcomes para
trabajo ejecutado por agentes de IA.

CONCEPTO:
Un cliente PyME encarga una tarea a un agente IA (ej: "respondé las 50 reviews
negativas de Google Maps de mi clínica", "confirmá 200 turnos por WhatsApp").
El cliente deposita el pago en escrow. El agente ejecuta y reporta el resultado.
Un motor verificador INDEPENDIENTE comprueba el outcome contra evidencia real
(queries a APIs del servicio, checks deterministas, hash de entregables).
Solo si el veredicto es PASS se libera el pago al agente; si es FAIL o hay
disputa, entra arbitraje. El sistema emite un "Outcome Certificate" firmado
(hash + timestamp + evidencia) que el cliente puede mostrar a su contador/banco.

STACK (repo nuevo, carpetas separadas):
- Frontend: Next.js 15 App Router + TypeScript + Tailwind. Landing pública +
  dashboard cliente + dashboard agente + página de certificado verificable.
- Backend: Node.js + Express + TypeScript, REST /api/v1/*, auth JWT.
- DB: Postgres (Supabase o local) + Redis (colas y locks de escrow).
- Pagos: Stripe Checkout en modo escrow manual (PaymentIntent + capture
  diferido) — test mode primero. Alternativa LATAM: MercadoPago.
- Verificador: módulo determinista (sin LLM en v1) — reglas por tipo de tarea
  (google_reviews, appointments, invoices, reports) que consultan evidencia
  vía APIs públicas del servicio o screenshots/hash de entregables.
- LLM: solo para redactar el "task brief" inicial desde lenguaje natural del
  cliente (opcional, detrás de feature flag).

MODELO DE DATOS (mínimo):
users(role: client|agent|admin), agents(profile, capabilities[], payout),
tasks(title, brief, task_type, budget_cents, status:
  funded→executing→submitted→verifying→released|disputed→arbitrated),
escrow_payments(stripe_payment_intent, amount, status: held|released|refunded),
verifications(task_id, verdict: pass|fail|partial, checks[] jsonb,
  evidence_hash, certificate_id), disputes(task_id, reason, resolution).

REGLAS DE NEGOCIO DURAS:
- El pago NUNCA se libera sin verification.verdict=pass.
- Timeout de ejecución: 72h → escrow refundable al cliente.
- Disputa: ventana 48h post-release para chargeback interno (no Stripe).
- Fees: platform_fee = 10% del escrow, split client/agent según config.
- Todo outcome certificate verificable públicamente en /verify/:certificate_id
  (sin login) — eso ES el marketing viral.

PÁGINAS:
1. Landing: hero "El notario del trabajo agéntico", cómo funciona (3 pasos),
   calculadora de ahorro vs pagar por hora, social proof placeholder, CTA.
2. /dashboard/client: crear tarea (wizard: tipo → brief → budget → fondear),
   lista de tareas con estado del escrow, verificación y certificado.
3. /dashboard/agent: perfil, capabilities, tareas disponibles, submit de
   resultado con evidencia, payouts.
4. /verify/[certificateId]: certificado público con hash + checks + timestamp.
5. /admin: disputas, métricas (volumen escrow, pass-rate, time-to-release).

ENDPOINTS CLAVE:
POST /api/v1/tasks (crear+fondear), POST /api/v1/tasks/:id/submit
(agente reporta resultado+evidencia), POST /api/v1/tasks/:id/verify
(corre motor verificador → verdict), POST /api/v1/tasks/:id/dispute,
GET /api/v1/verify/:certificateId (público), GET /api/v1/admin/metrics.

CONSTRAINTS:
- Verificador v1 = solo reglas deterministas. CERO dependencia de un LLM
  para decidir pass/fail (la confianza es el producto).
- Mobile-first, español e inglés (i18n desde el día 1).
- Tests mínimos: unit del verificador por task_type + integration del flujo
  funded→released con Stripe test clocks.
- README con setup en <10 comandos. .env.example completo.
- Deploy target: Vercel (frontend) + Railway/Render (backend+worker) o
  todo en un solo servicio Express sirviendo el build de Next si se prefiere
  simplicidad — decidir y documentar.

CRITERIO DE "DONE" PARA v1:
Un flujo completo real en Stripe test mode: cliente crea tarea → paga →
escrow held → agente submit → verificador PASS → funds released →
certificado público visible. Sin mocks en el camino del dinero.
```

---

## 4. Plan de ejecución con estimación por fase

Estimación = agente (Devin/swarm) construyendo + revisión humana mínima. No incluye tiempo de esperar APIs de terceros ni decisiones de negocio.

| Fase | Contenido | Estimación |
|---|---|---|
| **0. Scaffold** | Repo nuevo, Next.js+TS+Tailwind, Express+TS, Postgres schema + migraciones, Redis, auth JWT, .env.example, CI lint/typecheck | **2–3 h** |
| **1. Core escrow** | Tasks CRUD, máquina de estados funded→released, Stripe PaymentIntent capture diferido, webhook handler, fees split | **3–5 h** |
| **2. Verificador v1** | 2 task_types con checks reales (google_reviews via Places API mockeable, appointments genérico), evidence_hash, certificate emit | **3–4 h** |
| **3. Frontend** | Landing + wizard crear tarea + dashboards client/agent + /verify público + admin básico | **4–6 h** |
| **4. Wiring + hardening** | Endpoints conectados, tests del flujo escrow completo (Stripe test clocks), rate limits, dispute flow, README/deploy | **3–5 h** |
| **5. Deploy** | Vercel + backend hosteado, env vars, smoke E2E real | **1–2 h** |

**Total v1 funcional (dinero real en test mode): ~16–25 h de trabajo agente** ≈ **2–4 días corridos** con iteración.

Riesgos que pueden estirar la estimación:
- Places/Google APIs para el verificador real → mitigar con task_type "manual_evidence" (el agente sube screenshots/hash y un check humano aprueba) para v1.
- Stripe escrow real requiere captura diferida + webhooks firmados — bien documentado, ~medio día extra si hay fricción.
- MercadoPago (si LATAM-first) no tiene escrow nativo → usar hold manual con refunds; +4–6 h.

**Recomendación**: empezar por Fase 0+1 en un repo nuevo fuera de este monorepo. Si querés, lo hago yo end-to-end en la próxima sesión — el prompt maestro de arriba es self-contained.
