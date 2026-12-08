# Landing Pages Strategy - Verified 2026-10-08

## Current Verified State

- The repository-root `vercel.json` selects `landing-next/` for install and build, with Next.js `.next` output.
- `landing-next/` uses the Next.js server runtime, not static export. Its local scripts use port 3000; the Express backend uses port 3002.
- The active root page is `landing-next/src/app/page.tsx`. Its public data flow is `NEXT_PUBLIC_API_URL` → Express `/api/v1/landing` → Rust `/api/landing`.
- **Segment ids are `families`, `enterprise`, `schools`, `government`, `healthcare`, `casino`, `retail`, `office`, `video-studio`, `tech-startups`, `web3`, and `esg`** (12+ verticales completas); the home-page hero and header react to the selected segment.
- `src/components/FamilyLanding.tsx` remains in the repository, but it is not selected by the root Vercel configuration.

The following August 2026 plan is preserved as historical context and is superseded by the verified state above.

## Historical Snapshot (Superseded)

## Current State

ByeBut Remix has **two landing page implementations**:

1. **`landing-next/`** (Next.js 16, port 3002) ✅ **ACTIVE**
   - Status: ✅ **Active and deployed** (August 2026)
   - Framework: Next.js 16.3.0 + React 19.2.8
   - Features: Static site generation, DashboardMockup, modern UI
   - Deploy: Vercel static export
   - **NO Supabase connection** (pure static site)
   - **NO backend** (redirects to /auth for auth flow)

1. **`src/components/FamilyLanding.tsx`** (React + Vite, port 3000)
   - Status: ⚠️ Legacy / Alternative
   - Framework: React 19.0.1 + TypeScript
   - Features: Multi-language (ES/EN/PT), SEO, animations
   - Size: ~815 lines, modular sections (Hero, Testimonials, FAQ, Pricing)

## Decision: **Single Landing Page Strategy (Updated August 2026)**

### ✅ CHOSEN: Next.js Landing (`landing-next/`)

**Rationale:**

- Modern Next.js 16 with App Router
- Static site generation for optimal performance
- Deployed to Vercel with CDN edge network
- Modern UI with DashboardMockup SVG components
- Better Lighthouse scores (static = fast)
- Separate build process (isolated from main app)

**Architecture:**

- **Static Site**: No backend, no database connections
- **Vercel Deploy**: Automatic via `output: "export"`
- **Port 3002**: Local development (no conflict with backend)
- **Auth Flow**: Redirects to `/auth` (handled by main app)

### ⚠️ LEGACY: React/Vite Landing (`src/components/FamilyLanding.tsx`)

**Status:**

- Kept as alternative/fallback
- Multi-language support (ES/EN/PT) - not in landing-next yet
- Can be used if i18n is needed urgently
- Consider for future migration if features are needed

## Implementation Plan

### ✅ COMPLETED (August 2026)

- [x] `landing-next/` is deployed to Vercel
- [x] Port conflict resolved (port 3002, no conflict with backend)
- [x] Documentation created: `LANDING_NEXT_ARCHITECTURE.md`
- [x] Prices updated to match server configuration ($4.16/mes annual)
- [x] All client components marked with "use client"

### Future Enhancements

- [ ] Add i18n support (ES/EN/PT) to landing-next
- [ ] Integrate CMS for dynamic content
- [ ] Add analytics (Google Analytics, Vercel Analytics)
- [ ] A/B testing with Vercel

## Landing Page Structure

### landing-next Components (Active)

````src/app/page.tsx (main container)
├── Header - Navigation with mobile menu
├── Hero - Hero with DashboardMockup + family SVG
├── Problem - Problem statement with 4 pain points
├── Solution - Architecture explanation + 2 DashboardMockups
├── Features - 4 feature cards with icons
├── Comparison - Comparison table vs competitors
├── Testimonials - User testimonials
├── Pricing - 3 pricing tiers (Free, Premium, Institutional)
├── FAQ - FAQ accordion
├── CTAFinal - Final CTA section
└── Footer - Footer with links

```text
### FamilyLanding Components (Legacy)

```FamilyLanding.tsx (main container)
├── FamilyHeroSection - Hero with CTA
├── FamilyPainPointsSection - Problem statement
├── FamilyTestimonialsSection - User testimonials
├── FamilyHowItWorksSection - Product walkthrough
├── FamilyFAQSection - FAQ with Schema.org
├── FamilyPricingSection - Pricing tiers
└── FamilyContactSection - Contact form

```text
### Key Features

- ✅ Multi-language (ES/EN/PT)
- ✅ Dark mode gradient background
- ✅ Mouse-tracking background effect
- ✅ SEO-optimized (Schema.org + OG tags)
- ✅ Responsive design (Tailwind CSS)
- ✅ CTA flows to Auth or Pricing

## Routing

### Current (Vite + React Router)

```GET /                → FamilyLanding
GET /features        → Features page
GET /pricing         → Pricing page
GET /docs            → Docs page
GET /auth            → Authentication

```text
### Future (Stable)

```GET /                → FamilyLanding (main entry point)
GET /auth            → Authentication
GET /dashboard       → Family dashboard (protected)
GET /privacy-center  → GDPR/Privacy controls
(all other routes via React Router)

```text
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
# Vite starts at [http://localhost:3100](http://localhost:3100)

```text
### Production

```bash
npm run build
# Builds to dist/

npm run preview
# Preview at [http://localhost:4173](http://localhost:4173)

```text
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
````
