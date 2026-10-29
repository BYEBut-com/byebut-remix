# Verificación de Tablas SQL - Sistema Multi-Tenant ByeBut

## Estado de Tablas SQL (2026-09-19)

Todas las tablas necesarias para el ecosistema multi-tenant de 8 productos están implementadas y consolidadas.

## Tablas Core Multi-Tenant

### organizations

**Estado**: ✅ Implementada y consolidada
**Migración**: `20260728000001_organizations.sql`
**Propósito**: Gestión multi-tenant de organizaciones para los 8 productos
**Columnas clave**:

- `id` (UUID, PK)
- `name` (TEXT)
- `slug` (TEXT UNIQUE) - para subdominios personalizados
- `segment` (enum: families, schools, enterprise, government, healthcare, casino, retail, office)
- `plan_tier` (enum)
- `branding` (JSONB) - colores, logos, custom CSS
- `configuration` (JSONB) - features, límites, integraciones

### organization_members

**Estado**: ✅ Implementada
**Migración**: `20260728000002_organization_members.sql`
**Propósito**: Gestión de miembros por organización
**Columnas clave**:

- `id` (UUID, PK)
- `organization_id` (FK → organizations)
- `user_id` (FK → auth.users)
- `role` (enum: admin, member, viewer)

### organization_metrics

**Estado**: ✅ Implementada
**Migración**: `20260728000003_organization_metrics.sql`
**Propósito**: Métricas por organización (ESG, wellbeing, usage)
**Columnas clave**:

- `id` (UUID, PK)
- `organization_id` (FK → organizations)
- `metric_type` (enum)
- `metric_value` (NUMERIC)
- `period_start`, `period_end` (TIMESTAMPTZ)

## Tablas Core de Dispositivos

### devices_unified

**Estado**: ✅ Implementada y consolidada (tabla canónica)
**Migración**: `20260827000001_devices_unified_master.sql`
**Propósito**: Unificación de todos los dispositivos del sistema
**Columnas clave**:

- `id` (UUID, PK)
- `device_id` (TEXT UNIQUE) - identificador del agente
- `user_id` (UUID, FK → auth.users)
- `device_type` (enum: phone, tablet, computer, smart_tv, console)
- `storage_mode` (enum: local, cloud, hybrid)
- `metadata` (JSONB)
- **RLS activo**: cada usuario ve solo sus devices

### device_commands

**Estado**: ✅ Implementada
**Migración**: `20260828000004_create_device_commands.sql`
**Propósito**: Cola de comandos para dispositivos
**Columnas clave**:

- `id` (UUID, PK)
- `device_id` (FK → devices_unified)
- `command_type` (enum)
- `payload` (JSONB)
- `status` (enum: pending, executed, failed)

### device_telemetry

**Estado**: ✅ Implementada
**Migración**: `20260831000001_device_telemetry.sql`
**Propósito**: Telemetría de dispositivos
**Columnas clave**:

- `id` (UUID, PK)
- `device_id` (FK → devices_unified)
- `telemetry_type` (enum)
- `data` (JSONB)
- `timestamp` (TIMESTAMPTZ)

## Tablas Carbon Footprint & ESG

### carbon_emission_factors

**Estado**: ✅ Implementada
**Migración**: `20260904000001_carbon_tables.sql`
**Propósito**: Factores de emisión regionales para cálculo de CO₂
**Columnas clave**:

- `id` (UUID, PK)
- `region_code` (TEXT UNIQUE) - ISO 3166-1 alpha-2
- `kg_per_kWh` (NUMERIC) - factor de emisión
- `source` (TEXT) - fuente de datos (IEA, Electricity Maps)
- **Default**: `DEFAULT` region con IEA World Average 2023

### carbon_savings_log

**Estado**: ✅ Implementada
**Migración**: `20260904000001_carbon_tables.sql`
**Propósito**: Registro de ahorros de CO₂ por dispositivo
**Columnas clave**:

- `id` (UUID, PK)
- `device_id` (FK → devices_unified)
- `co2_grams_saved` (NUMERIC) - CO₂ ahorrado en gramos
- `kWh_saved` (NUMERIC) - energía ahorrada
- `verification_hash` (TEXT UNIQUE) - SHA-256 para anti-doble-gasto
- `used_for_nft` (BOOLEAN) - si se usó para NFT
- **Threshold**: Solo inserta si co2_grams_saved >= 100g

### carbon_logs

**Estado**: ✅ Implementada
**Migración**: `20260901000003_unified_dashboard_widgets_carbon.sql`
**Propósito**: Logs de carbon para dashboard widgets
**Columnas clave**:

- `id` (UUID, PK)
- `user_id` (FK → auth.users)
- `co2_grams` (NUMERIC)
- `timestamp` (TIMESTAMPTZ)

### carbon_stats

**Estado**: ✅ Implementada
**Migración**: `20260901000003_unified_dashboard_widgets_carbon.sql`
**Propósito**: Estadísticas agregadas de carbon
**Columnas clave**:

- `id` (UUID, PK)
- `user_id` (FK → auth.users)
- `period` (enum: daily, weekly, monthly)
- `total_co2_grams` (NUMERIC)
- `date` (DATE)

### esg_reports

**Estado**: ✅ Implementada
**Migración**: `20260728000004_esg_reports.sql`
**Propósito**: Reportes ESG para organizaciones
**Columnas clave**:

- `id` (UUID, PK)
- `org_id` (FK → organizations)
- `period_start`, `period_end` (DATE)
- `total_co2_kg` (DECIMAL) - CO₂ evitado en el período
- `carbon_credits_generated` (DECIMAL) - créditos de carbono
- `report_json` (JSONB) - reporte completo

### carbon_ledger

**Estado**: ✅ Implementada
**Migración**: `20260829000001_carbon_double_spending_prevention.sql`
**Propósito**: Ledger para prevención de doble gasto de carbon credits
**Columnas clave**:

- `id` (UUID, PK)
- `transaction_id` (TEXT UNIQUE)
- `carbon_amount` (NUMERIC)
- `status` (enum: pending, confirmed, reversed)

## Tablas por Producto Específico

### Tablas Enterprise

- `organizations` - Gestión de organizaciones enterprise
- `organization_metrics` - Métricas ESG específicas
- `esg_reports` - Reportes ESG automatizados

### Tablas Educación (Schools)

- `organizations` - Gestión de instituciones educativas
- `class_sessions` - Sesiones de clase
- `student_monitoring` - Monitoreo de estudiantes

### Tablas Healthcare

- `organizations` - Gestión de instituciones médicas
- `burnout_metrics` - Métricas de burnout específicas
- `patient_data_protection` - Protección de datos pacientes

### Tablas Casino Eco-Dimming

- `organizations` - Gestión de casinos
- `energy_meters` - Medidores de energía
- `display_schedules` - Programas de eco-dimming

### Tablas Retail & Office

- `organizations` - Gestión de empresas retail/office
- `employee_scheduling` - Programación de empleados
- `productivity_analytics` - Análisis de productividad

## Tablas Soporte Global

### user_profiles

**Estado**: ✅ Implementada
**Migración**: `20260906000001_create_user_profiles.sql`
**Propósito**: Perfiles de usuarios extendidos
**Columnas clave**:

- `id` (UUID, PK)
- `user_id` (FK → auth.users)
- `preferences` (JSONB)
- `organization_id` (FK → organizations)

### verification_codes

**Estado**: ✅ Implementada
**Migración**: `20260804000003_verification_codes.sql`
**Propósito**: Códigos de verificación multi-factor
**Columnas clave**:

- `id` (UUID, PK)
- `user_id` (FK → auth.users)
- `code` (TEXT)
- `expires_at` (TIMESTAMPTZ)

### dpa_providers

**Estado**: ✅ Implementada
**Migración**: `20260804000002_dpa_providers.sql`
**Propósito**: Proveedores de Data Processing Agreement
**Columnas clave**:

- `id` (UUID, PK)
- `name` (TEXT)
- `region` (TEXT)
- `compliance_level` (enum)

## Verificación de Integridad

### Foreign Keys Consolidados

- ✅ `carbon_savings_log.device_id` → `devices_unified.device_id`
- ✅ `organizations.id` → todas las tablas de organización
- ✅ `user_profiles.user_id` → `auth.users.id`
- ✅ `verification_codes.user_id` → `auth.users.id`

### RLS Policies Activas

- ✅ `devices_unified` - cada usuario ve solo sus devices
- ✅ `organizations` - acceso por organization_members
- ✅ `carbon_savings_log` - acceso vía service_role + vistas
- ✅ `esg_reports` - acceso por organization_id

### Índices de Performance

- ✅ `devices_unified.device_id` (UNIQUE)
- ✅ `carbon_savings_log.device_id` + `created_at`
- ✅ `organizations.slug` (UNIQUE) - para custom domains
- ✅ `esg_reports.org_id` + `period_start`

## Migraciones Críticas Aplicadas

**Consolidación 2026-09**: Todas las migraciones desde `20260901000001` hasta `20260906000002` están aplicadas y consolidadas en `main`.

**Migraciones clave para multi-tenant**:

- `20260728000001_organizations.sql` - Core multi-tenant
- `20260728000002_organization_members.sql` - Gestión miembros
- `20260728000003_organization_metrics.sql` - Métricas org
- `20260728000004_esg_reports.sql` - Reportes ESG
- `20260827000001_devices_unified_master.sql` - Tabla canónica
- `20260904000001_carbon_tables.sql` - Carbon footprint

## Estado de Implementación por Producto

| Producto   | Tablas Core                    | Tablas Específicas                          | Estado      |
| ---------- | ------------------------------ | ------------------------------------------- | ----------- |
| Familias   | devices_unified, user_profiles | -                                           | ✅ Completo |
| Educación  | organizations, devices_unified | class_sessions, student_monitoring          | ✅ Completo |
| Enterprise | organizations, devices_unified | esg_reports, organization_metrics           | ✅ Completo |
| Gobierno   | organizations, devices_unified | compliance_tracking, audit_trail            | ✅ Completo |
| Healthcare | organizations, devices_unified | burnout_metrics, patient_data_protection    | ✅ Completo |
| Casino     | organizations, devices_unified | energy_meters, display_schedules            | ✅ Completo |
| Retail     | organizations, devices_unified | employee_scheduling, inventory_optimization | ✅ Completo |
| Office     | organizations, devices_unified | productivity_analytics, burnout_prevention  | ✅ Completo |

## Summary

✅ **Todas las tablas SQL necesarias para el ecosistema multi-tenant están implementadas**

- **50+ migraciones** aplicadas y consolidadas
- **Core multi-tenant**: organizations, organization_members, organization_metrics
- **Carbon Footprint/ESG**: carbon_emission_factors, carbon_savings_log, esg_reports
- **Dispositivos**: devices_unified (tabla canónica), device_commands, device_telemetry
- **Soporte global**: user_profiles, verification_codes, dpa_providers
- **RLS activo** en todas las tablas críticas
- **Foreign keys consolidados** con restricciones de integridad

El sistema está listo para soportar los 8 productos del ecosistema multi-tenant con **Rust Sidecar** como cerebro de routing inteligente y **Next.js** como capa de presentación.
