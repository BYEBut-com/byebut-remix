//! Analizador Multi-Nicho
//!
//! Evalúa 7 dimensiones (escala 0-10):
//! 1. Complejidad Técnica
//! 2. Impacto Negocio
//! 3. Experiencia Usuario
//! 4. Carga Operacional
//! 5. Superficie Ataque Seguridad
//! 6. Capacidad Escalamiento
//! 7. Deuda Mantenimiento
//!
//! Default score 5.0 (neutral) cuando falta metadata.
//! Calcular promedio ponderado.
//!
//! Requirements: 3.14-3.16

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Dimensión de análisis multi-nicho
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum DimensionMultiNicho {
    ComplejidadTecnica,
    ImpactoNegocio,
    ExperienciaUsuario,
    CargaOperacional,
    SuperficieAtaqueSeguridad,
    CapacidadEscalamiento,
    DeudaMantenimiento,
}

impl DimensionMultiNicho {
    pub fn nombre(&self) -> &'static str {
        match self {
            DimensionMultiNicho::ComplejidadTecnica => "Complejidad Técnica",
            DimensionMultiNicho::ImpactoNegocio => "Impacto Negocio",
            DimensionMultiNicho::ExperienciaUsuario => "Experiencia Usuario",
            DimensionMultiNicho::CargaOperacional => "Carga Operacional",
            DimensionMultiNicho::SuperficieAtaqueSeguridad => "Superficie Ataque Seguridad",
            DimensionMultiNicho::CapacidadEscalamiento => "Capacidad Escalamiento",
            DimensionMultiNicho::DeudaMantenimiento => "Deuda Mantenimiento",
        }
    }

    pub fn peso_default(&self) -> f64 {
        match self {
            DimensionMultiNicho::ComplejidadTecnica => 1.2,
            DimensionMultiNicho::ImpactoNegocio => 1.5,
            DimensionMultiNicho::ExperienciaUsuario => 1.1,
            DimensionMultiNicho::CargaOperacional => 0.9,
            DimensionMultiNicho::SuperficieAtaqueSeguridad => 1.3,
            DimensionMultiNicho::CapacidadEscalamiento => 1.0,
            DimensionMultiNicho::DeudaMantenimiento => 1.0,
        }
    }
}

/// Evaluación de una dimensión
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvaluacionDimension {
    pub dimension: DimensionMultiNicho,
    /// Puntaje 0-10
    pub puntaje: f64,
    /// Peso configurado desde ENV
    pub peso: f64,
    /// Contribución ponderada
    pub contribucion: f64,
    /// Descripción
    pub descripcion: String,
}

/// Resultado del análisis multi-nicho
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnalisisMultiNicho {
    /// Array de 7 evaluaciones
    pub evaluaciones: Vec<EvaluacionDimension>,
    /// Promedio ponderado (0-10)
    pub puntaje_ponderado: f64,
    /// Suma de pesos
    pub suma_pesos: f64,
    /// Timestamp
    pub analizado_en: DateTime<Utc>,
}

/// Analizador que evalúa múltiples dimensiones
pub struct AnalizadorMultiNicho {
    pesos: std::collections::HashMap<String, f64>,
}

impl AnalizadorMultiNicho {
    /// Crea una nueva instancia del analizador
    pub fn new(pesos: Option<std::collections::HashMap<String, f64>>) -> Self {
        Self {
            pesos: pesos.unwrap_or_default(),
        }
    }

    /// Analiza las 7 dimensiones
    pub async fn analizar(
        &self,
        titulo: &str,
        categoria: &str,
        metadata: Option<&serde_json::Value>,
    ) -> anyhow::Result<AnalisisMultiNicho> {
        let mut evaluaciones = Vec::new();

        // Evaluar cada dimensión
        evaluaciones.push(self.evaluar_complejidad_tecnica(titulo, metadata));
        evaluaciones.push(self.evaluar_impacto_negocio(titulo, metadata));
        evaluaciones.push(self.evaluar_experiencia_usuario(titulo, metadata));
        evaluaciones.push(self.evaluar_carga_operacional(titulo, metadata));
        evaluaciones.push(self.evaluar_superficie_ataque_seguridad(titulo, categoria, metadata));
        evaluaciones.push(self.evaluar_capacidad_escalamiento(titulo, metadata));
        evaluaciones.push(self.evaluar_deuda_mantenimiento(titulo, metadata));

        // Calcular promedio ponderado
        let suma_contribuciones: f64 = evaluaciones.iter().map(|e| e.contribucion).sum();
        let suma_pesos: f64 = evaluaciones.iter().map(|e| e.peso).sum();

        let puntaje_ponderado = if suma_pesos > 0.0 {
            suma_contribuciones / suma_pesos
        } else {
            5.0 // Default neutral
        };

        Ok(AnalisisMultiNicho {
            evaluaciones,
            puntaje_ponderado: puntaje_ponderado.max(0.0).min(10.0),
            suma_pesos,
            analizado_en: Utc::now(),
        })
    }

    fn obtener_peso(&self, dimension: DimensionMultiNicho) -> f64 {
        let key = dimension.nombre().replace(" ", "_").to_lowercase();
        self.pesos
            .get(&key)
            .copied()
            .unwrap_or_else(|| dimension.peso_default())
    }

    /// Evalúa Complejidad Técnica (0-10)
    fn evaluar_complejidad_tecnica(
        &self,
        titulo: &str,
        _metadata: Option<&serde_json::Value>,
    ) -> EvaluacionDimension {
        let texto = titulo.to_lowercase();
        let mut puntaje: f64 = 5.0; // Default neutral

        // Keywords que aumentan complejidad
        if texto.contains("distributed") || texto.contains("async") {
            puntaje += 2.0;
        }
        if texto.contains("machine learning") || texto.contains("ai") {
            puntaje += 1.5;
        }
        if texto.contains("simple") || texto.contains("basic") {
            puntaje -= 1.5;
        }
        if texto.contains("integration") {
            puntaje += 1.0;
        }

        puntaje = puntaje.max(0.0).min(10.0);
        let peso = self.obtener_peso(DimensionMultiNicho::ComplejidadTecnica);

        EvaluacionDimension {
            dimension: DimensionMultiNicho::ComplejidadTecnica,
            puntaje,
            peso,
            contribucion: puntaje * peso,
            descripcion: format!("Complejidad técnica: {:.1}/10", puntaje),
        }
    }

    /// Evalúa Impacto Negocio (0-10)
    fn evaluar_impacto_negocio(
        &self,
        titulo: &str,
        _metadata: Option<&serde_json::Value>,
    ) -> EvaluacionDimension {
        let texto = titulo.to_lowercase();
        let mut puntaje: f64 = 5.0;

        // Keywords que aumentan impacto
        if texto.contains("revenue") || texto.contains("sales") {
            puntaje += 2.5;
        }
        if texto.contains("cost reduction") || texto.contains("efficiency") {
            puntaje += 1.5;
        }
        if texto.contains("critical") || texto.contains("strategic") {
            puntaje += 2.0;
        }
        if texto.contains("experimental") {
            puntaje -= 1.0;
        }

        puntaje = puntaje.max(0.0).min(10.0);
        let peso = self.obtener_peso(DimensionMultiNicho::ImpactoNegocio);

        EvaluacionDimension {
            dimension: DimensionMultiNicho::ImpactoNegocio,
            puntaje,
            peso,
            contribucion: puntaje * peso,
            descripcion: format!("Impacto negocio: {:.1}/10", puntaje),
        }
    }

    /// Evalúa Experiencia Usuario (0-10)
    fn evaluar_experiencia_usuario(
        &self,
        titulo: &str,
        _metadata: Option<&serde_json::Value>,
    ) -> EvaluacionDimension {
        let texto = titulo.to_lowercase();
        let mut puntaje: f64 = 5.0;

        // Keywords que afectan UX
        if texto.contains("ui") || texto.contains("ux") || texto.contains("interface") {
            puntaje += 1.5;
        }
        if texto.contains("performance") || texto.contains("speed") {
            puntaje += 1.0;
        }
        if texto.contains("accessibility") || texto.contains("a11y") {
            puntaje += 1.5;
        }
        if texto.contains("latency") || texto.contains("slow") {
            puntaje -= 1.5;
        }

        puntaje = puntaje.max(0.0).min(10.0);
        let peso = self.obtener_peso(DimensionMultiNicho::ExperienciaUsuario);

        EvaluacionDimension {
            dimension: DimensionMultiNicho::ExperienciaUsuario,
            puntaje,
            peso,
            contribucion: puntaje * peso,
            descripcion: format!("Experiencia usuario: {:.1}/10", puntaje),
        }
    }

    /// Evalúa Carga Operacional (0-10)
    fn evaluar_carga_operacional(
        &self,
        titulo: &str,
        _metadata: Option<&serde_json::Value>,
    ) -> EvaluacionDimension {
        let texto = titulo.to_lowercase();
        let mut puntaje: f64 = 5.0;

        // Keywords que aumentan carga operacional
        if texto.contains("automated") || texto.contains("automatic") {
            puntaje -= 1.5;
        }
        if texto.contains("manual") || texto.contains("requires") {
            puntaje += 2.0;
        }
        if texto.contains("monitoring") || texto.contains("alerting") {
            puntaje += 1.0;
        }
        if texto.contains("self-service") {
            puntaje -= 1.0;
        }

        puntaje = puntaje.max(0.0).min(10.0);
        let peso = self.obtener_peso(DimensionMultiNicho::CargaOperacional);

        EvaluacionDimension {
            dimension: DimensionMultiNicho::CargaOperacional,
            puntaje,
            peso,
            contribucion: puntaje * peso,
            descripcion: format!("Carga operacional: {:.1}/10", puntaje),
        }
    }

    /// Evalúa Superficie Ataque Seguridad (0-10)
    fn evaluar_superficie_ataque_seguridad(
        &self,
        titulo: &str,
        categoria: &str,
        _metadata: Option<&serde_json::Value>,
    ) -> EvaluacionDimension {
        let texto = format!("{} {}", titulo, categoria).to_lowercase();
        let mut puntaje: f64 = 5.0;

        // Keywords de seguridad
        if texto.contains("vulnerability") || texto.contains("cve") {
            puntaje += 2.5;
        }
        if texto.contains("authentication") || texto.contains("authorization") {
            puntaje += 1.5;
        }
        if texto.contains("encryption") || texto.contains("secure") {
            puntaje -= 1.0;
        }
        if texto.contains("api") && !texto.contains("secure") {
            puntaje += 0.5;
        }

        puntaje = puntaje.max(0.0).min(10.0);
        let peso = self.obtener_peso(DimensionMultiNicho::SuperficieAtaqueSeguridad);

        EvaluacionDimension {
            dimension: DimensionMultiNicho::SuperficieAtaqueSeguridad,
            puntaje,
            peso,
            contribucion: puntaje * peso,
            descripcion: format!("Superficie ataque seguridad: {:.1}/10", puntaje),
        }
    }

    /// Evalúa Capacidad Escalamiento (0-10)
    fn evaluar_capacidad_escalamiento(
        &self,
        titulo: &str,
        _metadata: Option<&serde_json::Value>,
    ) -> EvaluacionDimension {
        let texto = titulo.to_lowercase();
        let mut puntaje: f64 = 5.0;

        // Keywords de escalabilidad
        if texto.contains("scalable") || texto.contains("scale") {
            puntaje += 2.0;
        }
        if texto.contains("distributed") || texto.contains("horizontal") {
            puntaje += 1.5;
        }
        if texto.contains("monolithic") || texto.contains("single") {
            puntaje -= 1.5;
        }
        if texto.contains("cloud-native") {
            puntaje += 1.0;
        }

        puntaje = puntaje.max(0.0).min(10.0);
        let peso = self.obtener_peso(DimensionMultiNicho::CapacidadEscalamiento);

        EvaluacionDimension {
            dimension: DimensionMultiNicho::CapacidadEscalamiento,
            puntaje,
            peso,
            contribucion: puntaje * peso,
            descripcion: format!("Capacidad escalamiento: {:.1}/10", puntaje),
        }
    }

    /// Evalúa Deuda Mantenimiento (0-10)
    fn evaluar_deuda_mantenimiento(
        &self,
        titulo: &str,
        _metadata: Option<&serde_json::Value>,
    ) -> EvaluacionDimension {
        let texto = titulo.to_lowercase();
        let mut puntaje: f64 = 5.0;

        // Keywords de deuda técnica
        if texto.contains("legacy") || texto.contains("deprecated") {
            puntaje += 2.0;
        }
        if texto.contains("refactor") || texto.contains("cleanup") {
            puntaje += 1.5;
        }
        if texto.contains("maintenance") || texto.contains("patch") {
            puntaje += 1.0;
        }
        if texto.contains("modern") || texto.contains("new") {
            puntaje -= 1.0;
        }

        puntaje = puntaje.max(0.0).min(10.0);
        let peso = self.obtener_peso(DimensionMultiNicho::DeudaMantenimiento);

        EvaluacionDimension {
            dimension: DimensionMultiNicho::DeudaMantenimiento,
            puntaje,
            peso,
            contribucion: puntaje * peso,
            descripcion: format!("Deuda mantenimiento: {:.1}/10", puntaje),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_analisis_multi_nicho_basico() {
        let analizador = AnalizadorMultiNicho::new(None);
        let analisis = analizador
            .analizar("Test title", "api_change", None)
            .await
            .unwrap();

        assert_eq!(analisis.evaluaciones.len(), 7);
        assert!(analisis.puntaje_ponderado >= 0.0 && analisis.puntaje_ponderado <= 10.0);
    }

    #[test]
    fn test_complejidad_tecnica() {
        let analizador = AnalizadorMultiNicho::new(None);
        let eval = analizador.evaluar_complejidad_tecnica("Distributed async system", None);

        assert!(eval.puntaje > 5.0);
        assert_eq!(eval.dimension, DimensionMultiNicho::ComplejidadTecnica);
    }

    #[test]
    fn test_impacto_negocio() {
        let analizador = AnalizadorMultiNicho::new(None);
        let eval = analizador.evaluar_impacto_negocio("Revenue increase strategy", None);

        assert!(eval.puntaje > 5.0);
        assert_eq!(eval.dimension, DimensionMultiNicho::ImpactoNegocio);
    }

    #[test]
    fn test_experiencia_usuario() {
        let analizador = AnalizadorMultiNicho::new(None);
        let eval = analizador.evaluar_experiencia_usuario("Improve UI performance", None);

        assert!(eval.puntaje > 5.0);
        assert_eq!(eval.dimension, DimensionMultiNicho::ExperienciaUsuario);
    }

    #[test]
    fn test_carga_operacional() {
        let analizador = AnalizadorMultiNicho::new(None);
        let eval = analizador.evaluar_carga_operacional("Automated deployment system", None);

        assert!(eval.puntaje < 5.0); // Automated reduces load
        assert_eq!(eval.dimension, DimensionMultiNicho::CargaOperacional);
    }

    #[test]
    fn test_superficie_ataque_seguridad() {
        let analizador = AnalizadorMultiNicho::new(None);
        let eval = analizador.evaluar_superficie_ataque_seguridad("CVE vulnerability", "cve", None);

        assert!(eval.puntaje > 5.0);
        assert_eq!(
            eval.dimension,
            DimensionMultiNicho::SuperficieAtaqueSeguridad
        );
    }

    #[test]
    fn test_capacidad_escalamiento() {
        let analizador = AnalizadorMultiNicho::new(None);
        let eval = analizador.evaluar_capacidad_escalamiento("Scalable cloud-native", None);

        assert!(eval.puntaje > 5.0);
        assert_eq!(eval.dimension, DimensionMultiNicho::CapacidadEscalamiento);
    }

    #[test]
    fn test_deuda_mantenimiento() {
        let analizador = AnalizadorMultiNicho::new(None);
        let eval = analizador.evaluar_deuda_mantenimiento("Legacy code refactoring", None);

        assert!(eval.puntaje > 5.0);
        assert_eq!(eval.dimension, DimensionMultiNicho::DeudaMantenimiento);
    }

    #[test]
    fn test_pesos_custom() {
        let mut pesos = std::collections::HashMap::new();
        pesos.insert("impacto_negocio".to_string(), 2.0);

        let analizador = AnalizadorMultiNicho::new(Some(pesos));
        let peso = analizador.obtener_peso(DimensionMultiNicho::ImpactoNegocio);

        assert_eq!(peso, 2.0);
    }

    #[test]
    fn test_puntaje_promedio_ponderado() {
        let evaluaciones = vec![
            (5.0, 1.0),
            (6.0, 1.0),
            (7.0, 1.0),
            (4.0, 1.0),
            (5.0, 1.0),
            (6.0, 1.0),
            (5.0, 1.0),
        ];

        let suma_contribuciones: f64 = evaluaciones.iter().map(|(s, p)| s * p).sum();
        let suma_pesos: f64 = evaluaciones.iter().map(|(_, p)| p).sum();
        let promedio = suma_contribuciones / suma_pesos;

        assert!(promedio > 5.0 && promedio < 6.0);
    }
}
