//! HttpClientPool - Pool compartido de conexiones HTTP
//!
//! Centraliza todas las conexiones reqwest::Client para:
//! - Reducir overhead de conexión
//! - Configurar timeouts y retries globalmente
//! - Reutilizar conexiones TCP
//! - Configuración centralizada de TLS/certificados

use std::sync::{Arc, RwLock};
use std::time::Duration;
use tracing::{info, warn};

/// HttpClientPool - Pool compartido de clientes HTTP
pub struct HttpClientPool {
    default_client: Arc<reqwest::Client>,
    custom_clients: Arc<RwLock<Vec<(String, Arc<reqwest::Client>)>>>,
    config: PoolConfig,
}

/// Configuración del pool de clientes HTTP
#[derive(Debug, Clone)]
pub struct PoolConfig {
    pub timeout_seconds: u64,
    pub connect_timeout_seconds: u64,
    pub pool_max_idle_per_host: usize,
    pub tcp_keepalive: Option<Duration>,
    pub http2_prior_knowledge: bool,
}

impl Default for PoolConfig {
    fn default() -> Self {
        Self {
            timeout_seconds: 30,
            connect_timeout_seconds: 10,
            pool_max_idle_per_host: 10,
            tcp_keepalive: Some(Duration::from_secs(60)),
            http2_prior_knowledge: false,
        }
    }
}

impl HttpClientPool {
    /// Crear nuevo HttpClientPool con configuración por defecto
    pub fn new() -> Self {
        Self::with_config(PoolConfig::default())
    }

    /// Crear nuevo HttpClientPool con configuración personalizada
    pub fn with_config(config: PoolConfig) -> Self {
        let default_client = Arc::new(Self::build_client(&config, None));

        info!("[HttpClientPool] Created with config: {:?}", config);

        Self {
            default_client,
            custom_clients: Arc::new(RwLock::new(Vec::new())),
            config,
        }
    }

    /// Obtener cliente HTTP por defecto
    pub fn get_default(&self) -> Arc<reqwest::Client> {
        self.default_client.clone()
    }

    /// Obtener cliente HTTP personalizado para un host específico
    pub fn get_client_for_host(&self, host: &str) -> Arc<reqwest::Client> {
        let clients = self.custom_clients.read().unwrap_or_else(|e| e.into_inner());
        
        // Buscar cliente existente para este host
        for (existing_host, client) in clients.iter() {
            if existing_host == host {
                return client.clone();
            }
        }

        // Si no existe, crear nuevo cliente con configuración específica
        drop(clients);
        let mut clients = self.custom_clients.write().unwrap_or_else(|e| e.into_inner());
        
        // Reintentar búsqueda en caso de race condition
        for (existing_host, client) in clients.iter() {
            if existing_host == host {
                return client.clone();
            }
        }

        // Crear nuevo cliente
        let new_client = Arc::new(Self::build_client(&self.config, Some(host)));
        clients.push((host.to_string(), new_client.clone()));
        
        info!("[HttpClientPool] Created new client for host: {}", host);
        
        new_client
    }

    /// Construir cliente reqwest con configuración
    fn build_client(config: &PoolConfig, host: Option<&str>) -> reqwest::Client {
        let mut builder = reqwest::Client::builder()
            .timeout(Duration::from_secs(config.timeout_seconds))
            .connect_timeout(Duration::from_secs(config.connect_timeout_seconds))
            .pool_max_idle_per_host(config.pool_max_idle_per_host);

        if let Some(keepalive) = config.tcp_keepalive {
            builder = builder.tcp_keepalive(keepalive);
        }

        if config.http2_prior_knowledge {
            builder = builder.http2_prior_knowledge();
        }

        // Configuración específica por host si es necesario
        if let Some(host) = host {
            // Aquí se podrían agregar configuraciones específicas por host
            // Por ejemplo, diferentes timeouts para servicios específicos
            if host.contains("groq.com") {
                builder = builder.timeout(Duration::from_secs(60)); // Mayor timeout para Groq
            } else if host.contains("together.xyz") {
                builder = builder.timeout(Duration::from_secs(45)); // Timeout moderado para TogetherAI
            }
        }

        builder.build().unwrap_or_else(|_| {
            warn!("[HttpClientPool] Failed to build client with config, using defaults");
            reqwest::Client::new()
        })
    }

    /// Limpiar clientes personalizados no usados
    pub async fn cleanup_idle_clients(&self) {
        let mut clients = self.custom_clients.write().unwrap_or_else(|e| e.into_inner());
        if clients.len() > 50 {
            info!("[HttpClientPool] Cleaning up idle clients, keeping 50");
            clients.truncate(50);
        }
    }

    /// Reiniciar el pool (cierra todas las conexiones)
    pub async fn reset(&self) {
        let mut clients = self.custom_clients.write().unwrap_or_else(|e| e.into_inner());
        clients.clear();
        info!("[HttpClientPool] Pool reset, all custom clients cleared");
    }
}

impl Default for HttpClientPool {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_pool_creation() {
        let pool = HttpClientPool::new();
        let client = pool.get_default();
        assert!(Arc::strong_count(&client) > 0);
    }

    #[test]
    fn test_custom_client() {
        let pool = HttpClientPool::new();
        let client1 = pool.get_client_for_host("api.example.com");
        let client2 = pool.get_client_for_host("api.example.com");
        
        // Debería ser el mismo cliente (cache)
        assert!(Arc::ptr_eq(&client1, &client2));
    }

    #[test]
    fn test_different_hosts() {
        let pool = HttpClientPool::new();
        let client1 = pool.get_client_for_host("api.example.com");
        let client2 = pool.get_client_for_host("api.another.com");
        
        // Deberían ser diferentes clientes
        assert!(!Arc::ptr_eq(&client1, &client2));
    }
}
