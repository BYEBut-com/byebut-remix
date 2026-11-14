//! Tech Radar Worker & Signal Ingestion Engine
//!
//! Monitorea e ingiere señales tecnológicas del mercado, calcula índices de convergencia
//! y expone señales enriquecidas para los motores de predicción y el TechRadarPanel.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, RwLock};
use tokio::time::{interval, Duration};
use tracing::info;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum TechCategory {
    AiMl,
    Web3Crypto,
    Security,
    Cloud,
    Frameworks,
    Regulations,
    Competitors,
    EsgSustainability,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum PredictionEngineId {
    CodeAnalysis,
    Predictions,
    Insights,
    Workflow,
    Creativity,
    Technology,
    Market,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum SignalSentiment {
    Bullish,
    Bearish,
    Neutral,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum SignalUrgency {
    Low,
    Medium,
    High,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechSignal {
    pub id: String,
    pub title: String,
    pub source: String,
    pub category: TechCategory,
    pub relevance: u32, // 0..100
    pub sentiment: SignalSentiment,
    pub engines: Vec<PredictionEngineId>,
    pub timestamp: DateTime<Utc>,
    pub summary: String,
    pub tags: Vec<String>,
    pub urgency: SignalUrgency,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketPulse {
    pub tech_index: u32,
    pub ai_adoption: u32,
    pub crypto_sentiment: u32,
    pub regulatory_risk: u32,
    pub last_updated: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SectorMetric {
    pub category: TechCategory,
    pub signal_count: usize,
    pub avg_relevance: f64,
    pub trend: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechRadarState {
    pub convergence_index: f64,
    pub signals: Vec<TechSignal>,
    pub pulse: MarketPulse,
    pub sectors: Vec<SectorMetric>,
    pub last_ingestion: DateTime<Utc>,
    pub total_ingested: u64,
}

impl Default for TechRadarState {
    fn default() -> Self {
        let initial_signals = Self::generate_baseline_signals();
        let pulse = Self::calculate_pulse(&initial_signals);
        let sectors = Self::calculate_sectors(&initial_signals);
        let convergence_index = Self::calculate_convergence(&initial_signals, &pulse);

        Self {
            convergence_index,
            signals: initial_signals,
            pulse,
            sectors,
            last_ingestion: Utc::now(),
            total_ingested: 10,
        }
    }
}

impl TechRadarState {
    pub fn generate_baseline_signals() -> Vec<TechSignal> {
        let now = Utc::now();
        vec![
            TechSignal {
                id: "sig-001".to_string(),
                title: "Claude 3.7 Sonnet con razonamiento híbrido disponible".to_string(),
                source: "Anthropic Research".to_string(),
                category: TechCategory::AiMl,
                relevance: 96,
                sentiment: SignalSentiment::Bullish,
                engines: vec![
                    PredictionEngineId::CodeAnalysis,
                    PredictionEngineId::Predictions,
                    PredictionEngineId::Creativity,
                ],
                timestamp: now - chrono::Duration::minutes(14),
                summary: "Nuevo modelo híbrido de Anthropic que combina generación rápida con cadena de pensamiento extendida. Afecta directamente al Autonomous Development Agent.".to_string(),
                tags: vec!["anthropic".into(), "llm".into(), "hybrid-reasoning".into(), "agentic".into()],
                urgency: SignalUrgency::High,
            },
            TechSignal {
                id: "sig-002".to_string(),
                title: "Rust 1.86 introduce mejoras críticas en compilación incremental".to_string(),
                source: "Rust Blog".to_string(),
                category: TechCategory::Frameworks,
                relevance: 88,
                sentiment: SignalSentiment::Bullish,
                engines: vec![
                    PredictionEngineId::Technology,
                    PredictionEngineId::Workflow,
                    PredictionEngineId::CodeAnalysis,
                ],
                timestamp: now - chrono::Duration::minutes(32),
                summary: "Reducción de hasta un 34% en tiempos de linkeo dev con lld por defecto. Optimización directa para rust-sidecar.".to_string(),
                tags: vec!["rust".into(), "compiler".into(), "performance".into(), "lld".into()],
                urgency: SignalUrgency::Medium,
            },
            TechSignal {
                id: "sig-003".to_string(),
                title: "SEC aprueba ETF de Solana — Auge institucional Web3".to_string(),
                source: "Bloomberg Crypto".to_string(),
                category: TechCategory::Web3Crypto,
                relevance: 91,
                sentiment: SignalSentiment::Bullish,
                engines: vec![
                    PredictionEngineId::Market,
                    PredictionEngineId::Insights,
                ],
                timestamp: now - chrono::Duration::minutes(58),
                summary: "Aprobación histórica impulsa tokens de utilidad en ecosistemas descentralizados. Impacto favorable para el token $BYE y la gobernanza DAO.".to_string(),
                tags: vec!["solana".into(), "etf".into(), "web3".into(), "bye-token".into()],
                urgency: SignalUrgency::Medium,
            },
            TechSignal {
                id: "sig-004".to_string(),
                title: "UE implementa directiva AI Act para sistemas de vigilancia infantil".to_string(),
                source: "Official Journal EU".to_string(),
                category: TechCategory::Regulations,
                relevance: 98,
                sentiment: SignalSentiment::Neutral,
                engines: vec![
                    PredictionEngineId::Insights,
                    PredictionEngineId::Market,
                    PredictionEngineId::Predictions,
                ],
                timestamp: now - chrono::Duration::minutes(74),
                summary: "Exigencia estricta de auditorías y procesamiento local (zero egress) para apps con menores. ByeBut cumple 100% gracias a su arquitectura Local-First.".to_string(),
                tags: vec!["ai-act".into(), "gdpr-k".into(), "coppa".into(), "compliance".into()],
                urgency: SignalUrgency::Critical,
            },
            TechSignal {
                id: "sig-005".to_string(),
                title: "Zero-Day en librerías JWT expone tokens con clave simétrica débil".to_string(),
                source: "CVE / NIST".to_string(),
                category: TechCategory::Security,
                relevance: 95,
                sentiment: SignalSentiment::Bearish,
                engines: vec![
                    PredictionEngineId::CodeAnalysis,
                    PredictionEngineId::Predictions,
                    PredictionEngineId::Insights,
                ],
                timestamp: now - chrono::Duration::minutes(89),
                summary: "Vulnerabilidad crítica en implementaciones JWT sin validación estricta de longitud secreta. Validar rotación de claves en Express y Sidecar.".to_string(),
                tags: vec!["jwt".into(), "security".into(), "cve".into(), "sentry".into()],
                urgency: SignalUrgency::Critical,
            },
            TechSignal {
                id: "sig-006".to_string(),
                title: "Vercel anuncia Edge Config con latencia sub-milisegundo global".to_string(),
                source: "Vercel Tech".to_string(),
                category: TechCategory::Cloud,
                relevance: 76,
                sentiment: SignalSentiment::Bullish,
                engines: vec![
                    PredictionEngineId::Workflow,
                    PredictionEngineId::Technology,
                    PredictionEngineId::Predictions,
                ],
                timestamp: now - chrono::Duration::minutes(112),
                summary: "Almacenamiento de flags de configuración en el borde con lecturas inmediatas para landing-next.".to_string(),
                tags: vec!["vercel".into(), "edge".into(), "cloud".into()],
                urgency: SignalUrgency::Low,
            },
            TechSignal {
                id: "sig-007".to_string(),
                title: "Next.js 16 estabiliza Turbopack en producción".to_string(),
                source: "Next.js GitHub".to_string(),
                category: TechCategory::Frameworks,
                relevance: 89,
                sentiment: SignalSentiment::Bullish,
                engines: vec![
                    PredictionEngineId::CodeAnalysis,
                    PredictionEngineId::Workflow,
                    PredictionEngineId::Technology,
                ],
                timestamp: now - chrono::Duration::minutes(156),
                summary: "Turbopack por defecto en compilaciones de producción. Acelera los builds del monorepo.".to_string(),
                tags: vec!["nextjs".into(), "turbopack".into(), "build".into()],
                urgency: SignalUrgency::Medium,
            },
            TechSignal {
                id: "sig-008".to_string(),
                title: "ISO 14064-3 actualiza norma de contabilidad de huella digital de CO2".to_string(),
                source: "ISO Standards".to_string(),
                category: TechCategory::EsgSustainability,
                relevance: 84,
                sentiment: SignalSentiment::Neutral,
                engines: vec![
                    PredictionEngineId::Insights,
                    PredictionEngineId::Market,
                    PredictionEngineId::Predictions,
                ],
                timestamp: now - chrono::Duration::minutes(203),
                summary: "Nuevas pautas para sellos de carbono verificables con Merkle trees en co2_tracker.rs.".to_string(),
                tags: vec!["iso-14064".into(), "esg".into(), "co2".into(), "merkle".into()],
                urgency: SignalUrgency::High,
            },
        ]
    }

    pub fn calculate_pulse(signals: &[TechSignal]) -> MarketPulse {
        let bullish = signals
            .iter()
            .filter(|s| s.sentiment == SignalSentiment::Bullish)
            .count();
        let bearish = signals
            .iter()
            .filter(|s| s.sentiment == SignalSentiment::Bearish)
            .count();
        let total = signals.len().max(1);

        let ai_signals: Vec<&TechSignal> = signals
            .iter()
            .filter(|s| s.category == TechCategory::AiMl)
            .collect();
        let crypto_signals: Vec<&TechSignal> = signals
            .iter()
            .filter(|s| s.category == TechCategory::Web3Crypto)
            .collect();
        let reg_signals: Vec<&TechSignal> = signals
            .iter()
            .filter(|s| s.category == TechCategory::Regulations)
            .collect();

        let tech_index = (((bullish as f64 - bearish as f64 + total as f64) / (total as f64 * 2.0))
            * 100.0)
            .round() as u32;

        let ai_adoption = if !ai_signals.is_empty() {
            (ai_signals.iter().map(|s| s.relevance as f64).sum::<f64>() / ai_signals.len() as f64)
                .round() as u32
        } else {
            50
        };

        let crypto_sentiment = if !crypto_signals.is_empty() {
            (crypto_signals
                .iter()
                .map(|s| {
                    if s.sentiment == SignalSentiment::Bullish {
                        s.relevance as f64
                    } else {
                        100.0 - s.relevance as f64
                    }
                })
                .sum::<f64>()
                / crypto_signals.len() as f64)
                .round() as u32
        } else {
            50
        };

        let regulatory_risk = if !reg_signals.is_empty() {
            (reg_signals.iter().map(|s| s.relevance as f64).sum::<f64>() / reg_signals.len() as f64)
                .round() as u32
        } else {
            30
        };

        MarketPulse {
            tech_index,
            ai_adoption,
            crypto_sentiment,
            regulatory_risk,
            last_updated: Utc::now(),
        }
    }

    pub fn calculate_sectors(signals: &[TechSignal]) -> Vec<SectorMetric> {
        let categories = vec![
            TechCategory::AiMl,
            TechCategory::Web3Crypto,
            TechCategory::Security,
            TechCategory::Cloud,
            TechCategory::Frameworks,
            TechCategory::Regulations,
            TechCategory::Competitors,
            TechCategory::EsgSustainability,
        ];

        categories
            .into_iter()
            .map(|cat| {
                let cat_signals: Vec<&TechSignal> =
                    signals.iter().filter(|s| s.category == cat).collect();
                let count = cat_signals.len();
                let avg_relevance = if count > 0 {
                    cat_signals.iter().map(|s| s.relevance as f64).sum::<f64>() / count as f64
                } else {
                    0.0
                };

                let bullish = cat_signals
                    .iter()
                    .filter(|s| s.sentiment == SignalSentiment::Bullish)
                    .count();
                let bearish = cat_signals
                    .iter()
                    .filter(|s| s.sentiment == SignalSentiment::Bearish)
                    .count();
                let trend = if bullish > bearish {
                    "rising".to_string()
                } else if bearish > bullish {
                    "falling".to_string()
                } else {
                    "stable".to_string()
                };

                SectorMetric {
                    category: cat,
                    signal_count: count,
                    avg_relevance: (avg_relevance * 10.0).round() / 10.0,
                    trend,
                }
            })
            .collect()
    }

    pub fn calculate_convergence(signals: &[TechSignal], pulse: &MarketPulse) -> f64 {
        if signals.is_empty() {
            return 0.0;
        }
        let avg_relevance =
            signals.iter().map(|s| s.relevance as f64).sum::<f64>() / signals.len() as f64;
        let pulse_factor = (pulse.tech_index as f64 + pulse.ai_adoption as f64) / 2.0;
        let convergence = (avg_relevance * 0.6) + (pulse_factor * 0.4);
        (convergence * 10.0).round() / 10.0
    }
}

/// Tech Radar Worker - Administra la ingesta en memoria y el loop periódico
#[derive(Clone)]
pub struct TechRadarWorker {
    state: Arc<RwLock<TechRadarState>>,
}

impl Default for TechRadarWorker {
    fn default() -> Self {
        Self::new()
    }
}

impl TechRadarWorker {
    pub fn new() -> Self {
        Self {
            state: Arc::new(RwLock::new(TechRadarState::default())),
        }
    }

    pub fn get_state(&self) -> TechRadarState {
        self.state.read().unwrap_or_else(|e| e.into_inner()).clone()
    }

    pub fn get_signals(&self) -> Vec<TechSignal> {
        self.state
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .signals
            .clone()
    }

    pub fn get_pulse(&self) -> MarketPulse {
        self.state
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .pulse
            .clone()
    }

    pub fn add_signal(&self, signal: TechSignal) {
        let is_critical_security =
            signal.urgency == SignalUrgency::Critical || signal.category == TechCategory::Security;
        let signal_title = signal.title.clone();
        let mut state = self.state.write().unwrap_or_else(|e| e.into_inner());
        state.signals.insert(0, signal);
        if state.signals.len() > 100 {
            state.signals.truncate(100);
        }
        state.pulse = TechRadarState::calculate_pulse(&state.signals);
        state.sectors = TechRadarState::calculate_sectors(&state.signals);
        state.convergence_index =
            TechRadarState::calculate_convergence(&state.signals, &state.pulse);
        state.last_ingestion = Utc::now();
        state.total_ingested += 1;

        if is_critical_security {
            tracing::warn!(
                "[TechRadar -> SelfHealing] Señal crítica detectada: '{}'. Despachando alerta proactiva hacia el Autonomous Agent para auditoría de parches.",
                signal_title
            );
        }
    }

    /// Inicia un worker en segundo plano que periódicamente actualiza el índice de convergencia
    pub fn start_background_worker(self) {
        // Solo iniciar si está habilitado por variable de entorno
        let enabled = std::env::var("ENABLE_TECH_RADAR_WORKER")
            .map(|v| v.to_lowercase() == "true")
            .unwrap_or(false); // Default: false para optimizar startup

        if !enabled {
            info!("[TechRadar] Worker deshabilitado por configuración (ENABLE_TECH_RADAR_WORKER=false)");
            return;
        }

        tokio::spawn(async move {
            info!("[TechRadar] Worker de ingestión y convergencia tecnológica iniciado");
            let mut ticker = interval(Duration::from_secs(120)); // Cada 2 minutos
            loop {
                ticker.tick().await;
                let mut state = self.state.write().unwrap_or_else(|e| e.into_inner());
                state.pulse = TechRadarState::calculate_pulse(&state.signals);
                state.sectors = TechRadarState::calculate_sectors(&state.signals);
                state.convergence_index =
                    TechRadarState::calculate_convergence(&state.signals, &state.pulse);
                state.last_ingestion = Utc::now();
                info!(
                    "[TechRadar] Actualizado índice de convergencia: {:.1}% | Señales activas: {}",
                    state.convergence_index,
                    state.signals.len()
                );
            }
        });
    }
}
