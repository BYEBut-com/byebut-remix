> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Auditoría de Copy — Superficie Pública ByeBut

**Fecha:** 2026-12-04  
**Doctrina objetivo:** _"Soberanía local-first — tus datos, tus reglas, solo vos tenés la llave."_  
**Tono objetivo:** Directo, rioplatense (voseo), aspiracional sin humo.  
**Alcance:** Home (`page.tsx` / `LandingPageClient.tsx`), verticales (`families`, `schools`, `carbon`, `energy`, `video-studio`), `pricing`, `blog` y `FooterPremium.tsx`.

---

## 1. Jerarquía (¿Se entiende QUÉ es ByeBut, PARA QUIÉN y QUÉ GANA en 5 segundos?)

- **Home (`page.tsx` / `LandingPageClient.tsx`):** La metadata y el flujo actual posicionan a ByeBut como _"Bienestar Digital Inteligente - Innovation Hub"_ y saltan entre 10 secciones (`HeroInnovation` → `SegmentSelector` → `ProblemDark` → `BenefitsPremium` → `HowItWorks` → `PricingReal` → `LandingFAQ`). En los primeros 5 segundos, el concepto de **"soberanía local-first"** queda diluido detrás de "bienestar digital" genérico y múltiples verticales compitiendo al mismo tiempo.
- **Verticales (`families`, `schools`, `carbon`, `energy`, `video-studio`):** Cada vertical habla de un producto distinto (control parental, gestión escolar, huella de carbono, ahorro energético, estudio de video) sin un hilo conductor claro que explique que todo corre bajo **tus propias reglas y sin regalar tus datos**.

---

## 2. Tabla de Hallazgos y Propuestas (`texto actual → problema → propuesta concreta`)

| Archivo / Bloque                               | Texto actual                                                                                                                       | Problema                                                                     | Propuesta concreta                                                                                                       |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `app/page.tsx` (metadata)                      | `"ByeBut \| Bienestar Digital Inteligente - Innovation Hub"`                                                                       | Genérico, no comunica soberanía local-first ni qué gana el usuario en 5s     | `"ByeBut \| Soberanía digital local-first: tus datos, tus reglas"`                                                       |
| `app/video-studio/page.tsx`                    | `"Video Studio"`, `"Create, edit, and schedule your video content with professional tools"`, `"Video Library"`, `"Video Composer"` | 100% en inglés en una superficie pública en español rioplatense              | `"Estudio de Video"`, `"Creá, editá y programá tus videos con herramientas profesionales"`, `"Biblioteca"`, `"Editor"`   |
| `app/families/page.tsx`                        | `"Quieres..."`, `"Explorar"`                                                                                                       | Tuteo (`Quieres`) mezclado con voseo + CTA vago (`Explorar`)                 | `"Querés..."`, `"Configurar reglas familiares"`                                                                          |
| `app/schools/page.tsx`                         | `"descubre"`, `"Pricing"`, `"Más Información"`                                                                                     | Tuteo (`descubre`), inglés colado (`Pricing`) y CTA vago (`Más Información`) | `"descubrí"`, `"Planes"`, `"Ver planes para escuelas"`                                                                   |
| `app/carbon/CarbonLanding.tsx`                 | `"Features"`, `"Pricing"`                                                                                                          | Inglés colado en navegación/secciones                                        | `"Funciones"`, `"Planes"`                                                                                                |
| `app/pricing/page.tsx`                         | `"prueba"`, `"Prueba"`, `"Cancel"`                                                                                                 | Tuteo (`prueba`) + inglés residual (`Cancel`)                                | `"probá"`, `"Probá"`, `"Cancelar"`                                                                                       |
| `components/landings/VerticalPricingCards.tsx` | `"Get Started"`                                                                                                                    | CTA en inglés en tarjetas de precios                                         | `"Empezar gratis"` o `"Elegir plan"`                                                                                     |
| `components/sections/FooterPremium.tsx`        | `"Prueba"`, `"Dashboard"`, `"Comenzar"`                                                                                            | Tuteo (`Prueba`), inglés (`Dashboard`) y CTA vago (`Comenzar`)               | `"Probá"`, `"Panel"`, `"Crear cuenta gratis"`                                                                            |
| `app/blog/page.tsx`                            | `"Web3"` (sin contexto para público general)                                                                                       | Jerga técnica sin explicar qué valor aporta al usuario                       | Explicar en bajada breve o reemplazar por beneficio concreto (_"Identidad y registros verificables sin intermediarios"_) |

---

## 3. Resumen por Eje

1. **Consistencia de voz:** Hay mezcla de tuteo (`Quieres`, `descubre`, `Prueba`) con voseo, e inglés colado (`video-studio` completo, `Get Started`, `Pricing`, `Features`, `Cancel`, `Dashboard`).
2. **Jerga sin explicar:** Términos como `Web3`, `ZKP`, `DID` o `local-first` aparecen sin bajada simple; conviene acompañarlos siempre de _"tus datos quedan en tu dispositivo, solo vos tenés la llave"_.
3. **Claims honestos:** No se detectaron badges falsos tipo `"AUTOR VERIFICADO"` ni claims de certificaciones (`HIPAA`, `SOC 2`, `ISO 27001`) en los archivos auditados.
4. **CTAs:** Reemplazar CTAs vagos (`Explorar`, `Más Información`, `Comenzar`, `Get Started`) por acciones concretas (`Empezar gratis`, `Ver planes`, `Crear cuenta`).
5. **Microcopy:** Unificar botones/estados en inglés (`Cancel`, `Video Library`) al español rioplatense.
