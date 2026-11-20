//! Strategic Query Pipeline — análisis basado en evidencia real.
//!
//! Reemplaza el match de templates hardcodeados del endpoint
//! `/api/v1/predictions/strategic-query`. El pipeline:
//!
//!   1. Domain packs curados (keywords → pack de dominio del repo real)
//!   2. Investigación web real (WebResearchClient, 10 APIs públicas)
//!   3. Snapshot medido del repo (repo_context, cache 10min)
//!   4. Conocimiento interno canónico (interpretation::load_internal_context)
//!   5. Síntesis determinista (siempre disponible, sin LLM)
//!   6. En `deep`: interpretación LLM de dos pasadas (síntesis + autocrítica)
//!      con presupuesto de tiempo duro — nunca bloquea minutos.
//!
//! Honestidad: la confianza se calcula con una fórmula explícita
//! (`ConfidenceBasis`) a partir de cobertura de evidencia, prior de dominio,
//! coherencia LLM y calibración histórica — nunca es una constante.
//! Si una fuente falla, se marca `degraded` y la confianza baja.

use crate::prediction_modules::interpretation::{self, OllamaConfig};
use crate::prediction_modules::repo_context;
use crate::prediction_modules::validation::core::DataSource;
use crate::prediction_modules::web_research::WebResearchClient;
use rust_shared_modules::llm::canonical_rag::ollama_embed;
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

pub const PIPELINE_VERSION: &str = "strategic-v2.3";

// Presupuestos de tiempo (segundos). El endpoint nunca debe bloquear
// minutos: research ~30s, LLM deep ~150s, total < ~200s.
const RESEARCH_TIMEOUT_SECS: u64 = 30;
// Snapshot del repo: timeout duro — el scan en frío puede tardar ~75s.
// La task sigue en background y cachea el resultado para la próxima query.
const SNAPSHOT_TIMEOUT_SECS: u64 = 45;
// Presupuesto total del pipeline: deadline duro ~240s. Research+snapshot
// corren en paralelo; el LLM deep se lleva lo que quede del deadline.
const TOTAL_BUDGET_SECS: u64 = 240;
const LLM_TIMEOUT_SECS: u64 = 100;
const LLM_MAX_TOKENS: usize = 700;

// Caché de investigación web: las queries repetidas no vuelven a pegarle
// a 10 APIs públicas. TTL 10min (alineado con el cache de repo_context),
// máx 64 entradas — las fuentes envejecen rápido.
const RESEARCH_CACHE_TTL: Duration = Duration::from_secs(600);
const RESEARCH_CACHE_MAX: usize = 64;

struct ResearchCacheEntry {
    at: Instant,
    sources: Vec<DataSource>,
}

static RESEARCH_CACHE: OnceLock<Mutex<HashMap<String, ResearchCacheEntry>>> =
    OnceLock::new();

fn research_cache() -> &'static Mutex<HashMap<String, ResearchCacheEntry>> {
    RESEARCH_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn research_cache_get(key: &str) -> Option<Vec<DataSource>> {
    let map = research_cache().lock().ok()?;
    let entry = map.get(key)?;
    if entry.at.elapsed() > RESEARCH_CACHE_TTL {
        return None;
    }
    Some(entry.sources.clone())
}

fn research_cache_put(key: String, sources: Vec<DataSource>) {
    if let Ok(mut map) = research_cache().lock() {
        if map.len() >= RESEARCH_CACHE_MAX {
            // Evicción simple: borrar la más vieja
            if let Some(oldest) = map
                .iter()
                .min_by_key(|(_, e)| e.at)
                .map(|(k, _)| k.clone())
            {
                map.remove(&oldest);
            }
        }
        map.insert(
            key,
            ResearchCacheEntry {
                at: Instant::now(),
                sources,
            },
        );
    }
}

// Rescate semántico: los data points que el filtro léxico descartó se
// re-evalúan con embeddings (coseno query↔punto). Solo corre en
// standard/deep y con timeout corto — si Ollama no responde, el
// resultado léxico se conserva intacto.
const SEMANTIC_RESCUE_THRESHOLD: f32 = 0.42;
const SEMANTIC_MAX_CANDIDATES: usize = 32;
const SEMANTIC_TIMEOUT_SECS: u64 = 10;

fn cosine(a: &[f32], b: &[f32]) -> f32 {
    let n = a.len().min(b.len());
    if n == 0 {
        return 0.0;
    }
    let mut dot = 0.0f32;
    let mut na = 0.0f32;
    let mut nb = 0.0f32;
    for i in 0..n {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
    }
    if na == 0.0 || nb == 0.0 {
        0.0
    } else {
        dot / (na.sqrt() * nb.sqrt())
    }
}

/// Segunda pasada semántica sobre los candidatos descartados por el
/// filtro léxico. Devuelve cuántos puntos fueron rescatados.
async fn semantic_rescue(
    query: &str,
    originals: &[DataSource],
    kept: &mut Vec<DataSource>,
    candidates: &[(usize, String)],
) -> usize {
    if candidates.is_empty() {
        return 0;
    }
    let base_url = std::env::var("BYEBUT_OLLAMA_URL")
        .unwrap_or_else(|_| "http://127.0.0.1:11434".to_string());
    let model = std::env::var("BYEBUT_EMBED_MODEL")
        .unwrap_or_else(|_| "nomic-embed-text".to_string());

    let mut texts: Vec<String> = Vec::with_capacity(1 + SEMANTIC_MAX_CANDIDATES);
    texts.push(query.to_string());
    texts.extend(
        candidates
            .iter()
            .take(SEMANTIC_MAX_CANDIDATES)
            .map(|(_, p)| p.clone()),
    );

    let embeds = match tokio::time::timeout(
        Duration::from_secs(SEMANTIC_TIMEOUT_SECS),
        ollama_embed(&base_url, &model, &texts),
    )
    .await
    {
        Ok(Ok(e)) if e.len() == texts.len() => e,
        _ => return 0, // Ollama caído o modelo ausente → se conserva léxico
    };

    let qv = &embeds[0];
    let mut rescued = 0usize;
    for (i, (src_idx, point)) in candidates
        .iter()
        .take(SEMANTIC_MAX_CANDIDATES)
        .enumerate()
    {
        if cosine(qv, &embeds[i + 1]) < SEMANTIC_RESCUE_THRESHOLD {
            continue;
        }
        let orig = &originals[*src_idx];
        if let Some(slot) = kept
            .iter_mut()
            .find(|s| s.name == orig.name && s.url == orig.url)
        {
            if !slot.data_points.contains(point) {
                slot.data_points.push(point.clone());
                rescued += 1;
            }
        } else {
            // La fuente entera había sido descartada — resucita solo con
            // los puntos que pasaron el umbral semántico.
            let mut revived = orig.clone();
            revived.data_points = vec![point.clone()];
            kept.push(revived);
            rescued += 1;
        }
    }
    rescued
}

/// Profundidad de análisis pedida por el cliente.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Depth {
    Quick,
    Standard,
    Deep,
}

impl Depth {
    pub fn parse(s: &str) -> Self {
        match s.to_ascii_lowercase().as_str() {
            "quick" => Depth::Quick,
            "deep" => Depth::Deep,
            _ => Depth::Standard,
        }
    }
}

// ---------------------------------------------------------------------------
// Domain packs — conocimiento curado del ecosistema ByeBut
// ---------------------------------------------------------------------------

/// Pack curado de un dominio: prior de confianza + plantillas de análisis
/// específicas. Los valores son punto de partida, NO mediciones — la
/// confianza final la ajusta la evidencia real.
struct DomainPack {
    id: &'static str,
    keywords: &'static [&'static str],
    /// Prior de confianza por match de keywords (0.0-1.0).
    prior: f64,
    impact_ux: &'static str,
    impact_rev: &'static str,
    impact_ret: &'static str,
    impact_score: f64,
    impact_justification: &'static str,
    tech_risk: f64,
    market_risk: f64,
    reg_risk: f64,
    mitigations: &'static [&'static str],
    recommendations: &'static [&'static str],
    alternatives: &'static [AlternativeSeed],
    weeks: (f64, f64, f64, f64), // research, design, impl, testing
    devs: usize,
    hours: f64,
    skills: &'static [&'static str],
    infra: &'static [&'static str],
    success: &'static [&'static str],
    pitfalls: &'static [&'static str],
}

struct AlternativeSeed {
    name: &'static str,
    description: &'static str,
    pros: &'static [&'static str],
    cons: &'static [&'static str],
    effort: &'static str,
}

const GENERAL_PACK: DomainPack = DomainPack {
    id: "general",
    keywords: &[],
    prior: 0.45,
    impact_ux: "Impacto en UX indeterminado — requiere definición de usuarios",
    impact_rev: "Impacto en revenue indeterminado — requiere modelo de negocio",
    impact_ret: "Impacto en retención indeterminado — requiere propuesta de valor",
    impact_score: 50.0,
    impact_justification: "Sin pack de dominio específico. El análisis se basa en la evidencia web recuperada y el contexto medido del repo — interpretación de baja granularidad.",
    tech_risk: 50.0,
    market_risk: 50.0,
    reg_risk: 30.0,
    mitigations: &[
        "Definir el problema y los usuarios antes de estimar esfuerzo",
        "Validar demanda con evidencia antes de construir",
        "Implementar en fases con métricas de validación",
    ],
    recommendations: &[
        "Especificar el problema concreto antes de estimar esfuerzo",
        "Recuperar evidencia web sobre competidores y alternativas",
        "Validar con usuarios reales antes de escalar",
    ],
    alternatives: &[],
    weeks: (1.0, 1.0, 4.0, 1.0),
    devs: 2,
    hours: 320.0,
    skills: &["General software development", "Testing and validation"],
    infra: &["Development environment", "Testing infrastructure"],
    success: &[
        "Requisitos claros y medibles",
        "Implementación incremental",
        "Testing exhaustivo",
    ],
    pitfalls: &[
        "Requisitos ambiguos que generan retrabajo",
        "Scope creep durante el desarrollo",
        "Validación insuficiente antes del lanzamiento",
    ],
};

const PACKS: &[DomainPack] = &[
    DomainPack {
        id: "ip_patent",
        keywords: &[
            "patent", "patente", "forge", "prior art", "prior-art", "novelty",
            "claim", "claims", "ip registry", "invention", "invención",
            "provisional", "attorney", "abstract", "means-plus-function",
            "merkle", "tsa", "timestamp", "egress", "offline",
        ],
        prior: 0.8,
        impact_ux: "Alto para el workflow de PI: reduce el tiempo de análisis de prior art de días a minutos",
        impact_rev: "Abre el mercado de herramientas de PI automatizadas (SaaS por scan, licencias attorney)",
        impact_ret: "Lock-in alto: una vez que el pipeline de análisis está configurado, migrar cuesta",
        impact_score: 78.0,
        impact_justification: "Patent Forge es el candidato más maduro del portafolio: pipeline local-first con prior art real (Google Patents, EPO, Semantic Scholar, arXiv), sello TSA y manifiesto de custodia. La monetización depende de filing + producto.",
        tech_risk: 55.0,
        market_risk: 45.0,
        reg_risk: 70.0, // patentes: jurisdicción, obviedad, prior art
        mitigations: &[
            "Presentar provisional US antes de cualquier divulgación pública",
            "Mantener el modo offline como argumento de venta enterprise",
            "Expandir prior art a más jurisdicciones (CN/JP/KR) antes de filings internacionales",
            "Nunca presentar claims sin revisión de attorney",
        ],
        recommendations: &[
            "Correr scan --focus por candidato del registry antes de gastar en filings",
            "Usar el egress-log.jsonl como prueba de privacidad ante clientes enterprise",
            "Generar IP_REGISTRATION drafts automáticos para cada invención prioritaria",
            "Expandir corpus con Semantic Scholar + arXiv antes de cada análisis de novedad",
            "Documentar cada invención con disclosure escrito antes del filing",
        ],
        alternatives: &[
            AlternativeSeed {
                name: "Provisional US primero",
                description: "Filing provisional (~$300 micro entity) para asegurar fecha, luego decidir PCT",
                pros: &["Bajo costo", "Asegura prioridad", "12 meses para decidir"],
                cons: &["No examina", "Requiere conversión a non-provisional"],
                effort: "1-2 semanas de preparación",
            },
            AlternativeSeed {
                name: "Trade secret + defensive publication",
                description: "No patentar; mantener como secreto o publicar defensivamente",
                pros: &["Cero costo", "Sin de 20 años", "Publicación defensiva bloquea a terceros"],
                cons: &["Sin exclusividad", "Riesgo de copia si se filtra"],
                effort: "Documentación continua",
            },
        ],
        weeks: (2.0, 2.0, 6.0, 2.0),
        devs: 3,
        hours: 960.0,
        skills: &[
            "Propiedad intelectual / patentes",
            "Rust backend",
            "Análisis de prior art",
            "Criptografía (Merkle, TSA)",
        ],
        infra: &[
            "Corpus de patentes local",
            "Ollama local para embeddings",
            "Acceso a Google Patents / EPO OPS",
        ],
        success: &[
            "Novelty delta alto contra corpus expandido",
            "Claims que sobreviven análisis de obviedad",
            "Disclosure completo antes del filing",
        ],
        pitfalls: &[
            "Public disclosure antes del filing (mata la novedad)",
            "Prior art no encontrado por el corpus (especialmente papers)",
            "Claims demasiado amplios que el attorney rechaza",
            "Confundir trade secret con patente",
        ],
    },
    DomainPack {
        id: "factcheck",
        keywords: &[
            "factcheck", "fact-check", "fact check", "verificador", "verificación",
            "claim review", "claimreview", "desinformación", "misinformation",
            "disinformation", "verdad", "falso", "fake news",
        ],
        prior: 0.75,
        impact_ux: "Crítico para confianza del usuario: verificación factual en tiempo real antes de publicar",
        impact_rev: "Modelo B2B claro: API por key con tiers (free/pro/enterprise) ya implementado",
        impact_ret: "Alto: integrar el gate en el pipeline de contenido crea dependencia",
        impact_score: 82.0,
        impact_justification: "FactCheck ya tiene benchmark 100% en dataset propio, persistencia SQLite, tiers de API y gate pre-publicación en 5 conectores. Es el producto más cercano a revenue real.",
        tech_risk: 45.0,
        market_risk: 40.0,
        reg_risk: 35.0,
        mitigations: &[
            "Expandir cobertura de fuentes nacionales más allá de UY/BR/US/DE",
            "Agregar más indicadores del World Bank y fuentes RSS verificadas",
            "Implementar rate limiting por key en producción",
            "Considerar API pública con documentación y SDKs",
        ],
        recommendations: &[
            "Expandir national_series a más países (AR, CL, CO, MX)",
            "Agregar métricas de uso por key para billing real",
            "Publicar la API con documentación para integradores",
            "Integrar con el gate de contenido existente en los 5 conectores",
            "Considerar modelo freemium con límite diario por key",
        ],
        alternatives: &[
            AlternativeSeed {
                name: "API pública B2B",
                description: "Exponer /api/v1/factcheck como servicio pago por key",
                pros: &["Revenue directo", "Escalable", "Ya implementado"],
                cons: &["Requiere infra de billing", "SLA de uptime"],
                effort: "2-4 semanas",
            },
            AlternativeSeed {
                name: "Gate interno only",
                description: "Usar solo para verificar contenido propio antes de publicar",
                pros: &["Sin costo de infra", "Control total"],
                cons: &["Sin revenue", "Menor impacto de mercado"],
                effort: "Ya implementado",
            },
        ],
        weeks: (1.0, 1.0, 3.0, 1.0),
        devs: 2,
        hours: 240.0,
        skills: &[
            "Rust async",
            "APIs de verificación de datos",
            "SQLite / persistencia",
            "Rate limiting",
        ],
        infra: &[
            "SQLite local",
            "APIs públicas (World Bank, RSS, WebResearchClient)",
            "API keys management",
        ],
        success: &[
            "Cobertura de fuentes >80% para países objetivo",
            "Latencia <2s por verificación",
            "Tasa de falsos positivos <5%",
        ],
        pitfalls: &[
            "Dependencia de APIs externas que cambian sin aviso",
            "Rate limiting de fuentes públicas",
            "Falsos positivos que dañan credibilidad",
            "Cobertura geográfica limitada",
        ],
    },
    DomainPack {
        id: "bicc",
        keywords: &[
            "bicc", "compression", "compresión", "biological", "biomimetic",
            "neural compression", "entropy", "predictive coding",
            "data compression", "codec",
        ],
        prior: 0.7,
        impact_ux: "Reduce costos de storage/bandwidth para usuarios con grandes volúmenes de datos",
        impact_rev: "Licenciamiento de tecnología de compresión a empresas de datos",
        impact_ret: "Medio: la compresión es commodity pero la biomimética es diferenciador",
        impact_score: 65.0,
        impact_justification: "BICC tiene producción completada según AGENTS.md (alertas, tracing, multi-region, DR). El diferenciador es la compresión biomimética.",
        tech_risk: 60.0,
        market_risk: 55.0,
        reg_risk: 25.0,
        mitigations: &[
            "Demostrar ratio de compresión superior en benchmarks públicos",
            "Documentar la novedad biomimética para posible patente",
            "Ofrecer tier de compresión como feature premium",
        ],
        recommendations: &[
            "Publicar benchmarks de compresión vs gzip/zstd",
            "Documentar la arquitectura biomimética para PI",
            "Explorar licensing a empresas de CDN/storage",
            "Agregar métricas de ahorro de bandwidth al dashboard",
        ],
        alternatives: &[],
        weeks: (2.0, 2.0, 6.0, 2.0),
        devs: 3,
        hours: 720.0,
        skills: &[
            "Compresión de datos",
            "Rust systems programming",
            "Biomimética / neurociencia computacional",
            "Benchmarking",
        ],
        infra: &[
            "Cluster de testing",
            "Datasets de benchmark",
            "Prometheus + Grafana",
        ],
        success: &[
            "Ratio de compresión >10% mejor que zstd",
            "Throughput >1GB/s en hardware commodity",
            "Uptime 99.9% en producción",
        ],
        pitfalls: &[
            "Overhead de CPU que anula el ahorro de bandwidth",
            "Complejidad de debugging en producción",
            "Mercado de compresión dominado por incumbentes",
        ],
    },
    DomainPack {
        id: "prediction_engine",
        keywords: &[
            "prediction", "predicción", "predictor", "forecast", "pronóstico",
            "machine learning", "ml model", "ai prediction",
        ],
        prior: 0.7,
        impact_ux: "Mejora la calidad de decisiones en todo el ecosistema ByeBut",
        impact_rev: "Core del producto: las predicciones alimentan todas las decisiones",
        impact_ret: "Alto: sin predicciones el sistema pierde su propuesta de valor",
        impact_score: 75.0,
        impact_justification: "El prediction sidecar es el cerebro del sistema: interpreta queries, valida con evidencia web, aprende del feedback. Su mejora es multiplicadora.",
        tech_risk: 55.0,
        market_risk: 45.0,
        reg_risk: 30.0,
        mitigations: &[
            "Implementar calibración de confianza real (no solo heurística)",
            "Agregar feedback loop con métricas de accuracy verificables",
            "Mantener degradación honesta cuando el LLM no responde",
        ],
        recommendations: &[
            "Conectar web_research al endpoint strategic-query",
            "Implementar domain packs curados para cada vertical",
            "Agregar eval harness para medir calidad de predicciones",
            "Mejorar la calibración de confianza con feedback real",
            "Reducir dependencia de LLM para análisis estructurados",
        ],
        alternatives: &[],
        weeks: (2.0, 2.0, 6.0, 2.0),
        devs: 3,
        hours: 720.0,
        skills: &[
            "Rust async",
            "LLM integration (Ollama)",
            "Web research APIs",
            "Statistical calibration",
        ],
        infra: &[
            "Ollama local",
            "APIs públicas de research",
            "Battery de aprendizaje",
        ],
        success: &[
            "Predicciones específicas (no boilerplate)",
            "Confianza calibrada con accuracy verificable",
            "Latencia <30s para standard, <200s para deep",
        ],
        pitfalls: &[
            "Over-reliance en LLM sin validación",
            "Confianza mal calibrada que genera falsa seguridad",
            "Fuentes externas que cambian o desaparecen",
            "Training data contaminado con datos sintéticos",
        ],
    },
    DomainPack {
        id: "identity_wallet",
        keywords: &[
            "email", "correo", "wallet", "billetera", "identity",
            "identidad", "onboarding", "account", "cuenta",
        ],
        prior: 0.85,
        impact_ux: "+40% onboarding rate reduction from 5 steps to 1 step",
        impact_rev: "+25% monthly revenue through premium identity features",
        impact_ret: "+30% 90-day retention through identity lock-in",
        impact_score: 92.0,
        impact_justification: "Email + wallet + unique identity integration is a proven pattern (Coinbase, Para, Openfort, ZK Email, Reown) with ByeBut differentiation via Proof-of-Impact, ESG integration, and Post-Quantum encryption",
        tech_risk: 65.0,
        market_risk: 35.0,
        reg_risk: 55.0,
        mitigations: &[
            "Use proven open-source libraries for wallet deterministics",
            "Implement Post-Quantum Lattice encryption from existing module",
            "Start with email auth (Supabase) before adding wallet features",
            "Launch in beta with limited user base before full rollout",
            "Consult legal counsel for regulatory compliance (KYC/AML)",
        ],
        recommendations: &[
            "Integrate with existing Supabase Auth for email base layer",
            "Leverage Post-Quantum Lattice module for all encryption",
            "Use ByeBut Chain L1 for on-chain identity and Proof-of-Impact",
            "Integrate with Ecosystem Fusion for $BYE rewards",
            "Partner with email service provider for reliability",
            "Implement device-agent biomimetic identity as differentiation",
        ],
        alternatives: &[
            AlternativeSeed {
                name: "Email-First Approach",
                description: "Launch email account service first, add wallet layer later",
                pros: &["Lower initial risk", "Faster to market", "Proven pattern"],
                cons: &["Less differentiation initially", "Requires second migration"],
                effort: "6-8 weeks",
            },
            AlternativeSeed {
                name: "Wallet-First Approach",
                description: "Launch deterministic wallet service first, add email later",
                pros: &["Stronger crypto differentiation", "Appeals to Web3 native users"],
                cons: &["Higher technical complexity", "Smaller initial market"],
                effort: "8-10 weeks",
            },
            AlternativeSeed {
                name: "Hybrid Approach (Recommended)",
                description: "Launch email + wallet together in single integrated experience",
                pros: &["Maximum differentiation", "Complete user experience", "Stronger lock-in"],
                cons: &["Higher initial effort", "More complex coordination"],
                effort: "10-12 weeks",
            },
        ],
        weeks: (2.0, 2.0, 6.0, 2.0),
        devs: 3,
        hours: 960.0,
        skills: &[
            "Rust backend development",
            "PostgreSQL/Supabase expertise",
            "Blockchain smart contract development",
            "Security/cryptography (Post-Quantum)",
            "React/Next.js frontend",
        ],
        infra: &[
            "Supabase project (Auth + Storage)",
            "Email service provider (Postmark/SendGrid)",
            "ByeBut Chain L1 testnet",
            "Post-Quantum Lattice module integration",
        ],
        success: &[
            "Start with email auth (lowest risk, highest confidence)",
            "Implement wallet deterministics using proven patterns",
            "Leverage existing Post-Quantum Lattice for encryption",
            "Integrate with ByeBut Chain L1 for on-chain identity",
            "Add ESG and Proof-of-Impact for differentiation",
            "Launch in beta with limited users before full rollout",
        ],
        pitfalls: &[
            "Underestimating regulatory compliance requirements",
            "Security vulnerabilities in wallet key management",
            "Email service reliability issues affecting user trust",
            "ByeBut Chain L1 not ready for production launch",
            "Post-Quantum encryption performance overhead",
            "User adoption lower than expected due to complexity",
        ],
    },
    DomainPack {
        id: "blockchain",
        keywords: &[
            "blockchain", "crypto", "token", "smart contract", "web3",
            "defi", "nft", "wallet", "chain", "consensus", "ledger",
        ],
        prior: 0.65,
        impact_ux: "Habilita transacciones descentralizadas y ownership digital",
        impact_rev: "Revenue por fees de transacción, staking, y servicios DeFi",
        impact_ret: "Medio-alto: los usuarios con assets on-chain tienen switching costs",
        impact_score: 70.0,
        impact_justification: "ByeBut Chain L1 existe pero el ecosistema DeFi/Web3 es altamente competitivo y regulado.",
        tech_risk: 70.0,
        market_risk: 55.0,
        reg_risk: 80.0, // regulación cripto es el mayor riesgo
        mitigations: &[
            "Implementar compliance KYC/AML desde el diseño",
            "Usar smart contracts auditados o formalmente verificados",
            "Empezar con testnet y bug bounty antes de mainnet",
            "Documentar casos de uso reales vs especulación",
        ],
        recommendations: &[
            "Auditar smart contracts antes de mainnet",
            "Implementar compliance regulatorio (MiCA, SEC guidelines)",
            "Construir casos de uso reales (no solo especulación)",
            "Integrar con oráculos confiables para datos externos",
            "Considerar L2 antes de L1 para reducir costos",
        ],
        alternatives: &[],
        weeks: (3.0, 3.0, 8.0, 3.0),
        devs: 4,
        hours: 1280.0,
        skills: &[
            "Solidity / smart contracts",
            "Rust blockchain development",
            "Cryptography",
            "DeFi protocols",
            "Regulatory compliance",
        ],
        infra: &[
            "Blockchain nodes",
            "Oracles",
            "Wallets",
            "Security audit",
        ],
        success: &[
            "Smart contracts auditados sin vulnerabilidades críticas",
            "Compliance regulatorio en jurisdicciones objetivo",
            "TVL o uso real medible en testnet",
        ],
        pitfalls: &[
            "Vulnerabilidades en smart contracts (reentrancy, oracle manipulation)",
            "Cambios regulatorios que invalidan el modelo",
            "Baja adopción real vs hype",
            "Costos de gas que hacen inviable el producto",
        ],
    },
    DomainPack {
        id: "esg_sustainability",
        keywords: &[
            "esg", "carbon", "co2", "sustainability", "sostenibilidad",
            "climate", "clima", "green", "verde", "impact",
            "proof-of-impact", "poi",
        ],
        prior: 0.7,
        impact_ux: "Permite a usuarios medir y compensar su impacto ambiental",
        impact_rev: "Revenue por reportes ESG, certificaciones, y marketplaces de compensación",
        impact_ret: "Alto: los usuarios comprometidos con sostenibilidad son leales",
        impact_score: 72.0,
        impact_justification: "ESG es tendencia regulatoria global (CSRD, SEC climate rules). ByeBut tiene Proof-of-Impact como diferenciador.",
        tech_risk: 50.0,
        market_risk: 40.0,
        reg_risk: 60.0, // CSRD, SEC, greenwashing regulations
        mitigations: &[
            "Implementar medición verificable (no solo claims)",
            "Cumplir con estándares CSRD/SBTi para reportes",
            "Evitar greenwashing — datos auditables",
            "Integrar con oráculos climáticos confiables",
        ],
        recommendations: &[
            "Implementar Proof-of-Impact verificable on-chain",
            "Integrar datos de oráculos climáticos (NOAA, Copernicus)",
            "Generar reportes ESG compatibles con CSRD",
            "Partner con verificadores externos para auditoría",
            "Crear marketplace de proyectos de compensación verificados",
        ],
        alternatives: &[],
        weeks: (2.0, 2.0, 6.0, 2.0),
        devs: 3,
        hours: 720.0,
        skills: &[
            "ESG reporting",
            "Climate data integration",
            "Rust backend",
            "Blockchain for impact tracking",
        ],
        infra: &[
            "Climate data APIs",
            "ESG reporting frameworks",
            "Verification partners",
        ],
        success: &[
            "Datos de impacto verificables por terceros",
            "Reportes compatibles con CSRD/SBTi",
            "Adopción por empresas que necesitan compliance ESG",
        ],
        pitfalls: &[
            "Greenwashing accusations si los datos no son verificables",
            "Cambios regulatorios en estándares ESG",
            "Datos climáticos de baja calidad o retrasados",
            "Baja disposición a pagar por métricas de sostenibilidad",
        ],
    },
    DomainPack {
        id: "media_generation",
        keywords: &[
            "media", "video", "image", "imagen", "generative", "generativo",
            "ai art", "diffusion", "stable diffusion", "dalle", "midjourney",
            "audio", "music", "voice",
        ],
        prior: 0.75,
        impact_ux: "Alta: generación de contenido creativo instantáneo",
        impact_rev: "Revenue por generación, licencias de contenido, y suscripciones",
        impact_ret: "Medio: la generación es commodity pero la integración es diferenciador",
        impact_score: 80.0,
        impact_justification: "La generación de media con IA es el mercado más caliente. ByeBut tiene 7 fusion engines y capacidades multimodales.",
        tech_risk: 60.0,
        market_risk: 50.0,
        reg_risk: 55.0, // copyright, deepfakes, AI regulations
        mitigations: &[
            "Implementar watermarking en contenido generado",
            "Cumplir con EU AI Act para transparencia",
            "Verificar derechos de autor del contenido generado",
            "Ofrecer opt-out para usuarios que no quieren contenido AI",
        ],
        recommendations: &[
            "Integrar los 7 fusion engines en un pipeline unificado",
            "Implementar watermarking invisible en media generada",
            "Agregar filtros de contenido y verificación de derechos",
            "Ofrecer API para integradores (no solo UI)",
            "Implementar modelo de revenue share con creadores",
        ],
        alternatives: &[],
        weeks: (2.0, 2.0, 6.0, 2.0),
        devs: 4,
        hours: 960.0,
        skills: &[
            "AI/ML (diffusion models)",
            "Rust + CUDA/GPU",
            "Media processing",
            "Copyright law",
        ],
        infra: &[
            "GPU cluster",
            "Media storage (S3)",
            "CDN",
            "Content moderation",
        ],
        success: &[
            "Calidad de generación competitiva con Midjourney/DALL-E",
            "Latencia <5s por generación",
            "Compliance con EU AI Act y copyright",
        ],
        pitfalls: &[
            "Competencia con gigantes (OpenAI, Google, Midjourney)",
            "Issues de copyright en contenido generado",
            "Regulación de deepfakes y AI-generated content",
            "Costos de GPU que eroden margins",
        ],
    },
    DomainPack {
        id: "autonomous_swarm",
        keywords: &[
            "autonomous", "autónomo", "swarm", "enjambre", "agent", "agente",
            "subagent", "orchestrator", "orquestador", "multi-agent",
        ],
        prior: 0.65,
        impact_ux: "Automatiza tareas complejas que requieren múltiples agentes",
        impact_rev: "SaaS de automatización por agente, marketplace de agentes",
        impact_ret: "Alto: los agentes aprenden y se especializan con el uso",
        impact_score: 68.0,
        impact_justification: "rust-autonomous-sidecar tiene 39 subagentes, event bus, auto-reparación nivel 2, y loop predict→execute→learn verificado.",
        tech_risk: 65.0,
        market_risk: 50.0,
        reg_risk: 40.0,
        mitigations: &[
            "Implementar circuit breakers para auto-reparación",
            "Auditar decisiones de agentes para accountability",
            "Limitar autonomía en acciones destructivas",
            "Documentar casos de uso vs hype de AGI",
        ],
        recommendations: &[
            "Expandir subagentes con capacidades de dominio específicas",
            "Implementar marketplace de agentes especializados",
            "Agregar métricas de ROI por agente",
            "Mejorar la observabilidad y debugging de swarms",
            "Implementar federated learning entre agentes",
        ],
        alternatives: &[],
        weeks: (2.0, 2.0, 8.0, 2.0),
        devs: 4,
        hours: 1280.0,
        skills: &[
            "Multi-agent systems",
            "Rust async",
            "Distributed systems",
            "Observability",
        ],
        infra: &[
            "Event bus (Redis)",
            "Agent orchestrator",
            "Observability stack",
            "GPU for LLM agents",
        ],
        success: &[
            "Agentes que completan tareas end-to-end sin intervención",
            "Auto-reparación exitosa en >90% de fallos",
            "ROI medible por agente vs costo de cómputo",
        ],
        pitfalls: &[
            "Agentes que toman decisiones incorrectas sin supervisión",
            "Costos de cómputo que superan el valor generado",
            "Complejidad de debugging en sistemas multi-agente",
            "Expectativas de AGI que no se cumplen",
        ],
    },
    DomainPack {
        id: "marketplace",
        keywords: &[
            "marketplace", "mercado", "store", "tienda", "ecommerce",
            "e-commerce", "shop", "venta", "sell", "buy", "comprar",
        ],
        prior: 0.55,
        impact_ux: "Facilita transacciones entre compradores y vendedores",
        impact_rev: "Comisiones por transacción, suscripciones, featured listings",
        impact_ret: "Medio: depende de network effects y confianza",
        impact_score: 60.0,
        impact_justification: "Los marketplaces son commodities; el diferenciador es la integración con el ecosistema ByeBut.",
        tech_risk: 55.0,
        market_risk: 60.0,
        reg_risk: 50.0,
        mitigations: &[
            "Enfocarse en nicho específico en lugar de marketplace general",
            "Implementar escrow y protección al comprador",
            "Integrar con identidad y reputación del ecosistema",
        ],
        recommendations: &[
            "Definir nicho específico (no marketplace general)",
            "Integrar con identidad ByeBut para trust",
            "Implementar sistema de reputación verificable",
            "Agregar escrow para transacciones de alto valor",
        ],
        alternatives: &[],
        weeks: (2.0, 2.0, 6.0, 2.0),
        devs: 3,
        hours: 720.0,
        skills: &[
            "Marketplace design",
            "Payment processing",
            "Rust backend",
            "React/Next.js",
        ],
        infra: &[
            "Payment processor",
            "Search engine",
            "CDN",
            "Database",
        ],
        success: &[
            "Nicho definido con demanda validada",
            "Transacciones reales en testnet",
            "Tasa de conversión >2%",
        ],
        pitfalls: &[
            "Marketplace general sin diferenciador",
            "Fraude y chargebacks",
            "Baja liquidez en nichos pequeños",
            "Competencia con Amazon/Etsy/eBay",
        ],
    },
    DomainPack {
        id: "udlp",
        keywords: &[
            "udlp", "uruguay digital", "legislative protocol",
            "protocolo legislativo", "legislación", "legislative",
            "agesic", "pdi gateway", "vote integrity",
        ],
        prior: 0.7,
        impact_ux: "Predicción legislativa + integridad de voto verificable para el sector público",
        impact_rev: "Contratos de govtech / licenciamiento a gobiernos y parlamentos",
        impact_ret: "Alto: una vez integrado en el flujo legislativo, migrar es costoso",
        impact_score: 74.0,
        impact_justification: "UDLP (Uruguay Digital Legislative Protocol) tiene disclosure de patente (2026-11-06) + draft provisional listo para attorney (target 2026-12-01), Trade Secret + Patent Pending desde 2026-10-28. PERO es scaffolding con stubs declarados: credenciales reales sin resolver, bridges MS/Google degradan a mock, BlockchainVoteIntegrity sin tx real en L1 — y el draft reclama métricas (87.4% accuracy) no verificadas en código.",
        tech_risk: 70.0,
        market_risk: 65.0,
        reg_risk: 80.0, // venta a gobierno: procurement, soberanía de datos, regulación electoral
        mitigations: &[
            "No presentar el provisional con métricas no verificadas (riesgo de fraude ante la oficina de patentes)",
            "Completar los stubs de autenticación antes de cualquier demo a gobierno",
            "Cuidar la soberanía de datos: el Estado no querrá datos saliendo del país",
            "Empezar por un piloto acotado (una comisión, un tipo de voto)",
        ],
        recommendations: &[
            "Verificar o corregir las métricas del draft provisional antes del filing",
            "Correr patent-forge scan sobre uruguay_digital_legislative_protocol.rs",
            "Mapear los 8 claims del disclosure a invariantes reales del código",
            "Resolver get_access_token/authenticate_id_uruguay con credenciales reales",
            "Conectar BlockchainVoteIntegrity a una tx real de la L1 (hoy es solo SHA-256)",
        ],
        alternatives: &[
            AlternativeSeed {
                name: "Filing provisional US primero",
                description: "Asegurar fecha de prioridad antes de PCT o publicar",
                pros: &["Bajo costo", "12 meses para decidir jurisdicciones"],
                cons: &["Requiere conversión posterior", "No examina mérito"],
                effort: "2-3 semanas de preparación",
            },
            AlternativeSeed {
                name: "Trade secret + piloto govtech",
                description: "Mantener como secreto y validar con un piloto gubernamental",
                pros: &["Cero costo de filing", "Validación real de mercado"],
                cons: &["Sin exclusividad", "Riesgo de copia si se filtra"],
                effort: "Documentación continua",
            },
        ],
        weeks: (2.0, 3.0, 8.0, 3.0),
        devs: 3,
        hours: 1040.0,
        skills: &[
            "Govtech / sector público",
            "Rust",
            "Integraciones MS Graph / Google Workspace",
            "Integridad criptográfica",
        ],
        infra: &[
            "ByeBut Chain L1 para vote integrity",
            "PDI gateway (AGESIC)",
            "MS Graph + Google Workspace APIs",
        ],
        success: &[
            "Claims con novelty delta alto contra prior art",
            "Piloto real con al menos una institución pública",
            "Métricas del draft verificadas en código antes del filing",
        ],
        pitfalls: &[
            "Presentar métricas no verificadas = riesgo legal ante la oficina de patentes",
            "Stubs que llegan a producción con datos reales de ciudadanos",
            "Ciclos de venta gubernamental de 12-24 meses",
            "Soberanía de datos: el Estado exige hosting local",
        ],
    },
    DomainPack {
        id: "byebut_chain_l1",
        keywords: &[
            "byebut chain", "chain l1", "l1 chain", "l1 blockchain",
            "rust-sidecar", "native chain", "own blockchain",
            "cadena propia", "blockchain propia",
        ],
        prior: 0.6,
        impact_ux: "Infraestructura invisible: habilita tokens, staking y Proof-of-Impact",
        impact_rev: "Fees de transacción, staking rewards, servicios on-chain",
        impact_ret: "Alto si hay adopción real: los assets on-chain tienen switching cost",
        impact_score: 62.0,
        impact_justification: "La L1 propia (~34.9K líneas en rust-sidecar, RPC /v1/blockchain/*) es infraestructura diferenciada pero el mercado de chains es brutalmente competitivo y regulado.",
        tech_risk: 75.0,
        market_risk: 65.0,
        reg_risk: 85.0,
        mitigations: &[
            "Tratar la L1 como infraestructura interna antes que producto público",
            "Testnet exhaustivo + bug bounty antes de cualquier mainnet",
            "Compliance desde el diseño (no parche posterior)",
            "Evaluar L2 o sidechain si el costo de L1 no se justifica",
        ],
        recommendations: &[
            "Decidir: ¿L1 pública o infraestructura privada del ecosistema?",
            "Auditar el consenso y el RPC antes de exponer valor real",
            "Documentar qué hace única a esta chain vs Ethereum/Solana",
            "Priorizar Proof-of-Impact y $BYE sobre DeFi especulativo",
        ],
        alternatives: &[],
        weeks: (3.0, 3.0, 8.0, 4.0),
        devs: 4,
        hours: 1600.0,
        skills: &[
            "Consenso / blockchain",
            "Rust systems",
            "Criptografía",
            "RPC / red P2P",
        ],
        infra: &[
            "Nodos validator",
            "RPC endpoints",
            "Wallets",
            "Security audit",
        ],
        success: &[
            "Testnet estable con métricas de consenso",
            "Caso de uso real ($BYE, Proof-of-Impact)",
            "Auditoría de seguridad sin críticos",
        ],
        pitfalls: &[
            "Construir una chain sin caso de uso que la justifique",
            "Regulación de valores (¿$BYE es security?)",
            "Complejidad operativa de mantener una L1",
            "Baja adopción vs chains establecidas",
        ],
    },
    DomainPack {
        id: "repair_governance",
        keywords: &[
            "repair", "guardian", "auto-reparación", "auto-repair",
            "self-healing", "service guardian", "circuit breaker",
            "approvals", "auto-dispatch", "remediación",
        ],
        prior: 0.75,
        impact_ux: "Los agentes se reparan solos: menos intervención manual en producción",
        impact_rev: "SaaS de self-healing para sidecars/devops agents",
        impact_ret: "Alto: la confianza en auto-reparación segura crea dependencia",
        impact_score: 76.0,
        impact_justification: "ServiceGuardianAgent + repair_policy + cola de aprobaciones + circuit breakers = loop de auto-reparación nivel 2 verificado — candidato de patente (IP Registry).",
        tech_risk: 55.0,
        market_risk: 45.0,
        reg_risk: 30.0,
        mitigations: &[
            "Nunca auto-reparar acciones destructive sin aprobación humana",
            "Circuit breakers persistidos (3/h + 8/día) ya implementados — mantenerlos",
            "Verificación post-restart obligatoria con timeout",
            "Allowlist estricta de sidecars reparables",
        ],
        recommendations: &[
            "Correr patent-forge scan sobre service_guardian_agent + repair_policy",
            "Documentar el loop predict→repair→verify→learn para PI",
            "Extender niveles de autonomía (Shadow→Assisted→Full ya existe en swarm-gate)",
            "Agregar métricas de MTTR (mean time to repair) al dashboard",
        ],
        alternatives: &[],
        weeks: (2.0, 2.0, 6.0, 2.0),
        devs: 3,
        hours: 800.0,
        skills: &[
            "Rust async",
            "Sistemas distribuidos",
            "Observabilidad / Prometheus",
            "Seguridad operacional",
        ],
        infra: &[
            "Prometheus + Alertmanager",
            "Event bus (Redis Streams)",
            "Sidecars en :8080-8095",
        ],
        success: &[
            "Reparación automática verificada en alertas críticas",
            "Cero reparaciones destructive sin aprobación",
            "MTTR medible y decreciente",
        ],
        pitfalls: &[
            "Auto-reparación que empeora el problema (restart loop)",
            "Circuit breaker que no persiste entre reinicios",
            "Acciones destructive sin gate humano",
            "Falsos positivos de alertas que queman el breaker",
        ],
    },
    DomainPack {
        id: "studio",
        keywords: &[
            "studio", "byeBut studio", "generador", "generator",
            "blueprint", "prompt to app", "natural language app",
            "scaffold", "llm repair", "generación de código",
        ],
        prior: 0.7,
        impact_ux: "De idea a app full-stack en lenguaje natural: democratiza el desarrollo",
        impact_rev: "SaaS de generación de apps + marketplace de blueprints",
        impact_ret: "Medio-alto: los usuarios vuelven si el output es útil",
        impact_score: 72.0,
        impact_justification: "ByeBut Studio ya tiene pipeline NL→Blueprint→generación→repair loop→battery; es el producto más visible para usuarios no técnicos.",
        tech_risk: 60.0,
        market_risk: 60.0,
        reg_risk: 40.0, // IP del código generado, licencias de templates
        mitigations: &[
            "Verificación obligatoria post-generación (ya existe verificationPipeline)",
            "llmRepairLoop con modelo coder dedicado, no el general",
            "Claridad legal sobre ownership del código generado",
            "Templates curados en lugar de generación libre total",
        ],
        recommendations: &[
            "Conectar consumer frontend del GeneratorEngine (pendiente)",
            "Publicar métricas de éxito de generación (compile rate, fix rate)",
            "Crear marketplace de blueprints/templates propios",
            "Usar battery domain 'studio' para SFT del futuro byebut-coder",
        ],
        alternatives: &[],
        weeks: (2.0, 2.0, 6.0, 2.0),
        devs: 3,
        hours: 720.0,
        skills: &[
            "LLM orchestration",
            "TypeScript / Next.js",
            "Rust sidecars",
            "Code generation",
        ],
        infra: &[
            "Ollama (STUDIO_LLM_MODEL, STUDIO_REPAIR_MODEL)",
            "Express :8080 + Next.js",
            "Battery de aprendizaje",
        ],
        success: &[
            "Apps generadas que compilan sin intervención",
            "Tasa de reparación automática >50% de errores",
            "Usuarios generando apps reales (no solo demos)",
        ],
        pitfalls: &[
            "Generar código que no compila ni pasa tests",
            "Prompts ambiguos que producen apps genéricas",
            "Dependencia de un solo modelo LLM local",
            "Expectativas de 'app completa' vs MVP realista",
        ],
    },
    DomainPack {
        id: "device_agent",
        keywords: &[
            "device agent", "device-agent", "edge agent", "byebut-agent",
            "rust-device-agent", "iot", "dispositivo", "on-device",
            "edge computing",
        ],
        prior: 0.55,
        impact_ux: "Agente local en cada dispositivo: privacidad y autonomía edge",
        impact_rev: "Licenciamiento del agente a fabricantes de hardware",
        impact_ret: "Medio: requiere ecosistema de dispositivos adoptando el agente",
        impact_score: 58.0,
        impact_justification: "rust-device-agent (byebut-agent) corre en dispositivos hijos fuera del workspace — infraestructura edge real pero temprana.",
        tech_risk: 65.0,
        market_risk: 60.0,
        reg_risk: 45.0, // datos en dispositivo: privacidad, GDPR, seguridad física
        mitigations: &[
            "Diseñar para offline-first con sync eventual",
            "Updates firmados y rollback seguro",
            "Mínimos privilegios en el dispositivo",
            "Telemetría opt-in con privacidad explícita",
        ],
        recommendations: &[
            "Definir el caso de uso ancla (¿qué hace el agente en el dispositivo?)",
            "Asegurar que corre fuera del workspace sin romper builds",
            "Documentar el protocolo de comunicación agente↔sidecar",
            "Evaluar certificaciones de seguridad del hardware objetivo",
        ],
        alternatives: &[],
        weeks: (2.0, 3.0, 8.0, 3.0),
        devs: 3,
        hours: 960.0,
        skills: &[
            "Rust embedded/edge",
            "Comunicación dispositivo-servidor",
            "Seguridad en endpoints",
            "Hardware constraints",
        ],
        infra: &[
            "Dispositivos de prueba",
            "Canal de updates seguro",
            "Sidecar central :8080",
        ],
        success: &[
            "Agente estable corriendo en hardware real",
            "Updates OTA firmados y verificados",
            "Caso de uso medible en producción",
        ],
        pitfalls: &[
            "Hardware heterogéneo que rompe el agente",
            "Updates que brickean dispositivos",
            "Datos sensibles en dispositivo sin cifrar",
            "Sin caso de uso claro = sin adopción",
        ],
    },
    DomainPack {
        id: "pricing_packaging",
        keywords: &[
            "pricing", "precio", "packaging", "monetización",
            "monetization", "business model", "modelo de negocio",
            "tier", "suscripción", "subscription", "freemium",
            "pricing strategy", "estrategia de precios",
        ],
        prior: 0.5,
        impact_ux: "El pricing correcto convierte usuarios en revenue sin fricción",
        impact_rev: "Directo: define cuánto cobra cada producto del portafolio",
        impact_ret: "Medio: tiers bien diseñados reducen churn",
        impact_score: 68.0,
        impact_justification: "Decisión comercial transversal: FactCheck ya tiene tiers (free/pro/enterprise), pero el resto del portafolio no tiene packaging definido.",
        tech_risk: 30.0,
        market_risk: 55.0,
        reg_risk: 50.0, // precios, impuestos, GDPR en datos de billing
        mitigations: &[
            "Empezar con un solo tier pagado por producto (no complicar)",
            "Medir willingness-to-pay con early adopters antes de fijar precio",
            "Reutilizar la infra de billing_ledger existente (S8)",
            "Documentar el pricing en el propio producto, no solo en docs",
        ],
        recommendations: &[
            "Mapear cada producto a su tier (FactCheck ya lo tiene: replicar patrón)",
            "Usar billing_ledger para medir ARR real antes de prometer números",
            "Considerar usage-based pricing para APIs (FactCheck ya cuenta por key)",
            "A/B test de precios cuando haya volumen de usuarios",
            "Documentar el modelo de revenue por producto en un solo lugar",
        ],
        alternatives: &[],
        weeks: (1.0, 1.0, 2.0, 1.0),
        devs: 1,
        hours: 160.0,
        skills: &[
            "Product pricing",
            "Billing systems",
            "Análisis de mercado",
        ],
        infra: &[
            "billing_ledger (Supabase)",
            "FactCheck tier system como referencia",
            "Analytics de uso",
        ],
        success: &[
            "Pricing definido y publicado por producto",
            "ARR medido vía S8 billing-live",
            "Conversión free→paid trackeada",
        ],
        pitfalls: &[
            "Precio sin validación de mercado (demasiado alto o bajo)",
            "Tiers demasiado complejos que confunden",
            "Regalar el core y cobrar por features triviales",
            "No medir el revenue real → decisiones a ciegas",
        ],
    },
];

// ---------------------------------------------------------------------------
// Tipos de salida
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize)]
pub struct SourceSummary {
    pub name: String,
    pub url: String,
    pub data_points: usize,
    pub validated: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct ConfidenceBasis {
    /// Prior del domain pack por keywords.
    pub domain_prior: f64,
    /// Bonus por cobertura de fuentes web con datos.
    pub evidence_bonus: f64,
    /// Bonus si el contexto interno canónico aportó ejemplos.
    pub internal_bonus: f64,
    /// Ajuste por coherencia del LLM (solo deep).
    pub llm_adjustment: f64,
    /// Ajuste por calibración histórica del dominio.
    pub calibration_factor: f64,
    /// Penalización por degradación de componentes.
    pub degradation_penalty: f64,
    /// Fórmula legible para humanos.
    pub formula: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct StrategicAlternative {
    pub name: String,
    pub description: String,
    pub pros: Vec<String>,
    pub cons: Vec<String>,
    pub estimated_effort: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct StrategicTimeline {
    pub research_weeks: f64,
    pub design_weeks: f64,
    pub implementation_weeks: f64,
    pub testing_weeks: f64,
    pub total_weeks: f64,
    pub confidence: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct StrategicResources {
    pub developers_needed: usize,
    pub estimated_hours: f64,
    pub skill_requirements: Vec<String>,
    pub infrastructure_needs: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct StrategicAssessment {
    pub domain: String,
    pub domain_match_score: f64,
    pub confidence: f64,
    pub confidence_basis: ConfidenceBasis,
    pub mode: String,
    pub degraded: Vec<String>,
    pub latency_ms: u64,
    pub pipeline_version: String,
    pub sources: Vec<SourceSummary>,
    /// Fuentes descartadas por relevancia antes del análisis.
    pub sources_filtered: usize,
    pub evidence_digest: String,
    pub impact_ux: String,
    pub impact_rev: String,
    pub impact_ret: String,
    pub impact_score: f64,
    pub impact_justification: String,
    pub tech_risk: f64,
    pub market_risk: f64,
    pub reg_risk: f64,
    pub overall_risk: f64,
    pub risk_level: String,
    pub mitigations: Vec<String>,
    pub recommendations: Vec<String>,
    pub alternatives: Vec<StrategicAlternative>,
    pub timeline: StrategicTimeline,
    pub resources: StrategicResources,
    pub success_factors: Vec<String>,
    pub pitfalls: Vec<String>,
    pub llm_analysis: Option<String>,
    pub repo_context_used: bool,
    pub internal_context_used: bool,
}

// ---------------------------------------------------------------------------
// Pipeline
// ---------------------------------------------------------------------------

/// Detecta el domain pack por scoring de keywords. Retorna (pack, score).
fn detect_pack(query_lower: &str, explicit_domain: Option<&str>) -> (&'static DomainPack, f64) {
    // Si el cliente pasa domain explícito, buscar pack por id primero
    if let Some(d) = explicit_domain {
        let d_lower = d.to_ascii_lowercase();
        for pack in PACKS.iter() {
            if pack.id == d_lower {
                return (pack, 0.9);
            }
        }
    }

    let mut best: Option<(&'static DomainPack, usize)> = None;
    for pack in PACKS.iter() {
        let hits = pack
            .keywords
            .iter()
            .filter(|kw| query_lower.contains(**kw))
            .count();
        if hits > 0 && best.map_or(true, |(_, b)| hits > b) {
            best = Some((pack, hits));
        }
    }

    match best {
        Some((pack, hits)) => {
            // Score normalizado: más hits = mayor confianza en el match
            let score = (hits as f64 / 3.0).min(1.0);
            (pack, score)
        }
        None => (&GENERAL_PACK, 0.0),
    }
}

/// Construye un digest determinista de las fuentes de evidencia.
fn evidence_digest(sources: &[DataSource], max_points_per_source: usize) -> String {
    if sources.is_empty() {
        return "Sin fuentes externas recuperadas.".to_string();
    }
    let mut lines = Vec::new();
    for (i, src) in sources.iter().take(8).enumerate() {
        let pts: Vec<&str> = src
            .data_points
            .iter()
            .take(max_points_per_source)
            .map(|s| s.as_str())
            .collect();
        if pts.is_empty() {
            continue;
        }
        lines.push(format!(
            "[{}] {} — {} puntos: {}",
            i + 1,
            src.name,
            src.data_points.len(),
            pts.join(" | ")
        ));
    }
    if lines.is_empty() {
        "Fuentes recuperadas pero sin data points útiles.".to_string()
    } else {
        lines.join("\n")
    }
}

/// Filtra data points irrelevantes para la query + pack de dominio.
///
/// Las APIs de research devuelven ruido (papers/títulos que no tienen que
/// ver con la consulta). Si ese ruido entra al prompt del LLM, el modelo
/// pequeño lo convierte en "hallazgos" inventados. Acá cada data point
/// debe compartir al menos un término con la query o con las keywords del
/// pack; las fuentes que quedan sin puntos y cuyo nombre tampoco matchea
/// se descartan enteras.
///
/// Salvaguarda: si el filtro vaciaría TODA la evidencia, se devuelve la
/// lista original — es mejor evidencia ruidosa que cero evidencia.
/// Retorna (sources filtradas, fuentes descartadas enteras,
/// candidatos descartados como (índice en `sources`, data_point)).
/// Los candidatos alimentan el rescate semántico posterior.
fn relevance_filter(
    query_lower: &str,
    pack_keywords: &[&'static str],
    sources: &[DataSource],
) -> (Vec<DataSource>, usize, Vec<(usize, String)>) {
    let mut terms: Vec<String> = query_lower
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| w.len() >= 4)
        .map(|w| w.to_string())
        .collect();
    for kw in pack_keywords {
        terms.push(kw.to_string());
        for w in kw.split(|c: char| !c.is_alphanumeric()) {
            if w.len() >= 5 {
                terms.push(w.to_string());
            }
        }
    }
    if terms.is_empty() {
        return (sources.to_vec(), 0, Vec::new());
    }

    let mut kept: Vec<DataSource> = Vec::new();
    let mut dropped = 0usize;
    let mut candidates: Vec<(usize, String)> = Vec::new();
    for (idx, src) in sources.iter().enumerate() {
        let (hits, misses): (Vec<String>, Vec<String>) = src
            .data_points
            .iter()
            .cloned()
            .partition(|dp| {
                let dp_lower = dp.to_lowercase();
                terms.iter().any(|t| dp_lower.contains(t.as_str()))
            });
        let mut filtered = src.clone();
        filtered.data_points = hits;
        let name_lower = src.name.to_lowercase();
        let name_hits = terms.iter().any(|t| name_lower.contains(t.as_str()));
        if filtered.data_points.is_empty() && !name_hits {
            dropped += 1;
            candidates.extend(misses.into_iter().map(|p| (idx, p)));
        } else {
            candidates.extend(misses.into_iter().map(|p| (idx, p)));
            kept.push(filtered);
        }
    }

    if kept.is_empty() && !sources.is_empty() {
        // No nular la evidencia por sobre-filtrado
        return (sources.to_vec(), 0, Vec::new());
    }
    (kept, dropped, candidates)
}

/// Anota las recomendaciones del pack con evidencia real cuando existe.
fn annotate_with_evidence(recs: &[String], sources: &[DataSource]) -> Vec<String> {
    let mut out = recs.to_vec();
    // Agregar hasta 2 observaciones basadas en evidencia real
    let mut evidence_notes = 0;
    for src in sources.iter() {
        if evidence_notes >= 2 {
            break;
        }
        for dp in src.data_points.iter().take(3) {
            if dp.len() > 20 && dp.len() < 200 {
                out.push(format!(
                    "Evidencia [{}]: {}",
                    src.name, dp
                ));
                evidence_notes += 1;
                break;
            }
        }
    }
    out
}

/// Calcula el overall_risk como promedio ponderado.
fn overall_risk(tech: f64, market: f64, reg: f64) -> f64 {
    (tech * 0.4 + market * 0.35 + reg * 0.25).round()
}

fn risk_level(score: f64) -> &'static str {
    if score < 30.0 {
        "low"
    } else if score < 55.0 {
        "medium"
    } else if score < 75.0 {
        "high"
    } else {
        "critical"
    }
}

/// Segundos restantes hasta el deadline global del pipeline.
fn remaining_secs(deadline: Instant) -> u64 {
    deadline
        .checked_duration_since(Instant::now())
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Parsea la coherencia del self-critique del LLM.
fn parse_coherence(critique: &str) -> Option<f64> {
    let lower = critique.to_lowercase();
    if lower.contains("coherencia: alta") || lower.contains("coherence: high") {
        Some(0.05)
    } else if lower.contains("coherencia: media") || lower.contains("coherence: medium") {
        Some(0.02)
    } else if lower.contains("coherencia: baja") || lower.contains("coherence: low") {
        Some(-0.05)
    } else {
        None
    }
}

/// Pipeline principal de análisis estratégico.
pub async fn analyze(
    query: &str,
    explicit_domain: Option<&str>,
    depth: Depth,
    calibration_accuracy: Option<f64>, // accuracy histórica del dominio (0-1) si existe
) -> StrategicAssessment {
    let started = Instant::now();
    let deadline = started + std::time::Duration::from_secs(TOTAL_BUDGET_SECS);
    let query_lower = query.to_ascii_lowercase();
    let (pack, match_score) = detect_pack(&query_lower, explicit_domain);
    let mut degraded: Vec<String> = Vec::new();

    // --- Fases 1+2 en paralelo: investigación web + snapshot del repo ---
    // (el snapshot en frío puede tardar ~60s; en paralelo no se suma).
    let research_budget = RESEARCH_TIMEOUT_SECS.min(remaining_secs(deadline).max(5));
    let (research_out, snap_out) = tokio::join!(
        async {
            if depth == Depth::Quick {
                return None;
            }
            // Caché: queries repetidas no vuelven a pegarle a las APIs.
            let cache_key = query.trim().to_lowercase();
            if let Some(hit) = research_cache_get(&cache_key) {
                return Some(Ok(hit));
            }
            let client = WebResearchClient::new();
            let res = tokio::time::timeout(
                std::time::Duration::from_secs(research_budget),
                client.research(query),
            )
            .await;
            if let Ok(s) = &res {
                research_cache_put(cache_key, s.clone());
            }
            Some(res)
        },
        async {
            if depth == Depth::Quick {
                // Quick no espera el snapshot: lo precalienta en background
                // (snapshot() cachea al terminar) y sigue sin él.
                tokio::task::spawn_blocking(repo_context::snapshot);
                return None;
            }
            // Timeout duro: el scan en frío del repo puede tardar ~75s.
            // Si excede, la task sigue y cachea igual para la próxima query.
            Some(
                tokio::time::timeout(
                    std::time::Duration::from_secs(SNAPSHOT_TIMEOUT_SECS),
                    tokio::task::spawn_blocking(repo_context::snapshot),
                )
                .await,
            )
        },
    );

    let mut sources: Vec<DataSource> = Vec::new();
    match research_out {
        Some(Ok(s)) => sources = s,
        Some(Err(_)) => degraded.push("web_research_timeout".to_string()),
        None => {}
    }
    let research_sources = sources;

    // Filtrar evidencia irrelevante ANTES del digest y del LLM — el ruido
    // de las APIs de research es la principal fuente de alucinaciones del
    // modelo pequeño. Se expone el conteo en `sources_filtered`.
    let (mut sources, mut sources_filtered, candidates) =
        if research_sources.is_empty() {
            (Vec::new(), 0usize, Vec::new())
        } else {
            relevance_filter(&query_lower, pack.keywords, &research_sources)
        };

    // Rescate semántico (solo standard/deep): los puntos descartados por
    // keywords se re-evalúan por similitud de embeddings. Best-effort con
    // timeout — si Ollama no responde se conserva el filtro léxico.
    if depth != Depth::Quick && !candidates.is_empty() {
        let rescued =
            semantic_rescue(&query_lower, &research_sources, &mut sources, &candidates).await;
        if rescued > 0 {
            sources_filtered = research_sources.len().saturating_sub(sources.len());
        }
    }

    // El snapshot puede no llegar en presupuesto (timeout) — en ese caso
    // se reporta degraded y repo_context_used=false (honesto: no se usó).
    // En quick el skip es por diseño (no se espera), no es degradación.
    let repo_used = match snap_out {
        Some(Ok(Ok(snap))) => !repo_context::digest(&snap).is_empty(),
        Some(Ok(Err(_))) | Some(Err(_)) => {
            degraded.push("repo_context_timeout".to_string());
            false
        }
        None => false,
    };

    // --- Fase 3: contexto interno canónico ---
    let internal_ctx = interpretation::load_internal_context(query);
    let internal_used = !internal_ctx.is_empty();

    // --- Fase 4: síntesis determinista ---
    let digest = evidence_digest(&sources, 3);
    let sources_with_data: usize = sources.iter().filter(|s| !s.data_points.is_empty()).count();

    let pack_recs: Vec<String> = pack.recommendations.iter().map(|s| s.to_string()).collect();
    let recommendations = annotate_with_evidence(&pack_recs, &sources);

    let overall = overall_risk(pack.tech_risk, pack.market_risk, pack.reg_risk);

    // --- Fase 5: LLM (solo deep) — presupuesto = lo que queda del deadline ---
    let mut llm_analysis: Option<String> = None;
    let mut llm_adjustment = 0.0f64;

    // Reserva 15s para ensamblar la respuesta; si quedan <40s no hay LLM.
    let llm_budget = remaining_secs(deadline).saturating_sub(15);

    if depth == Depth::Deep
        && llm_budget >= 40
        && (!sources.is_empty() || internal_used || repo_used)
    {
        // El primario se lleva la mitad del presupuesto restante (tope 110s);
        // el fallback se lleva lo que sobre, con mínimo 30s.
        let primary_secs = (llm_budget / 2).min(LLM_TIMEOUT_SECS + 10).max(30);
        let config = OllamaConfig {
            max_tokens: LLM_MAX_TOKENS,
            timeout_secs: primary_secs.saturating_sub(5).max(10),
            ..OllamaConfig::default()
        };

        let first = tokio::time::timeout(
            std::time::Duration::from_secs(primary_secs),
            interpretation::interpret_with_config(query, &sources, config),
        )
        .await;

        // Autorremediación: si el modelo principal no llega en presupuesto,
        // un solo retry con modelo rápido (env BYEBUT_STRATEGIC_FAST_MODEL,
        // default qwen2.5:1.5b-instruct) y el remanente del deadline.
        let mut result = match first {
            Ok(r) if r.degraded.is_none() => Some(r),
            Ok(r) => {
                degraded.push(format!("llm_primary_degraded: {}", r.degraded.clone().unwrap_or_default()));
                None
            }
            Err(_) => {
                degraded.push("llm_timeout".to_string());
                None
            }
        };

        let fallback_secs = remaining_secs(deadline).saturating_sub(12);
        if result.is_none() && fallback_secs >= 30 {
            let fast_model = std::env::var("BYEBUT_STRATEGIC_FAST_MODEL")
                .unwrap_or_else(|_| "qwen2.5:1.5b-instruct".to_string());
            let fast_config = OllamaConfig {
                model: fast_model,
                max_tokens: 350,
                timeout_secs: fallback_secs.saturating_sub(5).max(10),
                ..OllamaConfig::default()
            };
            match tokio::time::timeout(
                std::time::Duration::from_secs(fallback_secs),
                // Fallback de pasada única: la mitad del tiempo, sin autocrítica.
                interpretation::interpret_opts(query, &sources, fast_config, false),
            )
            .await
            {
                Ok(r) if r.degraded.is_none() => {
                    degraded.retain(|d| !d.starts_with("llm_"));
                    degraded.push("llm_fallback_model".to_string());
                    result = Some(r);
                }
                Ok(r) => {
                    degraded.push(format!("llm_fallback_degraded: {}", r.degraded.clone().unwrap_or_default()));
                }
                Err(_) => {
                    degraded.push("llm_fallback_timeout".to_string());
                }
            }
        } else if result.is_none() && depth == Depth::Deep {
            degraded.push("llm_budget_exhausted".to_string());
        }

        if let Some(result) = result {
            let mut analysis = result.synthesis.clone();
            if !result.self_critique.is_empty() {
                analysis.push_str("\n\n--- AUTCRÍTICA ---\n");
                analysis.push_str(&result.self_critique);
            }
            llm_analysis = Some(analysis);
            llm_adjustment = parse_coherence(&result.self_critique).unwrap_or(0.0);
        }
    }

    // --- Fase 6: confidence calculado ---
    let domain_prior = pack.prior * match_score.max(0.3); // penalizar si match débil
    let evidence_bonus = (sources_with_data as f64 / 10.0).min(0.15);
    let internal_bonus = if internal_used { 0.05 } else { 0.0 };
    let degradation_penalty = degraded.len() as f64 * 0.05;
    let calibration = calibration_accuracy.unwrap_or(0.5) * 0.1; // ±0.05 máximo

    let mut confidence = domain_prior + evidence_bonus + internal_bonus + llm_adjustment + calibration - degradation_penalty;
    confidence = confidence.clamp(0.2, 0.95);

    let basis = ConfidenceBasis {
        domain_prior,
        evidence_bonus,
        internal_bonus,
        llm_adjustment,
        calibration_factor: calibration,
        degradation_penalty,
        formula: format!(
            "confidence = prior({:.2}) + evidence({:.2}) + internal({:.2}) + llm({:.2}) + calibration({:.2}) - degradation({:.2})",
            domain_prior, evidence_bonus, internal_bonus, llm_adjustment, calibration, degradation_penalty
        ),
    };

    let mode = if llm_analysis.is_some() {
        "llm"
    } else if degraded.is_empty() {
        "evidence"
    } else {
        "degraded"
    };

    let latency_ms = started.elapsed().as_millis() as u64;

    StrategicAssessment {
        domain: pack.id.to_string(),
        domain_match_score: match_score,
        confidence,
        confidence_basis: basis,
        mode: mode.to_string(),
        degraded,
        latency_ms,
        pipeline_version: PIPELINE_VERSION.to_string(),
        sources: sources
            .iter()
            .map(|s| SourceSummary {
                name: s.name.clone(),
                url: s.url.clone(),
                data_points: s.data_points.len(),
                validated: s.is_validated,
            })
            .collect(),
        sources_filtered,
        evidence_digest: digest,
        impact_ux: pack.impact_ux.to_string(),
        impact_rev: pack.impact_rev.to_string(),
        impact_ret: pack.impact_ret.to_string(),
        impact_score: pack.impact_score,
        impact_justification: pack.impact_justification.to_string(),
        tech_risk: pack.tech_risk,
        market_risk: pack.market_risk,
        reg_risk: pack.reg_risk,
        overall_risk: overall,
        risk_level: risk_level(overall).to_string(),
        mitigations: pack.mitigations.iter().map(|s| s.to_string()).collect(),
        recommendations,
        alternatives: pack
            .alternatives
            .iter()
            .map(|a| StrategicAlternative {
                name: a.name.to_string(),
                description: a.description.to_string(),
                pros: a.pros.iter().map(|s| s.to_string()).collect(),
                cons: a.cons.iter().map(|s| s.to_string()).collect(),
                estimated_effort: a.effort.to_string(),
            })
            .collect(),
        timeline: StrategicTimeline {
            research_weeks: pack.weeks.0,
            design_weeks: pack.weeks.1,
            implementation_weeks: pack.weeks.2,
            testing_weeks: pack.weeks.3,
            total_weeks: pack.weeks.0 + pack.weeks.1 + pack.weeks.2 + pack.weeks.3,
            confidence: confidence * 0.9, // timeline menos confiable que el análisis
        },
        resources: StrategicResources {
            developers_needed: pack.devs,
            estimated_hours: pack.hours,
            skill_requirements: pack.skills.iter().map(|s| s.to_string()).collect(),
            infrastructure_needs: pack.infra.iter().map(|s| s.to_string()).collect(),
        },
        success_factors: pack.success.iter().map(|s| s.to_string()).collect(),
        pitfalls: pack.pitfalls.iter().map(|s| s.to_string()).collect(),
        llm_analysis,
        repo_context_used: repo_used,
        internal_context_used: internal_used,
    }
}

/// Registra el análisis en la batería de aprendizaje.
pub fn record_learning(
    query: &str,
    assessment: &StrategicAssessment,
    mode: &str,
) {
    let mut entry = rust_shared_modules::learning::BatteryEntry::new(
        "strategic_learnings.jsonl",
        "prediction:strategic",
        query,
        format!(
            "domain={} confidence={:.2} mode={} sources={} degraded={:?}",
            assessment.domain,
            assessment.confidence,
            assessment.mode,
            assessment.sources.len(),
            assessment.degraded
        )
        .into(),
    );
    entry.confidence = assessment.confidence;
    entry.source = if assessment.llm_analysis.is_some() {
        "llm".to_string()
    } else {
        "automated".to_string()
    };
    entry.metadata = serde_json::json!({
        "type": "strategic_query",
        "pipeline_version": PIPELINE_VERSION,
        "domain": assessment.domain,
        "mode": mode,
        "sources_count": assessment.sources.len(),
        "degraded": assessment.degraded,
        "confidence_basis": assessment.confidence_basis,
    });
    match rust_shared_modules::learning::BatteryRecorder::new().record(&entry) {
        Ok(outcome) if !outcome.deduplicated => {
            tracing::info!("[StrategicQuery] learning recorded");
        }
        Ok(_) => tracing::debug!("[StrategicQuery] learning deduplicated"),
        Err(e) => tracing::warn!("[StrategicQuery] learning failed: {}", e),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detect_pack_ip_patent() {
        let (pack, score) = detect_pack("should we patent the forge prior art analysis", None);
        assert_eq!(pack.id, "ip_patent");
        assert!(score > 0.0);
    }

    #[test]
    fn detect_pack_factcheck() {
        let (pack, _) = detect_pack("how good is the factcheck verification engine", None);
        assert_eq!(pack.id, "factcheck");
    }

    #[test]
    fn detect_pack_general_fallback() {
        let (pack, score) = detect_pack("quantum entanglement teleportation", None);
        assert_eq!(pack.id, "general");
        assert_eq!(score, 0.0);
    }

    #[test]
    fn detect_pack_explicit_domain() {
        let (pack, _) = detect_pack("any query", Some("bicc"));
        assert_eq!(pack.id, "bicc");
    }

    #[test]
    fn detect_pack_new_domains() {
        let cases = [
            ("is the udlp legislative protocol ready for a government pilot", "udlp"),
            ("is the byebut chain l1 ready for mainnet", "byebut_chain_l1"),
            ("can service guardian auto-repair sidecars safely", "repair_governance"),
            ("how does byeBut studio generate an app from a prompt", "studio"),
            ("pricing strategy for the factcheck api tiers", "pricing_packaging"),
        ];
        for (query, expected) in cases {
            let (pack, score) = detect_pack(query, None);
            assert_eq!(pack.id, expected, "query: {query}");
            assert!(score > 0.0, "query: {query}");
        }
    }

    #[test]
    fn relevance_filter_drops_irrelevant_points() {
        use crate::prediction_modules::validation::core::DataSource;
        let src = |name: &str, pts: &[&str]| DataSource {
            name: name.to_string(),
            url: "https://example.com".to_string(),
            retrieval_date: chrono::Utc::now(),
            data_points: pts.iter().map(|s| s.to_string()).collect(),
            is_validated: true,
        };
        let sources = vec![
            src("arxiv_papers", &[
                "A paper about patent prior art search algorithms",
                "Completely unrelated recipe for chocolate cake",
            ]),
            src("hackernews", &[
                "Show HN: new compression library for genomic data",
            ]),
        ];
        let (kept, dropped, _cands) =
            relevance_filter("patent prior art analysis", &["patent", "prior art"], &sources);
        // arxiv source survives with only the patent point; hackernews dropped
        assert_eq!(dropped, 1);
        assert_eq!(kept.len(), 1);
        assert_eq!(kept[0].data_points.len(), 1);
        assert!(kept[0].data_points[0].contains("patent"));
    }

    #[test]
    fn relevance_filter_never_empties_evidence() {
        use crate::prediction_modules::validation::core::DataSource;
        let src = DataSource {
            name: "random".to_string(),
            url: String::new(),
            retrieval_date: chrono::Utc::now(),
            data_points: vec!["zzz qqq unrelated".to_string()],
            is_validated: false,
        };
        let sources = vec![src];
        let (kept, dropped, _cands) =
            relevance_filter("patent forge", &["patent"], &sources);
        assert_eq!(dropped, 0);
        assert_eq!(kept.len(), 1);
    }

    #[test]
    fn detect_pack_short_keywords_do_not_false_positive() {
        // "did"/"ssi" fueron removidas de udlp por falsos positivos con
        // palabras comunes en inglés.
        let (pack, _) = detect_pack("what did we decide about the session", None);
        assert_ne!(pack.id, "udlp");
    }

    #[test]
    fn confidence_formula_documented() {
        let basis = ConfidenceBasis {
            domain_prior: 0.7,
            evidence_bonus: 0.1,
            internal_bonus: 0.05,
            llm_adjustment: 0.02,
            calibration_factor: 0.03,
            degradation_penalty: 0.05,
            formula: "test".to_string(),
        };
        let json = serde_json::to_string(&basis).unwrap();
        assert!(json.contains("domain_prior"));
        assert!(json.contains("formula"));
    }

    #[test]
    fn parse_coherence_works() {
        assert_eq!(parse_coherence("COHERENCIA: ALTA"), Some(0.05));
        assert_eq!(parse_coherence("coherence: low"), Some(-0.05));
        assert_eq!(parse_coherence("no coherence info"), None);
    }

    #[test]
    fn risk_level_boundaries() {
        assert_eq!(risk_level(20.0), "low");
        assert_eq!(risk_level(40.0), "medium");
        assert_eq!(risk_level(60.0), "high");
        assert_eq!(risk_level(80.0), "critical");
    }
}
