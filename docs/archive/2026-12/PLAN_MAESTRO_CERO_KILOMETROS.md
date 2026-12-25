> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# ByeBut Remix: Plan Maestro "Cero Kilómetros"

> **Estado: histórico, no es el plan activo.** Su propuesta anterior de crear o
> configurar servicios alojados no representa el alcance local-first actual.
> Para prioridades vigentes de Uruguay, ANII y Mercado Pago, consultar
> [ROADMAP_URUGUAY_LOCAL_FIRST_2026-10-26.md](./ROADMAP_URUGUAY_LOCAL_FIRST_2026-10-26.md).

**Fecha:** 26 de Agosto, 2026
**Objetivo:** Transformar el repositorio de un prototipo funcional (95%) a un activo tecnológico vendible de clase empresarial
**Estado Actual:** Sin usuarios/tráfico (ventana ideal para reseteo estructural)
**Valor Objetivo:** $250,000 - $1,200,000 USD según comprador

---

## 🎯 Visión Ejecutiva

ByeBut Remix es una plataforma DePIN + ESG que fusiona:

- **Agentes nativos de OS** (Python/Rust) para control de dispositivos
- **Swarm AI** (Rust) para decisiones autónomas de bienestar
- **Tokenomics Web3** ($BYE en Polygon + Solana SPL)
- **Certificación de Carbono** automatizada (Verra VCS/Gold Standard)

**El problema actual:** Deuda técnica significativa impide la venta/inversión al precio objetivo.

**La solución:** Limpieza estructural en 4 fases de 2-3 semanas cada una.

---

## 📊 Inventario de Deuda Técnica

### 🔴 Crítico (Bloqueantes de Producción)

| #   | Problema                                | Impacto                                                                 | Ubicación                                         | Tiempo   |
| --- | --------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------- | -------- |
| 1   | **8 puntos de datos simulados**         | Métricas falsas (ESG=78.5 fijo, Metaverso con Math.random())            | `go-backend/main.go`, `rust-sidecar/metaverse.rs` | 3 días   |
| 2   | **WebSocket sin autenticación real**    | Acepta cualquier token, usuario hardcodeado "user-123"                  | `rust-sidecar/src/websocket/handler.rs`           | 2 días   |
| 3   | **3 tablas de dispositivos duplicadas** | `devices`, `child_devices`, `smart_tv_devices` causan caos en endpoints | Supabase migrations                               | 1 semana |
| 4   | **CI/CD roto**                          | `ci-simple.yml` falta checkout, E2E usa Vite en vez de Next.js          | `.github/workflows/`                              | 1 día    |
| 5   | **4 Dockerfiles contradictorios**       | Rust 1.75 vs 1.88, Alpine vs Debian, healthcheck roto                   | `docker/`, `Dockerfile.*`                         | 2 días   |

**Total Crítico:** ~2 semanas

### 🟡 Medio (Deuda Técnica)

| #   | Problema                      | Cantidad        | Impacto                                                       | Tiempo   |
| --- | ----------------------------- | --------------- | ------------------------------------------------------------- | -------- |
| 6   | **TODO/FIXME/HACK activos**   | 42+ comentarios | Funcionalidades vacías (sentiment analyzer, policy validator) | 1 semana |
| 7   | **console.log en producción** | 100+ llamadas   | Saturación de logs, exposición de datos (MercadoPago)         | 2 días   |
| 8   | **PostHog duplicado**         | 2 configs       | EE.UU. vs Europa, sin API keys válidas                        | 1 día    |
| 9   | **featureFlags.ts huérfano**  | 1 archivo       | Código muerto, nunca importado                                | 1 día    |
| 10  | **Componentes "Fantasma"**    | 3+ rutas        | `quantum-security`, `digital-dna`, `metaverse` sin UI real    | 3 días   |

**Total Medio:** ~2 semanas

### 🟢 Bajo (Mejoras de Calidad)

- Cobertura de tests: 13.4% → objetivo 60%
- TypeScript errors backend: ~600 errores
- Migraciones SQL: 79 archivos → consolidar a 1

**Total Bajo:** ~2-3 semanas (paralelo a otras fases)

---

## 🗺️ Mapa de Ruta de Ejecución

### **FASE 1: Saneamiento de Base de Datos** (Semana 1-2)

#### Objetivo

Crear un nuevo proyecto Supabase limpio con esquema consolidado y políticas RLS robustas.

#### Tareas

**1.1 Crear Nuevo Proyecto Supabase**

````bash
# Desde Supabase Dashboard

1. Crear nuevo proyecto: "byebut-production-v2"
2. Anotar credenciales (URL, anon key, service_role key)
3. Configurar region: South America (São Paulo) para latencia LATAM

```text
**1.2 Ejecutar Migración Consolidada**

Archivo: `supabase/migrations/20260826_create_clean_schema.sql`

```sql
-- Ya creado anteriormente, incluye:
-- ✅ Tabla devices_unified con CHECK de exclusión mutua
-- ✅ Tabla data_products para monetización de insights
-- ✅ Políticas RLS por defecto
-- ✅ Índices optimizados
-- ✅ Triggers de updated_at

```text
**1.3 Migrar Variables de Entorno**

```bash
#
NEXT_PUBLIC_SUPABASE_URL=[https://[nuevo-proyecto].supabase.co](https://[nuevo-proyecto].supabase.co)
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=[nueva-anon-key]
SUPABASE_SERVICE_ROLE_KEY=[nuevo-service-role-key]

```text
**1.4 Eliminar Tablas Obsoletas**

```sql
-- Ejecutar SOLO después de confirmar migración exitosa
DROP TABLE IF EXISTS devices CASCADE;
DROP TABLE IF EXISTS child_devices CASCADE;
DROP TABLE IF EXISTS smart_tv_devices CASCADE;

```text
#### Entregables

- [x] Nuevo proyecto Supabase configurado
- [x] Script SQL consolidado ejecutado
- [ ] Variables de entorno actualizadas (Vercel, Railway, local)
- [ ] Tests de conexión pasando

---

### **FASE 2: Desminado del Backend** (Semana 2-3)


Eliminar datos simulados, unificar endpoints y estabilizar la capa de servicios.


**2.1 Limpieza de Logs (Prioridad Alta)**

```bash
# Buscar y reemplazar todos los console.log

grep -r "console.log" server/ --include="*.ts" | wc -l
# Resultado esperado: ~100 ocurrencias

```text
**Acción:**

```typescript
// ANTES (incorrecto)
console.log('Payment data:', paymentData);

// DESPUÉS (correcto)
import { lokiLogger } from '../services/lokiLogger';
lokiLogger.info('Payment processed', {
  transactionId: paymentData.id,
  amount: paymentData.amount,
  // NO incluir datos sensibles
});

```text
**Script de automatización:**

```bash
# Ejecutar desde raíz

node scripts/replace-console-logs.js

```text
**2.2 Eliminar Datos Simulados**

| Archivo                             | Línea | Cambio Requerido                                                       |
| ----------------------------------- | ----- | ---------------------------------------------------------------------- |
| `go-backend/main.go`                | ~145  | Eliminar `carbonGenerated: 500` fijo, leer de Rust sidecar             |
| `go-backend/compliance.go`          | ~89   | Reemplazar JSON mock por generación real de PDF                        |
| `rust-sidecar/src/metaverse/mod.rs` | Todo  | Eliminar archivo completo o reemplazar `Math.random()` por lógica real |
| `server/services/esgScore.ts`       | ~67   | Eliminar retorno fijo `{ score: 78.5 }`, calcular dinámicamente        |

**2.3 Autenticación Real en WebSocket**

```rust
// rust-sidecar/src/websocket/handler.rs
// ANTES (línea ~78)
if !device_jwt.is_empty() {
    user_id = "user-123".to_string(); // ❌ ELIMINAR ESTO
}

// DESPUÉS
use jsonwebtoken::{decode, DecodingKey, Validation};

let secret = env::var("DEVICE_JWT_SECRET").expect("DEVICE_JWT_SECRET must be set");
let token_data = decode::<Claims>(
    &device_jwt,
    &DecodingKey::from_secret(secret.as_ref()),
    &Validation::default()
)?;
user_id = token_data.claims.sub;

```text
**2.4 Unificar Endpoints de Dispositivos**

```typescript
// server/routes/devices.ts (consolidado)
import express from 'express';
const router = express.Router();

// Mapear endpoints viejos a la nueva tabla devices_unified
router.post('/child-devices/register', async (req, res) => {
  const { device_id, child_id, device_category, os_type } = req.body;

  const result = await supabaseAdmin
    .from('devices_unified')
    .insert({
      device_id,
      child_id,
      device_category,
      device_type: os_type, // Mapeo de campo viejo a nuevo
      status: 'paired',
      enforcement_enabled: true,
    })
    .select()
    .single();

  res.status(201).json(result);
});

// Similar para /smart-tv/*, /devices/*

```text
**Archivos a consolidar:**

- `server/routes/childDevices.ts` → `devices.ts`
- `server/routes/smartTv.ts` → `devices.ts`
- `server/routes/devices.ts` (actualizar)


- [ ] 0 console.log en producción (usar lokiLogger)
- [ ] 0 datos simulados en Go backend
- [ ] WebSocket con JWT real verificado
- [ ] 1 endpoint unificado `/devices/` (backward compatible)

---

### **FASE 3: Limpieza del Frontend** (Semana 3-4)


Activar feature flags, unificar analytics y ocultar componentes no funcionales.


**3.1 Activar Sistema de Feature Flags**

```typescript
// landing-next/src/lib/featureFlags.ts (actualizar)
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface FeatureFlags {
  web3Enabled: boolean;
  gamificationEnabled: boolean;
  swarmAIEnabled: boolean;
  carbonNFTsEnabled: boolean;
  quantumSecurityEnabled: boolean; // Marcar como false hasta que se implemente
}

export const useFeatureFlags = create<FeatureFlags>()(
  persist(
    (set) => ({
      web3Enabled: process.env.NEXT_PUBLIC_ENABLE_WEB3 === 'true',
      gamificationEnabled: process.env.NEXT_PUBLIC_ENABLE_GAMIFICATION === 'true',
      swarmAIEnabled: process.env.NEXT_PUBLIC_ENABLE_SWARM_AI === 'true',
      carbonNFTsEnabled: process.env.NEXT_PUBLIC_ENABLE_CARBON_NFTS === 'true',
      quantumSecurityEnabled: false, // Stub, no mostrar en UI
    }),
    { name: 'feature-flags' }
  )
);

```text
**3.2 Unificar PostHog**

```typescript
// landing-next/src/lib/analytics.ts (consolidar)
import posthog from 'posthog-js';

// Elegir UNA región (recomendado: EU para GDPR)
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || '[https://eu.posthog.com';](https://eu.posthog.com';)
const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;

if (POSTHOG_KEY) {
  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_HOST,
    loaded: (posthog) => {
      if (process.env.NODE_ENV === 'development') posthog.opt_out_capturing();
    },
  });
}

// Eliminar archivo: src/lib/posthog.ts (duplicado)

```text
**3.3 Ocultar Componentes Fantasma**

```typescript
// landing-next/src/components/dashboard/DashboardNav.tsx
import { useFeatureFlags } from '@/lib/featureFlags';

export function DashboardNav() {
  const flags = useFeatureFlags();

  const navItems = [
    { label: 'Overview', href: '/dashboard', show: true },
    { label: 'Devices', href: '/dashboard/devices', show: true },
    { label: 'Carbon NFTs', href: '/dashboard/nft', show: flags.carbonNFTsEnabled },
    { label: 'Smart TV', href: '/tv', show: true },
    // ❌ Ocultar hasta implementar
    { label: 'Quantum Security', href: '/dashboard/quantum', show: flags.quantumSecurityEnabled },
    { label: 'Digital DNA', href: '/dashboard/dna', show: false },
    { label: 'Metaverse', href: '/dashboard/metaverse', show: false },
  ].filter(item => item.show);

  return <nav>{/* renderizar navItems */}</nav>;
}

```text

- [ ] Feature flags activos y conectados a Zustand
- [ ] 1 configuración PostHog (EU)
- [ ] Componentes fantasma ocultos en UI
- [ ] Variables NEXT_PUBLIC_* documentadas en .env.example

---

### **FASE 4: Estabilización de CI/CD** (Semana 4)


Reparar flujos de GitHub Actions y consolidar Dockerfiles.


**4.1 Reparar ci-simple.yml**

```yaml
# .github/workflows/ci-simple.yml

name: CI Simple

on: [push, pull_request]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:

      - uses: actions/checkout@v3 # ✅ AGREGAR ESTO
      - uses: actions/setup-node@v3
        with:
          node-version: '20'

      - run: npm ci
      - run: npm run lint

```text
**4.2 Consolidar Dockerfiles de Rust**

```bash
# Eliminar archivos redundantes

rm docker/rust-sidecar.alpine.Dockerfile
rm docker/rust-sidecar.debian.Dockerfile
rm rust-sidecar/Dockerfile.old

# Mantener solo uno

mv docker/rust-sidecar.Dockerfile Dockerfile

```text
**Dockerfile unificado:**

```dockerfile
# Dockerfile (raíz del proyecto)

FROM rust:1.88-slim as builder

WORKDIR /app
COPY rust-sidecar/Cargo.* ./
COPY rust-sidecar/src ./src

RUN cargo build --release

FROM debian:bookworm-slim
COPY --from=builder /app/target/release/rust-sidecar /usr/local/bin/
EXPOSE 8080
CMD ["rust-sidecar"]

```text
**4.3 Reparar E2E Tests**

```yaml
# .github/workflows/e2e.yml

- name: Start Next.js Server
  run: |
    cd landing-next
    npm run build
    npm run start &  # ✅ NO usar vite
    sleep 10

- name: Run Playwright Tests
  run: npx playwright test

```text

- [ ] CI passing en todas las ramas
- [ ] 1 Dockerfile unificado para Rust sidecar
- [ ] E2E tests ejecutándose correctamente
- [ ] Healthcheck de Go reparado

---

## 💰 Modelo de Monetización "Cero Kilómetros"

### Flujos de Ingreso Actuales (Post-Limpieza)

| Fuente                 | Tipo          | Pricing           | Implementación          |
| ---------------------- | ------------- | ----------------- | ----------------------- |
| **Suscripciones SaaS** | Recurrente    | $9.99-$49.99/mes  | MercadoPago + Stripe ✅ |
| **Carbon NFT Yield**   | Pasivo        | 120% ROI anual    | Polygon L2 ✅           |
| **Marketplace Fee**    | Transaccional | 5% + 2.5% royalty | Smart contract ✅       |
| **Staking APY**        | Financiero    | 3.2%-18%          | $BYE token ✅           |
| **Token Burn**         | Deflacionario | 0.5% por tx       | Automático ✅           |

### Nuevas Vías de Monetización (Por Implementar)

| Fuente                    | Potencial Anual | Complejidad | Prioridad |
| ------------------------- | --------------- | ----------- | --------- |
| **Data Products**         | $50K-$200K      | Media       | Alta      |
| **ESG Certificates**      | $100K-$500K     | Baja        | Alta      |
| **White-Label Licensing** | $200K-$1M       | Alta        | Media     |
| **Premium Privacy Mode**  | $30K-$150K      | Media       | Media     |
| **Swarm AI Consulting**   | $75K-$300K      | Alta        | Baja      |

---

## 📈 Valoración del Proyecto

### Perfil de Compradores y Valoración

| Tipo de Comprador      | Interés Principal             | Valoración  | Tiempo Due Diligence |
| ---------------------- | ----------------------------- | ----------- | -------------------- |
| **ISP / Telco**        | Agentes OS + Control Parental | $300K-$500K | 4-6 meses            |
| **Consultoría ESG**    | Carbon NFTs + Reportes        | $150K-$350K | 3-4 meses            |
| **Startup Web3/DePIN** | Tokenomics + Arquitectura     | $200K-$600K | 2-4 meses            |
| **Fondo de Inversión** | Equipo + IP (Acqui-hire)      | $500K-$1.2M | 6-12 meses           |

### Factores que Aumentan el Valor

✅ **+30%:** Código limpio sin deuda técnica
✅ **+20%:** 3-5 clientes piloto activos
✅ **+25%:** Integración real con Verra/Gold Standard
✅ **+15%:** Cobertura de tests >60%
✅ **+20%:** Equipo completo (no solo fundador)

### Recomendación Estratégica

**No vender ahora.** Con el código limpio + 3-5 clientes piloto en 6 meses:

- Valoración actual limpia: $250K-$750K
- Valoración con tracción: $1.25M-$3.75M (5-10x)

**Alternativa:** Levantar Pre-Seed de $150K-$300K para:

1. Completar limpieza técnica (2 meses)
2. Conseguir clientes piloto (4 meses)
3. Validar monetización de data products

---

## 🎯 Checklist "Cero Kilómetros"

### Infraestructura

- [ ] Nuevo proyecto Supabase con esquema consolidado
- [ ] Tabla `devices_unified` como única fuente de verdad
- [ ] Tabla `data_products` creada y documentada
- [ ] Políticas RLS activas en todas las tablas
- [ ] Variables de entorno actualizadas (Vercel, Railway, local)

### Backend

- [ ] 0 console.log en producción
- [ ] 0 datos simulados (ESG, CO2, Metaverso)
- [ ] WebSocket con autenticación JWT real
- [ ] Endpoints unificados (`/devices/` único)
- [ ] CORS de Go restringido a dominios de confianza
- [ ] PDFs generados realmente (no JSON mock)

### Frontend

- [ ] Feature flags activos y funcionales
- [ ] PostHog unificado (1 región, 1 config)
- [ ] Componentes fantasma ocultos
- [ ] Swarm AI hook conectado a WebSocket
- [ ] Carbon NFT minting con EIP-712 real

### CI/CD

- [ ] GitHub Actions pasando (lint, test, build)
- [ ] 1 Dockerfile unificado para Rust
- [ ] E2E tests con Playwright funcionando
- [ ] Healthcheck de Go reparado

### Documentación

- [ ] README actualizado con arquitectura limpia
- [ ] API docs generados (Swagger/OpenAPI)
- [ ] Guía de deployment paso a paso
- [ ] Troubleshooting guide completa

---

## 📞 Próximos Pasos Inmediatos

### Esta Semana (Días 1-3)

1. ✅ Crear tabla `data_products` en Supabase
2. [ ] Crear nuevo proyecto Supabase limpio
3. [ ] Ejecutar migración consolidada
4. [ ] Actualizar variables de entorno locales

### Semana 2-3

1. [ ] Eliminar console.log (script automatizado)
2. [ ] Limpiar datos simulados de Go backend
3. [ ] Implementar JWT real en WebSocket Rust
4. [ ] Unificar endpoints de dispositivos

### Semana 4

1. [ ] Activar feature flags en frontend
2. [ ] Unificar PostHog
3. [ ] Ocultar componentes fantasma
4. [ ] Reparar CI/CD

### Mes 2

1. [ ] Implementar tests (objetivo 60% coverage)
2. [ ] Documentar APIs con Swagger
3. [ ] Preparar pitch deck técnico
4. [ ] Contactar primeros clientes piloto

---

## 🚀 Resultado Final Esperado

**Al completar este plan (6-8 semanas):**

✅ Código limpio, auditabl e y sin deuda técnica
✅ Base de datos unificada y escalable
✅ CI/CD estable y confiable
✅ Documentación completa para compradores
✅ Valoración aumentada 3-10x
✅ Listo para due diligence técnica
✅ Preparado para levantar inversión o venta

**Valor de venta realista:** $250,000 - $750,000 USD (sin traction)
**Valor con 5 clientes piloto (6 meses):** $1.25M - $3.75M USD

---

**Autor:** Análisis técnico consolidado del notebook de auditorías
**Última actualización:** 26 de Agosto, 2026
**Versión:** 1.0.0
````
