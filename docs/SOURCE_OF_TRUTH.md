# BYEBUT — SOURCE OF TRUTH

**Stack y arquitectura real del proyecto.**

> **Nota de ritmo** (actualizado 2026-08-28): No hay fecha límite activa.
> Completamos los pendientes y avanzamos a ritmo sostenible.
> Criterios de "listo" = funciona correctamente, no = entregado para una fecha.

## 📚 Fuente de Verdad de Producto

**Documento maestro**: `docs/PRODUCT_VISION.md`

ByeBut es plataforma **multi-segmento** (no one-product-fits-all):

- **Familias (PRIMARY)**: Control parental + bienestar digital familiar
- **Empresas (SECONDARY)**: Productividad corporativa + wellness laboral + ESG reporting
- **Escuelas (TERTIARY)**: Gestión de aulas + seguridad digital estudiantil + ahorro energético
- **Government**: Cumplimiento y seguridad gubernamental
- **Healthcare**: Bienestar digital en salud
- **Casino**: Juego responsable y monitoreo
- **Retail**: Productividad en comercio
- **Office**: Productividad de oficina
- **Video Studio**: Generación de contenido multimedia
- **Tech Startups**: Startups tecnológicas en crecimiento
- **Web3**: Economía de tokens y blockchain
- **ESG**: Impacto ambiental y certificación

**ESG como módulo opcional**:

- Roadmap Q4 2026 (no core en FASE 3)
- Diferenciador para segmento enterprise
- Calculado en Rust Sidecar (CO2, reportes, certificación)
- Bonus para familias, no obligatorio para escuelas

**Bifurcación en landing**:

- Componentes dinámicos según segmento seleccionado: EcosystemShowcase, HeroPremium, BenefitsPremium
- Categorías de productos reorganizadas: "Para Familias", "Para Empresas", "Para Escuelas", "Diferenciadores"
- Páginas segment-específicas existentes: /families, /enterprise, /schools con meta tags optimizados

## 🏗️ Arquitectura

### Frontend

- **Next.js App Router** (`landing-next/`)
- Puerto: `3000` (dev)
- Rutas API: `/api/*` (Next API routes + proxy a Express)

### Backend Principal

- **Express** (`server/`)
- Puerto: `3002` (dev; configurable with `PORT`)
- Responsable de: auth, devices CRUD, payments (Mercado Pago), storage mode

### Sidecar de Telemetría

- **Rust** (`rust-sidecar/`)
- Puerto WS: `8080`
- Responsable de: WebSocket real-time, heartbeat, CO2/ESG calculation, XP

### Backend Opcional

- **Go** (`go-backend/`)
- Puerto: `5001`
- Estado: no crítico para demo del 31. Si se levanta, debe fallar si no hay DB (no mock).

### Agente de Dispositivo

- **Python** (`device-agent/`)
- Corre en la laptop/TV del niño
- Envía heartbeat, recibe comandos de control parental

## 🗄️ Base de datos

### Supabase (Postgres + Auth + Storage + Realtime)

**Tabla principal**: `devices_unified`

````sql
CREATE TABLE devices_unified (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT UNIQUE NOT NULL,
  device_type TEXT NOT NULL CHECK (device_type IN ('laptop', 'tv', 'tablet', 'phone', 'other')),
  owner_id UUID NOT NULL REFERENCES auth.users(id),
  child_profile_id UUID REFERENCES profiles(id),
  device_name TEXT,
  storage_mode TEXT DEFAULT 'cloud' CHECK (storage_mode IN ('local', 'cloud', 'hybrid')),
  last_heartbeat TIMESTAMPTZ,
  status TEXT DEFAULT 'offline' CHECK (status IN ('online', 'offline', 'locked', 'suspended')),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE devices_unified ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see only their devices"
  ON devices_unified FOR SELECT
  USING (auth.uid() = owner_id);

CREATE POLICY "Users insert only their devices"
  ON devices_unified FOR INSERT
  WITH CHECK (auth.uid() = owner_id);

```text
**Tablas deprecadas** (NO usar):

- `devices`
- `child_devices`
- `smart_tv_devices`

### Redis (opcional, caché de sesiones)

- Host: configurado en `.env`
- Si no está disponible: el sistema debe arrancar igual (sin caché)

## 🔐 Autenticación

### Usuario (padre/madre)

- Supabase Auth (`auth.users`)
- JWT estándar de Supabase

### Dispositivo (agente Python/Rust)

- JWT firmado con `DEVICE_JWT_SECRET`
- Payload: `{ device_id, user_id, device_uuid }`
- Validado en Express y Rust WS

**NO usar**: `user-123` hardcodeado, bypass en `handler.rs`

## 🌍 Storage Modes (local/cloud/hybrid)

No son tres bases de datos separadas. Es una **preferencia del usuario**:

| Modo     | Telemetría    | Supabase       | Uso principal                           |
| -------- | ------------- | -------------- | --------------------------------------- |
| `local`  | Solo local    | Solo metadata  | Menores, privacidad máxima              |
| `cloud`  | Sube todo     | Full sync      | Familias que aceptan cloud              |
| `hybrid` | Usuario elige | Sync selectivo | Buffer local + sincronización periódica |

**Implementación**:

- Flag `storage_mode` en `devices_unified`
- `StorageManager` en el agente decide qué sube
- Default operativo: `cloud`
- Para instituciones (Ceibal/gob): mismo código, `SUPABASE_URL` apunta a instancia self-host

## 📊 Telemetría y ESG

### Calculado en Rust (`rust-sidecar/src/esg/`)

- CO2 basado en tiempo de uso + consumo del dispositivo
- ESG score: CO2 + hábitos digitales
- **NO usar**: números hardcodeados (500 kg, 78.5), `Math.random()`

### Almacenado en

- `device_telemetry` (Supabase) si `storage_mode != 'local'`
- `localDatabase` (SQLite en el dispositivo) si `storage_mode == 'local'`

## 🐳 Docker & Deploy

### Dev local

```bash
docker-compose up
# Levanta: Postgres, Redis, Next, Express, Rust

```text
### Producción (configuración histórica; no desplegar desde este flujo)

- Hay configuración de Vercel, Railway y Supabase en el repositorio, pero los
  workflows de despliegue/migración revisados están desactivados. También se
  retiraron los aliases npm de despliegue y se pusieron guardas en los scripts
  de despliegue remoto para que terminen antes de ejecutar acciones. Los
  comandos locales de Docker usan nombres neutrales. No ejecutar despliegues ni
  aplicar migraciones remotas como parte del desarrollo local.

- Se retiró un script de configuración de Railway que contenía credenciales
  literales. Borrar el archivo no las revoca ni elimina versiones anteriores
  del historial; cualquier credencial alcanzada debe rotarse antes de volver a
  usarla. No se rotaron credenciales ni se contactó a servicios remotos.

- El runtime sigue teniendo dependencias de Supabase para Auth y persistencia;
  su sustitución por una pila local propia sigue pendiente y no está validada.

**NO deployar hasta que un flujo funcione end-to-end en dev.**

## 📦 Dependencias críticas

- `@supabase/supabase-js` (client)
- `express`, `zod` (backend)
- `tokio`, `axum`, `jsonwebtoken` (Rust)
- No hay cliente de telemetría PostHog/Sentry en el runtime local.

## 🚧 Features fuera del scope actual

- CarbonNFT + yield farming
- Verra API real
- Quantum architecture
- AI BERT para hábitos
- 100% de endpoints testeados
- CI completo con Playwright

**Se marcan "no ship" o se apagan hasta que el core esté sólido.**

---

_Última actualización: 2026-08-28_
````
