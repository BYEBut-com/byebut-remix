# Integración Híbrida Landing-Next + App Principal - August 2026

## Overview

ByeBut tiene una arquitectura híbrida con dos frontend separados que trabajan juntos:

1. **landing-next/**: Landing page estática (Next.js, port 3002)
2. **src/**: App principal (React + Vite, port 3000)

## Arquitectura

### Landing-Next (Estática)

**Propósito**: Marketing, captación de usuarios, descargas de instaladores

**Stack**:

- Next.js 16.3.0 (App Router)
- React 19.2.8
- Tailwind CSS 4.1.14
- Static Site Generation (SSG)

**Características**:

- Sitio estático puro (sin backend, sin database)
- Deploy en Vercel con CDN edge network
- Precios hardcoded en componentes
- Sistema de descargas con detección de SO
- Redirige a `/auth` para autenticación

**Conexiones**:

- ❌ NO se conecta a Supabase
- ❌ NO se conecta a backend
- ✅ Redirige a app principal para acciones dinámicas
- ✅ Sirve archivos estáticos de descargas

### App Principal (Dinámica)

**Propósito**: Dashboard, autenticación, gestión de dispositivos, pagos

**Stack**:

- React 19.2.8 + Vite 6.2.3
- Express backend (port 3001)
- Supabase (PostgreSQL)
- Rust Sidecar (port 8080)

**Características**:

- Autenticación real con Supabase Auth
- Dashboard de gestión familiar
- Integración con Mercado Pago
- Device Agent enforcement
- Base de datos en Supabase

**Conexiones**:

- ✅ Supabase (auth, database, realtime)
- ✅ Backend Express (API)
- ✅ Rust Sidecar (swarm decisions)
- ✅ Mercado Pago (pagos)

## Flujo de Usuario

### 1. Landing → Auth → Dashboard

````Usuario visita landing-next (port 3002)
    ↓
Click en "Empezar gratis"
    ↓
Redirección a /auth (app principal, port 3000)
    ↓
Autenticación con Supabase
    ↓
Dashboard familiar

```text
### 2. Landing → Descargas → Device Agent

```Usuario visita sección Descargas
    ↓
Detección automática de SO (Windows/macOS/Linux)
    ↓
Descarga instalador correspondiente
    ↓
Instalación en dispositivo
    ↓
Device Agent se registra con backend (port 3001)
    ↓
Genera código de vinculación
    ↓
Padre ingresa código en dashboard
    ↓
Dispositivo vinculado y monitoreado

```text
## Precios (Sincronización)

### Fuente Única de Verdad

**`src/lib/pricing.ts`** es la fuente única de precios para:

- Frontend (app principal)
- Backend (Express)
- Tests

**Landing-Next** tiene precios hardcoded en `Pricing.tsx` que deben coincidir.

### Valores Actuales (Agosto 2026)

```typescript
// src/lib/pricing.ts
FAMILY_PRICING.premium = {
  monthlyUSD: 5.99,
  annualUSD: 49.99,
  annualMonthlyEquivUSD: 4.16,  // 49.99 / 12
  trialDays: 14,
  maxDevices: Infinity,
}

// landing-next/src/components/sections/Pricing.tsx
Premium Familiar:
  Mensual: $5.99/mes
  Anual: $4.16/mes ($49.99/año)

```text
### Proceso de Actualización de Precios

1. Editar `src/lib/pricing.ts` (fuente única)
2. Editar `server/config/pricing.ts` (backend)
3. Editar `landing-next/src/components/sections/Pricing.tsx` (landing)
4. Rebuild landing-next: `cd landing-next && npm run build`
5. Deploy a Vercel

## Base de Datos

### Tablas Relevantes

**Supabase Migrations**:

- `profiles`: Extiende auth.users
- `devices`: Dispositivos vinculados
- `child_devices`: Dispositivos de hijos
- `organization_metrics`: Métricas para dashboards corporativos
- `subscriptions`: Suscripciones de pago
- `payment_events`: Eventos de Mercado Pago

**No hay tablas específicas para landing** (es estática).

## Sistema de Descargas

### Implementación

**Componente**: `landing-next/src/components/sections/Downloads.tsx`

**Funcionalidades**:

- Detección automática de SO (Windows/macOS/Linux)
- Tarjetas de descarga para cada plataforma
- Badge "Recomendado" para el SO detectado
- Instrucciones de instalación

**Archivos**:

- `landing-next/public/downloads/ByeButAgent_Windows.zip`
- `landing-next/public/downloads/ByeButAgent_macOS.tar.gz`
- `landing-next/public/downloads/ByeButAgent_Linux.tar.gz`

### Device Agent

**Ubicación**: `device-agent/`

**Características**:

- Python-based enforcement agent
- Registro automático con backend
- Generación de código de vinculación
- Local dashboard en [http://127.0.0.1:8081](http://127.0.0.1:8081)
- Anti-tampering protection

**Integración**:

- Landing descarga instalador
- Usuario instala en dispositivo
- Agent se registra con backend (port 3001)
- Dashboard vincula dispositivo con código

## Tests

### Resultados (August 8, 2026)

**Total Tests**: 79

- ✅ Passed: 33
- ❌ Failed: 35
- ⏸️ Skipped: 11

**Fallas Principales**:

- Rust sidecar no corriendo (10 tests fallados)
- Mercado Pago API key inválida en tests (3 tests fallados)
- Tests de API sin backend corriendo (8 tests fallados)

**Tests Exitosos**:

- Tests de pricing
- Tests de auth
- Tests de crypto
- Tests de CRDT engine

### Ejecutar Tests

```bash
# Unit tests

npm run test

# E2E tests

npm run test:e2e

# Mercado Pago tests

npm run test:mercadopago

```text
## Inconsistencias Resueltas

### ✅ Precios Sincronizados

- `src/lib/pricing.ts`: $4.16/mes anual, $5.99/mes mensual
- `server/config/pricing.ts`: $4.16/mes anual, $5.99/mes mensual
- `landing-next/Pricing.tsx`: $4.16/mes anual, $5.99/mes mensual

### ✅ Navegación Consistente

- Header de landing tiene links: Funcionalidades, Precios, Descargar, FAQ
- Redirección a `/auth` en localhost:3100 (dev) o `/auth` (prod)

### ✅ Archivos de Descarga

- Instaladores copiados a `landing-next/public/downloads/`
- Links funcionales en sección Downloads

## Deploy

### Landing-Next (Vercel)

```bash
cd landing-next
npm run build
# Genera archivos estáticos en out/

vercel --prod

```text
### App Principal (Vercel + Railway)

```bash
# Frontend

npm run build
vercel --prod

# Backend

vercel --prod server/

```text
## Configuración de Puertos

| Servicio     | Puerto Local | Puerto Prod | URL                            |
| ------------ | ------------ | ----------- | ------------------------------ |
| Landing-Next | 3002         | 443         | [https://byebut.com](https://byebut.com)             |
| App Frontend | 3000         | 443         | [https://byebut.com](https://byebut.com)             |
| Backend      | 3001         | 443         | [https://api.byebut.com](https://api.byebut.com)         |
| Rust Sidecar | 8080         | 443         | [https://sidecar.api.byebut.com](https://sidecar.api.byebut.com) |
| Supabase     | 5432         | 5432        | byebut.supabase.co             |

## Futuras Mejoras

### Landing-Next

- [ ] Integrar CMS para contenido dinámico
- [ ] Agregar i18n (ES/EN/PT)
- [ ] Analytics (Google Analytics, Vercel Analytics)
- [ ] A/B testing con Vercel

### Integración

- [ ] API endpoint para precios dinámicos
- [ ] Webhook para actualizar landing desde backend
- [ ] Sistema de versionado para instaladores
- [ ] Auto-update de device agent desde landing

## Referencias

- Landing Architecture: `docs/LANDING_NEXT_ARCHITECTURE.md`
- Landing Strategy: `docs/LANDING_PAGES_STRATEGY.md`
- Port Architecture: `docs/PORT_ARCHITECTURE.md`
- Pricing: `src/lib/pricing.ts`
- Device Agent: `device-agent/README.md`

## Actualizado

August 8, 2026
````
