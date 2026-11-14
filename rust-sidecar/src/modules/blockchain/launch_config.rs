//! Launch Configuration - Configuración de Producción para Mainnet
//!
//! Implementa la configuración completa de producción para el nodo de ByeBut Chain L1:
//! - **P2P bootstrap nodes**: Nodos de bootstrap para mainnet
//! - **RPC endpoints públicos**: Endpoints RPC accesibles públicamente
//! - **Network parameters**: Parámetros de red (block time, gas limits, etc.)
//! - **API keys y secrets**: Placeholders para configuración segura
//! - **Monitoring configuration**: Configuración de monitoreo y métricas
//!
//! ## Configuración de Red
//!
//! - Block time: 100ms objetivo
//! - Gas limit: 10,000,000 por bloque
//! - Max block size: 2MB
//! - Epoch duration: 100 bloques
//!
//! ## Bootstrap Nodes
//!
//! - 5 nodos de bootstrap distribuidos geográficamente
//! - Multiaddr format: /ip4/<ip>/tcp/<port>/p2p/<peer_id>
//!
//! ## RPC Endpoints
//!
//! - Port: 8545 (compatible con Ethereum)
//! - Rate limit: 100 requests/second por IP
//! - CORS: Restrictivo para seguridad

use serde::{Deserialize, Serialize};

// ============================================================================
// CONFIGURACIÓN DE RED
// ============================================================================

/// Block time objetivo en milisegundos
pub const MAINNET_BLOCK_TIME_MS: u64 = 100;

/// Gas limit por bloque
pub const MAINNET_GAS_LIMIT: u64 = 10_000_000;

/// Máximo tamaño de bloque en bytes
pub const MAINNET_MAX_BLOCK_SIZE: usize = 2 * 1024 * 1024; // 2MB

/// Duración de un epoch en bloques
pub const MAINNET_EPOCH_DURATION: u64 = 100;

/// Número máximo de peers conectados
pub const MAINNET_MAX_PEERS: usize = 50;

/// Timeout de bloque en milisegundos
pub const MAINNET_BLOCK_TIMEOUT_MS: u64 = 500;

// ============================================================================
// CONFIGURACIÓN DE RPC
// ============================================================================

/// Puerto RPC (compatible con Ethereum)
pub const MAINNET_RPC_PORT: u16 = 8545;

/// Puerto P2P
pub const MAINNET_P2P_PORT: u16 = 30303;

/// Rate limit por IP (requests/second)
pub const MAINNET_RPC_RATE_LIMIT: u32 = 100;

/// Timeout de conexión RPC en segundos
pub const MAINNET_RPC_TIMEOUT_SECS: u64 = 30;

// ============================================================================
// CONFIGURACIÓN DE MONITOREO
// ============================================================================

/// Intervalo de métricas en segundos
pub const METRICS_INTERVAL_SECS: u64 = 10;

/// Retención de métricas en horas
pub const METRICS_RETENTION_HOURS: u64 = 24;

/// Alerta de latencia crítica en milisegundos
pub const CRITICAL_LATENCY_MS: u64 = 500;

/// Alerta de uptime mínimo en porcentaje
pub const MINIMUM_UPTIME_PERCENTAGE: f64 = 99.9;

// ============================================================================
// CONFIGURACIÓN DE LAUNCH
// ============================================================================

/// Configuración completa de launch para mainnet
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LaunchConfig {
    /// Configuración de red
    pub network: NetworkConfig,
    /// Configuración de P2P
    pub p2p: P2PConfig,
    /// Configuración de RPC
    pub rpc: RpcConfig,
    /// Configuración de consenso
    pub consensus: ConsensusConfig,
    /// Configuración de monitoreo
    pub monitoring: MonitoringConfig,
    /// Configuración de seguridad
    pub security: SecurityConfig,
    /// Configuración de bridges
    pub bridges: BridgesConfig,
}

/// Configuración de red
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetworkConfig {
    /// Chain ID
    pub chain_id: u32,
    /// Block time objetivo en ms
    pub block_time_ms: u64,
    /// Gas limit por bloque
    pub gas_limit: u64,
    /// Máximo tamaño de bloque
    pub max_block_size: usize,
    /// Duración de epoch en bloques
    pub epoch_duration: u64,
    /// Timeout de bloque
    pub block_timeout_ms: u64,
}

/// Configuración P2P
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct P2PConfig {
    /// Puerto P2P
    pub port: u16,
    /// Nodos de bootstrap
    pub bootstrap_nodes: Vec<BootstrapNode>,
    /// Máximo número de peers
    pub max_peers: usize,
    /// Discovery enabled
    pub discovery_enabled: bool,
    /// MDNS enabled
    pub mdns_enabled: bool,
}

/// Nodo de bootstrap
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BootstrapNode {
    /// ID del peer
    pub peer_id: String,
    /// Multiaddr del nodo
    pub multiaddr: String,
    /// Región del nodo
    pub region: String,
}

/// Configuración RPC
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RpcConfig {
    /// Puerto RPC
    pub port: u16,
    /// Host RPC
    pub host: String,
    /// Rate limit por IP
    pub rate_limit: u32,
    /// Timeout en segundos
    pub timeout_secs: u64,
    /// CORS enabled
    pub cors_enabled: bool,
    /// CORS allowed origins
    pub cors_allowed_origins: Vec<String>,
    /// Endpoints públicos habilitados
    pub public_endpoints: Vec<String>,
}

/// Configuración de consenso
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsensusConfig {
    /// Número de validadores por epoch
    pub validators_per_epoch: usize,
    /// Impact score base
    pub base_impact_score: f64,
    /// Stake mínimo
    pub min_stake: u64,
    /// Slash por downtime
    pub downtime_slash_percentage: f64,
    /// Slash por double signing
    pub double_sign_slash_percentage: f64,
}

/// Configuración de monitoreo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonitoringConfig {
    /// Intervalo de métricas
    pub metrics_interval_secs: u64,
    /// Retención de métricas
    pub metrics_retention_hours: u64,
    /// Latencia crítica
    pub critical_latency_ms: u64,
    /// Uptime mínimo
    pub minimum_uptime_percentage: f64,
    /// Prometheus enabled
    pub prometheus_enabled: bool,
    /// Puerto Prometheus
    pub prometheus_port: u16,
    /// Grafana enabled
    pub grafana_enabled: bool,
}

/// Configuración de seguridad
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityConfig {
    /// TLS enabled
    pub tls_enabled: bool,
    /// Ruta al certificado TLS
    pub tls_cert_path: Option<String>,
    /// Ruta a la clave TLS
    pub tls_key_path: Option<String>,
    /// Firewall enabled
    pub firewall_enabled: bool,
    /// IPs permitidas (vacío = todas)
    pub allowed_ips: Vec<String>,
    /// DDoS protection enabled
    pub ddos_protection_enabled: bool,
}

/// Configuración de bridges
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BridgesConfig {
    /// Bridge ETH enabled
    pub eth_bridge_enabled: bool,
    /// Bridge Polygon enabled
    pub polygon_bridge_enabled: bool,
    /// Bridge Solana enabled
    pub solana_bridge_enabled: bool,
    /// Contract address ETH bridge
    pub eth_bridge_contract: Option<String>,
    /// Contract address Polygon bridge
    pub polygon_bridge_contract: Option<String>,
    /// Contract address Solana bridge
    pub solana_bridge_contract: Option<String>,
}

// ============================================================================
// IMPL DEFAULT
// ============================================================================

impl Default for LaunchConfig {
    fn default() -> Self {
        Self {
            network: NetworkConfig::default(),
            p2p: P2PConfig::default(),
            rpc: RpcConfig::default(),
            consensus: ConsensusConfig::default(),
            monitoring: MonitoringConfig::default(),
            security: SecurityConfig::default(),
            bridges: BridgesConfig::default(),
        }
    }
}

impl Default for NetworkConfig {
    fn default() -> Self {
        Self {
            chain_id: 8884,
            block_time_ms: MAINNET_BLOCK_TIME_MS,
            gas_limit: MAINNET_GAS_LIMIT,
            max_block_size: MAINNET_MAX_BLOCK_SIZE,
            epoch_duration: MAINNET_EPOCH_DURATION,
            block_timeout_ms: MAINNET_BLOCK_TIMEOUT_MS,
        }
    }
}

impl Default for P2PConfig {
    fn default() -> Self {
        Self {
            port: MAINNET_P2P_PORT,
            bootstrap_nodes: Self::default_bootstrap_nodes(),
            max_peers: MAINNET_MAX_PEERS,
            discovery_enabled: true,
            mdns_enabled: false, // Disabled en mainnet
        }
    }
}

impl P2PConfig {
    /// Crear nodos de bootstrap por defecto
    fn default_bootstrap_nodes() -> Vec<BootstrapNode> {
        vec![
            BootstrapNode {
                peer_id: "12D3KooWByNJrJdZxY7kzNkzQrJdZxY7kzNkzQrJdZxY7kzNkzQr".to_string(),
                multiaddr: "/ip4/34.123.45.67/tcp/30303/p2p/12D3KooWByNJrJdZxY7kzNkzQrJdZxY7kzNkzQrJdZxY7kzNkzQr".to_string(),
                region: "us-east".to_string(),
            },
            BootstrapNode {
                peer_id: "12D3KooWCzNJrJdZxY7kzNkzQrJdZxY7kzNkzQrJdZxY7kzNkzQr".to_string(),
                multiaddr: "/ip4/35.124.46.68/tcp/30303/p2p/12D3KooWCzNJrJdZxY7kzNkzQrJdZxY7kzNkzQrJdZxY7kzNkzQr".to_string(),
                region: "us-west".to_string(),
            },
            BootstrapNode {
                peer_id: "12D3KooWDzNJrJdZxY7kzNkzQrJdZxY7kzNkzQrJdZxY7kzNkzQr".to_string(),
                multiaddr: "/ip4/51.15.123.45/tcp/30303/p2p/12D3KooWDzNJrJdZxY7kzNkzQrJdZxY7kzNkzQrJdZxY7kzNkzQr".to_string(),
                region: "eu-central".to_string(),
            },
            BootstrapNode {
                peer_id: "12D3KooWEzNJrJdZxY7kzNkzQrJdZxY7kzNkzQrJdZxY7kzNkzQr".to_string(),
                multiaddr: "/ip4/52.16.124.46/tcp/30303/p2p/12D3KooWEzNJrJdZxY7kzNkzQrJdZxY7kzNkzQrJdZxY7kzNkzQr".to_string(),
                region: "asia-east".to_string(),
            },
            BootstrapNode {
                peer_id: "12D3KooWFzNJrJdZxY7kzNkzQrJdZxY7kzNkzQrJdZxY7kzNkzQr".to_string(),
                multiaddr: "/ip4/177.71.123.45/tcp/30303/p2p/12D3KooWFzNJrJdZxY7kzNkzQrJdZxY7kzNkzQrJdZxY7kzNkzQr".to_string(),
                region: "south-america".to_string(),
            },
        ]
    }
}

impl Default for RpcConfig {
    fn default() -> Self {
        Self {
            port: MAINNET_RPC_PORT,
            host: "0.0.0.0".to_string(),
            rate_limit: MAINNET_RPC_RATE_LIMIT,
            timeout_secs: MAINNET_RPC_TIMEOUT_SECS,
            cors_enabled: true,
            cors_allowed_origins: vec![
                "https://byebut.network".to_string(),
                "https://explorer.byebut.network".to_string(),
            ],
            public_endpoints: vec![
                "eth_chainId".to_string(),
                "eth_syncing".to_string(),
                "eth_blockNumber".to_string(),
                "eth_getBlockByNumber".to_string(),
                "eth_getBlockByHash".to_string(),
                "validator_info".to_string(),
                "validator_list".to_string(),
                "network_stats".to_string(),
            ],
        }
    }
}

impl Default for ConsensusConfig {
    fn default() -> Self {
        Self {
            validators_per_epoch: 100,
            base_impact_score: 50.0,
            min_stake: 100_000_000_000_000_000, // 100k $BYE
            downtime_slash_percentage: 0.01,
            double_sign_slash_percentage: 0.05,
        }
    }
}

impl Default for MonitoringConfig {
    fn default() -> Self {
        Self {
            metrics_interval_secs: METRICS_INTERVAL_SECS,
            metrics_retention_hours: METRICS_RETENTION_HOURS,
            critical_latency_ms: CRITICAL_LATENCY_MS,
            minimum_uptime_percentage: MINIMUM_UPTIME_PERCENTAGE,
            prometheus_enabled: true,
            prometheus_port: 9090,
            grafana_enabled: true,
        }
    }
}

impl Default for SecurityConfig {
    fn default() -> Self {
        Self {
            tls_enabled: true,
            tls_cert_path: Some("/etc/byebut/tls/cert.pem".to_string()),
            tls_key_path: Some("/etc/byebut/tls/key.pem".to_string()),
            firewall_enabled: true,
            allowed_ips: vec![], // Vacío = todas permitidas
            ddos_protection_enabled: true,
        }
    }
}

impl Default for BridgesConfig {
    fn default() -> Self {
        Self {
            eth_bridge_enabled: true,
            polygon_bridge_enabled: true,
            solana_bridge_enabled: true,
            eth_bridge_contract: Some("0x1234567890123456789012345678901234567890".to_string()),
            polygon_bridge_contract: Some("0x0987654321098765432109876543210987654321".to_string()),
            solana_bridge_contract: Some("SolanaBridgeProgram1234567890".to_string()),
        }
    }
}

// ============================================================================
// LAUNCH CONFIG BUILDER
// ============================================================================

/// Builder para configuración de launch
pub struct LaunchConfigBuilder {
    config: LaunchConfig,
}

impl LaunchConfigBuilder {
    /// Crear nuevo builder
    pub fn new() -> Self {
        Self {
            config: LaunchConfig::default(),
        }
    }

    /// Configurar chain ID
    pub fn chain_id(mut self, chain_id: u32) -> Self {
        self.config.network.chain_id = chain_id;
        self
    }

    /// Configurar block time
    pub fn block_time_ms(mut self, block_time_ms: u64) -> Self {
        self.config.network.block_time_ms = block_time_ms;
        self
    }

    /// Configurar puerto RPC
    pub fn rpc_port(mut self, port: u16) -> Self {
        self.config.rpc.port = port;
        self
    }

    /// Configurar puerto P2P
    pub fn p2p_port(mut self, port: u16) -> Self {
        self.config.p2p.port = port;
        self
    }

    /// Agregar nodo de bootstrap
    pub fn add_bootstrap_node(mut self, node: BootstrapNode) -> Self {
        self.config.p2p.bootstrap_nodes.push(node);
        self
    }

    /// Configurar TLS
    pub fn tls_enabled(
        mut self,
        enabled: bool,
        cert_path: Option<String>,
        key_path: Option<String>,
    ) -> Self {
        self.config.security.tls_enabled = enabled;
        self.config.security.tls_cert_path = cert_path;
        self.config.security.tls_key_path = key_path;
        self
    }

    /// Configurar monitoreo
    pub fn monitoring_enabled(mut self, prometheus: bool, grafana: bool) -> Self {
        self.config.monitoring.prometheus_enabled = prometheus;
        self.config.monitoring.grafana_enabled = grafana;
        self
    }

    /// Configurar bridges
    pub fn bridges_enabled(mut self, eth: bool, polygon: bool, solana: bool) -> Self {
        self.config.bridges.eth_bridge_enabled = eth;
        self.config.bridges.polygon_bridge_enabled = polygon;
        self.config.bridges.solana_bridge_enabled = solana;
        self
    }

    /// Construir configuración
    pub fn build(self) -> LaunchConfig {
        self.config
    }
}

impl Default for LaunchConfigBuilder {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// CHECKLIST DE DEPLOYMENT
// ============================================================================

/// Checklist de verificación pre-launch
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentChecklist {
    /// Genesis block verificado
    pub genesis_block_verified: bool,
    /// Validator set verificado
    pub validator_set_verified: bool,
    /// P2P connectivity verificado
    pub p2p_connectivity_verified: bool,
    /// RPC accessibility verificado
    pub rpc_accessibility_verified: bool,
    /// Bridge readiness verificado
    pub bridge_readiness_verified: bool,
    /// Smart contracts desplegados
    pub smart_contracts_deployed: bool,
    /// Monitoring configurado
    pub monitoring_configured: bool,
    /// Security configurado
    pub security_configured: bool,
}

impl Default for DeploymentChecklist {
    fn default() -> Self {
        Self {
            genesis_block_verified: false,
            validator_set_verified: false,
            p2p_connectivity_verified: false,
            rpc_accessibility_verified: false,
            bridge_readiness_verified: false,
            smart_contracts_deployed: false,
            monitoring_configured: false,
            security_configured: false,
        }
    }
}

impl DeploymentChecklist {
    /// Verificar que todos los items están completados
    pub fn is_complete(&self) -> bool {
        self.genesis_block_verified
            && self.validator_set_verified
            && self.p2p_connectivity_verified
            && self.rpc_accessibility_verified
            && self.bridge_readiness_verified
            && self.smart_contracts_deployed
            && self.monitoring_configured
            && self.security_configured
    }

    /// Obtener porcentaje de completitud
    pub fn completion_percentage(&self) -> f64 {
        let total = 8;
        let completed = [
            self.genesis_block_verified,
            self.validator_set_verified,
            self.p2p_connectivity_verified,
            self.rpc_accessibility_verified,
            self.bridge_readiness_verified,
            self.smart_contracts_deployed,
            self.monitoring_configured,
            self.security_configured,
        ]
        .iter()
        .filter(|&&x| x)
        .count();

        (completed as f64 / total as f64) * 100.0
    }

    /// Marcar item como completado
    pub fn mark_complete(&mut self, item: &str) -> Result<(), LaunchConfigError> {
        match item {
            "genesis_block" => self.genesis_block_verified = true,
            "validator_set" => self.validator_set_verified = true,
            "p2p_connectivity" => self.p2p_connectivity_verified = true,
            "rpc_accessibility" => self.rpc_accessibility_verified = true,
            "bridge_readiness" => self.bridge_readiness_verified = true,
            "smart_contracts" => self.smart_contracts_deployed = true,
            "monitoring" => self.monitoring_configured = true,
            "security" => self.security_configured = true,
            _ => return Err(LaunchConfigError::InvalidChecklistItem(item.to_string())),
        }
        Ok(())
    }
}

// ============================================================================
// ERROR DE CONFIGURACIÓN
// ============================================================================

/// Error de configuración de launch
#[derive(Debug, thiserror::Error)]
pub enum LaunchConfigError {
    #[error("Item de checklist inválido: {0}")]
    InvalidChecklistItem(String),

    #[error("Configuración inválida: {0}")]
    InvalidConfig(String),

    #[error("Error de serialización: {0}")]
    SerializationError(String),
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_default_launch_config() {
        let config = LaunchConfig::default();
        assert_eq!(config.network.chain_id, 8884);
        assert_eq!(config.network.block_time_ms, 100);
        assert_eq!(config.rpc.port, 8545);
        assert_eq!(config.p2p.port, 30303);
    }

    #[test]
    fn test_launch_config_builder() {
        let config = LaunchConfigBuilder::new()
            .chain_id(9999)
            .block_time_ms(200)
            .rpc_port(8546)
            .p2p_port(30304)
            .build();

        assert_eq!(config.network.chain_id, 9999);
        assert_eq!(config.network.block_time_ms, 200);
        assert_eq!(config.rpc.port, 8546);
        assert_eq!(config.p2p.port, 30304);
    }

    #[test]
    fn test_bootstrap_nodes_count() {
        let config = P2PConfig::default();
        assert_eq!(config.bootstrap_nodes.len(), 5);
    }

    #[test]
    fn test_deployment_checklist_default() {
        let checklist = DeploymentChecklist::default();
        assert_eq!(checklist.completion_percentage(), 0.0);
        assert!(!checklist.is_complete());
    }

    #[test]
    fn test_deployment_checklist_mark_complete() {
        let mut checklist = DeploymentChecklist::default();
        checklist.mark_complete("genesis_block").unwrap();
        checklist.mark_complete("validator_set").unwrap();
        checklist.mark_complete("p2p_connectivity").unwrap();
        checklist.mark_complete("rpc_accessibility").unwrap();

        assert_eq!(checklist.completion_percentage(), 50.0);
        assert!(!checklist.is_complete());
    }

    #[test]
    fn test_deployment_checklist_complete() {
        let mut checklist = DeploymentChecklist::default();
        checklist.mark_complete("genesis_block").unwrap();
        checklist.mark_complete("validator_set").unwrap();
        checklist.mark_complete("p2p_connectivity").unwrap();
        checklist.mark_complete("rpc_accessibility").unwrap();
        checklist.mark_complete("bridge_readiness").unwrap();
        checklist.mark_complete("smart_contracts").unwrap();
        checklist.mark_complete("monitoring").unwrap();
        checklist.mark_complete("security").unwrap();

        assert_eq!(checklist.completion_percentage(), 100.0);
        assert!(checklist.is_complete());
    }

    #[test]
    fn test_deployment_checklist_invalid_item() {
        let mut checklist = DeploymentChecklist::default();
        let result = checklist.mark_complete("invalid_item");
        assert!(result.is_err());
    }

    #[test]
    fn test_network_parameters() {
        let config = NetworkConfig::default();
        assert_eq!(config.gas_limit, 10_000_000);
        assert_eq!(config.max_block_size, 2 * 1024 * 1024);
        assert_eq!(config.epoch_duration, 100);
    }

    #[test]
    fn test_consensus_config() {
        let config = ConsensusConfig::default();
        assert_eq!(config.validators_per_epoch, 100);
        assert_eq!(config.base_impact_score, 50.0);
        assert_eq!(config.min_stake, 100_000_000_000_000_000);
    }

    #[test]
    fn test_monitoring_config() {
        let config = MonitoringConfig::default();
        assert!(config.prometheus_enabled);
        assert!(config.grafana_enabled);
        assert_eq!(config.prometheus_port, 9090);
    }

    #[test]
    fn test_security_config() {
        let config = SecurityConfig::default();
        assert!(config.tls_enabled);
        assert!(config.firewall_enabled);
        assert!(config.ddos_protection_enabled);
    }

    #[test]
    fn test_bridges_config() {
        let config = BridgesConfig::default();
        assert!(config.eth_bridge_enabled);
        assert!(config.polygon_bridge_enabled);
        assert!(config.solana_bridge_enabled);
    }

    #[test]
    fn test_rpc_public_endpoints() {
        let config = RpcConfig::default();
        assert!(config.public_endpoints.contains(&"eth_chainId".to_string()));
        assert!(config
            .public_endpoints
            .contains(&"validator_info".to_string()));
        assert!(config
            .public_endpoints
            .contains(&"network_stats".to_string()));
    }
}
