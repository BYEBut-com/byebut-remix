# ByeBut Remix - Product Vision

## Propósito del Producto

ByeBut Remix es una plataforma de bienestar digital y control de uso que permite a organizaciones y familias gestionar hábitos tecnológicos, limitar pantallas y medir impacto digital. La solución opera con arquitectura cloud-first, complementada opcionalmente con device agents para enforcement local cuando el contexto lo requiere.

## Segmentos de Negocio (Orden de Prioridad)

### 1. Empresas / Oficinas

**Prioridad:** Principal motor de monetización

**Propuesta de valor:**

- Control de productividad corporativa mediante límites de uso por aplicación/categoría
- Protección de datos corporativos en dispositivos BYOD
- Reporting de bienestar digital para equipos
- Compliance con políticas internas de uso de tecnología
- Reducción de riesgos de burnout digital

**Arquitectura requerida:**

- Cloud-first con SSO corporativo
- Device agent opcional para enforcement en endpoints gestionados
- Dashboard administrativo centralizado

### 2. Familias

**Prioridad:** Segundo frente

**Propuesta de valor:**

- Control parental con límites de tiempo por dispositivo/aplicación
- Monitoreo de hábitos digitales de menores
- Protección contra contenido inapropiado
- Reports de bienestar digital familiar
- Tools para negociación de reglas digitales

**Arquitectura requerida:**

- Cloud-first con perfiles parentales
- Device agent recomendado para enforcement efectivo
- App móvil para monitoreo parental

### 3. Escuelas / Colegios

**Prioridad:** Tercer frente (NO dejar afuera)

**Propuesta de valor:**

- Gestión de uso de dispositivos en aula
- Límites de tiempo por estudiante/grupo
- Reporting de bienestar digital para docentes
- Integración con sistemas escolares existentes
- Tools educativas para hábitos digitales

**Arquitectura requerida:**

- Cloud-first con integración LMS
- Device agent en tablets/laptops escolares
- Dashboard docente y administrativo

### 4. Carbon / ESG

**Prioridad:** Módulo add-on de impacto

**Rol exacto:**

- **NO es el producto principal**
- Módulo opcional que cuantifica impacto ambiental del uso digital
- Datos de consumo de energía por dispositivo/hábito
- Reporting de footprint digital para empresas
- No genera carbon credits ni transacciones de compensación
- Sirve como diferenciador de impacto para segmentos enterprise

**Arquitectura requerida:**

- Módulo de cálculo basado en métricas de uso
- Integración opcional con frameworks ESG corporativos
- No requiere hardware adicional

## Qué NO Somos

- **No es solo familiar:** ByeBut Remix atiende múltiples segmentos con diferente propuesta de valor
- **No es startup de carbon credits:** Carbon/ESG es un módulo de medición, no un marketplace de compensación
- **No es exclusively device-first:** Cloud-first con agents opcionales según contexto
- **No es un parental control genérico:** Bienestar digital integral, no solo bloqueo de contenido
- **No es un tracker de productividad corporativo:** Bienestar digital y límites de uso, no time-tracking granular

## Implicaciones

### Claims y Mensajes

- **Priorizar:** Bienestar digital, control de uso, productividad enterprise
- **Secundario:** Impacto ambiental/ESG como add-on diferenciador
- **Evitar:** Posicionarse como "parental control" o "carbon credit startup"

### Onboarding

- **Empresas:** Flujo enterprise con SSO, trial corporativo, demo de reporting
- **Familias:** Flujo B2C con onboarding rápido, setup de device agent
- **Escuelas:** Flujo B2B educativo con integración LMS, pilot programs
- **Carbon:** Onboarding opcional post-setup principal, upsell enterprise

### Pricing

- **Empresas:** Subscription por seat/usuario, tiers enterprise
- **Familias:** Subscription mensual/anual por familia
- **Escuelas:** Licensing por estudiante/institución
- **Carbon:** Add-on pago para enterprise, gratuito para familias

### Roadmap

- **Core SIEMPRE prioritario:** Bienestar digital, límites de uso, reporting por segmento
- **Secondary:** Mejoras de device agent, integraciones enterprise
- **Tertiary:** Mejoras en módulo Carbon/ESG (jamás bloquear core features)
- **Nunca:** Features exclusivas de carbon que no sirvan a segmentos principales

## Arquitectura Técnica Requerida

- **Cloud-first:** API centralizada, dashboards web, auth centralizado
- **Device Agent opcional:** Para enforcement local cuando el contexto lo requiera
- **Multi-tenant:** Separación clara de datos por segmento (enterprise/familia/escuela)
- **Modular:** Carbon/ESG como módulo independiente que puede ser deshabilitado
- **Extensible:** Framework para agregar nuevos segmentos sin refactorización
