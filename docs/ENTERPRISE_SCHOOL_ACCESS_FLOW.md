# Flujo de Acceso a Dashboards para Empresas y Escuelas

## Overview

Las empresas y escuelas acceden a ByeBut de forma diferente a las familias. Este documento describe el flujo completo desde la landing hasta el dashboard.

## Segmentos

### 1. Familias (B2C)

**Fljo**:

````Landing (byebut.com) → Registro → Auth Supabase → Dashboard Familiar

```text
**Características**:

- Registro individual
- Plan free o premium
- Gestión de dispositivos hijos
- Enforcement parental

---

### 2. Empresas (B2B)

**Flujo**:

```Landing (byebut.com/enterprise) → Contacto Sales → Demo → Contrato → Onboarding → Dashboard Corporativo

```text
**Características**:

- Registro por empresa (no individual)
- Plan por seats (usuarios)
- Dashboard corporativo con métricas
- ESG reports
- Multi-tenant

**Pasos Detallados**:

1. **Landing Enterprise**
   - Usuario visita sección corporativa
   - Completa formulario de contacto
   - Sales team contacta para demo

1. **Onboarding**
   - Sales crea organización en backend
   - Admin de empresa recibe credenciales
   - Configura seats y políticas

1. **Acceso a Dashboard**
   - Admin accede a `byebut.com/enterprise/dashboard`
   - Auth con Supabase (org-specific)
   - Ve métricas de la organización
   - Gestiona usuarios y seats

1. **Instalación en Dispositivos**
   - IT descarga instaladores desde landing
   - Deploy en dispositivos corporativos
   - Device Agents se registran con backend
   - Vinculación automática a organización

**Dashboard Corporativo Features**:

- Métricas de productividad
- ESG reports (Environmental, Social, Governance)
- Gestión de seats y billing
- Reportes de compliance
- Analytics de uso

---

### 3. Escuelas (B2G/Education)

**Flujo**:

```Landing (byebut.com/schools) → Registro Institución → Onboarding → Dashboard Escolar → Deploy en Aulas

```text
**Características**:

- Registro por institución educativa
- Plan por estudiante
- Dashboard de directivo
- Gestión de aulas y sesiones
- Enforcement durante clases

**Pasos Detallados**:

1. **Landing Schools**
   - Directivo visita sección educativa
   - Selecciona plan (pilot, basic, institutional)
   - Completa formulario de registro

1. **Registro de Institución**
   - POST `/api/schools/institutions`
   - Backend crea registro en `school_institutions`
   - Admin recibe credenciales

1. **Configuración de Aulas**
   - Admin crea aulas en dashboard
   - Asigna docentes a aulas
   - Configura horarios de clases

1. **Instalación en Dispositivos**
   - IT descarga instaladores
   - Instala en tablets/laptops de aula
   - Device Agents se registran con backend
   - Vinculación a aulas específicas

1. **Uso Diario**
   - Docente inicia sesión de clase
   - POST `/api/schools/sessions`
   - Device Agents polling enforcement rules
   - Enforcement activo durante clase
   - Docente termina sesión

**Dashboard Escolar Features**:

- Vista de todas las aulas
- Estado de dispositivos online/offline
- Reportes semanales de uso
- Alertas de dispositivos desconectados
- Gestión de sesiones de clase

---

## Instalación en Dispositivos Empresariales/Escolares

### Método 1: Manual (Pequeña escala)

1. **Descarga desde Landing**
   - IT accede a `byebut.com/downloads`
   - Descarga instalador correspondiente al SO
   - Distribuye a dispositivos

1. **Instalación**
   - Ejecutar instalador con admin privileges
   - Device Agent se registra automáticamente
   - Genera código de vinculación

1. **Vinculación**
   - Admin ingresa código en dashboard
   - Dispositivo vinculado a organización/escuela
   - Enforcement activo

### Método 2: MDM (Mobile Device Management)

**Para empresas grandes con MDM (Intune, Jamf, etc.)**:

1. **Preparación**
   - IT descarga instaladores
   - Sube a repositorio MDM
   - Crea deployment package

1. **Deploy Automático**
   - MDM push a dispositivos
   - Instalación silenciosa
   - Configuración automática

1. **Vinculación Masiva**
   - Script de vinculación en lote
   - API endpoint para bulk registration
   - Dispositivos auto-vinculados

### Método 3: MSI Custom Properties

**Para Windows Enterprise**:

```batch
# Silent install con backend URL custom

msiexec /i ByeButAgent.msi BYEBUT_BACKEND_URL="[https://api.byebut.com"](https://api.byebut.com") BYEBUT_ORG_ID="org-123" /quiet /norestart

```text
**Variables disponibles**:

- `BYEBUT_BACKEND_URL`: URL del backend
- `BYEBUT_ORG_ID`: ID de organización (auto-vinculación)
- `BYEBUT_DEVICE_NAME`: Nombre personalizado
- `BYEBUT_LOG_LEVEL`: Nivel de logging

---

## API Endpoints por Segmento

### Familias

```GET  /api/devices              - Listar dispositivos
POST /api/devices             - Registrar dispositivo
POST /api/devices/:id/toggle  - Toggle enforcement
GET  /api/child-devices       - Dispositivos hijos
GET  /api/screen-time         - Tiempo de pantalla

```text
### Empresas

```POST /api/organizations       - Crear organización
GET  /api/organizations/:id  - Obtener organización
GET  /api/organizations/:id/metrics - Métricas
GET  /api/organizations/:id/esg - ESG reports
POST /api/organizations/:id/seats - Agregar seats

```text
### Escuelas

```POST /api/schools/institutions              - Crear institución
GET  /api/schools/institutions/:id          - Obtener institución
GET  /api/schools/institutions/:id/dashboard - Dashboard
POST /api/schools/classrooms                - Crear aula
GET  /api/schools/classrooms/:id/devices    - Dispositivos del aula
POST /api/schools/sessions                  - Iniciar clase
DELETE /api/schools/sessions/:id            - Terminar clase
GET  /api/schools/reports/:id/weekly       - Reporte semanal
GET  /api/schools/enforcement/:deviceId     - Polling enforcement

```text
---

## Base de Datos

### Tablas por Segmento

**Comunes**:

- `profiles` - Usuarios (todos los segmentos)
- `devices` - Dispositivos (todos los segmentos)

**Familias**:

- `child_devices` - Dispositivos de hijos
- `screen_time_logs` - Logs de tiempo de pantalla

**Empresas**:

- `organizations` - Organizaciones
- `organization_members` - Miembros de org
- `organization_metrics` - Métricas time-series
- `esg_reports` - Reportes ESG

**Escuelas**:

- `school_institutions` - Instituciones
- `school_classrooms` - Aulas
- `school_sessions` - Sesiones de clase
- `school_devices` - Dispositivos escolares

---

## Seguridad y Multi-Tenancy

### Isolación de Datos

**RLS (Row Level Security) en Supabase**:

- Familias solo ven sus dispositivos
- Empresas solo ven sus métricas
- Escuelas solo ven sus aulas

**Backend Middleware**:

- `requireAuth` - Verifica autenticación
- `requireOrgAdmin` - Verifica admin de organización
- `requireSchoolAdmin` - Verifica admin de escuela

### Device Agent Auth

**Tokens**:

- Device agents usan JWT tokens
- Tokens incluyen `org_id` o `school_id`
- Backend valida tenant antes de enforcement

---

## Pricing y Billing


- **Free**: 2 dispositivos, sin enforcement
- **Premium**: $4.16/mes anual, $5.99/mes mensual, dispositivos ilimitados


- **Starter**: 10-50 seats, $8/seat/mes
- **Growth**: 51-250 seats, $6.50/seat/mes
- **Scale**: 251-1000 seats, $5/seat/mes
- **Custom**: 1000+ seats, precio a medida


- **Pilot**: Gratis, 60 días, 50 estudiantes
- **Basic**: $1.50/estudiante/año, mínimo 50 estudiantes
- **Institutional**: $2.50/estudiante/año, mínimo 100 estudiantes
- **On-Premise**: A medida

---

## Deploy y Hosting

### Frontend (Dashboards)

- **Vercel**: [https://byebut.com](https://byebut.com)
- **Rutas**:
  - `/dashboard` - Familias
  - `/enterprise/dashboard` - Empresas
  - `/school/dashboard` - Escuelas

### Backend

- **Railway/AWS**: [https://api.byebut.com](https://api.byebut.com)
- **API Routes**:
  - `/api/devices/*` - Familias
  - `/api/organizations/*` - Empresas
  - `/api/schools/*` - Escuelas

### Database

- **Supabase Cloud**: PostgreSQL
- **RLS policies** por tenant
- **Realtime subscriptions** por tenant

---

## Testing

### Tests de Integración

**Archivo**: `tests/integration/dashboard-flow.test.ts`

**Cobertura**:

- ✅ Family Dashboard flow
- ✅ Privacy Dashboard flow
- ✅ School Dashboard flow
- ✅ Corporate Dashboard flow

**Ejecutar**:

```bash
npm run test tests/integration/dashboard-flow.test.ts

```text
### E2E Tests

**Playwright tests**:

- `e2e/landing-journey.spec.ts` - Landing a dashboard
- `e2e/child-management.spec.ts` - Gestión de dispositivos
- `e2e/enforcement.spec.ts` - Enforcement flow

**Ejecutar**:

```bash
npm run test:e2e

```text
---

## Troubleshooting

### Problema: Dashboard no carga datos

**Causas**:

- Backend no corriendo
- Supabase connection error
- RLS policy bloqueando acceso

**Solución**:

1. Verificar backend: `curl [http://localhost:3002/api/health`](http://localhost:3002/api/health`)
2. Verificar Supabase: Check RLS policies
3. Verificar auth token: Check localStorage

### Problema: Device Agent no se vincula

**Causas**:

- Backend URL incorrecto
- Org/School ID inválido
- Network firewall

**Solución**:

1. Verificar `BYEBUT_BACKEND_URL`
2. Verificar `BYEBUT_ORG_ID` o `BYEBUT_SCHOOL_ID`
3. Check firewall rules

### Problema: Enforcement no funciona

**Causas**:

- Device Agent no corriendo
- Token expirado
- Backend no responde

**Solución**:

1. Verificar Device Agent status
2. Verificar token validity
3. Verificar backend health

---

## Referencias

- Landing Architecture: `docs/LANDING_NEXT_ARCHITECTURE.md`
- Integration: `docs/LANDING_APP_INTEGRATION.md`
- Pricing: `src/lib/pricing.ts`
- Schools API: `server/routes/schools.ts`
- Analytics API: `server/routes/analytics.ts`

## Actualizado

August 8, 2026
````
