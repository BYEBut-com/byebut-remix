# Roadmap ByeBut — Wedge Familias

> **Fecha**: 2026-11-22
> **Base**: `docs/AUDITORIA_COMPLETA_2026-11-22.md` (auditoría nueva contra disco)
> **Wedge elegido**: **Familias** — el vertical más maduro (dashboard real + gamificación + dispositivos + DRP + suscripción MP verificada)
> **Horizonte**: por hitos/gates medibles, sin fechas (las fases se cierran por evidencia, no por calendario)
> **Regla del repo**: esto es doctrina de priorización; el estado volátil vive en `docs/STATE.md`.

---

## 0. Tesis del wedge

**Por qué Familias**: es el único vertical donde landing + onboarding + dashboard + persistencia + checkout MP + gamificación ya existen y están wireados de punta a punta. El funnel comercial más corto del repo. Además toca un mercado con disposición a pagar (control parental/screentime) y tiene narrativa clara.

**Qué NO es**: no es "el producto terminado". Faltan: dispositivos reales que enforce (hoy `child_devices`/`device-rules` existen en DB pero el agente de dispositivo es Python legacy), app móvil, notificaciones push, y contenido. El wedge se gana por **retención del loop diario**, no por amplitud de features.

**Anti-objetivos del roadmap** (lo que NO hacemos ahora): casino con dinero real, L1 propia como producto, nuevos verticales (gov/retail/office quedan congelados), más agentes, más docs.

---

## Fase G0 — Fundaciones seguras (precondición de todo)

**Objetivo**: que sea seguro exponer el funnel familiar (registra datos de menores — superficie sensible por COPPA/GDPR-K).

**Tareas**:
1. `POST /payments/subscription-plan` → `requireAuth` + precio validado server-side contra `config/pricing.ts` (cerrar vector de abuso).
2. `/api/agent` y `/api/v1/agent` → auth real en endpoints no-admin; eliminar `'dev-mode-jwt'`.
3. Unificar `requireAdmin`: elegir `middleware/auth.ts` (app_metadata) y migrar/deprecar `adminAuth.ts`.
4. Webhook dLocal: firma obligatoria + `notificationUrl` apuntando al backend.
5. Gatear demos públicas (`/resonance`, `/orbita`, `/tv`, `/mobile`, `/energy-discovery`, `/predictions`, `/innovation`, `/landing`, `/components-showcase`) o moverlas a `/ide/`/dev-only.
6. Quitar datos fake de dashboards (`healthcare` fallback, `casino` DEMO, `esg` `/demo`) o etiquetarlos "demo" visiblemente.
7. `INTERNAL_QUEUE_TOKEN`/`INTERNAL_BROADCAST_SECRET` sin default `'change-me'`; revisar `render.yaml` (URL Supabase expuesta).
8. `DISABLE_RATE_LIMITING=false` en cualquier entorno expuesto.
9. Commit de los 107 archivos pendientes; limpieza de raíz (tmp_*, videos, test_*.db).

**Gate G0**: los 5 vectores de seguridad de la auditoría §6 verificados cerrados (test o revisión), rate limit activo en staging, demos no indexables en prod, repo commiteado limpio.

---

## Fase G1 — Funnel familiar E2E real

**Objetivo**: una familia real puede descubrir → registrarse → hacer onboarding → pagar → ver su dashboard con datos propios. Sin datos demo en el camino.

**Tareas**:
1. **Unificar la landing familiar**: elegir `/families` (standalone, más completa) como canónica; `/family` redirige o se elimina. Igual auth: un solo flujo `/signup`+`/auth` (deprecar duplicados).
2. **Onboarding que persista**: `/onboarding/family` hoy es wizard con fetch parcial — que escriba `profiles`, `family_state`, `child_profiles`, `device_rules` de verdad (las tablas ya existen post-migración 20261122).
3. **OJO conocido**: `child_profiles` POST requiere `children` row previa y `children` está vacía — cerrar ese eslabón o migrar al schema unión ya creado.
4. **Checkout familiar**: `/checkout` con `FAMILY_PRICING_MULTI` ya funciona con MP — pulir plan anual default (doctrina `monetization-doctrine.md`), prorrateo, emails transaccionales (SendGrid ya existe).
5. **Dashboard familiar sin fugas demo**: verificar que `/dashboard/family*` nunca muestre fallbacks inventados; empty-states honestos.
6. **Emails**: bienvenida, confirmación de pago, resumen semanal familiar (el loop de retención empieza en el inbox).
7. **Telemetry del funnel**: `landing_navigation_events`/`landing_sessions` ya existen — cablear conversión landing→signup→checkout→activación.

**Gate G1**: familia piloto completa el flujo E2E en staging con MP sandbox (helper `.local-runtime/mp-webhook-sim.mjs` ya existe) y llega a dashboard con datos propios; funnel medible de punta a punta; cero datos hardcodeados en el camino familiar.

---

## Fase G2 — Loop diario de valor (retención)

**Objetivo**: la familia abre la app todos los días porque el sistema le ahorra trabajo real. Sin esto no hay suscripción que retener.

**Tareas**:
1. **Devices reales**: enrollment + `device-rules` + `screen-time-logs` + `schedules` + `curfew` + `special-modes` ya tienen API — falta el agente de dispositivo (`device-agent` Python legacy / `rust-device-agent` existe como crate). Decidir: terminar `rust-device-agent` o scope MVP = dashboard-only con reglas declarativas.
2. **Challenges/simulator**: `simulator/*` (challenges, habits, rewards, messages, quests, medals) ya responde 200 — conectar con datos reales de la familia y notificaciones.
3. **Push/email digest**: resumen semanal (pantallas por hijo, pactos cumplidos, recompensas). SendGrid + notifications router existen.
4. **Inactive Rewards / DRP**: ya wireados en dashboard family — convertir en el mecanismo de re-engagement ("tu hijo lleva X días sin completar…").
5. **Family agreements + calendar**: ya tienen API — exponer en UI familiar si falta.
6. **Métrica de loop**: definir "familia activa" = ≥3 sesiones/semana con ≥1 evento de dominio (screen-time log, challenge, curfew trigger).

**Gate G2**: ≥1 familia piloto (idealmente 3-5) con uso real ≥2 semanas; D30 retention medible >0 (aunque sea pequeño); al menos un device o canal (email digest) funcionando en producción.

---

## Fase G3 — Monetización completa del vertical

**Objetivo**: el funnel familiar cobra de forma recurrente, predecible y recuperable.

**Tareas**:
1. **Billing familiar robusto**: `change-cycle` hoy es 503 — implementar prorrateo real (el servicio `calculateProrating`/`changeFamilyPlanWithProrating` ya existe, solo falta encender el endpoint con verificación de cobro MP).
2. **Dunning**: `dunningService` existe — cablear emails de retry/cancelación para preapprovals fallidos.
3. **Planes**: FREE (1 hijo, features base) → FAMILY (multi-hijo) → FAMILY PRO (devices ilimitados, reports). Precios de `FAMILY_PRICING_MULTI` ya son SSOT — validar contra mercado.
4. **Annual default** con descuento (doctrina repo) + monthly opcional.
5. **Expansion revenue**: school/enterprise como upsell natural (un padre que paga familiar → colegio lo adopta), white-label.
6. **Trial → paid**: `trialEndJob` existe pero su arranque en `index.ts` está sin verificar — confirmar o implementar.

**Gate G3**: ≥N suscripciones familiares pagas recurrentes (MRR >0 real, no sandbox); dunning activo; upgrade/downgrade funciona E2E; churn instrumentado.

---

## Fase G4 — Producción y escala

**Objetivo**: el wedge sobrevive contacto con usuarios reales y tráfico real.

**Tareas**:
1. **Deploy decidido**: UNA plataforma (la que ya corre Railway+Vercel según staging env), borrar los ~25 workflows rotos/solapados, `ci.yml` arreglado (puerto 3002, artefacto Next no `dist/`, deploy steps reales o eliminados).
2. **Docker compose arreglado** o eliminado (Dockerfile.backend inexistente).
3. **CI verde real**: lint+typecheck+tests+build en cada PR; `audit:wiring` y `env:audit` en CI (hoy son manuales).
4. **Supabase prod**: seed.sql, project_id válido, README actualizado, RLS re-auditado para tablas familiares (`child_profiles`, `device_rules`, `screen_time_logs` — datos de menores, RLS crítico).
5. **COPPA/GDPR-K**: age-verification + parental-consent + minor-data-deletion ya tienen routers — auditar que cubran el flujo familiar completo; privacy pages unificadas.
6. **Observabilidad**: Proof-of-Uptime ya existe — agregar alertas de funnel (signup→checkout drop-off) y error tracking.
7. **Performance**: latencia residual ~85-175ms por queries PostgREST remotas (iteración 1 pendiente del análisis previo); considerar pool/edge.

**Gate G4**: deploy productivo estable ≥2 semanas, CI verde, RLS audit pass en tablas de menores, status page público mostrando uptime real del funnel.

---

## Transversal (corre en todas las fases, no es una fase)

- **Seguridad P0** (lista completa en auditoría §6): se ejecuta en G0 y se mantiene como checklist de cada PR.
- **No acumular features paralelas**: cada fase tiene gate; lo que no cierra gate no entra a la siguiente.
- **Swarm como herramienta, no como producto**: los agentes sirven para ejecutar este roadmap (missions `ecosystem-*`, PatchAgent para ediciones quirúrgicas, OMNI-TEST para regresión) — no se venden en este horizonte.
- **FactCheck queda como segundo wedge en espera**: su billing ya funciona; cuando Familias tenga tracción, FactCheck es el siguiente candidato (mercado B2B, ticket más alto).
- **Docs**: este roadmap + auditoría reemplazan la necesidad de leer ANALISIS_48H/MONETIZATION viejos para priorizar; STATE.md sigue siendo el volátil.

---

## Decisiones pendientes (necesitan al humano)

1. **Device enforcement**: ¿app móvil propia, agente en el dispositivo del hijo (Linux/Windows), o MVP dashboard-only? — define el tamaño de G2.
2. **Precios familiares**: validar `FAMILY_PRICING_MULTI` contra competencia (Qustodio, Bark, Google Family Link gratis) — ¿cuál es el diferenciador? (propuesta: soberanía de datos local-first + gamificación familiar + DRP).
3. **Deploy final**: Railway+Vercel (lo que apunta staging) vs Render vs Hetzner.
4. **IP**: para Familias no hace falta filing; mantener los 28 disclosures como trade-secret hasta que haya wedge con revenue.
5. **Nombre/marca**: "familydigital" subdomain existe — decidir si es la marca del vertical.

---

## Quick wins detectados en la auditoría (se pueden hacer ya, en cualquier fase)

- `cargo audit fix` + triage de 56 vulns RustSec.
- Tests para `rust-llm-sidecar` (0 tests).
- `_attic` drift: actualizar comentarios que lo citan.
- `seed.sql` para Supabase + `project_id` válido.
- Borrar `prediction_hub` (dependencia muerta) y `publicApi.js` huérfano.
- Versionar `.agents/skills` + `.nervio` o backup explícito (hoy el conocimiento del swarm no está en git).
- `trialEndJob` — verificar arranque.
