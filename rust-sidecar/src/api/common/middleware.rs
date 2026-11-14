//! Common API Middleware
//!
//! Shared middleware for authentication, rate limiting, logging, etc.

use actix_web::http::{Method, StatusCode};
use actix_web::{dev::Payload, error, Error};
use actix_web::{FromRequest, HttpRequest};
use futures::future::{ready, Ready};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// Rate limiting middleware
pub struct RateLimiter {
    max_requests: u32,
    window: Duration,
    // In production, use Redis or a proper rate limiting store
    request_counts: Arc<std::sync::Mutex<std::collections::HashMap<String, (u32, Instant)>>>,
}

impl RateLimiter {
    pub fn new(max_requests: u32, window_secs: u64) -> Self {
        RateLimiter {
            max_requests,
            window: Duration::from_secs(window_secs),
            request_counts: Arc::new(std::sync::Mutex::new(std::collections::HashMap::new())),
        }
    }

    pub fn check_rate_limit(&self, key: &str) -> bool {
        let mut counts = self
            .request_counts
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let now = Instant::now();

        // Clean up old entries
        counts.retain(|_, (_, timestamp)| now.duration_since(*timestamp) < self.window);

        let (count, _) = counts.entry(key.to_string()).or_insert((0, now));

        if *count >= self.max_requests {
            false
        } else {
            *count += 1;
            true
        }
    }
}

impl FromRequest for RateLimiter {
    type Error = Error;
    type Future = Ready<Result<Self, Self::Error>>;

    fn from_request(_req: &HttpRequest, _: &mut Payload) -> Self::Future {
        ready(Ok(RateLimiter::new(1000, 3600))) // Default: 1000 requests per hour
    }
}

/// Authentication middleware (simplified)
pub struct AuthMiddleware {
    // In production, validate JWT tokens
}

impl Default for AuthMiddleware {
    fn default() -> Self {
        Self::new()
    }
}

impl AuthMiddleware {
    pub fn new() -> Self {
        AuthMiddleware {}
    }
}

impl FromRequest for AuthMiddleware {
    type Error = Error;
    type Future = Ready<Result<Self, Self::Error>>;

    fn from_request(req: &HttpRequest, _: &mut Payload) -> Self::Future {
        // Check for authorization header
        let has_auth = req.headers().contains_key("authorization");

        if !has_auth {
            return ready(Err(error::ErrorUnauthorized(
                "Missing authorization header".to_string(),
            )));
        }

        ready(Ok(AuthMiddleware::new()))
    }
}

/// Request logging middleware
pub struct RequestLogger;

impl RequestLogger {
    pub fn log_request(method: &Method, path: &str, status: StatusCode, duration: Duration) {
        tracing::info!("{} {} - {} - {:?}", method, path, status, duration);
    }
}

impl FromRequest for RequestLogger {
    type Error = Error;
    type Future = Ready<Result<Self, Self::Error>>;

    fn from_request(_req: &HttpRequest, _: &mut Payload) -> Self::Future {
        ready(Ok(RequestLogger))
    }
}
