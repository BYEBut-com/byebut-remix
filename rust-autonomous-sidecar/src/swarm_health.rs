use serde::Serialize;

#[derive(Serialize)]
pub struct HealthReport {
    pub nodes: u32,
    pub up_nodes: u32,
    pub cpu_usage: f32,
    pub memory_usage: f32,
}

pub fn check() -> HealthReport {
    // Simulate health check
    HealthReport {
        nodes: 5,
        up_nodes: 4,
        cpu_usage: 0.75,
        memory_usage: 0.60,
    }
}