# Landing-Next Architecture - Verified 2026-10-08

## Current Verified State

- The repository-root `vercel.json` builds from `landing-next/` and serves the Next.js `.next` output. `next.config.ts` does not enable static export.
- The local Next.js development and production scripts use port 3000; Express uses port 3002.
- The public home page composes the segmented header, hero, segment selector, quiz, impact metrics, benefits, optional ESG calculator, pricing, and footer.
- **The supported public segments are `families`, `enterprise`, `schools`, `government`, `healthcare`, `casino`, `retail`, `office`, `video-studio`, `tech-startups`, `web3`, and `esg`** (12+ verticales completas). Selecting one updates the header, hero, social proof, pricing, and footer.
- Public metrics and ESG calculations use `NEXT_PUBLIC_API_URL` and the Express `/api/v1/landing` routes. Express proxies to Rust at `/api/landing`; unavailable services return `503` rather than simulated community metrics.
- Pricing and marketing copy remain code-defined. Dynamic impact metrics and ESG calculations come from the backend.

The material below is an August 2026 snapshot and is retained only as history. Use the verified state above for current implementation and deployment decisions.

## Historical Snapshot (Superseded)

## Overview

`landing-next/` es la landing page moderna de ByeBut, construida con Next.js 16 y configurada como **sitio estático** para deploy en Vercel.

## Stack Tecnológico

- **Framework**: Next.js 16.3.0 (App Router)
- **React**: 19.2.8
- **Styling**: Tailwind CSS 4.1.14
- **TypeScript**: 5.8.3
- **Build**: Static Site Generation (SSG) via `output: "export"`

## Conexiones con Servicios Cloud

### ❌ NO tiene conexión con Supabase

La landing-next **NO se conecta a Supabase** ni a ninguna base de datos. Es un sitio estático puro.

- No hay variables de entorno de Supabase
- No hay imports de `@supabase/supabase-js`
- No hay llamadas a API de Supabase
- Todos los datos son estáticos (hardcoded en componentes)

### ✅ Configurada para Vercel

La landing-next está optimizada para deploy en Vercel:

**Configuración en `next.config.ts`:**

````typescript
const nextConfig: NextConfig = {
  output: 'export', // Genera archivos estáticos HTML/CSS/JS
  assetPrefix: '', // Prefijo de assets para CDN
  images: {
    unoptimized: true, // Deshabilita optimización de imágenes (requiere servidor)
  },
  trailingSlash: false,
};

```text
**Configuración en `vercel.json`:**

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "out",
  "framework": null
}

```text
### ❌ NO tiene backend ni cloud functions

- No hay API routes
- No hay server-side rendering dinámico
- No hay edge functions
- Todo es client-side rendering estático

## Arquitectura de Componentes

### Estructura Principal (`src/app/page.tsx`)

```typescript
export default function LandingPage() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <Problem />
        <Solution />
        <Features />
        <Comparison />
        <Testimonials />
        <Pricing />
        <FAQ />
        <CTAFinal />
      </main>
      <Footer />
    </>
  );
}

```text
### Componentes con Interactividad (Client Components)

Los siguientes componentes tienen `"use client"` para permitir interactividad:

1. **Button.tsx** - Botones con onClick handlers
2. **Hero.tsx** - Botones de CTA con navegación
3. **Pricing.tsx** - Toggle de facturación anual/mensual
4. **FAQ.tsx** - Acordeón de preguntas frecuentes
5. **CTAFinal.tsx** - Botones de CTA finales
6. **Header.tsx** - Menú móvil responsive

### Componentes Visuales

- **DashboardMockup.tsx** - SVG del dashboard con monitor, estadísticas, gráficos
- **ScrollReveal.tsx** - Animaciones de scroll
- **FloatingParticles.tsx** - Partículas animadas en background

## Flujo de Autenticación

La landing tiene botones que redirigen a `/auth`:

```typescript
const handleAuthRedirect = () => {
  const appUrl =
    typeof window !== 'undefined' && window.location.hostname === 'localhost'
      ? '[http://localhost:3100/auth'](http://localhost:3100/auth') // Redirige al app principal en dev
      : '/auth'; // Redirige al mismo dominio en prod
  window.location.href = appUrl;
};

```text
**IMPORTANTE**: En producción, esto redirige a `/auth` en el mismo dominio. La landing NO maneja autenticación, solo redirige al app principal.

## Deploy en Vercel

### Build Process

```bash
cd landing-next
npm run build
# Genera archivos estáticos en directorio "out/"

```text
### Deploy Automático

Vercel detecta automáticamente:

- Framework: Next.js
- Output Directory: `out/`
- Build Command: `npm run build`

### Configuración de Dominio

El dominio `byebut.com` está configurado en Cloudflare → Vercel:

- **A record**: `byebut.com` → IPs de Vercel
- **CNAME**: `www` → `byebut.vercel.app`
- **Proxy**: Cloudflare (nube naranja 🟠)

## Datos Estáticos

### Precios (Hardcoded)

Los precios están en `src/components/sections/Pricing.tsx`:

```typescript
// Premium Familiar
${isAnnual ? "4.16" : "5.99"} /mes
// Anual: $49.99/año
// Mensual: $5.99/mes

```text
**NOTA**: Estos precios deben coincidir con la configuración del servidor:

- `server/config/pricing.ts`
- `src/lib/pricing.ts`

### Características (Hardcoded)

Todas las features y beneficios están hardcoded en arrays dentro de cada componente:

- `freeFeatures[]` en Pricing.tsx
- `familyFeatures[]` en Pricing.tsx
- `institutionalFeatures[]` en Pricing.tsx
- `features[]` en Features.tsx

## Limitaciones

### ❌ Sin Conexión a Backend

- No puede hacer llamadas a APIs externas
- No puede acceder a base de datos
- No puede hacer autenticación real
- Solo redirige al app principal para acciones dinámicas

### ❌ Sin Datos Dinámicos

- Precios son estáticos (requieren rebuild para cambiar)
- Features son estáticas
- No hay CMS integrado

### ❌ Sin Analytics Integrado

- No hay Google Analytics
- No hay tracking de eventos
- Solo lo que agregue Vercel Analytics (si se configura)

## Ventajas

### ✅ Performance

- Sitio estático = carga instantánea
- No hay cold starts
- CDN de Vercel edge network
- Lighthouse scores altos (90+)

### ✅ Seguridad

- No hay backend que atacar
- No hay database connections
- No hay secrets en el código
- Solo HTML/CSS/JS estáticos

### ✅ Costo

- Deploy gratuito en Vercel (plan hobby)
- No hay costos de backend
- No hay costos de database

## Comparación con App Principal

| Aspecto       | landing-next          | App Principal (src/)    |
| ------------- | --------------------- | ----------------------- |
| **Framework** | Next.js 16            | React 19 + Vite         |
| **Port**      | 3002                  | 3000                    |
| **Backend**   | ❌ No                 | ✅ Yes (Express)        |
| **Supabase**  | ❌ No                 | ✅ Yes                  |
| **Auth**      | ❌ Redirige a /auth   | ✅ Real auth flow       |
| **Database**  | ❌ No                 | ✅ Yes (PostgreSQL)     |
| **Deploy**    | Vercel estático       | Vercel + Railway        |
| **Datos**     | Estáticos (hardcoded) | Dinámicos (DB)          |
| **Precios**   | Hardcoded en código   | Desde config/pricing.ts |

## Mantenimiento

### Actualizar Precios

1. Editar `src/components/sections/Pricing.tsx`
2. Editar `server/config/pricing.ts` (app principal)
3. Editar `src/lib/pricing.ts` (app principal)
4. Rebuild landing-next: `npm run build`
5. Deploy a Vercel

### Actualizar Features

1. Editar arrays en componentes correspondientes
2. Rebuild: `npm run build`
3. Deploy a Vercel

### Actualizar Textos

1. Editar componentes en `src/components/sections/`
2. Rebuild: `npm run build`
3. Deploy a Vercel

## Futuro

### Posibles Mejoras

- [ ] Integrar CMS (Contentful, Sanity) para datos dinámicos
- [ ] Agregar Google Analytics
- [ ] Agregar Vercel Analytics
- [ ] Internacionalización (i18n) con next-intl
- [ ] A/B testing con Vercel
- [ ] Optimización de imágenes con next/image (requiere cambiar output mode)

### Migración a App Principal

Si se decide unificar con el app principal:

1. Migrar componentes de landing-next a `src/components/`
2. Integrar en routing de React Router
3. Mantener datos dinámicos desde Supabase
4. Eliminar `landing-next/` del repo

## Referencias

- Next.js Static Export: [https://nextjs.org/docs/app/building-your-application/deploying/static-exports](https://nextjs.org/docs/app/building-your-application/deploying/static-exports)
- Vercel Deployment: [https://vercel.com/docs/frameworks/nextjs](https://vercel.com/docs/frameworks/nextjs)
- Landing Components: `landing-next/src/components/sections/`
- App Principal: `src/` (React + Vite)

## Actualizado

August 8, 2026
````
