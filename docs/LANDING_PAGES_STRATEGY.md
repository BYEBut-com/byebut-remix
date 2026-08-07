# Landing Pages Strategy - August 2026

## Current State

ByeBut Remix has **two landing page implementations**:

1. **`src/components/FamilyLanding.tsx`** (React + Vite, port 3000)
   - Status: ✅ Active and maintained
   - Framework: React 19.0.1 + TypeScript
   - Features: Multi-language (ES/EN/PT), SEO, animations
   - Size: ~815 lines, modular sections (Hero, Testimonials, FAQ, Pricing)

2. **`landing-next/`** (Next.js 16, port 3001)
   - Status: ⚠️ Separate project, port conflict with backend
   - Framework: Next.js 16.3.0 + React 19.2.8
   - Status: Unclear purpose - appears to be experimental/alternative

## Problem

- **Port Conflict**: `landing-next` uses port 3001 (same as backend)
- **Duplication**: Two separate landing implementations
- **Maintenance**: Double work for landing page updates
- **Deployment**: Unclear which landing is used in production

## Decision: **Single Landing Page Strategy**

### ✅ CHOSEN: React/Vite Landing (`src/components/FamilyLanding.tsx`)

**Rationale:**
- Already active and maintained
- Consistent with main Vite+React stack
- Well-structured with modular sections
- Multi-language support (ES/EN/PT)
- SEO-optimized (Schema.org, meta tags)
- Lower complexity (no separate build process)

### ❌ DEPRECATE: Next.js Landing (`landing-next/`)

**Actions:**
1. Archive `landing-next/` to `landing-next/.DEPRECATED/` or remove
2. Update all documentation to reference Vite landing
3. Simplify deployment (one less process to manage)
4. Update `.gitignore` if archiving

## Implementation Plan

### Phase 1: Audit (Week 1)
- [ ] Check if `landing-next/` is deployed anywhere
- [ ] Verify no routes point to `landing-next/` build
- [ ] Review analytics to see which landing gets traffic

### Phase 2: Consolidation (Week 2)
- [ ] Copy any unique features from `landing-next/` to `FamilyLanding.tsx`
- [ ] Archive `landing-next/` with clear deprecation notice
- [ ] Update CI/CD to remove `landing-next/` builds

### Phase 3: Cleanup (Week 3)
- [ ] Update all documentation references
- [ ] Add migration guide for anyone using `landing-next/`
- [ ] Remove from deployment pipelines

## Landing Page Structure

### FamilyLanding Components

```
FamilyLanding.tsx (main container)
├── FamilyHeroSection - Hero with CTA
├── FamilyPainPointsSection - Problem statement
├── FamilyTestimonialsSection - User testimonials
├── FamilyHowItWorksSection - Product walkthrough
├── FamilyFAQSection - FAQ with Schema.org
├── FamilyPricingSection - Pricing tiers
└── FamilyContactSection - Contact form
```

### Key Features
- ✅ Multi-language (ES/EN/PT)
- ✅ Dark mode gradient background
- ✅ Mouse-tracking background effect
- ✅ SEO-optimized (Schema.org + OG tags)
- ✅ Responsive design (Tailwind CSS)
- ✅ CTA flows to Auth or Pricing

## Routing

### Current (Vite + React Router)
```
GET /                → FamilyLanding
GET /features        → Features page
GET /pricing         → Pricing page
GET /docs            → Docs page
GET /auth            → Authentication
```

### Future (Stable)
```
GET /                → FamilyLanding (main entry point)
GET /auth            → Authentication
GET /dashboard       → Family dashboard (protected)
GET /privacy-center  → GDPR/Privacy controls
(all other routes via React Router)
```

## SEO Considerations

The current `FamilyLanding.tsx` includes:
- ✅ Meta tags (title, description, OG tags)
- ✅ Schema.org FAQPage structured data
- ✅ Schema.org SoftwareApplication data
- ✅ Canonical URLs
- ✅ Multilingual hreflang (future)
- ✅ Keyword optimization for "bienestar digital", "parenting app"

## Performance

### Bundle Size
- Vite React landing: ~50-60 KB gzipped (including React)
- Lazy-loaded sections: Minimal impact on TTI

### Lighthouse Scores (Target)
- Performance: 90+
- Accessibility: 95+
- Best Practices: 95+
- SEO: 100

## Migration from Next.js

If `landing-next/` has custom features not in `FamilyLanding.tsx`:

1. **Extract** unique features/sections
2. **Port** to React components in `src/components/`
3. **Test** locally with `npm run dev`
4. **Deploy** via existing Vite build pipeline

## Deployment

### Development
```bash
npm run dev
# Vite starts at http://localhost:3000
```

### Production
```bash
npm run build
# Builds to dist/
npm run preview
# Preview at http://localhost:4173
```

### Vercel Deployment
- Single deployment: ByeBut main app
- No separate `landing-next/` build needed
- Automatic via `main` branch push

## References

- Current Landing: `src/components/FamilyLanding.tsx`
- Landing Sections: `src/components/` (FamilyHeroSection, etc.)
- Routing: `src/components/layout/AppRouter.tsx`
- Translations: `src/lib/translations.ts`

## Questions?

Contact: @dev-team
Date: August 2026
Approved: Architecture Review Board
