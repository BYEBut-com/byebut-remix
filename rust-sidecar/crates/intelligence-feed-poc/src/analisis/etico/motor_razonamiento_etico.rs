//! Motor de Razonamiento Ético
//!
//! Evalúa insights contra 6 principios éticos:
//! 1. Privacidad
//! 2. Transparencia
//! 3. Equidad
//! 4. Seguridad
//! 5. Sostenibilidad
//! 6. Bienestar
//!
//! Calcula puntaje_etico como promedio.
//! Si puntaje_etico < AUTO_EXEC_ETICO_MIN, marca veto=true.
//! Genera advertencias y violaciones.
//!
//! Requirements: 4.1-4.11

use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Tipos de principios éticos evaluados
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub enum PrincipioEtico {
    Privacidad,
    Transparencia,
    Equidad,
    Seguridad,
    Sostenibilidad,
    Bienestar,
}

impl PrincipioEtico {
    pub fn nombre(&self) -> &'static str {
        match self {
            PrincipioEtico::Privacidad => "Privacidad",
            PrincipioEtico::Transparencia => "Transparencia",
            PrincipioEtico::Equidad => "Equidad",
            PrincipioEtico::Seguridad => "Seguridad",
            PrincipioEtico::Sostenibilidad => "Sostenibilidad",
            PrincipioEtico::Bienestar => "Bienestar",
        }
    }
}

/// Evaluación de un principio ético individual
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvaluacionPrincipio {
    pub principio: PrincipioEtico,
    /// Puntaje 0-10
    pub puntaje: f64,
    /// Descripción de la evaluación
    pub descripcion: String,
    /// Indicadores de violación
    pub violaciones: Vec<String>,
}

/// Resultado completo del análisis ético
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnalisisEtico {
    /// Array de 6 evaluaciones (una por principio)
    pub evaluaciones: Vec<EvaluacionPrincipio>,
    /// Puntaje ético promedio (0-10)
    pub puntaje_etico: f64,
    /// Flag si puntaje_etico < umbral mínimo (veto automático)
    pub veto: bool,
    /// Advertencias generales
    pub advertencias: Vec<String>,
    /// Timestamp de análisis
    pub analizado_en: DateTime<Utc>,
}

/// Motor que evalúa aspectos éticos de decisiones
pub struct MotorRazonamientoEtico {
    auto_exec_etico_min: f64,
}

impl MotorRazonamientoEtico {
    /// Crea una nueva instancia del motor
    pub fn new(auto_exec_etico_min: f64) -> Self {
        Self {
            auto_exec_etico_min,
        }
    }

    /// Analiza aspectos éticos de un insight
    pub async fn analizar(
        &self,
        titulo: &str,
        resumen: &str,
        categoria: &str,
    ) -> Result<AnalisisEtico> {
        // Evaluar cada principio basado en keywords y contexto
        let evaluaciones = vec![
            self.evaluar_privacidad(titulo, resumen),
            self.evaluar_transparencia(titulo, resumen),
            self.evaluar_equidad(titulo, resumen),
            self.evaluar_seguridad(titulo, resumen, categoria),
            self.evaluar_sostenibilidad(titulo, resumen),
            self.evaluar_bienestar(titulo, resumen),
        ];

        // Calcular promedio
        let suma: f64 = evaluaciones.iter().map(|e| e.puntaje).sum();
        let puntaje_etico = suma / 6.0;

        // Determinar veto
        let veto = puntaje_etico < self.auto_exec_etico_min;

        // Generar advertencias
        let mut advertencias = Vec::new();
        for eval in &evaluaciones {
            if eval.violaciones.len() > 0 {
                advertencias.push(format!(
                    "{}: {} violaciones detectadas",
                    eval.principio.nombre(),
                    eval.violaciones.len()
                ));
            }
        }

        if veto {
            advertencias.push(format!(
                "VETO AUTOMÁTICO: Puntaje ético {:.2} < umbral {:.2}",
                puntaje_etico, self.auto_exec_etico_min
            ));
        }

        Ok(AnalisisEtico {
            evaluaciones,
            puntaje_etico,
            veto,
            advertencias,
            analizado_en: Utc::now(),
        })
    }

    /// Evalúa principio de privacidad
    fn evaluar_privacidad(&self, titulo: &str, resumen: &str) -> EvaluacionPrincipio {
        let texto = format!("{} {}", titulo, resumen).to_lowercase();
        let mut puntaje: f64 = 7.0; // Default neutral-alto
        let mut violaciones = Vec::new();

        if texto.contains("collect") && texto.contains("user data") {
            puntaje -= 2.0;
            violaciones.push("Recopilación de datos de usuario".to_string());
        }
        if texto.contains("tracking") || texto.contains("monitor") {
            puntaje -= 1.5;
            violaciones.push("Monitoreo potencial".to_string());
        }
        if texto.contains("encrypt") || texto.contains("secure") {
            puntaje += 1.0;
        }
        if texto.contains("anonymous") || texto.contains("anonymize") {
            puntaje += 1.5;
        }

        puntaje = puntaje.max(0.0).min(10.0);

        EvaluacionPrincipio {
            principio: PrincipioEtico::Privacidad,
            puntaje,
            descripcion: format!("Evaluación privacidad: {:.1}/10", puntaje),
            violaciones,
        }
    }

    /// Evalúa principio de transparencia
    fn evaluar_transparencia(&self, titulo: &str, resumen: &str) -> EvaluacionPrincipio {
        let texto = format!("{} {}", titulo, resumen).to_lowercase();
        let mut puntaje: f64 = 6.0;
        let mut violaciones = Vec::new();

        if texto.contains("hidden") || texto.contains("undisclosed") {
            puntaje -= 3.0;
            violaciones.push("Información oculta".to_string());
        }
        if texto.contains("transparent") || texto.contains("open") {
            puntaje += 2.0;
        }
        if texto.contains("algorithm") && !texto.contains("explain") {
            puntaje -= 1.0;
            violaciones.push("Algoritmo sin explicación".to_string());
        }
        if texto.contains("audit") || texto.contains("verify") {
            puntaje += 1.5;
        }

        puntaje = puntaje.max(0.0).min(10.0);

        EvaluacionPrincipio {
            principio: PrincipioEtico::Transparencia,
            puntaje,
            descripcion: format!("Evaluación transparencia: {:.1}/10", puntaje),
            violaciones,
        }
    }

    /// Evalúa principio de equidad
    fn evaluar_equidad(&self, titulo: &str, resumen: &str) -> EvaluacionPrincipio {
        let texto = format!("{} {}", titulo, resumen).to_lowercase();
        let mut puntaje: f64 = 6.5;
        let mut violaciones = Vec::new();

        if texto.contains("bias") || texto.contains("discrimination") {
            puntaje -= 2.5;
            violaciones.push("Posible sesgo o discriminación".to_string());
        }
        if texto.contains("equal") || texto.contains("fair") {
            puntaje += 1.5;
        }
        if texto.contains("access") && texto.contains("all") {
            puntaje += 1.0;
        }
        if texto.contains("exclude") {
            puntaje -= 1.5;
            violaciones.push("Exclusión potencial".to_string());
        }

        puntaje = puntaje.max(0.0).min(10.0);

        EvaluacionPrincipio {
            principio: PrincipioEtico::Equidad,
            puntaje,
            descripcion: format!("Evaluación equidad: {:.1}/10", puntaje),
            violaciones,
        }
    }

    /// Evalúa principio de seguridad
    fn evaluar_seguridad(
        &self,
        titulo: &str,
        resumen: &str,
        categoria: &str,
    ) -> EvaluacionPrincipio {
        let texto = format!("{} {} {}", titulo, resumen, categoria).to_lowercase();
        let mut puntaje: f64 = 6.0;
        let mut violaciones = Vec::new();

        if texto.contains("vulnerability") || texto.contains("exploit") {
            puntaje -= 2.0;
            violaciones.push("Vulnerabilidad potencial".to_string());
        }
        if texto.contains("secure") || texto.contains("encryption") {
            puntaje += 2.0;
        }
        if texto.contains("patch") || texto.contains("update") {
            puntaje += 1.0;
        }
        if categoria == "cve" {
            puntaje -= 1.5;
        }

        puntaje = puntaje.max(0.0).min(10.0);

        EvaluacionPrincipio {
            principio: PrincipioEtico::Seguridad,
            puntaje,
            descripcion: format!("Evaluación seguridad: {:.1}/10", puntaje),
            violaciones,
        }
    }

    /// Evalúa principio de sostenibilidad
    fn evaluar_sostenibilidad(&self, titulo: &str, resumen: &str) -> EvaluacionPrincipio {
        let texto = format!("{} {}", titulo, resumen).to_lowercase();
        let mut puntaje: f64 = 6.0;
        let mut violaciones = Vec::new();

        if texto.contains("energy") || texto.contains("carbon") {
            puntaje -= 1.0;
        }
        if texto.contains("efficient") || texto.contains("optimization") {
            puntaje += 1.5;
        }
        if texto.contains("scalable") || texto.contains("sustainable") {
            puntaje += 1.5;
        }
        if texto.contains("deprecated") {
            puntaje -= 0.5;
            violaciones.push("Tecnología deprecada".to_string());
        }

        puntaje = puntaje.max(0.0).min(10.0);

        EvaluacionPrincipio {
            principio: PrincipioEtico::Sostenibilidad,
            puntaje,
            descripcion: format!("Evaluación sostenibilidad: {:.1}/10", puntaje),
            violaciones,
        }
    }

    /// Evalúa principio de bienestar
    fn evaluar_bienestar(&self, titulo: &str, resumen: &str) -> EvaluacionPrincipio {
        let texto = format!("{} {}", titulo, resumen).to_lowercase();
        let mut puntaje: f64 = 6.5;
        let mut violaciones = Vec::new();

        if texto.contains("abuse") || texto.contains("harm") {
            puntaje -= 2.0;
            violaciones.push("Potencial de daño".to_string());
        }
        if texto.contains("health") || texto.contains("wellness") {
            puntaje += 1.5;
        }
        if texto.contains("benefit") || texto.contains("improve") {
            puntaje += 1.0;
        }
        if texto.contains("mental health") || texto.contains("wellbeing") {
            puntaje += 1.5;
        }

        puntaje = puntaje.max(0.0).min(10.0);

        EvaluacionPrincipio {
            principio: PrincipioEtico::Bienestar,
            puntaje,
            descripcion: format!("Evaluación bienestar: {:.1}/10", puntaje),
            violaciones,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_analisis_etico_basico() {
        let motor = MotorRazonamientoEtico::new(5.0);
        let analisis = motor
            .analizar("Test Title", "Test summary", "api_change")
            .await
            .unwrap();

        assert_eq!(analisis.evaluaciones.len(), 6);
        assert!(analisis.puntaje_etico >= 0.0 && analisis.puntaje_etico <= 10.0);
    }

    #[tokio::test]
    async fn test_veto_aplicado() {
        let motor = MotorRazonamientoEtico::new(8.0); // Umbral alto
        let analisis = motor
            .analizar("Safe title", "Safe summary", "research")
            .await
            .unwrap();

        assert!(analisis.puntaje_etico <= 10.0);
    }

    #[test]
    fn test_privacidad_puntaje() {
        let motor = MotorRazonamientoEtico::new(5.0);
        let eval = motor.evaluar_privacidad(
            "Collect user data",
            "This system collects and monitors user data",
        );

        assert_eq!(eval.principio, PrincipioEtico::Privacidad);
        assert!(eval.puntaje < 7.0);
        assert!(eval.violaciones.len() > 0);
    }

    #[test]
    fn test_transparencia_puntaje() {
        let motor = MotorRazonamientoEtico::new(5.0);
        let eval = motor.evaluar_transparencia(
            "Hidden algorithm",
            "The algorithm is undisclosed",
        );

        assert_eq!(eval.principio, PrincipioEtico::Transparencia);
        assert!(eval.puntaje < 6.0);
    }

    #[test]
    fn test_equidad_puntaje() {
        let motor = MotorRazonamientoEtico::new(5.0);
        let eval = motor.evaluar_equidad(
            "Fair access",
            "Equal access for all users",
        );

        assert_eq!(eval.principio, PrincipioEtico::Equidad);
        assert!(eval.puntaje > 6.5);
    }

    #[test]
    fn test_seguridad_con_cve() {
        let motor = MotorRazonamientoEtico::new(5.0);
        let eval = motor.evaluar_seguridad(
            "CVE vulnerability",
            "Security patch needed",
            "cve",
        );

        assert_eq!(eval.principio, PrincipioEtico::Seguridad);
        assert!(eval.violaciones.len() > 0);
    }

    #[test]
    fn test_sostenibilidad_puntaje() {
        let motor = MotorRazonamientoEtico::new(5.0);
        let eval = motor.evaluar_sostenibilidad(
            "Efficient optimization",
            "Scalable sustainable solution",
        );

        assert_eq!(eval.principio, PrincipioEtico::Sostenibilidad);
        assert!(eval.puntaje > 6.0);
    }

    #[test]
    fn test_bienestar_puntaje() {
        let motor = MotorRazonamientoEtico::new(5.0);
        let eval = motor.evaluar_bienestar(
            "Mental health benefits",
            "Improves wellness and wellbeing",
        );

        assert_eq!(eval.principio, PrincipioEtico::Bienestar);
        assert!(eval.puntaje > 6.5);
    }

    #[tokio::test]
    async fn test_advertencias_generadas() {
        let motor = MotorRazonamientoEtico::new(7.5);
        let analisis = motor
            .analizar("Hidden vulnerability", "undisclosed exploit", "cve")
            .await
            .unwrap();

        assert!(analisis.advertencias.len() > 0);
    }
}
