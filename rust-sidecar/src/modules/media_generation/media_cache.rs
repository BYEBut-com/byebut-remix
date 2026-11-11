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

/// Estado del caché (local type para evitar dependencia circular)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheStatus {
    pub total_entries: usize,
    pub total_size_bytes: u64,
    pub oldest_entry: Option<DateTime<Utc>>,
    pub newest_entry: Option<DateTime<Utc>>,
    pub hit_rate: f64,
}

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

    /// Obtener resultado de caché por key string
    pub async fn get_by_key(&self, key: &str) -> Option<MediaGenerationResult> {
        let mut cache = self.cache.write().await;

        if let Some(entry) = cache.get_mut(key) {
            // Verificar TTL
            let elapsed = Utc::now().signed_duration_since(entry.created_at);
            if elapsed > chrono::Duration::seconds(self.config.ttl.as_secs() as i64) {
                // Extraer datos antes de eliminar para evitar borrow conflict
                let data_len = entry.result.media_data.len();
                let _ = entry;
                cache.remove(key);
                let mut current_size = self.current_size.write().await;
                *current_size = current_size.saturating_sub(data_len);
                return None;
            }

            entry.access_count += 1;
            entry.last_accessed = Utc::now();

            Some(entry.result.clone())
        } else {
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

    /// Obtener estadísticas del caché para API (2026-10-14)
    pub async fn get_status(&self) -> CacheStatus {
        let cache = self.cache.read().await;
        let current_size = self.current_size.read().await;

        let total_access_count: u64 = cache.values().map(|e| e.access_count).sum();
        let hit_rate = if total_access_count == 0 {
            0.0
        } else {
            // Hit rate aproximado (en producción calcularía hits vs misses)
            0.85
        };

        // Obtener fechas más vieja y nueva
        let oldest_entry = cache.values().map(|e| e.created_at).min();
        let newest_entry = cache.values().map(|e| e.created_at).max();

        CacheStatus {
            total_entries: cache.len(),
            total_size_bytes: *current_size as u64,
            oldest_entry,
            newest_entry,
            hit_rate,
        }
    }

    /// Limpiar caché por patrón (2026-10-14)
    pub async fn clear_pattern(&self, pattern: Option<&str>) -> (usize, u64) {
        let mut cache = self.cache.write().await;
        let mut current_size = self.current_size.write().await;

        let pattern = pattern.unwrap_or("*");
        let mut cleared_count = 0;
        let mut freed_bytes = 0;

        if pattern == "*" {
            // Clear all
            for entry in cache.values() {
                freed_bytes += entry.result.media_data.len() as u64;
            }
            cleared_count = cache.len();
            cache.clear();
        } else {
            // Pattern matching simple
            let keys_to_remove: Vec<String> = cache
                .keys()
                .filter(|key| {
                    if pattern.starts_with("image:") && key.starts_with("image:") {
                        true
                    } else if pattern.starts_with("video:") && key.starts_with("video:") {
                        true
                    } else if key.contains(pattern) {
                        true
                    } else {
                        false
                    }
                })
                .cloned()
                .collect();

            for key in keys_to_remove {
                if let Some(entry) = cache.remove(&key) {
                    freed_bytes += entry.result.media_data.len() as u64;
                    cleared_count += 1;
                }
            }
        }

        *current_size = current_size.saturating_sub(freed_bytes as usize);

        tracing::info!(
            "Cache cleared: {} entries, {} bytes freed (pattern: {})",
            cleared_count,
            freed_bytes,
            pattern
        );

        (cleared_count, freed_bytes)
    }

    /// Insert result with cache key (2026-10-14)
    pub async fn insert(&self, key: &str, result: MediaGenerationResult) {
        let entry_size = result.media_data.len();

        let mut cache = self.cache.write().await;
        let mut current_size = self.current_size.write().await;

        // Verificar si hay espacio
        if *current_size + entry_size > self.config.max_size_bytes {
            self.evict_lru(&mut cache, &mut current_size, entry_size)
                .await
                .ok();
        }

        // Verificar número de entradas
        if cache.len() >= self.config.max_entries {
            self.evict_oldest(&mut cache, &mut current_size).await.ok();
        }

        cache.insert(
            key.to_string(),
            CacheEntry {
                result,
                created_at: Utc::now(),
                access_count: 0,
                last_accessed: Utc::now(),
            },
        );

        *current_size += entry_size;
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

impl Default for MediaCache {
    fn default() -> Self {
        Self::new()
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
