# 🌍 ByeBut Carbon Engine - Guía de Configuración

**Última actualización:** Agosto 2026
**Estado:** ✅ Implementado y listo para usar

---

## 📋 Resumen

El **Carbon Engine** está completamente implementado con:

- ✅ Go Backend con endpoints de carbono
- ✅ Database schema SQL completo
- ✅ Frontend Carbon Dashboard
- ✅ Sistema de streaming en tiempo real
- ✅ Integración con PostgreSQL

---

## 🚀 Instrucciones de Setup

### Paso 1: Ejecutar Migración de Database

**Opción A: Manual (Recomendada para primera vez)**

1. Ir al dashboard de Supabase: [https://supabase.com/dashboard/project/bcnlkieshcjseyyqnrwx/sql](https://supabase.com/dashboard/project/bcnlkieshcjseyyqnrwx/sql)
2. Copiar el contenido del archivo: `migrations/carbon_engine_schema.sql`
3. Pegar en el editor SQL de Supabase
4. Hacer clic en "Run" para ejecutar el script
5. Verificar que las tablas se crearon correctamente

**Opción B: Automática (vía script)**

````bash
npm run migrate:carbon-engine

```text
_Nota: La opción automática puede tener limitaciones con el API de Supabase. Se recomienda la opción manual._

### Paso 2: Configurar Variables de Entorno

Agrega estas variables a tu `.env`:

```bash
# Go Backend Database Config

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=tu_password
DB_NAME=byebut
DB_SSLMODE=disable

# O usa DATABASE_URL completo

DATABASE_URL=postgresql://postgres:password@localhost:5432/byebut

```text
### Paso 3: Iniciar Go Backend

```bash
cd go-backend
go mod download  # Descargar dependencias
go run main.go

```text
El servidor iniciará en el puerto `8081`.

### Paso 4: Testear Endpoints

```bash
# Health check

curl [http://localhost:8081/health](http://localhost:8081/health)

# Calcular carbon footprint

curl -X POST [http://localhost:8081/api/v1/carbon/calculate](http://localhost:8081/api/v1/carbon/calculate) \
  -H "Content-Type: application/json" \
  -d '{
    "device_id": "test-device",
    "user_id": "test-user",
    "screen_time_reduction_kwh": 5.0,
    "battery_optimization_kwh": 2.0,
    "productivity_hours_saved": 3.0
  }'

# Obtener ESG score

curl [http://localhost:8081/api/v1/esg/score/test-org](http://localhost:8081/api/v1/esg/score/test-org)

# Verificar WebSocket status

curl [http://localhost:8081/api/v1/ws/status](http://localhost:8081/api/v1/ws/status)

```text
### Paso 5: Configurar Frontend Dashboard

El componente `CarbonEnterpriseDashboard.tsx` ya está implementado en:

```landing-next/src/components/dashboard/carbon/CarbonEnterpriseDashboard.tsx

```text
Para usarlo en tu aplicación Next.js:

```tsx
import CarbonEnterpriseDashboard from '@/components/dashboard/carbon/CarbonEnterpriseDashboard';

// En tu página o componente
<CarbonEnterpriseDashboard />;

```text
---

## 📊 Arquitectura del Sistema

```Device Agents (Python/Rust)
     ↓ WebSocket (puerto 8083)
Go Backend - Carbon Engine (puerto 8081)
     ↓ Queries SQL
PostgreSQL - Supabase
     ↓ API REST
Frontend - Next.js (puerto 3000)

```text
---

## 🔌 API Endpoints Disponibles

### Carbon Calculation

- `POST /api/v1/carbon/calculate` - Calcular huella de carbono
- `POST /api/v1/carbon/batch` - Batch de métricas

### Carbon Credits

- `POST /api/v1/carbon/credits/generate` - Generar créditos
- `GET /api/v1/carbon/credits/{creditId}` - Obtener crédito específico

### ESG Scoring

- `GET /api/v1/esg/score/{organizationId}` - Obtener puntaje ESG

### Organization Metrics

- `GET /api/v1/carbon/organization/{organizationId}` - Métricas organizacionales

### Real-time Status

- `GET /api/v1/ws/status` - Estado de conexiones WebSocket

---

## 🗄️ Tablas de Database

1. **carbon_metrics** - Métricas de carbono por dispositivo
2. **carbon_credits** - Créditos de carbono generados
3. **esg_scores** - Puntajes ESG de organizaciones
4. **carbon_aggregated_metrics** - Métricas agregadas por período
5. **carbon_certifications** - Certificaciones ESG emitidas
6. **carbon_credit_transactions** - Transacciones de créditos

---

## ⚡ Características Implementadas

### Go Backend

- ✅ Cálculo de huella de carbono científicamente basado
- ✅ Generación de créditos de carbono verificables
- ✅ Sistema de scoring ESG completo
- ✅ Integración con PostgreSQL
- ✅ Procesamiento en tiempo real con buffering
- ✅ Health checks y monitoring

### Frontend Dashboard

- ✅ Visualización de métricas ESG en tiempo real
- ✅ Sistema de certificaciones con colores
- ✅ Métricas ambientales y económicas
- ✅ Design responsive y profesional
- ✅ Filtros por período (semana, mes, trimestre, año)

### Database

- ✅ Schema completo con relaciones
- ✅ Triggers para updated_at automático
- ✅ Vistas útiles para queries comunes
- ✅ Indexes para optimización

---

## 🧪 Testing

### Test Local

```bash
# 1. Iniciar backend

cd go-backend
go run main.go

# 2. En otra terminal, testear endpoints

curl [http://localhost:8081/health](http://localhost:8081/health)

# 3. Testear cálculo de carbono

curl -X POST [http://localhost:8081/api/v1/carbon/calculate](http://localhost:8081/api/v1/carbon/calculate) \
  -H "Content-Type: application/json" \
  -d @test_carbon_metric.json

```text
### Test Database Connection

El Go Backend tiene fallback a modo mock si la database no está disponible. Verás logs como:

```[Go Backend] Warning: Database initialization failed: connection refused
[Go Backend] Continuing without database (mock mode)

```text
Si la database está conectada correctamente:

```[Go Backend] ✅ Conexión a PostgreSQL establecida correctamente
[Go Backend] ✅ Database health check passed

```text
---

## 📝 Solución de Problemas

### Error: "no required module provides package"

```bash
cd go-backend
go mod tidy
go mod download

```text
### Error: Database connection failed

1. Verifica que PostgreSQL esté corriendo
2. Verifica las credenciales en `.env`
3. Verifica que el schema SQL se ejecutó correctamente

### Error: Migración falla con HTTP 404

Usa la opción manual:

1. Ir a [https://supabase.com/dashboard/project/bcnlkieshcjseyyqnrwx/sql](https://supabase.com/dashboard/project/bcnlkieshcjseyyqnrwx/sql)
2. Ejecutar el SQL manualmente

### Frontend no muestra datos

1. Verifica que el Go Backend esté corriendo
2. Verifica que las variables de entorno estén configuradas
3. Verifica la consola del navegador para errores

---

## 🎯 Próximos Pasos

### Inmediatos

- ✅ Ejecutar migración de database (manual recomendado)
- ✅ Iniciar Go Backend
- ✅ Testear endpoints

### Corto Plazo

- Conectar device agents reales al sistema
- Implementar WebSocket bidireccional
- Agregar más visualizaciones al dashboard

### Mediano Plazo

- Implementar marketplace de carbon credits
- Agregar integración con APIs externas de carbon
- Sistema de certificaciones avanzado

---

## 📞 Soporte

**Documentación técnica:** docs/CARBON_ENGINE_IMPLEMENTATION.md
**Database schema:** migrations/carbon_engine_schema.sql
**Go Backend:** go-backend/main.go
**Frontend Dashboard:** landing-next/src/components/dashboard/carbon/CarbonEnterpriseDashboard.tsx

---

**¡DALE PEÑAROL!** 🟡⚫️⚪️ **¡Te re banco!** 💚🌍
````
