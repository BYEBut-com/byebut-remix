# Requirements: Alineación de Documentación ByeBut

**Especificación de requisitos para la corrección de inconsistencias de mensajería y propósito en documentación pública y privada de ByeBut.**

---

## Introducción

### Problema

Auditoría de consistencia documentaria (2026-10-04) detectó **50 inconsistencias graves** en la presentación pública de ByeBut:

- **Documentación interna** (PRODUCT_VISION.md, product-truth.md): Correcta. Define ByeBut como plataforma multi-segmento (Empresas PRIMARY → Familias SECONDARY → Escuelas TERTIARY) con ESG como módulo add-on opcional.
- **Documentación pública** (README, landing pages, meta tags): Incorrecta. Presenta ByeBut principalmente como "control parental para familias" con énfasis en impacto ambiental/ESG como feature core.

**Impacto**:

- Inversores/clientes enterprise ven producto como "parental control" y no entienden propuesta de valor corporativa.
- Copy de landing no refleja multiusos ni segmentación.
- Meta tags y structured data (SEO) hacen que Google rankee ByeBut como "control parental", no como plataforma empresarial.
- Confusión sobre scope de ESG: MVP vs roadmap.

### Objetivo

Alinear **100% de documentación pública** con verdad interna (PRODUCT_VISION.md) sin cambiar código funcional.

**Resultado esperado**:

- README y meta tags: Multi-segmento explícito
- Landing principal: Neutral respecto a segmentos, bifurcación clara
- About page: Inclusiva de todos los segmentos
- ESG posicionado: "Diferenciador opcional" no "feature core"
- Documentación interna publicada: PRODUCT_VISION.md accesible como fuente de verdad

---

## Verdad de Referencia

Fuente: `docs/PRODUCT_VISION.md` (definición exhaustiva). Este spec amplía y operacionaliza esa verdad.

### Definición de ByeBut (Canonical)

**THE BYEBUT SYSTEM SHALL** ser presentado públicamente como:

> "Plataforma de bienestar digital y control de uso para familias, empresas y escuelas. Mide impacto ambiental como módulo opcional."

**Desglose**:

- **Propósito central**: Bienestar digital + control de uso (no "parental control" exclusivamente)
- **Segmentos**: 3 audiencias paralelas (no una jerarquía explícita en landing)
- **ESG**: Módulo add-on diferenciador (no feature principal del MVP)

### Segmentos (Definición)

| Segmento       | Prioridad GTM | Propuesta de Valor                                                             | Rol en MVP                     | Estado                             |
| -------------- | ------------- | ------------------------------------------------------------------------------ | ------------------------------ | ---------------------------------- |
| **Empresas**   | 🔴 PRIMARY    | Productividad corporativa, BYOD, reportes de bienestar digital                 | En desarrollo (Q4 2026 target) | Funcional parcial                  |
| **Familias**   | 🟠 SECONDARY  | Control parental, monitoreo de menores, bienestar digital familiar             | MVP actual (31/08/2026)        | ✅ LIVE                            |
| **Escuelas**   | 🟡 TERTIARY   | Gestión de aula, límites por estudiante, reports para docentes                 | En roadmap (2027)              | Visionario                         |
| **ESG/Carbon** | 🟢 ADD-ON     | Medición de impacto ambiental, reporting corporativo, diferenciador enterprise | Optional, no bloqueador de MVP | Desarrollo (tests en Rust sidecar) |

**KEY RULE**: En copy pública, mostrar 3 segmentos como opciones paralelas. NO mostrar explícitamente "Empresas es PRIMARY, Familias es SECONDARY" (eso es interno para priorización de roadmap, no debe comunicarse al usuario).

### ESG: Rol Exacto (Critical)

**ESG NO es**:

- ❌ Producto principal
- ❌ Startup de carbon credits
- ❌ Marketplace de compensación
- ❌ Feature obligatoria de MVP

**ESG SÍ es**:

- ✅ Módulo de cálculo de impacto ambiental
- ✅ Diferenciador competitivo para segmento enterprise
- ✅ Opcional, activable post-setup principal
- ✅ Reportable en dashboards corporativos (post-implementación Rust)

**Mensajería ESG**:

- En landing: "Opcional: mide impacto ambiental" (toggle, no prominente)
- En empresas landing: "Módulo de sostenibilidad corporativa disponible"
- En familias landing: "Aprende el impacto ambiental de tu uso" (gamification, no compliance)
- En meta tags: NO mencionar en headline, sí en descripción secundaria

### Storage Mode (No afecta mensajería pero aclarar en docs)

Storage mode (`local | cloud | hybrid`) es **configuración técnica**, no segmento de usuario. No debe confundirse con "LocalFirst Intelligence" o presentarse como alternativa a ESG.

---

## Glossary (Definiciones de Términos)

| Término                 | Definición                                                                                                                                 | Uso en Copy                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| **Segmento**            | Grupo de usuarios con propuesta de valor diferente (Empresas, Familias, Escuelas). NO es región geográfica ni storage mode.                | "ByeBut ofrece soluciones para familias, empresas y escuelas" |
| **Bienestar Digital**   | Equilibrio saludable con tecnología, límites de uso, monitoreo de hábitos. Term umbrella para Familias + Empresas + Escuelas.              | "Tu plataforma de bienestar digital"                          |
| **Control Parental**    | Feature específica de segmento Familias. NO term para product entero.                                                                      | "Control parental para familias" (solo en /families landing)  |
| **ESG / Carbon Module** | Opcional, post-MVP. Calcula impacto ambiental. NO es "LocalFirst Intelligence" ni "crypto envelope".                                       | "Mide impacto ambiental como módulo add-on"                   |
| **MVP**                 | Mínimo viable para 31/08/2026: Familias + registro + heartbeat + dashboard de padres. NO incluye ESG productivo ni empresas core features. | "MVP 31/08: Bienestar digital para familias"                  |
| **Roadmap**             | Empresas (Q4 2026), Escuelas (2027), ESG completo (Q4 2026+).                                                                              | "En desarrollo: soluciones para empresas y escuelas"          |
| **Device Agent**        | Python agent que corre en dispositivo del niño (familia) o device corporativo (empresa). Optional pero recomendado.                        | "Agent local de enforcement (opcional, recomendado)"          |
| **Cloud-First**         | Arquitectura: API centralizada + dashboards web + auth central. Device agents complementan, no reemplazan.                                 | "Plataforma cloud-first con agent local opcional"             |

---

## Mensajería por Contexto: Exactamente Qué Cambiar

### 1️⃣ README.md (CRITICAL)

**Ubicación**: `README.md` línea 1-5

**Estado Actual**:

```markdown
# ByeBut — Control Parental con Impacto ESG

**Plataforma de control parental que convierte tiempo de pantalla en impacto ambiental medible.**
```

**Cambio Requerido**:

```markdown
# ByeBut — Plataforma de Bienestar Digital y Control de Uso

**Solución integral de bienestar digital para familias, empresas y escuelas. Opcional: mide impacto ambiental.**
```

**Justificación**:

- Headline de producto correcto: "bienestar digital" + "control de uso" (no "parental" exclusive)
- Segmentos explícitos: 3 audiencias
- ESG posicionado: "Opcional"
- Tone: Professional + inclusivo

**Adicional README**:

- Sección 4.1 (después de Quick Start): Agregar tabla "¿Cuál es mi segmento?"
  ```markdown
  ## 🎯 ¿Para Quién Es ByeBut?

  | Perfil      | Use Case                                                     | Link                      |
  | ----------- | ------------------------------------------------------------ | ------------------------- |
  | **Familia** | Controlar dispositivos de menores, mejorar bienestar digital | [Saber más →](/families)  |
  | **Empresa** | Productividad corporativa, BYOD, bienestar de equipos        | [Saber más →](/companies) |
  | **Escuela** | Gestión de aula, límites por estudiante                      | [Saber más →](/schools)   |
  ```
- Sección "Features (MVP para 31/08/2026)": Cambiar "Cálculo de CO2 real (Rust sidecar)" de "🚧 En desarrollo" a "❌ Fuera de scope (roadmap Q4)" con nota "ESG es módulo add-on post-MVP"

---

### 2️⃣ landing-next/src/app/layout.tsx (CRITICAL)

**Ubicación**: Meta tags, línea 22-24 y 73

**Estado Actual**:

```typescript
title: 'ByeBut - Bienestar Digital Inteligente con Huella de Carbono Medible',
description: 'Control parental inteligente que reduce tiempo de pantalla, mejora bienestar familiar y mide impacto ambiental en tiempo real. Prueba gratis 7 días.',
keywords: "control parental, bienestar digital, productividad empresarial, escuelas digitales"
```

**Cambio Requerido**:

```typescript
title: 'ByeBut - Control de Uso y Bienestar Digital',
description: 'Gestiona dispositivos, límites de uso y bienestar digital en familias, empresas y escuelas. Opcional: mide impacto ambiental. Prueba gratis 7 días.',
keywords: "bienestar digital, control de uso, familias, empresas, escuelas, parental control"
```

**Justificación**:

- Title: Genérico, multi-segmento. NO carbon en headline.
- Description: Segmentos explícitos, ESG como "Opcional"
- Keywords: Mantiene "parental control" pero no como PRIMARY, agregadas "empresas", "escuelas"
- SEO: Esto hace que Google rankee ByeBut más ampliamente (no solo familias)

**Verificación**:

- Meta description <160 caracteres para que no corte en SERP ✅
- Title <60 caracteres ✅

---

### 3️⃣ landing-next/src/app/page.tsx (CRITICAL)

**Ubicación**: Componente landing principal, línea 1-100

**Estado Actual**:

```typescript
export const metadata = { ... }
const HomePage = () => {
  return <PageSegmentProvider segment="families"> // Hardcoded
    <HeroPremium />
    <SmartQuiz />
    <EsgCalculatorSection /> // Sección prominente #3
    <ImpactCounter />
    <BenefitsPremium />
    ...
```

**Cambio Requerido**:

```typescript
export const metadata = { ... } // Ver sección 2️⃣ layout.tsx

const HomePage = () => {
  // SIN hardcoded segment. Neutral.
  return <>
    <HeroPremium /> // Hero NEUTRAL (sin segment-specific)
    <SmartQuiz segment-dependent /> // BIFURCACIÓN: selecciona familia/empresa/escuela
    {/* Mostrar flujo según segment seleccionado en quiz */}
    <BenefitsPremium segment={selectedSegment} />
    <EsgSection /> // Sección "diferenciador" DESPUÉS de benefits, con toggle ON/OFF
    ...
```

**Detalles Narrativos**:

a) **HeroPremium** debe ser neutral:

- Cambiar de: "ByeBut reduce el tiempo de pantalla automáticamente..."
- A: "ByeBut te ayuda a gestionar el bienestar digital en tu contexto (familia, empresa, escuela)"
- Agregar CTA visual: "¿Eres una familia, empresa, o escuela? Selecciona tu opción →"

b) **SmartQuiz** (NEW o existente) debe bifurcar:

```
Pregunta 1: "¿Cuál es tu contexto?"
Opciones: Familia | Empresa | Escuela

Basado en respuesta:
- Si Familia → show FamiliesLandingHero + benefits familia + ESG como bonus
- Si Empresa → show EnterpriseLandingHero + benefits empresa + ESG como core differentiator
- Si Escuela → show SchoolsLandingHero + benefits escuela + ESG opcional
```

c) **EsgSection** debe ser "toggle":

```markdown
## Opcional: Mide Impacto Ambiental

[Toggle: Enable/Disable ESG Module]

Si ENABLED:

- Texto: "Como diferenciador empresarial o bonus familiar, ByeBut calcula tu huella digital y mide impacto ambiental..."
- Graphics: CO2 saved, kWh avoided

Si DISABLED:

- Sección colapsada o no renderizada
```

d) **Secciones a REMOVER o REORDER**:

- NO aparezca `<EsgCalculatorSection />` como sección #3
- ESG debe estar post-benefits principales (sección #5+) y con toggle

**Criterio de Aceptación**:

- Landing página NO debe asumir segment a priori
- Usuario DEBE poder auto-segmentarse
- ESG debe ser "diferenciador", no "flow principal"

---

### 4️⃣ landing-next/src/lib/structured-data.tsx (CRITICAL)

**Ubicación**: Schema.org data, línea 73-76

**Estado Actual**:

```typescript
description: 'Transforma tus hábitos digitales - Control parental inteligente para familias.',
```

**Cambio Requerido**:

```typescript
description: 'Plataforma de bienestar digital y control de uso para familias, empresas y escuelas. Medición de impacto ambiental como módulo opcional.',
```

**Justificación**:

- Structured data afecta cómo Google presenta ByeBut en resultados
- "families" es demasiado narrow para una plataforma multi-segmento
- Esto impacta rich snippets y entity recognition en búsquedas

**Verificación**:

- Testear con Google's Structured Data Testing Tool
- Verificar que schema.org accepts description

---

### 5️⃣ landing-next/src/app/about/page.tsx (CRITICAL)

**Ubicación**: Hero y narrative sections, línea 15-50

**Estado Actual**:

```markdown
ByeBut nació de una necesidad real: ayudar a las familias argentinas a crear relaciones más saludables con la tecnología.

Nuestra Misión: Empoderar a las familias...
```

**Cambio Requerido**:

```markdown
ByeBut comenzó como una solución para familias argentinas y evolucionó a una plataforma integral que sirve a familias, empresas y escuelas en su viaje hacia el bienestar digital.

Nuestra Misión: Empoderar a familias, organizaciones y educadores a crear relaciones digitales saludables...
```

**Cambios Específicos en About**:

a) **Story Section**:

```markdown
## Nuestra Historia

### Capítulo 1: Las Familias (2025)

ByeBut comenzó cuando vimos a familias argentinas luchando por limitar tiempo de pantalla...

### Capítulo 2: Las Empresas (2026)

Nos dimos cuenta de que el bienestar digital es un problema corporativo...

### Capítulo 3: Las Escuelas (En Desarrollo)

Ahora estamos trabajando para...

### Capítulo 4: Impacto Ambiental (En Roadmap)

Como diferenciador...
```

b) **Mission/Vision**:

```markdown
**Misión**: Empoderar a familias, empresas y escuelas a crear relaciones digitales saludables mediante control inteligente y bienestar medido.

**Visión**: Mundo donde el bienestar digital es prioritario y el impacto ambiental de nuestros hábitos digitales es visible.
```

c) **Values**: Agregar ejemplos multi-segmento:

- "Transparencia" → ejemplo familia + ejemplo empresa
- "Impacto" → sin mencionar "impacto ambiental" como único (bienestar digital es el impacto)

---

### 6️⃣ byebut-pwa/app/page.tsx y layout.tsx (HIGH)

**Ubicación**: PWA metadata y home, línea 6-12

**Estado Actual**:

```typescript
title: 'ByeBut - Parent Dashboard',
description: 'Control parental para familias',
<p className="mt-2 text-lg text-gray-600">Control parental para familias</p>
```

**Cambio Requerido**:

```typescript
title: 'ByeBut - Control Dashboard',
description: 'Gestiona dispositivos, límites de uso y bienestar digital',
<p className="mt-2 text-lg text-gray-600">Tu plataforma de control y bienestar digital</p>
```

**Justificación**:

- "Parent Dashboard" vs "Control Dashboard": Más genérico, permite empresas/escuelas
- Description: Neutral, multi-use
- Si PWA tiene rutas por segmento, contextualizar per segment (not applicable now)

---

### 7️⃣ AGENTS.md (HIGH)

**Ubicación**: Sección 1 "Propósito", línea 89

**Estado Actual**:

```markdown
Implementás código de producción en un monorepo fullstack (Next.js + Express + Rust + Python) que construye un sistema de control parental y bienestar digital.
```

**Cambio Requerido**:

```markdown
Implementás código de producción en un monorepo fullstack (Next.js + Express + Rust + Python) que construye una plataforma de bienestar digital y control de uso para familias, empresas y escuelas, con módulo opcional de medición de impacto ambiental ESG.
```

**Justificación**:

- AGENTS.md es fuente de verdad técnica para agentes
- Debe reflejar multiusos y claridad sobre ESG
- Esto evita que futuros agentes asuman "solo control parental"

---

### 8️⃣ server/README.md (HIGH)

**Ubicación**: Intro y API section

**Estado Actual**:

```markdown
Express backend para ByeBut — control parental...
```

**Cambio Requerido**:

```markdown
Express backend para ByeBut — plataforma de bienestar digital y control de uso. Soporta segmentos familias, empresas, y escuelas con opcional módulo ESG.
```

---

### 9️⃣ .github/copilot-instructions.md (HIGH)

**Ubicación**: Product description section

**Cambio Requerido**:

- Actualizar de "control parental para familias" a multi-segmento
- Referencia a PRODUCT_VISION.md como source of truth

---

### 🔟 landing-next/src/components/sections/EcosystemShowcase.tsx (MEDIUM)

**Ubicación**: PRODUCT_CATEGORIES, línea 32-51

**Estado Actual**:

```typescript
const PRODUCT_CATEGORIES = ['Bienestar Digital', 'Sostenibilidad', 'Impacto Medible'];
```

**Cambio Requerido**:

```typescript
const PRODUCT_CATEGORIES = ['Para Familias', 'Para Empresas', 'Para Escuelas', 'Diferenciadores'];
```

**Detalles**:

- Reorder products under categories (Familias, Empresas, Escuelas)
- Move ESG under "Diferenciadores" como opción checkbox

---

### 1️⃣1️⃣ landing-next/src/app/(auth)/register/page.tsx (MEDIUM — Verificar, probablemente OK)

**Estado Actual**: Account types están correctos (familia, empresa, escuela)

**Cambio Requerido**: NINGUNO, ya está bien. Mantener tal cual.

---

### 1️⃣2️⃣ landing-next/src/contexts/context-theme.tsx (MEDIUM — Verificar, probablemente OK)

**Estado Actual**: Context types correctos (corporate, school, family, other)

**Cambio Requerido**: NINGUNO, código correcto. Usar en landing principal (ver paso 3️⃣).

---

### 1️⃣3️⃣ /resources, /blog, /community Pages (LOW)

**Ubicación**: landing-next/src/app/resources/page.tsx, /blog/page.tsx, /community/page.tsx

**Estado Actual**:

- Todas hardcoded para Familias
- Metadata: "Comunidad de Padres", "Recursos para Familias", "Blog para Familias"

**Cambio Requerido**:

- Crear /resources/index.tsx, /blog/index.tsx, /community/index.tsx como landing neutral
- Bifurcación: "Selecciona tu categoría: Familia | Empresa | Escuela"
- Luego rutas específicas: /resources/families, /resources/enterprise, /resources/schools

**Implementación**:

```typescript
// /resources/page.tsx (NUEVO)
export default function ResourcesIndex() {
  return (
    <>
      <h1>Recursos para tu contexto</h1>
      <div className="grid">
        <Link href="/resources/families">📚 Para Familias</Link>
        <Link href="/resources/enterprise">🏢 Para Empresas</Link>
        <Link href="/resources/schools">🎓 Para Escuelas</Link>
      </div>
    </>
  );
}

// /resources/families/page.tsx (RENOMBRADO desde /resources/page.tsx)
// /resources/enterprise/page.tsx (NEW)
// /resources/schools/page.tsx (NEW)
```

**Criterio**: No es blocking. Puede ser "LOW priority" si las rutas genéricas no existían antes.

---

## Scope Completo: Lista de Archivos

### 🔴 CRITICAL (5 archivos, ~25 cambios)

| #   | Archivo                                    | Línea(s)     | Cambio                                                | Prioridad |
| --- | ------------------------------------------ | ------------ | ----------------------------------------------------- | --------- |
| 1   | `README.md`                                | 1-5, 192-196 | Headline + segmentación + ESG scope                   | BLOCKER   |
| 2   | `landing-next/src/app/layout.tsx`          | 22-24, 73    | Meta tags, title, description, keywords               | BLOCKER   |
| 3   | `landing-next/src/app/page.tsx`            | 1-100        | Remove hardcoded segment, bifurcate landing, move ESG | BLOCKER   |
| 4   | `landing-next/src/lib/structured-data.tsx` | 73-76        | Schema.org description                                | BLOCKER   |
| 5   | `landing-next/src/app/about/page.tsx`      | 15-50+       | Story rewrite, mission/vision multi-segment           | BLOCKER   |

### 🟠 HIGH (4 archivos, ~12 cambios)

| #   | Archivo                                  | Línea(s)        | Cambio               | Prioridad |
| --- | ---------------------------------------- | --------------- | -------------------- | --------- |
| 6   | `byebut-pwa/app/page.tsx` + `layout.tsx` | 6-12            | Metadata + home copy | HIGH      |
| 7   | `AGENTS.md`                              | 89              | Purpose statement    | HIGH      |
| 8   | `server/README.md`                       | 1-5             | Intro copy           | HIGH      |
| 9   | `.github/copilot-instructions.md`        | Product section | Product description  | HIGH      |

### 🟡 MEDIUM (7 archivos, ~15 cambios)

| #   | Archivo                                                      | Línea(s)              | Cambio                                                        | Prioridad |
| --- | ------------------------------------------------------------ | --------------------- | ------------------------------------------------------------- | --------- |
| 10  | `landing-next/src/components/sections/EcosystemShowcase.tsx` | 32-51                 | Categories reorg (Familias/Empresas/Escuelas/Diferenciadores) | MEDIUM    |
| 11  | `landing-next/src/components/sections/HeroPremium.tsx`       | Hero copy             | Make neutral + add CTA for segment selection                  | MEDIUM    |
| 12  | `landing-next/src/components/sections/BenefitsPremium.tsx`   | Conditional rendering | Show benefits per segment                                     | MEDIUM    |
| 13  | `landing-next/src/app/companies/page.tsx`                    | (Verify)              | Ensure enterprise messaging consistent                        | MEDIUM    |
| 14  | `landing-next/src/app/schools/page.tsx`                      | (Verify)              | Ensure schools messaging consistent                           | MEDIUM    |
| 15  | `landing-next/src/app/contact/page.tsx`                      | (Verify)              | Ensure segment selection logic correct                        | MEDIUM    |
| 16  | `docs/SOURCE_OF_TRUTH.md`                                    | ESG section           | Update ESG status (ROADMAP, not MVP)                          | MEDIUM    |

### 🟢 LOW (4+ archivos, ~8 cambios)

| #   | Archivo                                   | Línea(s) | Cambio                               | Prioridad |
| --- | ----------------------------------------- | -------- | ------------------------------------ | --------- |
| 17  | `landing-next/src/app/resources/page.tsx` | ALL      | Create neutral index + bifurcate     | LOW       |
| 18  | `landing-next/src/app/blog/page.tsx`      | ALL      | Create neutral index + bifurcate     | LOW       |
| 19  | `landing-next/src/app/community/page.tsx` | ALL      | Create neutral index + bifurcate     | LOW       |
| 20  | `docs/_archive/`                          | Various  | Archive outdated docs (not creation) | LOW       |

**Total**: 20 archivos, ~60 cambios (muchos son copy, no code)

---

## Reglas de Consistencia (Para Evitar Futuros Drifts)

### Regla 1: PRODUCT_VISION.md como Fuente de Verdad Pública

**CRITICAL RULE**:

- `docs/PRODUCT_VISION.md` MUST ser documento público (linkear desde README)
- Cualquier cambio de propósito, segmentación, o ESG scope MUST actualizar PRODUCT_VISION primero
- Todos los copy/marketing MUST derivarse de PRODUCT_VISION.md

**Implementación**:

```markdown
# README.md

## Propósito

Para detalles exhaustivos sobre segmentos, arquitectura, y roadmap, ver [PRODUCT_VISION.md](docs/PRODUCT_VISION.md).
```

### Regla 2: Copy Primaria = Segmento-Neutral

**Copy pública primary** (README headline, meta tags, About hero) MUST ser:

- ✅ Neutral respecto a segmento
- ✅ Mencionar los 3 segmentos (Familias, Empresas, Escuelas)
- ✅ Posicionar ESG como "optional"

**Copy secundaria** (per-segment landing) MUST ser:

- ✅ Específica al segmento (Familias → "control parental", Empresas → "productividad")
- ✅ Consistente con PRODUCT_VISION.md

### Regla 3: ESG Messaging Rules

**RULE**: ESG MUST NEVER ser presentado como:

- ❌ Main reason to use ByeBut
- ❌ Core feature del MVP
- ❌ Marketplace o carbon credit system

**ESG MUST ser**:

- ✅ "Optional module" o "diferenciador"
- ✅ "Add-on available for enterprise"
- ✅ In landing: toggle/checkbox, not auto-expanded

### Regla 4: Audit Mensual

**Process**: Ejecutar `scripts/audit-consistency.sh` (crear si no existe)

```bash
# Buscar palabritas peligrosas en docs públicas
grep -r "control parental" landing-next/src --include="*.tsx" --include="*.md" | grep -v "/families/" # ALERT si hay matches fuera de /families/

grep -r "carbon startup" . --include="*.tsx" --include="*.md" # ALERT si existe

grep -r "ESG" README.md docs/PRODUCT_VISION.md | wc -l # Track mentions
```

**Cadence**: Monthly (or before each release)

### Regla 5: Checklist de Copy Update

Todo cambio de copy pública MUST:

1. ✅ Actualizar PRODUCT_VISION.md primero (si es cambio de propósito/scope)
2. ✅ Actualizar README headline/description
3. ✅ Actualizar meta tags (layout.tsx)
4. ✅ Actualizar About page (si cambia mission/vision)
5. ✅ Actualizar AGENTS.md (si cambia propósito técnico)
6. ✅ Verificar que todos los cambios son CONSISTENTES
7. ✅ Ejecutar audit script antes de commit
8. ✅ Changelog entry: "docs: align messaging to PRODUCT_VISION.md"

---

## Acceptance Criteria (Cómo Verificar Completitud)

### AC-1: README Alineado ✓

**WHEN** developer actualiza README  
**THEN** README headline + description deben:

- [ ] Mencionar "bienestar digital" (no solo "control parental")
- [ ] Incluir los 3 segmentos (familias, empresas, escuelas)
- [ ] Posicionar ESG como "opcional"
- [ ] No mencionar "control parental" en headline
- [ ] Inclur link a PRODUCT_VISION.md

**Verification**:

```bash
grep "Plataforma de bienestar digital" README.md # MUST match
grep -c "familia\|empresa\|escuela" README.md # MUST be ≥ 2
grep "ESG\|carbon\|ambiental" README.md | grep -i "optional\|add-on\|roadmap" # MUST indicate optional
```

---

### AC-2: Meta Tags Consistentes ✓

**WHEN** developer actualiza `landing-next/src/app/layout.tsx`  
**THEN** meta tags deben:

- [ ] Title: "ByeBut - Control de Uso y Bienestar Digital" (o variante neutral)
- [ ] Description: <160 caracteres, multi-segmento
- [ ] Keywords: Incluir "familias", "empresas", "escuelas", "bienestar digital"
- [ ] NO mencionar "carbon" en title
- [ ] Description menciona ESG como "opcional"

**Verification** (Chrome DevTools):

```html
<title>ByeBut - Control de Uso y Bienestar Digital</title> ✓
<meta name="description" content="...familia...empresa...escuela..." /> ✓
<meta name="keywords" content="...bienestar digital..." /> ✓
```

---

### AC-3: Landing Neutral ✓

**WHEN** developer actualiza `landing-next/src/app/page.tsx`  
**THEN**:

- [ ] NO hardcoded `segment="families"` en PageSegmentProvider
- [ ] HeroPremium MUST ser neutral (sin "familias" specific text)
- [ ] SmartQuiz o similar MUST permitir usuario bifurcarse entre Familias/Empresas/Escuelas
- [ ] ESG section MUST estar AFTER BenefitsPremium (no en posición #3)
- [ ] ESG section MUST ser collapsible/toggle ON/OFF
- [ ] Cuando ESG está OFF, NO renderizar carbon copy

**Verification** (E2E test):

```javascript
// Visit landing
// SmartQuiz debe aparecer
cy.get('[data-testid="segment-selector"]').should('exist');
// Seleccionar "Empresa"
cy.get('[data-testid="segment-enterprise"]').click();
// ESG section debe aparecer después de benefits
cy.get('[data-testid="esg-section"]')
  .parent()
  .should('come-after', cy.get('[data-testid="benefits-section"]'));
```

---

### AC-4: About Page Inclusiva ✓

**WHEN** developer actualiza `landing-next/src/app/about/page.tsx`  
**THEN**:

- [ ] Historia menciona evolución a multi-segmento
- [ ] Misión MUST incluir "familias, organizaciones, y escuelas" (o equivalente)
- [ ] NO "Empower families" únicamente
- [ ] Valores mencionar ejemplos de múltiples segmentos

**Verification**:

```bash
grep -i "familia\|empresa\|escuela" landing-next/src/app/about/page.tsx | wc -l # MUST be ≥ 5
grep "Misión:" landing-next/src/app/about/page.tsx | grep -i "familia.*empresa\|empresa.*familia\|escuela" # MUST match
```

---

### AC-5: Todos los 50 Hallazgos Resueltos o Documentados ✓

**WHEN** tarea completada  
**THEN** de los 50 hallazgos de auditoría:

- [ ] 45+ resueltos (cambios en archivos)
- [ ] 5 máximo documentados como "NO CHANGE NEEDED" o "ROADMAP FUTURE"
- [ ] Cada hallazgo MUST tener entrada en .harness/trace/decisions/ o similar

**Verification**:

```bash
# Contar cambios realizados vs hallazgos
ls .harness/trace/decisions/doc-alignment-* | wc -l # MUST be ≈ 50
```

---

### AC-6: ESG Posicionado Correcto ✓

**WHEN** developer completa ESG section de landing  
**THEN**:

- [ ] ESG headline NO menciona "producto principal"
- [ ] ESG footer menciona "módulo add-on" o "diferenciador"
- [ ] ESG toggle existe en página
- [ ] README "Out of scope" menciona "ESG roadmap Q4 2026"
- [ ] NO promesas de carbon credits

**Verification**:

```bash
grep -i "carbon credit\|carbon marketplace" landing-next/ -r # MUST be 0 matches
grep -i "modulo add-on\|diferenciador\|optional" landing-next/src/components/sections/EsgSection.tsx # MUST exist
```

---

### AC-7: Backward Compatibility ✓

**WHEN** cambios completados  
**THEN**:

- [ ] NO broken links (especialmente a /families, /companies, /schools)
- [ ] NO cambios en rutas existentes
- [ ] NO cambios en API contracts
- [ ] Todos los tests PASSING

**Verification**:

```bash
npm run build # MUST pass
npm run test # MUST pass
npm run lint # MUST pass
```

---

### AC-8: PRODUCT_VISION.md Publicado ✓

**WHEN** tarea completada  
**THEN**:

- [ ] `docs/PRODUCT_VISION.md` existe y es readable
- [ ] README.md linker a él
- [ ] AGENTS.md referencias a él como source of truth
- [ ] Documento está en Git (no archived)

---

## Non-Goals (What NOT to Do)

❌ **NO cambiar código funcional**

- No refactor de componentes React
- No cambio de imports o estructura
- No "mejorar" código, solo copy

❌ **NO crear nuevas rutas o features**

- No `/esg-calculator` nueva
- No nueva sección de dashboard
- No integración de carbon credits

❌ **NO refactorizar landing architecture**

- No rewrite de SmartQuiz (si existe)
- No nueva estructura de componentes
- No cambio de provider structure

❌ **NO tocar código-específico landing segment** (/families, /companies, /schools)

- Esos están correctos según auditoría
- Foco es en landing PRINCIPAL (/page.tsx)

❌ **NO cambiar pricing o plan structure**

- Pricing es business decision
- Mantener plan names igual

❌ **NO crear nuevos documentos (excepto DECISIONS)**

- No agregar "MESSAGING_GUIDE.md" nuevo (ya existe PRODUCT_VISION.md)
- Excepción: `.harness/trace/decisions/doc-alignment-*.md` para documentar cambios

❌ **NO archive de documentos activos**

- `docs/PRODUCT_VISION.md` se mantiene vivo
- `product-truth.md` se mantiene vivo
- Solo archivan si explícitamente fuera de scope

---

## Glossary Expandido (Términos Clave)

| Término                                     | Definición                                                                                                                                              | Sinónimos                                               | Context                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------- |
| **Bienestar Digital**                       | Estado de equilibrio saludable con tecnología, incluyendo límites de uso, monitoreo de hábitos, y reducción de riesgos.                                 | Digital wellness, healthy tech habits                   | Copy umbrella para todos los segmentos                                     |
| **Control Parental**                        | Feature específica para padres: límites de tiempo, bloqueo de contenido, monitoreo de menores.                                                          | Parental control, kid protection                        | SOLO en /families landing copy                                             |
| **Segmento**                                | Grupo de usuarios con propuesta de valor diferente. En ByeBut: Familias, Empresas, Escuelas.                                                            | Audience, customer type, vertical                       | Never use "segment" en copy pública, usar "para familias", "para empresas" |
| **ESG / Carbon Module**                     | Módulo opcional que mide impacto ambiental: CO2 ahorrado, kWh avoided, energía economizada. NO es marketplace de credits.                               | Carbon calculator, ESG tracker, sustainability module   | Always: "optional", "add-on", "módulo", NOT "carbon credit system"         |
| **MVP (2026)**                              | Funcionalidad mínima viable para 31/08/2026: Registro dispositivos, heartbeat, dashboard familias. NO incluye ESG productivo ni empresas core features. | Minimum viable product                                  | Use in README "Out of Scope" section                                       |
| **Roadmap**                                 | Planeado post-MVP: Q4 2026 (Empresas core + ESG beta), 2027 (Escuelas), 2027+ (ESG completo).                                                           | Future plans, 2026-2027 releases                        | Use to position features: "En roadmap"                                     |
| **LocalFirst Intelligence**                 | Rust sidecar con capacidades locales: Local AI NLP, crypto envelope, rule engine, CO2 tracker, security sentry. NOT related to Storage Mode.            | Local processing, edge intelligence, offline capability | Internal term, avoid in marketing copy                                     |
| **Device Agent**                            | Python process que corre en dispositivo del niño (familias) o endpoint corporativo (empresas). Ejecuta hearbeat, enforcement, local telemetría.         | Agent, local agent, device daemon                       | Technical term, use in /docs not in marketing copy                         |
| **Cloud-First Architecture**                | Infraestructura: API central, dashboards web, auth centralizado. Device agents son complementarios, no reemplazo.                                       | Hybrid cloud, centralized + local                       | Use in product docs, not in marketing                                      |
| **Primary / Secondary / Tertiary Segmento** | Jerarquía interna de prioridad GTM: Empresas PRIMARY, Familias SECONDARY, Escuelas TERTIARY.                                                            | Prioritization                                          | INTERNAL ONLY. Never expose to customers.                                  |
| **Meta Tags**                               | HTML metadata: title, description, keywords. Afecta SEO, SERP preview, social sharing.                                                                  | SEO metadata, structured data                           | Critical for consistency audit                                             |
| **Structured Data**                         | Schema.org JSON-LD. Afecta cómo Google entiende el sitio. Permite rich snippets.                                                                        | JSON-LD, semantic markup                                | Critical for SEO alignment                                                 |

---

## Implementation Notes (Para Developer)

### Orden Recomendado de Ejecución

1. **FIRST**: Actualizar `docs/PRODUCT_VISION.md` (si falta aclaración)
2. **SECOND**: README.md (headline, purpose, link to PRODUCT_VISION)
3. **THIRD**: Meta tags (layout.tsx, structured-data.tsx)
4. **FOURTH**: Landing principal (page.tsx) — más complejo, puede dejarse para último
5. **FIFTH**: About page, AGENTS.md, server/README
6. **SIXTH**: PWA, componentes MEDIUM
7. **LAST**: Low-priority routes (/resources, /blog, /community)

### Testing Strategy

- **Unit**: Meta tags rendering correcto
- **E2E**: Landing bifurcation (selector de segmento funciona)
- **Manual**: Audit script ejecuta sin warnings
- **SEO**: Google Search Console preview de meta tags

### Rollback Strategy

Todos los cambios son copy/markdown. Si algo falla:

```bash
git revert <commit-hash>
```

No hay riesgo de data loss o regression funcional.

---

_Spec completa y exhaustiva para alineación de documentación ByeBut. Fuente de verdad: PRODUCT_VISION.md + auditoría 2026-10-04._
