> **ADDENDUM 2026-11-30 — DOCUMENTO HISTÓRICO**: este archivo es un registro fechado del pasado. El estado vigente del sistema vive en `docs/STATE.md` y las reglas de trabajo en `AGENTS.md`. Conteos, puertos, features y decisiones descritas acá pueden estar desactualizados — si algo de este doc contradice al código o a `docs/STATE.md`, ganan esos.

# Plan de Deployment - Beta Controlada ByeBut Remix

**Fecha:** 2026-07-28
**Objetivo:** Desplegar MVP Familiar para beta controlada con 5-10 familias piloto

---

## Estado Actual

### ✅ Completado

- MVP Familiar implementado (enforcement + screen time tracking + monitoring)
- Migraciones SQL creadas (002_child_devices_enforcement.sql, 003_screen_time_tracking.sql)
- Docker Compose configurado (local + staging)
- Variables de entorno documentadas (.env.example, .env.staging.example)

### ⚠️ Pendiente para Deployment

- Archivo .env real con secrets de producción
- Ejecución de migraciones en base de datos de staging
- Build de producción validado
- Device Agent deployable en dispositivos piloto
- Tests de smoke en staging

---

## Fase 1: Preparación de Variables de Entorno

### 1.1 Crear .env para Staging

````bash
# Copiar template

cp .env.staging.example .env.staging

#
- SUPABASE_URL: URL de proyecto Supabase staging
- SUPABASE_SECRET_KEY: Secret key de Supabase staging
- VITE_SUPABASE_PUBLISHABLE_KEY: Publishable key de Supabase staging
- JWT_SECRET: Generar con: openssl rand -base64 32
- SWARM_ENCRYPTION_KEY: Generar con: openssl rand -base64 32
- MERCADOPAGO_ACCESS_TOKEN: Token de sandbox
- MERCADOPAGO_PUBLIC_KEY: Public key de sandbox

```text
### 1.2 Verificar Secrets Críticos

- [ ] JWT_SECRET tiene 32+ caracteres
- [ ] SWARM_ENCRYPTION_KEY tiene 32+ caracteres
- [ ] Supabase keys son de entorno staging (no producción)
- [ ] Mercado Pago keys son de sandbox (no producción)

---

## Fase 2: Preparación de Base de Datos

### 2.1 Crear Proyecto Supabase Staging

1. Crear nuevo proyecto en Supabase Dashboard
2. Configurar database password seguro
3. Habilitar Row Level Security (RLS)
4. Obtener API keys (publishable + secret)

### 2.2 Ejecutar Migraciones

```bash
# Opción A: Usar script de migraciones

cd migrations
node run-migrations.js

# Opción B: Ejecutar manualmente en Supabase SQL Editor
#
# 001_initial_schema.sql
# 002_extensions.sql
# 003_simulator_tables.sql
# 004_main_tables.sql
# 005_additional_tables.sql
# 006_handle_new_user_trigger.sql
# 007_rls_policies_main.sql
# 008_rls_policies_additional.sql
# 010_adapt_to_existing_schema.sql
# 011_rls_policies_adapted.sql
# 012_unify_users_profiles.sql
# 013_add_missing_foreign_key_indexes.sql
# 014_fix_critical_schema_issues.sql
# 015_fix_triggers_and_devices.sql
# 016_fix_rls_policies.sql
# 017_consents.sql
# 018_deletion_requests.sql
# 019_data_retention_jobs.sql
# 020_fix_trigger_robust.sql
# 021_insert_test_device.sql
# 022_fix_devices_schema_and_insert.sql
# 023_check_users_vs_profiles.sql
# 024_fix_devices_foreign_key.sql
# 025_check_user_id.sql
# 026_force_robust_trigger.sql
# 002_child_devices_enforcement.sql (NUEVO)
# 003_screen_time_tracking.sql (NUEVO)

```text
### 2.3 Verificar Schema

```sql
-- Verificar tablas críticas
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name IN ('child_devices', 'screen_time_sessions', 'screen_time_daily_summary');

-- Verificar RLS policies
SELECT schemaname, tablename, policyname
FROM pg_policies
WHERE tablename IN ('child_devices', 'screen_time_sessions');

```text
---

## Fase 3: Build de Producción

### 3.1 Build Local

```bash
# Instalar dependencias

npm ci

# Build frontend + backend

npm run build

# Verificar output

ls -la dist/

```text
### 3.2 Build Docker

```bash
# Build imagen local

docker build -t byebut-remix:staging .

# Verificar imagen

docker images | grep byebut

```text
### 3.3 Test de Build

```bash
# Ejecutar contenedor localmente

docker run -p 3000:3000 -p 3001:3001 \
  -e NODE_ENV=staging \
  -e DATABASE_URL="postgres://user:pass@host:5432/db" \
  byebut-remix:staging

# Verificar health check

curl [http://localhost:3102/api/monitoring/health](http://localhost:3102/api/monitoring/health)

```text
---

## Fase 4: Deployment Staging

### 4.1 Usar Docker Compose Staging

```bash
# Cargar variables de entorno

export $(cat .env.staging | xargs)

# Levantar servicios

docker-compose -f docker-compose.staging.yml up -d

# Ver logs

docker-compose -f docker-compose.staging.yml logs -f

# Verificar servicios

docker-compose -f docker-compose.staging.yml ps

```text
### 4.2 Verificar Integración

```bash
# Health check backend

curl [http://localhost:3001/api/monitoring/health](http://localhost:3001/api/monitoring/health)

# Health check rust sidecar

curl [http://localhost:8080/health](http://localhost:8080/health)

# Verificar frontend

open [http://localhost:3100](http://localhost:3100)

```text
---

## Fase 5: Device Agent para Pilotos

### 5.1 Preparar Installer

```bash
# En device-agent/

python -m PyInstaller --onefile --windowed main.py

# Output: dist/main.exe (Windows) o dist/main (Mac/Linux)

```text
### 5.2 Configurar Agent para Staging

```python
# En device-agent/config.py

API_BASE_URL = "[https://staging.byebut.com/api"](https://staging.byebut.com/api")  # Cambiar a URL real
REGISTRATION_CODE = "CODE_FROM_DASHBOARD"
HEARTBEAT_INTERVAL = 30

```text
### 5.3 Distribuir a Pilotos

- [ ] Crear installer firmado (Windows)
- [ ] Crear DMG/APP (Mac)
- [ ] Crear .deb/.rpm (Linux)
- [ ] Documentación de instalación
- [ ] Soporte para problemas comunes

---

## Fase 6: Smoke Tests en Staging

### 6.1 Tests Automatizados

```bash
# Ejecutar tests E2E contra staging

E2E_BASE_URL=[http://localhost:3100](http://localhost:3100) npm run test:e2e

# Ejecutar tests unitarios

npm run test

```text
### 6.2 Tests Manuales

- [ ] Registro de nuevo usuario
- [ ] Login con credenciales válidas
- [ ] Crear dispositivo hijo (registration code)
- [ ] Instalar device agent en máquina virtual
- [ ] Link device agent con dashboard
- [ ] Ver heartbeat en dashboard
- [ ] Pausar dispositivo desde dashboard
- [ ] Verificar enforcement en device agent
- [ ] Reanudar dispositivo desde dashboard
- [ ] Ver screen time tracking en dashboard
- [ ] Ver métricas de monitoring

---

## Fase 7: Monitoreo en Beta

### 7.1 Métricas Clave

- Uptime de servicios (app, rust-sidecar, postgres)
- Latencia de API endpoints
- Tasa de errores de device agent
- Screen time accuracy
- Enforcement latency

### 7.2 Logs

- Revisar logs de application errors
- Revisar logs de device agent connection failures
- Revisar logs de enforcement failures

### 7.3 Feedback de Pilotos

- Encuesta de usabilidad
- Reporte de bugs
- Sugerencias de features

---

## Checklist de Go/No-Go para Beta

### Technical

- [ ] Todos los servicios levantan sin errores
- [ ] Health checks responden 200 OK
- [ ] Migraciones ejecutadas exitosamente
- [ ] Tests E2E pasan (>90%)
- [ ] Device agent instala y conecta correctamente
- [ ] Enforcement funciona end-to-end
- [ ] Screen time tracking reporta datos reales

### Security

- [ ] Secrets no están hardcoded en código
- [ ] JWT_SECRET es único y seguro
- [ ] SWARM_ENCRYPTION_KEY es único y seguro
- [ ] RLS policies están habilitadas
- [ ] HTTPS está configurado
- [ ] Rate limiting está activo

### Operations

- [ ] Logs están configurados y accesibles
- [ ] Monitoring endpoints funcionan
- [ ] Backup de base de datos está configurado
- [ ] Rollback plan está documentado
- [ ] Documentación de troubleshooting existe

### User Experience

- [ ] Onboarding flow funciona
- [ ] Device agent installation es simple
- [ ] Dashboard es usable
- [ ] Fallbacks son claros cuando sidecar está down
- [ ] Mensajes de error son útiles

---

## Timeline Sugerido

**Semana 1:** Fase 1-2 (Variables + Database)
**Semana 2:** Fase 3-4 (Build + Deployment Staging)
**Semana 3:** Fase 5 (Device Agent)
**Semana 4:** Fase 6-7 (Smoke Tests + Monitoreo inicial)
**Semana 5-8:** Beta controlada con 5-10 familias

---

## Riesgos y Mitigaciones

| Riesgo                                   | Probabilidad | Impacto | Mitigación                           |
| ---------------------------------------- | ------------ | ------- | ------------------------------------ |
| Device agent no instala en algunos OS    | Media        | Alto    | Testear en Windows/Mac/Linux antes   |
| Enforcement no funciona en ciertas redes | Media        | Alto    | Fallback a UI warning claro          |
| Base de datos Supabase tiene downtime    | Baja         | Alto    | Implementar retry logic + cache      |
| Pilotos reportan bugs críticos           | Alta         | Medio   | Hotfix pipeline rápido               |
| Escalabilidad no suficiente              | Baja         | Medio   | Monitorizar load y escalar si needed |

---

## Comunicación con Pilotos

### Onboarding Email Template

```Hola [Nombre],

Gracias por participar en la beta controlada de ByeBut.

Instrucciones de instalación:

1. Descarga el device agent para tu OS: [LINK]
2. Instálalo siguiendo el video tutorial: [LINK]
3. Regístrate en el dashboard: [LINK]
4. Usa el código de registro: [CODE]

Soporte:

- Email: support@byebut.com
- WhatsApp: [NUMERO]
- Horario: 9am-6pm UTC-3

Expectativas:

- Esta es una beta, pueden haber bugs
- Tu feedback es valioso para mejorar el producto
- Los datos son privados y encriptados

Gracias,
Equipo ByeBut

```text
---

## Post-Beta: Decisiones

### Si Beta es Exitosa (>70% satisfacción)

- Escalar a 50-100 familias
- Mejorar device agent (auto-update)
- Implementar features adicionales (categorización de apps, horarios)

### Si Beta tiene Problemas Críticos

- Pausar onboarding de nuevos pilotos
- Fix bugs críticos
- Relanzar beta con fixes

### Si Beta Falla (<30% satisfacción)

- Análisis post-mortem
- Revisar arquitectura si needed
- Pivot o discontinuar
````

---

## Auditoría de frescura — 2026-11-17 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-07-28
> - Último commit del archivo: 2026-10-29
> - Commits del repo en la ventana de auditoría: 210
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-11-17T04-39-16Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.

---

## Auditoría de frescura — 2026-11-18 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-07-28
> - Último commit del archivo: 2026-10-29
> - Commits del repo en la ventana de auditoría: 211
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-11-18T00-08-04Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.

---

## Auditoría de frescura — 2026-11-19 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-07-28
> - Último commit del archivo: 2026-10-29
> - Commits del repo en la ventana de auditoría: 238
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-11-19T00-49-03Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.
