# Carbon Model Tier 1 — Documento de Requisitos

**Nombre de la Funcionalidad**: carbon-model-tier1  
**Tipo de Documento**: Requisitos  
**Creado**: 2026-10-04  
**Estado**: Borrador

---

## 1. Introducción

### 1.1 Propósito

Implementar un sistema integral de seguimiento de huella de carbono para generación de código con IA que mida, reporte y monetice las emisiones de CO2 del código generado por agentes de IA. Este sistema proporciona contabilidad de carbono en tiempo real, facturación automática, reportes de cumplimiento ESG y certificados verificables por blockchain.

### 1.2 Contexto de Negocio

**Oportunidad de Mercado**:

- Mercado global de créditos de carbono: \.8B USD (2026) → \ USD (proyección 2030)
- Mercado de generación de código con IA: \.2B USD (2026) → \ USD (proyección 2030)
- Regulación CSRD de la UE (obligatoria 2024-2028): Requiere reporte de emisiones Scope 3
- California SB 253 (2025): Requiere divulgación climática para empresas con ingresos >\
- Regla de Divulgación Climática de la SEC: Reporte Scope 1, 2, 3 para empresas públicas

**Ventaja Competitiva**:

- Primera solución en el mercado de "Seguimiento de Carbono de Código IA"
- Cero competidores directos (Greenly.io, Watershed, Persefoni no rastrean emisiones específicas de código)
- Viento a favor regulatorio (el cumplimiento se vuelve obligatorio)
- Foso técnico: datos + pruebas blockchain + factores de conversión propietarios

**Modelo de Ingresos**:

- Pago por uso: \.01 por gramo de CO2
- Suscripciones por niveles: Starter (\/mes), Pro (\/mes), Enterprise (personalizado)
- Ingresos proyectados Año 1: \ USD
- Ingresos proyectados Año 5: \ USD
- Margen objetivo: 76-88%

### 1.3 Alcance

**Dentro del Alcance**:

- Motor de cálculo de carbono (módulo Rust)
- Seguimiento de emisiones en tiempo real para eventos de generación de código
- Esquema de base de datos para eventos de carbono y facturación
- Endpoints REST API para seguimiento de carbono
- Widgets de dashboard UI para análisis de carbono
- Integración de facturación mensual automática
- Certificados de prueba Merkle verificables por blockchain
- Soporte multi-región con factores de red (Argentina, UE, USA, China, Brasil)
- Factores de carbono específicos por lenguaje (TypeScript, Rust, Python, SQL)
- Integración de reportes ESG (cumplimiento GRI 305, SASB, TCFD)

**Fuera del Alcance** (Iteraciones futuras):

- Integración de marketplace de compensación de carbono (Pachama, Nori, Climeworks)
- Certificación externa ISO 14064 (requiere auditor)
- Telemetría de hardware en tiempo real (medición de consumo CPU/GPU)
- Modelos ML de predicción de carbono
- Dashboards enterprise multi-tenant con acceso basado en roles
- Soluciones de marca blanca para revendedores

### 1.4 Partes Interesadas

| Rol                    | Nombre                              | Responsabilidad                                        |
| ---------------------- | ----------------------------------- | ------------------------------------------------------ |
| **Product Owner**      | Equipo ByeBut                       | Definir requisitos de negocio, estrategia de precios   |
| **Tech Lead**          | Agente Rust                         | Implementar motor de cálculo de carbono, endpoints API |
| **Frontend Dev**       | Equipo Next.js                      | Dashboard UI, visualizaciones, flujos de usuario       |
| **Compliance Officer** | Auditor Externo (futuro)            | Validar cumplimiento ISO 14064                         |
| **Usuarios Finales**   | Desarrolladores, CTOs, Gerentes ESG | Consumir datos de carbono, generar reportes            |

---

## 2. Glosario

| Término                     | Definición                                                                     |
| --------------------------- | ------------------------------------------------------------------------------ |
| **CO2e**                    | Dióxido de Carbono Equivalente (incluye CH4, N2O, otros GEI)                   |
| **Scope 1**                 | Emisiones directas de fuentes propias/controladas                              |
| **Scope 2**                 | Emisiones indirectas de electricidad comprada                                  |
| **Scope 3**                 | Todas las demás emisiones indirectas (cadena de suministro, incluido software) |
| **Factor de Red**           | gramos de CO2 por kWh para red eléctrica (específico por región)               |
| **Inferencia LLM**          | Energía consumida por modelo de IA para generar tokens de salida               |
| **Complejidad Ciclomática** | Medida de complejidad de código (puntos de decisión)                           |
| **Raíz Merkle**             | Hash criptográfico de todos los eventos de carbono (prueba blockchain)         |
| **CSRD**                    | Directiva de Reporte de Sostenibilidad Corporativa (regulación UE)             |
| **GRI 305**                 | Estándar de Iniciativa de Reporte Global para emisiones                        |
| **SASB**                    | Junta de Normas de Contabilidad de Sostenibilidad                              |
| **TCFD**                    | Grupo de Trabajo sobre Divulgaciones Financieras relacionadas con el Clima     |
| **kWh**                     | Kilovatio-hora (unidad de energía)                                             |
| **ISO 14064**               | Estándar internacional para contabilidad y verificación de GEI                 |

---

## 3. Historias de Usuario y Requisitos

### 3.1 Seguimiento de Carbono Core

#### Requisito 1: Calcular Huella de Carbono para Generación de Código

**Historia de Usuario**: Como desarrollador que usa generación de código con IA, quiero que el sistema calcule y muestre automáticamente la huella de carbono del código generado, para que pueda entender el impacto ambiental de mi uso de IA.

**Criterios de Aceptación**:

1. DONDE el usuario genera código con IA (Kiro, Copilot, Claude, etc.), MIENTRAS el código se está escribiendo, EL sistema DEBERÁ calcular la huella de carbono en tiempo real usando la siguiente fórmula:

\\\
total_co2_g = generation_co2_g + storage_co2_g + runtime_co2_g

DONDE:

- generation_co2_g = (llm_tokens_output × 0.00000089 kWh/token) × grid_factor_g_per_kwh
- storage_co2_g = code_lines × 0.0001 g/línea/año
- runtime_co2_g = code_lines × language_factor_mg / 1000

language_factor_mg:

- Rust: 0.6 mg
- JavaScript: 1.0 mg
- Python: 1.05 mg
- SQL: 4.0 mg
- Default: 0.8 mg

grid_factor_g_per_kwh (regional):

- Promedio Global: 385 g/kWh
- Argentina: 156 g/kWh
- UE: 280 g/kWh
- China: 620 g/kWh
- USA: 390 g/kWh
- Brasil: 120 g/kWh
  \\\

2. CUANDO se genera código, EL sistema DEBERÁ devolver un struct \CarbonFootprint\ conteniendo:
   - \generation_co2_g\: CO2 de inferencia LLM (gramos)
   - \code_storage_co2_g\: CO2 de almacenamiento 1 año (gramos)
   - \code_runtime_co2_g\: CO2 de ejecución estimado (gramos)
   - \ otal_co2_g\: Suma de todos los componentes (gramos)
   - \nergy_kwh\: Energía total consumida (kilovatios-hora)
   - \quivalent\: Equivalencias legibles por humanos (árboles, km conducción, litros gasolina)

3. SI la región del usuario no se proporciona explícitamente, EL sistema DEBERÁ usar por defecto "Promedio Global" (385 g/kWh).

4. EL cálculo de carbono DEBERÁ completarse en <10ms (latencia P99) para no bloquear flujos de generación de código.

5. EL cálculo DEBERÁ soportar modo batch (múltiples archivos/eventos en una sola llamada) con <50ms de latencia total para 100 eventos.

**Propiedades de Corrección**:

\\\
ust
// Propiedad 1: Emisiones no negativas
∀ event: CarbonEvent, calculate_carbon(event).total_co2_g >= 0.0

// Propiedad 2: Monotonicidad (más tokens = más CO2)
∀ e1, e2: CarbonEvent where e1.tokens_output < e2.tokens_output,
calculate_carbon(e1).total_co2_g < calculate_carbon(e2).total_co2_g

// Propiedad 3: Varianza regional (China > USA > Argentina)
∀ event: CarbonEvent,
calculate_carbon(event, "china").total_co2_g >
calculate_carbon(event, "usa").total_co2_g >
calculate_carbon(event, "argentina").total_co2_g

// Propiedad 4: Eficiencia de lenguajes (Rust < JavaScript < SQL)
∀ event: CarbonEvent,
calculate_carbon(event, "rust").runtime_co2_g <
calculate_carbon(event, "javascript").runtime_co2_g <
calculate_carbon(event, "sql").runtime_co2_g
\\\

---

#### Requisito 2: Persistir Eventos de Carbono en Base de Datos

**Historia de Usuario**: Como administrador del sistema, quiero que todos los eventos de generación de carbono se persistan en una base de datos con pista de auditoría completa, para que pueda generar reportes mensuales, analizar tendencias y cumplir con regulaciones ESG.

**Criterios de Aceptación**:

1. DONDE ocurre un evento de generación de código, EL sistema DEBERÁ insertar un registro en la tabla \carbon_events\ con el siguiente esquema:

\\\sql
CREATE TABLE carbon_events (
id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
user_id UUID NOT NULL REFERENCES auth.users(id),
event_type TEXT NOT NULL, -- 'code_generation', 'api_call', 'compilation'
lines_generated INT NOT NULL CHECK (lines_generated >= 0),
language TEXT NOT NULL, -- 'javascript', 'rust', 'python', 'sql', 'other'
tokens_input INT NOT NULL CHECK (tokens_input >= 0),
tokens_output INT NOT NULL CHECK (tokens_output >= 0),
region TEXT NOT NULL DEFAULT 'global', -- 'argentina', 'eu', 'usa', 'china', 'brazil'
co2_grams DECIMAL(10, 6) NOT NULL CHECK (co2_grams >= 0),
cost_usd DECIMAL(10, 4) NOT NULL CHECK (cost_usd >= 0),
energy_kwh DECIMAL(10, 6) NOT NULL CHECK (energy_kwh >= 0),
metadata JSONB DEFAULT '{}',
created_at TIMESTAMP DEFAULT NOW(),
INDEX idx_user_created (user_id, created_at DESC),
INDEX idx_event_type (event_type, created_at DESC)
);
\\\

2. CUANDO la inserción tiene éxito, EL sistema DEBERÁ devolver el \vent_id\ (UUID) para seguimiento.

3. SI la inserción falla por violación de restricción, EL sistema DEBERÁ registrar el error y devolver un \400 Bad Request\ con detalles del error.

4. EL sistema DEBERÁ aplicar política de Seguridad a Nivel de Fila (RLS): los usuarios solo pueden leer sus propios eventos de carbono.

\\\sql
CREATE POLICY carbon_events_user_isolation ON carbon_events
FOR SELECT USING (user_id = auth.uid());
\\\

5. EL sistema DEBERÁ soportar inserción masiva (hasta 1,000 eventos por transacción) con <500ms de latencia.

**Propiedades de Corrección**:

\\\
ust
// Propiedad 5: Garantía de persistencia
∀ event: CarbonEvent,
insert_carbon_event(event) returns Ok(event_id)
⟹ ∃ row in carbon_events where row.id = event_id

// Propiedad 6: Aislamiento de usuarios
∀ user1, user2: User where user1.id ≠ user2.id,
query_carbon_events(user1) ∩ query_carbon_events(user2) = ∅

// Propiedad 7: Inmutabilidad (pista de auditoría)
∀ event_id: UUID,
carbon_events WHERE id = event_id NO DEBERÁ permitir UPDATE o DELETE
\\\

---

#### Requisito 3: Agregación de Facturación Mensual

**Historia de Usuario**: Como sistema de facturación, quiero agregar automáticamente el uso mensual de carbono por usuario y generar facturas, para que los usuarios sean cobrados con precisión por sus emisiones de CO2.

**Criterios de Aceptación**:

1. EL sistema DEBERÁ ejecutar un trabajo cron mensual (1 de cada mes, 00:00 UTC) que agregue todos los \carbon_events\ del mes anterior e inserte en \carbon_billing\:

\\\sql
CREATE TABLE carbon_billing (
id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
user_id UUID NOT NULL REFERENCES auth.users(id),
billing_month DATE NOT NULL, -- ej. '2026-10-01'
total_co2_grams DECIMAL(12, 6) NOT NULL CHECK (total_co2_grams >= 0),
total_cost_usd DECIMAL(10, 2) NOT NULL CHECK (total_cost_usd >= 0),
total_energy_kwh DECIMAL(10, 4) NOT NULL CHECK (total_energy_kwh >= 0),
event_count INT NOT NULL CHECK (event_count >= 0),
status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'charged', 'failed', 'refunded'
stripe_invoice_id TEXT,
created_at TIMESTAMP DEFAULT NOW(),
UNIQUE(user_id, billing_month),
INDEX idx_billing_status (status, created_at DESC)
);
\\\

2. DONDE \status = 'pending'\, EL sistema DEBERÁ llamar a la API de Stripe para crear un item de factura:

\\\ ypescript
stripe.invoiceItems.create({
customer: user.stripe_customer_id,
amount: Math.round(total_cost_usd * 100), // centavos
currency: 'usd',
description: \Huella de Carbono - \\,
metadata: {
co2_grams: total_co2_grams,
event_count: event_count,
billing_month: billing_month,
},
});
\\\

3. CUANDO la factura de Stripe se crea con éxito, EL sistema DEBERÁ actualizar \status = 'charged'\ y almacenar \stripe_invoice_id\.

4. SI la API de Stripe falla (error de red, cliente inválido, etc.), EL sistema DEBERÁ actualizar \status = 'failed'\ y reintentar hasta 3 veces con backoff exponencial (1h, 4h, 24h).

5. EL sistema DEBERÁ enviar notificación por email al usuario con detalles de factura y adjunto PDF de reporte de carbono.

**Propiedades de Corrección**:

\\\
ust
// Propiedad 8: Agregación completa
∀ user: User, month: Date,
SUM(carbon_events WHERE user_id = user.id AND month(created_at) = month)
= carbon_billing.total_co2_grams WHERE user_id = user.id AND billing_month = month

// Propiedad 9: Idempotencia (sin doble facturación)
∀ user: User, month: Date,
carbon_billing WHERE user_id = user.id AND billing_month = month
DEBERÁ tener exactamente 1 fila (aplicado por restricción UNIQUE)

// Propiedad 10: Consistencia con Stripe
∀ billing: carbon_billing WHERE status = 'charged',
∃ stripe_invoice WHERE invoice.id = billing.stripe_invoice_id
\\\

---

### 3.2 Endpoints API

#### Requisito 4: POST /api/v1/carbon/event

**Historia de Usuario**: Como desarrollador, quiero enviar un evento de generación de código via API y recibir cálculo inmediato de huella de carbono, para que pueda mostrarlo en mi IDE o herramienta CLI.

**Criterios de Aceptación**:

1. EL endpoint DEBERÁ aceptar solicitudes POST con el siguiente body:

\\\ ypescript
interface CarbonEventRequest {
event_type: 'code_generation' | 'api_call' | 'compilation';
lines_generated: number; // >= 0
language: 'javascript' | 'typescript' | 'rust' | 'python' | 'sql' | 'other';
tokens_input: number; // >= 0
tokens_output: number; // >= 0
region?: string; // opcional, por defecto 'global'
}
\\\

2. EL endpoint DEBERÁ validar:
   - \ okens_output > 0\ (requerido)
   - \lines_generated >= 0\ (requerido)
   - \language\ es uno de los valores permitidos
   - \vent_type\ es uno de los valores permitidos
   - Usuario está autenticado (JWT o Device JWT)

3. CUANDO la validación pasa, EL endpoint DEBERÁ:
   - Llamar función Rust \calculate_carbon()\
   - Insertar en tabla \carbon_events\
   - Devolver 201 Created con respuesta:

\\\ ypescript
interface CarbonEventResponse {
event_id: string; // UUID
co2_grams: number;
cost_usd: number; // = co2_grams * 0.01
energy_kwh: number;
equivalent: {
trees_needed: number; // co2_grams / 21000
km_driving: number; // co2_grams / 0.192
liters_gasoline: number; // co2_grams / 2.31
hours_flights: number; // co2_grams / 255
kWh_coal_equivalent: number; // co2_grams / 0.825
};
balance_remaining_grams: number | null; // si existen créditos prepagados
}
\\\

4. SI la validación falla, EL endpoint DEBERÁ devolver \400 Bad Request\ con detalles de error:

\\\json
{
"error": "INVALID_REQUEST",
"message": "tokens_output debe ser mayor que 0",
"field": "tokens_output"
}
\\\

5. EL endpoint DEBERÁ responder en <200ms (latencia P95) bajo carga normal (100 req/seg).

**Propiedades de Corrección**:

\\\
ust
// Propiedad 11: Consistencia de contrato API
∀ valid_request: CarbonEventRequest,
POST /api/v1/carbon/event WITH valid_request
⟹ Response.status = 201 AND Response.event_id is UUID

// Propiedad 12: Soporte de clave de idempotencia (futuro)
∀ request: CarbonEventRequest WITH idempotency_key = k,
POST /api/v1/carbon/event dos veces con mismo k
⟹ crea exactamente 1 carbon_event
\\\

---

#### Requisito 5: GET /api/v1/carbon/billing/:month

**Historia de Usuario**: Como usuario, quiero ver mi uso de carbono y costo para un mes específico, para que pueda rastrear el gasto y optimizar mi uso de IA.

**Criterios de Aceptación**:

1. EL endpoint DEBERÁ aceptar solicitudes GET con parámetro de ruta:
   - \:month\ formato: \YYYY-MM\ (ej. "2026-10")

2. EL endpoint DEBERÁ validar:
   - Usuario está autenticado
   - Mes es fecha válida (no futuro)
   - Mes está dentro del historial de cuenta del usuario (>= fecha de registro)

3. CUANDO la validación pasa, EL endpoint DEBERÁ devolver:

\\\ ypescript
interface BillingResponse {
billing_month: string; // "2026-10"
total_co2_grams: number;
total_cost_usd: number;
total_energy_kwh: number;
event_count: number;
breakdown: {
code_generation: {
events: number;
co2_grams: number;
cost_usd: number;
};
api_calls: {
events: number;
co2_grams: number;
cost_usd: number;
};
// ... otros tipos de evento
};
status: 'pending' | 'charged' | 'failed' | 'refunded';
stripe_invoice_id: string | null;
next_charge_date: string; // ISO 8601
}
\\\

4. SI no existen eventos para el mes, EL endpoint DEBERÁ devolver \200 OK\ con valores cero:

\\\json
{
"billing_month": "2026-10",
"total_co2_grams": 0,
"total_cost_usd": 0,
"total_energy_kwh": 0,
"event_count": 0,
"breakdown": {},
"status": "pending",
"stripe_invoice_id": null,
"next_charge_date": "2026-10-31T23:59:59Z"
}
\\\

5. EL endpoint DEBERÁ responder en <100ms (latencia P95) con agregación cacheada.

---

#### Requisito 6: GET /api/v1/carbon/analytics

**Historia de Usuario**: Como CTO, quiero ver tendencias de uso de carbono, desglose por lenguaje y recomendaciones de optimización, para que pueda tomar decisiones basadas en datos para reducir emisiones.

**Criterios de Aceptación**:

1. EL endpoint DEBERÁ aceptar solicitudes GET con parámetros de consulta:
   - \
     ange\: "30d" | "6m" | "1y" | "all" (por defecto: "6m")
   - \groupBy\: "day" | "week" | "month" (por defecto: "month")

2. EL endpoint DEBERÁ devolver:

\\\ ypescript
interface AnalyticsResponse {
total_co2_generated: number; // gramos
total_cost: number; // USD
trend: Array<{
period: string; // "2026-10" o "2026-W40" o "2026-10-15"
co2: number;
cost: number;
events: number;
}>;
language_breakdown: {
[language: string]: {
co2: number;
percentage: number;
events: number;
};
};
event_type_breakdown: {
[event_type: string]: {
co2: number;
percentage: number;
events: number;
};
};
recommendations: string[]; // sugerencias generadas por IA
}
\\\

3. LAS recomendaciones DEBERÁN generarse basadas en patrones de uso:
   - SI TypeScript > 2x emisiones Rust, sugerir: "Considera migrar servicios críticos a Rust (reducción 40% carbono)"
   - SI SQL > 30% del total, sugerir: "Optimiza queries con índices y prepared statements"
   - SI crecimiento mes a mes > 20%, sugerir: "Implementa caché para reducir generaciones redundantes"

4. EL endpoint DEBERÁ cachear resultados por 1 hora (Redis) para reducir carga de DB.

---

### 3.3 Dashboard UI

#### Requisito 7: Widget de Dashboard de Carbono

**Historia de Usuario**: Como usuario, quiero ver el uso de carbono de mi mes actual en un widget de dashboard, para que pueda monitorear mi impacto ambiental de un vistazo.

**Criterios de Aceptación**:

1. EL dashboard DEBERÁ mostrar un widget de tarjeta con:
   - Total de CO2 del mes actual (gramos)
   - Costo del mes actual (USD)
   - Energía del mes actual (kWh)
   - Indicador de tendencia (▲ +5% vs mes pasado | ▼ -3% vs mes pasado)
   - Barra de progreso hacia límite mensual (si el tier tiene límite)

2. EL widget DEBERÁ mostrar equivalencias:
   - Árboles necesarios para compensar: \co2_grams / 21000\
   - km de conducción en auto: \co2_grams / 0.192\
   - Litros de gasolina: \co2_grams / 2.31\

3. EL widget DEBERÁ actualizarse en tiempo real via WebSocket cuando ocurran nuevos eventos.

4. EL widget DEBERÁ ser accesible (cumplimiento WCAG AA):
   - Etiquetas de screen reader para todas las métricas
   - Ratio de contraste de color >= 4.5:1
   - Soporte de navegación por teclado

---

#### Requisito 8: Gráfico de Desglose por Lenguaje

**Historia de Usuario**: Como desarrollador, quiero ver qué lenguajes de programación contribuyen más a mi huella de carbono, para que pueda optimizar mis elecciones tecnológicas.

**Criterios de Aceptación**:

1. EL dashboard DEBERÁ mostrar un gráfico de barras horizontales mostrando:
   - Nombre del lenguaje (TypeScript, Rust, Python, SQL, Otro)
   - Contribución de CO2 (gramos)
   - Porcentaje del total
   - Codificado por color según eficiencia (Verde: Rust, Amarillo: JS/TS, Naranja: Python, Rojo: SQL)

2. EL gráfico DEBERÁ ser interactivo:
   - Hover muestra valores exactos
   - Click filtra tabla de eventos a ese lenguaje

3. EL gráfico DEBERÁ cargar en <2 segundos con lazy loading.

---

### 3.4 Pruebas Blockchain

#### Requisito 9: Generar Certificado Raíz Merkle

**Historia de Usuario**: Como oficial de cumplimiento ESG, quiero certificados verificables por blockchain de emisiones de carbono, para que pueda demostrar a auditores que nuestros datos son a prueba de manipulación.

**Criterios de Aceptación**:

1. EL sistema DEBERÁ generar un árbol Merkle de todos los eventos de carbono para un mes dado:

\\\
ust
pub struct CarbonProof {
pub event_hash: [u8; 32], // SHA-256 de JSON de evento
pub merkle_root: [u8; 32], // Raíz Merkle de todos los eventos
pub timestamp: u64, // Unix timestamp
pub blockchain_tx: Option<String>, // Hash tx Polygon/Ethereum (opcional)
}
\\\

2. EL árbol Merkle DEBERÁ construirse usando hashing SHA-256:
   - Nodos hoja: \SHA-256(event.id || event.co2_grams || event.timestamp)\
   - Nodos internos: \SHA-256(left_hash || right_hash)\
   - Raíz: Hash final del árbol

3. EL sistema DEBERÁ almacenar la raíz Merkle en tabla \sg_certificates\:

\\\sql
CREATE TABLE esg_certificates (
id UUID PRIMARY KEY,
user_id UUID NOT NULL REFERENCES auth.users(id),
billing_month DATE NOT NULL,
merkle_root BYTEA NOT NULL, -- 32 bytes
event_count INT NOT NULL,
total_co2_grams DECIMAL(12, 6) NOT NULL,
blockchain_tx TEXT,
created_at TIMESTAMP DEFAULT NOW(),
UNIQUE(user_id, billing_month)
);
\\\

4. EL usuario DEBERÁ poder descargar un PDF de certificado con:
   - Raíz Merkle (codificada en hex)
   - Código QR enlazando a explorador blockchain (si publicado)
   - Resumen: total CO2, eventos, período
   - Firma ByeBut (ECDSA)

5. EL sistema DEBERÁ opcionalmente publicar la raíz Merkle en blockchain Polygon (si usuario habilitó en configuración).

**Propiedades de Corrección**:

\\\
ust
// Propiedad 13: Verificación de prueba Merkle
∀ event: CarbonEvent, certificate: CarbonProof,
verify_merkle_proof(event.hash, certificate.merkle_root, proof_path) = true
⟹ event está incluido en certificado

// Propiedad 14: Detección de manipulación
∀ certificate: CarbonProof,
modify(carbon_events) ⟹ recompute_merkle_root() ≠ certificate.merkle_root
\\\

---

### 3.5 Integración de Reportes ESG

#### Requisito 10: Generar Reporte GRI 305

**Historia de Usuario**: Como gerente ESG, quiero exportar datos de carbono en formato GRI 305 (cumplimiento ISO 14064), para que pueda incluirlo en nuestro reporte anual de sostenibilidad.

**Criterios de Aceptación**:

1. EL sistema DEBERÁ proporcionar un endpoint \GET /api/v1/carbon/reports/gri305\ con parámetros de consulta:
   - \start_date\: ISO 8601 (ej. "2026-01-01")
   - \nd_date\: ISO 8601 (ej. "2026-12-31")

2. EL endpoint DEBERÁ devolver:

\\\ ypescript
interface GRI305Report {
report_type: "GRI 305";
organization: string;
reporting_period: { start: string; end: string };
scope_3_category_1: { // Bienes y servicios comprados
description: "Servicios de generación de código IA";
emissions_tco2e: number; // total_co2_grams / 1_000_000
calculation_method: "Método específico de proveedor (ByeBut Carbon Model)";
data_quality: "Alta (medición directa)";
};
emissions_breakdown: {
by_region: { [region: string]: number };
by_language: { [language: string]: number };
by_month: Array<{ month: string; tco2e: number }>;
};
verification_status: "Verificado por terceros" | "Auto-declarado";
merkle_root: string; // hex
}
\\\

3. EL reporte DEBERÁ ser exportable como PDF con membrete de ByeBut y firma ECDSA.

4. EL reporte DEBERÁ ser cacheable por 24 horas (datos mensuales no cambian retroactivamente).

---

## 4. Requisitos No Funcionales

### 4.1 Rendimiento

| Métrica                              | Objetivo                | Método de Medición    |
| ------------------------------------ | ----------------------- | --------------------- |
| Latencia de cálculo de carbono (P99) | <10ms                   | Benchmarks Rust       |
| Tiempo de respuesta API (P95)        | <200ms                  | Pruebas de carga (k6) |
| Tiempo de carga de dashboard (P75)   | <2s                     | Lighthouse CI         |
| Inserción masiva (1000 eventos)      | <500ms                  | Tests de integración  |
| Trabajo de agregación mensual        | <5min para 100k eventos | Monitoreo de cron job |

### 4.2 Escalabilidad

- Soportar 10,000 usuarios concurrentes (50 req/seg por usuario)
- Manejar 5M eventos de carbono/mes sin degradación de rendimiento
- Particionamiento de base de datos por mes para tabla \carbon_events\
- Caché Redis para consultas de analytics (TTL 1 hora)

### 4.3 Seguridad

- Todos los endpoints API requieren autenticación (JWT o Device JWT)
- Seguridad a Nivel de Fila (RLS) aplicada a nivel de base de datos
- Claves API de Stripe almacenadas en variables de entorno (nunca en código)
- Limitación de tasa: 100 req/min por usuario (ventana deslizante)
- Validación de entrada: rechazar solicitudes con \ okens_output > 1M\ (protección DDoS)

### 4.4 Cumplimiento

- GDPR: Usuarios pueden eliminar sus datos de carbono (derecho al olvido)
- CCPA: Usuarios pueden exportar sus datos de carbono como CSV/JSON
- SOC 2: Logs de auditoría para todas las transacciones de facturación
- ISO 14064: Cálculos de carbono siguen estándar internacional (ver factores de conversión)

### 4.5 Confiabilidad

- SLA de 99.9% de disponibilidad para endpoints API
- Backups de base de datos: snapshots automáticos diarios (Supabase)
- Retry de webhook Stripe: backoff exponencial (3 intentos)
- Degradación elegante: si falla sidecar Rust, fallback a cálculo Express (menor precisión)

### 4.6 Observabilidad

- Logging estructurado: todos los eventos de carbono registrados en \logs/carbon.log\
- Métricas: Métricas Prometheus exportadas (\carbon_events_total\, \carbon_calculation_duration_ms\)
- Alertas: Alerta PagerDuty si falla trabajo de agregación mensual
- Dashboard: Dashboard Grafana para tendencias de carbono en tiempo real

---

## 5. Resumen de Criterios de Aceptación

| ID      | Requisito                         | Test de Aceptación                                  |
| ------- | --------------------------------- | --------------------------------------------------- |
| **R1**  | Calcular huella de carbono        | Test unitario: \ est_carbon_calculation_accuracy()\ |
| **R2**  | Persistir eventos en DB           | Test de integración: \ est_carbon_event_insert()\   |
| **R3**  | Agregación de facturación mensual | Test E2E: \ est_monthly_billing_cron()\             |
| **R4**  | POST /api/v1/carbon/event         | Test API: \ est_carbon_event_endpoint()\            |
| **R5**  | GET /api/v1/carbon/billing/:month | Test API: \ est_billing_endpoint()\                 |
| **R6**  | GET /api/v1/carbon/analytics      | Test API: \ est_analytics_endpoint()\               |
| **R7**  | Widget de dashboard               | Test E2E: \ est_dashboard_widget_renders()\         |
| **R8**  | Gráfico desglose por lenguaje     | Test E2E: \ est_language_chart_interaction()\       |
| **R9**  | Certificado raíz Merkle           | Test unitario: \ est_merkle_proof_generation()\     |
| **R10** | Reporte GRI 305                   | Test de integración: \ est_gri305_report_export()\  |

---

## 6. Dependencias y Restricciones

### 6.1 Dependencias Técnicas

| Dependencia           | Versión  | Propósito                   |
| --------------------- | -------- | --------------------------- |
| Rust (Actix-Web)      | 1.75+    | Motor de cálculo de carbono |
| PostgreSQL (Supabase) | 15+      | Persistencia de eventos     |
| Redis                 | 7+       | Caché de analytics          |
| Stripe API            | v2023-10 | Integración de facturación  |
| Next.js               | 14+      | Dashboard UI                |
| Express               | 4.18+    | Gateway API                 |

### 6.2 Servicios Externos

- Stripe: Procesamiento de pagos (dependencia: claves API en vivo)
- Supabase: Base de datos y auth (dependencia: proyecto \cnlkieshcjseyyqnrwx\)
- Polygon: Publicación blockchain (opcional, dependencia: endpoint RPC)

### 6.3 Restricciones

- Precisión de cálculo de carbono: ±5% (debido a variabilidad de factor de red regional)
- Ciclo de facturación: Solo mensual (sin facturación semanal/diaria)
- Moneda: Solo USD (sin soporte multi-moneda en MVP)
- Blockchain: Solo Polygon (no Ethereum mainnet debido a costos de gas)

---

## 7. Riesgos y Mitigaciones

| Riesgo                                         | Probabilidad         | Impacto | Mitigación                                          |
| ---------------------------------------------- | -------------------- | ------- | --------------------------------------------------- |
| Tiempo de inactividad API Stripe               | Baja (99.99% uptime) | Alto    | Lógica de retry + cola de facturas fallidas         |
| Factores de conversión inexactos               | Media                | Media   | Citar fuentes autorizadas (IEA, EPA)                |
| Usuarios disputan facturación                  | Media                | Baja    | Proveer logs detallados de eventos + pruebas Merkle |
| Cambios regulatorios (CSRD)                    | Baja                 | Alta    | Monitorear regulaciones UE trimestralmente          |
| Competidor lanza producto similar              | Alta                 | Media   | Mover rápido (ventana 12 meses)                     |
| Usuarios manipulan el sistema (eventos falsos) | Baja                 | Media   | Limitación de tasa + detección de anomalías         |

---

## 8. Métricas de Éxito (KPIs)

| Métrica                            | Objetivo (Año 1) | Medición                                         |
| ---------------------------------- | ---------------- | ------------------------------------------------ |
| Usuarios Activos Mensuales         | 1,000            | user_ids únicos en \carbon_events\               |
| Ingresos                           | \,000 USD        | \SUM(total_cost_usd)\ de \carbon_billing\        |
| CO2 promedio por usuario           | 125g/mes         | \AVG(total_co2_grams)\ por usuario               |
| Tasa de conversión (gratis → pago) | 15%              | Usuarios con \carbon_billing.status = 'charged'\ |
| Tasa de churn                      | <15%/mes         | Usuarios que dejan de generar eventos            |
| Uptime de API                      | 99.9%            | Monitoreo uptime (Pingdom)                       |
| Tiempo de carga de dashboard       | <2s P75          | Lighthouse CI                                    |

---

## 9. Mejoras Futuras (Fuera de Alcance para MVP)

1. **Marketplace de Compensación de Carbono**: Integrar con Pachama/Nori para compra automática de offsets
2. **Análisis Predictivo**: Modelo ML para proyectar uso mensual y recomendar optimizaciones
3. **Dashboards Multi-tenant**: Clientes enterprise pueden ver uso de carbono de todo el equipo
4. **Telemetría de Hardware en Tiempo Real**: Medir consumo real de CPU/GPU (requiere agente en dispositivo)
5. **Alertas de Presupuesto de Carbono**: Email/SMS cuando usuario excede presupuesto mensual
6. **Certificación ISO 14064**: Verificación por auditor externo (costo: \)
7. **Programa de Revendedor Marca Blanca**: Permitir a otras plataformas integrar seguimiento de carbono ByeBut
8. **Soporte Multi-moneda**: Precios en EUR, GBP, ARS
9. **Certificados NFT Blockchain**: Acuñar NFTs de offset de carbono en Polygon
10. **Comercio de Créditos de Carbono**: Usuarios pueden vender créditos de carbono no utilizados a otros

---

## 10. Apéndice

### 10.1 Referencias

- [Factores de Red IEA 2023](https://www.iea.org/data-and-statistics/data-tools/greenhouse-gas-emissions-from-energy)
- [Regulación CSRD UE](https://ec.europa.eu/info/business-economy-euro/company-reporting-and-auditing/company-reporting/corporate-sustainability-reporting_en)
- [Estándar GRI 305](https://www.globalreporting.org/standards/gri-standards-download-center/)
- [ISO 14064-1:2018](https://www.iso.org/standard/66453.html)
- [Documentación API Stripe](https://stripe.com/docs/api)

### 10.2 Supuestos

- Energía token LLM: 0.00000089 kWh/token (basado en inferencia Claude 3.5 Sonnet)
- Almacenamiento de código: Período de amortización 1 año
- Precios: \.01/gramo CO2 (sujeto a pruebas de mercado)
- Factores de red regionales: Datos IEA 2023 (actualizado anualmente)

---

**Estado del Documento**: Borrador → Listo para Revisión  
**Próximo Paso**: Documento de diseño (arquitectura, modelos de datos, especificaciones API)  
**Tiempo de Implementación Estimado**: 40 horas (2 semanas, 1 desarrollador)
