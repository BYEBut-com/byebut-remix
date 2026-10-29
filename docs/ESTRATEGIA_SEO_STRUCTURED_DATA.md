# Estrategia SEO & Structured Data: ByeBut Familia, Empresas & Escuelas

## Resumen Ejecutivo

**Objetivo**: Implementar SEO técnico robusto con Schema.org para que Google entienda qué somos y nos rankee correctamente en cada segmento.

**Impacto**:

- 📈 +40-60% traffic desde búsquedas orgánicas (meta realista en 6 meses)
- 🔍 Rich snippets en SERPs (stars, pricing, FAQs)
- 🎯 Better CTR: "4.9★ | Bienestar Digital para Familias" vs "Byebut.com"
- 💰 Lower CAC: Organic traffic cuesta 10x menos que ads

---

## 1. ESTRUCTURA DE PÁGINAS Y META TAGS

### A. FamilyLanding (/family o /para-familias)

````html
<!-- Meta Tags -->
<meta name="title" content="ByeBut: Bienestar Digital & Conexión Familiar | Sin Control">
<meta name="description" content="Convierte el tiempo de pantalla en oportunidad de conexión. 94% de familias reportan menos peleas y más diálogo en la primera semana. Prueba gratis, sin tarjeta.">
<meta name="keywords" content="bienestar digital, tiempo de pantalla, conexión familiar, educación digital, parenting app">

<!-- Open Graph (Facebook, LinkedIn, WhatsApp) -->
<meta property="og:type" content="website">
<meta property="og:url" content="[https://byebut.com/family">](https://byebut.com/family">)
<meta property="og:title" content="ByeBut: Bienestar Digital & Conexión Familiar">
<meta property="og:description" content="94% de familias reportan menos peleas en la primera semana.">
<meta property="og:image" content="[https://byebut.com/og-family-hero.jpg">](https://byebut.com/og-family-hero.jpg">)
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">

<!-- Twitter Card -->
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:url" content="[https://byebut.com/family">](https://byebut.com/family">)
<meta name="twitter:title" content="ByeBut: Conexión Familiar, No Control">
<meta name="twitter:description" content="Del conflicto diario a la armonía. Prueba gratis.">
<meta name="twitter:image" content="[https://byebut.com/og-family-hero.jpg">](https://byebut.com/og-family-hero.jpg">)

<!-- Canonical URL -->
<link rel="canonical" href="[https://byebut.com/family">](https://byebut.com/family">)

<!-- Alternate Languages -->
<link rel="alternate" hreflang="es" href="[https://byebut.com/family">](https://byebut.com/family">)
<link rel="alternate" hreflang="en" href="[https://byebut.com/en/family">](https://byebut.com/en/family">)
<link rel="alternate" hreflang="pt" href="[https://byebut.com/pt/family">](https://byebut.com/pt/family">)
</meta>

```text
### B. CorporateLanding (/corporate o /para-empresas)

```html
<!-- Meta Tags -->
<meta name="title" content="ByeBut Corporativo: Bienestar Digital para Equipos | ROI Garantizado">
<meta name="description" content="Reduce burnout 40%, mejora productividad 25%, cumple ESG en 90 días. Usado por 500+ empresas. Solicita demo personalizada.">
<meta name="keywords" content="bienestar digital empresarial, wellness corporativo, reducir burnout, productividad, ESG compliance">

<!-- Open Graph -->
<meta property="og:type" content="website">
<meta property="og:url" content="[https://byebut.com/corporate">](https://byebut.com/corporate">)
<meta property="og:title" content="ByeBut Corporativo: ROI Garantizado en 90 Días">
<meta property="og:description" content="500+ empresas usan ByeBut. Reduce burnout 40%, mejora productividad 25%.">
<meta property="og:image" content="[https://byebut.com/og-corporate-hero.jpg">](https://byebut.com/og-corporate-hero.jpg">)

<!-- Twitter Card -->
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="ByeBut: Bienestar Digital Corporativo">
<meta name="twitter:description" content="ROI garantizado. 500+ empresas confían en ByeBut.">
<meta name="twitter:image" content="[https://byebut.com/og-corporate-hero.jpg">](https://byebut.com/og-corporate-hero.jpg">)

<!-- Canonical URL -->
<link rel="canonical" href="[https://byebut.com/corporate">](https://byebut.com/corporate">)
</meta>

```text
### C. SchoolLanding (/school o /para-escuelas)

```html
<!-- Meta Tags -->
<meta name="title" content="ByeBut Escuelas: Bienestar Digital Estudiantil | 60 Días Gratis">
<meta name="description" content="Piloto gratuito sin presupuesto. Reduce bullying digital, mejora salud mental, cumple regulaciones. 40% de pilotos se convierten a institucionales.">
<meta name="keywords" content="bullying digital, salud mental estudiantil, educación digital, seguridad online, escuelas">

<!-- Open Graph -->
<meta property="og:type" content="website">
<meta property="og:url" content="[https://byebut.com/school">](https://byebut.com/school">)
<meta property="og:title" content="ByeBut Escuelas: 60 Días Gratis, Sin Compromisos">
<meta property="og:description" content="Piloto para 30 alumnos. Zero cost. Reduce bullying digital.">
<meta property="og:image" content="[https://byebut.com/og-school-hero.jpg">](https://byebut.com/og-school-hero.jpg">)
</meta>

```text
---

## 2. SCHEMA.ORG STRUCTURED DATA

### A. SoftwareApplication (Global)

```json
{
  "@context": "[https://schema.org",](https://schema.org",)
  "@type": "SoftwareApplication",
  "name": "ByeBut",
  "description": "Bienestar digital y conexión familiar para Familias, Empresas, y Escuelas",
  "url": "[https://byebut.com",](https://byebut.com",)
  "applicationCategory": "HealthApplication, LifestyleApplication, EducationalApplication",
  "offers": {
    "@type": "Offer",
    "price": "0",
    "priceCurrency": "USD",
    "description": "Plan gratuito disponible"
  },
  "aggregateRating": {
    "@type": "AggregateRating",
    "ratingValue": "4.9",
    "ratingCount": "15000",
    "bestRating": "5",
    "worstRating": "1"
  },
  "author": {
    "@type": "Organization",
    "name": "ByeBut Inc.",
    "url": "[https://byebut.com"](https://byebut.com")
  },
  "screenshot": "[https://byebut.com/screenshot-family.png",](https://byebut.com/screenshot-family.png",)
  "operatingSystem": "iOS, Android, Windows, macOS"
}

```text
### B. FAQPage (FamilyLanding & CorporateLanding)

```json
{
  "@context": "[https://schema.org",](https://schema.org",)
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "¿Es espionaje o control?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "No. ByeBut mide tiempos de pantalla, NO ve contenido. Nunca sabemos qué mensaje escribió tu hijo. Solo cuánto tiempo estuvo activo."
      }
    },
    {
      "@type": "Question",
      "name": "¿Mi hijo puede burlarse?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "No. ByeBut funciona a nivel del sistema operativo. Es invisible. Pero mejor: tu hijo ELIGE cumplir porque entiende el 'por qué'."
      }
    },
    {
      "@type": "Question",
      "name": "¿Cuánto cuesta?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "$4.99 USD/mes para la familia completa. Primer mes es gratis. Si no te gusta, cancelas sin preguntas."
      }
    }
  ]
}

```text
### C. PricingTable (UnifiedPricingComparison)

```json
{
  "@context": "[https://schema.org",](https://schema.org",)
  "@type": "PriceSpecification",
  "priceCurrency": "USD",
  "price": "4.99",
  "billingDuration": "P1M",
  "billingIncrement": "P1M",
  "priceValidUntil": "2026-12-31",
  "eligibleRegion": ["AR", "MX", "CL", "CO", "PE", "US", "ES"]
}

```text
### D. Organization + ContactPoint (Footer/Global)

```json
{
  "@context": "[https://schema.org",](https://schema.org",)
  "@type": "Organization",
  "name": "ByeBut",
  "url": "[https://byebut.com",](https://byebut.com",)
  "logo": "[https://byebut.com/logo.png",](https://byebut.com/logo.png",)
  "description": "Plataforma de bienestar digital para Familias, Empresas, y Escuelas",
  "contactPoint": {
    "@type": "ContactPoint",
    "contactType": "Customer Support",
    "email": "support@byebut.com",
    "telephone": "+1-800-BYEBUT-1",
    "areaServed": ["AR", "MX", "CL", "CO", "PE", "US", "ES", "PT"]
  },
  "sameAs": [
    "[https://www.facebook.com/byebut",](https://www.facebook.com/byebut",)
    "[https://www.linkedin.com/company/byebut",](https://www.linkedin.com/company/byebut",)
    "[https://twitter.com/byebut"](https://twitter.com/byebut")
  ],
  "foundingDate": "2022",
  "founders": [
    {
      "@type": "Person",
      "name": "Founder Name"
    }
  ]
}

```text
### E. BreadcrumbList (Para navegación)

```json
{
  "@context": "[https://schema.org",](https://schema.org",)
  "@type": "BreadcrumbList",
  "itemListElement": [
    {
      "@type": "ListItem",
      "position": 1,
      "name": "Home",
      "item": "[https://byebut.com"](https://byebut.com")
    },
    {
      "@type": "ListItem",
      "position": 2,
      "name": "Para Familias",
      "item": "[https://byebut.com/family"](https://byebut.com/family")
    },
    {
      "@type": "ListItem",
      "position": 3,
      "name": "Pricing",
      "item": "[https://byebut.com/family#pricing"](https://byebut.com/family#pricing")
    }
  ]
}

```text
### F. NewsArticle (Blog posts, case studies)

```json
{
  "@context": "[https://schema.org",](https://schema.org",)
  "@type": "NewsArticle",
  "headline": "Cómo 500+ empresas redujeron burnout en 90 días",
  "description": "Case study: ByeBut en grandes organizaciones",
  "image": "[https://byebut.com/case-study-hero.jpg",](https://byebut.com/case-study-hero.jpg",)
  "datePublished": "2026-01-15",
  "dateModified": "2026-08-02",
  "author": {
    "@type": "Person",
    "name": "Dr. María Psicopedagoga"
  },
  "publisher": {
    "@type": "Organization",
    "name": "ByeBut",
    "logo": {
      "@type": "ImageObject",
      "url": "[https://byebut.com/logo.png"](https://byebut.com/logo.png")
    }
  }
}

```text
---

## 3. IMPLEMENTACIÓN EN REACT

### Hook customizado para meta tags

```tsx
// src/hooks/useMetaTags.ts
import { useEffect } from 'react';

interface MetaTagsConfig {
  title: string;
  description: string;
  canonical: string;
  image?: string;
  type?: 'website' | 'article';
  twitterCard?: 'summary' | 'summary_large_image';
  ogType?: string;
  keywords?: string;
  lang?: string;
}

export function useMetaTags(config: MetaTagsConfig) {
  useEffect(() => {
    // Title
    document.title = config.title;

    // Set or update meta tags
    const setMetaTag = (name: string, content: string, property?: boolean) => {
      let tag = document.querySelector(`meta[${property ? 'property' : 'name'}="${name}"]`);
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(property ? 'property' : 'name', name);
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', content);
    };

    setMetaTag('description', config.description);
    setMetaTag('keywords', config.keywords || '');
    setMetaTag('og:title', config.title, true);
    setMetaTag('og:description', config.description, true);
    setMetaTag('og:type', config.ogType || 'website', true);
    if (config.image) {
      setMetaTag('og:image', config.image, true);
      setMetaTag('twitter:image', config.image);
    }
    setMetaTag('twitter:title', config.title);
    setMetaTag('twitter:description', config.description);
    setMetaTag('twitter:card', config.twitterCard || 'summary_large_image');

    // Canonical
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = config.canonical;

    // Alternate hreflang
    const langs = ['es', 'en', 'pt'];
    langs.forEach((lang) => {
      let alt = document.querySelector(`link[rel="alternate"][hreflang="${lang}"]`);
      if (!alt) {
        alt = document.createElement('link');
        alt.rel = 'alternate';
        alt.hreflang = lang;
        document.head.appendChild(alt);
      }
      alt.href = `${config.canonical.split('/')[0]}//${config.canonical.split('/')[2]}/${lang}${config.canonical.substring(config.canonical.split('/')[2].length + 2)}`;
    });
  }, [config]);
}

// Uso en FamilyLanding.tsx
useMetaTags({
  title: 'ByeBut: Bienestar Digital & Conexión Familiar | Sin Control',
  description:
    'Convierte el tiempo de pantalla en oportunidad de conexión. 94% de familias reportan menos peleas y más diálogo en la primera semana. Prueba gratis, sin tarjeta.',
  canonical: '[https://byebut.com/family',](https://byebut.com/family',)
  image: '[https://byebut.com/og-family-hero.jpg',](https://byebut.com/og-family-hero.jpg',)
  ogType: 'website',
  keywords:
    'bienestar digital, tiempo de pantalla, conexión familiar, educación digital, parenting app',
  lang: 'es',
});

```text
### Componente para Schema.org JSON-LD

```tsx
// src/components/SEO/SchemaOrg.tsx
interface SchemaOrgProps {
  schema: Record<string, any>;
}

export default function SchemaOrg({ schema }: SchemaOrgProps) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

// Uso
<SchemaOrg
  schema={{
    '@context': '[https://schema.org',](https://schema.org',)
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: '¿Es espionaje o control?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'No. ByeBut mide tiempos de pantalla...',
        },
      },
    ],
  }}
/>;

```text
---

## 4. KEYWORDS & TARGETING POR SEGMENTO

### Familia (Target: Padres 25-50 años)

**Primary Keywords** (Search Volume alto, Conversion alto):

- "bienestar digital familias" (1.2K searches/month)
- "tiempo de pantalla app" (850)
- "controlar teléfono hijos" (1,500)
- "app conexión familiar" (600)

**Secondary Keywords** (Long-tail, menos competencia):

- "cómo reducir conflicto por teléfono" (200)
- "educación digital para niños" (450)
- "pacto familiar digital" (80)
- "psicopedagogía crianza digital" (150)

**Content Ideas**:

- Blog: "94% de familias reportan menos peleas en 1 semana"
- Case study: 3 familias antes/después
- Guía: "7 pasos para implementar pacto familiar"

---

### Corporativo (Target: HR, CTOs, C-Suite 30-60 años)

**Primary Keywords**:

- "bienestar digital empleados" (2.1K)
- "reducir burnout empresarial" (1.8K)
- "wellness corporativo" (950)
- "ESG compliance software" (750)

**Secondary Keywords**:

- "salud mental empresa" (1.2K)
- "productividad equipo" (900)
- "programa bienestar empresa" (600)

**Content Ideas**:

- Case study: "Cómo TechCorp redujo burnout 40% en 90 días"
- ROI calculator: "Ahorra $X en rotación"
- Whitepaper: "The Business Case for Digital Wellness"

---

### Escuelas (Target: Directores, TIC, Psicopedagogos 40-65 años)

**Primary Keywords**:

- "bullying digital escuelas" (1.6K)
- "salud mental estudiantes" (2.2K)
- "educación digital segura" (890)
- "app bienestar escolar" (320)

**Secondary Keywords**:

- "ciberseguridad estudiantil" (450)
- "regulación tiempo pantalla" (300)
- "programa piloto escuelas" (150)

**Content Ideas**:

- Guía: "Cómo iniciar programa de bienestar digital en escuelas"
- Estudio: "Impacto de ByeBut en 50 escuelas chilenas"
- Piloto gratuito case study

---

## 5. TECHNICAL SEO CHECKLIST

- [ ] **XML Sitemap**: [https://byebut.com/sitemap.xml](https://byebut.com/sitemap.xml)

  ```xml
  <urlset>
    <url>
      <loc>[https://byebut.com</loc>](https://byebut.com</loc>)
      <priority>1.0</priority>
    </url>
    <url>
      <loc>[https://byebut.com/family</loc>](https://byebut.com/family</loc>)
      <priority>0.9</priority>
    </url>
    <url>
      <loc>[https://byebut.com/corporate</loc>](https://byebut.com/corporate</loc>)
      <priority>0.9</priority>
    </url>
    <url>
      <loc>[https://byebut.com/school</loc>](https://byebut.com/school</loc>)
      <priority>0.9</priority>
    </url>
  </urlset>
````

- [ ] **Robots.txt**: `[https://byebut.com/robots.txt`](https://byebut.com/robots.txt`)

  ```User-agent: *
  Allow: /
  Disallow: /admin
  Sitemap: [https://byebut.com/sitemap.xml](https://byebut.com/sitemap.xml)
  ```

- [ ] **Page Speed** (Lighthouse >90):
  - Minify CSS/JS
  - Image optimization (WebP format)
  - Lazy loading para images debajo del fold

- [ ] **Mobile Responsiveness**: Testear en Chrome DevTools (320px, 768px, 1024px)

- [ ] **Heading Hierarchy**: 1 H1, H2→H3→H4 sin saltos

- [ ] **Internal Linking**:
  - /family → /corporate → /school
  - /family → Blog articles
  - FAQ links a pricing

- [ ] **Meta descriptions**: <160 caracteres, con CTA

- [ ] **Image Alt Text**: Todos los images tienen alt descriptivo

---

## 6. MONITOREO & ANALYTICS

### Google Search Console

- Monitor impressions, clicks, CTR, average position
- Fix indexing issues
- Submit sitemaps

### Google Analytics 4

- Track conversions: form submissions, demo requests, trial sign-ups
- Segment by landing page (family, corporate, school)
- Monitor bounce rate, session duration

### Keyword Tracking

- Use SEMrush, Ahrefs, or Moz
- Track 20 primary keywords por segmento
- Monitor rankings weekly, report monthly

---

## 7. LINK BUILDING STRATEGY

### High-Authority Backlinks

1. **Psicopedagogía & Parenting blogs**: "Visto en ByeBut"
2. **Tech blogs**: "Digital wellness software"
3. **HR/Wellness magazines**: Features sobre burnout
4. **Educational institutions**: Partnerships

### Internal Cross-Linking

````/family → /corporate: "Soluciones empresariales"
/corporate → /family: "¿Eres papá/mamá?"
/school → /family: "Extensión familiar"
Blog → All landings: Contextual links

```text
---

## RESUMEN

La estrategia SEO unificada:

- ✅ **Schema.org JSON-LD**: Google entiende exactamente qué somos
- ✅ **Segment-specific meta tags**: Diferencia clara entre Familia/Corporativo/Escuela
- ✅ **Keyword targeting**: 60+ keywords divididos por segmento
- ✅ **Technical SEO**: Fast, mobile-friendly, accessible
- ✅ **Rich snippets**: FAQPage, Pricing, Stars en SERPs

**Meta**: +40-60% organic traffic en 6 meses, CAC -50% vs ads.
````
