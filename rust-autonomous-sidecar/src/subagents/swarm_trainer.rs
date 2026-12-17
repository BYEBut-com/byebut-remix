//! Swarm Trainer - Sistema de auto-entrenamiento continuo con gamificación
//!
//! Este módulo implementa un sistema de entrenamiento automático donde los agentes
//! del swarm se ponen a prueba entre sí, se evalúan mutuamente y mejoran constantemente.
//!
//! ## Características
//!
//! - **Scheduler automático**: Ejecuta entrenamiento periódicamente
//! - **Generador de tareas**: Crea tareas sintéticas para evaluar agentes
//! - **Evaluación cruzada**: Agentes se evalúan entre sí (proposer ↔ verifier)
//! - **Gamificación**: XP, niveles, logros, leaderboard
//! - **Persistencia**: Resultados se guardan en Learning Engine
//!
//! ## Flujo de entrenamiento
//!
//! 1. Scheduler dispara entrenamiento cada X minutos
//! 2. Generador crea tarea de prueba (code review, test generation, etc.)
//! 3. Sistema selecciona proposer y verifiers del swarm
//! 4. Proposer ejecuta la tarea
//! 5. Verifiers auditan el resultado
//! 6. Resultados se registran en Learning Engine
//! 7. Agentes ganan XP según rendimiento
//! 8. Sistema actualiza niveles y logros

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock as StdRwLock};
use std::time::Duration;
use tokio::sync::RwLock;
use tracing::{info, warn};

use crate::learning::AutonomousLearningEngine;
use crate::learning::autonomous_learning_engine::{AutonomousLearningEvent, AutonomousLearningDomain};
use crate::subagents::{SubagentOrchestrator, Task, SubagentResult};

// ============================================================================
// TYPE DEFINITIONS - Gamificación
// ============================================================================

/// Nivel de agente basado en XP
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentLevel {
    pub agent_name: String,
    pub xp: u64,
    pub level: u32,
    pub xp_to_next_level: u64,
    pub total_trainings: u64,
    pub successful_trainings: u64,
    pub current_streak: u32,
    pub longest_streak: u32,
    pub last_training: Option<DateTime<Utc>>,
    pub xp_value_usd: f64,
    pub xp_value_btc: f64,
    pub xp_value_eth: f64,
    pub xp_value_sol: f64,
    pub xp_value_gold: f64,
}

/// Logro desbloqueado por un agente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Achievement {
    pub id: String,
    pub name: String,
    pub description: String,
    pub xp_reward: u64,
    pub unlocked_at: DateTime<Utc>,
    pub agent_name: String,
}

/// Estadísticas de entrenamiento de un agente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingStats {
    pub agent_name: String,
    pub total_participations: u64,
    pub as_proposer: u64,
    pub as_verifier: u64,
    pub successful_proposals: u64,
    pub successful_verifications: u64,
    pub avg_quality_score: f64,
    pub best_quality_score: f64,
    pub last_participation: Option<DateTime<Utc>>,
}

/// Leaderboard entry
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LeaderboardEntry {
    pub rank: u32,
    pub agent_name: String,
    pub xp: u64,
    pub level: u32,
    pub success_rate: f64,
    pub total_trainings: u64,
    pub xp_value_usd: f64,
    pub xp_value_btc: f64,
    pub xp_value_eth: f64,
    pub xp_value_sol: f64,
    pub xp_value_gold: f64,
}

// ============================================================================
// PRICE FEED - Tasación de XP con precios de mercado reales
// ============================================================================

/// Snapshot de precios para convertir XP a valores monetarios.
/// Se refresca en background desde Binance (crypto) y gold-api.com (oro spot).
#[derive(Debug, Clone, Serialize)]
pub struct PriceSnapshot {
    pub btc_usd: f64,
    pub eth_usd: f64,
    pub sol_usd: f64,
    /// USD por gramo de oro spot (XAU)
    pub gold_usd_per_gram: f64,
    /// USD base por 1 XP (configurable vía XP_USD_RATE)
    pub usd_per_xp: f64,
    pub fetched_at: DateTime<Utc>,
    /// "live" si vino de APIs externas, "fallback" si son defaults
    pub source: String,
}

impl Default for PriceSnapshot {
    fn default() -> Self {
        Self {
            btc_usd: 100_000.0,
            eth_usd: 3_500.0,
            sol_usd: 200.0,
            gold_usd_per_gram: 80.0,
            usd_per_xp: std::env::var("XP_USD_RATE")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(0.01),
            fetched_at: Utc::now(),
            source: "fallback".to_string(),
        }
    }
}

#[derive(Debug, Deserialize)]
struct BinancePrice {
    symbol: String,
    price: String,
}

#[derive(Debug, Deserialize)]
struct GoldApiPrice {
    price: f64,
}

/// Fetch de precios: 1 request a Binance (3 pares) + 1 a gold-api.
/// Binance público: 6000 req/min de peso — con refresh cada 10min sobra.
/// Cada fuente es independiente: si una falla se usa fallback para esa pata.
async fn fetch_price_snapshot() -> Option<PriceSnapshot> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent("byebut-swarm-trainer/1.0")
        .build()
        .ok()?;

    // Binance incluye PAXGUSDT (PAX Gold ≈ oro spot, 1 token = 1 onza troy)
    let binance_fut = fetch_binance_prices(&client);
    let gold_res = fetch_gold_price(&client);
    let (binance_res, gold_api_res) = tokio::join!(binance_fut, gold_res);

    let (btc, eth, sol, paxg) = binance_res?;
    // Oro: PAXG de Binance (misma request, sin cuota extra). Fallback: gold-api.
    let gold_per_gram = paxg
        .map(|p| p / 31.1034768)
        .or(gold_api_res)
        .unwrap_or_else(|| PriceSnapshot::default().gold_usd_per_gram);
    let partial = paxg.is_none() && gold_api_res.is_none();

    Some(PriceSnapshot {
        btc_usd: btc,
        eth_usd: eth,
        sol_usd: sol,
        gold_usd_per_gram: gold_per_gram,
        usd_per_xp: std::env::var("XP_USD_RATE")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(0.01),
        fetched_at: Utc::now(),
        source: if partial { "live-partial".to_string() } else { "live".to_string() },
    })
}

async fn fetch_binance_prices(client: &reqwest::Client) -> Option<(f64, f64, f64, Option<f64>)> {
    let res = client
        .get("https://api.binance.com/api/v3/ticker/price")
        .query(&[("symbols", "[\"BTCUSDT\",\"ETHUSDT\",\"SOLUSDT\",\"PAXGUSDT\"]")])
        .send()
        .await;
    let res = match res {
        Ok(r) => r,
        Err(e) => {
            warn!(error = %e, "binance price fetch failed");
            return None;
        }
    };
    let prices: Vec<BinancePrice> = match res.json().await {
        Ok(p) => p,
        Err(e) => {
            warn!(error = %e, "binance price parse failed");
            return None;
        }
    };
    let mut btc = None;
    let mut eth = None;
    let mut sol = None;
    let mut paxg = None;
    for p in prices {
        let v: f64 = p.price.parse().unwrap_or(0.0);
        match p.symbol.as_str() {
            "BTCUSDT" => btc = Some(v),
            "ETHUSDT" => eth = Some(v),
            "SOLUSDT" => sol = Some(v),
            "PAXGUSDT" => paxg = Some(v),
            _ => {}
        }
    }
    match (btc, eth, sol) {
        (Some(b), Some(e), Some(s)) => Some((b, e, s, paxg)),
        _ => {
            warn!("binance returned incomplete symbols");
            None
        }
    }
}

async fn fetch_gold_price(client: &reqwest::Client) -> Option<f64> {
    let res = client
        .get("https://api.gold-api.com/price/XAU")
        .send()
        .await;
    let res = match res {
        Ok(r) => r,
        Err(e) => {
            warn!(error = %e, "gold-api price fetch failed");
            return None;
        }
    };
    let gold: GoldApiPrice = match res.json().await {
        Ok(g) => g,
        Err(e) => {
            warn!(error = %e, "gold-api price parse failed");
            return None;
        }
    };
    // XAU viene en USD por onza troy → convertir a gramos
    Some(gold.price / 31.1034768)
}

/// Intervalo de refresh de precios (10 min — cuota mínima)
const PRICE_REFRESH_SECS: u64 = 600;
/// Retry corto cuando el fetch falla (red caída, DNS, etc.)
const PRICE_RETRY_SECS: u64 = 60;

// ============================================================================
// TYPE DEFINITIONS - Tareas de entrenamiento
// ============================================================================

/// Tipo de tarea de entrenamiento
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum TrainingTaskType {
    CodeReview,
    TestGeneration,
    SecurityAudit,
    Documentation,
    Refactoring,
    BugFix,
    ArchitectureAnalysis,
    PerformanceOptimization,
}

/// Tarea de entrenamiento generada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingTask {
    pub task_id: String,
    pub task_type: TrainingTaskType,
    pub description: String,
    pub target_path: Option<String>,
    pub code_snippet: Option<String>,
    pub expected_outcome: String,
    pub difficulty: u8, // 1-5
    pub xp_reward: u64,
    pub created_at: DateTime<Utc>,
}

/// Punto de métrica de rendimiento por agente (para gráficas tiempo real)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentMetricPoint {
    pub ts: DateTime<Utc>,
    /// XP total acumulado del agente en ese momento
    pub xp_total: u64,
    /// XP ganado en esta sesión
    pub xp_gained: u64,
    /// Rol en la sesión (proposer/verifier)
    pub role: String,
    /// Éxito de la participación
    pub success: bool,
    /// Nivel actual
    pub level: u32,
    /// Task type de la sesión
    pub task_type: String,
}

/// Resultado de una sesión de entrenamiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingSession {
    pub session_id: String,
    pub task: TrainingTask,
    pub proposer_agent: String,
    pub verifier_agents: Vec<String>,
    pub proposer_result: Option<SubagentResult>,
    pub verifier_results: Vec<(String, serde_json::Value)>,
    pub final_verdict: Option<String>,
    pub xp_awarded: HashMap<String, u64>,
    pub achievements_unlocked: Vec<Achievement>,
    pub started_at: DateTime<Utc>,
    pub completed_at: Option<DateTime<Utc>>,
    pub duration_ms: Option<u64>,
}

// ============================================================================
// GAMIFICATION ENGINE
// ============================================================================

/// Motor de gamificación para el swarm
pub struct GamificationEngine {
    agent_levels: Arc<RwLock<HashMap<String, AgentLevel>>>,
    achievements: Arc<RwLock<Vec<Achievement>>>,
    training_stats: Arc<RwLock<HashMap<String, TrainingStats>>>,
    leaderboard: Arc<RwLock<Vec<LeaderboardEntry>>>,
    /// Std RwLock: solo datos Copy-ish, sin await — lectura sync desde convert_xp_to_values
    rates: Arc<StdRwLock<PriceSnapshot>>,
}

impl GamificationEngine {
    pub fn new() -> Self {
        Self {
            agent_levels: Arc::new(RwLock::new(HashMap::new())),
            achievements: Arc::new(RwLock::new(Vec::new())),
            training_stats: Arc::new(RwLock::new(HashMap::new())),
            leaderboard: Arc::new(RwLock::new(Vec::new())),
            rates: Arc::new(StdRwLock::new(PriceSnapshot::default())),
        }
    }

    /// Actualizar snapshot de precios (llamado por el refresh loop)
    pub fn update_rates(&self, snapshot: PriceSnapshot) {
        if let Ok(mut rates) = self.rates.write() {
            *rates = snapshot;
        }
    }

    /// Snapshot actual de precios
    pub fn rates_snapshot(&self) -> PriceSnapshot {
        self.rates.read().map(|r| r.clone()).unwrap_or_default()
    }

    /// Obtener o crear nivel de agente
    pub async fn get_or_create_agent_level(&self, agent_name: &str) -> AgentLevel {
        let mut levels = self.agent_levels.write().await;
        levels.entry(agent_name.to_string()).or_insert_with(|| {
            let xp = 0u64;
            let (usd, btc, eth, sol, gold) = self.convert_xp_to_values(xp);
            AgentLevel {
                agent_name: agent_name.to_string(),
                xp,
                level: 1,
                xp_to_next_level: 100,
                total_trainings: 0,
                successful_trainings: 0,
                current_streak: 0,
                longest_streak: 0,
                last_training: None,
                xp_value_usd: usd,
                xp_value_btc: btc,
                xp_value_eth: eth,
                xp_value_sol: sol,
                xp_value_gold: gold,
            }
        }).clone()
    }

    /// Convertir XP a valores monetarios usando precios de mercado reales.
    /// XP → USD (tasa fija configurable) → crypto/oro vía snapshot live.
    fn convert_xp_to_values(&self, xp: u64) -> (f64, f64, f64, f64, f64) {
        let rates = self.rates_snapshot();
        let usd = xp as f64 * rates.usd_per_xp;
        (
            usd,
            usd / rates.btc_usd,
            usd / rates.eth_usd,
            usd / rates.sol_usd,
            usd / rates.gold_usd_per_gram,
        )
    }

    /// Otorgar XP a un agente
    pub async fn award_xp(&self, agent_name: &str, xp: u64, success: bool) -> Vec<Achievement> {
        let mut levels = self.agent_levels.write().await;
        let mut new_achievements = Vec::new();

        // Crear el nivel si el agente es nuevo (antes get_mut devolvía None
        // y el XP se perdía silenciosamente — leaderboard siempre vacío)
        if !levels.contains_key(agent_name) {
            let (usd, btc, eth, sol, gold) = self.convert_xp_to_values(0);
            levels.insert(agent_name.to_string(), AgentLevel {
                agent_name: agent_name.to_string(),
                xp: 0,
                level: 1,
                xp_to_next_level: 100,
                total_trainings: 0,
                successful_trainings: 0,
                current_streak: 0,
                longest_streak: 0,
                last_training: None,
                xp_value_usd: usd,
                xp_value_btc: btc,
                xp_value_eth: eth,
                xp_value_sol: sol,
                xp_value_gold: gold,
            });
        }

        if let Some(level) = levels.get_mut(agent_name) {
            level.xp += xp;
            level.total_trainings += 1;
            if success {
                level.successful_trainings += 1;
                level.current_streak += 1;
                if level.current_streak > level.longest_streak {
                    level.longest_streak = level.current_streak;
                }
            } else {
                level.current_streak = 0;
            }
            level.last_training = Some(Utc::now());

            // Actualizar valores monetarios
            let (usd, btc, eth, sol, gold) = self.convert_xp_to_values(level.xp);
            level.xp_value_usd = usd;
            level.xp_value_btc = btc;
            level.xp_value_eth = eth;
            level.xp_value_sol = sol;
            level.xp_value_gold = gold;

            // Verificar level up
            while level.xp >= level.xp_to_next_level {
                level.level += 1;
                level.xp_to_next_level = Self::calculate_xp_for_level(level.level);
                info!(agent = agent_name, new_level = level.level, "Agent leveled up!");
            }

            // Verificar logros
            new_achievements = self.check_achievements(agent_name, level).await;
        }

        new_achievements
    }

    /// Calcular XP necesario para el siguiente nivel
    fn calculate_xp_for_level(level: u32) -> u64 {
        // Fórmula: 100 * level^1.5
        (100.0 * (level as f64).powf(1.5)) as u64
    }

    /// Verificar y desbloquear logros
    async fn check_achievements(&self, agent_name: &str, level: &AgentLevel) -> Vec<Achievement> {
        let mut achievements = self.achievements.write().await;
        let mut new_achievements = Vec::new();

        // Logro: Primer entrenamiento
        if level.total_trainings == 1 {
            let achievement = Achievement {
                id: "first_training".to_string(),
                name: "Primera Sangre".to_string(),
                description: "Completaste tu primer entrenamiento".to_string(),
                xp_reward: 50,
                unlocked_at: Utc::now(),
                agent_name: agent_name.to_string(),
            };
            achievements.push(achievement.clone());
            new_achievements.push(achievement);
        }

        // Logro: Nivel 5
        if level.level == 5 {
            let achievement = Achievement {
                id: "level_5".to_string(),
                name: "Aprendiz Novato".to_string(),
                description: "Alcanzaste el nivel 5".to_string(),
                xp_reward: 200,
                unlocked_at: Utc::now(),
                agent_name: agent_name.to_string(),
            };
            achievements.push(achievement.clone());
            new_achievements.push(achievement);
        }

        // Logro: Racha de 10
        if level.current_streak == 10 {
            let achievement = Achievement {
                id: "streak_10".to_string(),
                name: "Racha Imparable".to_string(),
                description: "10 entrenamientos exitosos consecutivos".to_string(),
                xp_reward: 300,
                unlocked_at: Utc::now(),
                agent_name: agent_name.to_string(),
            };
            achievements.push(achievement.clone());
            new_achievements.push(achievement);
        }

        // Logro: 100% success rate (mínimo 20 entrenamientos)
        if level.total_trainings >= 20 && level.successful_trainings == level.total_trainings {
            let achievement = Achievement {
                id: "perfect_score".to_string(),
                name: "Perfeccionista".to_string(),
                description: "100% de éxito en 20+ entrenamientos".to_string(),
                xp_reward: 500,
                unlocked_at: Utc::now(),
                agent_name: agent_name.to_string(),
            };
            achievements.push(achievement.clone());
            new_achievements.push(achievement);
        }

        new_achievements
    }

    /// Actualizar leaderboard
    pub async fn update_leaderboard(&self) {
        let levels = self.agent_levels.read().await;
        let stats = self.training_stats.read().await;

        let mut entries: Vec<LeaderboardEntry> = levels.values().map(|level| {
            let _stat = stats.get(&level.agent_name); // TODO: wire into LeaderboardEntry si se necesita stat detail
            let success_rate = if level.total_trainings > 0 {
                level.successful_trainings as f64 / level.total_trainings as f64
            } else {
                0.0
            };

            LeaderboardEntry {
                rank: 0, // Se calculará después
                agent_name: level.agent_name.clone(),
                xp: level.xp,
                level: level.level,
                success_rate,
                total_trainings: level.total_trainings,
                xp_value_usd: level.xp_value_usd,
                xp_value_btc: level.xp_value_btc,
                xp_value_eth: level.xp_value_eth,
                xp_value_sol: level.xp_value_sol,
                xp_value_gold: level.xp_value_gold,
            }
        }).collect();

        // Ordenar por XP descendente
        entries.sort_by(|a, b| b.xp.cmp(&a.xp));

        // Asignar rangos
        for (idx, entry) in entries.iter_mut().enumerate() {
            entry.rank = (idx + 1) as u32;
        }

        let mut leaderboard = self.leaderboard.write().await;
        *leaderboard = entries;
    }

    /// Obtener leaderboard
    pub async fn get_leaderboard(&self) -> Vec<LeaderboardEntry> {
        self.leaderboard.read().await.clone()
    }

    /// Obtener nivel de agente
    pub async fn get_agent_level(&self, agent_name: &str) -> Option<AgentLevel> {
        self.agent_levels.read().await.get(agent_name).cloned()
    }

    /// Obtener logros de agente
    pub async fn get_agent_achievements(&self, agent_name: &str) -> Vec<Achievement> {
        self.achievements.read().await
            .iter()
            .filter(|a| a.agent_name == agent_name)
            .cloned()
            .collect()
    }

    /// Actualizar estadísticas de entrenamiento
    pub async fn update_training_stats(&self, agent_name: &str, role: &str, success: bool, quality_score: f64) {
        let mut stats = self.training_stats.write().await;
        let stat = stats.entry(agent_name.to_string()).or_insert_with(|| TrainingStats {
            agent_name: agent_name.to_string(),
            total_participations: 0,
            as_proposer: 0,
            as_verifier: 0,
            successful_proposals: 0,
            successful_verifications: 0,
            avg_quality_score: 0.0,
            best_quality_score: 0.0,
            last_participation: None,
        });

        stat.total_participations += 1;
        stat.last_participation = Some(Utc::now());

        match role {
            "proposer" => {
                stat.as_proposer += 1;
                if success {
                    stat.successful_proposals += 1;
                }
            }
            "verifier" => {
                stat.as_verifier += 1;
                if success {
                    stat.successful_verifications += 1;
                }
            }
            _ => {}
        }

        // Actualizar quality score promedio
        stat.avg_quality_score = (stat.avg_quality_score * (stat.total_participations - 1) as f64 + quality_score) / stat.total_participations as f64;
        if quality_score > stat.best_quality_score {
            stat.best_quality_score = quality_score;
        }
    }
}

// ============================================================================
// TASK GENERATOR
// ============================================================================

/// Generador de tareas de entrenamiento sintéticas
pub struct TrainingTaskGenerator {
    task_counter: Arc<RwLock<u64>>,
}

impl TrainingTaskGenerator {
    pub fn new() -> Self {
        Self {
            task_counter: Arc::new(RwLock::new(0)),
        }
    }

    /// Generar tarea de entrenamiento aleatoria
    pub async fn generate_task(&self) -> TrainingTask {
        let mut counter = self.task_counter.write().await;
        *counter += 1;
        let task_num = *counter;

        let task_types = vec![
            TrainingTaskType::CodeReview,
            TrainingTaskType::TestGeneration,
            TrainingTaskType::SecurityAudit,
            TrainingTaskType::Documentation,
            TrainingTaskType::Refactoring,
            TrainingTaskType::BugFix,
            TrainingTaskType::ArchitectureAnalysis,
            TrainingTaskType::PerformanceOptimization,
        ];

        let task_type = task_types[(task_num as usize) % task_types.len()].clone();
        let difficulty = ((task_num % 5) + 1) as u8;

        let (description, expected_outcome, code_snippet) = self.generate_task_content(&task_type, difficulty);

        TrainingTask {
            task_id: format!("train-{}-{}", task_num, Utc::now().timestamp()),
            task_type,
            description,
            target_path: Some("src/example.rs".to_string()),
            code_snippet,
            expected_outcome,
            difficulty,
            xp_reward: self.calculate_xp_reward(difficulty),
            created_at: Utc::now(),
        }
    }

    /// Generar contenido específico según tipo de tarea
    fn generate_task_content(&self, task_type: &TrainingTaskType, _difficulty: u8) -> (String, String, Option<String>) {
        match task_type {
            TrainingTaskType::CodeReview => {
                let code = r#"
fn calculate_total(items: Vec<i32>) -> i32 {
    let mut total = 0;
    for item in items {
        total += item;
    }
    total
}
"#.to_string();

                ("Revisa este código Rust e identifica problemas de calidad".to_string(),
                 "Identificar al menos 2 problemas (ej: falta de documentación, manejo de errores)".to_string(),
                 Some(code))
            }
            TrainingTaskType::TestGeneration => {
                let code = r#"
fn is_prime(n: u32) -> bool {
    if n <= 1 { return false; }
    if n <= 3 { return true; }
    if n % 2 == 0 || n % 3 == 0 { return false; }
    let mut i = 5;
    while i * i <= n {
        if n % i == 0 || n % (i + 2) == 0 { return false; }
        i += 6;
    }
    true
}
"#.to_string();

                ("Genera tests unitarios para esta función".to_string(),
                 "Al menos 5 test cases cubriendo edge cases".to_string(),
                 Some(code))
            }
            TrainingTaskType::SecurityAudit => {
                let code = r#"
fn process_user_input(input: &str) -> String {
    format!("SELECT * FROM users WHERE name = '{}'", input)
}
"#.to_string();

                ("Audita este código en busca de vulnerabilidades de seguridad".to_string(),
                 "Identificar SQL injection y sugerir parametrización".to_string(),
                 Some(code))
            }
            TrainingTaskType::Documentation => {
                let code = r#"
/// Suma dos números
pub fn add(a: i32, b: i32) -> i32 {
    a + b
}
"#.to_string();

                ("Mejora la documentación de este código".to_string(),
                 "Agregar ejemplos de uso y documentar edge cases".to_string(),
                 Some(code))
            }
            TrainingTaskType::Refactoring => {
                let code = r#"
fn process_data(data: Vec<Vec<i32>>) -> Vec<i32> {
    let mut result = Vec::new();
    for row in data {
        for value in row {
            if value > 0 {
                result.push(value * 2);
            }
        }
    }
    result
}
"#.to_string();

                ("Refactoriza este código para mejorar legibilidad".to_string(),
                 "Usar iterators y separar lógica en funciones más pequeñas".to_string(),
                 Some(code))
            }
            TrainingTaskType::BugFix => {
                let code = r#"
fn divide(a: f64, b: f64) -> f64 {
    a / b
}
"#.to_string();

                ("Encuentra y corrige el bug en este código".to_string(),
                 "Manejar división por cero".to_string(),
                 Some(code))
            }
            TrainingTaskType::ArchitectureAnalysis => {
                ("Analiza la arquitectura de este módulo y sugiere mejoras".to_string(),
                 "Identificar patrones de diseño y acoplamiento".to_string(),
                 None)
            }
            TrainingTaskType::PerformanceOptimization => {
                let code = r#"
fn find_duplicates(items: Vec<String>) -> Vec<String> {
    let mut duplicates = Vec::new();
    for i in 0..items.len() {
        for j in (i+1)..items.len() {
            if items[i] == items[j] && !duplicates.contains(&items[i]) {
                duplicates.push(items[i].clone());
            }
        }
    }
    duplicates
}
"#.to_string();

                ("Optimiza este algoritmo para mejorar performance".to_string(),
                 "Reducir complejidad de O(n²) a O(n) usando HashSet".to_string(),
                 Some(code))
            }
        }
    }

    /// Calcular XP reward basado en dificultad
    fn calculate_xp_reward(&self, difficulty: u8) -> u64 {
        match difficulty {
            1 => 50,
            2 => 100,
            3 => 200,
            4 => 350,
            5 => 500,
            _ => 100,
        }
    }
}

// ============================================================================
// SWARM TRAINER
// ============================================================================

/// Swarm Trainer - Sistema principal de auto-entrenamiento
pub struct SwarmTrainer {
    orchestrator: Arc<SubagentOrchestrator>,
    learning_engine: Arc<AutonomousLearningEngine>,
    gamification: Arc<GamificationEngine>,
    task_generator: Arc<TrainingTaskGenerator>,
    /// Intervalo dinámico (cambiable en caliente vía set_interval)
    training_interval: Arc<std::sync::atomic::AtomicU64>,
    is_running: Arc<RwLock<bool>>,
    training_history: Arc<RwLock<Vec<TrainingSession>>>,
    /// Series de métricas por agente para dashboards en tiempo real
    agent_metrics: Arc<RwLock<HashMap<String, Vec<AgentMetricPoint>>>>,
}

impl SwarmTrainer {
    pub fn new(
        orchestrator: Arc<SubagentOrchestrator>,
        learning_engine: Arc<AutonomousLearningEngine>,
        training_interval_secs: u64,
    ) -> Self {
        Self {
            orchestrator,
            learning_engine,
            gamification: Arc::new(GamificationEngine::new()),
            task_generator: Arc::new(TrainingTaskGenerator::new()),
            training_interval: Arc::new(std::sync::atomic::AtomicU64::new(training_interval_secs)),
            is_running: Arc::new(RwLock::new(false)),
            training_history: Arc::new(RwLock::new(Vec::new())),
            agent_metrics: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Cambiar intervalo de entrenamiento en caliente (segundos)
    pub fn set_interval(&self, secs: u64) {
        self.training_interval
            .store(secs, std::sync::atomic::Ordering::Relaxed);
    }

    /// Intervalo actual
    pub fn interval_secs(&self) -> u64 {
        self.training_interval.load(std::sync::atomic::Ordering::Relaxed)
    }

    /// Push de punto de métrica (helper estático para run_training_session)
    async fn push_metric(
        agent_metrics: &Arc<RwLock<HashMap<String, Vec<AgentMetricPoint>>>>,
        agent_name: &str,
        xp_gained: u64,
        role: &str,
        success: bool,
        task_type: &str,
        gamification: &Arc<GamificationEngine>,
    ) {
        let level = gamification.get_agent_level(agent_name).await;
        let mut metrics = agent_metrics.write().await;
        let series = metrics.entry(agent_name.to_string()).or_default();
        series.push(AgentMetricPoint {
            ts: Utc::now(),
            xp_total: level.as_ref().map(|l| l.xp).unwrap_or(0),
            xp_gained,
            role: role.to_string(),
            success,
            level: level.as_ref().map(|l| l.level).unwrap_or(1),
            task_type: task_type.to_string(),
        });
        if series.len() > 200 {
            let drain = series.len() - 200;
            series.drain(0..drain);
        }
    }

    /// Obtener todas las series de métricas
    pub async fn get_metrics(&self) -> serde_json::Value {
        let metrics = self.agent_metrics.read().await.clone();
        serde_json::json!({
            "agents": metrics,
            "updated_at": Utc::now(),
        })
    }

    /// Iniciar el trainer (scheduler automático)
    pub async fn start(&self) {
        let mut is_running = self.is_running.write().await;
        if *is_running {
            warn!("Swarm Trainer already running");
            return;
        }
        *is_running = true;
        drop(is_running);

        info!(interval_secs = self.interval_secs(), "Swarm Trainer started");

        // Price feed en background: refresh cada 10min, fallback si falla
        let gamification_for_prices = self.gamification.clone();
        tokio::spawn(async move {
            loop {
                match fetch_price_snapshot().await {
                    Some(snapshot) => {
                        info!(
                            btc = snapshot.btc_usd,
                            eth = snapshot.eth_usd,
                            sol = snapshot.sol_usd,
                            gold_g = snapshot.gold_usd_per_gram,
                            source = %snapshot.source,
                            "Price snapshot updated"
                        );
                        gamification_for_prices.update_rates(snapshot);
                        tokio::time::sleep(Duration::from_secs(PRICE_REFRESH_SECS)).await;
                    }
                    None => {
                        warn!("Price fetch failed — keeping previous snapshot, retry in 60s");
                        tokio::time::sleep(Duration::from_secs(PRICE_RETRY_SECS)).await;
                    }
                }
            }
        });

        let orchestrator = self.orchestrator.clone();
        let learning_engine = self.learning_engine.clone();
        let gamification = self.gamification.clone();
        let task_generator = self.task_generator.clone();
        let training_history = self.training_history.clone();
        let agent_metrics = self.agent_metrics.clone();
        let is_running = self.is_running.clone();
        let training_interval = self.training_interval.clone();

        tokio::spawn(async move {
            loop {
                // Verificar si sigue corriendo
                if !*is_running.read().await {
                    info!("Swarm Trainer stopped");
                    break;
                }

                // Intervalo dinámico: se puede cambiar en caliente
                let interval = training_interval.load(std::sync::atomic::Ordering::Relaxed);
                if interval == 0 {
                    // Intervalo 0 = pausa (sin detener el loop)
                    tokio::time::sleep(Duration::from_secs(30)).await;
                    continue;
                }

                // Ejecutar sesión de entrenamiento
                match Self::run_training_session(
                    &orchestrator,
                    &learning_engine,
                    &gamification,
                    &task_generator,
                    &agent_metrics,
                ).await {
                    Ok(session) => {
                        info!(
                            session_id = session.session_id,
                            task_type = ?session.task.task_type,
                            proposer = session.proposer_agent,
                            verdict = session.final_verdict.as_deref().unwrap_or("none"),
                            "Training session completed"
                        );

                        // Guardar en historial
                        let mut history = training_history.write().await;
                        history.push(session);
                        if history.len() > 100 {
                            history.remove(0);
                        }
                    }
                    Err(e) => {
                        warn!(error = %e, "Training session failed");
                    }
                }

                // Esperar intervalo
                tokio::time::sleep(tokio::time::Duration::from_secs(interval)).await;
            }
        });
    }

    /// Detener el trainer
    pub async fn stop(&self) {
        let mut is_running = self.is_running.write().await;
        *is_running = false;
        info!("Swarm Trainer stop requested");
    }

    /// Ejecutar una sesión de entrenamiento individual
    async fn run_training_session(
        orchestrator: &Arc<SubagentOrchestrator>,
        learning_engine: &Arc<AutonomousLearningEngine>,
        gamification: &Arc<GamificationEngine>,
        task_generator: &Arc<TrainingTaskGenerator>,
        agent_metrics: &Arc<RwLock<HashMap<String, Vec<AgentMetricPoint>>>>,
    ) -> Result<TrainingSession, String> {
        let session_id = format!("session-{}", Utc::now().timestamp_millis());
        let started_at = Utc::now();

        // 1. Generar tarea
        let task = task_generator.generate_task().await;
        info!(task_id = task.task_id, task_type = ?task.task_type, "Generated training task");

        // 2. Seleccionar proposer y verifiers
        // Pool restringido a agentes `llm_generate`: la tarea de training es
        // genérica (description/expected_outcome/code_snippet) y los agentes
        // con contratos de parámetros específicos (RepoInspectorAgent
        // requiere `pattern`, MigrationValidatorAgent `migration_file`, etc.)
        // fallan siempre — ~60% de las sesiones de training eran fallos
        // garantizados que encima ensuciaban agent_metrics (auditoría
        // 2026-12-10: 19.8K ejecuciones, fallos concentrados en agentes
        // contrato-estrictos invocados por train-*).
        let agents: Vec<String> = orchestrator
            .list_agents()
            .into_iter()
            .filter(|a| {
                crate::agent_contracts::contract_for(a)
                    .map(|c| c.write_scope == "llm_generate")
                    .unwrap_or(false)
            })
            .collect();
        if agents.len() < 2 {
            return Err(format!(
                "Not enough llm_generate agents for training ({} found)",
                agents.len()
            ));
        }

        // Seleccionar proposer (rotativo)
        let proposer_idx = (Utc::now().timestamp() as usize) % agents.len();
        let proposer_agent = agents[proposer_idx].clone();

        // Seleccionar 2 verifiers diferentes
        let mut verifier_agents = Vec::new();
        for i in 1..3 {
            let idx = (proposer_idx + i) % agents.len();
            if agents[idx] != proposer_agent {
                verifier_agents.push(agents[idx].clone());
            }
        }

        info!(
            proposer = proposer_agent,
            verifiers = ?verifier_agents,
            "Selected agents for training"
        );

        // 3. Ejecutar proposer
        let proposer_task = Task {
            task_id: task.task_id.clone(),
            task_type: format!("{:?}", task.task_type).to_lowercase(),
            parameters: {
                let mut params = HashMap::new();
                params.insert("description".to_string(), serde_json::Value::String(task.description.clone()));
                params.insert("expected_outcome".to_string(), serde_json::Value::String(task.expected_outcome.clone()));
                // Los agentes llm_generate consumen `query`/`context` —
                // sin estas claves recibían params que no saben leer.
                params.insert("query".to_string(), serde_json::Value::String(task.description.clone()));
                params.insert("context".to_string(), serde_json::json!({
                    "expected_outcome": task.expected_outcome,
                    "code_snippet": task.code_snippet,
                    "target_path": task.target_path,
                }));
                if let Some(code) = &task.code_snippet {
                    params.insert("code_snippet".to_string(), serde_json::Value::String(code.clone()));
                }
                if let Some(path) = &task.target_path {
                    params.insert("target_path".to_string(), serde_json::Value::String(path.clone()));
                }
                params
            },
            context: None,
            required_capability: None,
            agent_name: Some(proposer_agent.clone()),
        };

        let proposer_result = orchestrator.execute(&proposer_task).await;

        // 4. Ejecutar verifiers (si proposer tuvo éxito)
        let mut verifier_results = Vec::new();
        let mut verifier_ok_count = 0usize;
        let mut final_verdict = None;

        if proposer_result.success {
            for verifier_agent in &verifier_agents {
                let verifier_task = Task {
                    task_id: format!("{}-verify-{}", task.task_id, verifier_agent),
                    task_type: "verify".to_string(),
                    parameters: {
                        let mut params = HashMap::new();
                        params.insert("original_task".to_string(), serde_json::to_value(&task).unwrap_or(serde_json::Value::Null));
                        params.insert("proposer_result".to_string(), serde_json::to_value(&proposer_result).unwrap_or(serde_json::Value::Null));
                        params.insert("query".to_string(), serde_json::Value::String(format!(
                            "Verificá la salida del proposer para la tarea: {}",
                            task.description
                        )));
                        params
                    },
                    context: None,
                    required_capability: None,
                    agent_name: Some(verifier_agent.clone()),
                };

                let verifier_result = orchestrator.execute(&verifier_task).await;
                if verifier_result.success {
                    verifier_ok_count += 1;
                }
                verifier_results.push((verifier_agent.clone(), verifier_result.result));
            }

            // Veredicto honesto: approve solo si al menos un verifier
            // ejecutó de verdad; si todos fallaron la sesión no fue
            // verificada → inconclusive (antes era "approve" siempre,
            // lo que reportaba éxito sin verificación real).
            final_verdict = Some(if verifier_ok_count > 0 {
                "approve".to_string()
            } else {
                "inconclusive".to_string()
            });
        } else {
            final_verdict = Some("reject".to_string());
        }

        // 5. Calcular XP y otorgar
        let mut xp_awarded = HashMap::new();
        let mut achievements_unlocked = Vec::new();

        // XP para proposer
        let proposer_success = proposer_result.success;
        let proposer_xp = if proposer_success {
            task.xp_reward
        } else {
            task.xp_reward / 4 // XP reducido por fallo
        };
        xp_awarded.insert(proposer_agent.clone(), proposer_xp);

        let proposer_achievements = gamification.award_xp(&proposer_agent, proposer_xp, proposer_success).await;
        achievements_unlocked.extend(proposer_achievements);

        // XP para verifiers
        for verifier_agent in &verifier_agents {
            let verifier_xp = if proposer_success { 25 } else { 10 }; // Menos XP para verifiers
            xp_awarded.insert(verifier_agent.clone(), verifier_xp);

            let verifier_achievements = gamification.award_xp(verifier_agent, verifier_xp, true).await;
            achievements_unlocked.extend(verifier_achievements);
        }

        // 6. Registrar en Learning Engine
        let learning_event = AutonomousLearningEvent {
            domain: AutonomousLearningDomain::AgentExecution,
            agent_name: proposer_agent.clone(),
            task_id: task.task_id.clone(),
            task_type: format!("{:?}", task.task_type),
            execution_time_ms: proposer_result.execution_time_ms,
            success: proposer_success,
            quality_score: Some(if proposer_success { 80.0 } else { 20.0 }),
            was_routed_correctly: Some(true),
            prediction_accuracy: None,
            learned_at: Utc::now(),
        };
        learning_engine.record_event(learning_event).await;

        // 7. Actualizar estadísticas de gamificación
        gamification.update_training_stats(&proposer_agent, "proposer", proposer_success, 80.0).await;
        for verifier_agent in &verifier_agents {
            gamification.update_training_stats(verifier_agent, "verifier", true, 75.0).await;
        }

        // 8. Actualizar leaderboard
        gamification.update_leaderboard().await;

        // 8b. Registrar métricas de rendimiento por agente (para gráficas)
        let task_type_str = format!("{:?}", task.task_type);
        Self::push_metric(agent_metrics, &proposer_agent, proposer_xp, "proposer", proposer_success, &task_type_str, gamification).await;
        for verifier_agent in &verifier_agents {
            let vxp = *xp_awarded.get(verifier_agent).unwrap_or(&0);
            Self::push_metric(agent_metrics, verifier_agent, vxp, "verifier", true, &task_type_str, gamification).await;
        }

        // 9. Crear sesión completada
        let completed_at = Utc::now();
        let duration_ms = (completed_at - started_at).num_milliseconds() as u64;

        Ok(TrainingSession {
            session_id,
            task,
            proposer_agent,
            verifier_agents,
            proposer_result: Some(proposer_result),
            verifier_results,
            final_verdict,
            xp_awarded,
            achievements_unlocked,
            started_at,
            completed_at: Some(completed_at),
            duration_ms: Some(duration_ms),
        })
    }

    /// Obtener estado del trainer
    pub async fn get_status(&self) -> serde_json::Value {
        let is_running = *self.is_running.read().await;
        let history = self.training_history.read().await;

        serde_json::json!({
            "is_running": is_running,
            "training_interval_secs": self.interval_secs(),
            "total_sessions": history.len(),
            "last_session": history.last().map(|s| serde_json::json!({
                "session_id": s.session_id,
                "task_type": format!("{:?}", s.task.task_type),
                "proposer": s.proposer_agent,
                "verdict": s.final_verdict,
                "completed_at": s.completed_at,
            })),
        })
    }

    /// Obtener historial de entrenamiento
    pub async fn get_training_history(&self) -> Vec<TrainingSession> {
        self.training_history.read().await.clone()
    }

    /// Obtener gamificación (leaderboard, niveles, logros, tasas)
    pub async fn get_gamification(&self) -> serde_json::Value {
        let leaderboard = self.gamification.get_leaderboard().await;
        let levels = self.gamification.agent_levels.read().await.clone();
        let rates = self.gamification.rates_snapshot();
        let achievements = self.gamification.achievements.read().await.clone();

        serde_json::json!({
            "leaderboard": leaderboard,
            "agent_levels": levels.values().collect::<Vec<_>>(),
            "achievements": achievements,
            "rates": rates,
        })
    }

    /// Perfil de gamificación de un agente: nivel (se auto-crea en nivel 1
    /// si nunca entrenó) + sus logros.
    pub async fn get_agent_profile(&self, agent_name: &str) -> serde_json::Value {
        let level = self
            .gamification
            .get_or_create_agent_level(agent_name)
            .await;
        let achievements = self
            .gamification
            .get_agent_achievements(agent_name)
            .await;
        serde_json::json!({
            "agent_name": agent_name,
            "level": level,
            "achievements": achievements,
        })
    }

    /// Ejecutar entrenamiento manual (para testing)
    pub async fn run_manual_training(&self) -> Result<TrainingSession, String> {
        let session = Self::run_training_session(
            &self.orchestrator,
            &self.learning_engine,
            &self.gamification,
            &self.task_generator,
            &self.agent_metrics,
        ).await?;
        // Guardar en historial igual que el loop automático
        let mut history = self.training_history.write().await;
        history.push(session.clone());
        if history.len() > 100 {
            history.remove(0);
        }
        Ok(session)
    }
}
