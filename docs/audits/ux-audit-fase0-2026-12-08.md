# Auditoría Fase 0 — UX usuario nuevo + inglés visible (2026-12-08)

> Generado en la sesión de planificación UX/español. Fuentes: detector
> `scripts/audit-english-strings.mjs`, lectura de rutas en `landing-next/src/app`
> y servicios de cobro en `server/`. Regla vigente: `.agents/rules/espanol-unico.md`.
> Prompt rector: `docs/PROMPT_MAESTRO_UX_ESPANOL.md`.

## 1. Inventario de inglés visible

- **575 archivos** de `landing-next/src` con strings sospechosos.
- **3.131 strings** que matchean el diccionario inglés de UI.
- Reporte completo con muestras por archivo:
  `docs/audits/english-strings-2026-12-08.md`.
- **Ojo — falsos positivos esperados**: `src/data/i18n.ts` (128 strings — es el
  archivo de traducciones, puede contener inglés como idioma fuente), tipos
  (`sector-shared.ts`), paneles internos del IDE (`components/ide/*`), tests y
  stories. La purga prioriza texto que el usuario final lee.
- Peores archivos de cara al usuario: `app/nft/page.tsx`,
  `app/developers/*Docs.tsx`, `app/privacy-updated`, `app/contact`,
  `app/onboarding/enterprise`, `app/factcheck/FactCheckLanding`,
  `components/dashboard/carbon/*`, `UnifiedMonitoringDashboard`.

## 2. Mapa del flujo de usuario nuevo (verificado en código)

```
Landing "/" (LandingPageClient)
  → CTAs → /signup?plan=<id>&type=<vertical>
       │
       ▼
Registro (/signup, auth Supabase)
  ├─ plan premium o trial ──→ /dashboard/billing?newUser=true&autoCheckout=true
  │                            └─ checkout Mercado Pago (suscripción)
  └─ resto (incluye BASIC y gratis) ──→ /dashboard?newUser=true  ⚠️ sin cobro
       │
       ▼
Dashboard home "/dashboard" (DashboardShell)
  → banners/enlaces a /onboarding/<vertical> (8 wizards:
    family, school, enterprise, government, healthcare, office, retail, casino)
  → cada wizard: WelcomeStep → datos de la org → reglas → funciones → complete
  │
  ▼
Dashboards de vertical "/dashboard/<vertical>"
  → ModulePaywall si el módulo no está habilitado
    (carbon_esg: cualquier suscripción paga; video_studio: solo admin interno)
  │
  ▼
Cobro "/dashboard/billing" → POST /api/payments/family-subscription
  → SOLO acepta planId 'family-premium' (rechaza basic con 400)
```

### Hallazgos del flujo (verificados)

1. **Plan Básico es incompra-able de punta a punta**: la página de precios lo
   muestra a $6,99 con CTA, pero `/signup?plan=family-basic` cae en
   `/dashboard?newUser=true` (sin checkout) y si igual intenta pagar,
   `/api/payments/family-subscription` y `/api/checkout` rechazan todo lo que
   no sea `family-premium`. La web miente: dice "Mercado Pago, tarjeta o
   token $BYE" y solo el token existe como alternativa (bloqueado).
2. **Onboarding existe pero es por vertical y desconectado del alta**: los 8
   wizards viven en `/onboarding/*` y los dashboards linkean a ellos, pero el
   flujo signup→dashboard no obliga ni guía al wizard — depende de que el
   usuario lo encuentre.
3. **Paywall mínimo**: solo 2 módulos gateados (`carbon_esg`, `video_studio`).
   El resto de verticales se muestra aunque no haya suscripción — coherente
   con "todo visible", pero sin límite comercial claro.
4. **Vocabulario fragmentado**: páginas públicas en español pero con
   términos ingleses sueltos (los 3.131 strings del inventario); nombres de
   verticales en URLs en inglés (`/dashboard/school`) visibles en links.
5. **`/n/*` NO existe**: los links reales son `/onboarding/*` (verificado —
   `dashboard/school/page.tsx:158` → `href="/onboarding/school"`).

## 3. Plan de ataque priorizado (impacto × esfuerzo)

| #   | Frente                                                            | Qué                                                                                                                                                    | Impacto                                    | Esfuerzo          |
| --- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ | ----------------- |
| 1   | Checkout plan Básico                                              | Habilitar `family-basic` en `/api/payments/family-subscription` + `/api/checkout` (precio ya existe en `packages/pricing`)                             | Cierra promesa rota → 2º producto vendible | Chico             |
| 2   | Purga inglés — superficie pública                                 | Landing, pricing, signup, login, checkout, páginas de producto (`/tasacion`, `/factcheck`, `/carbon`, `/code-clone-army`, `/developers`, legales, FAQ) | Primera impresión + conversión             | Medio             |
| 3   | Purga inglés — onboarding + dashboards core                       | Los 8 wizards + dashboards de ingreso (family, school, enterprise, billing, carbon)                                                                    | Lo que el cliente paga                     | Medio-grande      |
| 4   | Flujo signup→onboarding                                           | Guiar al wizard del vertical elegido post-registro; persistir progreso                                                                                 | Activación real                            | Medio             |
| 5   | Purga inglés — resto de verticales + admin + emails + errores API | Todo lo demás                                                                                                                                          | Completeness                               | Grande (continuo) |
| 6   | Detector en CI                                                    | `audit-english-strings.mjs` como chequeo recurrente (ratchet: no subir)                                                                                | No retroceder                              | Chico             |

## 4. Criterios de "hecho" por fase

- Detector de inglés: 0 strings en la superficie tocada (falsos positivos
  documentados en el reporte).
- Typecheck del paquete tocado limpio + tests específicos verdes.
- `docs/STATE.md` y `docs/PENDIENTES.md` actualizados al cerrar cada fase.
