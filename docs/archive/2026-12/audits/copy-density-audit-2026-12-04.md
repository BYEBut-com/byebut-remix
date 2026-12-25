> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Auditoría de Densidad Comunicacional — Landing Pública (`landing-next/src/`)

**Fecha:** 2026-12-04  
**Feedback disparador (dueño del producto):** _"hay muchas veces que se me hace difícil, me cansa leerlo, no tengo ganas de leer tanto — quiero ver algo que me haga entender, no tiene imágenes"_  
**Alcance auditado:** Home (`/`), `/families`, `/schools`, `/enterprise`, `/pricing`, `/about`, `/blog`.

---

## Resumen Ejecutivo

El diagnóstico del dueño del producto es **100% literal y verificable en código**:

- **0 etiquetas multimedia (`<img>`, `<Image>`, `<svg>` ilustrativos, `<video>`)** en las 7 páginas auditadas y en los 8 componentes de sección principales (`HeroInnovation.tsx`, `ProblemDark.tsx`, `BenefitsPremium.tsx`, `HowItWorks.tsx`, `PricingReal.tsx`, `LandingFAQ.tsx`, `VerticalLandingTemplate.tsx`, `FamilySchemeSection.tsx`).
- **Ratio texto/imagen:** ∞:1 (solo texto + íconos puntuales de `lucide-react` y fondos abstractos/gradientes).
- **Problema de conversión principal:** el visitante tiene que _leer párrafos_ para entender qué hace ByeBut, cómo se ve el producto y qué gana en 5 segundos. Además, en `/families` y `/schools` hay bloques redundantes que repiten advertencias de "esto es una demo / no mide nada real" en lugar de mostrar visualmente cómo funciona el producto.

---

## 1. Métricas por Página y Sección

| Ruta              | Archivo(s) principal(es)                               |  Palabras aprox. (página)  | Media tags (`img`/`svg`/`video`) |              ¿Se entiende en <5s?              | Prioridad Conversión |
| :---------------- | :----------------------------------------------------- | :------------------------: | :------------------------------: | :--------------------------------------------: | :------------------: |
| **`/` (Home)**    | `app/page.tsx` → `LandingPageClient.tsx` + 6 secciones | ~319 (wrapper) + secciones |   **0** (solo canvas de fondo)   |    **Parcial** (depende del texto del Hero)    |   **P0 — Crítica**   |
| **`/pricing`**    | `app/pricing/page.tsx` + `PricingExplorer`             |            ~454            |   **0** (solo `lucide-react`)    | **Sí** (por estructura de precios, pero densa) |   **P0 — Crítica**   |
| **`/enterprise`** | `app/enterprise/page.tsx` → `VerticalLandingTemplate`  |   ~76 (wrapper) + config   |              **0**               |        **No** (muro de texto en cards)         |    **P1 — Alta**     |
| **`/families`**   | `app/families/page.tsx` + `FamilySchemeSection`        |       ~392 + sección       |              **0**               |     **No** (demasiado disclaimer textual)      |    **P1 — Alta**     |
| **`/schools`**    | `app/schools/page.tsx`                                 |            ~438            |              **0**               |        **No** (mismo patrón solo-texto)        |    **P1 — Alta**     |
| **`/about`**      | `app/about/page.tsx`                                   |            ~601            |              **0**               |         **No** (ensayo de 4 capítulos)         |    **P2 — Media**    |
| **`/blog`**       | `app/blog/page.tsx` + `BlogListContainer`              |        ~316 + lista        |      **0** (en `page.tsx`)       |    **Sí** (es índice, pero sin thumbnails)     |    **P2 — Media**    |

---

## 2. Hallazgos: Redundancia, Párrafos Largos y Falta de Visuales

### P0 — Home (`/`)

- **Dónde falla:**
  - `HeroInnovation.tsx`: tiene fondo abstracto (`HeroQuantumCanvas`), pero **no muestra el producto**. El usuario lee un título + subtítulo + selector de segmento (`SegmentSelector`) antes de ver una sola pantalla real.
  - `ProblemDark.tsx` y `BenefitsPremium.tsx`: son grids de cards solo-texto sin ilustraciones ni diagramas de contraste (antes vs. después).
  - `HowItWorks.tsx`: describe "3 pasos" con texto cuando debería ser un flujo visual.
- **Propuesta concreta:**
  - **Hero:** agregar a la derecha (desktop) / debajo del CTA (mobile) un **screenshot real o mockup interactivo del Dashboard** (ej. vista `/dashboard/family` o `/dashboard/enterprise` con 3 métricas reales: tiempo de pantalla, ahorro energético, alertas). Recortar el subtítulo a **1 línea (máx. 12 palabras)**.
  - **ProblemDark → Visual + 1 línea:** reemplazar las cards de texto largo por una **comparativa visual "Sin ByeBut vs. Con ByeBut"** (diagrama SVG simple de 2 columnas con íconos y 3 bullets de 4 palabras cada uno).
  - **HowItWorks:** diagrama horizontal de **3 pasos con mini-mockups** (1. Conectás dispositivo → 2. Definís reglas → 3. Ves impacto/ahorro), eliminando párrafos explicativos >2 líneas.

### P0 — Precios (`/pricing`)

- **Dónde falla:**
  - `MARKET_ROWS` en `app/pricing/page.tsx` es una tabla de texto densa y `TRUST_ITEMS` tiene descripciones de 2-3 líneas.
- **Propuesta concreta:**
  - Convertir la comparativa de mercado en un **gráfico de barras horizontal simple (SVG)** o tabla visual con checkmarks (`✓` / `—`) en lugar de frases completas por celda.
  - Reducir `TRUST_ITEMS` a **ícono + título de 3 palabras + 1 línea corta** (máx. 10 palabras).

### P1 — Verticales (`/families`, `/schools`, `/enterprise`)

- **Dónde falla (redundancia crítica en `/families` y `/schools`):**
  - En `families/page.tsx` (líneas 51-115), la idea "esto es una demo que no mide datos reales" se repite **5 veces** en 60 líneas (Hero, badge `[DEMO]`, subtítulo de Problema, y en cada una de las 3 cards rojas: _"no registra actividad"_, _"no mide energía"_, _"no detecta fatiga"_). Eso fatiga al lector y mata la conversión.
  - En `VerticalLandingTemplate.tsx` (`/enterprise`), toda la propuesta de valor depende de texto en cards sin ninguna captura del panel corporativo ni gráfico de reporte ESG.
- **Propuesta concreta:**
  - **Dejar 1 solo badge `[DEMO]`** discreto en el Hero y eliminar las repeticiones de las 3 cards.
  - **Hero de cada vertical:** incluir **screenshot o mockup ASCII/SVG del dashboard específico** (ej. Hogar para `/families`, Aula para `/schools`, ESG/Compliance para `/enterprise`).
  - **Reemplazar las 3 cards de problema solo-texto** por **1 diagrama de flujo** ("Dispositivo → Regla local → Resumen en tu panel") + 1 línea por nodo.

### P2 — Sobre Nosotros (`/about`)

- **Dónde falla:**
  - `app/about/page.tsx` tiene **~601 palabras** en formato ensayo (`prose prose-slate`): 4 capítulos con párrafos de 4-5 líneas + listas de 4 bullets cada uno + Misión + Visión + 4 Valores en cards solo-texto. Nadie lee 600 palabras seguidas en una página "About".
- **Propuesta concreta:**
  - Reemplazar los 4 capítulos en prosa por un **Timeline visual vertical/horizontal (2025 → 2026 → Q4 2026)** con **1 título + 1 línea (máx. 12 palabras) por hito**.
  - Fusionar Misión y Visión en **1 bloque destacado (quote visual)** de 2 líneas máximo.
  - Agregar **íconos `lucide-react`** a las 4 cards de Valores y recortar cada descripción a 1 línea.

### P2 — Blog (`/blog`)

- **Dónde falla:**
  - La página índice tiene pills de segmentos y lista de artículos, pero carece de **thumbnails/portadas visuales** en las cards, haciendo que todo parezca una lista de texto.
- **Propuesta concreta:**
  - Asignar a cada categoría/artículo una **ilustración SVG geométrica o cover image** en la card del listado, manteniendo título + 1 línea de resumen (máx. 15 palabras).

---

## 3. Plan de Acción Priorizado (por impacto en conversión)

1. **[P0] Home (`HeroInnovation` + `HowItWorks`):** sumar mockup/screenshot del dashboard en el Hero y diagrama de 3 pasos. Recortar copy del Hero a 1 título + 1 línea.
2. **[P0] Pricing (`/pricing`):** reemplazar celdas con frases largas por tabla visual con checkmarks/barras y recortar `TRUST_ITEMS`.
3. **[P1] `/families` y `/schools`:** eliminar la redundancia de 5x disclaimers de demo (dejar 1 badge) y agregar visual del panel en el Hero.
4. **[P1] `/enterprise` (`VerticalLandingTemplate`):** agregar preview visual del reporte ESG / panel corporativo.
5. **[P2] `/about` y `/blog`:** convertir `/about` en timeline visual de <200 palabras y agregar covers SVG/imagen a las cards de `/blog`.
