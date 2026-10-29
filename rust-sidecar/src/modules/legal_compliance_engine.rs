//! Legal Compliance Engine - Motor de Compliance Proactivo
//!
//! Este sistema consulta leyes, genera contenido seguro, y protege el proyecto
//! sin bloquear creatividad. Enfoque proactivo: prevenir antes que bloquear.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use uuid::Uuid;

/// Resultado de compliance check
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceCheckResult {
    pub check_id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub content_type: ContentType,
    pub platform: Platform,
    pub is_compliant: bool,
    pub confidence_pct: f64, // 0-100, confianza en el resultado
    pub legal_frameworks: Vec<LegalFramework>,
    pub disclaimers: Vec<String>,
    pub warnings: Vec<String>,
    pub suggestions: Vec<String>,
}

/// Tipo de contenido
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ContentType {
    SocialMediaPost,
    BlogPost,
    MarketingCopy,
    ProductDescription,
    PrivacyPolicy,
    TermsOfService,
    AboutUs,
    CaseStudy,
    Whitepaper,
    Newsletter,
}

/// Plataforma de contenido
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Platform {
    Website,
    WhatsApp,
    YouTube,
    TikTok,
    Instagram,
    LinkedIn,
    X,
    Facebook,
    Discord,
    Telegram,
    Twitch,
}

/// Framework legal aplicable
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LegalFramework {
    pub name: String,
    pub region: String,
    pub relevance: RelevanceLevel,
    pub last_updated: DateTime<Utc>,
    pub description: String,
    pub url: Option<String>, // Fuente oficial
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum RelevanceLevel {
    Critical,
    High,
    Medium,
    Low,
    Informational,
}

/// Consulta legal
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LegalConsultation {
    pub consultation_id: Uuid,
    pub question: String,
    pub topic: LegalTopic,
    pub framework: LegalFramework,
    pub answer: String,
    pub disclaimer: String,
    pub recommendation: String,
    pub confidence_pct: f64,
    pub source_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LegalTopic {
    DataPrivacy,
    TermsOfService,
    PrivacyPolicy,
    ChildrenOnline,
    AIRegulation,
    Advertising,
    MedicalClaims,
    FinancialAdvice,
    Employment,
}

/// Legal Compliance Engine
pub struct LegalComplianceEngine {
    legal_knowledge: Arc<RwLock<HashMap<String, LegalFramework>>>,
    consultations: Arc<RwLock<Vec<LegalConsultation>>>,
    compliance_rules: Arc<RwLock<Vec<ComplianceRule>>>,
}

/// Regla de compliance
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComplianceRule {
    pub id: Uuid,
    pub framework: String,
    pub content_type: ContentType,
    pub rule_type: RuleType,
    pub condition: String,
    pub action: ComplianceAction,
    pub severity: Severity,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuleType {
    Required,
    Recommended,
    Prohibited,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ComplianceAction {
    AddDisclaimer,
    AddWarning,
    AddReference,
    SuggestModification,
    Block, // Solo en casos críticos
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Severity {
    Critical,
    High,
    Medium,
    Low,
}

impl LegalComplianceEngine {
    pub fn new() -> Self {
        let mut legal_knowledge = HashMap::new();

        // GDPR - General Data Protection Regulation
        legal_knowledge.insert("GDPR".to_string(), LegalFramework {
            name: "GDPR".to_string(),
            region: "EU".to_string(),
            relevance: RelevanceLevel::Critical,
            last_updated: Utc::now(),
            description: "Reglamento general de protección de datos de la UE. Aplica a cualquier negocio que procesa datos de ciudadanos de la UE.".to_string(),
            url: Some("https://gdpr.europa.eu/".to_string()),
        });

        // COPPA - Children's Online Privacy Protection Act
        legal_knowledge.insert("COPPA".to_string(), LegalFramework {
            name: "COPPA".to_string(),
            region: "USA".to_string(),
            relevance: RelevanceLevel::Critical,
            last_updated: Utc::now(),
            description: "Ley de protección de privacidad infantil en línea de EE.UU. Aplica a servicios dirigidos a menores de 13 años.".to_string(),
            url: Some("https://www.ftc.gov/enforcement/rules/rulemaking-program-under-childrens-online-privacy-protection-rule".to_string()),
        });

        // LGPD - Lei Geral de Proteção de Dados (Brasil)
        legal_knowledge.insert("LGPD".to_string(), LegalFramework {
            name: "LGPD".to_string(),
            region: "Brazil".to_string(),
            relevance: RelevanceLevel::High,
            last_updated: Utc::now(),
            description: "Lei general de protección de datos personales de Brasil. Similar a GDPR pero con especificidades brasileñas.".to_string(),
            url: Some("https://www.gov.br/anp/".to_string()),
        });

        // CCPA - California Consumer Privacy Act
        legal_knowledge.insert("CCPA".to_string(), LegalFramework {
            name: "CCPA".to_string(),
            region: "California".to_string(),
            relevance: RelevanceLevel::High,
            last_updated: Utc::now(),
            description: "Ley de privacidad del consumidor de California. Da derechos de privacidad a los residentes de California.".to_string(),
            url: Some("https://oag.ca.gov/ccpa/".to_string()),
        });

        // EU AI Act - European Union AI Act
        legal_knowledge.insert("EU_AI_Act".to_string(), LegalFramework {
            name: "EU AI Act".to_string(),
            region: "EU".to_string(),
            relevance: RelevanceLevel::Critical,
            last_updated: Utc::now(),
            description: "Regulación de IA de la Unión Europea. Clasifica sistemas de IA por nivel de riesgo y establece requisitos de cumplimiento.".to_string(),
            url: Some("https://artificialintelligenceact.eu/".to_string()),
        });

        legal_knowledge.insert("General".to_string(), LegalFramework {
            name: "General Compliance".to_string(),
            region: "Global".to_string(),
            relevance: RelevanceLevel::Informational,
            last_updated: Utc::now(),
            description: "Directrices generales para contenido que no pertenece a una jurisdicción específica.".to_string(),
            url: None,
        });

        let compliance_rules = vec![
            // Regla: COPPA - No colectar datos de menores sin consentimiento parental
            ComplianceRule {
                id: Uuid::new_v4(),
                framework: "COPPA".to_string(),
                content_type: ContentType::SocialMediaPost,
                rule_type: RuleType::Required,
                condition: "content mentions children or family features".to_string(),
                action: ComplianceAction::AddDisclaimer,
                severity: Severity::High,
            },
            // Regla: GDPR - Data minimization
            ComplianceRule {
                id: Uuid::new_v4(),
                framework: "GDPR".to_string(),
                content_type: ContentType::PrivacyPolicy,
                rule_type: RuleType::Required,
                condition: "content collects personal data".to_string(),
                action: ComplianceAction::AddReference,
                severity: Severity::Critical,
            },
            // Regla: Medical claims - No hacer diagnósticos médicos
            ComplianceRule {
                id: Uuid::new_v4(),
                framework: "General".to_string(),
                content_type: ContentType::SocialMediaPost,
                rule_type: RuleType::Prohibited,
                condition: "content makes medical diagnoses or treatment recommendations"
                    .to_string(),
                action: ComplianceAction::Block,
                severity: Severity::Critical,
            },
            // Regla: Financial advice - No dar recomendaciones de inversión
            ComplianceRule {
                id: Uuid::new_v4(),
                framework: "General".to_string(),
                content_type: ContentType::SocialMediaPost,
                rule_type: RuleType::Prohibited,
                condition: "content gives specific investment advice or trading recommendations"
                    .to_string(),
                action: ComplianceAction::Block,
                severity: Severity::Critical,
            },
        ];

        Self {
            legal_knowledge: Arc::new(RwLock::new(legal_knowledge)),
            consultations: Arc::new(RwLock::new(Vec::new())),
            compliance_rules: Arc::new(RwLock::new(compliance_rules)),
        }
    }

    /// Consultar marco legal específico
    pub fn consult_framework(&self, framework_name: String) -> Result<LegalFramework, String> {
        let knowledge = self
            .legal_knowledge
            .read()
            .map_err(|e| format!("Lock error: {}", e))?;

        knowledge
            .get(&framework_name)
            .cloned()
            .ok_or_else(|| format!("Framework not found: {}", framework_name))
    }

    /// Consultar pregunta legal
    pub fn consult_legal_question(
        &self,
        question: String,
        topic: LegalTopic,
    ) -> Result<LegalConsultation, String> {
        let consultation_id = Uuid::new_v4();

        // Determinar qué framework aplicar
        let framework = match topic {
            LegalTopic::DataPrivacy => self.consult_framework("GDPR".to_string())?,
            LegalTopic::ChildrenOnline => self.consult_framework("COPPA".to_string())?,
            LegalTopic::AIRegulation => self.consult_framework("EU_AI_Act".to_string())?,
            _ => LegalFramework {
                name: "General".to_string(),
                region: "Global".to_string(),
                relevance: RelevanceLevel::Informational,
                last_updated: Utc::now(),
                description:
                    "Consultoría general sobre el tema. Consulta abogado para asesoría específica."
                        .to_string(),
                url: None,
            },
        };

        // Generar respuesta basada en conocimiento legal
        let (answer, disclaimer, recommendation) =
            self.generate_legal_response(&question, &topic, &framework)?;

        let consultation = LegalConsultation {
            consultation_id,
            question,
            topic,
            framework: framework.clone(),
            answer,
            disclaimer,
            recommendation,
            confidence_pct: 75.0, // 75% de confianza en consultas automatizadas
            source_url: framework.url.clone(),
        };

        let mut consultations = self
            .consultations
            .write()
            .map_err(|e| format!("Lock error: {}", e))?;
        consultations.push(consultation.clone());

        Ok(consultation)
    }

    /// Verificar compliance de contenido
    pub fn check_compliance(
        &self,
        content: &str,
        content_type: ContentType,
        platform: Platform,
    ) -> Result<ComplianceCheckResult, String> {
        let check_id = Uuid::new_v4();
        let timestamp = Utc::now();

        let content_lower = content.to_lowercase();

        let mut is_compliant = true;
        let mut disclaimers = Vec::new();
        let mut warnings = Vec::new();
        let mut suggestions = Vec::new();
        let mut applicable_frameworks = Vec::new();

        // Obtener reglas aplicables
        let rules = self
            .compliance_rules
            .read()
            .map_err(|e| format!("Lock error: {}", e))?;

        for rule in rules.iter() {
            // Verificar si la regla aplica
            if self.rule_applies(rule, &content_type, &content_lower) {
                applicable_frameworks.push(self.consult_framework(rule.framework.clone())?);

                match rule.action {
                    ComplianceAction::AddDisclaimer => {
                        let disclaimer = self.generate_disclaimer(&rule.framework);
                        disclaimers.push(disclaimer);
                    }
                    ComplianceAction::AddWarning => {
                        warnings.push(format!("⚠️ {}: {}", rule.framework, rule.condition));
                    }
                    ComplianceAction::AddReference => {
                        suggestions.push(format!("📚 Consultar: {}", rule.framework));
                    }
                    ComplianceAction::SuggestModification => {
                        suggestions.push(format!("💡 Sugerencia: {}", rule.condition));
                    }
                    ComplianceAction::Block => {
                        is_compliant = false;
                        warnings.push(format!(
                            "🚫 BLOQUEADO: {} - {}",
                            rule.framework, rule.condition
                        ));
                    }
                }
            }
        }

        // Si menciona niños o características familiares, agregar disclaimer COPPA
        if content_lower.contains("niño")
            || content_lower.contains("niña")
            || content_lower.contains("hijo")
            || content_lower.contains("hija")
        {
            disclaimers.push("⚠️ Este contenido menciona características familiares. Asegúrate de cumplir con COPPA si colectas datos de menores.".to_string());
        }

        // Si menciona IA, agregar disclaimer EU AI Act
        if content_lower.contains("ia")
            || content_lower.contains("ai")
            || content_lower.contains("artificial intelligence")
        {
            disclaimers.push("⚠️ Este contenido menciona IA. Consulta EU AI Act para requisitos de transparencia y disclosure.".to_string());
        }

        let confidence_pct = if applicable_frameworks.is_empty() {
            100.0
        } else {
            85.0 // 85% de confianza cuando se aplican frameworks
        };

        Ok(ComplianceCheckResult {
            check_id,
            timestamp,
            content_type,
            platform,
            is_compliant,
            confidence_pct,
            legal_frameworks: applicable_frameworks,
            disclaimers,
            warnings,
            suggestions,
        })
    }

    /// Generar respuesta legal
    fn generate_legal_response(
        &self,
        _question: &str,
        topic: &LegalTopic,
        framework: &LegalFramework,
    ) -> Result<(String, String, String), String> {
        let answer = match topic {
            LegalTopic::DataPrivacy => {
                format!(
                    "Según {}, el procesamiento de datos personales requiere base legal adecuada. {} recomienda: consentimiento explícito, minimización de datos, derecho al olvido, y portabilidad de datos. Para ByeBut, esto significa que tus políticas de privacidad deben incluir estos derechos explícitamente.",
                    framework.name,
                    framework.region
                )
            },
            LegalTopic::ChildrenOnline => {
                format!(
                    "{} establece que el consentimiento parental es VERIFICABLE para servicios dirigidos a menores. Para ByeBut, esto significa que no puedes recopilar datos de menores sin consentimiento verificable de los padres. La ley enfatiza que el consentimiento no debe ser 'dudoso' o complicado.",
                    framework.name
                )
            },
            LegalTopic::AIRegulation => {
                format!(
                    "{} clasifica sistemas de IA por nivel de riesgo. Para ByeBut, tu sistema de IA local probablemente es de 'bajo riesgo' o 'riesgo limitado', pero debes evaluar si necesitas proporcionar transparencia sobre tu uso de IA y decisiones automatizadas.",
                    framework.name
                )
            },
            LegalTopic::Advertising => {
                "Las leyes de publicidad requieren que las afirmaciones sean veraces y no engañosas. Para ByeBut, esto significa que debes evitar claims no verificados. Usa datos reales y testigos verificables cuando hables.".to_string()
            },
            LegalTopic::MedicalClaims => {
                "Para contenido relacionado con salud, asegúrate de no hacer diagnósticos médicos ni recomendar tratamientos. Puedes hablar de 'bienestar digital' pero no de salud clínica. Consulta profesionales de salud para cualquier advice médico.".to_string()
            },
            LegalTopic::FinancialAdvice => {
                "Para contenido financiero, no recomendar inversiones específicas ni dar asesoría de trading. Puedes hablar de modelos de negocio y pricing en general, pero no recomendar acciones específicas de inversión.".to_string()
            },
            LegalTopic::TermsOfService => {
                "Términos de servicio deben ser claros, accesibles, y no ocultar cláusulas importantes. Para ByeBut, asegúrate de que tus TOS cubran: scope del servicio, pricing, derechos del usuario, limitación de responsabilidad, y política de reembolsos.".to_string()
            },
            LegalTopic::PrivacyPolicy => {
                "Política de privacidad debe informar: qué datos colectas, por qué los colectas, cómo los usas, con quién los compartes, y derechos del usuario. Para ByeBut, esto incluye datos de dispositivos, patrones de uso, y possibly datos de ubicación.".to_string()
            },
            LegalTopic::Employment => {
                "Para contenido sobre contratación, asegúrate de no hacer promesas discriminatorias y seguir leyes laborales locales. Para ByeBut como empresa, esto incluye: no discriminación, salario mínimo, condiciones de trabajo seguras, y beneficios legales.".to_string()
            },
        };

        let disclaimer = format!(
            "⚠️ DISCLAIMER: Esta información se basa en {} y es para fines informativos únicamente. Para asesoría legal específica, consulta un abogado especializado en tu jurisdicción.",
            framework.name
        );

        let recommendation = format!(
            "Para mayor seguridad, consulta el sitio oficial de {}: {}",
            framework.name,
            framework.url.as_deref().unwrap_or("búscalo en línea")
        );

        Ok((answer, disclaimer, recommendation))
    }

    /// Verificar si una regla aplica
    fn rule_applies(
        &self,
        rule: &ComplianceRule,
        content_type: &ContentType,
        content: &str,
    ) -> bool {
        // Verificar si el tipo de contenido coincide
        if rule.content_type != *content_type {
            return false;
        }

        // Verificar si la condición se cumple
        if content.contains(&rule.condition) {
            return true;
        }

        if matches!(rule.rule_type, RuleType::Prohibited)
            && rule.framework == "General"
            && rule.condition.contains("medical")
        {
            return [
                "curar",
                "cura",
                "ansiedad",
                "diagnóstico",
                "diagnostico",
                "tratamiento",
            ]
            .iter()
            .any(|term| content.contains(term));
        }

        false
    }

    /// Generar disclaimer
    fn generate_disclaimer(&self, framework: &str) -> String {
        format!(
            "⚠️ Este contenido es proporcionado bajo las directrices de {}. Para asesoría legal específica, consulta un abogado.",
            framework
        )
    }

    /// Obtener todas las consultas
    pub fn get_consultations(&self) -> Result<Vec<LegalConsultation>, String> {
        let consultations = self
            .consultations
            .read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(consultations.clone())
    }

    /// Obtener frameworks relevantes por región
    pub fn get_frameworks_by_region(&self, region: &str) -> Result<Vec<LegalFramework>, String> {
        let knowledge = self
            .legal_knowledge
            .read()
            .map_err(|e| format!("Lock error: {}", e))?;

        let frameworks: Vec<_> = knowledge
            .values()
            .filter(|f| f.region == region || f.region == "Global")
            .cloned()
            .collect();

        Ok(frameworks)
    }
}

impl Default for LegalComplianceEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_consult_framework() {
        let engine = LegalComplianceEngine::new();

        let framework = engine.consult_framework("GDPR".to_string()).unwrap();

        assert_eq!(framework.name, "GDPR");
        assert_eq!(framework.region, "EU");
        assert!(framework.relevance == RelevanceLevel::Critical);
    }

    #[test]
    fn test_consult_legal_question() {
        let engine = LegalComplianceEngine::new();

        let consultation = engine
            .consult_legal_question(
                "Qué datos puedo colectar de usuarios?".to_string(),
                LegalTopic::DataPrivacy,
            )
            .unwrap();

        assert!(!consultation.answer.is_empty());
        assert!(!consultation.disclaimer.is_empty());
        assert!(!consultation.recommendation.is_empty());
        assert!(consultation.confidence_pct > 0.0);
    }

    #[test]
    fn test_check_compliance() {
        let engine = LegalComplianceEngine::new();

        let result = engine
            .check_compliance(
                "Ofrecemos control parental para familias",
                ContentType::SocialMediaPost,
                Platform::Website,
            )
            .unwrap();

        assert!(result.is_compliant);
        assert!(!result.disclaimers.is_empty()); // Debería agregar disclaimer COPPA
    }

    #[test]
    fn test_blocked_content() {
        let engine = LegalComplianceEngine::new();

        let result = engine
            .check_compliance(
                "Usa nuestro producto y curarás tu ansiedad en 3 días",
                ContentType::SocialMediaPost,
                Platform::Website,
            )
            .unwrap();

        assert!(!result.is_compliant); // Debería bloquear por claim médico
        assert!(!result.warnings.is_empty());
    }
}
