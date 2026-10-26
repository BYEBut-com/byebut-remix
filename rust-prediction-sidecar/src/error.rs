use actix_web::{error::ResponseError, http::StatusCode, HttpResponse};
use serde::Serialize;
use std::fmt;

#[derive(Debug)]
pub enum PredictionError {
    Internal(String),
    NotFound(String),
    BadRequest(String),
    Database(String),
}

impl fmt::Display for PredictionError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            PredictionError::Internal(msg) => write!(f, "Internal error: {}", msg),
            PredictionError::NotFound(msg) => write!(f, "Not found: {}", msg),
            PredictionError::BadRequest(msg) => write!(f, "Bad request: {}", msg),
            PredictionError::Database(msg) => write!(f, "Database error: {}", msg),
        }
    }
}

impl std::error::Error for PredictionError {}

#[derive(Serialize)]
pub struct ErrorResponse {
    pub error: String,
    pub message: String,
}

impl ResponseError for PredictionError {
    fn status_code(&self) -> StatusCode {
        match self {
            PredictionError::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
            PredictionError::NotFound(_) => StatusCode::NOT_FOUND,
            PredictionError::BadRequest(_) => StatusCode::BAD_REQUEST,
            PredictionError::Database(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    fn error_response(&self) -> HttpResponse {
        let status = self.status_code();
        let body = ErrorResponse {
            error: status.to_string(),
            message: self.to_string(),
        };

        HttpResponse::build(status).json(body)
    }
}
