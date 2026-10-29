# Design Document: ByeBut Timeline de 6 Semanas

## Overview

Este documento define el diseño técnico para implementar el timeline de 6 semanas de ByeBut, basado en los 20 requisitos establecidos. El diseño cubre arquitectura, stack tecnológico, estructura de datos, APIs, e implementación por semana.

## Arquitectura General

```
┌─────────────────────────────────────────────────────────────┐
│                     ByeBut System Architecture              │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐       ┌─────────────────────┐         │
│  │   Device Agent  │◄─────►│   Backend API       │         │
│  │   (Python)      │       │   (Express/Node.js) │         │
│  └─────────────────┘       └─────────────────────┘         │
│           ▲                          ▲                      │
│           │                          │                      │
│           │                          │                      │
│  ┌─────────────────┐       ┌─────────────────────┐         │
│  │   Flutter App   │◄─────►│   Supabase DB       │         │
│  │   (iOS/Android) │       │   (PostgreSQL)      │         │
│  └─────────────────┘       └─────────────────────┘         │
│           ▲                          ▲                      │
│           │                          │                      │
│           │                          │                      │
│  ┌─────────────────────────────────────────────┐           │
│  │           Dashboard (Next.js 14)            │           │
│  │           + PWA (Service Worker)            │           │
│  └─────────────────────────────────────────────┘           │
└─────────────────────────────────────────────────────────────┘
```

## Stack Tecnológico

### Frontend Dashboard (Next.js 14)

- **Framework**: Next.js 14 con App Router
- **UI Components**: shadcn/ui + Tailwind CSS
- **State Management**: React Context + React Query/SWR
- **Forms**: React Hook Form + Zod validation
- **PWA**: next-pwa para service worker
- **Push Notifications**: Web Push API + VAPID
- **Offline**: IndexedDB + SW caching
- **Testing**: Vitest + Playwright E2E

### Backend API (Express)

- **Framework**: Express.js 4.x
- **Database Client**: `pg` (PostgreSQL client)
- **Auth**: Supabase Auth + JWT custom para devices
- **Validation**: Zod schemas
- **Logging**: Winston/Pino
- **Caching**: ioredis (opcional)
- **Testing**: Supertest + Jest

### Database (Supabase)

- **Database**: PostgreSQL 14+
- **ORM**: Ninguno - SQL directo con `pg`
- **Auth**: Supabase Auth nativo
- **RLS**: Row Level Security activado
- **Migrations**: Supabase migration files
- **Extensions**: pg_cron, pg_graphql (opcional)

### Mobile App (Flutter)

- **Framework**: Flutter 3.16+
- **State Management**: Provider/Riverpod
- **Navigation**: go_router
- **HTTP**: http package + Dio opcional
- **Local Storage**: shared_preferences + flutter_secure_storage
- **Push**: firebase_messaging
- **Images**: cached_network_image
- **Charts**: fl_chart
- **Testing**: widget_test + integration_test

## Estructura de Datos

### Tabla Principal: devices_unified

```sql
CREATE TABLE devices_unified (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id TEXT UNIQUE NOT NULL,        -- Identificador único del device
  user_id UUID REFERENCES auth.users(id) NOT NULL,
  device_type TEXT NOT NULL CHECK (
    device_type IN ('phone', 'tablet', 'computer', 'smart_tv', 'console')
  ),
  storage_mode TEXT NOT NULL DEFAULT 'cloud' CHECK (
    storage_mode IN ('local', 'cloud', 'hybrid')
  ),
  name TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS Policy
ALTER TABLE devices_unified ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can only see their own devices" ON devices_unified
  USING (user_id = auth.uid());
CREATE POLICY "Users can insert their own devices" ON devices_unified
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users can update their own devices" ON devices_unified
  FOR UPDATE USING (user_id = auth.uid());
```

### Tabla de Telemetry

```sql
CREATE TABLE device_telemetry (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  device_id UUID REFERENCES devices_unified(id) ON DELETE CASCADE,
  metric_type TEXT NOT NULL,            -- 'app_usage', 'sensor', 'heartbeat', 'event'
  metric_value JSONB NOT NULL,          -- Datos específicos de la métrica
  recorded_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índices para performance
CREATE INDEX idx_device_telemetry_device_id ON device_telemetry(device_id);
CREATE INDEX idx_device_telemetry_recorded_at ON device_telemetry(recorded_at DESC);
```

### Tabla de Alertas

```sql
CREATE TABLE alerts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) NOT NULL,
  device_id UUID REFERENCES devices_unified(id),
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  is_read BOOLEAN DEFAULT FALSE,
  is_dismissed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## API Endpoints

### Auth Endpoints

```
POST    /api/auth/register        - Registrar usuario padre/madre
POST    /api/auth/login           - Login usuario
POST    /api/auth/refresh         - Refresh token
POST    /api/auth/device-token    - Generar token JWT para device
```

### Device Endpoints

```
GET     /api/devices              - Listar todos los devices del usuario
POST    /api/devices              - Registrar nuevo device
GET     /api/devices/:id          - Obtener device específico
PUT     /api/devices/:id          - Actualizar device (nombre, config)
DELETE  /api/devices/:id          - Eliminar device
POST    /api/devices/:id/heartbeat - Enviar heartbeat del device
```

### Telemetry Endpoints

```
GET     /api/devices/:id/telemetry - Obtener telemetría del device
POST    /api/telemetry/bulk       - Bulk upload telemetry
GET     /api/reports/weekly       - Reporte semanal
```

### Alerts Endpoints

```
GET     /api/alerts               - Listar alertas del usuario
PUT     /api/alerts/:id/read      - Marcar alerta como leída
PUT     /api/alerts/:id/dismiss   - Descartar alerta
DELETE  /api/alerts/:id           - Eliminar alerta
```

## Diseño de Dashboard (Next.js 14)

### Estructura de Carpetas

```
landing-next/
├── app/                           # App Router
│   ├── (auth)/                   # Rutas de autenticación
│   │   ├── login/
│   │   ├── register/
│   │   └── layout.tsx
│   ├── (dashboard)/              # Rutas del dashboard (protegidas)
│   │   ├── devices/
│   │   │   ├── page.tsx         # Lista de devices
│   │   │   └── [id]/page.tsx    # Detalle de device
│   │   ├── alerts/
│   │   │   └── page.tsx         # Panel de alertas
│   │   ├── reports/
│   │   │   └── page.tsx         # Reportes semanales
│   │   └── layout.tsx           # Layout con sidebar
│   ├── layout.tsx               # Root layout
│   └── page.tsx                 # Home page
├── components/                   # Componentes reusables
│   ├── ui/                       # shadcn/ui components
│   ├── devices/
│   │   ├── DeviceList.tsx
│   │   ├── DeviceCard.tsx
│   │   └── DeviceForm.tsx
│   ├── telemetry/
│   │   ├── UsageChart.tsx
│   │   └── TopApps.tsx
│   └── alerts/
│       └── AlertCard.tsx
├── lib/                          # Utilities
│   ├── api/                      # API client
│   │   ├── auth.ts
│   │   ├── devices.ts
│   │   └── telemetry.ts
│   ├── auth/                     # Auth helpers
│   │   ├── session.ts
│   │   └── middleware.ts
│   ├── db/                       # Database types/queries
│   │   └── schema.ts
│   └── utils/                    # Utilities
│       └── constants.ts
├── public/                       # Static assets
│   ├── service-worker.js        # Service worker (generado)
│   └── manifest.json            # PWA manifest
└── styles/                      # Global styles
```

### Componentes Clave

#### DeviceList Component

```tsx
// Componente para lista de devices con estados online/offline
interface DeviceListProps {
  devices: Device[];
  onSelect: (device: Device) => void;
  onRefresh: () => void;
}

// Features:
// - Pull-to-refresh
// - Online/offline indicators
// - Search/filter
// - Empty state handling
```

#### UsageChart Component

```tsx
// Gráfica de uso con Recharts o Chart.js
interface UsageChartProps {
  data: TelemetryData[];
  timeRange: 'day' | 'week' | 'month';
  deviceId: string;
}

// Features:
// - Time range selector
// - Interactive tooltips
// - Export options
// - Responsive design
```

#### AlertPanel Component

```tsx
// Panel de alertas con severity filtering
interface AlertPanelProps {
  alerts: Alert[];
  onMarkAsRead: (alertId: string) => void;
  onDismiss: (alertId: string) => void;
  filter: AlertFilter;
}

// Features:
// - Real-time updates
// - Unread badge
// - Severity colors
// - Bulk actions
```

## Diseño de PWA

### Service Worker Configuration

```javascript
// next.config.js
const withPWA = require('next-pwa')({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
});

module.exports = withPWA({
  // Next.js config
});
```

### Manifest Configuration

```json
{
  "name": "ByeBut Dashboard",
  "short_name": "ByeBut",
  "description": "Control Parental Inteligente",
  "theme_color": "#3b82f6",
  "background_color": "#ffffff",
  "display": "standalone",
  "orientation": "portrait",
  "scope": "/",
  "start_url": "/",
  "icons": [
    {
      "src": "/icon-192x192.png",
      "sizes": "192x192",
      "type": "image/png"
    },
    {
      "src": "/icon-512x512.png",
      "sizes": "512x512",
      "type": "image/png"
    }
  ]
}
```

### Offline Strategy

1. **Cache First**: Assets estáticos (CSS, JS, fonts)
2. **Network First**: Datos dinámicos (devices, telemetry)
3. **Background Sync**: Cambios offline (edits, dismissals)
4. **Fallback Pages**: Páginas offline con datos cacheados

## Diseño de Flutter App

### Estructura de Carpetas

```
lib/
├── main.dart                    # Entry point
├── app/                         # Configuración de app
│   ├── app.dart                # MaterialApp configuration
│   └── theme.dart              # Theme configuration
├── features/                    # Features por módulo
│   ├── auth/                   # Autenticación
│   │   ├── screens/
│   │   │   ├── login_screen.dart
│   │   │   └── register_screen.dart
│   │   └── cubit/auth_cubit.dart
│   ├── devices/                # Gestión de devices
│   │   ├── screens/
│   │   │   ├── devices_screen.dart
│   │   │   └── device_detail_screen.dart
│   │   └── cubit/devices_cubit.dart
│   ├── telemetry/              # Telemetría
│   │   └── screens/telemetry_screen.dart
│   └── alerts/                 # Alertas
│       ├── screens/alerts_screen.dart
│       └── cubit/alerts_cubit.dart
├── core/                       # Core functionality
│   ├── api/                    # API client
│   │   ├── api_client.dart
│   │   └── endpoints.dart
│   ├── models/                 # Data models
│   │   ├── device.dart
│   │   ├── telemetry.dart
│   │   └── alert.dart
│   ├── utils/                  # Utilities
│   │   ├── constants.dart
│   │   └── validators.dart
│   └── navigation/             # Navigation
│       └── app_router.dart
├── widgets/                    # Widgets reusables
│   ├── device_card.dart
│   ├── usage_chart.dart
│   └── alert_card.dart
└── services/                   # Services
    ├── auth_service.dart
    ├── push_service.dart
    └── local_storage.dart
```

### Navegación

```dart
// AppRouter usando go_router
final router = GoRouter(
  initialLocation: '/login',
  routes: [
    GoRoute(
      path: '/login',
      builder: (context, state) => LoginScreen(),
    ),
    GoRoute(
      path: '/devices',
      builder: (context, state) => DevicesScreen(),
    ),
    GoRoute(
      path: '/devices/:id',
      builder: (context, state) => DeviceDetailScreen(
        deviceId: state.params['id']!,
      ),
    ),
    // ... más rutas
  ],
);
```

## CI/CD Pipeline

### GitHub Actions Workflow

```yaml
name: CI/CD Pipeline
on: [push, pull_request]

jobs:
  test-backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '18'
      - run: npm ci
        working-directory: server
      - run: npm run test:ci
        working-directory: server

  test-frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '18'
      - run: npm ci
        working-directory: landing-next
      - run: npm run test:ci
        working-directory: landing-next
      - run: npm run build
        working-directory: landing-next

  deploy-backend:
    needs: [test-backend]
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: railway/action@v1
        with:
          service: backend
          token: ${{ secrets.RAILWAY_TOKEN }}

  deploy-frontend:
    needs: [test-frontend]
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
```

## Timeline de Implementación por Semana

### Semana 1: Setup + Auth + Conexión

**Objetivo**: Infraestructura base funcionando

1. **Día 1-2**: Configurar repositorios + CI/CD
   - Crear workflows GitHub Actions
   - Configurar Railway para backend
   - Configurar Vercel para frontend
   - Setup variables de entorno

2. **Día 3-4**: Endpoints Auth completos
   - Implementar `/api/auth/register`, `/login`, `/refresh`
   - Implementar `/api/auth/device-token`
   - Tests de integración auth
   - RLS policies en Supabase

3. **Día 5**: Health checks + Monitoring
   - Endpoint `/health` en backend
   - Setup logging estructurado
   - Basic monitoring dashboard
   - Documentación setup

### Semana 2-3: Dashboard MVP + PWA → Vercel

**Objetivo**: Dashboard completo deployado como PWA

#### Semana 2 - Core Dashboard

1. **Device Management**: Lista, detalle, CRUD devices
2. **Telemetry Display**: Gráficas, top apps, timeline
3. **Alerts System**: Panel, filtering, real-time updates

#### Semana 3 - PWA Features

1. **Service Worker**: Cache assets, offline support
2. **Push Notifications**: Web Push API + VAPID
3. **Install Flow**: Manifest, install prompt, standalone mode
4. **Testing + Deploy**: E2E tests, deploy a Vercel

### Semana 4: Preparación Flutter

**Objetivo**: Proyecto Flutter configurado y conectado

1. **Setup Flutter Project**: Estructura, dependencies, theme
2. **API Client**: Conectar con backend existente
3. **Auth Flow**: Login, registro, token management
4. **Basic UI**: Navigation, lista de devices
5. **CI/CD**: Build pipeline para Flutter

### Semana 5-6: Flutter → App Store + Play Store

**Objetivo**: App móvil publicada en ambas stores

#### Semana 5 - Features Móvil Completos

1. **Device Management**: Igual funcionalidad que web
2. **Push Notifications Mobile**: Firebase Cloud Messaging
3. **Offline Support**: Cache local, sync offline changes
4. **Polish**: UI refinements, animations, performance

#### Semana 6 - Store Publication

1. **App Store**: Assets, metadata, review submission
2. **Play Store**: Assets, metadata, review submission
3. **Release Process**: Versioning, rollout strategies
4. **Post-launch**: Monitoring, crash reporting

## Consideraciones de Performance

### Dashboard Web

- **Bundle Size**: Code splitting por ruta, lazy loading
- **Images**: Next.js Image optimization
- **API Calls**: React Query caching + optimistic updates
- **PWA**: Service worker precaching estrategico

### Backend API

- **Database**: Connection pooling, query optimization
- **Caching**: Redis para datos frecuentes (opcional)
- **Rate Limiting**: Implementar en todos los endpoints
- **Logging**: Structured logs para debugging

### Flutter App

- **Bundle Size**: Tree shaking, asset optimization
- **Images**: Caching con cached_network_image
- **API**: Dio interceptors para retry logic
- **State**: Efficient state management con Provider

## Seguridad

### General

- HTTPS/TLS 1.3 en todas las comunicaciones
- RLS activado en todas las tablas de Supabase
- Input validation con Zod schemas
- Rate limiting en backend

### Auth

- JWT tokens con expiración corta (7 días usuarios, 30 días devices)
- Refresh token rotation
- Secure token storage (HttpOnly cookies, flutter_secure_storage)
- Password hashing con bcrypt

### Data

- Encryption at rest en Supabase
- PII encryption en campo (opcional para datos sensibles)
- Audit logging para operaciones críticas
- Data retention policies definidas

## Testing Strategy

### Unit Tests

- **Frontend**: Vitest para componentes React
- **Backend**: Jest para lógica de negocio
- **Flutter**: widget_test para widgets

### Integration Tests

- **API**: Supertest para endpoints
- **Database**: Tests de RLS policies
- **Auth**: Flujo completo de autenticación

### E2E Tests

- **Web**: Playwright para flujos críticos
- **Mobile**: integration_test para flujos móviles
- **Cross-platform**: Tests que cubren web + mobile

### Manual QA

- Checklist por release
- Testing en dispositivos reales
- User acceptance testing

## Monitoreo y Observabilidad

### Metrics

- **API**: Response time, error rate, request rate
- **Frontend**: Page load time, bundle size, Core Web Vitals
- **Mobile**: App startup time, crash rate, user engagement
- **Database**: Query performance, connection count

### Logging

- Structured logs (JSON format)
- Centralizado (Railway logs, Vercel logs)
- Alerting en errores críticos

### Error Tracking

- **Web**: Sentry para JavaScript errors
- **Backend**: Error tracking en logs
- **Mobile**: Firebase Crashlytics

## Deployment Strategy

### Staging Environment

- Separate Vercel project (staging.byebut.com)
- Separate Railway service
- Separate Supabase project
- CI/CD deploy automático a staging

### Production Environment

- Manual promotion desde staging
- Rollout gradual para cambios grandes
- Rollback plan definido
- Database migration scripts versionados

### Mobile Release Strategy

- **Play Store**: Staged rollout (10% → 25% → 50% → 100%)
- **App Store**: Release inmediato o gradual
- **Beta Testing**: TestFlight + Play Store internal testing
- **Hotfixes**: Patch releases con expedited review

## Documentación

### Developer Docs

- README.md con setup instructions
- API documentation con OpenAPI/Swagger
- Architecture decision records
- Troubleshooting guide

### User Docs

- Onboarding guide en app
- Help center en dashboard
- Video tutorials
- FAQ section

### Operations Docs

- Runbook para incidents
- Monitoring dashboards
- Backup/restore procedures
- Security incident response plan

## Equipo y Roles

### Desarrollo (6 semanas full-time)

- **2 Frontend Developers**: Next.js, PWA, UI/UX
- **2 Backend Developers**: Express, Supabase, APIs
- **1 Mobile Developer**: Flutter, iOS/Android
- **1 DevOps/QA**: CI/CD, Testing, Deployment

### Responsabilidades Semanales

- **Daily standups**: Progress tracking, blockers
- **Weekly demos**: Showcase features implementadas
- **Code reviews**: Peer reviews obligatorias
- **Retrospectives**: Mejoras de proceso

## Riesgos y Mitigaciones

### Técnicos

- **Riesgo**: Performance issues con telemetry large datasets
- **Mitigación**: Pagination, archiving, query optimization

- **Riesgo**: App Store/Play Store rejections
- **Mitigación**: Pre-submission checklist, beta testing

### Operacionales

- **Riesgo**: Team velocity slower than expected
- **Mitigación**: Daily progress tracking, scope adjustment

- **Riesgo**: Production incidents post-launch
- **Mitigación**: Monitoring, alerting, rollback procedures

## Success Metrics

### Técnicos

- ✅ All tests passing en CI/CD
- ✅ Performance targets met (page load <2s, API <200ms)
- ✅ 0 critical bugs en production
- ✅ App approval en ambas stores

### Business

- ✅ Users can register, add devices, see telemetry
- ✅ PWA installable y funciona offline
- ✅ Mobile app descargable desde stores
- ✅ System handles expected load (1000+ concurrent users)

## Conclusión

Este diseño proporciona una hoja de ruta completa para implementar ByeBut en 6 semanas. El enfoque es incremental, comenzando con infraestructura base en Semana 1, dashboard MVP en Semana 2-3, y culminando con app móvil publicada en Semana 5-6.

Cada componente del diseño está alineado con los requisitos establecidos y considera aspectos técnicos, de performance, seguridad, y operacionales necesarios para un lanzamiento exitoso.
