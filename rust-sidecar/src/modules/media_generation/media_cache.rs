//! Media Cache - Sistema de caché para resultados de generación
//!
//! Este módulo implementa un sistema de caché inteligente para:
//! - Evitar regeneraciones costosas
//! - Almacenar resultados por prompt hash
//! - Expiración basada en tiempo y tamaño
//! - Eliminación LRU cuando se llena el caché

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;

use super::provider_adapter::{MediaGenerationRequest, MediaGenerationResult};

/// Entrada de caché
#[derive(Debug, Clone, Serialize, Deserialize)]
struct CacheEntry {
    result: MediaGenerationResult,
    created_at: DateTime<Utc>,
    access_count: u64,
    last_accessed: DateTime<Utc>,
}

/// Configuración del caché
#[derive(Debug, Clone)]
pub struct CacheConfig {
    pub max_entries: usize,
    pub max_size_bytes: usize,
    pub ttl: Duration,
}

impl Default for CacheConfig {
    fn default() -> Self {
        Self {
            max_entries: 1000,
            max_size_bytes: 10 * 1024 * 1024, // 10MB
            ttl: Duration::from_secs(3600),   // 1 hora
        }
    }
}

/// Media Cache
pub struct MediaCache {
    cache: Arc<RwLock<HashMap<String, CacheEntry>>>,
    config: CacheConfig,
    current_size: Arc<RwLock<usize>>,
}

impl Default for MediaCache {
    fn default() -> Self {
        Self::new()
    }
}

impl MediaCache {
    /// Crear nuevo MediaCache
    pub fn new() -> Self {
        Self {
            cache: Arc::new(RwLock::new(HashMap::new())),
            config: CacheConfig::default(),
            current_size: Arc::new(RwLock::new(0)),
        }
    }

    /// Crear MediaCache con configuración personalizada
    pub fn with_config(config: CacheConfig) -> Self {
        Self {
            cache: Arc::new(RwLock::new(HashMap::new())),
            config,
            current_size: Arc::new(RwLock::new(0)),
        }
    }

    /// Generar clave de caché basada en request
    fn cache_key(&self, request: &MediaGenerationRequest) -> String {
        let mut hasher = Sha256::new();

        // Hash del prompt
        hasher.update(request.prompt.as_bytes());

        // Hash de modo y tipo
        hasher.update(format!("{:?}", request.mode).as_bytes());
        hasher.update(format!("{:?}", request.media_type).as_bytes());

        // Hash de formato y calidad
        hasher.update(format!("{:?}", request.output_format).as_bytes());
        hasher.update(format!("{:?}", request.quality).as_bytes());

        // Hash de brand constraints si existen
        if let Some(brand) = &request.brand_constraints {
            hasher.update(serde_json::to_string(brand).unwrap_or_default().as_bytes());
        }

        // Hash de style preset si existe
        if let Some(style) = &request.style_preset {
            hasher.update(style.as_bytes());
        }

        format!("{:x}", hasher.finalize())
    }

    /// Almacenar resultado en caché
    pub async fn store(
        &self,
        request: &MediaGenerationRequest,
        result: &MediaGenerationResult,
    ) -> Result<(), String> {
        let key = self.cache_key(request);
        let entry_size = result.media_data.len();

        let mut cache = self.cache.write().await;
        let mut current_size = self.current_size.write().await;

        // Verificar si hay espacio
        if *current_size + entry_size > self.config.max_size_bytes {
            // Evict entries usando LRU
            self.evict_lru(&mut cache, &mut current_size, entry_size)
                .await?;
        }

        // Verificar número de entradas
        if cache.len() >= self.config.max_entries {
            // Evict una entrada más antigua
            self.evict_oldest(&mut cache, &mut current_size).await?;
        }

        // Almacenar entrada
        cache.insert(
            key.clone(),
            CacheEntry {
                result: result.clone(),
                created_at: Utc::now(),
                access_count: 0,
                last_accessed: Utc::now(),
            },
        );

        *current_size += entry_size;

        tracing::debug!(
            "Cached result for key: {} (size: {} bytes)",
            key,
            entry_size
        );

        Ok(())
    }

    /// Obtener resultado de caché
    pub async fn get(&self, request: &MediaGenerationRequest) -> Option<MediaGenerationResult> {
        let key = self.cache_key(request);

        let mut cache = self.cache.write().await;

        if let Some(entry) = cache.get_mut(&key) {
            // Verificar TTL
            let elapsed = Utc::now().signed_duration_since(entry.created_at);
            if elapsed > chrono::Duration::seconds(self.config.ttl.as_secs() as i64) {
                // Entry expirada, remover
                let entry_size = entry.result.media_data.len();
                cache.remove(&key);
                let mut current_size = self.current_size.write().await;
                *current_size = current_size.saturating_sub(entry_size);
                return None;
            }

            // Actualizar metadata de acceso
            entry.access_count += 1;
            entry.last_accessed = Utc::now();

            tracing::debug!(
                "Cache hit for key: {} (access count: {})",
                key,
                entry.access_count
            );

            Some(entry.result.clone())
        } else {
            tracing::debug!("Cache miss for key: {}", key);
            None
        }
    }

    /// Limpiar caché completamente
    pub async fn clear(&self) {
        let mut cache = self.cache.write().await;
        let mut current_size = self.current_size.write().await;

        cache.clear();
        *current_size = 0;

        tracing::info!("Cache cleared");
    }

    /// Obtener estadísticas del caché
    pub async fn stats(&self) -> CacheStats {
        let cache = self.cache.read().await;
        let current_size = self.current_size.read().await;

        let total_access_count: u64 = cache.values().map(|e| e.access_count).sum();
        let avg_access_count = if cache.is_empty() {
            0.0
        } else {
            total_access_count as f64 / cache.len() as f64
        };

        CacheStats {
            entries: cache.len(),
            size_bytes: *current_size,
            max_entries: self.config.max_entries,
            max_size_bytes: self.config.max_size_bytes,
            ttl_seconds: self.config.ttl.as_secs(),
            total_access_count,
            avg_access_count,
        }
    }

    /// Evict entries usando LRU (Least Recently Used)
    async fn evict_lru(
        &self,
        cache: &mut HashMap<String, CacheEntry>,
        current_size: &mut usize,
        required_space: usize,
    ) -> Result<(), String> {
        let mut to_remove = Vec::new();
        let mut freed_space = 0;

        // Ordenar por last_accessed
        let mut entries: Vec<_> = cache.iter().collect();
        entries.sort_by(|a, b| a.1.last_accessed.cmp(&b.1.last_accessed));

        for (key, entry) in entries {
            if freed_space >= required_space {
                break;
            }

            let entry_size = entry.result.media_data.len();
            to_remove.push(key.clone());
            freed_space += entry_size;
        }

        // Remover entries
        for key in to_remove {
            if let Some(entry) = cache.remove(&key) {
                *current_size = current_size.saturating_sub(entry.result.media_data.len());
            }
        }

        if freed_space < required_space {
            return Err(format!(
                "Could not free enough space: needed {}, freed {}",
                required_space, freed_space
            ));
        }

        Ok(())
    }

    /// Evict la entrada más antigua
    async fn evict_oldest(
        &self,
        cache: &mut HashMap<String, CacheEntry>,
        current_size: &mut usize,
    ) -> Result<(), String> {
        let mut oldest_key = None;
        let mut oldest_time = Utc::now();

        for (key, entry) in cache.iter() {
            if entry.created_at < oldest_time {
                oldest_time = entry.created_at;
                oldest_key = Some(key.clone());
            }
        }

        if let Some(key) = oldest_key {
            if let Some(entry) = cache.remove(&key) {
                let entry_size = entry.result.media_data.len();
                *current_size = current_size.saturating_sub(entry_size);
                tracing::debug!("Evicted oldest entry: {}", key);
            }
        }

        Ok(())
    }
}

/// Estadísticas del caché
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheStats {
    pub entries: usize,
    pub size_bytes: usize,
    pub max_entries: usize,
    pub max_size_bytes: usize,
    pub ttl_seconds: u64,
    pub total_access_count: u64,
    pub avg_access_count: f64,
}
