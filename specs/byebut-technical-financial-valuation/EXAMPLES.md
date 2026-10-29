# EXAMPLES.md — Ejemplos de Uso del Sistema de Valoración Técnico-Financiera de ByeBut

## Introducción

Este documento proporciona ejemplos prácticos y copiables para usar el Sistema de Valoración Técnico-Financiera de ByeBut. Incluye comandos de ejecución, configuraciones de entrada, ejemplos de salida, casos de uso comunes e interpretación de resultados.

---

## 1. Instalación y Configuración Inicial

### 1.1 Requisitos Previos

Asegurate de tener instalado:

- **Node.js** 18+ (con npm o pnpm)
- **Git** (para análisis de metadata del repositorio)
- **ESLint** y **Pylint** (para análisis de deuda técnica)

### 1.2 Clonar y Configurar el Proyecto

```bash
# Clonar el repositorio de ByeBut
git clone https://github.com/byebut/technical-valuation-system.git
cd technical-valuation-system

# Instalar dependencias
npm install

# Compilar TypeScript
npm run build

# (Opcional) Ejecutar tests para verificar setup
npm run test
```

### 1.3 Configurar Variables de Entorno

Crear archivo `.env.local` en la raíz del proyecto:

```env
# Directorio base del workspace a analizar
WORKSPACE_PATH=/path/to/byebut-remix

# Región por defecto para análisis de costos
DEFAULT_REGION=LatAm

# Moneda base para reportes
BASE_CURRENCY=USD

# Nivel de detalle de logs (debug, info, warn, error)
LOG_LEVEL=info

# Ruta de almacenamiento de reportes generados
REPORTS_OUTPUT_DIR=./reports

# Opcional: credenciales de APIs externas si integran datos de mercado
# MARKET_DATA_API_KEY=xxx
# MARKET_DATA_API_URL=https://api.example.com
```

Si no deseas crear `.env.local`, el sistema usa valores por defecto.

---

## 2. Caso de Uso 1: Valoración Rápida de Workspace (Modo Por Defecto)

### Descripción

El caso de uso más simple: analizar un workspace completo con configuración estándar y generar un reporte de valoración.

### 2.1 Comando Básico

```bash
# Ejecutar valoración del workspace actual (asume WORKSPACE_PATH o usa ./byebut-remix)
npm run valorate

# Con variable de entorno inline (si no tienes .env.local)
WORKSPACE_PATH=/path/to/byebut-remix npm run valorate
```

### 2.2 Salida Esperada (Console Output)

```
[INFO] 2026-08-29 10:42:33 - Iniciando System de Valoración Técnico-Financiera
[INFO] 2026-08-29 10:42:33 - Workspace: /path/to/byebut-remix
[INFO] 2026-08-29 10:42:33 - Configuración: default (LatAm, USD)

[PHASE 1] Escaneando workspace...
  ✓ Scanner: 1,247 archivos encontrados
  ✓ Módulos detectados: 6 (Landing, Backend, Sidecar, Agent, Supabase, Config)
  ✓ Tiempo: 2.1s

[PHASE 2] Analizando codebase...
  ✓ SLOC contados: 85,432 (TS: 34.2k, JS: 18.1k, Rust: 15.8k, Python: 12.2k, SQL: 5.1k)
  ✓ Complejidad medida: promedio 6.2, máxima 28
  ✓ Dependencias extraídas: 156 directas (npm), 8 (Cargo), 12 (Python)
  ✓ Tecnologías detectadas: Next.js 14, Express, Axum, FastAPI, Supabase, Redis
  ✓ Tiempo: 8.4s

[PHASE 3] Clasificando atribución...
  ✓ Archivos analizados: 1,247
  ✓ Código de Fundador estimado: 42% (35,681 SLOC)
  ✓ Código Asistido por IA: 38% (32,464 SLOC)
  ✓ Scaffolding/Boilerplate: 20% (17,086 SLOC)
  ✓ Tiempo: 5.2s

[PHASE 4] Calculando costos...
  ✓ COCOMO II (base): 24.8 person-meses (±8.3)
  ✓ COCOMO II (con factor IA): 12.4 person-meses (±4.2)
  ✓ Function Points: 3,847 FP → 46,164 horas-persona
  ✓ Costos de Deuda Técnica: USD 47,200 (LatAm)
  ✓ Costos de Infraestructura (1 año): USD 18,400
  ✓ Tiempo: 3.1s

[PHASE 5] Aplicando metodologías...
  ✓ RCN: USD 942,000 (LatAm) - USD 1,487,000 (US)
  ✓ RCNLD: USD 874,000 (LatAm) - USD 1,374,000 (US)
  ✓ DCF (5 años): USD 2,134,000 (LatAm)
  ✓ Berkus: USD 2,100,000
  ✓ Scorecard: USD 2,850,000
  ✓ Comparables (SaaS): USD 1,800,000 - USD 3,200,000
  ✓ Escenarios Estratégicos: +20% a +80% de prima
  ✓ Tiempo: 4.7s

[VALIDATION] Controles de consistencia...
  ✓ RCN dentro de ±30% de FP: APROBADO
  ✓ RCNLD ≤ RCN: APROBADO
  ✓ Valor terminal razonable: APROBADO
  ✓ Metodologías VC dentro de rangos: APROBADO
  ✓ Status general: APROBADO (0 outliers críticos)

[REPORTS] Generando reportes...
  ✓ Reporte Markdown: /path/to/reports/valuation_report.md (127 KB)
  ✓ Workbook Excel: /path/to/reports/valuation_workbook.xlsx (2.3 MB)
  ✓ Registro de Validación: /path/to/reports/validation_log.json (8.4 KB)

═══════════════════════════════════════════════════════════════

RESUMEN EJECUTIVO
─────────────────

Workspace: ByeBut Remix
SLOC Total: 85,432 líneas
Modules: Landing (18.2k) | Backend (21.4k) | Sidecar (15.8k) | Agent (12.2k) | Supabase (14.5k) | Config (3.3k)

RANGO DE VALORACIÓN
──────────────────
Bajo:  USD 942,000 (RCN base)
Medio: USD 1,850,000 (promedio de metodologías)
Alto:  USD 3,200,000 (Comparables + prima estratégica)

RECOMENDACIÓN PARA PRÓXIMOS PASOS
──────────────────────────────────
✓ Documento completo en: /path/to/reports/valuation_report.md
✓ Workbook para análisis: /path/to/reports/valuation_workbook.xlsx
✓ Revisar supuestos en: SUPUESTOS Y METODOLOGÍA (secc. 3 del reporte)
✓ Validar con datos actuales de mercado (DCF supone USD 50/CAC)

⚠ ADVERTENCIAS
──────────────
- El factor de aceleración por IA (3.8x) es estimado; validar contra benchmarks de mercado
- Datos de atribución basados en git history (limitación: no incluye cambios pre-git)
- Deuda técnica estimada; ejecutar auditoría completa de seguridad para estimar más precisamente

═══════════════════════════════════════════════════════════════

Total time: 23.5 segundos
```

### 2.3 Archivos Generados

```
./reports/
├── valuation_report.md              ← Reporte principal (markdown)
├── valuation_workbook.xlsx          ← Análisis detallado (Excel)
├── validation_log.json              ← Registro de validación (JSON)
└── logs/
    └── valuation_2026-08-29_10-42.log ← Log completo
```

---

## 3. Caso de Uso 2: Valoración con Configuración Personalizada

### Descripción

Ejecutar valoración con parámetros personalizados (región, moneda, supuestos de DCF personalizados, etc.).

### 3.1 Archivo de Configuración Personalizada

Crear archivo `config/custom_config.yaml`:

```yaml
# Configuración Personalizada para Valoración de ByeBut

workspace_path: /path/to/byebut-remix
output_dir: ./reports/custom_valuation

# Datos del Negocio Actuales
business_data:
  current_arr: 0 # Sin ingresos aún (pre-revenue)
  monthly_burn_rate: 8500 # USD/mes
  runway_months: 24
  current_team_size: 3

# Supuestos de DCF (5 años)
dcf_assumptions:
  region: LatAm
  wacc: 0.45 # 45% (WACC para startup temprana en LatAm)
  terminal_growth_rate: 0.03 # 3%
  years: 5

  # Proyecciones anuales
  annual_projections:
    # Año 1: Growth stage (familias beta)
    - year: 1
      cac: 50 # Cost of Acquisition (USD)
      customer_acquisition_rate: 150 # nuevos usuarios/mes
      churn_rate: 0.08 # 8% mensual
      arpu: 15 # USD/mes (promedio de ingresos por usuario)
      gross_margin: 0.70 # 70%
      opex_growth: 1.2 # +20% vs baseline
      capex: 35000 # Inversión en infraestructura (USD)

    # Año 2: Scale-up (expansión de familias)
    - year: 2
      cac: 48
      customer_acquisition_rate: 300
      churn_rate: 0.06
      arpu: 18
      gross_margin: 0.72
      opex_growth: 1.1
      capex: 50000

    # Año 3: Unit economics positivas (escuelas)
    - year: 3
      cac: 45
      customer_acquisition_rate: 500
      churn_rate: 0.05
      arpu: 22
      gross_margin: 0.75
      opex_growth: 1.05
      capex: 60000

    # Año 4-5: Profitabilidad (empresas)
    - year: 4
      cac: 43
      customer_acquisition_rate: 700
      churn_rate: 0.04
      arpu: 25
      gross_margin: 0.76
      opex_growth: 1.03
      capex: 70000

    - year: 5
      cac: 42
      customer_acquisition_rate: 900
      churn_rate: 0.03
      arpu: 28
      gross_margin: 0.77
      opex_growth: 1.02
      capex: 80000

# Parámetros de COCOMO II
cocomo_parameters:
  scale_exponent_a: 2.94
  scale_exponent_b: 1.08
  effort_adjustment_factor: 0.756

# Factores de Aceleración por IA (por tipo de módulo)
ia_acceleration_factors:
  ui: { bajo: 3.0, medio: 4.5, alto: 6.0 }
  backend: { bajo: 2.0, medio: 3.0, alto: 4.0 }
  systems: { bajo: 1.2, medio: 1.6, alto: 2.0 }
  database: { bajo: 2.0, medio: 2.5, alto: 3.0 }

# Tasas de Desarrollador (por región)
developer_rates:
  latam:
    junior: 45
    senior: 75
    architect: 120
  us:
    junior: 120
    senior: 180
    architect: 250
  eu:
    junior: 110
    senior: 165
    architect: 240

# Metodologías VC
vc_methods:
  berkus:
    enabled: true
    # Puntajes máximos por factor (USD)
    factor_caps:
      solid_idea: 500000
      prototype: 500000
      quality_team: 500000
      strategic_relationships: 500000
      product_launch: 500000

  scorecard:
    enabled: true
    baseline_latam: 2500000 # USD (línea base para SaaS seed)
    baseline_us: 5000000

    # Factores de ponderación
    factors:
      management_team:
        weight: 0.30
        average_score: 1.0 # 0 = pobre, 1 = promedio, 2 = excelente
      market_size:
        weight: 0.25
        average_score: 1.2
      technology:
        weight: 0.15
        average_score: 1.3
      competitive_environment:
        weight: 0.10
        average_score: 1.1
      marketing_sales:
        weight: 0.10
        average_score: 0.9
      investment_need:
        weight: 0.05
        average_score: 1.0
      other:
        weight: 0.05
        average_score: 1.0

# Supuestos de Deuda Técnica
technical_debt:
  eslint_severity_weights:
    critical: 1.5
    high: 1.0
    medium: 0.5
  cost_per_kloc: 2.0 # días-persona / KLOC (CAST)

# Supuestos de Infraestructura
infrastructure_costs:
  development:
    postgres: 100 # USD/mes
    redis: 25
    hosting: 200
    cdn: 50
    apis: 50
    total: 425

  staging:
    postgres: 150
    redis: 50
    hosting: 300
    cdn: 100
    apis: 75
    total: 675

  production:
    postgres: 300
    redis: 100
    hosting: 1000
    cdn: 300
    apis: 150
    total: 1850

# Atribuciones Manuales (sobrescrituras)
attributions:
  manual_overrides:
    # Ejemplos: si quieres forzar atribución específica
    - file_pattern: 'src/components/landing/**'
      founder: 0.5
      ai_assisted: 0.3
      scaffolding: 0.2

    - file_pattern: 'rust-sidecar/src/swarm/**'
      founder: 0.7
      ai_assisted: 0.2
      scaffolding: 0.1

# Opciones de Reportes
reporting:
  include_visualizations: true
  include_sensitivity_matrix: true
  include_assumptions_register: true
  include_validation_log: true
  markdown_filename: valuation_report.md
  excel_filename: valuation_workbook.xlsx
  formats:
    - markdown
    - excel
    - json

# Validación de Supuestos
validation:
  strict_mode: false # Si true, rechaza supuestos fuera de rangos documentados
  check_rcn_consistency: true
  check_terminal_value: true
  check_vc_ranges: true
  check_outliers: true
```

### 3.2 Ejecutar con Configuración Personalizada

```bash
# Ejecutar con archivo de configuración personalizado
npm run valorate -- --config config/custom_config.yaml

# Con variables de entorno adicionales
WORKSPACE_PATH=/path/to/byebut-remix \
CONFIG_FILE=config/custom_config.yaml \
npm run valorate
```

### 3.3 Salida Diferenciada (Fragmento)

El reporte ahora incluirá:

```markdown
## 2. SUPUESTOS DE FLUJO DE CAJA (DCF)

### Proyecciones Anuales Personalizadas

| Año | CAC | Nuevos Usuarios | Churn | ARPU | Margen Bruto | Capex |
| --- | --- | --------------- | ----- | ---- | ------------ | ----- |
| 1   | $50 | 150/mes         | 8%    | $15  | 70%          | $35k  |
| 2   | $48 | 300/mes         | 6%    | $18  | 72%          | $50k  |
| 3   | $45 | 500/mes         | 5%    | $22  | 75%          | $60k  |
| 4   | $43 | 700/mes         | 4%    | $25  | 76%          | $70k  |
| 5   | $42 | 900/mes         | 3%    | $28  | 77%          | $80k  |

### WACC Regional: 45% (LatAm Startup Temprana)

El análisis proyecta un VPN conservador debido a:

- Alto riesgo de mercado emergente (prima de riesgo de país: +12%)
- Etapa temprana de capitalización (tamaño de empresa pequeño: +8%)
- Escala no probada a nivel operativo (prima operativa: +10%)
```

---

## 4. Caso de Uso 3: Análisis Comparativo (Múltiples Regiones)

### Descripción

Comparar valuaciones de ByeBut en diferentes regiones (LatAm, US, EU) para informar decisiones de pricing y fundraising.

### 4.1 Ejecutar Análisis Comparativo

```bash
# Opción 1: Ejecutar 3 valuaciones separadas y compararlas manualmente
npm run valorate -- --region LatAm --output ./reports/latam
npm run valorate -- --region US --output ./reports/us
npm run valorate -- --region EU --output ./reports/eu

# Opción 2: Script bash para automatizar
cat > run_regional_comparison.sh << 'EOF'
#!/bin/bash

WORKSPACE_PATH=/path/to/byebut-remix

for REGION in LatAm US EU; do
  echo "Ejecutando valoración para $REGION..."
  REGION=$REGION npm run valorate -- \
    --output ./reports/comparison_$REGION \
    --format markdown,excel,json
done

echo "✓ Análisis comparativo completado"
EOF

chmod +x run_regional_comparison.sh
./run_regional_comparison.sh
```

### 4.2 Comparación de Resultados (Markdown)

```markdown
# ANÁLISIS COMPARATIVO: BYEBUT POR REGIÓN (2026-08-29)

## Rango de Valoración por Región

| Metodología  | LatAm (USD)    | US (USD)       | EU (EUR)       | Múltiplo  |
| ------------ | -------------- | -------------- | -------------- | --------- |
| RCN          | $942,000       | $1,487,000     | €1,240,000     | 1.58x     |
| RCNLD        | $874,000       | $1,374,000     | €1,148,000     | 1.57x     |
| DCF (5y)     | $2,134,000     | $3,280,000     | €2,744,000     | 1.54x     |
| Berkus       | $2,100,000     | $3,500,000     | €3,008,000     | 1.67x     |
| Scorecard    | $2,850,000     | $4,200,000     | €3,618,000     | 1.47x     |
| **PROMEDIO** | **$2,380,000** | **$3,568,000** | **€3,104,000** | **1.50x** |

## Tabla de Conversión a Moneda Local

**Tipos de Cambio Aplicados (2026-08-29):**

- USD/EUR: 1.12
- USD/UYU: 43.50 (si se necesita evaluación en UYU)

| Región | En Moneda Base | En Moneda Local |
| ------ | -------------- | --------------- |
| LatAm  | USD 2,380,000  | UYU 103,530,000 |
| US     | USD 3,568,000  | USD 3,568,000   |
| EU     | EUR 3,104,000  | EUR 3,104,000   |

## Insights de Brecha Regional

### Brecha US vs. LatAm: +1.50x

**Causas:**

- Tasas de desarrollador 2.4-3.0x más altas en US
- WACC regional 35-45% (US) vs. 45-55% (LatAm): prima de riesgo de país
- Múltiplos SaaS US 12-15x ARR vs. LatAm 6-8x ARR

**Implicación para Fundraising:**

- Si levantás en US, valora en USD 3.6M
- Si levantás en LatAm, valora en USD 2.4M
- Negociación: pedir 10-15% premium sobre LatAm debido a expansión potencial

### Brecha EU vs. LatAm: +1.30x

**Causas:**

- Tasas desarrollador EU €110-165/h vs. LatAm USD 45-75/h
- Regulaciones adicionales (GDPR, privacidad infantil) = costos de cumplimiento
- Mercado más maduro = múltiplos SaaS más altos

**Implicación para GTM:**

- Estrategia de precio EU: premium (€35-50/mes vs. USD 20-30/mes)
- Estrategia de costo: considerar development hub LatAm + soporte EU

---

## Recomendaciones Estratégicas

1. **Fundraising:** Presentar USD 2.4M (LatAm) como baseline conservador, USD 3.6M (US) como bullish case
2. **Pricing:** Diferenciar por región con descuentos LatAm (20-30%) vs. US baseline
3. **M&A:** Si adquirente es US/EU, negociar en su moneda local para maximizar valor percibido
```

---

## 5. Caso de Uso 4: Detección de Riesgos y Deuda Técnica

### Descripción

Identificar módulos con alta deuda técnica, estimación de costo de remediación, e impacto en valoración.

### 5.1 Ejecutar Análisis de Deuda Técnica

```bash
# Ejecutar con énfasis en deuda técnica
npm run valorate -- \
  --focus technical-debt \
  --lint-threshold high \
  --output ./reports/debt_analysis
```

### 5.2 Reporte de Deuda Técnica (Fragmento)

El reporte incluirá sección:

```markdown
## 4. ANÁLISIS DE DEUDA TÉCNICA Y RIESGOS

### Resumen Ejecutivo de Deuda Técnica

| Severidad | Cantidad | SLOC Afectado   | Costo de Remediación (LatAm) | Tiempo (días) |
| --------- | -------- | --------------- | ---------------------------- | ------------- |
| CRÍTICA   | 12       | 3,450 SLOC      | $34,500                      | 23 días       |
| ALTA      | 45       | 8,120 SLOC      | $48,720                      | 32 días       |
| MEDIA     | 128      | 5,600 SLOC      | $16,800                      | 11 días       |
| **TOTAL** | **185**  | **17,170 SLOC** | **$100,020**                 | **66 días**   |

### Problemas Críticos Detectados

#### 1. Falta de Validación en Endpoint /devices/heartbeat

- **Archivo:** `server/src/routes/devices.ts` (líneas 187-210)
- **Severidad:** CRÍTICA (seguridad)
- **Problema:** El endpoint no valida el JWT del dispositivo; acepta cualquier estructura
- **Riesgo:** Un atacante puede enviar heartbeats falsos, manipular estado de dispositivo
- **Costo de Fix:** $2,400 (2 días @ USD 75/h promedio LatAm senior)
- **Impacto en Valoración:** -$2,400

#### 2. Índices de BD Faltantes en `devices_unified`

- **Archivo:** `supabase/migrations/schema.sql` (líneas 42-55)
- **Severidad:** CRÍTICA (performance)
- **Problema:** La tabla `devices_unified` carece de índices en columnas `user_id`, `device_type`, `storage_mode`
- **Riesgo:** Queries lentas en escala (100k+ dispositivos)
- **Costo de Fix:** $3,600 (2 días de optimización DB)
- **Impacto en Valoración:** -$3,600

#### 3. Python Device Agent sin Logging Estructurado

- **Archivo:** `device-agent/main.py` (líneas 1-50)
- **Severidad:** ALTA (mantenibilidad)
- **Problema:** Logs en print(), sin structured logging; imposible debuggear en producción
- **Riesgo:** Debugging difícil, debugging en prod imposible
- **Costo de Fix:** $1,800 (1 día de refactoring)
- **Impacto en Valoración:** -$1,800

### Resumen de Categorías de Riesgo
```

SEGURIDAD (39 problemas, $67,200 costo)
├── Falta de validación de entrada (12)
├── Inyección SQL (4) — NOTE: Prevenido por Zod, pero revisar edge cases
├── Secretos en comentarios (8)
├── Falta de rate limiting (8)
└── CORS demasiado permisivo (7)

MANTENIBILIDAD (78 problemas, $22,800 costo)
├── Funciones >200 SLOC (34)
├── Complejidad ciclomática >15 (18)
├── Código duplicado (15)
└── Comentarios desactualizados (11)

PERFORMANCE (45 problemas, $8,400 costo)
├── Queries N+1 (12)
├── Índices faltantes (8)
├── Memoria no liberada (7)
└── Loops innecesarios (18)

DOCUMENTACIÓN (23 problemas, $1,620 costo)
├── README desactualizado (5)
├── APIs sin docstring (12)
└── Supuestos no documentados (6)

```

### Impacto en RCNLD (Costo de Reposición Menos Depreciación)

```

RCN (antes): $942,000
Deuda Técnica: -$100,020
Depreciación (20%): -$168,840
───────────────────
RCNLD (después): $673,140

Conclusión: La deuda técnica reduce el valor en ~10.6% (USD 100k).
Recomendación: Priorizar fixes críticos de seguridad antes de venta/fundraising.

````

---

## 6. Caso de Uso 5: Escenarios Estratégicos y M&A

### Descripción
Evaluar precio de ByeBut bajo diferentes escenarios de comprador estratégico y supuestos de sinergia.

### 6.1 Archivo de Escenarios

Crear `config/ma_scenarios.yaml`:

```yaml
# Escenarios de M&A / Strategic Buyers

acquisition_scenarios:

  # Escenario 1: EdTech Platform (ej: Coursera, Udemy, Skillshare)
  edtech_platform:
    buyer_profile: "Plataforma de educación en línea establecida"
    buyer_region: "US/EU"
    valuation_base: 2800000  # USD, sin sinergia

    synergies:
      # Cross-sell a base existente de usuarios
      cross_sell_customers:
        description: "Vender control parental a 10% de 50M+ usuarios EdTech"
        quantified_value: 450000  # USD (descuento de NPV 5y)

      # Ahorro de integración de tecnología
      tech_integration_savings:
        description: "Usar infraestructura existente (BD, hosting, auth)"
        quantified_value: 200000

      # Expansión geográfica acelerada
      geographic_expansion:
        description: "Acceso a redes de distribución en 40+ países"
        quantified_value: 380000

      # Neutralización de competidor
      competitive_threat:
        description: "Eliminar competencia en vertical de educación"
        quantified_value: 300000

    total_synergies: 1330000
    strategic_premium: 0.65  # 65% prima sobre base
    final_valuation: 4130000  # base + sinergia + prima
    rationale: "EdTech platform obtiene producto complementario diferenciado + cross-sell inmediato"

  # Escenario 2: Incumbente de Control Parental (ej: Net Nanny, Qustodio, Google Family Link)
  parental_control_incumbent:
    buyer_profile: "Empresa establecida de control parental/seguridad familiar"
    buyer_region: "LatAm/US"
    valuation_base: 2200000  # Más bajo por ser comprador LatAm

    synergies:
      cost_of_sales_reduction:
        description: "Reducción de CAC: vender a base de 2M+ usuarios existentes"
        quantified_value: 320000

      tech_stack_consolidation:
        description: "Descartar legacy tech stack; usar Rust sidecar"
        quantified_value: 280000

      developer_team_acquisition:
        description: "Valor del equipo (3 people @ ~60k USD/año = 180k year 1)"
        quantified_value: 400000

      market_expansion:
        description: "Entrar en vertical empresas (B2B) desde B2C existente"
        quantified_value: 220000

    total_synergies: 1220000
    strategic_premium: 0.75  # 75% prima (mayor urgencia estratégica)
    final_valuation: 3420000
    rationale: "Comprador obtiene dev team + tech stack moderno + acceso a segmento B2B nuevo"

  # Escenario 3: OEM de Hardware (ej: Samsung, LG Kids, Amazon Fire Kids)
  hardware_oem:
    buyer_profile: "Fabricante de dispositivos (smart TV, tablets, wearables infantiles)"
    buyer_region: "US/Asia"
    valuation_base: 3200000  # Premium: busca diferenciación de producto

    synergies:
      product_differentiation:
        description: "Integrar ByeBut como feature nativa en dispositivos"
        quantified_value: 600000

      distribution_channel:
        description: "Acceso a retail/online de 500+ partners"
        quantified_value: 350000

      supply_chain_cost_reduction:
        description: "Usar infraestructura existente de IoT"
        quantified_value: 180000

      enterprise_sales:
        description: "Vender ByeBut + hardware empaquetados a empresas"
        quantified_value: 400000

    total_synergies: 1530000
    strategic_premium: 0.85  # 85% prima (buyer es grande, puede pagar premium)
    final_valuation: 5230000
    rationale: "OEM obtiene diferenciador de producto + canal de distribución inmediato"

  # Escenario 4: Telecomunicación (ej: Claro, Movistar, Vodafone)
  telecom_operator:
    buyer_profile: "Operador de telecomunicación con servicio de familia digital"
    buyer_region: "LatAm"
    valuation_base: 1800000  # Descuento LatAm, pero interés estratégico alto

    synergies:
      network_operator_bundle:
        description: "Bundle ByeBut con servicio de internet/mobile (ARPU +$3-5)"
        quantified_value: 520000

      customer_retention:
        description: "Reducir churn de clientes premium (impacto en LTV)"
        quantified_value: 280000

      cost_of_deployment:
        description: "Usar datacenter existente + support team"
        quantified_value: 120000

      regulatory_advantage:
        description: "Cumplimiento de reglamentaciones de protección de menores"
        quantified_value: 160000

    total_synergies: 1080000
    strategic_premium: 0.55  # 55% prima (comprador LatAm, menos capital disponible)
    final_valuation: 2880000
    rationale: "Telecom obtiene feature de retención + cumplimiento regulatorio + diferenciación"

# Opciones de presentación
presentation:
  include_scenario_analysis: true
  highlight_best_case: true
  show_probability_estimates: false  # Opcional
````

### 6.2 Ejecutar Análisis de Escenarios

```bash
npm run valorate -- \
  --scenarios config/ma_scenarios.yaml \
  --output ./reports/ma_analysis
```

### 6.3 Salida: Tabla Comparativa de Escenarios

El reporte generará tabla como:

```markdown
## 9. ESCENARIOS DE M&A Y VALUACIÓN ESTRATÉGICA

### Comparativa de Compradores Estratégicos

| Escenario        | Buyer              | Valoración Base | Sinergia   | Prima | Valoración Final  |
| ---------------- | ------------------ | --------------- | ---------- | ----- | ----------------- |
| EdTech Platform  | Coursera/Udemy     | $2,800,000      | $1,330,000 | 65%   | **$4,130,000**    |
| Control Parental | Qustodio/Net Nanny | $2,200,000      | $1,220,000 | 75%   | **$3,420,000**    |
| OEM Hardware     | Samsung/LG         | $3,200,000      | $1,530,000 | 85%   | **$5,230,000** ⭐ |
| Telecom          | Claro/Movistar     | $1,800,000      | $1,080,000 | 55%   | **$2,880,000**    |

**Escenario Óptimo:** OEM Hardware (Samsung, LG) = USD 5.23M
**Escenario Conservador:** Telecom LatAm = USD 2.88M
**Promedio:** USD 3.94M

### Análisis Detallado: OEM Hardware (Caso Más Atractivo)

**Buyer Profile:**

- Ejemplos: Samsung SmartTV Kids, LG TV Plus, Amazon Fire Tablets
- Geografía: US/Asia
- Tamaño: $5B-50B+ en ingresos anuales
- Interés Estratégico: ALTO (diferenciación de producto)

**Sinergia 1: Product Differentiation ($600k)**

- Integrar ByeBut como feature nativa en smart TV infantiles
- Vender "Samsung SmartTV + Parental Control Premium" como bundle
- Captura de valor: 2-3% de margen incremental en línea de producto

**Sinergia 2: Distribution Channel ($350k)**

- Acceso a 500+ partners retail + plataformas online
- Vender ByeBut como valor agregado en bundle
- Reducción de CAC: de $50/usuario a $5-10 (via retail)

**Sinergia 3: Supply Chain Integration ($180k)**

- Usar infraestructura de IoT existente (cloud, APIs)
- Eliminar costos de hosting independiente
- SLA mejorado vía redundancia de infraestructura

**Sinergia 4: Enterprise Sales ($400k)**

- Vender paquete "dispositivos + software" a empresas / escuelas
- Acceso a sales team establecida de OEM
- Margen premium en venta corporativa

**Total Sinergia:** $1,530,000 (37% del valor base)
**Prima Estratégica:** 85% (buyer es grande, puede pagar premium)
**Valoración Final:** $5,230,000

**Recomendación:** Posicionar OEM como buyer estratégico prioritario.
```

---

## 7. Caso de Uso 6: Interpretación de Resultados y Toma de Decisiones

### 7.1 Lectura del Reporte Markdown

Después de ejecutar `npm run valorate`, abre `./reports/valuation_report.md` y busca estas secciones:

#### Sección 1: Resumen Ejecutivo

```markdown
## RESUMEN EJECUTIVO

Rango de Valoración: USD 942,000 (bajo) — USD 3,200,000 (alto)
Recomendación: USD 2,000,000 (medio)
Confianza: MEDIA (validación cruzada aprobada, pero factor IA estimado)

### ¿Qué significa?

- Rango bajo ($942k) = RCN (costo de recrear el código)
- Rango medio ($2M) = Promedio de DCF + Berkus + Scorecard
- Rango alto ($3.2M) = Comparables SaaS con prima estratégica

### ¿Cuándo usar cada número?

- **Fundraising rounds:** Usar rango medio ($2M) como target dilutivo, rango bajo como floor en negociación
- **M&A evaluation:** Usar rango alto ($3.2M) como asking price; Buyer probablemente ofrecerá 70-80% de esto
- **Insurance/IP valuation:** Usar RCN/RCNLD (bajo) como base técnica
```

#### Sección 2: Metodologías Utilizadas

```markdown
## 2. METODOLOGÍAS DE VALORACIÓN APLICADAS

### 2.1 RCN (Costo de Reposición Nuevo)

- **Fórmula:** Suma de esfuerzo (COCOMO) × tarifa de desarrollador
- **Resultado:** USD 942,000 (LatAm)
- **Ventaja:** Objetivo, basado en datos reales de código
- **Limitación:** No considera valor de negocio (clientes, brand, IP)

### 2.2 DCF (Discounted Cash Flow, 5 años)

- **Fórmula:** VPN(Flujos) + Valor Terminal @ WACC 45%
- **Resultado:** USD 2,134,000
- **Ventaja:** Captura crecimiento potencial + valor futuro
- **Limitación:** Altamente sensible a supuestos de crecimiento (CAC, ARPU, churn)

### 2.3 Berkus (Venture Capital)

- **Fórmula:** Puntajes de 5 factores × máximo por factor
- **Resultado:** USD 2,100,000
- **Ventaja:** Captura "intangibles" (equipo, IP, market fit)
- **Limitación:** Subjetivo; puntajes pueden variar ±30%

### 2.4 Scorecard (Venture Capital)

- **Fórmula:** Baseline regional × ajuste por factores ponderados
- **Resultado:** USD 2,850,000
- **Ventaja:** Normaliza con comparables VC; menos subjetivo
- **Limitación:** Baseline puede no ser preciso si mercado cambió

### 2.5 Comparables SaaS (Multiples Method)

- **Fórmula:** ARR × múltiplo de mercado (ajustado por región)
- **Resultado:** USD 1,800,000 — USD 3,200,000
- **Ventaja:** Basado en benchmarks de mercado
- **Limitación:** ARR de ByeBut es $0 (pre-revenue); múltiplo estimado

---

## ¿Cuál Metodología Elegir?

**Para Fundraising (Seed/Serie A):**

- Usar Scorecard o Berkus (VC investors entienden estos marcos)
- Target: Negociar entre Scorecard y Comparables
- Mensaje: "Comparables sugieren $2.5-3.0M; siendo pre-revenue pedimos $2.0M para dilución razonable"

**Para M&A:**

- Usar RCN como floor (nadie paga menos que costo de recrear)
- Usar DCF + Synergies como mid-point
- Usar Comparables como ceiling (si buyer es plataforma grande)

**Para Insurance/IP Valuation:**

- Usar RCN (técnico, defensible ante auditoría)

**Para Personal:**

- Rango medio de todas las metodologías (USD 2.0-2.3M)
```

#### Sección 3: Supuestos y Metodología

```markdown
## 3. SUPUESTOS Y METODOLOGÍA

### 3.1 Factor de Aceleración por IA

- **Supuesto:** Código asistido por IA acelera 3-6x desarrollo
- **Aplicado:** 3.8x promedio en ByeBut (ajustado por módulo)
- **Confianza:** MEDIA — basado en benchmarks públicos, no en datos internos
- **Sensibilidad:** Si factor es 2x en lugar de 3.8x, valoración baja a USD 1.5M

### 3.2 WACC (Weighted Average Cost of Capital) = 45%

- **Componentes:** Tasa libre de riesgo 5% + prima de riesgo de mercado 12% + prima de startup 15% + prima de país LatAm 13%
- **Interpretación:** Inversionistas exigen retorno 45% para compensar riesgo
- **Validación:** Típico para startups pre-revenue en LatAm

### 3.3 Tasas de Desarrollador (LatAm)

- **Junior:** USD 45/hora (3 años exp)
- **Senior:** USD 75/hora (7+ años exp)
- **Architect:** USD 120/hora (10+ años exp)
- **Validación:** Benchmarks de Upwork, Toptal, mercado local
- **Riesgo:** Si mercado LatAm se aprecia, tasas suben + valoración sube

### 3.4 Múltiplos SaaS (Comparables)

- **Aplicado:** 6-8x ARR para SaaS temprano en LatAm
- **Benchmark:** US/EU usan 12-15x ARR
- **Descuento LatAm:** 20-40% (por riesgo de mercado emergente)
- **Limitación:** ByeBut no tiene ingresos; múltiplo estimado vs. comparable real

### 3.5 Atribución de Código

- **Código de Fundador:** 42%
- **Código Asistido por IA:** 38%
- **Scaffolding/Boilerplate:** 20%
- **Metodología:** Análisis de git history + estilos de código + comentarios
- **Limitación:** No incluye cambios pre-git; estimación sujeta a sesgo

---

### Tabla de Sensibilidad: Cómo Cambia la Valoración

| Factor           | Bajo  | Medio | Alto   | Impacto en DCF |
| ---------------- | ----- | ----- | ------ | -------------- |
| WACC             | 35%   | 45%   | 55%    | +50% / -40%    |
| Factor IA        | 2.0x  | 3.8x  | 6.0x   | -35% / +25%    |
| CAC Inicial      | $70   | $50   | $30    | -30% / +40%    |
| Tarifa Dev LatAm | $60/h | $75/h | $100/h | -15% / +20%    |
| Churn Anual      | 10%   | 6%    | 3%     | -25% / +35%    |

**Conclusión:** Valoración más sensible a WACC y CAC. Validar estos supuestos es crítico.
```

### 7.2 Cómo Leer la Tabla de Excel

El archivo `valuation_workbook.xlsx` contiene 10+ solapas:

| Solapa                | Contenido                            | Cómo Usarla                            |
| --------------------- | ------------------------------------ | -------------------------------------- |
| **Executive Summary** | Rango de valoración, hits clave      | Mostrar a inversores en primeros 2 min |
| **Code Metrics**      | SLOC por módulo, complejidad         | Validar calidad técnica                |
| **Effort Estimation** | COCOMO, FP, horas-persona            | Justificar salario de dev team         |
| **Cost by Module**    | Costo USD por Landing, Backend, etc. | Identificar módulos valiosos           |
| **Technical Debt**    | Riesgos, costo de fix                | Planificar roadmap de tech debt        |
| **Infrastructure**    | Costos de BD, hosting, por región    | Proyectar presupuesto operacional      |
| **IP & Patents**      | Activos de IP identificados          | Incluir en prospectus de inversión     |
| **DCF Model**         | Flujos de caja proyectados, VPN      | Sensibilidad / "what-if" analysis      |
| **VC Methods**        | Berkus, Scorecard puntuaciones       | Entiender evaluación VC                |
| **Comparables**       | Pares SaaS, múltiplos                | Validar contra benchmarks de mercado   |

**Ejemplo: Sensibilidad en Excel**

```
En solapa "DCF Model":
- Celda D5 = WACC (45%)
- Si cambias a 35%: VPN recalcula automáticamente → USD 3.2M
- Si cambias a 55%: VPN → USD 1.4M
- Esto te permite responder "¿qué pasa si...?" en tiempo real
```

### 7.3 Preguntas Clave para Responder

Usa el reporte para responder estas preguntas clave:

#### Pregunta 1: "¿Cuál es el precio mínimo en que debo vender?"

**Respuesta:** RCN / Rango Bajo = USD 942k (costo de recrear)

- No vendas por debajo de RCN a menos que sea liquidación
- Negotiation floor: USD 1.0-1.2M

#### Pregunta 2: "¿Cuál es el target price para fundraising?"

**Respuesta:** Promedio de Berkus + Scorecard = USD 2.5M

- Post-money valuation: USD 2.5M (asumiendo Seed de USD 500k)
- Dilución esperada: 20% (inversor obtiene USD 500k / USD 2.5M)

#### Pregunta 3: "¿Qué factores impactan más la valoración?"

**Respuesta:** WACC, factor IA, CAC inicial

- Validar estos 3 supuestos con máxima precisión
- Si son inciertos, ampliar rangos de valoración (bajo USD 1.5M, alto USD 2.8M)

#### Pregunta 4: "¿Cuáles son los riesgos técnicos que impactan valor?"

**Respuesta:** Deuda técnica = USD 100k de costo de fix

- Si hay buyer interesado, hacer fix de críticos antes de cierre (ROI del 50%+)

#### Pregunta 5: "¿Qué módulo es el más valioso?"

**Respuesta:** Mirar tabla "Cost by Module"

- Típicamente: Backend (APIs, datos) > Sidecar (diferenciador) > Landing (commoditizado)

---

## 8. Troubleshooting y Preguntas Frecuentes

### P: "¿Por qué el reporte dice que mi código vale USD 942k si yo invertí 3 años?"

**R:** USD 942k es el costo de RECREAR el código desde cero, no el valor del negocio.

- Si tienes 10k usuarios pagando USD 5/mes = USD 50k ARR = USD 300k-500k en valor DCF
- Si tienes 0 usuarios = DCF muy bajo, pero RCN sigue siendo USD 942k (te costó USD ~900k crearla)

### P: "¿Por qué hay dos valuaciones completamente diferentes (RCN $942k vs DCF $2.1M)?"

**R:** Midnon cosas distintas:

- **RCN** = Costo de crear (pasado)
- **DCF** = Valor presente de futuros ingresos (futuro)
- Discrepancia es normal en startups pre-revenue. Conforme crece ingresos, convergen.

### P: "Mi código tiene complejidad promedio 6.2 — ¿es bueno o malo?"

**R:** Contexto:

- Promedio industria: 5-8 (bien)
- Alto riesgo: >15 (considerar refactoring)
- Tu 6.2 = bueno, pero hay archivos con complejidad 28 (buscar en detalles)

### P: "¿Qué significa 'factor de aceleración por IA 3.8x'?"

**R:** Significa que con IA, desarrollas 3.8x más rápido.

- Sin IA: 30 meses de desarrollo
- Con IA: 8 meses de desarrollo
- Conforme más IA mejora, factor puede ser 5-6x; conforme maduras el código, factor baja a 1.5x

### P: "¿Por qué WACC es 45% en LatAm pero 20% en US?"

**R:** Prima de riesgo:

- US startup = riesgo bajo (mercado maduro, legal claro) = 20% WACC
- LatAm startup = riesgo alto (marco regulatorio incierto, adopción desconocida) = 45% WACC
- A medida que reduces riesgo, WACC baja → valoración sube

### P: "¿Puedo cambiar supuestos para obtener valuación más alta?"

**R:** Técnicamente sí (edita config.yaml), pero es contraproducente:

- Reporte con supuestos no defendibles pierden credibilidad con investors
- Mejor: hacer el trabajo de actualizar supuestos (validar CAC real, medir churn actual, etc.)
- Resultado: una valoración realista y creíble es más valiosa que una inflada

---

## 9. Integración con Workflows Reales

### 9.1 Workflow de Fundraising (Seed Round)

```bash
# Paso 1: Generar valoración base (default)
npm run valorate

# Paso 2: Customizar supuestos según datos actuales
# (editar config/custom_config.yaml)

# Paso 3: Generar para 3 regiones (si buscas inversión internacional)
./run_regional_comparison.sh

# Paso 4: Generar análisis de deuda técnica (mostrar que código es limpio)
npm run valorate -- --focus technical-debt

# Paso 5: Exportar resultados a Google Slides / PowerPoint manual
# (copiar tabla de valoración, gráficos de Excel)

# Resultado final: Presentación con 5 diapositivas
# - Diap 1: Executive Summary (range USD 1.5M-2.5M)
# - Diap 2: Métrica clave (SLOC, complejidad, deuda técnica)
# - Diap 3: Modelo DCF (proyecciones 5 años)
# - Diap 4: Comparables / Benchmark
# - Diap 5: Supuestos de riesgo
```

### 9.2 Workflow de M&A

```bash
# Paso 1: Generar valuación estratégica con múltiples escenarios
npm run valorate -- --scenarios config/ma_scenarios.yaml

# Paso 2: Generar en moneda del buyer (si es EU → EUR)
npm run valorate -- --base-currency EUR

# Paso 3: Incluir análisis de sinergia
# (el reporte generará tabla de compradores)

# Resultado: Data room incluye
# - valuation_report.md (visión general + justificación)
# - valuation_workbook.xlsx (drill-down técnico)
# - ma_analysis.md (escenarios de buyer + sinergia)
```

---

## 10. Glossary de Términos

| Término       | Definición                                                                              |
| ------------- | --------------------------------------------------------------------------------------- |
| **SLOC**      | Source Lines of Code — líneas de código fuente (excluyendo comentarios/blancos)         |
| **RCN**       | Replacement Cost New — costo de recrear el software desde cero                          |
| **RCNLD**     | RCN menos depreciación — ajusta por deuda técnica y obsolescencia                       |
| **COCOMO**    | Constructive Cost Model — fórmula estándar de estimación de esfuerzo                    |
| **DCF**       | Discounted Cash Flow — valuación basada en flujos de caja futuros                       |
| **WACC**      | Weighted Average Cost of Capital — tasa de descuento de flujos futuros                  |
| **ARR**       | Annual Recurring Revenue — ingresos anuales recurrentes                                 |
| **CAC**       | Cost of Acquisition — costo promedio de adquirir un cliente                             |
| **Berkus**    | Metodología VC que puntúa 5 factores (idea, prototipo, equipo, relaciones, lanzamiento) |
| **Scorecard** | Metodología VC que puntúa contra baseline regional                                      |
| **FP**        | Function Points — unidad de complejidad funcional de software                           |
| **VPN**       | Valor Presente Neto — NPV en castellano                                                 |

---

## 11. Recursos Adicionales

- **Paper COCOMO 2000:** [https://www.sei.cmu.edu/reports/cocomo2.html](cocomo)
- **SaaS Multiples Benchmark (2026):** [https://www.example.com/saas-benchmarks](benchmarks)
- **VC Industry Standards:** [https://nvca.org/](nvca)
- **Guía de Due Diligence Técnica:** Incluido en spec

---

**Versión:** 1.0  
**Fecha:** 2026-08-29  
**Autores:** ByeBut Technical Valuation System  
**Licencia:** Confidencial (ByeBut Inc.)
