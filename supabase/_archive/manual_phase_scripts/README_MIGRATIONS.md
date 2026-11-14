# Supabase Migraciones Automatizadas

Este directorio contiene scripts automatizados para ejecutar migraciones de Supabase sin necesidad de usar el SQL Editor manualmente.

## Scripts Disponibles

### 1. `auto-migrate.js` - Ejecutar Migraciones

Script automatizado que ejecuta todas las migraciones de multi-model billing:

- Crea tabla `user_roles` (si no existe)
- Crea 6 tablas de billing:
  - `performance_based_contracts` - Contratos de performance (pay-per-kWh/ton CO2)
  - `performance_measurements` - Mediciones diarias de energía/carbono
  - `esg_certifications` - Certificaciones ESG con revenue share
  - `data_analytics_subscriptions` - Suscripciones DaaS
  - `consulting_projects` - Proyectos de consulting
  - `invoices` - Facturación multi-modelo
- Configura RLS (Row Level Security) en todas las tablas
- Crea políticas de seguridad para usuarios y admins
- Crea índices para optimización de consultas
- Crea triggers automáticos de `updated_at`

**Uso:**

```bash
npm run migrate:supabase-auto
```

**Características:**

- ✅ Idempotente: se puede ejecutar múltiples veces sin errores
- ✅ Verifica si las tablas ya existen antes de crearlas
- ✅ Verifica si las políticas ya existen antes de crearlas
- ✅ Usa conexión directa a Supabase (session mode)
- ✅ Maneja errores con mensajes claros

### 2. `verify-migrations.js` - Verificar Migraciones

Script de verificación que confirma que todas las migraciones se aplicaron correctamente:

- Verifica que las 7 tablas existen
- Verifica que RLS está habilitado en todas las tablas
- Lista todas las políticas RLS creadas
- Lista todos los índices creados
- Lista todos los triggers de `updated_at`
- Lista todas las foreign keys

**Uso:**

```bash
npm run verify:supabase-migrations
```

**Salida esperada:**

```
📊 Tablas: 7/7
🔒 RLS: 7/7 habilitado
📜 Políticas: 19
📈 Índices: 38
⚡ Triggers: 5
🔗 Foreign Keys: 6
```

## Configuración

Los scripts usan las credenciales de conexión directa a Supabase (session mode) configuradas en el archivo:

```javascript
const connectionString =
  'postgresql://postgres.bcnlkieshcjseyyqnrwx:NWf8dq9KB:P_znN@aws-0-sa-east-1.pooler.supabase.com:5432/postgres';
```

**IMPORTANTE:** Esta conexión usa el modo sesión (puerto 5432) que es el correcto para migraciones. El modo pooler (puerto 6543) no debe usarse para migraciones.

## Arquitectura de las Tablas

### Tablas de Billing

1. **performance_based_contracts**
   - Contratos para Casino, Government, Retail
   - Modelo: pay-per-kWh o pay-per-ton CO2
   - Campos: setup_fee, monthly_base, per_unit, baseline, current_value

2. **performance_measurements**
   - Mediciones diarias para contratos de performance
   - Calcula savings automáticamente (baseline - measurement)
   - Relación: → performance_based_contracts

3. **esg_certifications**
   - Certificaciones ESG (basic, premium, enterprise)
   - Modelo: revenue share (25% default)
   - Calcula revenue_share_usd automáticamente

4. **data_analytics_subscriptions**
   - Suscripciones DaaS (analytics, benchmarking, insights, api)
   - Modelo: monthly fee + overage per API call
   - Tracking de api_calls_included vs api_calls_used

5. **consulting_projects**
   - Proyectos de consulting (implementation, optimization, esg, training)
   - Modelo: agreed fee o hourly rate
   - Tracking de hours_delivered

6. **invoices**
   - Facturación unificada para todos los modelos
   - Soporta: subscription, performance, one_time, revenue_share, data_analytics, consulting
   - Columnas generadas: tax_usd, total_usd

### Tabla de Roles

7. **user_roles**
   - Gestión de roles de usuario (admin, moderator, user)
   - Referencia: → auth.users
   - Único: (user_id, role)

## Políticas RLS

Todas las tablas tienen 3 políticas base:

1. **service_role_all** - Service role puede hacer todo
2. **users_read_own** - Usuarios autenticados pueden leer sus propios datos
3. **admins_read_all** - Admins pueden leer todos los datos (verifica user_roles)

## Solución de Problemas

### Error: "relation does not exist"

Si recibes este error, ejecuta primero:

```bash
npm run migrate:supabase-auto
```

El script creará todas las tablas faltantes automáticamente.

### Error: "policy already exists"

El script es idempotente y debería manejar esto automáticamente. Si persiste, ejecuta:

```bash
npm run verify:supabase-migrations
```

Para ver el estado actual de las políticas.

### Error: "cannot use generated column in column generation expression"

Esto ocurría en la tabla `invoices` cuando `total_usd` referenciaba `tax_usd` (otra columna generada). Ya está corregido en el script actual.

## Proceso Manual Alternativo

Si prefieres ejecutar migraciones manualmente en el SQL Editor de Supabase:

1. Ve a https://app.supabase.com → tu proyecto → SQL Editor
2. Abre el archivo `EXECUTE_MULTI_MODEL_BILLING_MIGRATIONS.sql`
3. Copia y pega el contenido en el SQL Editor
4. Ejecuta el script

**ADVERTENCIA:** Asegúrate de crear primero la tabla `user_roles` si no existe, ya que las políticas de las otras tablas la referencian.

## Seguridad

- ✅ RLS habilitado en todas las tablas
- ✅ Políticas granulares por usuario y admin
- ✅ Service role con acceso completo
- ✅ Foreign keys con CASCADE/SET NULL apropiados
- ✅ Índices para performance
- ✅ Triggers para timestamps automáticos

## Futuras Migraciones

Para agregar nuevas migraciones:

1. Crea un nuevo script en `supabase/` siguiendo el patrón de `auto-migrate.js`
2. Usa la función `createPolicyIfNotExists()` para políticas idempotentes
3. Agrega el script npm correspondiente en `package.json`
4. Documenta la migración en este README

## Contacto

Para problemas o preguntas sobre migraciones de Supabase, revisa:

- [AGENTS.md](../AGENTS.md) - Documentación operativa del agente
- Skill `supabase` - Documentación de Supabase best practices
- Skill `supabase-postgres-best-practices` - Guía de optimización Postgres
