> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🌍 ByeBut Carbon Engine - Documentación de Implementación

**Última actualización:** Agosto 2026
**Estado:** ✅ Implementado en Go Backend (puerto 8081)
**Versión:** 1.0.0

---

## 📋 Resumen Ejecutivo

El **Carbon Engine** es un microservicio Go de alta performance que calcula, rastrea y monetiza la huella de carbono generada por el uso digital responsable. Este sistema convierte el bienestar digital en créditos de carbono verificables y puntajes ESG para empresas.

**Impacto del Negocio:**

- 🌍 **Mercado ESG:** $35B+ anual
- 💰 **Carbon Credits:** $100B+ anual
- 🏆 **Certificaciones:** Valor de marca y compliance
- 📊 **ROI Corporativo:** Ahorro energético + productividad + carbon credits

---

## 🏗️ Arquitectura del Carbon Engine

### Servicios y Puertos

````Go Backend (Carbon Engine) - Puerto 8081
├── Carbon Calculation Engine
├── ESG Scoring System
├── Carbon Credits Generator
├── Real-time Telemetry Processing
└── API REST Endpoints

```text
### Flujo de Datos

```Device Agents → Go Backend (8081) → Database → Analytics Dashboard
                      ↓
              Carbon Calculations
                      ↓
              ESG Scoring Engine
                      ↓
              Carbon Credits Generation

```text
---

## 🎯 Funcionalidades Principales

### 1. Carbon Calculation Engine 🌍

**Cálculos Científicamente Basados:**

```go
// Constants globales basadas en investigación científica
const (
    carbonIntensityPerKWh = 450.0      // g CO2/kWh (promedio global)
    batteryManufacturingCO2 = 75000.0   // g CO2 por laptop battery
    deviceManufacturingCO2 = 300000.0  // g CO2 por laptop
    averageDeviceLifetimeDays = 1095.0  // 3 años
    costPerKWh = 0.14                  // USD (promedio global)
    averageHourlyWage = 25.0           // USD (productivity)
)

```text
**Métricas Calculadas:**

1. **Ahorro Energético (kWh):**
   - Screen time reduction → energía ahorrada
   - Battery optimization → menor consumo eléctrico
   - Network efficiency → menor data transfer

1. **Huella de Carbono (g CO2):**
   - Total energy saved × carbon intensity
   - Device longevity → manufacturing CO2 reduction
   - E-waste reduction calculation

1. **Impacto Económico (USD):**
   - Energy savings × cost per kWh
   - Productivity hours × hourly wage
   - Device longevity × replacement cost

### 2. ESG Scoring System 📊

**Sistema de Puntuación (0-100):**

```ESG Score = (Environmental × 0.4) + (Social × 0.3) + (Governance × 0.3)

```text
**Niveles de Certificación:**

- 🥇 **Platinum:** 90+ puntos
- 🥈 **Gold:** 80-89 puntos
- 🥉 **Silver:** 70-79 puntos
- 🏅 **Basic:** 60-69 puntos
- 📈 **Developing:** <60 puntos

**Métricas Detalladas:**

- **Environmental:** Carbon intensity, energy efficiency, waste reduction
- **Social:** Employee wellness, work-life balance, digital wellbeing
- **Governance:** ESG compliance, reporting accuracy, certifications

### 3. Carbon Credits Generator 💰

**Generación de Créditos:**

1. **Period-based Calculation:**
   - Agregar métricas de carbono por período
   - Aplicar reglas de verificación
   - Emitir créditos certificados

1. **Credit Lifecycle:**
   - Issued → Active → Used/Expired
   - Valid for 1 year from issuance
   - Transferable between organizations

1. **Marketplace Features:**
   - Internal trading platform
   - External marketplace integration
   - Real-time pricing

---

## 🔌 API Endpoints

### Carbon Calculation

**POST /api/v1/carbon/calculate**

Calcula la huella de carbono completa para un dispositivo.

```json
{
  "device_id": "device-123",
  "user_id": "user-456",
  "organization_id": "org-789",
  "screen_time_reduction_kwh": 5.2,
  "battery_optimization_kwh": 1.8,
  "network_efficiency_kwh": 0.5,
  "productivity_hours_saved": 2.5
}

```text
**Response:**

```json
{
  "status": "calculated",
  "metrics": {
    "total_energy_saved_kwh": 7.5,
    "co2_saved_grams": 3375.0,
    "co2_equivalent_tonnes": 0.003375,
    "productivity_value_usd": 62.5,
    "e_waste_reduced_kg": 15.2
  }
}

```text
### Carbon Credits Generation

**POST /api/v1/carbon/credits/generate**

Genera créditos de carbono para una organización en un período específico.

```json
{
  "organization_id": "org-789",
  "period_start": "2026-01-01T00:00:00Z",
  "period_end": "2026-01-31T23:59:59Z",
  "certification_level": "enterprise"
}

```text
**Response:**

```json
{
  "status": "generated",
  "credits": {
    "credit_id": "CARBON-1234567890",
    "organization_id": "org-789",
    "co2_grams": 500000.0,
    "co2_tonnes": 0.5,
    "energy_saved_kwh": 1111.0,
    "status": "active",
    "certification_id": "CERT-0987654321"
  }
}

```text
### ESG Scoring

**GET /api/v1/esg/score/{organizationId}**

Obtiene el puntaje ESG actual de una organización.

**Response:**

```json
{
  "organization_id": "org-789",
  "score": 78.5,
  "environmental": 85.0,
  "social": 72.0,
  "governance": 78.0,
  "certification_level": "silver",
  "carbon_intensity": 125.5,
  "energy_efficiency": 89.2,
  "wellness_score": 82.0,
  "esg_compliance": true
}

```text
### Organization Carbon Metrics

**GET /api/v1/carbon/organization/{organizationId}**

Obtiene métricas agregadas de carbono para una organización.

**Response:**

```json
{
  "organization_id": "org-789",
  "total_energy_saved_kwh": 15678.5,
  "total_co2_saved_tonnes": 7.055,
  "total_credits_issued": 14,
  "active_credits": 12,
  "device_count": 245,
  "monetary_value_usd": 12500.0,
  "productivity_value_usd": 45000.0,
  "total_value_usd": 57500.0,
  "carbon_credit_market_value": 3500.0
}

```text
---

## 💰 Modelo de Monetización

### Product Tiers

**1. Basic ($99/mes):**

- Reportes mensuales de carbono
- Dashboard básico
- ESG score básico
- Email support

**2. Pro ($499/mes):**

- Analytics en tiempo real
- ESG scoring avanzado
- Carbon credits básicos
- API access
- Priority support

**3. Enterprise ($1,999/mes):**

- White label solution
- Carbon credits marketplace
- ESG certification platinum
- Custom integrations
- Dedicated support
- SLA guarantee

### Revenue Streams

1. **Subscription Recurring:** $99 - $1,999/mes por organización
2. **Carbon Credits Trading:** 5-10% commission por trade
3. **ESG Certification:** $500 - $5,000 por certificación anual
4. **API Usage:** $0.01 per 1,000 API calls
5. **Consulting Services:** $150 - $300/hora

**Proyección de Ingresos (Año 1):**

- 50 organizaciones Basic: $59,400/año
- 20 organizaciones Pro: $119,760/año
- 5 organizaciones Enterprise: $119,940/año
- Carbon Credits Trading: $25,000/año estimado
- **Total:** ~$324,000/año

---

## 🚀 Deployment

### Local Development

```bash
cd go-backend
go run main.go

```text
### Docker Deployment

```bash
docker build -t byebut-carbon-engine .
docker run -p 8081:8081 byebut-carbon-engine

```text
### Railway Deployment

```bash
# Ya configurado en railway.toml

railway up

```text
### Health Check

```bash
curl [http://localhost:8081/health](http://localhost:8081/health)

```text
---

## 📊 Database Schema (Próxima Implementación)

### Tablas Requeridas

```sql
-- Carbon metrics por dispositivo
CREATE TABLE carbon_metrics (
    id UUID PRIMARY KEY,
    device_id VARCHAR(255) NOT NULL,
    user_id VARCHAR(255) NOT NULL,
    organization_id VARCHAR(255),
    timestamp TIMESTAMP NOT NULL,
    total_energy_saved_kwh DECIMAL(10,2),
    co2_saved_grams DECIMAL(10,2),
    productivity_value_usd DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Carbon credits
CREATE TABLE carbon_credits (
    id UUID PRIMARY KEY,
    credit_id VARCHAR(255) UNIQUE NOT NULL,
    organization_id VARCHAR(255) NOT NULL,
    co2_grams DECIMAL(10,2),
    co2_tonnes DECIMAL(10,2),
    energy_saved_kwh DECIMAL(10,2),
    status VARCHAR(50),
    issued_at TIMESTAMP,
    expires_at TIMESTAMP,
    certification_id VARCHAR(255)
);

-- ESG scores
CREATE TABLE esg_scores (
    id UUID PRIMARY KEY,
    organization_id VARCHAR(255) NOT NULL,
    score DECIMAL(5,2),
    environmental DECIMAL(5,2),
    social DECIMAL(5,2),
    governance DECIMAL(5,2),
    certification_level VARCHAR(50),
    calculated_at TIMESTAMP DEFAULT NOW()
);

```text
---

## 🎯 Próximos Pasos

### Inmediatos (Semana 1)

- ✅ Implementar Carbon Engine en Go Backend
- ✅ Crear API endpoints
- ✅ Implementar algoritmos de cálculo
- ⏳ Database integration
- ⏳ Frontend dashboard development

### Corto Plazo (Mes 1-2)

- Database schema implementation
- Real-time data integration
- Frontend Carbon Dashboard
- ESG reporting system
- Carbon credits marketplace MVP

### Mediano Plazo (Mes 3-6)

- External API integrations (carbon databases)
- ESG certification partnerships
- White label solution
- Advanced analytics
- Mobile app integration

### Largo Plazo (Mes 6-12)

- Carbon credits blockchain verification
- AI-powered carbon optimization
- Global expansion
- Enterprise certification program
- IPO preparation

---

## 🌍 Impacto Ambiental Esperado

**Proyección de Ahorro (Año 1 con 100 organizaciones):**

- Energía ahorrada: 1,567,850 kWh
- CO2 reducido: 705.5 toneladas
- E-waste reducido: 4,580 kg
- Valor económico: $575,000 USD

**Impacto Equivalente:**

- 🌳 32,000 árboles plantados
- 🚗 150 autos retirados de circulación
- 🏠 75 hogares energizados con energía limpia
- 💧 3 millones de litros de agua ahorrados

---

## 📞 Contacto y Soporte

**Documentación técnica:** docs/CARBON_ENGINE_IMPLEMENTATION.md
**API Documentation:** /api/docs (Swagger UI)
**Support:** carbon-engine@byebut.com
**Sales:** enterprise@byebut.com

---

**ByeBut Carbon Engine - Transformando Bienestar Digital en Sostenibilidad Global** 🌍💚
````
