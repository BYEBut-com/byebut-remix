//! Architecture Generator - Generate system architectures and designs
//!
//! This system implements:
//! - Automatic architecture generation
use crate::error::Result;
/// - System design based on requirements
/// - Pattern recognition and application
/// - Scalability and performance considerations
/// - Technology stack recommendations
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Architecture specification
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchitectureSpec {
    pub spec_id: String,
    pub project_name: String,
    pub requirements: Requirements,
    pub proposed_architecture: ProposedArchitecture,
    pub technology_stack: TechnologyStack,
    pub design_patterns: Vec<DesignPattern>,
    pub scalability_plan: ScalabilityPlan,
    pub security_considerations: Vec<SecurityConsideration>,
    pub implementation_roadmap: ImplementationRoadmap,
}

/// Requirements
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Requirements {
    pub functional: Vec<String>,
    pub non_functional: NonFunctionalRequirements,
    pub constraints: Vec<String>,
    pub success_criteria: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NonFunctionalRequirements {
    pub performance: PerformanceRequirements,
    pub scalability: ScalabilityRequirements,
    pub availability: AvailabilityRequirements,
    pub security: SecurityRequirements,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceRequirements {
    pub max_response_time_ms: u64,
    pub throughput_rps: u64,
    pub resource_limits: ResourceLimits,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResourceLimits {
    pub max_memory_mb: u64,
    pub max_cpu_percent: f64,
    pub max_storage_gb: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScalabilityRequirements {
    pub expected_users: u64,
    pub growth_rate: f64,
    pub peak_multiplier: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AvailabilityRequirements {
    pub uptime_percentage: f64,
    pub recovery_time_objective: String,
    pub disaster_recovery: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityRequirements {
    pub authentication_required: bool,
    pub encryption_required: bool,
    pub compliance_standards: Vec<String>,
}

/// Proposed architecture
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProposedArchitecture {
    pub architecture_type: ArchitectureType,
    pub components: Vec<ArchitectureComponent>,
    pub data_flow: DataFlow,
    pub deployment_strategy: DeploymentStrategy,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ArchitectureType {
    Monolithic,
    Microservices,
    Serverless,
    EventDriven,
    Hybrid,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchitectureComponent {
    pub component_id: String,
    pub name: String,
    pub component_type: ComponentType,
    pub responsibilities: Vec<String>,
    pub interfaces: Vec<Interface>,
    pub dependencies: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ComponentType {
    Service,
    Database,
    Cache,
    MessageQueue,
    LoadBalancer,
    Gateway,
    Worker,
    Storage,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Interface {
    pub interface_id: String,
    pub interface_type: InterfaceType,
    pub protocol: String,
    pub endpoints: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum InterfaceType {
    REST,
    GraphQL,
    Grpc,
    WebSocket,
    MessageQueue,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataFlow {
    pub flows: Vec<DataFlowPath>,
    pub event_streams: Vec<EventStream>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataFlowPath {
    pub from: String,
    pub to: String,
    pub data_type: String,
    pub frequency: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventStream {
    pub event_type: String,
    pub producers: Vec<String>,
    pub consumers: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentStrategy {
    pub strategy_type: DeploymentType,
    pub infrastructure: Infrastructure,
    pub orchestration: Orchestration,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DeploymentType {
    OnPremise,
    Cloud,
    Hybrid,
    Edge,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Infrastructure {
    pub provider: String,
    pub regions: Vec<String>,
    pub services: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Orchestration {
    pub tool: String,
    pub configuration: String,
}

/// Technology stack
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechnologyStack {
    pub frontend: Vec<Technology>,
    pub backend: Vec<Technology>,
    pub database: Vec<Technology>,
    pub infrastructure: Vec<Technology>,
    pub monitoring: Vec<Technology>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Technology {
    pub name: String,
    pub version: String,
    pub purpose: String,
    pub justification: String,
}

/// Design pattern
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DesignPattern {
    pub pattern_name: String,
    pub pattern_type: PatternType,
    pub application: String,
    pub benefits: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PatternType {
    Creational,
    Structural,
    Behavioral,
    Architectural,
}

/// Scalability plan
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScalabilityPlan {
    pub horizontal_scaling: bool,
    pub vertical_scaling: bool,
    pub caching_strategy: CachingStrategy,
    pub load_balancing: LoadBalancingStrategy,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CachingStrategy {
    None,
    InMemory,
    Distributed,
    CDN,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum LoadBalancingStrategy {
    RoundRobin,
    LeastConnections,
    IPHash,
    Geographic,
}

/// Security consideration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityConsideration {
    pub concern: String,
    pub mitigation: String,
    pub priority: SecurityPriority,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum SecurityPriority {
    Critical,
    High,
    Medium,
    Low,
}

/// Implementation roadmap
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImplementationRoadmap {
    pub phases: Vec<ImplementationPhase>,
    pub milestones: Vec<Milestone>,
    pub estimated_duration_weeks: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImplementationPhase {
    pub phase_id: String,
    pub name: String,
    pub duration_weeks: u32,
    pub deliverables: Vec<String>,
    pub dependencies: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Milestone {
    pub milestone_id: String,
    pub name: String,
    pub target_week: u32,
    pub criteria: Vec<String>,
}

/// Architecture generator
pub struct ArchitectureGenerator {
    pattern_library: HashMap<String, DesignPattern>,
    technology_knowledge: HashMap<String, Technology>,
    architecture_templates: HashMap<String, ArchitectureTemplate>,
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
struct ArchitectureTemplate {
    template_id: String,
    template_type: ArchitectureType,
    base_components: Vec<String>,
    typical_stack: Vec<String>,
}

impl ArchitectureGenerator {
    pub fn new() -> Self {
        let mut generator = Self {
            pattern_library: HashMap::new(),
            technology_knowledge: HashMap::new(),
            architecture_templates: HashMap::new(),
        };
        generator.initialize_knowledge_base();
        generator
    }

    fn initialize_knowledge_base(&mut self) {
        // Design patterns
        self.pattern_library.insert(
            "mvc".to_string(),
            DesignPattern {
                pattern_name: "Model-View-Controller".to_string(),
                pattern_type: PatternType::Architectural,
                application: "Separation of concerns in UI applications".to_string(),
                benefits: vec![
                    "Separation of concerns".to_string(),
                    "Testability".to_string(),
                    "Parallel development".to_string(),
                ],
            },
        );

        self.pattern_library.insert(
            "repository".to_string(),
            DesignPattern {
                pattern_name: "Repository Pattern".to_string(),
                pattern_type: PatternType::Architectural,
                application: "Data access abstraction".to_string(),
                benefits: vec![
                    "Decoupling".to_string(),
                    "Testability".to_string(),
                    "Flexibility".to_string(),
                ],
            },
        );

        // Technology knowledge
        self.technology_knowledge.insert(
            "rust".to_string(),
            Technology {
                name: "Rust".to_string(),
                version: "1.70+".to_string(),
                purpose: "Systems programming".to_string(),
                justification: "Memory safety, performance, modern tooling".to_string(),
            },
        );

        self.technology_knowledge.insert(
            "react".to_string(),
            Technology {
                name: "React".to_string(),
                version: "18+".to_string(),
                purpose: "Frontend framework".to_string(),
                justification: "Component-based, large ecosystem, performance".to_string(),
            },
        );

        // Architecture templates
        self.architecture_templates.insert(
            "microservices".to_string(),
            ArchitectureTemplate {
                template_id: "microservices-template".to_string(),
                template_type: ArchitectureType::Microservices,
                base_components: vec![
                    "api_gateway".to_string(),
                    "service_discovery".to_string(),
                    "load_balancer".to_string(),
                ],
                typical_stack: vec![
                    "docker".to_string(),
                    "kubernetes".to_string(),
                    "grpc".to_string(),
                ],
            },
        );
    }

    /// Generate architecture from requirements
    pub fn generate_architecture(&self, requirements: &Requirements) -> Result<ArchitectureSpec> {
        let architecture_type = self.determine_architecture_type(requirements)?;
        let proposed_architecture =
            self.create_proposed_architecture(&architecture_type, requirements)?;
        let technology_stack = self.recommend_technology_stack(&architecture_type, requirements)?;
        let design_patterns = self.select_design_patterns(&architecture_type, requirements)?;
        let scalability_plan = self.create_scalability_plan(requirements)?;
        let security_considerations = self.identify_security_considerations(requirements)?;
        let implementation_roadmap = self.create_implementation_roadmap(&proposed_architecture)?;

        Ok(ArchitectureSpec {
            spec_id: uuid::Uuid::new_v4().to_string(),
            project_name: "Generated Architecture".to_string(),
            requirements: requirements.clone(),
            proposed_architecture,
            technology_stack,
            design_patterns,
            scalability_plan,
            security_considerations,
            implementation_roadmap,
        })
    }

    /// Determine architecture type based on requirements
    fn determine_architecture_type(&self, requirements: &Requirements) -> Result<ArchitectureType> {
        if requirements.non_functional.scalability.expected_users > 1000000 {
            Ok(ArchitectureType::Microservices)
        } else if requirements.non_functional.performance.max_response_time_ms < 100 {
            Ok(ArchitectureType::Serverless)
        } else if requirements
            .constraints
            .iter()
            .any(|c| c.contains("budget"))
        {
            Ok(ArchitectureType::Monolithic)
        } else {
            Ok(ArchitectureType::Hybrid)
        }
    }

    /// Create proposed architecture
    fn create_proposed_architecture(
        &self,
        arch_type: &ArchitectureType,
        requirements: &Requirements,
    ) -> Result<ProposedArchitecture> {
        let components = self.generate_components(arch_type, requirements)?;
        let data_flow = self.generate_data_flow(&components);
        let deployment_strategy = self.generate_deployment_strategy(arch_type);

        Ok(ProposedArchitecture {
            architecture_type: arch_type.clone(),
            components,
            data_flow,
            deployment_strategy,
        })
    }

    /// Generate architecture components
    fn generate_components(
        &self,
        arch_type: &ArchitectureType,
        _requirements: &Requirements,
    ) -> Result<Vec<ArchitectureComponent>> {
        let mut components = Vec::new();

        match arch_type {
            ArchitectureType::Microservices => {
                components.push(ArchitectureComponent {
                    component_id: "api-gateway".to_string(),
                    name: "API Gateway".to_string(),
                    component_type: ComponentType::Gateway,
                    responsibilities: vec![
                        "Request routing".to_string(),
                        "Authentication".to_string(),
                        "Rate limiting".to_string(),
                    ],
                    interfaces: vec![Interface {
                        interface_id: "public-api".to_string(),
                        interface_type: InterfaceType::REST,
                        protocol: "HTTPS".to_string(),
                        endpoints: vec!["/api/*".to_string()],
                    }],
                    dependencies: vec![],
                });

                components.push(ArchitectureComponent {
                    component_id: "user-service".to_string(),
                    name: "User Service".to_string(),
                    component_type: ComponentType::Service,
                    responsibilities: vec![
                        "User management".to_string(),
                        "Authentication".to_string(),
                        "Authorization".to_string(),
                    ],
                    interfaces: vec![Interface {
                        interface_id: "user-api".to_string(),
                        interface_type: InterfaceType::REST,
                        protocol: "HTTP".to_string(),
                        endpoints: vec!["/users/*".to_string()],
                    }],
                    dependencies: vec!["user-db".to_string()],
                });

                components.push(ArchitectureComponent {
                    component_id: "user-db".to_string(),
                    name: "User Database".to_string(),
                    component_type: ComponentType::Database,
                    responsibilities: vec![
                        "User data storage".to_string(),
                        "Query optimization".to_string(),
                    ],
                    interfaces: vec![],
                    dependencies: vec![],
                });
            }
            ArchitectureType::Monolithic => {
                components.push(ArchitectureComponent {
                    component_id: "app-server".to_string(),
                    name: "Application Server".to_string(),
                    component_type: ComponentType::Service,
                    responsibilities: vec![
                        "Business logic".to_string(),
                        "API endpoints".to_string(),
                        "Data access".to_string(),
                    ],
                    interfaces: vec![Interface {
                        interface_id: "web-api".to_string(),
                        interface_type: InterfaceType::REST,
                        protocol: "HTTP".to_string(),
                        endpoints: vec!["/api/*".to_string()],
                    }],
                    dependencies: vec!["database".to_string()],
                });

                components.push(ArchitectureComponent {
                    component_id: "database".to_string(),
                    name: "Database".to_string(),
                    component_type: ComponentType::Database,
                    responsibilities: vec![
                        "Data storage".to_string(),
                        "Data integrity".to_string(),
                    ],
                    interfaces: vec![],
                    dependencies: vec![],
                });
            }
            _ => {
                components.push(ArchitectureComponent {
                    component_id: "main-service".to_string(),
                    name: "Main Service".to_string(),
                    component_type: ComponentType::Service,
                    responsibilities: vec![
                        "Core functionality".to_string(),
                        "API handling".to_string(),
                    ],
                    interfaces: vec![Interface {
                        interface_id: "api".to_string(),
                        interface_type: InterfaceType::REST,
                        protocol: "HTTP".to_string(),
                        endpoints: vec!["/api/*".to_string()],
                    }],
                    dependencies: vec![],
                });
            }
        }

        Ok(components)
    }

    /// Generate data flow
    fn generate_data_flow(&self, components: &[ArchitectureComponent]) -> DataFlow {
        let flows = components
            .windows(2)
            .map(|pair| DataFlowPath {
                from: pair[0].component_id.clone(),
                to: pair[1].component_id.clone(),
                data_type: "JSON".to_string(),
                frequency: "Real-time".to_string(),
            })
            .collect();

        DataFlow {
            flows,
            event_streams: vec![],
        }
    }

    /// Generate deployment strategy
    fn generate_deployment_strategy(&self, arch_type: &ArchitectureType) -> DeploymentStrategy {
        let (strategy_type, infrastructure) = match arch_type {
            ArchitectureType::Serverless => (
                DeploymentType::Cloud,
                Infrastructure {
                    provider: "AWS Lambda".to_string(),
                    regions: vec!["us-east-1".to_string()],
                    services: vec!["Lambda".to_string(), "API Gateway".to_string()],
                },
            ),
            ArchitectureType::Microservices => (
                DeploymentType::Cloud,
                Infrastructure {
                    provider: "AWS/GCP/Azure".to_string(),
                    regions: vec!["us-east-1".to_string(), "eu-west-1".to_string()],
                    services: vec!["EKS/GKE/AKS".to_string(), "RDS".to_string()],
                },
            ),
            _ => (
                DeploymentType::OnPremise,
                Infrastructure {
                    provider: "Self-hosted".to_string(),
                    regions: vec!["on-premise".to_string()],
                    services: vec!["Docker".to_string(), "Nginx".to_string()],
                },
            ),
        };

        DeploymentStrategy {
            strategy_type,
            infrastructure,
            orchestration: Orchestration {
                tool: "Docker Compose".to_string(),
                configuration: "docker-compose.yml".to_string(),
            },
        }
    }

    /// Recommend technology stack
    fn recommend_technology_stack(
        &self,
        _arch_type: &ArchitectureType,
        _requirements: &Requirements,
    ) -> Result<TechnologyStack> {
        let frontend = vec![
            Technology {
                name: "React".to_string(),
                version: "18+".to_string(),
                purpose: "Frontend framework".to_string(),
                justification: "Component-based architecture, large ecosystem".to_string(),
            },
            Technology {
                name: "TypeScript".to_string(),
                version: "5+".to_string(),
                purpose: "Type safety".to_string(),
                justification: "Prevents runtime errors, better IDE support".to_string(),
            },
        ];

        let backend = vec![
            Technology {
                name: "Rust".to_string(),
                version: "1.70+".to_string(),
                purpose: "Backend services".to_string(),
                justification: "Memory safety, high performance".to_string(),
            },
            Technology {
                name: "Actix-web".to_string(),
                version: "4+".to_string(),
                purpose: "Web framework".to_string(),
                justification: "High performance, async support".to_string(),
            },
        ];

        let database = vec![
            Technology {
                name: "PostgreSQL".to_string(),
                version: "15+".to_string(),
                purpose: "Primary database".to_string(),
                justification: "ACID compliance, JSON support".to_string(),
            },
            Technology {
                name: "Redis".to_string(),
                version: "7+".to_string(),
                purpose: "Caching layer".to_string(),
                justification: "High performance, data structures".to_string(),
            },
        ];

        let infrastructure = vec![
            Technology {
                name: "Docker".to_string(),
                version: "24+".to_string(),
                purpose: "Containerization".to_string(),
                justification: "Consistency across environments".to_string(),
            },
            Technology {
                name: "Kubernetes".to_string(),
                version: "1.28+".to_string(),
                purpose: "Orchestration".to_string(),
                justification: "Scalability, self-healing".to_string(),
            },
        ];

        let monitoring = vec![
            Technology {
                name: "Prometheus".to_string(),
                version: "2.45+".to_string(),
                purpose: "Metrics collection".to_string(),
                justification: "Time-series database, alerting".to_string(),
            },
            Technology {
                name: "Grafana".to_string(),
                version: "10+".to_string(),
                purpose: "Visualization".to_string(),
                justification: "Rich dashboards, alerting".to_string(),
            },
        ];

        Ok(TechnologyStack {
            frontend,
            backend,
            database,
            infrastructure,
            monitoring,
        })
    }

    /// Select design patterns
    fn select_design_patterns(
        &self,
        arch_type: &ArchitectureType,
        _requirements: &Requirements,
    ) -> Result<Vec<DesignPattern>> {
        let mut patterns = Vec::new();

        patterns.push(
            self.pattern_library
                .get("mvc")
                .cloned()
                .expect("design pattern registered in knowledge base"),
        );
        patterns.push(
            self.pattern_library
                .get("repository")
                .cloned()
                .expect("design pattern registered in knowledge base"),
        );

        if matches!(arch_type, ArchitectureType::Microservices) {
            patterns.push(DesignPattern {
                pattern_name: "Circuit Breaker".to_string(),
                pattern_type: PatternType::Architectural,
                application: "Prevent cascading failures".to_string(),
                benefits: vec![
                    "Fault tolerance".to_string(),
                    "System stability".to_string(),
                ],
            });
        }

        Ok(patterns)
    }

    /// Create scalability plan
    fn create_scalability_plan(&self, requirements: &Requirements) -> Result<ScalabilityPlan> {
        Ok(ScalabilityPlan {
            horizontal_scaling: requirements.non_functional.scalability.expected_users > 10000,
            vertical_scaling: requirements.non_functional.performance.max_response_time_ms < 100,
            caching_strategy: if requirements.non_functional.performance.throughput_rps > 1000 {
                CachingStrategy::Distributed
            } else {
                CachingStrategy::InMemory
            },
            load_balancing: LoadBalancingStrategy::RoundRobin,
        })
    }

    /// Identify security considerations
    fn identify_security_considerations(
        &self,
        requirements: &Requirements,
    ) -> Result<Vec<SecurityConsideration>> {
        let mut considerations = Vec::new();

        if requirements.non_functional.security.authentication_required {
            considerations.push(SecurityConsideration {
                concern: "Authentication".to_string(),
                mitigation: "Implement OAuth 2.0 / JWT tokens".to_string(),
                priority: SecurityPriority::Critical,
            });
        }

        if requirements.non_functional.security.encryption_required {
            considerations.push(SecurityConsideration {
                concern: "Data encryption".to_string(),
                mitigation: "TLS 1.3 for transit, AES-256 for at rest".to_string(),
                priority: SecurityPriority::Critical,
            });
        }

        for standard in &requirements.non_functional.security.compliance_standards {
            considerations.push(SecurityConsideration {
                concern: format!("Compliance: {}", standard),
                mitigation: "Implement required controls and audit logging".to_string(),
                priority: SecurityPriority::High,
            });
        }

        Ok(considerations)
    }

    /// Create implementation roadmap
    fn create_implementation_roadmap(
        &self,
        _architecture: &ProposedArchitecture,
    ) -> Result<ImplementationRoadmap> {
        let phases = vec![
            ImplementationPhase {
                phase_id: "phase-1".to_string(),
                name: "Foundation".to_string(),
                duration_weeks: 4,
                deliverables: vec![
                    "Infrastructure setup".to_string(),
                    "Core services".to_string(),
                    "Database schema".to_string(),
                ],
                dependencies: vec![],
            },
            ImplementationPhase {
                phase_id: "phase-2".to_string(),
                name: "Core Features".to_string(),
                duration_weeks: 6,
                deliverables: vec![
                    "API implementation".to_string(),
                    "Authentication".to_string(),
                    "Core business logic".to_string(),
                ],
                dependencies: vec!["phase-1".to_string()],
            },
            ImplementationPhase {
                phase_id: "phase-3".to_string(),
                name: "Advanced Features".to_string(),
                duration_weeks: 8,
                deliverables: vec![
                    "Advanced features".to_string(),
                    "Optimization".to_string(),
                    "Monitoring".to_string(),
                ],
                dependencies: vec!["phase-2".to_string()],
            },
        ];

        let milestones = vec![
            Milestone {
                milestone_id: "mvp".to_string(),
                name: "MVP Release".to_string(),
                target_week: 10,
                criteria: vec!["Core functionality complete".to_string()],
            },
            Milestone {
                milestone_id: "production".to_string(),
                name: "Production Ready".to_string(),
                target_week: 18,
                criteria: vec![
                    "All features complete".to_string(),
                    "Performance targets met".to_string(),
                ],
            },
        ];

        let estimated_duration_weeks = phases.iter().map(|p| p.duration_weeks).sum();

        Ok(ImplementationRoadmap {
            phases,
            milestones,
            estimated_duration_weeks,
        })
    }
}

impl Default for ArchitectureGenerator {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_architecture_generator_creation() {
        let generator = ArchitectureGenerator::new();
        assert!(!generator.pattern_library.is_empty());
    }

    #[test]
    fn test_architecture_generation() {
        let generator = ArchitectureGenerator::new();
        let requirements = Requirements {
            functional: vec!["User management".to_string()],
            non_functional: NonFunctionalRequirements {
                performance: PerformanceRequirements {
                    max_response_time_ms: 200,
                    throughput_rps: 1000,
                    resource_limits: ResourceLimits {
                        max_memory_mb: 512,
                        max_cpu_percent: 80.0,
                        max_storage_gb: 10,
                    },
                },
                scalability: ScalabilityRequirements {
                    expected_users: 10000,
                    growth_rate: 0.1,
                    peak_multiplier: 2.0,
                },
                availability: AvailabilityRequirements {
                    uptime_percentage: 99.9,
                    recovery_time_objective: "1 hour".to_string(),
                    disaster_recovery: true,
                },
                security: SecurityRequirements {
                    authentication_required: true,
                    encryption_required: true,
                    compliance_standards: vec!["GDPR".to_string()],
                },
            },
            constraints: vec![],
            success_criteria: vec![],
        };

        let spec = generator.generate_architecture(&requirements).unwrap();
        assert!(!spec.proposed_architecture.components.is_empty());
    }
}
