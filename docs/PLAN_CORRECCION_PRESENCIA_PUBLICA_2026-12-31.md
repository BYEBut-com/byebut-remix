# ❌ Plan técnico de implementación — Corrección de la presencia pública de ByeBut

- **Creado:** 2026-12-31 02:08 UYT (`America/Montevideo`)
- **Última verificación contra disco:** 2026-12-31 06:29 UYT
- **Origen:** Auditoría cualitativa de la superficie pública (landing, `/families`, `/schools`, FAQ, privacidad, precios, claims, SEO y UX).
- **Objetivo:** Ordenar y corregir la comunicación comercial, coherencia documental, claims de seguridad y SEO **sin modificar funcionalidades que ya funcionan** (auth, APIs, checkout, sidecars, dashboards).

> **Regla de oro (`AGENTS.md` §4.0b):** Ningún texto visible puede afirmar algo que no esté verificado en código/runtime (certificaciones GDPR/COPPA/ISO/SOC2, porcentajes de ahorro sin fuente, SLAs inexistentes, o "datos que nunca salen" si el flujo por defecto usa backend/servicios remotos).

---

## 0. Hallazgos verificados en disco (estado actual real)

Antes de ejecutar cada fase, esto es lo que hoy existe en `landing-next/`:

1. **Landing principal (`landing-next/src/app/page.tsx` + `LandingPageClient.tsx`)**
   - Flujo actual de secciones: `UnfoldingHeader` → `AnnouncementSlot` → `HeroEditorialV2` → `VitrinaShowcase` → `ThreePathsEditorial` → `ProductSurfacesEditorial` → `HowItWorksStrip` → `CapabilitiesLedger` → `PricingEditorialV2` → `FaqEditorialV2` → `FinalCTAEditorial` + `FooterPremium`.
   - `title` actual: `ByeBut | Todo tu ecosistema digital, bajo tu propio ritmo`.
   - `keywords` todavía mezclan `control parental`, `ahorro energético`, `soberanía de datos`, `orquestación multi-agente`, `byebut cloud/agent/cli`.
2. **Redirecciones permanentes vs. archivos vivos (`landing-next/next.config.mjs`)**
   - Redirigen a `/` (`permanent: true`): `/families`, `/family`, `/schools`, `/school`, `/healthcare`, `/government`, `/retail`, `/office`, `/tech-startups`.
   - Sin embargo, los `page.tsx` de varias de esas rutas siguen existiendo en disco (`schools/page.tsx`, `retail/page.tsx`, `office/page.tsx`, `tech-startups/page.tsx`, etc.).
   - `/faq/families` → `/faq`.
   - `/terms-updated` → `/terms` y `/privacy-updated` → `/privacy` (ambos `page.tsx` siguen en disco).
3. **Sitemap (`landing-next/src/app/sitemap.ts`)**
   - Excluye las verticales redirigidas (bien).
   - **Problema:** incluye `/gdpr`, `/coppa`, `/privacy-center`, `/mobile`, `/games`, `/resources/parenting-guide` y múltiples herramientas (`/factcheck`, `/carbon`, `/video-studio`, `/code-clone-army`, `/tasacion`, `/energy`, `/orbita`, `/studio`) con casi el mismo peso semántico.
4. **Robots (`landing-next/src/app/robots.ts`)**
   - Ya bloquea `/api/`, `/dashboard/`, `/admin/`, `/ide/`, `/auth/`, `/_next/`, `/static/` y bots de IA (`GPTBot`, `ChatGPT-User`, `CCBot`, `anthropic-ai`, `Claude-Web`).
5. **FAQ duplicado / divergente**
   - En la landing se renderiza `FaqEditorialV2`.
   - En `/faq` (`landing-next/src/app/faq/page.tsx`) se renderiza el componente legacy `@/components/sections/FAQ` con metadata orientada a "hábitos, planes e impacto".

---

## P0 · Inmediato — Coherencia, confianza y verdad verificable

**Meta:** Que ninguna página pública contradiga a la landing ni haga claims no verificables.

### P0.1 Unificar identidad y propuesta de valor
- **Archivos:** `landing-next/src/app/page.tsx`, `HeroEditorialV2` (dentro de `LandingPageClient.tsx`), `ThreePathsEditorial`.
- **Cambio:**
  - Titular principal (un solo `<h1>`): **`ByeBut — Tu tecnología. Tus reglas. Tus datos.`** (o `Tecnología inteligente, control local y soberanía digital`).
  - Subtítulo concreto: *"Una plataforma inteligente que conecta aplicaciones, dispositivos y agentes mediante una arquitectura flexible, con procesamiento local y control sobre tus datos."*
  - Tres líneas diferenciadas debajo del hero (en `ThreePathsEditorial`):
    - **Personal:** bienestar digital, dispositivos y productividad.
    - **Organizaciones:** gestión, automatización, seguridad y soberanía de datos.
    - **Developers:** API, CLI, agentes y orquestación.
  - Aclarar el estado de **Mobile** ("En desarrollo") y retirar `@ByeBut` de la portada o explicar su utilidad en una línea.
- **No tocar:** rutas de login/signup, `AnnouncementSlot`, modales de auth.

### P0.2 Unificar `/faq` y purgar conceptos obsoletos
- **Archivos:** `landing-next/src/app/faq/page.tsx`, `landing-next/src/components/sections/FAQ.tsx`, `FaqEditorialV2`.
- **Cambio:**
  - Hacer que `/faq` y la landing compartan la misma fuente de preguntas/respuestas (SSOT).
  - Eliminar referencias legacy que ya no correspondan al producto vigente (`Brotes`, `miners`, `$BYE`).
  - Separar las respuestas por modalidad: **Personal**, **Organizaciones**, **Developers** y **Datos/Privacidad**.
  - Actualizar `metadata` de `faq/page.tsx`.
- **Criterio de aceptación:** `grep` sin resultados activos de `Brotes` / `miners` / `$BYE` en copy público de FAQ y landing.

### P0.3 Unificar legales y auditar claims de seguridad
- **Archivos:** `landing-next/src/app/privacy/page.tsx`, `privacy-center/page.tsx`, `terms/page.tsx`, `gdpr/page.tsx`, `coppa/page.tsx`, `security/page.tsx`, `legal/*`.
- **Cambio:**
  - Crear una **matriz pública de transparencia** (en `/privacy-center` o `/security`) con 6 filas exactas:
    1. *Local-first* (qué procesos corren localmente hoy).
    2. *Cifrado E2E* (qué se cifra y quién tiene las claves).
    3. *Soberanía* (dónde se alojan los datos por modalidad: local / cloud / híbrido).
    4. *Privacidad* (qué datos salen del dispositivo).
    5. *Seguridad* (controles y pruebas implementadas).
    6. *Compliance* (requisitos contemplados vs. **certificaciones NO obtenidas todavía**).
  - Reescribir cualquier mención a GDPR, COPPA, ISO 27001, SOC 2, BCU o DGI para que nunca se lean como certificaciones otorgadas sin evidencia formal.
  - Verificar que `/privacy` describa las mismas modalidades (`local`, `cloud`, `hybrid`) que la landing y el backend.
- **No tocar:** rutas de API ni lógica de consentimiento.

### P0.4 Revisión de precios (`PricingEditorialV2` + `/pricing`)
- **Archivos:** paquete `@byebut/pricing`, `PricingEditorialV2`, `landing-next/src/app/pricing/page.tsx`.
- **Cambio:**
  - Tabla de comparación funcional clara (qué incluye Gratis USD 0, Básico USD 6,99, Premium Familiar USD 9,99).
  - Aclarar explícitamente: **qué sistemas operativos soporta hoy el agente** (Windows), qué funciones son locales vs. cloud, límites de almacenamiento/agentes/automatizaciones y qué pasa al cancelar.
  - Aclarar moneda, impuestos y medios de pago para Uruguay (Mercado Pago / UYU).
  - Separar **Uso personal** de **Empresas/Organizaciones** (CTA "Solicitar demo empresarial" en vez de mezclar en la misma grilla).
  - No ofrecer pruebas de funciones que no estén operativas.

---

## P1 · Alta prioridad — Conversión y demostración real

**Meta:** Que un visitante entienda el producto en 30 segundos y vea evidencia real antes de registrarse.

### P1.1 Diagrama visual del ecosistema (`ProductSurfacesEditorial`)
- **Cambio:** Reemplazar tarjetas aisladas por un diagrama visual conectado de una sola plataforma:
  - **BYEBUT CLOUD:** Panel · APIs · Gestión · Orquestación.
  - **BYEBUT AGENT:** Windows · Reglas · Ejecución local.
  - **BYEBUT CLI:** Comandos · Workflows · Developers.
  - **BYEBUT MOBILE:** *En desarrollo · Próxima superficie*.
- Etiquetar visualmente `Disponible` vs. `En desarrollo` vs. `Experimental`.

### P1.2 Capacidades técnicas con formato Problema → Tecnología → Resultado → Evidencia
- **Archivos:** `CapabilitiesLedger` (los 5 motores Rust: Local AI NLP, Crypto Envelope, Rule Engine, CO2 Tracker, Security Sentry + arquitectura multiagente).
- **Cambio:** Cada motor y cada agente (`CurfewAgent`, `Co2Agent`, `SecurityAgent`, `RelayAgent`) debe responder en formato estructurado: qué problema resuelve, qué recibe, qué produce, límites y enlace a evidencia/demo.

### P1.3 Prueba social auténtica y recorrido de conversión sin fricción
- **Incorporar (sin inventar métricas ni clientes):**
  - Capturas auténticas del dashboard actual.
  - Video corto de instalación del agente Windows y de una regla ejecutándose.
  - Ejemplo real de datos procesados localmente.
  - Enlace a `/demo` (interactiva sin registro), `/status` (estado operativo), y `/contact` (demo empresarial).

### P1.4 Ordenar verticales y footer
- **Archivos:** `FooterPremium.tsx`, `VitrinaShowcase`.
- **Cambio:**
  - En la landing principal mostrar solo el ecosistema + 3 líneas (`Personal`, `Organizaciones`, `Developers`).
  - Separar visualmente **Productos disponibles** de **Herramientas especializadas / experimentales** (FactCheck, Tasación, Carbon, ROI, Video Studio, Energy BEDS, Games).
  - Reordenar el footer por público y relevancia (Producto, Públicos, Transparencia y Legal, Recursos/Developers).

---

## P2 · Optimización — SEO, indexación y Centro de Transparencia

- **Archivos:** `landing-next/src/app/sitemap.ts`, `landing-next/src/app/page.tsx`, `next.config.mjs`.
- **Acciones:**
  1. **Limpiar `sitemap.ts`:** revisar cada URL para que solo entren páginas canónicas activas con contenido coherente; evaluar `noindex` o quitar del sitemap páginas heredadas o en desarrollo (`/resources/parenting-guide`, `/mobile` si es solo waitlist, etc.).
  2. **Metadata y semántica:** un único `<h1>` por página, `title` con categoría principal, `meta description` orientada a beneficio, `<h2>` por problema/capacidad, Open Graph propio (`og-image.jpg`).
  3. **Canonical e idiomas:** mantener `es-UY` como principal y separar correctamente español/inglés si se habilita `en`.
  4. **Structured Data (JSON-LD):** conservar `Organization` + `WebSite` en `StructuredData.tsx` y validar `Product` / `FAQPage` en la landing.
  5. **Centro de Transparencia (`/privacy-center`):** evolucionarlo en la interfaz pública de *Mapa de datos*, *Arquitectura*, *Seguridad*, *Estado operativo* (`/status`) y *Evidencias técnicas*.
  6. **Limpieza de `page.tsx` muertos que ya redirigen:** confirmar antes con el usuario si se archivan/eliminan los `page.tsx` de rutas que ya tienen redirect `permanent: true` en `next.config.mjs` (`/terms-updated`, `/privacy-updated`, y las verticales viejas).

---

## P3 · Crecimiento — Escalabilidad comercial

- Casos de uso reales y verificables (empezando por piloto propio / organizaciones).
- Programa de partners (`/partners`).
- Flujo de demos empresariales desde `/enterprise` y `/for-business`.
- Documentación para integradores (`/developers`).
- Página institucional para Uruguay (`/uy`) destacando contexto local (UYU, Mercado Pago, soporte en español rioplatense, normativa aplicable sin sobre-prometer certificaciones).

---

## Checklist de verificación antes de cerrar cada fase

- [x] `npm --prefix landing-next run type-check` — pasó después del build.
- [x] `$env:BACKEND_URL='http://127.0.0.1:3102'; npm --prefix landing-next run build` — compiló y generó 286 páginas.
- [x] `npm run keep:honest` — 14 OK, 0 drift, 0 errores, 0 bloqueos.
- [x] ESLint dirigido a los archivos modificados — pasó.
- [x] Tests dirigidos — 2 archivos, 5 tests pasaron.
- [ ] Revisión visual desktop y mobile — pendiente: el preflight confirma web/API locales sanas, pero la política de red bloquea el acceso visual del agente. No se capturó una imagen sustituta.
- [x] Revisión en código de redirects, sitemap y robots: los caminos redirigidos no se anuncian como páginas propias; `/uy` figura en sitemap, el portal partners está fuera y robots resuelve sitemap desde el dominio público configurado.

## Seguimiento de ejecución — 2026-12-31 06:19 UYT

**Estado global: ❌ Incompleto.** La presencia pública fue ajustada y las verificaciones estáticas pasaron, pero P1.3 sigue abierto porque no hay evidencia audiovisual auténtica del dashboard ni del flujo de instalación/ejecución del agente.

- [x] La consulta pública `/verify/beds/[ref]` ahora muestra la atestación más reciente por `created_at`; un test cubre respuestas fuera de orden.
- [x] El badge BEDS dejó de presentarse como certificación/verificación independiente. SVG, snippet, copy y metadata declaran auto-atestación y límites de evidencia.
- [x] El enlace de muestra del badge usa el dominio público configurado; no apunta a un `ref` inventado como si fuera verificable.
- [x] `/demo` ya no etiqueta toda la oferta como “en vivo” sin garantía de disponibilidad uniforme.
- [x] Se corrigió el tipo `Metadata` faltante en `/factcheck`, detectado por el type-check.
- [ ] **P1.3 — evidencia auténtica:** no publicar capturas o videos inventados. Falta acceso a una sesión real y disponible para capturar el dashboard y el agente. El intento de abrir la instancia local fue denegado por la política de red; no se usó ningún ícono como sustituto.
- [ ] **Lint completo:** `npm --prefix landing-next run lint` sigue fallando en archivos no modificados (`Model3DViewer.tsx` y `ContextualTips.tsx`); no se tocaron por estar fuera del alcance.
- [x] **KeepHonest:** la segunda ejecución pasó sin drift ni bloqueos; el preflight había reportado web y Express abajo.
- [ ] **Revisión visual desktop:** requiere una pestaña compartida o habilitar `localhost`/`127.0.0.1` en la allowlist de red de la sesión. No se eludió la política ni se inventó evidencia.

## Seguimiento de acceso visual — 2026-12-31 06:29 UYT

- [x] Preflight actual: landing `127.0.0.1:3100` y Express `127.0.0.1:3102` responden HTTP 200; los 11 sidecars figuran arriba.
- [ ] La política de red bloquea la navegación del agente a `localhost` y `byebut.com`. Había una ventana del navegador apuntando a `localhost:3100`, pero no expuso contenido accesible y la captura nativa no devolvió imagen.
- [ ] P1.3 y revisión visual siguen pendientes. La app está disponible a nivel de servicio; el bloqueo restante es el permiso/canal de observación del navegador, no el arranque.
