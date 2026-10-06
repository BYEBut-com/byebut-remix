# Tasks: Alineación de Documentación ByeBut

**Especificación Ejecutable — 25 tasks, 3-4 horas, TypeScript+Markdown**

_Operacionalización del spec de alineación de documentación (requirements.md). Cada task es atómica, verificable, con AC claras y validation commands._

---

## FASE 1: CRITICAL (5 tasks, ~2 horas)

### Task 1.1: Update README.md headline, description, and segmentation table

**Phase**: CRITICAL  
**Priority**: BLOCKER  
**Dependencies**: None  
**Estimated Time**: 20 min  
**Requirements**: 1.0, 2.1 (README section)

**Description**:
Replace README.md headline from "Control Parental con Impacto ESG" to "Plataforma de Bienestar Digital y Control de Uso". Update description to multi-segment. Add segmentation table after Quick Start.

**Changes**:

1. Line 1-5: Replace headline and description
2. Line 192-196 (Features section): Mark ESG as "❌ Fuera de scope (roadmap Q4 2026)"
3. After Quick Start section: Insert "¿Cuál es mi segmento?" table

**OLD**:

```markdown
# ByeBut — Control Parental con Impacto ESG

**Plataforma de control parental que convierte tiempo de pantalla en impacto ambiental medible.**
```

**NEW**:

```markdown
# ByeBut — Plataforma de Bienestar Digital y Control de Uso

**Solución integral de bienestar digital para familias, empresas y escuelas. Opcional: mide impacto ambiental.**
```

**Segmentation table to add** (after Quick Start):

```markdown
## 🎯 ¿Cuál es mi segmento?

| Perfil      | Use Case                                                     | Link                         |
| ----------- | ------------------------------------------------------------ | ---------------------------- |
| **Familia** | Controlar dispositivos de menores, mejorar bienestar digital | [Saber más →](/families)     |
| **Empresa** | Productividad corporativa, BYOD, bienestar de equipos        | [/companies - En desarrollo] |
| **Escuela** | Gestión de aula, límites por estudiante                      | [/schools - Roadmap 2027]    |
```

**Features section update**:

```markdown
- ❌ Cálculo de CO2 real — Fuera de scope MVP. ESG es módulo add-on post-MVP (roadmap Q4 2026)
```

**Acceptance Criteria**:

- [~] Line 1 headline updated to "Plataforma de Bienestar Digital y Control de Uso"
- [~] Line 2 description includes "familias, empresas y escuelas"
- [~] Description says "Opcional: mide impacto ambiental"
- [~] Segmentation table present after Quick Start
- [~] ESG marked as "Fuera de scope (roadmap Q4 2026)" in Features
- [~] All links in table are valid (no 404s)
- [~] No broken links in README
- [~] grep finds "bienestar digital" in line 1
- [~] grep finds all 3 segments (familia|empresa|escuela)

**Validation Command**:

```bash
# Line 1 check
head -1 README.md | grep "Plataforma de Bienestar Digital"

# Description check
sed -n '2p' README.md | grep -E "familia|empresa|escuela" | wc -l # Should be ≥ 2

# Segmentation table check
grep -A 5 "¿Cuál es mi segmento?" README.md

# ESG roadmap check
grep -i "fuera de scope\|roadmap Q4" README.md | grep -i esg

# Link check
grep "\[Saber más\]" README.md | wc -l # Should be 3
```

**Verification (Manual)**:

- Open README.md in browser/editor
- Verify headline is neutral (multi-segment)
- Verify table appears after Quick Start
- Verify no TODOs or incomplete copy

---

### Task 1.2: Update meta tags in landing-next/src/app/layout.tsx

**Phase**: CRITICAL  
**Priority**: BLOCKER  
**Dependencies**: None  
**Estimated Time**: 15 min  
**Requirements**: 2.2 (Meta tags section)

**Description**:
Update HTML meta tags in layout.tsx to reflect multi-segment positioning and ESG as optional. Changes affect SEO, SERP preview, and social sharing.

**File**: `landing-next/src/app/layout.tsx`

**Changes**:

- Line 22: OLD title → NEW title
- Line 23: OLD description → NEW description (keep <160 chars for SERP)
- Line 24: OLD keywords → NEW keywords

**OLD**:

```typescript
title: 'ByeBut - Bienestar Digital Inteligente con Huella de Carbono Medible',
description: 'Control parental inteligente que reduce tiempo de pantalla, mejora bienestar familiar y mide impacto ambiental en tiempo real. Prueba gratis 7 días.',
keywords: "control parental, bienestar digital, productividad empresarial, escuelas digitales"
```

**NEW**:

```typescript
title: 'ByeBut - Control de Uso y Bienestar Digital',
description: 'Gestiona dispositivos, límites de uso y bienestar digital en familias, empresas y escuelas. Opcional: mide impacto ambiental. Prueba gratis 7 días.',
keywords: "bienestar digital, control de uso, familias, empresas, escuelas, parental control"
```

**Acceptance Criteria**:

- [~] Title is <60 chars
- [~] Description is <160 chars (SERP will not truncate)
- [~] Description includes all 3 segments
- [~] ESG described as "Opcional"
- [~] Keywords include: bienestar digital, control de uso, familias, empresas, escuelas
- [~] No "carbon" in title
- [~] No broken TypeScript syntax
- [~] File builds without errors (`npm run type-check` passes)

**Validation Command**:

```bash
cd landing-next
npm run type-check

# Char count checks
grep "title:" src/app/layout.tsx | grep -o "'[^']*'" | wc -c # Should be <60

grep "description:" src/app/layout.tsx | grep -o "'[^']*'" | wc -c # Should be <160

# Content checks
grep "description:" src/app/layout.tsx | grep -E "familia|empresa|escuela" | wc -l # Should be ≥ 2

grep "keywords:" src/app/layout.tsx | grep "bienestar digital"

# No carbon headline
grep "title:" src/app/layout.tsx | grep -i carbon # Should return empty
```

**Verification (Manual)**:

- DevTools → Elements → Head
- Copy title and description
- Verify they match expected values
- Character counts correct for SERP

---

### Task 1.3: Update schema.org structured data in landing-next/src/lib/structured-data.tsx

**Phase**: CRITICAL  
**Priority**: BLOCKER  
**Dependencies**: Task 1.2 (uses same messaging)  
**Estimated Time**: 15 min  
**Requirements**: 2.4 (Structured data section)

**Description**:
Update JSON-LD schema.org structured data to reflect multi-segment nature. Affects Google entity recognition, rich snippets, and knowledge graph.

**File**: `landing-next/src/lib/structured-data.tsx`

**Changes**:

- Line ~76: Update description in Organization schema

**OLD**:

```typescript
description: 'Transforma tus hábitos digitales - Control parental inteligente para familias.',
```

**NEW**:

```typescript
description: 'Plataforma de bienestar digital y control de uso para familias, empresas y escuelas. Medición de impacto ambiental como módulo opcional.',
```

**Acceptance Criteria**:

- [~] Description updated in Organization schema
- [~] Includes all 3 segments
- [~] ESG described as "módulo opcional"
- [~] Valid JSON-LD syntax
- [~] File builds without errors

**Validation Command**:

```bash
cd landing-next

# Syntax check
npm run type-check

# Content check
grep "description:" src/lib/structured-data.tsx | grep -E "familia|empresa|escuela" | wc -l # Should be ≥ 2

# Schema validation (if tool available)
# Can test with: https://search.google.com/structured-data/testing-tool
```

**Verification (Manual)**:

- Open src/lib/structured-data.tsx
- Verify JSON syntax valid
- Copy JSON block to Google Structured Data Testing Tool
- Verify it parses without errors
- Verify description is multi-segment

---

### Task 1.4: Redesign landing page (landing-next/src/app/page.tsx) — bifurcation and ESG repositioning

**Phase**: CRITICAL  
**Priority**: BLOCKER  
**Dependencies**: Task 1.1, 1.2, 1.3  
**Estimated Time**: 45 min  
**Requirements**: 2.3 (Landing page section)

**Description**:
Remove hardcoded segment from landing. Implement neutral hero + segment bifurcation (SmartQuiz or selector). Reposition ESG section after benefits (not #3). Make ESG collapsible/toggle.

**File**: `landing-next/src/app/page.tsx`

**Current Issues**:

- Line ~10: `<PageSegmentProvider segment="families">` — hardcoded
- ESG section too prominent (position #3 in flow)
- Hero assumes families context
- No bifurcation logic

**Changes Required**:

**1. Remove hardcoded segment**:

```typescript
// OLD
<PageSegmentProvider segment="families">
  <HeroPremium />
  ...
</PageSegmentProvider>

// NEW
<>
  <HeroPremium segment={null} /> {/* Neutral */}
  <SegmentSelector onSelect={setSelectedSegment} />
  <BenefitsPremium segment={selectedSegment} />
  <EsgSection visible={showEsg} onToggle={setShowEsg} />
  ...
</>
```

**2. Update HeroPremium to be neutral**:

- Remove family-specific copy ("reduce tiempo de pantalla de tus hijos")
- Use generic copy: "ByeBut te ayuda a gestionar el bienestar digital en tu contexto"
- Add CTA: "¿Eres una familia, empresa, o escuela? Selecciona tu opción →"

**3. Add/ensure SegmentSelector component**:

- Must bifurcate to: Familia | Empresa | Escuela
- Based on selection, update page content
- If exists already: use it. If not: create simple component

**4. Reposition ESG section**:

- Move from position #3 to position #5+ (after BenefitsPremium)
- Add toggle/checkbox: "¿Incluir módulo ESG?"
- If toggle OFF: don't render section

**5. Update EsgSection copy**:

- Header: "Opcional: Mide Impacto Ambiental"
- Description: "Como diferenciador empresarial o bonus familiar, ByeBut calcula tu huella digital..."
- Make collapsible

**Acceptance Criteria**:

- [~] NO `segment="families"` hardcoded in PageSegmentProvider or component
- [~] HeroPremium is neutral (no family-specific copy in default rendering)
- [~] SegmentSelector component exists and functional
- [~] User can select: Familia | Empresa | Escuela
- [~] Page content updates based on selection
- [~] ESG section appears AFTER BenefitsPremium (not position #3)
- [~] ESG section has toggle (visible/hidden)
- [~] When toggle OFF, ESG section not rendered
- [~] ESG copy says "Opcional" or "módulo add-on"
- [~] No TypeScript errors
- [~] Build succeeds (`npm run build` in landing-next)

**Validation Command**:

```bash
cd landing-next

# Check for hardcoded segments
grep -n 'segment="families"' src/app/page.tsx # Should return empty (or only in comments)

# TypeScript check
npm run type-check

# Build check
npm run build

# Code inspection: verify neutral hero
grep -A 5 "HeroPremium" src/app/page.tsx | head -10

# Verify ESG position (should be after benefits)
grep -n "BenefitsPremium\|EsgSection" src/app/page.tsx
```

**Verification (Manual)**:

- Run `npm run dev` in landing-next (port 3000)
- Load http://localhost:3000
- Verify hero is neutral (no family-specific wording visible by default)
- Verify segment selector exists and is visible
- Click on each segment (Familia, Empresa, Escuela)
- Verify page content changes appropriately
- Scroll down and verify ESG section appears after benefits
- Verify ESG toggle works (can hide/show section)

**Sub-tasks** (if breaking into smaller pieces):

- [~] 1.4a: Remove hardcoded segment from page.tsx (10 min)
- [~] 1.4b: Create/update SegmentSelector component (15 min)
- [~] 1.4c: Update HeroPremium to accept neutral segment prop (10 min)
- [~] 1.4d: Reposition ESG section and add toggle (10 min)

---

### Task 1.5: Rewrite about/page.tsx with multi-segment story, mission, and values

**Phase**: CRITICAL  
**Priority**: BLOCKER  
**Dependencies**: Task 1.1 (uses same messaging)  
**Estimated Time**: 30 min  
**Requirements**: 2.5 (About page section)

**Description**:
Rewrite About page to reflect multi-segment positioning. Update story to include evolution from families → enterprises → schools. Rewrite mission/vision to be inclusive of all segments.

**File**: `landing-next/src/app/about/page.tsx`

**Current Issues**:

- Hardcoded for families ("ByeBut nació de una necesidad real: ayudar a las familias...")
- Mission excludes enterprises/schools
- No mention of multi-segment evolution

**Changes Required**:

**1. Hero Section** (Lines ~15-25):

```typescript
// OLD
<h1>Nuestra Historia</h1>
<p>ByeBut nació de una necesidad real: ayudar a las familias argentinas a crear relaciones más saludables con la tecnología.</p>

// NEW
<h1>Nuestra Historia</h1>
<p>ByeBut comenzó como una solución para familias argentinas y evolucionó a una plataforma integral que sirve a familias, empresas y escuelas en su viaje hacia el bienestar digital.</p>
```

**2. Story Sections** (Add after hero):

```markdown
## Capítulo 1: Las Familias (2025)

ByeBut comenzó cuando vimos a familias argentinas luchando por limitar tiempo de pantalla y crear hábitos digitales saludables. Nuestro MVP de familias permite a padres monitorear dispositivos, establecer límites, y promover bienestar digital familiar.

## Capítulo 2: Las Empresas (2026)

Nos dimos cuenta de que el bienestar digital no es solo problema familiar: los equipos corporativos luchan con productividad, BYOD, y burnout relacionado a hiperconexión. Estamos desarrollando soluciones para empresas con reportes de bienestar digital corporativo.

## Capítulo 3: Las Escuelas (En Desarrollo)

Las escuelas necesitan gestionar dispositivos en aula y proteger estudiantes. Roadmap 2027 incluye soluciones educativas con límites por estudiante y reports para docentes.

## Capítulo 4: Impacto Ambiental (En Roadmap)

Como diferenciador competitivo, ByeBut medirá impacto ambiental de hábitos digitales. ESG es módulo add-on post-MVP (Q4 2026+).
```

**3. Mission/Vision** (Replace existing):

```markdown
## Nuestra Misión

Empoderar a familias, empresas y escuelas a crear relaciones digitales saludables mediante control inteligente y bienestar medido.

## Nuestra Visión

Mundo donde el bienestar digital es prioritario en todos los contextos (hogar, trabajo, aula) y el impacto ambiental de nuestros hábitos digitales es visible y medible.
```

**4. Values** (Update to multi-segment):
For each value, add examples across segments. E.g.:

```markdown
## Transparencia

- **Familia**: Los padres ven exactamente qué monitorean
- **Empresa**: Los empleados entienden qué datos se recopilan
- **Escuela**: Los estudiantes saben cómo funcionan los límites

## Impacto

- **Familia**: Bienestar digital medible de menores
- **Empresa**: Reducción de burnout, productividad sostenible
- **Escuela**: Estudiantes más atentos, menos distracciones
```

**Acceptance Criteria**:

- [~] Hero mentions "familias, empresas y escuelas"
- [~] Story section includes 4 chapters (Familias, Empresas, Escuelas, Impacto Ambiental)
- [~] Mission includes all 3 segments ("familias, empresas y escuelas")
- [~] Vision mentions digital wellness + environmental impact
- [~] Values section has examples for multiple segments
- [~] No hardcoded "families only" language
- [~] Copy is coherent (no contradictions)
- [~] TypeScript builds without errors

**Validation Command**:

```bash
cd landing-next

# TypeScript check
npm run type-check

# Content check
grep -i "familia\|empresa\|escuela" src/app/about/page.tsx | wc -l # Should be ≥ 8

grep "Misión\|Visión" src/app/about/page.tsx | wc -l # Should be 2

# Verify no families-only language
grep -i "familias argentinas" src/app/about/page.tsx | head -1 | grep -v "comenzó\|evolved" # Should be minimal
```

**Verification (Manual)**:

- Run `npm run dev` in landing-next
- Navigate to /about
- Read through entire page
- Verify story mentions all 3 segments
- Verify mission is multi-segment
- Verify values have examples from different contexts

---

## FASE 2: HIGH (4 tasks, ~1 hora)

### Task 2.1: Update PWA metadata in byebut-pwa (app/layout.tsx and app/page.tsx)

**Phase**: HIGH  
**Priority**: high  
**Dependencies**: Task 1.2 (meta tag pattern)  
**Estimated Time**: 15 min  
**Requirements**: 2.6 (PWA section)

**Description**:
Update PWA app metadata to be neutral instead of families-specific. Change "Parent Dashboard" to "Control Dashboard" and update description.

**File(s)**:

- `byebut-pwa/app/layout.tsx` (lines 6-12)
- `byebut-pwa/app/page.tsx` (home page title/description)

**OLD**:

```typescript
// layout.tsx
title: 'ByeBut - Parent Dashboard',
description: 'Control parental para familias',

// page.tsx
<p className="mt-2 text-lg text-gray-600">Control parental para familias</p>
```

**NEW**:

```typescript
// layout.tsx
title: 'ByeBut - Control Dashboard',
description: 'Gestiona dispositivos, límites de uso y bienestar digital',

// page.tsx
<p className="mt-2 text-lg text-gray-600">Tu plataforma de control y bienestar digital</p>
```

**Acceptance Criteria**:

- [~] layout.tsx title changed to "Control Dashboard"
- [~] layout.tsx description updated (neutral)
- [~] page.tsx home page copy updated
- [~] "Parent Dashboard" replaced (appears in title only)
- [~] No "control parental" in main copy (allowed in context-specific sections)
- [ ] TypeScript builds without errors

**Validation Command**:

```bash
cd byebut-pwa

npm run type-check

grep "title:" app/layout.tsx | grep "Control Dashboard"

grep "description:" app/layout.tsx | grep "Gestiona"
```

**Verification (Manual)**:

- PWA title in browser tab says "ByeBut - Control Dashboard"
- Open DevTools → Elements → Head
- Verify meta description matches new text

---

### Task 2.2: Update AGENTS.md purpose statement

**Phase**: HIGH  
**Priority**: high  
**Dependencies**: None  
**Estimated Time**: 10 min  
**Requirements**: 2.7 (AGENTS.md section)

**Description**:
Update AGENTS.md purpose statement (section 1 "Propósito", line 89) to reflect multi-segment nature and ESG optionality.

**File**: `AGENTS.md` (or `.agents/rules/AGENTS.md` or equivalent)

**OLD** (Line 89):

```markdown
Implementás código de producción en un monorepo fullstack (Next.js + Express + Rust + Python) que construye un sistema de control parental y bienestar digital.
```

**NEW**:

```markdown
Implementás código de producción en un monorepo fullstack (Next.js + Express + Rust + Python) que construye una plataforma de bienestar digital y control de uso para familias, empresas y escuelas, con módulo opcional de medición de impacto ambiental ESG.
```

**Acceptance Criteria**:

- [~] Line 89 updated
- [~] Mentions "familias, empresas y escuelas"
- [ ] ESG described as "módulo opcional"
- [~] Tone matches rest of AGENTS.md
- [~] No syntax errors

**Validation Command**:

```bash
sed -n '89p' AGENTS.md | grep "familias, empresas y escuelas"

sed -n '89p' AGENTS.md | grep "módulo opcional"
```

**Verification (Manual)**:

- Open AGENTS.md
- Find section 1 "Propósito"
- Verify line 89 matches expected text
- Verify coherence with surrounding section

---

### Task 2.3: Update server/README.md introduction

**Phase**: HIGH  
**Priority**: high  
**Dependencies**: None  
**Estimated Time**: 10 min  
**Requirements**: 2.8 (server/README.md section)

**Description**:
Update Express backend README intro to reflect multi-segment support and ESG optionality.

**File**: `server/README.md` (lines 1-5)

**OLD**:

```markdown
Express backend para ByeBut — control parental...
```

**NEW**:

```markdown
Express backend para ByeBut — plataforma de bienestar digital y control de uso. Soporta segmentos familias, empresas, y escuelas con opcional módulo ESG.
```

**Acceptance Criteria**:

- [~] Intro updated
- [~] Mentions 3 segments
- [~] ESG described as "opcional"
- [~] Tone professional

**Validation Command**:

```bash
head -5 server/README.md | grep -E "familia|empresa|escuela" | wc -l # Should be ≥ 2
```

**Verification (Manual)**:

- Open server/README.md
- Verify intro reflects multi-segment support

---

### Task 2.4: Update GitHub Copilot instructions (copilot-instructions.md)

**Phase**: HIGH  
**Priority**: high  
**Dependencies**: Task 2.2, 2.3  
**Estimated Time**: 10 min  
**Requirements**: 2.9 (copilot-instructions.md section)

**Description**:
Update .github/copilot-instructions.md product description section to align with multi-segment positioning.

**File**: `.github/copilot-instructions.md`

**Changes**:

- Product description section: Replace families-only description with multi-segment
- Add reference to PRODUCT_VISION.md as source of truth

**OLD**:

```markdown
## Product Context

ByeBut is a parental control platform for families...
```

**NEW**:

```markdown
## Product Context

ByeBut is a digital wellness and usage control platform serving families, enterprises, and schools. ESG (environmental impact measurement) is an optional module, not core to MVP. Source of truth: [PRODUCT_VISION.md](../docs/PRODUCT_VISION.md)
```

**Acceptance Criteria**:

- [~] Product description updated
- [ ] Mentions 3 segments
- [~] ESG described as "optional"
- [~] Reference to PRODUCT_VISION.md added
- [~] Format consistent with rest of file

**Validation Command**:

```bash
grep -i "familia\|empresa\|escuela" .github/copilot-instructions.md | wc -l # Should be ≥ 2

grep "PRODUCT_VISION.md" .github/copilot-instructions.md
```

**Verification (Manual)**:

- Open .github/copilot-instructions.md
- Verify product context section updated

---

## FASE 3: MEDIUM (7+ tasks, ~1.5 horas)

### Task 3.1: Update EcosystemShowcase component categories (landing-next/src/components/sections/EcosystemShowcase.tsx)

**Phase**: MEDIUM  
**Priority**: medium  
**Dependencies**: Task 1.4  
**Estimated Time**: 20 min  
**Requirements**: 3.1 (EcosystemShowcase section)

**Description**:
Reorder EcosystemShowcase component to organize products by segment (Para Familias, Para Empresas, Para Escuelas, Diferenciadores) instead of current categories.

**File**: `landing-next/src/components/sections/EcosystemShowcase.tsx`

**Current Issue**:

```typescript
const PRODUCT_CATEGORIES = ['Bienestar Digital', 'Sostenibilidad', 'Impacto Medible'];
```

**NEW**:

```typescript
const PRODUCT_CATEGORIES = ['Para Familias', 'Para Empresas', 'Para Escuelas', 'Diferenciadores'];
```

**Changes**:

1. Rename categories to segment-based
2. Move products under appropriate categories:
   - Familias: Control parental, monitoreo, limits, dashboard
   - Empresas: BYOD, reportes corporativos, bienestar de equipos
   - Escuelas: Gestión de aula, límites por estudiante (if applicable)
   - Diferenciadores: ESG module (if implemented), advanced analytics
3. ESG moves to "Diferenciadores" category with checkbox/toggle if exists

**Acceptance Criteria**:

- [~] PRODUCT_CATEGORIES renamed to segment-based (Para Familias, etc.)
- [~] Products reorganized under correct categories
- [~] ESG in "Diferenciadores" category
- [~] Component renders without errors
- [~] TypeScript checks pass
- [~] Layout visually clean (no overcrowding)

**Validation Command**:

```bash
cd landing-next

npm run type-check

grep "Para Familias\|Para Empresas\|Para Escuelas\|Diferenciadores" src/components/sections/EcosystemShowcase.tsx | wc -l # Should be ≥ 4
```

**Verification (Manual)**:

- Run `npm run dev`
- Navigate to landing page
- Scroll to EcosystemShowcase section
- Verify categories are segment-based
- Verify products organized correctly

---

### Task 3.2: Make HeroPremium component neutral (landing-next/src/components/sections/HeroPremium.tsx)

**Phase**: MEDIUM  
**Priority**: medium  
**Dependencies**: Task 1.4  
**Estimated Time**: 20 min  
**Requirements**: 3.2 (HeroPremium component)

**Description**:
Update HeroPremium component to accept a neutral segment prop and display neutral copy by default (not families-specific).

**File**: `landing-next/src/components/sections/HeroPremium.tsx`

**Changes**:

1. Add `segment?: 'families' | 'enterprise' | 'schools' | null` prop
2. Default to `null` (neutral)
3. When segment is null: Show neutral copy
4. When segment is set: Show segment-specific copy

**OLD** (Example):

```typescript
export default function HeroPremium() {
  return (
    <h1>Reduce el tiempo de pantalla de tus hijos automáticamente</h1>
    <p>Monitorea dispositivos, establece límites...</p>
  )
}
```

**NEW** (Example):

```typescript
interface HeroPremiumProps {
  segment?: 'families' | 'enterprise' | 'schools' | null;
}

export default function HeroPremium({ segment = null }: HeroPremiumProps) {
  const copy = {
    null: {
      title: "ByeBut te ayuda a gestionar el bienestar digital en tu contexto",
      subtitle: "¿Eres una familia, empresa, o escuela? Selecciona tu opción →"
    },
    families: {
      title: "Reduce el tiempo de pantalla de tus hijos automáticamente",
      subtitle: "Monitorea dispositivos, establece límites..."
    },
    enterprise: { /* ... */ },
    schools: { /* ... */ }
  };

  return (
    <>
      <h1>{copy[segment].title}</h1>
      <p>{copy[segment].subtitle}</p>
    </>
  );
}
```

**Acceptance Criteria**:

- [~] Component accepts optional `segment` prop
- [~] Default segment is `null` (neutral)
- [~] Neutral copy doesn't assume families context
- [~] Segment-specific copy available for each segment
- [~] TypeScript types correct
- [ ] Component renders without errors
- [~] Build passes

**Validation Command**:

```bash
cd landing-next

npm run type-check

grep -A 10 "interface HeroPremiumProps" src/components/sections/HeroPremium.tsx

npm run build
```

**Verification (Manual)**:

- Run `npm run dev`
- Load landing page
- Verify hero copy is neutral (no families-specific language)
- If segment selector exists, click on different segments
- Verify hero copy changes appropriately

---

### Task 3.3: Make BenefitsPremium component contextual (landing-next/src/components/sections/BenefitsPremium.tsx)

**Phase**: MEDIUM  
**Priority**: medium  
**Dependencies**: Task 1.4  
**Estimated Time**: 20 min  
**Requirements**: 3.3 (BenefitsPremium component)

**Description**:
Update BenefitsPremium to accept segment prop and conditionally render benefits for each segment.

**File**: `landing-next/src/components/sections/BenefitsPremium.tsx`

**Changes**:

1. Add `segment?: 'families' | 'enterprise' | 'schools' | null` prop
2. Define benefits array for each segment
3. Conditionally render benefits based on segment
4. If segment is null, show combined/neutral benefits

**Acceptance Criteria**:

- [~] Component accepts `segment` prop
- [~] Renders different benefits for each segment
- [~] Neutral benefits available for null segment
- [ ] TypeScript types correct
- [~] Component builds without errors

**Validation Command**:

```bash
cd landing-next

npm run type-check

npm run build
```

**Verification (Manual)**:

- Run landing page with segment selector
- Switch between segments
- Verify benefits change per segment

---

### Task 3.4: Verify companies, schools, and contact pages for consistency

**Phase**: MEDIUM  
**Priority**: medium  
**Dependencies**: Task 1.1, 1.5  
**Estimated Time**: 15 min  
**Requirements**: 3.4 (Existing segment pages)

**Description**:
Audit existing /companies, /schools, and /contact pages to ensure messaging is consistent with multi-segment positioning and doesn't contradict updated copy.

**Files**:

- `landing-next/src/app/companies/page.tsx`
- `landing-next/src/app/schools/page.tsx` (if exists)
- `landing-next/src/app/contact/page.tsx`

**Checks**:

1. /companies page: Focuses on enterprise value prop (productivity, BYOD, team wellness)
2. /schools page: Focuses on education value prop (classroom management, student limits)
3. /contact page: Has segment selection logic or clear CTAs for each segment
4. All pages mention ESG as "optional" if mentioned at all
5. No contradictions with main landing messaging

**Acceptance Criteria**:

- [~] /companies page mentions enterprise-specific benefits (not families-focused)
- [~] /schools page (if exists) mentions education-specific benefits
- [~] /contact page has segment selection or clear paths for different segments
- [~] ESG mentioned as "optional" in all pages
- [~] Copy is consistent across landing + companies + schools
- [~] No 404s or broken links between pages

**Validation Command**:

```bash
# Check for families-only language in companies page
grep -i "familia\|padre\|hijo" landing-next/src/app/companies/page.tsx | wc -l # Should be 0 or minimal

# Check for enterprise language
grep -i "empresa\|corporativo\|productividad\|byod" landing-next/src/app/companies/page.tsx | wc -l # Should be ≥ 3

# Verify no 404s in links
npm run build 2>&1 | grep -i "404\|error" | wc -l # Should be 0
```

**Verification (Manual)**:

- Run `npm run dev`
- Navigate to /companies
- Verify enterprise value prop is clear
- Navigate to /contact
- Verify segment selection exists
- Check for broken links

---

### Task 3.5: Update SOURCE_OF_TRUTH.md ESG section

**Phase**: MEDIUM  
**Priority**: medium  
**Dependencies**: Task 1.1  
**Estimated Time**: 10 min  
**Requirements**: 2.1 (SOURCE_OF_TRUTH reference)

**Description**:
Update docs/SOURCE_OF_TRUTH.md (if exists) to reflect ESG as roadmap (Q4 2026), not MVP.

**File**: `docs/SOURCE_OF_TRUTH.md` (if it exists)

**Changes**:

- ESG section: Mark as "ROADMAP Q4 2026", not "MVP"
- Update status from "In development" to "Planned"
- Add note: "Not blocking MVP (31/08/2026)"

**Acceptance Criteria**:

- [~] File exists (check first)
- [~] ESG section found
- [~] Status updated to "ROADMAP" or "Planned"
- [~] Timeline specified: "Q4 2026+"

**Validation Command**:

```bash
# Check if file exists
test -f docs/SOURCE_OF_TRUTH.md && echo "EXISTS" || echo "NOT_FOUND"

# If exists, check ESG section
grep -i "esg\|carbon\|environmental" docs/SOURCE_OF_TRUTH.md | head -5
```

**Verification (Manual)**:

- Open docs/SOURCE_OF_TRUTH.md (if exists)
- Find ESG section
- Verify status is not "MVP"

---

### Task 3.6: Create .harness/trace/decisions/doc-alignment-audit-resolution.md

**Phase**: MEDIUM  
**Priority**: medium  
**Dependencies**: All previous tasks  
**Estimated Time**: 15 min  
**Requirements**: 3.5 (Decisions documentation)

**Description**:
Document all decisions made during doc alignment process. This serves as audit trail and reference for future maintainers.

**File**: `.harness/trace/decisions/doc-alignment-audit-resolution.md` (create if not exists)

**Content**:

```markdown
# Decision Log: Documentation Alignment Audit Resolution

**Date**: 2026-10-04  
**Audit Finding Count**: 50 inconsistencies  
**Resolution Tasks**: 25 tasks across 4 phases

## Summary

**Goal**: Align 100% of public documentation with PRODUCT_VISION.md (internal truth).

**Outcome**: Multi-segment positioning (Familias, Empresas, Escuelas) + ESG as optional module.

## Key Decisions

### Decision 1: Headline Change (README)

**OLD**: "ByeBut — Control Parental con Impacto ESG"  
**NEW**: "ByeBut — Plataforma de Bienestar Digital y Control de Uso"  
**Rationale**: "Control Parental" is too narrow. "Bienestar Digital" is umbrella term covering all segments. ESG mentioned in subtitle as "optional".  
**Impact**: Affects SEO, SERP preview, brand positioning.

### Decision 2: Landing Bifurcation

**Decision**: Remove hardcoded `segment="families"` from landing page. Add segment selector.  
**Rationale**: Landing was families-only. Need neutral entry point with user self-selection.  
**Implementation**: SmartQuiz or SegmentSelector component.

### Decision 3: ESG Repositioning

**Decision**: Move ESG section from position #3 to position #5+ (after benefits). Make toggle/collapsible.  
**Rationale**: ESG is optional differentiator, not core feature. Don't show by default.  
**Impact**: Reduces cognitive load on families, clarifies enterprise value prop.

### Decision 4: Meta Tag Update

**Decision**: Update title, description, keywords to be multi-segment.  
**Rationale**: Affects Google entity recognition, rich snippets, SERP ranking.  
**Validation**: Using Google Structured Data Testing Tool.

### Decision 5: About Page Rewrite

**Decision**: Add 4-chapter story: Familias → Empresas → Escuelas → ESG.  
**Rationale**: Shows evolution, demonstrates multi-segment roadmap clarity.  
**Impact**: Investors/customers understand priorities (Familias MVP, Empresas Q4, Escuelas 2027).

## Audit Findings Resolution

| Finding # | Category            | Status      | Task              | Notes                                                |
| --------- | ------------------- | ----------- | ----------------- | ---------------------------------------------------- |
| 1-5       | README              | ✅ RESOLVED | 1.1               | Headline, description, segmentation table, ESG scope |
| 6-10      | Meta tags           | ✅ RESOLVED | 1.2, 1.3          | layout.tsx, structured-data.tsx                      |
| 11-20     | Landing page        | ✅ RESOLVED | 1.4               | Bifurcation, ESG repositioning                       |
| 21-25     | About page          | ✅ RESOLVED | 1.5               | Story, mission, vision, values                       |
| 26-30     | PWA, AGENTS, server | ✅ RESOLVED | 2.1-2.4           | Metadata consistency                                 |
| 31-40     | Components          | ✅ RESOLVED | 3.1-3.3           | EcosystemShowcase, HeroPremium, BenefitsPremium      |
| 41-45     | Segment pages       | ✅ RESOLVED | 3.4               | companies, schools, contact consistency              |
| 46-50     | Docs & validation   | ✅ RESOLVED | 3.5, 3.6, V.1-V.3 | SOURCE_OF_TRUTH, validation, testing                 |

## Consistency Rules Added

1. **PRODUCT_VISION.md as Source of Truth**: All public copy derives from PRODUCT_VISION.md. Any changes to segmentation/scope update PRODUCT_VISION first.
2. **Neutral Primary Copy**: README headline, meta tags, About hero → segment-neutral + mention all 3 segments + ESG optional.
3. **ESG Messaging**: Never "main reason to use ByeBut". Always "optional module" or "differentiator".
4. **Audit Monthly**: Run consistency audit script before each release.

## Future Maintenance

- Monthly consistency audit (see scripts/audit-consistency.sh)
- Checklist for every copy update (see requirements.md §5: Regla 5)
- PRODUCT_VISION.md reviewed quarterly

---

_Document created 2026-10-04 as part of documentation alignment project._
```

**Acceptance Criteria**:

- [~] File created at `.harness/trace/decisions/doc-alignment-audit-resolution.md`
- [~] Summary section includes goal and outcome
- [~] All 5 key decisions documented
- [~] Audit findings table maps findings to tasks
- [~] Consistency rules listed
- [~] Future maintenance notes included

**Validation Command**:

```bash
test -f .harness/trace/decisions/doc-alignment-audit-resolution.md && echo "FILE_EXISTS" || echo "NOT_FOUND"

grep "RESOLVED\|DECISION" .harness/trace/decisions/doc-alignment-audit-resolution.md | wc -l
```

---

### Task 3.7: Verify PRODUCT_VISION.md is public and linked from README

**Phase**: MEDIUM  
**Priority**: medium  
**Dependencies**: Task 1.1  
**Estimated Time**: 10 min  
**Requirements**: 3.6 (PRODUCT_VISION.md publication)

**Description**:
Ensure docs/PRODUCT_VISION.md is readable, properly formatted, and linked from README as "source of truth for multi-segment positioning".

**File**: `docs/PRODUCT_VISION.md`

**Checks**:

1. File exists and is readable
2. File contains clear definitions of segments (Familias, Empresas, Escuelas, ESG)
3. File is in Git (not archived)
4. README links to it with clear label
5. File is in Markdown format (not PDF, not secret)

**Link to add in README** (after headline):

```markdown
**For detailed information on segments, architecture, and roadmap, see [PRODUCT_VISION.md](docs/PRODUCT_VISION.md).**
```

**Acceptance Criteria**:

- [~] docs/PRODUCT_VISION.md exists
- [~] File is readable and well-formatted
- [~] Contains segment definitions
- [~] README includes link to PRODUCT_VISION.md
- [~] Link works (no 404)
- [~] File is in Git (tracked)

**Validation Command**:

```bash
# Check file exists and is readable
test -f docs/PRODUCT_VISION.md && echo "FILE_EXISTS" || echo "NOT_FOUND"

# Check for segment definitions
grep -i "segmento\|familia\|empresa\|escuela" docs/PRODUCT_VISION.md | head -3

# Check README links to it
grep "PRODUCT_VISION.md" README.md

# Verify in Git
git ls-files docs/PRODUCT_VISION.md | grep -q "PRODUCT_VISION" && echo "IN_GIT" || echo "NOT_IN_GIT"
```

**Verification (Manual)**:

- Open README.md
- Verify PRODUCT_VISION.md link present
- Click link (or run GitHub preview)
- Verify docs/PRODUCT_VISION.md renders correctly

---

## FASE 4: LOW (4+ tasks, ~1 hora)

### Task 4.1: Bifurcate /resources landing page

**Phase**: LOW  
**Priority**: low  
**Dependencies**: Task 1.4  
**Estimated Time**: 20 min  
**Requirements**: 2.13 (Resources page bifurcation)

**Description**:
Create neutral /resources landing that bifurcates to /resources/families, /resources/enterprise, /resources/schools. Move current families-focused resources to /resources/families.

**Files**:

- `landing-next/src/app/resources/page.tsx` (NEW: neutral index)
- `landing-next/src/app/resources/families/page.tsx` (RENAME from /resources/page.tsx if exists)
- `landing-next/src/app/resources/enterprise/page.tsx` (NEW)
- `landing-next/src/app/resources/schools/page.tsx` (NEW)

**NEW /resources/page.tsx**:

```typescript
export default function ResourcesIndex() {
  return (
    <>
      <h1>Recursos para tu contexto</h1>
      <p>Selecciona tu categoría para acceder a contenido relevante.</p>
      <div className="grid grid-cols-3 gap-4">
        <Link href="/resources/families" className="card">
          <h3>📚 Para Familias</h3>
          <p>Guías, tips, y mejores prácticas para padres</p>
        </Link>
        <Link href="/resources/enterprise" className="card">
          <h3>🏢 Para Empresas</h3>
          <p>Documentación de productos, integraciones, reportes</p>
        </Link>
        <Link href="/resources/schools" className="card">
          <h3>🎓 Para Escuelas</h3>
          <p>Recursos educativos, guías de aula (Roadmap 2027)</p>
        </Link>
      </div>
    </>
  );
}
```

**Acceptance Criteria**:

- [~] /resources/page.tsx (neutral index) created
- [~] /resources/families/page.tsx exists (with families-specific content)
- [~] /resources/enterprise/page.tsx exists (with enterprise content)
- [~] /resources/schools/page.tsx exists (with schools content or roadmap note)
- [~] All links work (no 404s)
- [~] Layout is clean and navigable

**Validation Command**:

```bash
cd landing-next

# Check files exist
test -f src/app/resources/page.tsx && echo "INDEX_OK" || echo "INDEX_MISSING"
test -f src/app/resources/families/page.tsx && echo "FAMILIES_OK" || echo "FAMILIES_MISSING"
test -f src/app/resources/enterprise/page.tsx && echo "ENTERPRISE_OK" || echo "ENTERPRISE_MISSING"

npm run build
```

---

### Task 4.2: Bifurcate /blog landing page

**Phase**: LOW  
**Priority**: low  
**Dependencies**: Task 1.4  
**Estimated Time**: 15 min  
**Requirements**: 2.13 (Blog page bifurcation)

**Description**:
Create neutral /blog landing that bifurcates to /blog/families, /blog/enterprise, /blog/schools.

**Files**:

- `landing-next/src/app/blog/page.tsx` (NEW: neutral index)
- `landing-next/src/app/blog/families/page.tsx` (with families-specific posts)
- `landing-next/src/app/blog/enterprise/page.tsx` (with enterprise posts)
- `landing-next/src/app/blog/schools/page.tsx` (or roadmap note)

**Acceptance Criteria**:

- [~] /blog/page.tsx (neutral index) created
- [~] Segment-specific blog routes exist
- [~] Links work
- [ ] Build passes

**Validation Command**:

```bash
npm run build
```

---

### Task 4.3: Bifurcate /community landing page

**Phase**: LOW  
**Priority**: low  
**Dependencies**: Task 1.4  
**Estimated Time**: 15 min  
**Requirements**: 2.13 (Community page bifurcation)

**Description**:
Create neutral /community landing that bifurcates to community sections for each segment.

**Files**:

- `landing-next/src/app/community/page.tsx` (NEW: neutral index)
- Segment-specific community routes

**Acceptance Criteria**:

- [~] /community/page.tsx (neutral index) created
- [~] Segment-specific routes exist
- [ ] Links work

---

## VALIDATION & TESTING (3 tasks, ~1 hora)

### Task V.1: Full TypeScript check, lint, and build validation

**Phase**: VALIDATION  
**Priority**: high  
**Dependencies**: All implementation tasks  
**Estimated Time**: 20 min  
**Requirements**: Acceptance criteria across all tasks

**Description**:
Run full build pipeline to ensure all changes are syntactically correct and no regressions introduced.

**Commands**:

```bash
# From project root

# Next.js frontend
cd landing-next
npm run type-check
npm run lint
npm run build
cd ..

# PWA
cd byebut-pwa
npm run type-check
npm run lint
npm run build
cd ..

# Server (if has TypeScript checks)
cd server
npm run type-check
cd ..

# Check for any console errors/warnings
echo "✅ All builds successful"
```

**Acceptance Criteria**:

- [~] `npm run type-check` passes in landing-next
- [~] `npm run lint` passes in landing-next
- [~] `npm run build` succeeds in landing-next
- [~] Same checks pass in byebut-pwa
- [~] No TypeScript errors in codebase
- [~] No ESLint errors blocking build

**Validation Command**:

```bash
cd landing-next
npm run type-check && npm run lint && npm run build && echo "✅ landing-next OK" || echo "❌ landing-next FAILED"

cd ../byebut-pwa
npm run type-check && npm run lint && npm run build && echo "✅ byebut-pwa OK" || echo "❌ byebut-pwa FAILED"
```

---

### Task V.2: E2E landing bifurcation test

**Phase**: VALIDATION  
**Priority**: high  
**Dependencies**: Task 1.4  
**Estimated Time**: 20 min  
**Requirements**: 1.4 AC (landing bifurcation)

**Description**:
Write and run E2E test to verify landing page bifurcation works. Test segment selector functionality.

**Test File**: `landing-next/e2e/landing-bifurcation.e2e.ts` (or equivalent)

**Test Cases**:

1. Load landing page
2. Verify hero is neutral (no families-specific copy visible)
3. Verify segment selector exists
4. Click "Familia"
5. Verify page content changes for families context
6. Click "Empresa"
7. Verify page content changes for enterprise context
8. Click "Escuela"
9. Verify page content changes for schools context
10. Verify ESG section appears after benefits
11. Toggle ESG section ON/OFF
12. Verify ESG content renders only when ON

**Acceptance Criteria**:

- [~] E2E test file created
- [~] All test cases pass
- [~] Segment selector functional
- [~] Page content updates on segment change
- [~] ESG toggle works

**Validation Command**:

```bash
cd landing-next

npm run test:e2e -- landing-bifurcation.e2e.ts
```

---

### Task V.3: SEO meta tags and structured data validation

**Phase**: VALIDATION  
**Priority**: medium  
**Dependencies**: Task 1.2, 1.3  
**Estimated Time**: 15 min  
**Requirements**: 1.2, 1.3 AC (meta tags, structured data)

**Description**:
Validate meta tags and structured data using automated tools and manual inspection.

**Steps**:

1. Extract meta tags from built HTML
2. Validate with character count (title <60, description <160)
3. Validate structured data (JSON-LD) with Google's tool or local validator
4. Verify keywords include multi-segment terms

**Manual Checks**:

1. Load http://localhost:3000 (or built site)
2. Open DevTools → Elements → Head
3. Copy `<title>` and meta description
4. Paste into Google Structured Data Testing Tool (https://search.google.com/structured-data/testing-tool)
5. Verify no errors

**Automated Checks** (if tools available):

```bash
cd landing-next

# Build and extract meta tags
npm run build

# Check title length (should be <60 chars)
grep -o '<title>[^<]*</title>' .next/server/middleware.js 2>/dev/null | wc -c # Approximate

# Check description length (should be <160 chars)
grep -o '<meta name="description"[^>]*content="[^"]*"' .next/server/middleware.js 2>/dev/null | wc -c # Approximate
```

**Manual Validation**:

```bash
# Start dev server
npm run dev

# In another terminal, use curl to extract meta tags
curl -s http://localhost:3000 | grep -E '<title>|<meta name="description"|<meta name="keywords"' | head -10
```

**Acceptance Criteria**:

- [~] Title is <60 characters
- [~] Description is <160 characters
- [~] Title includes "Bienestar Digital"
- [ ] Description includes all 3 segments
- [~] Keywords include "bienestar digital", "control de uso"
- [ ] No "carbon" in title
- [~] Structured data (JSON-LD) is valid
- [~] Google Structured Data Testing Tool shows no errors

---

## DOCUMENTATION (2 tasks)

### Task D.1: Update CHANGELOG.md with documentation alignment changes

**Phase**: DOCUMENTATION  
**Priority**: medium  
**Dependencies**: All implementation tasks  
**Estimated Time**: 10 min  
**Requirements**: 3.5 (Decisions documentation)

**Description**:
Add entry to CHANGELOG.md documenting all documentation alignment changes.

**File**: `CHANGELOG.md`

**Entry Format**:

```markdown
## [Unreleased]

### Changed - Documentation Alignment (2026-10-04)

**Overview**: Aligned 100% of public documentation with PRODUCT_VISION.md. Multi-segment positioning (Familias, Empresas, Escuelas) established. ESG clarified as optional module.

**Changes**:

- README.md: Updated headline, description, added segmentation table, marked ESG as roadmap
- landing-next/src/app/layout.tsx: Updated meta tags (title, description, keywords)
- landing-next/src/lib/structured-data.tsx: Updated schema.org description
- landing-next/src/app/page.tsx: Removed hardcoded segment, added bifurcation, repositioned ESG
- landing-next/src/app/about/page.tsx: Rewrote story, mission, vision for multi-segment
- landing-next/src/app/page.tsx: Bifurcation + neutral hero + segment selector
- byebut-pwa/app/layout.tsx: Updated PWA metadata
- AGENTS.md: Updated purpose statement
- server/README.md: Updated introduction
- .github/copilot-instructions.md: Updated product context
- landing-next/src/components/sections/EcosystemShowcase.tsx: Reorganized categories
- landing-next/src/components/sections/HeroPremium.tsx: Added segment prop, neutral default
- landing-next/src/components/sections/BenefitsPremium.tsx: Added segment prop, contextual benefits
- Multiple: Bifurcated /resources, /blog, /community pages

**Audit Resolution**: 50 inconsistencies resolved across 20 files.

**Related Issues**: #XXX (Documentation Alignment Audit 2026-10-04)

**Validation**: Full build + type-check + E2E tests pass. SEO meta tags validated.
```

**Acceptance Criteria**:

- [~] CHANGELOG.md file found
- [~] New "Unreleased" section added (or updated if exists)
- [~] Documentation alignment entry included
- [~] All changed files listed
- [~] Overview and rationale clear
- [~] Related issue/audit referenced

---

### Task D.2: Create audit consistency script (scripts/audit-consistency.sh)

**Phase**: DOCUMENTATION  
**Priority**: low  
**Dependencies**: All tasks  
**Estimated Time**: 15 min  
**Requirements**: 3.6 (Consistency rules)

**Description**:
Create reusable shell script to audit documentation consistency monthly. Script checks for messaging drift and alerts on violations.

**File**: `scripts/audit-consistency.sh` (or `.ps1` for Windows)

**Script Content** (bash):

```bash
#!/bin/bash

# Documentation Consistency Audit Script
# Run monthly to detect drift between public copy and PRODUCT_VISION.md

set -e

PROJECT_ROOT="."
ALERTS=0

echo "🔍 Starting Documentation Consistency Audit..."
echo ""

# Check 1: README headline must mention "bienestar digital"
echo "Check 1: README headline neutral..."
if ! grep "Plataforma de Bienestar Digital" "$PROJECT_ROOT/README.md" > /dev/null; then
  echo "❌ ALERT: README headline does not mention 'Bienestar Digital'"
  ((ALERTS++))
else
  echo "✅ README headline OK"
fi

# Check 2: README must mention all 3 segments
echo "Check 2: README mentions all segments..."
SEGMENT_COUNT=$(grep -o "familia\|empresa\|escuela" "$PROJECT_ROOT/README.md" | sort -u | wc -l)
if [ "$SEGMENT_COUNT" -lt 3 ]; then
  echo "❌ ALERT: README mentions fewer than 3 segments"
  ((ALERTS++))
else
  echo "✅ README segments OK (found $SEGMENT_COUNT)"
fi

# Check 3: ESG marked as optional/roadmap in README
echo "Check 3: ESG marked as optional in README..."
if grep -i "roadmap\|fuera de scope" "$PROJECT_ROOT/README.md" | grep -i esg > /dev/null; then
  echo "✅ ESG marked as optional/roadmap"
else
  echo "❌ ALERT: ESG not clearly marked as optional"
  ((ALERTS++))
fi

# Check 4: No hardcoded segment in landing page
echo "Check 4: Landing page not hardcoded to families..."
if grep -r 'segment="families"' "$PROJECT_ROOT/landing-next/src/app/page.tsx" > /dev/null; then
  echo "❌ ALERT: Landing page has hardcoded segment"
  ((ALERTS++))
else
  echo "✅ Landing page neutral"
fi

# Check 5: Meta tags mention multi-segment
echo "Check 5: Meta tags multi-segment..."
if grep "familia\|empresa\|escuela" "$PROJECT_ROOT/landing-next/src/app/layout.tsx" | wc -l | grep -q "[3-9]"; then
  echo "✅ Meta tags multi-segment"
else
  echo "❌ ALERT: Meta tags not multi-segment"
  ((ALERTS++))
fi

# Check 6: No "carbon startup" language anywhere
echo "Check 6: No carbon startup language..."
if grep -r "carbon credit\|carbon marketplace\|carbon startup" "$PROJECT_ROOT" --include="*.tsx" --include="*.md" 2>/dev/null | grep -v ".git\|node_modules" > /dev/null; then
  echo "❌ ALERT: Found carbon startup language"
  ((ALERTS++))
else
  echo "✅ No carbon startup language"
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
if [ "$ALERTS" -eq 0 ]; then
  echo "✅ All consistency checks passed!"
  exit 0
else
  echo "❌ $ALERTS alert(s) found. Review documentation."
  exit 1
fi
```

**Script Content** (PowerShell for Windows):

```powershell
# Documentation Consistency Audit Script (Windows)

Write-Host "🔍 Starting Documentation Consistency Audit..." -ForegroundColor Cyan
$alerts = 0

# Check 1: README headline
if (-not (Select-String -Path "README.md" -Pattern "Plataforma de Bienestar Digital")) {
  Write-Host "❌ ALERT: README headline missing 'Bienestar Digital'" -ForegroundColor Red
  $alerts++
} else {
  Write-Host "✅ README headline OK" -ForegroundColor Green
}

# Check 2: All segments mentioned
$segmentMatches = @(
  (Select-String -Path "README.md" -Pattern "familia" | Measure-Object).Count,
  (Select-String -Path "README.md" -Pattern "empresa" | Measure-Object).Count,
  (Select-String -Path "README.md" -Pattern "escuela" | Measure-Object).Count
)
if ($segmentMatches -gt 0 -and $segmentMatches.Count -ge 3) {
  Write-Host "✅ README segments OK" -ForegroundColor Green
} else {
  Write-Host "❌ ALERT: README missing segments" -ForegroundColor Red
  $alerts++
}

# Additional checks...

Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Yellow
if ($alerts -eq 0) {
  Write-Host "✅ All consistency checks passed!" -ForegroundColor Green
  exit 0
} else {
  Write-Host "❌ $alerts alert(s) found. Review documentation." -ForegroundColor Red
  exit 1
}
```

**Acceptance Criteria**:

- [~] Script file created (`scripts/audit-consistency.sh` or `.ps1`)
- [~] Script has execute permissions (on Unix)
- [~] At least 6 checks implemented
- [~] Script outputs clear PASS/FAIL for each check
- [~] Script exits with code 0 on success, 1 on alerts
- [~] Can be run monthly from CI or manually

**Validation Command**:

```bash
# Unix/macOS
chmod +x scripts/audit-consistency.sh
./scripts/audit-consistency.sh

# Windows PowerShell
powershell -ExecutionPolicy Bypass -File scripts/audit-consistency.ps1
```

---

## TASK SUMMARY & TIMELINE

| Phase             | Tasks    | Count | Time | Status                     |
| ----------------- | -------- | ----- | ---- | -------------------------- |
| **1: CRITICAL**   | 1.1-1.5  | 5     | 2h   | Must complete              |
| **2: HIGH**       | 2.1-2.4  | 4     | 1h   | Must complete              |
| **3: MEDIUM**     | 3.1-3.7  | 7     | 1.5h | Must complete              |
| **4: LOW**        | 4.1-4.3  | 3     | 1h   | Optional (1st pass)        |
| **Validation**    | V.1-V.3  | 3     | 1h   | Must complete              |
| **Documentation** | D.1-D.2  | 2     | 30m  | Must complete              |
| **TOTAL**         | 25 tasks | 25    | 6.5h | **~4 hours critical path** |

---

## EXECUTION NOTES

### Recommended Order

1. **Start with Phase 1** (most impact, most visible)
2. **Immediately validate** (V.1, V.2, V.3) after each phase
3. **Phase 2 & 3** can run in parallel with Phase 1 validation
4. **Phase 4** can be deferred (nice-to-have)
5. **Documentation** at the end (D.1, D.2)

### Parallel Execution Possible

- **Wave 1**: Task 1.1, 1.2, 1.3 (independent file changes)
- **Wave 2**: Task 1.4, 1.5, 2.1-2.4 (can run while Wave 1 validates)
- **Wave 3**: Task 3.1-3.7 (after Wave 2)
- **Wave 4**: Task 4.1-4.3 (can run anytime)
- **Wave 5**: Validation tasks (V.1-V.3) after implementation
- **Wave 6**: Documentation (D.1-D.2)

### Blockers

- **None** — all tasks are independent or have clear dependency chains
- If build fails at any point, rollback to last commit and diagnose

### Rollback Strategy

```bash
# If everything breaks
git revert <commit-hash>

# If only some changes broke
git checkout -- landing-next/src/app/page.tsx  # etc.
```

### Testing Strategy

- **Unit**: TypeScript type-check passes
- **Integration**: Build succeeds (`npm run build`)
- **E2E**: Landing bifurcation test passes
- **Manual**: Open browser, verify visual consistency
- **SEO**: Validate meta tags with Google tool

---

_Tasks spec generated 2026-10-04 as operationalization of documentation-alignment requirements.md._
