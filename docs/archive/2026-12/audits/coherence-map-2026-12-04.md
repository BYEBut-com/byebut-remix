> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Auditoría de coherencia — Landing vs Producto real

**Fecha**: 2026-12-04 · **Alcance**: `landing-next` (landing + dashboards) contrastado con `docs/PRODUCT_VISION.md`, `server/routes/` y sidecars.
**Método**: lectura completa de `LandingPageClient.tsx` y todas sus secciones/hooks, landings de verticales, flujo signup→onboarding→dashboard, y verificación de endpoints contra `server/routes/loader.ts`.

---

## 1. Resumen ejecutivo

La landing es técnicamente el componente más sofisticado del frontend (telemetría, predictor Rust, content store, concierge con TTS+LLM, A/B testing, content overrides). Pero **falla como narrativa de producto**: promete una plataforma simple de bienestar digital mientras el producto real es una plataforma ecosistémica multi-vertical con crypto, casino con dinero real, NFT y 12+ dashboards.

El origen de la incoherencia no es la landing en sí: es que **nunca se decidió qué es ByeBut para el mundo exterior**. `PRODUCT_VISION.md` describe un producto (bienestar digital, 3 segmentos) y el código construyó otro (ecosistema multi-vertical con Web3).

---

## 2. Qué promete la landing

`src/app/LandingPageClient.tsx` monta en un solo scroll (`#070A12` dark):

| Bloque        | Componente                      | Qué hace                                                                                |
| ------------- | ------------------------------- | --------------------------------------------------------------------------------------- |
| Fondo         | `HeroQuantumCanvas`             | ~1400 partículas, rAF continuo, canvas `absolute inset-0` detrás de TODO                |
| Hero          | `HeroInnovation`                | Copy real solo para families/enterprise/schools; otros 9 segmentos → fallback genérico  |
| Selector      | `SegmentSelector` inline        | 12 segmentos en 3 grupos, ARIA completo                                                 |
| Problema      | `ProblemDark`                   | 4 dolores (pantallas sin reglas, apps que espían, culpa, soluciones sueltas)            |
| Beneficios    | `BenefitsPremium`               | 3 beneficios/segmento, content store override                                           |
| Cómo funciona | `HowItWorks`                    | 3 pasos honestos (sin screenshots reales — admite "próximamente")                       |
| Precios       | `PricingReal`→`PricingExplorer` | SSOT `@byebut/pricing` (familias: free/$BYE/MP)                                         |
| FAQ           | `LandingFAQ`                    | 6 preguntas + link a /faq completo                                                      |
| Concierge     | `ConciergeLayer`                | "El mozo": polling 20s a `/landing/intelligence/next-action`, TTS :8080, chat LLM :8092 |
| Mascota       | `Avatar3D`                      | Three.js draggable, 1950 líneas, chat+voz+emotes+forge — **segundo asistente flotante** |

**Sistemas vivos debajo**: `useLandingAnalytics` (eventos → Express `/landing/intelligence/track`), `useLandingPredictor` (:8087 `/landing/recommendations`, con fallback honesto), `useLandingContent` (content store Postgres, override de copy), `useBehaviorTracking`, A/B server-side (`ab/assign`, `ab/convert`).

---

## 3. La lógica del embudo (y dónde se rompe)

```
Visitante → landing → elige SEGMENT (12 opciones, plural: 'families')
  → predictor/content store personalizan copy
  → CTA → /signup?plan=X&segment=families
  → signup elige USERTYPE (4 opciones, singular: 'family' / 'casino'="Comercial")
  → onboarding/{tipo} (8 flujos: family school enterprise government office healthcare casino retail)
  → dashboard redirige por ACCOUNTTYPE (5 rutas: family school enterprise government healthcare)
```

**Rupturas del pipeline:**

1. **Tres nombres para el mismo concepto**: `segment` (plural) ≠ `user_type` (singular) ≠ `account_type`. La conversión es implícita en cada capa.
2. **12 segmentos en landing → 4 user_types en signup → 5 account_types en dashboard → 3 con copy real**. El 75% de lo que la landing ofrece no tiene destino propio.
3. **`casino` = 3 productos**: (a) landing "juego responsable", (b) signup/onboarding "Comercial/Eco-Dimming" (BEDS-2026), (c) `/games/casino` + `/dashboard/casino` casino real con dinero.

---

## 4. Incoherencias de posicionamiento

| #   | Hallazgo                                                                                                                                                       | Evidencia                                                                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 1   | Visión: 3 segmentos + carbon add-on. Landing: 12 segmentos + web3/nft/casino. Código: los 12 + wallet $BYE + NFT marketplace + casino real                     | `PRODUCT_VISION.md` vs `lib/segments.ts` vs `dashboard/{wallet,nft,marketplace,casino}` |
| 2   | Visión: "no genera carbon credits ni transacciones". Código: `layer2Wallet.ts`, `nftMarketplace.ts`, `carbonCredits.ts`, `esgOnchain.ts` — todo real y montado | `server/routes/loader.ts`                                                               |
| 3   | Visión: enterprise es #1. Landing: el grupo default del selector es "Hogar y educación" (families+schools primero)                                             | `LandingPageClient.tsx` SEGMENT_GROUPS                                                  |
| 4   | Nav "Soluciones" ofrece 7 verticales; "Producto" mezcla FactCheck API, ROI, Energy, Video Studio — nada que ver con bienestar digital                          | `UnfoldingHeader.tsx`                                                                   |
| 5   | 9 de 12 segmentos tienen hero/benefits placeholder ("Solución para X — consultá el alcance")                                                                   | `HeroInnovation.tsx` fallback branch                                                    |

---

## 5. Incoherencias de experiencia

| #   | Hallazgo                                                                                                                                                                                                                                                 | Evidencia                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 6   | **4 regímenes estéticos**: home dark `#070A12` → vertical landings claras (`VerticalLandingTemplate` usa `bg-white`/`text-gray-900`/`bg-red-50`) → onboarding claro → dashboard dark forzado (`<div className="dark contents">`) → `/ide` dark `#0B0F19` | `VerticalLandingTemplate.tsx:112-189`, `dashboard/layout.tsx:53` |
| 7   | **Dos asistentes IA flotantes** sin coordinación: `ConciergeLayer` (mozo) + `Avatar3D` (mascota 1950 líneas)                                                                                                                                             | `LandingPageClient.tsx:361-364`                                  |
| 8   | Copy "sin espiar / no lee mensajes ni cámaras" vs device-agent Python que monitorea dispositivos de hijos/empleados — la distinción acuerdos-vs-vigilancia es narrativa, la implementación es monitoreo con consentimiento                               | `ProblemDark.tsx`, `device-agent/`                               |
| 9   | `useInnovationPredictor` en vertical landings llama con `codebase_path: 'landing_families'` — path ficticio, el predictor recibe basura                                                                                                                  | `VerticalLandingTemplate.tsx:108`                                |
| 10  | Sin capturas reales del producto en toda la landing (HowItWorks lo admite)                                                                                                                                                                               | `HowItWorks.tsx:99-102`                                          |
| 11  | FAQ promete "app Android" — no hay evidencia de app Android en el repo (device-agent es Python para laptop/TV)                                                                                                                                           | `LandingFAQ.tsx`, `device-agent/`                                |
| 12  | `/auth/*`, `/(auth)/*`, `/login`, `/signup` — cuatro entradas de auth conviviendo                                                                                                                                                                        | `src/app/` tree                                                  |

---

## 6. Auditoría de dashboards: real vs stub

### 6.1 Features de dominio reales (lógica propia, no genérica)

| Dashboard                                                  | Estado             | Backend                                                                                                                        |
| ---------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `/dashboard` (home)                                        | Real               | `/api/v1/dashboard/stats` + WidgetGrid + CommandHub                                                                            |
| `/dashboard/family` + children/challenges/community        | Real               | agreements, calendar, chat, gamification — features familiares completas                                                       |
| `/dashboard/school` + classrooms/students                  | Real               | `/api/v1/schools/*`                                                                                                            |
| `/dashboard/enterprise` + departments/employees            | Real               | organizations, metrics                                                                                                         |
| `/dashboard/carbon` + activities/consumer                  | Real (paywall)     | suscripción-gated, datos org                                                                                                   |
| `/dashboard/esg` + esg-certificates                        | Real               | certificados con anclaje blockchain                                                                                            |
| `/dashboard/wallet`                                        | Real               | $BYE token, staking, transacciones (`layer2Wallet`)                                                                            |
| `/dashboard/nft` + marketplace                             | Real               | `nftMarketplace`                                                                                                               |
| `/dashboard/tv-fleet`                                      | Real               | `smart-tv` routes                                                                                                              |
| `/dashboard/zkp`                                           | Real               | `/api/v1/zkp/verify`                                                                                                           |
| `/dashboard/referrals`                                     | Real               | `referrals` routes                                                                                                             |
| `/dashboard/billing`                                       | Real               | `/api/v1/subscriptions/status`                                                                                                 |
| `/dashboard/api` `/content` `/data` `/marketing` `/sports` | Real               | carbon org keys, blog posts, data export, campaigns, sports                                                                    |
| `/dashboard/government` `/healthcare` `/retail` `/office`  | Real pero genérico | `OrgVerticalDashboard` + `VerticalMetricsPanel` + `VerticalSpecificsPanel` — métricas org reales, features de dominio livianas |
| `/dashboard/ide`                                           | Real (interno)     | IDE completo                                                                                                                   |
| `/dashboard/video-studio`                                  | Real (admin-only)  | `NeuralStudioSovereign`, 404 para no-admins                                                                                    |

### 6.2 CRUD genérico — backend real, dominio inexistente

12 dashboards son **el mismo componente** (`VerticalItemsDashboard`) pegándole a **la misma API clonada** (12 routes de 195 líneas idénticas, CRUD sobre tabla `{vertical}_items` con `name/status/revenue`):

`agro` · `energy` · `fintech` · `hospitality` · `legal` · `logistics` · `manufacturing` · `nonprofit` · `real-estate` · `revenue` · `sales` · `service`

**Veredicto**: no son stubs visuales (persisten, son org-scoped, tienen ForecastPanel) pero **son stubs de producto** — no hay lógica de dominio (un "ítem agro" es un nombre+status+revenue genérico). Es infraestructura de verticales esperando features.

### 6.3 Stubs honestos declarados

| Dashboard           | Estado                                                                                                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard/casino` | Endpoint `/api/v1/dashboard/casino` existe pero devuelve disclaimer: "métricas de floor no instrumentadas, se requiere integración con sistema de gestión del casino" — **honesto, no fake** |

---

## 7. Mapa de coherencia — qué decide qué

```
PRODUCT_VISION.md (aspiracional, desactualizado)
        │
        ├─→ Landing (12 segmentos, 3 con copy real)
        │      └─→ problema: vende "bienestar digital" simple
        │
        ├─→ Signup (4 user_types) ─→ Onboarding (8 flujos)
        │      └─→ problema: 'casino' significa otra cosa
        │
        └─→ Dashboard (25+ rutas)
               ├─→ 12 verticales genéricas (CRUD clonado)
               ├─→ Web3 real (wallet/NFT/carbon credits)
               ├─→ Casino real con dinero
               └─→ Bienestar familiar real
```

**La pregunta que destraba todo**: ¿ByeBut es (a) plataforma de bienestar digital con módulos, o (b) ecosistema multi-vertical donde bienestar es una vertical más? La respuesta define qué páginas existen, qué se muestra en la landing y qué dice PRODUCT_VISION.

---

## 8. Recomendaciones (orden sugerido)

1. **Reescribir `PRODUCT_VISION.md`** contra la realidad verificada (hecho en este mismo commit).
2. **Decidir el posicionamiento** antes de tocar código: las 12 incoherencias de arriba se resuelven solas cuando hay una sola historia.
3. **Unificar el modelo de segmentos**: una sola lista canónica (`lib/segments.ts` ya es SSOT del landing — extenderla o reconciliarla con `user_type`/`account_type`).
4. **Separar "casino" en tres identificadores**: `responsible-gaming` (landing), `eco-dimming` (BEDS comercial), `casino-games` (producto real).
5. **Auditoría visual**: home dark vs verticales claras vs dashboard dark — decidir si el lienzo claro institucional es la dirección (afecta a TODO, no solo default).
6. **Consolidar asistentes**: ConciergeLayer + Avatar3D son dos sistemas de "guía IA" — unificar o elegir uno.
7. **Landing multipágina**: la propuesta original sigue siendo válida, pero ahora con criterio — cada segmento con copy real merece su página; los placeholder van a `/contact` directo.
