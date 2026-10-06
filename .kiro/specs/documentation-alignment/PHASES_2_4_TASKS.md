# Fases 2-4: Tareas Coordinadas

**Para ejecutar después de FASE 1 (CRITICAL) se complete**

---

## FASE 2: HIGH (4 tasks, ~1 hora)

### Task 2.1: Update byebut-pwa metadata (PWA)

**File**: `byebut-pwa/app/layout.tsx` + `byebut-pwa/app/page.tsx`
**Changes**:

```typescript
// layout.tsx
title: 'ByeBut - Control Dashboard'; // was: 'ByeBut - Parent Dashboard'
description: 'Gestiona dispositivos, límites de uso y bienestar digital'; // was: 'Control parental para familias'

// page.tsx home intro
('Tu plataforma de control y bienestar digital'); // was: "Control parental para familias"
```

**Validation**: npm run type-check in byebut-pwa

---

### Task 2.2: Update AGENTS.md propósito (línea 89)

**File**: `AGENTS.md`
**Current (Line 89)**:

```
Implementás código de producción en un monorepo fullstack (Next.js + Express + Rust + Python)
que construye un sistema de control parental y bienestar digital.
```

**New**:

```
Implementás código de producción en un monorepo fullstack (Next.js + Express + Rust + Python)
que construye una plataforma de bienestar digital y control de uso para familias, empresas y escuelas,
con módulo opcional de medición de impacto ambiental ESG.
```

**Validation**: grep "familias, empresas y escuelas" AGENTS.md

---

### Task 2.3: Update server/README.md intro

**File**: `server/README.md`
**Update intro (lines 1-5)** to include multi-segment and optional ESG

---

### Task 2.4: Update .github/copilot-instructions.md

**File**: `.github/copilot-instructions.md`
**Changes**:

- Update product description section
- Add reference to PRODUCT_VISION.md as source of truth
- Include multi-segment positioning

---

## FASE 3: MEDIUM (7 tasks, ~1.5 horas)

### Task 3.1: Update EcosystemShowcase categories

**File**: `landing-next/src/components/sections/EcosystemShowcase.tsx`
**Changes**:

```typescript
// OLD
const PRODUCT_CATEGORIES = ['Bienestar Digital', 'Sostenibilidad', 'Impacto Medible'];

// NEW
const PRODUCT_CATEGORIES = ['Para Familias', 'Para Empresas', 'Para Escuelas', 'Diferenciadores'];
```

- Reorganize products under new categories
- Move ESG to "Diferenciadores"

---

### Task 3.2: Make HeroPremium neutral

**File**: `landing-next/src/components/sections/HeroPremium.tsx`
**Changes**:

```typescript
interface HeroPremiumProps {
  segment?: 'families' | 'enterprise' | 'schools' | null;
}

export default function HeroPremium({ segment = null }: HeroPremiumProps) {
  // Default copy when segment is null (neutral):
  // "ByeBut te ayuda a gestionar el bienestar digital en tu contexto"
  // Add CTA: "¿Eres una familia, empresa, o escuela? Selecciona tu opción →"
}
```

---

### Task 3.3: Make BenefitsPremium contextual

**File**: `landing-next/src/components/sections/BenefitsPremium.tsx`
**Changes**:

- Add `segment` prop
- Conditional rendering per segment
- Neutral benefits when segment is null

---

### Task 3.4: Verify segment-specific pages

**Files**:

- `landing-next/src/app/companies/page.tsx` — verify enterprise focus
- `landing-next/src/app/schools/page.tsx` — verify education focus (if exists)
- `landing-next/src/app/contact/page.tsx` — verify segment selection

**Validation**: grep to ensure no families-only language in /companies

---

### Task 3.5: Update SOURCE_OF_TRUTH.md

**File**: `docs/SOURCE_OF_TRUTH.md`
**Changes**:

- Find ESG section
- Update from "Calculated in Rust" (future perfect) to "ROADMAP Q4 2026"
- Mark as not blocking MVP (31/08/2026)

---

### Task 3.6: Create decisions document

**File**: `.harness/trace/decisions/doc-alignment-audit-resolution.md` (CREATE)
**Content**:

- Summary of changes
- 5 key decisions documented
- Audit findings table
- Consistency rules
- Future maintenance notes

---

### Task 3.7: Publish PRODUCT_VISION.md as source of truth

**File**: `README.md` (add link after headline)
**Add**:

```markdown
**For detailed information on segments, architecture, and roadmap, see [PRODUCT_VISION.md](docs/PRODUCT_VISION.md).**
```

---

## FASE 4: LOW (3 tasks, ~1 hora) — OPCIONAL

### Task 4.1: Bifurcate /resources

**Files**:

- `landing-next/src/app/resources/page.tsx` (NEW: neutral index)
- `landing-next/src/app/resources/families/page.tsx` (from old /resources)
- `landing-next/src/app/resources/enterprise/page.tsx` (NEW)
- `landing-next/src/app/resources/schools/page.tsx` (NEW or roadmap note)

---

### Task 4.2: Bifurcate /blog

**Files**:

- `landing-next/src/app/blog/page.tsx` (NEW: neutral index)
- Segment-specific blog routes

---

### Task 4.3: Bifurcate /community

**Files**:

- `landing-next/src/app/community/page.tsx` (NEW: neutral index)
- Segment-specific community routes

---

## VALIDATION & DOCUMENTATION (5 tasks, ~1.5 horas)

### Task V.1: Full build + lint + type-check validation

```bash
cd landing-next
npm run type-check && npm run lint && npm run build

cd ../byebut-pwa
npm run type-check && npm run lint && npm run build

cd ../server
npm run type-check
```

**All MUST pass**

---

### Task V.2: E2E landing bifurcation test

- User lands on `/`
- Sees segment selector (Familia | Empresa | Escuela)
- Clicks each option
- Page content updates
- ESG toggle works
- No console errors

---

### Task V.3: SEO meta tags validation

- Title <60 chars ✓
- Description <160 chars ✓
- Title includes "Bienestar Digital" ✓
- Description includes all 3 segments ✓
- Keywords correct ✓
- No "carbon" in title ✓
- Structured data valid JSON-LD ✓

---

### Task D.1: Update CHANGELOG.md

**Create or update** CHANGELOG.md with:

- Date
- Summary: "Documentation alignment: multi-segment positioning"
- Files changed (list of 20+ files)
- Fixes: "Resolves 50 documentation inconsistencies"

---

### Task D.2: Create audit consistency script

**File**: `scripts/audit-consistency.sh` (or `.ps1` for Windows)
**Purpose**: Monthly consistency check to prevent future drifts
**Checks**:

1. README mentions "Bienestar Digital"
2. Meta tags multi-segmento
3. Landing NOT hardcoded to families
4. ESG marked as optional
5. No families-only language in /companies
6. PRODUCT_VISION.md linked from README

---

## ACCEPTANCE CRITERIA — GLOBAL

### Build

- [⏳] npm run build in landing-next: SUCCESS
- [⏳] npm run build in byebut-pwa: SUCCESS
- [⏳] npm run type-check: PASS (all projects)
- [⏳] npm run lint: PASS (all projects)

### Content

- [⏳] README headline correct
- [⏳] Meta tags multi-segmento
- [⏳] Landing bifurcation functional
- [⏳] About page multi-segment
- [⏳] 50/50 audit findings resolved

### Code Quality

- [⏳] Zero TODOs/FIXMEs (deuda técnica)
- [⏳] Zero console.log in production code
- [⏳] Zero broken links (404s)
- [⏳] Zero type:any without justification

### Testing

- [⏳] E2E landing test PASS
- [⏳] SEO validation PASS
- [⏳] All AC-1 through AC-8 satisfied

---

## EXECUTION ORDER

**Sequential**:

1. FASE 2 (HIGH) → must complete before FASE 3
2. FASE 3 (MEDIUM) → must complete before VALIDATION
3. FASE 4 (LOW) → can run in parallel with FASE 3
4. VALIDATION → must complete before DOCUMENTATION
5. DOCUMENTATION → final step

**Parallel possible**:

- Tasks within same phase (if no dependencies)

**Timeline**:

- FASE 2: 1h
- FASE 3: 1.5h
- FASE 4: 1h (optional)
- VALIDATION: 1h
- DOCUMENTATION: 30m
- **TOTAL: 5h (without FASE 4) or 6h (with FASE 4)**

---

_Para ejecutar cuando FASE 1 se complete._
