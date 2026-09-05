//! Capa de persistencia con SQLx
//! 
//! - models: Estructuras Rust que mapean a tablas SQL
//! - repositorio: Queries y operaciones de DB

pub mod models;

#[cfg(test)]
mod models_test;

use anyhow::Result;
use sqlx::{postgres::PgPoolOptions, PgPool};
use std::time::Duration;

/// Crear pool de conexiones a Postgres
pub async fn create_pool(database_url: &str) -> Result<PgPool> {
    let pool = PgPoolOptions::new()
        .min_connections(2)
        .max_connections(10)
        .acquire_timeout(Duration::from_secs(30))
        .connect(database_url)
        .await?;

    Ok(pool)
}

/// Verificar conexión a la base de datos
pub async fn verify_connection(pool: &PgPool) -> Result<()> {
    sqlx::query("SELECT 1")
        .execute(pool)
        .await?;
    
    Ok(())
}
