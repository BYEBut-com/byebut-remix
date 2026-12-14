use thiserror::Error;

/// Errores tipados del motor. Nunca panic por input del usuario.
#[derive(Debug, Error)]
pub enum MathError {
    #[error("vector vacío o longitud inválida: {0}")]
    InvalidLength(&'static str),

    #[error("tamaño excede el límite: {detail}")]
    LimitExceeded { detail: String },

    #[error("parámetros inválidos: {0}")]
    InvalidParams(&'static str),

    #[error("no converge en {max_iter} iteraciones (último loss: {last_loss})")]
    NoConvergence { max_iter: usize, last_loss: f64 },

    #[error("tamaño no soportado (se esperaba potencia de 2): {0}")]
    InvalidSize(usize),

    #[error("matriz singular o mal condicionada")]
    SingularMatrix,

    #[error("división por cero / dominio inválido")]
    DomainError,

    #[error("JSON inválido: {0}")]
    Json(#[from] serde_json::Error),
}

/// Límites duros del motor (espejo de docs/MATH_PRIMITIVES_ENGINE_SPEC.md §4).
pub mod limits {
    pub const MAX_ITER: usize = 10_000;
    pub const MAX_MC_SAMPLES: usize = 1_000_000;
    pub const MAX_FFT_LEN: usize = 1 << 20; // 2^20
    pub const MAX_GENETIC_POP: usize = 10_000;
    pub const MAX_GENETIC_GENS: usize = 10_000;
    pub const MAX_SIGNAL_LEN: usize = 1 << 20;
    pub const MAX_VECTOR_LEN: usize = 1_000_000;
    pub const MAX_TRAJECTORY_STEPS: usize = 1_000_000;
    pub const MAX_CIRCUIT_NODES: usize = 10_000;
}
