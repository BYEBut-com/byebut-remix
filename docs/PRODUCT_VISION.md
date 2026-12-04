# ByeBut Remix - Product Vision

**Reescrito 2026-12-04** contra el código y los endpoints reales (ver `docs/audits/coherence-map-2026-12-04.md` para la evidencia completa). Este documento describe lo que el producto **es hoy**, no lo que aspiraba a ser. Las decisiones de posicionamiento pendientes están marcadas explícitamente en §6.

## 0. Principio rector — Soberanía local-first (definido 2026-12-04)

> **ByeBut es local-first soberano**: corre donde está el usuario, posee sus datos e identidad (DID + VC + Shamir), consume inteligencia de cloud como proveedor intercambiable a través de su propio gateway — nunca al revés. Las big tech son proveedores de modelos; ByeBut es el dueño de la relación con la persona.

Doctrina del usuario: _"Somos local, pero le competimos a los cloud. Los aprendemos, los utilizamos, pero no dejamos que nos utilicen — sí nosotros a ellos."_ Y: _"Nunca dejar de competir contra nosotros mismos, entendiendo cómo se maneja el mercado."_

### 0.0 Naming de cara al usuario (decidido 2026-12-04)

Nada de jerga ("soberano", "umbral", "DID", "ZK") en copy público. Los nombres simples elegidos:

| Concepto técnico                    | Nombre para el usuario                                                                              |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| Capa de identidad soberana completa | **"Tus datos, tus reglas"**                                                                         |
| Recovery Shamir (threshold k-of-n)  | **"Llaves de repuesto"** — dividís tu acceso entre personas de confianza; solo se necesitan algunas |
| ZKP / selective disclosure          | **"Comprobantes privados"** — probás algo sin mostrar tus datos                                     |
| Custodia zero-knowledge             | **"Solo vos tenés la llave"**                                                                       |

Regla: en UI, landings y marketing se usa la columna derecha. Los términos técnicos quedan para docs técnicos y código.

### 0.1 Los 5 pilares y su estado real en código

| Pilar                      | Qué significa                                  | Estado verificado                                                                                                                                                                     |
| -------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Local-first**            | Enforcement y datos sensibles on-device        | ✅ device-agent (Python) + rust-device-agent; métricas/co2 en edge                                                                                                                    |
| **Identidad soberana**     | El usuario posee su identidad, no Google/Meta  | 🟡 `/identity` scope live en rust-sidecar: DIDs, personas, selective disclosure, auth-requests (ZK-SSO), escrow — **recién creado 2026-12-04, falta exposición al frontend**          |
| **Custodia soberana**      | Ni ByeBut puede recuperar llaves sin threshold | 🟡 `recovery.rs` (Shamir GF(2^8) + timelock) implementado y montado (`/identity/.../reconstruct`); `verifiable_credentials.rs` + `web_attestation.rs` wired — falta UI y casos de uso |
| **Pruebas sin exposición** | Demostrar verdad sin revelar datos             | 🟡 ZKP verify dashboard existe; VC presentations + auth-requests son la base — falta el flujo usuario-facing                                                                          |
| **Cloud como proveedor**   | Usar LLMs externos vía gateway propio          | ✅ `rust-llm-sidecar` Fusion (multi-modelo) + billing propio; 🟡 falta garantía de que datos de usuario no viajen en claro a providers remotos (envelope/ZK)                          |

### 0.2 Lectura estratégica (contexto: era de agentes)

Las grandes plataformas (Google/Gemini, Microsoft/Copilot, OpenAI, Meta, xAI) convergen en **super-apps agénticas** y **comercio agéntico** (ACP, AP2, UCP). El hueco que ninguna cubre: **gobernanza de la autoridad delegada** — quién autorizó al agente, con qué alcance, cómo se prueba. ByeBut ya tiene las piezas (agentes locales + consentimiento + ZKP + identidad soberana): la jugada es ser la **capa de autoridad para agentes** — no competir con los modelos, ser dueño de la relación con la persona.

## 1. Qué es ByeBut hoy

ByeBut es una **plataforma ecosistémica multi-vertical**: una capa de bienestar digital (hábitos, acuerdos familiares, monitoreo de dispositivos) más una capa de utilidades Web3/financieras ($BYE token, wallet, marketplace NFT, créditos de carbono on-chain, ZKP) más herramientas creativas (Video Studio, media sidecar) y un casino online provably-fair.

No es una sola cosa: es un ecosistema donde cada vertical tiene su propio dashboard, su propio onboarding y su propia landing parcial. La arquitectura lo soporta (multi-tenant por organización, módulos con paywall, sidecars especializados); lo que falta es **un relato único** que lo explique.

## 2. Capas del producto (verificadas)

### 2.1 Bienestar digital — el core original

- Perfiles familiares, acuerdos digitales, calendario, chat, gamificación, hábitos (`/dashboard/family/*`)
- Control de dispositivos vía `device-agent` (Python) + app de escritorio
- Métricas de pantalla, CO₂, puntos ecológicos
- **Madurez**: la vertical más completa y la única con flujo onboarding→dashboard probado de punta a punta.

### 2.2 Verticales organizacionales

- Dashboards por industria: school, enterprise, government, healthcare, retail, office — con métricas org-scoped reales.
- 12 verticales B2B adicionales (agro, energy, fintech, hospitality, legal, logistics, manufacturing, nonprofit, real-estate, revenue, sales, service) — **CRUD genérico sobre `{vertical}_items`**, infraestructura real pero sin lógica de dominio todavía.
- **Madurez**: métricas y CRUD persisten; las features de dominio verticales son mayormente pendientes.

### 2.3 Capa Web3 / económica

- Token $BYE: wallet con balance, staking, transacciones (`/dashboard/wallet`, `layer2Wallet`)
- Marketplace NFT (`/dashboard/nft`, `/dashboard/marketplace`, `nftMarketplace`)
- Créditos de carbono on-chain + certificados ESG (`carbonCredits`, `esgOnchain`, `esg-certificates`)
- ZKP verify (`/dashboard/zkp`)
- **Madurez**: funcional en código; es un negocio distinto al de bienestar y hoy convive sin narrativa que lo explique.

### 2.4 Herramientas creativas / dev

- Video Studio (`/video-studio`, `/dashboard/video-studio` admin-only) — generación de video con agentes
- FactCheck API (`/factcheck`) — verificación factual B2B
- IDE interno (`/ide`) — no expuesto a usuarios finales
- **Madurez**: tools reales, audiencia interna/B2B, no parte del funnel de consumo.

### 2.5 Casino — tres productos bajo un nombre

| Identificador                                              | Qué es                                                 | Estado                                                                   |
| ---------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------ |
| `responsible-gaming` (landing `/casino`)                   | Landing de juego responsable                           | Marketing                                                                |
| `eco-dimming` (signup `type=casino`, `/onboarding/casino`) | BEDS-2026: ahorro energético en TVs de casinos físicos | Producto real, naming confuso                                            |
| `casino-games` (`/games/casino`, `/dashboard/casino`)      | Casino online con dinero real, provably-fair           | Real (self-play, RTP medido); dashboard de floor metrics es stub honesto |

**Pendiente crítico**: separar estos tres en identificadores distintos — hoy colisionan en analytics, signup y redirects.

## 3. Segmentos: la realidad vs la oferta

| Capa                        | Cantidad | Detalle                                                                                                               |
| --------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------- |
| Landing (`lib/segments.ts`) | 12       | families, schools, enterprise, government, healthcare, casino, retail, office, video-studio, tech-startups, web3, esg |
| Signup `user_type`          | 4        | family, school, enterprise, casino(=Comercial)                                                                        |
| Dashboard `account_type`    | 5        | family, school, enterprise, government, healthcare                                                                    |
| Copy real en hero/benefits  | 3        | families, enterprise, schools                                                                                         |

**Regla práctica hoy**: solo families/schools/enterprise tienen historia completa (landing → signup → onboarding → dashboard). El resto existe como ruta pero sin narrativa.

## 4. Qué NO somos (actualizado a la realidad)

- **No somos solo parental control**: el bienestar familiar es una vertical, no el producto entero.
- **No somos "solo crypto"**: la capa Web3 es un módulo más, no el núcleo.
- **No somos un casino**: el casino es un vertical más (y el naming hoy lo hace parecer el centro).
- **No prometemos lo que no existe**: dashboards genéricos se muestran como CRUD honesto, no como features de dominio; métricas de floor de casino devuelven disclaimer explícito.

## 5. Arquitectura que lo sostiene

- **Frontend**: Next.js App Router (`landing-next`), ~187 rutas, dark en dashboard/IDE, claro en landings verticales y onboarding.
- **Backend**: Express (`server/`) con rutas por vertical, paywall por suscripción (`ModulePaywall`).
- **Sidecars Rust**: 9 servicios (core, prediction, autonomous, media, game-dev, llm, dev-gateway, ws, byebut-sidecar) — predictions, agentes, generación de media, juegos.
- **Datos**: Supabase (Postgres + Auth), org-scoping por membresía.
- **Regla de honestidad vigente**: mocks se marcan `[SIMULATED]`, fallbacks declarados, stubs que responden disclaimer en vez de fingir datos.

## 6. Tensiones abiertas (decisiones pendientes)

1. **Posicionamiento único**: el principio rector de §0 ya propone la respuesta — liderar con **soberanía local-first** (identidad + autoridad + custodia) y contar las demás capas como lo que habilitan. Queda pendiente confirmar si la landing adopta ese relato.
2. **Verticales genéricas**: ¿se invierte en features de dominio para los 12 CRUDs o se consolidan en menos verticales con profundidad?
3. **Capa Web3**: ¿se cuenta como parte del producto mainstream o se mantiene como módulo separado (y quizá separado visualmente)?
4. **Estética**: ¿lienzo claro institucional por defecto? La migración cuesta ~5000 clases hardcodeadas — ver auditoría §5.6.
5. **Landing**: multipágina por segmento vs home única — depende de la decisión 1.

## 7. Cómo usar este documento

- Si una feature nueva contradice §2 (capas reales), primero se actualiza este doc o se justifica la excepción.
- Si una landing/page promete algo que no está en §2, es un bug de copy — se corrige o se implementa.
- Los estados de madurez (§2) se verifican contra `server/routes/` y `landing-next/src/app/` — disco gana sobre este archivo.
