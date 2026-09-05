//! Módulo de configuración
//! 
//! Carga variables de entorno y umbrales configurables

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::env;

#[derive(Debug, Clone)]
pub struct Configuracion {
    pub database_url: String,
    pub supabase_service_role_key: String,
    pub redis_url: Option<String>,
    pub github_token: Option<String>,
    pub github_repo: Option<String>,
    pub umbrales: Umbrales,
    pub decay_halflife: DecayHalflife,
    pub keywords_pesos: KeywordsPesos,
    pub fuentes_poc: Vec<FuenteConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FuenteConfig {
    pub nombre: String,
    pub url: String,
    pub tipo_feed: String,
}

#[derive(Debug, Clone)]
pub struct Umbrales {
    pub roi_minimo: f64,
    pub exito_minimo: f64,
    pub montecarlo_min: f64,
    pub puntaje_min: f64,
    pub costo_max: f64,
    pub etico_min: f64,
    pub consenso_min: f64,
    pub decay_min: f64,
}

#[derive(Debug, Clone)]
pub struct DecayHalflife {
    pub cve: f64,
    pub api: f64,
    pub research: f64,
    pub default: f64,
}

#[derive(Debug, Clone)]
pub struct KeywordsPesos {
    pub supabase: f64,
    pub security: f64,
    pub api: f64,
    pub performance: f64,
    pub auth: f64,
    pub payment: f64,
    pub cve: f64,
}

impl Configuracion {
    /// Cargar configuración desde environment variables
    pub fn from_env() -> Result<Self> {
        Ok(Self {
            database_url: env::var("DATABASE_URL")
                .context("DATABASE_URL no encontrada en environment")?,
            supabase_service_role_key: env::var("SUPABASE_SERVICE_ROLE_KEY")
                .context("SUPABASE_SERVICE_ROLE_KEY no encontrada en environment")?,
            redis_url: env::var("REDIS_URL").ok(),
            github_token: env::var("GITHUB_TOKEN").ok(),
            github_repo: env::var("GITHUB_REPO").ok(),
            umbrales: Umbrales::from_env()?,
            decay_halflife: DecayHalflife::from_env()?,
            keywords_pesos: KeywordsPesos::from_env()?,
            fuentes_poc: Self::parse_fuentes_poc()?,
        })
    }

    /// Parsear FUENTES_POC JSON array desde environment
    fn parse_fuentes_poc() -> Result<Vec<FuenteConfig>> {
        match env::var("FUENTES_POC") {
            Ok(json_str) => {
                let fuentes: Vec<FuenteConfig> = serde_json::from_str(&json_str)
                    .context("Error parseando FUENTES_POC como JSON array")?;
                
                // Validar que haya al menos una fuente
                if fuentes.is_empty() {
                    anyhow::bail!("FUENTES_POC no puede estar vacío");
                }
                
                // Validar tipos de feed
                for fuente in &fuentes {
                    match fuente.tipo_feed.as_str() {
                        "rss" | "json_api" | "html_scraping" => {},
                        _ => anyhow::bail!(
                            "tipo_feed inválido '{}' en fuente '{}'. Debe ser: rss, json_api, o html_scraping",
                            fuente.tipo_feed,
                            fuente.nombre
                        ),
                    }
                }
                
                Ok(fuentes)
            }
            Err(_) => {
                // Si no existe FUENTES_POC, usar configuración por defecto
                eprintln!("WARN: FUENTES_POC no encontrada, usando fuentes POC por defecto");
                Ok(Self::default_fuentes_poc())
            }
        }
    }

    /// Fuentes POC por defecto si FUENTES_POC no está configurado
    fn default_fuentes_poc() -> Vec<FuenteConfig> {
        vec![
            FuenteConfig {
                nombre: "Supabase Blog RSS".to_string(),
                url: "https://supabase.com/blog/rss.xml".to_string(),
                tipo_feed: "rss".to_string(),
            },
            FuenteConfig {
                nombre: "Google AI Blog RSS".to_string(),
                url: "https://ai.googleblog.com/feeds/posts/default".to_string(),
                tipo_feed: "rss".to_string(),
            },
            FuenteConfig {
                nombre: "NVD CVE API".to_string(),
                url: "https://services.nvd.nist.gov/rest/json/cves/2.0".to_string(),
                tipo_feed: "json_api".to_string(),
            },
            FuenteConfig {
                nombre: "MercadoPago Changelog".to_string(),
                url: "https://www.mercadopago.com.ar/developers/en/docs/changelog".to_string(),
                tipo_feed: "html_scraping".to_string(),
            },
            FuenteConfig {
                nombre: "GitHub Changelog".to_string(),
                url: "https://github.blog/changelog/".to_string(),
                tipo_feed: "html_scraping".to_string(),
            },
        ]
    }
    
    /// Validar configuración completa
    pub fn validate(&self) -> Result<()> {
        // Validar DATABASE_URL tiene formato válido
        if !self.database_url.starts_with("postgresql://") && !self.database_url.starts_with("postgres://") {
            anyhow::bail!("DATABASE_URL debe comenzar con postgresql:// o postgres://");
        }

        // Validar que hay al menos una fuente
        if self.fuentes_poc.is_empty() {
            anyhow::bail!("Debe haber al menos una fuente configurada");
        }

        // Validar umbrales
        self.umbrales.validate()?;
        self.decay_halflife.validate()?;
        
        Ok(())
    }
}

impl Umbrales {
    pub fn from_env() -> Result<Self> {
        Ok(Self {
            roi_minimo: parse_env_f64("AUTO_EXEC_ROI_MINIMO", 200.0)?,
            exito_minimo: parse_env_f64("AUTO_EXEC_EXITO_MINIMO", 0.70)?,
            montecarlo_min: parse_env_f64("AUTO_EXEC_MONTECARLO_MIN", 0.50)?,
            puntaje_min: parse_env_f64("AUTO_EXEC_PUNTAJE_MIN", 60.0)?,
            costo_max: parse_env_f64("AUTO_EXEC_COSTO_MAX", 5000.0)?,
            etico_min: parse_env_f64("AUTO_EXEC_ETICO_MIN", 6.0)?,
            consenso_min: parse_env_f64("AUTO_EXEC_CONSENSO_MIN", 70.0)?,
            decay_min: parse_env_f64("AUTO_EXEC_DECAY_MIN", 0.50)?,
        })
    }

    /// Validar que los umbrales tienen valores razonables
    pub fn validate(&self) -> Result<()> {
        // Validar rangos de probabilidad (0-1)
        if self.exito_minimo < 0.0 || self.exito_minimo > 1.0 {
            anyhow::bail!("AUTO_EXEC_EXITO_MINIMO debe estar entre 0.0 y 1.0");
        }
        if self.montecarlo_min < 0.0 || self.montecarlo_min > 1.0 {
            anyhow::bail!("AUTO_EXEC_MONTECARLO_MIN debe estar entre 0.0 y 1.0");
        }
        if self.decay_min < 0.0 || self.decay_min > 1.0 {
            anyhow::bail!("AUTO_EXEC_DECAY_MIN debe estar entre 0.0 y 1.0");
        }
        
        // Validar rangos de porcentaje (0-100)
        if self.puntaje_min < 0.0 || self.puntaje_min > 100.0 {
            anyhow::bail!("AUTO_EXEC_PUNTAJE_MIN debe estar entre 0.0 y 100.0");
        }
        if self.consenso_min < 0.0 || self.consenso_min > 100.0 {
            anyhow::bail!("AUTO_EXEC_CONSENSO_MIN debe estar entre 0.0 y 100.0");
        }
        
        // Validar puntaje ético (0-10)
        if self.etico_min < 0.0 || self.etico_min > 10.0 {
            anyhow::bail!("AUTO_EXEC_ETICO_MIN debe estar entre 0.0 y 10.0");
        }
        
        // Validar costo máximo sea positivo
        if self.costo_max <= 0.0 {
            anyhow::bail!("AUTO_EXEC_COSTO_MAX debe ser mayor a 0");
        }
        
        Ok(())
    }
}

impl DecayHalflife {
    pub fn from_env() -> Result<Self> {
        Ok(Self {
            cve: parse_env_f64("DECAY_HALFLIFE_CVE", 7.0)?,
            api: parse_env_f64("DECAY_HALFLIFE_API", 90.0)?,
            research: parse_env_f64("DECAY_HALFLIFE_RESEARCH", 365.0)?,
            default: parse_env_f64("DECAY_HALFLIFE_DEFAULT", 180.0)?,
        })
    }

    /// Validar que los halflives tienen valores razonables
    pub fn validate(&self) -> Result<()> {
        if self.cve <= 0.0 {
            anyhow::bail!("DECAY_HALFLIFE_CVE debe ser mayor a 0");
        }
        if self.api <= 0.0 {
            anyhow::bail!("DECAY_HALFLIFE_API debe ser mayor a 0");
        }
        if self.research <= 0.0 {
            anyhow::bail!("DECAY_HALFLIFE_RESEARCH debe ser mayor a 0");
        }
        if self.default <= 0.0 {
            anyhow::bail!("DECAY_HALFLIFE_DEFAULT debe ser mayor a 0");
        }
        Ok(())
    }
}

impl KeywordsPesos {
    pub fn from_env() -> Result<Self> {
        Ok(Self {
            supabase: parse_env_f64("KEYWORD_SUPABASE", 15.0)?,
            security: parse_env_f64("KEYWORD_SECURITY", 20.0)?,
            api: parse_env_f64("KEYWORD_API", 10.0)?,
            performance: parse_env_f64("KEYWORD_PERFORMANCE", 12.0)?,
            auth: parse_env_f64("KEYWORD_AUTH", 18.0)?,
            payment: parse_env_f64("KEYWORD_PAYMENT", 15.0)?,
            cve: parse_env_f64("KEYWORD_CVE", 25.0)?,
        })
    }
}

/// Helper para parsear float desde environment con default
fn parse_env_f64(key: &str, default: f64) -> Result<f64> {
    match env::var(key) {
        Ok(val) => val
            .parse::<f64>()
            .with_context(|| format!("Error parseando {} como float", key)),
        Err(_) => Ok(default),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_env_f64_default() {
        let result = parse_env_f64("NONEXISTENT_VAR", 42.0).unwrap();
        assert_eq!(result, 42.0);
    }

    #[test]
    fn test_fuente_config_deserialization() {
        let json = r#"[
            {
                "nombre": "Test Feed",
                "url": "https://example.com/feed",
                "tipo_feed": "rss"
            }
        ]"#;
        
        let fuentes: Vec<FuenteConfig> = serde_json::from_str(json).unwrap();
        assert_eq!(fuentes.len(), 1);
        assert_eq!(fuentes[0].nombre, "Test Feed");
        assert_eq!(fuentes[0].tipo_feed, "rss");
    }

    #[test]
    fn test_default_fuentes_poc() {
        let fuentes = Configuracion::default_fuentes_poc();
        assert_eq!(fuentes.len(), 5);
        
        // Verificar que todas las fuentes tienen nombres y URLs válidos
        for fuente in &fuentes {
            assert!(!fuente.nombre.is_empty());
            assert!(fuente.url.starts_with("http"));
            assert!(matches!(fuente.tipo_feed.as_str(), "rss" | "json_api" | "html_scraping"));
        }
    }

    #[test]
    fn test_umbrales_validate() {
        let mut umbrales = Umbrales {
            roi_minimo: 200.0,
            exito_minimo: 0.70,
            montecarlo_min: 0.50,
            puntaje_min: 60.0,
            costo_max: 5000.0,
            etico_min: 6.0,
            consenso_min: 70.0,
            decay_min: 0.50,
        };
        
        // Debe pasar validación
        assert!(umbrales.validate().is_ok());
        
        // Probar valor inválido de probabilidad
        umbrales.exito_minimo = 1.5;
        assert!(umbrales.validate().is_err());
        
        // Probar valor inválido de porcentaje
        umbrales.exito_minimo = 0.70;
        umbrales.consenso_min = 150.0;
        assert!(umbrales.validate().is_err());
    }

    #[test]
    fn test_decay_halflife_validate() {
        let mut halflife = DecayHalflife {
            cve: 7.0,
            api: 90.0,
            research: 365.0,
            default: 180.0,
        };
        
        // Debe pasar validación
        assert!(halflife.validate().is_ok());
        
        // Probar valor inválido (negativo)
        halflife.cve = -1.0;
        assert!(halflife.validate().is_err());
        
        // Probar valor inválido (cero)
        halflife.cve = 0.0;
        assert!(halflife.validate().is_err());
    }

    #[test]
    fn test_keywords_pesos_defaults() {
        // Limpiar variables de entorno
        env::remove_var("KEYWORD_SUPABASE");
        
        let pesos = KeywordsPesos::from_env().unwrap();
        
        // Verificar defaults
        assert_eq!(pesos.supabase, 15.0);
        assert_eq!(pesos.security, 20.0);
        assert_eq!(pesos.cve, 25.0);
    }
}
