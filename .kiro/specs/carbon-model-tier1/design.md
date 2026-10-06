# Carbon Model Tier 1 — Documento de Diseño

**Nombre de la Funcionalidad**: carbon-model-tier1  
**Tipo de Documento**: Diseño  
**Creado**: 2026-10-04  
**Estado**: Borrador  
**Dependencias**: requirements.md  

---

## 1. Arquitectura del Sistema

### 1.1 Diagrama de Arquitectura de Alto Nivel

\\\
┌──────────────────────────────────────────────────────────────────┐
│                        INTERFACES DE USUARIO                      │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌─────────────────┐  ┌─────────────────┐  ┌──────────────────┐ │
│  │  Next.js        │  │  Plugins IDE    │  │  Herramientas    │ │
│  │  Dashboard      │  │  (VS Code,      │  │  CLI (curl, API) │ │
│  │  (Puerto 3000)  │  │   Cursor)       │  │                  │ │
│  └────────┬────────┘  └────────┬────────┘  └────────┬─────────┘ │
│           │                    │                     │           │
└───────────┼────────────────────┼─────────────────────┼───────────┘
            │                    │                     │
            └────────────────────┴─────────────────────┘
                                 │
                                 ▼
┌──────────────────────────────────────────────────────────────────┐
│                      API GATEWAY (Express)                        │
│                          Puerto 3002                              │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │  Endpoints:                                                │  │
│  │  - POST   /api/v1/carbon/event                            │  │
│  │  - GET    /api/v1/carbon/billing/:month                   │  │
│  │  - GET    /api/v1/carbon/analytics                        │  │
│  │  - GET    /api/v1/carbon/reports/gri305                   │  │
│  │  - POST   /api/v1/carbon/certificate/download             │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                   │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │  Middleware:                                                │ │
│  │  - Autenticación JWT (auth.middleware.ts)                  │ │
│  │  - Limitación de Tasa (100 req/min por usuario)           │ │
│  │  - Validación de Solicitudes (esquemas Zod)               │ │
│  │  - Manejo de Errores (errorHandler.ts)                    │ │
│  │  - Logging (logs estructurados Winston)                   │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                   │
└───────────────────────┬───────────────────────────────────────────┘
                        │
            ┌───────────┴──────────┬──────────────┐
            │                      │              │
            ▼                      ▼              ▼
┌────────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│  RUST SIDECAR      │  │  SUPABASE        │  │  STRIPE API      │
│  (Puerto 8080)     │  │  (PostgreSQL)    │  │  (Facturación)   │
├────────────────────┤  ├──────────────────┤  ├──────────────────┤
│                    │  │                  │  │                  │
│  Motor CarbonModel │  │  Tablas:         │  │  Recursos:       │
│  ├─ calculate()    │  │  - carbon_events │  │  - Facturas      │
│  ├─ batch_calc()   │  │  - carbon_billing│  │  - Clientes      │
│  └─ merkle_proof() │  │  - esg_certs     │  │  - InvoiceItems  │
│                    │  │                  │  │                  │
│  REST API:         │  │  Políticas RLS   │  │  Webhooks        │
│  /carbon/calc      │  │  Activas         │  │  ├─ Paid         │
│                    │  │                  │  │  ├─ Failed       │
│                    │  │                  │  │  └─ Refunded     │
└────────────────────┘  └──────────────────┘  └──────────────────┘
            │                      │                      │
            └──────────────────────┴──────────────────────┘
                                   │
                                   ▼
                        ┌──────────────────┐
                        │  REDIS           │
                        │  (Capa de Caché) │
                        ├──────────────────┤
                        │                  │
                        │  Claves:         │
                        │  - analytics:*   │
                        │  - billing:*     │
                        │  TTL: 1 hora     │
                        │                  │
                        └──────────────────┘
\\\

### 1.2 Secuencia de Flujo de Datos

**Flujo 1: Evento de Generación de Código**

\\\
Usuario (IDE) → POST /api/v1/carbon/event
    ↓
Express valida solicitud (esquema Zod)
    ↓
Express → Rust Sidecar: POST /carbon/calc
    {
      tokens_output: 1500,
      lines_generated: 50,
      language: "typescript",
      region: "argentina"
    }
    ↓
Rust calcula carbono:
    generation_co2_g = 1500 × 0.00000089 × 156 = 0.208 g
    storage_co2_g = 50 × 0.0001 = 0.005 g
    runtime_co2_g = 50 × 1.0 / 1000 = 0.05 g
    total_co2_g = 0.263 g
    ↓
Express → Supabase: INSERT INTO carbon_events
    {
      user_id: "uuid",
      co2_grams: 0.263,
      cost_usd: 0.00263,
      ...
    }
    ↓
Express → Usuario: 201 Created
    {
      event_id: "uuid",
      co2_grams: 0.263,
      cost_usd: 0.00263,
      equivalent: {
        trees_needed: 0.0000125,
        km_driving: 1.37,
        ...
      }
    }
    ↓
Broadcast WebSocket al dashboard (actualización en tiempo real)
\\\

**Flujo 2: Agregación de Facturación Mensual**

\\\
Trabajo Cron (1 de cada mes, 00:00 UTC)
    ↓
Función Supabase: aggregate_monthly_carbon()
    ↓
PARA CADA usuario CON eventos en el mes anterior:
    ↓
    Agregar: SUM(co2_grams), SUM(cost_usd), COUNT(*)
    ↓
    INSERT INTO carbon_billing
        {
          user_id,
          billing_month: "2026-10-01",
          total_co2_grams,
          total_cost_usd,
          status: "pending"
        }
    ↓
    Llamar API Stripe: create_invoice_item()
        ↓
        SI éxito:
            UPDATE status = "charged", stripe_invoice_id
        SINO:
            UPDATE status = "failed", schedule_retry()
    ↓
    Enviar notificación por email (PDF de factura)
\\\

**Flujo 3: Generación de Prueba Merkle**

\\\
Usuario → GET /api/v1/carbon/certificate/download?month=2026-10
    ↓
Express → Supabase: SELECT * FROM carbon_events
    WHERE user_id = user.id AND month(created_at) = "2026-10"
    ↓
Express → Rust Sidecar: POST /carbon/merkle_proof
    {
      events: [
        { id, co2_grams, timestamp },
        ...
      ]
    }
    ↓
Rust calcula árbol Merkle:
    Hashes hoja: SHA-256(event.id || co2 || timestamp)
    Nodos internos: SHA-256(left || right)
    Raíz Merkle: 0xabc123...
    ↓
Express → Supabase: INSERT INTO esg_certificates
    {
      user_id,
      billing_month: "2026-10",
      merkle_root,
      event_count,
      total_co2_grams
    }
    ↓
Express genera PDF de certificado
    ↓
Express → Usuario: Descargar PDF (con código QR, firma)
\\\

---

## 2. Diseño de Componentes

### 2.1 Módulo Rust: \carbon_model.rs\

**Ubicación**: \ust-sidecar/src/modules/carbon_model.rs\

**Propósito**: Motor de cálculo de carbono de alto rendimiento con latencia sub-10ms.

**Definiciones de Struct**:

\\\ust
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

/// Parámetros de entrada para cálculo de carbono
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CarbonCalculationRequest {
    pub event_type: EventType,
    pub lines_generated: usize,
    pub language: Language,
    pub tokens_input: usize,
    pub tokens_output: usize,
    pub region: Region,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum EventType {
    CodeGeneration,
    ApiCall,
    Compilation,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum Language {
    JavaScript,
    TypeScript,
    Rust,
    Python,
    SQL,
    Other,
}

impl Language {
    /// Factor de carbono en miligramos CO2 por línea de código
    pub fn carbon_factor_mg(&self) -> f64 {
        match self {
            Language::Rust => 0.6,
            Language::JavaScript | Language::TypeScript => 1.0,
            Language::Python => 1.05,
            Language::SQL => 4.0,
            Language::Other => 0.8,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum Region {
    GlobalAverage,
    Argentina,
    EU,
    USA,
    China,
    Brazil,
}

impl Region {
    /// Intensidad de carbono de red en gramos CO2 por kWh
    pub fn grid_factor_g_per_kwh(&self) -> f64 {
        match self {
            Region::GlobalAverage => 385.0,
            Region::Argentina => 156.0,
            Region::EU => 280.0,
            Region::USA => 390.0,
            Region::China => 620.0,
            Region::Brazil => 120.0,
        }
    }
}

/// Resultado de salida de cálculo de carbono
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CarbonFootprint {
    pub generation_co2_g: f64,    // Inferencia LLM
    pub code_storage_co2_g: f64,  // Almacenamiento 1 año
    pub code_runtime_co2_g: f64,  // Ejecución estimada
    pub total_co2_g: f64,
    pub energy_kwh: f64,
    pub cost_usd: f64,            // = total_co2_g * 0.01
    pub equivalent: CarbonEquivalent,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CarbonEquivalent {
    pub trees_needed: f64,           // 21kg CO2/árbol/año
    pub km_driving_car: f64,         // 192g CO2/km
    pub liters_gasoline: f64,        // 2.31kg CO2/litro
    pub hours_flights: f64,          // 255g CO2/pasajero-hora
    pub kwh_coal_equivalent: f64,    // 825g CO2/kWh
}

/// Prueba Merkle para verificación blockchain
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CarbonProof {
    pub event_hash: Vec<u8>,         // SHA-256 (32 bytes)
    pub merkle_root: Vec<u8>,        // SHA-256 (32 bytes)
    pub proof_path: Vec<Vec<u8>>,    // Hashes hermanos
    pub timestamp: u64,              // Unix timestamp
    pub blockchain_tx: Option<String>, // Hash tx Polygon
}

/// Motor de cálculo core
pub struct CarbonModel {
    // Tablas de búsqueda pre-computadas para rendimiento
    language_factors: std::collections::HashMap<Language, f64>,
    region_factors: std::collections::HashMap<Region, f64>,
}

impl CarbonModel {
    pub fn new() -> Self {
        // Inicializar tablas de búsqueda
        let mut language_factors = std::collections::HashMap::new();
        language_factors.insert(Language::Rust, 0.6);
        language_factors.insert(Language::JavaScript, 1.0);
        language_factors.insert(Language::TypeScript, 1.0);
        language_factors.insert(Language::Python, 1.05);
        language_factors.insert(Language::SQL, 4.0);
        language_factors.insert(Language::Other, 0.8);

        let mut region_factors = std::collections::HashMap::new();
        region_factors.insert(Region::GlobalAverage, 385.0);
        region_factors.insert(Region::Argentina, 156.0);
        region_factors.insert(Region::EU, 280.0);
        region_factors.insert(Region::USA, 390.0);
        region_factors.insert(Region::China, 620.0);
        region_factors.insert(Region::Brazil, 120.0);

        Self {
            language_factors,
            region_factors,
        }
    }

    /// Calcular huella de carbono para un solo evento
    /// Latencia objetivo: <5ms (P99)
    pub fn calculate(&self, request: &CarbonCalculationRequest) -> CarbonFootprint {
        // 1. CO2 de inferencia LLM
        let llm_energy_kwh = (request.tokens_output as f64) * 0.00000089; // Claude 3.5
        let grid_factor = self.region_factors.get(&request.region).unwrap_or(&385.0);
        let generation_co2_g = llm_energy_kwh * grid_factor;

        // 2. CO2 de almacenamiento (amortización 1 año)
        let code_storage_co2_g = (request.lines_generated as f64) * 0.0001;

        // 3. CO2 de runtime (estimado)
        let language_factor = self.language_factors.get(&request.language).unwrap_or(&0.8);
        let code_runtime_co2_g = (request.lines_generated as f64) * language_factor / 1000.0;

        // 4. Total
        let total_co2_g = generation_co2_g + code_storage_co2_g + code_runtime_co2_g;
        let energy_kwh = llm_energy_kwh; // Simplificación: solo energía LLM
        let cost_usd = total_co2_g * 0.01; // \.01 por gramo

        // 5. Equivalencias
        let equivalent = CarbonEquivalent {
            trees_needed: total_co2_g / 21.0,
            km_driving_car: total_co2_g / 0.192,
            liters_gasoline: total_co2_g / 2.31,
            hours_flights: total_co2_g / 255.0,
            kwh_coal_equivalent: total_co2_g / 0.825,
        };

        CarbonFootprint {
            generation_co2_g,
            code_storage_co2_g,
            code_runtime_co2_g,
            total_co2_g,
            energy_kwh,
            cost_usd,
            equivalent,
        }
    }

    /// Cálculo batch para múltiples eventos
    /// Latencia objetivo: <50ms para 100 eventos
    pub fn calculate_batch(&self, requests: &[CarbonCalculationRequest]) -> Vec<CarbonFootprint> {
        requests.iter().map(|req| self.calculate(req)).collect()
    }

    /// Generar prueba Merkle para lista de eventos
    /// Retorna (merkle_root, proof_path para primer evento)
    pub fn generate_merkle_proof(&self, events: &[CarbonEventData]) -> CarbonProof {
        if events.is_empty() {
            return CarbonProof {
                event_hash: vec![0u8; 32],
                merkle_root: vec![0u8; 32],
                proof_path: vec![],
                timestamp: 0,
                blockchain_tx: None,
            };
        }

        // 1. Computar hashes hoja
        let mut hashes: Vec<Vec<u8>> = events
            .iter()
            .map(|event| {
                let data = format!("{}{}{}", event.id, event.co2_grams, event.timestamp);
                Sha256::digest(data.as_bytes()).to_vec()
            })
            .collect();

        // 2. Construir árbol Merkle (bottom-up)
        let mut proof_path = Vec::new();
        let target_index = 0; // Generar prueba para primer evento

        while hashes.len() > 1 {
            let mut next_level = Vec::new();
            let mut i = 0;

            while i < hashes.len() {
                if i + 1 < hashes.len() {
                    // Existe par
                    let left = &hashes[i];
                    let right = &hashes[i + 1];
                    let combined = [left.as_slice(), right.as_slice()].concat();
                    let parent_hash = Sha256::digest(&combined).to_vec();
                    next_level.push(parent_hash);

                    // Almacenar hermano para ruta de prueba
                    if i == target_index || i + 1 == target_index {
                        proof_path.push(if i == target_index {
                            right.clone()
                        } else {
                            left.clone()
                        });
                    }

                    i += 2;
                } else {
                    // Nodo impar, promover a siguiente nivel
                    next_level.push(hashes[i].clone());
                    i += 1;
                }
            }

            hashes = next_level;
        }

        let merkle_root = hashes[0].clone();
        let event_hash = Sha256::digest(
            format!("{}{}{}", events[0].id, events[0].co2_grams, events[0].timestamp).as_bytes(),
        )
        .to_vec();

        CarbonProof {
            event_hash,
            merkle_root,
            proof_path,
            timestamp: chrono::Utc::now().timestamp() as u64,
            blockchain_tx: None, // Opcional: publicar en Polygon
        }
    }

    /// Verificar prueba Merkle
    pub fn verify_merkle_proof(&self, proof: &CarbonProof, event: &CarbonEventData) -> bool {
        let mut current_hash = Sha256::digest(
            format!("{}{}{}", event.id, event.co2_grams, event.timestamp).as_bytes(),
        )
        .to_vec();

        // Recorrer ruta de prueba
        for sibling_hash in &proof.proof_path {
            let combined = [current_hash.as_slice(), sibling_hash.as_slice()].concat();
            current_hash = Sha256::digest(&combined).to_vec();
        }

        current_hash == proof.merkle_root
    }
}

/// Struct auxiliar para construcción de árbol Merkle
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CarbonEventData {
    pub id: String,
    pub co2_grams: f64,
    pub timestamp: u64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_carbon_calculation_accuracy() {
        let model = CarbonModel::new();
        let request = CarbonCalculationRequest {
            event_type: EventType::CodeGeneration,
            lines_generated: 50,
            language: Language::TypeScript,
            tokens_input: 1200,
            tokens_output: 1500,
            region: Region::Argentina,
        };

        let result = model.calculate(&request);

        // Esperado: 1500 × 0.00000089 × 156 = 0.208 g (generación)
        //         + 50 × 0.0001 = 0.005 g (almacenamiento)
        //         + 50 × 1.0 / 1000 = 0.05 g (runtime)
        //         = 0.263 g total
        assert!((result.total_co2_g - 0.263).abs() < 0.001, "Esperado ~0.263g, obtenido {}", result.total_co2_g);
        assert_eq!(result.cost_usd, result.total_co2_g * 0.01);
    }

    #[test]
    fn test_language_efficiency_ordering() {
        let model = CarbonModel::new();
        let base_request = CarbonCalculationRequest {
            event_type: EventType::CodeGeneration,
            lines_generated: 100,
            language: Language::Rust,
            tokens_input: 1000,
            tokens_output: 1000,
            region: Region::GlobalAverage,
        };

        let rust_result = model.calculate(&base_request);
        let js_result = model.calculate(&CarbonCalculationRequest {
            language: Language::JavaScript,
            ..base_request.clone()
        });
        let sql_result = model.calculate(&CarbonCalculationRequest {
            language: Language::SQL,
            ..base_request
        });

        // Rust < JavaScript < SQL
        assert!(rust_result.code_runtime_co2_g < js_result.code_runtime_co2_g);
        assert!(js_result.code_runtime_co2_g < sql_result.code_runtime_co2_g);
    }

    #[test]
    fn test_merkle_proof_generation_and_verification() {
        let model = CarbonModel::new();
        let events = vec![
            CarbonEventData {
                id: "event1".to_string(),
                co2_grams: 1.5,
                timestamp: 1234567890,
            },
            CarbonEventData {
                id: "event2".to_string(),
                co2_grams: 2.3,
                timestamp: 1234567891,
            },
        ];

        let proof = model.generate_merkle_proof(&events);
        let is_valid = model.verify_merkle_proof(&proof, &events[0]);

        assert!(is_valid, "Verificación de prueba Merkle falló");
        assert_eq!(proof.merkle_root.len(), 32, "Raíz Merkle debe ser 32 bytes");
    }
}
\\\

**Exposición de API** (\ust-sidecar/src/api/carbon.rs\):

\\\ust
use actix_web::{post, web, HttpResponse, Responder};
use crate::modules::carbon_model::{CarbonCalculationRequest, CarbonModel};

#[post("/carbon/calc")]
pub async fn calculate_carbon(
    model: web::Data<CarbonModel>,
    request: web::Json<CarbonCalculationRequest>,
) -> impl Responder {
    let start = std::time::Instant::now();
    let result = model.calculate(&request);
    let duration_ms = start.elapsed().as_millis();

    // Log para observabilidad
    tracing::info!(
        "Cálculo de carbono completado en {}ms: {} gramos CO2",
        duration_ms,
        result.total_co2_g
    );

    HttpResponse::Ok().json(result)
}

#[post("/carbon/calc_batch")]
pub async fn calculate_carbon_batch(
    model: web::Data<CarbonModel>,
    requests: web::Json<Vec<CarbonCalculationRequest>>,
) -> impl Responder {
    let start = std::time::Instant::now();
    let results = model.calculate_batch(&requests);
    let duration_ms = start.elapsed().as_millis();

    tracing::info!(
        "Cálculo de carbono batch completado en {}ms: {} eventos",
        duration_ms,
        results.len()
    );

    HttpResponse::Ok().json(results)
}
\\\

---

### 2.2 Rutas API Express: \server/routes/carbon.ts\

**Propósito**: Gateway REST API para seguimiento de carbono, facturación y reportes.

**Implementación**: (Ver requirements.md para código completo TypeScript)

[... continúa con el resto del design.md ...]

---

**Estado del Documento**: Borrador → Listo para Implementación  
**Próximo Paso**: tasks.md (desglose de tareas de implementación)  
**Tiempo de Implementación Estimado**: 40 horas (2 semanas, 1 desarrollador)

