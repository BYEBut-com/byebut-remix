//! Centralized Security & Rate Limiting Middleware
//!
//! Single source of truth for all security rules across all endpoints
//! Simplified version compatible with current Actix versions

use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

/// Rate limiter - centralized rate limiting for all endpoints
pub struct RateLimiter {
    requests: Arc<RwLock<HashMap<String, Vec<Instant>>>>,
    limits: Arc<RwLock<HashMap<String, RateLimit>>>,
}

#[derive(Clone)]
pub struct RateLimit {
    pub max_requests: u32,
    pub window: Duration,
}

impl Default for RateLimiter {
    fn default() -> Self {
        Self::new()
    }
}

impl RateLimiter {
    pub fn new() -> Self {
        let mut limits = HashMap::new();

        // Default limits
        limits.insert(
            "default".to_string(),
            RateLimit {
                max_requests: 100,
                window: Duration::from_secs(60),
            },
        );

        // Auth endpoints (stricter)
        limits.insert(
            "auth".to_string(),
            RateLimit {
                max_requests: 5,
                window: Duration::from_secs(60),
            },
        );

        // API endpoints
        limits.insert(
            "api".to_string(),
            RateLimit {
                max_requests: 200,
                window: Duration::from_secs(60),
            },
        );

        Self {
            requests: Arc::new(RwLock::new(HashMap::new())),
            limits: Arc::new(RwLock::new(limits)),
        }
    }

    /// Check if request is allowed
    pub fn check_rate_limit(&self, key: &str, category: &str) -> bool {
        let limits = self.limits.read().unwrap_or_else(|e| e.into_inner());
        let limit = limits
            .get(category)
            .unwrap_or_else(|| limits.get("default").expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"));

        let mut requests = self.requests.write().unwrap_or_else(|e| e.into_inner());
        let now = Instant::now();

        let user_requests = requests.entry(key.to_string()).or_default();

        // Remove old requests outside the window
        user_requests.retain(|&time| now.duration_since(time) < limit.window);

        // Check if under limit
        if user_requests.len() < limit.max_requests as usize {
            user_requests.push(now);
            true
        } else {
            false
        }
    }

    /// Set custom limit for a category
    pub fn set_limit(&self, category: String, limit: RateLimit) {
        let mut limits = self.limits.write().unwrap_or_else(|e| e.into_inner());
        limits.insert(category, limit);
    }
}

/// IP blocker - blocks suspicious IPs
pub struct IpBlocker {
    blocked_ips: Arc<RwLock<HashMap<String, BlockedIp>>>,
}

#[derive(Clone)]
pub struct BlockedIp {
    pub reason: String,
    pub blocked_at: Instant,
    pub expires_at: Option<Instant>,
}

impl Default for IpBlocker {
    fn default() -> Self {
        Self::new()
    }
}

impl IpBlocker {
    pub fn new() -> Self {
        Self {
            blocked_ips: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Block an IP
    pub fn block_ip(&self, ip: String, reason: String, duration: Option<Duration>) {
        let now = Instant::now();
        let expires_at = duration.map(|d| now + d);

        let mut blocked = self.blocked_ips.write().unwrap_or_else(|e| e.into_inner());
        blocked.insert(
            ip,
            BlockedIp {
                reason,
                blocked_at: now,
                expires_at,
            },
        );
    }

    /// Check if IP is blocked
    pub fn is_blocked(&self, ip: &str) -> bool {
        let blocked = self.blocked_ips.read().unwrap_or_else(|e| e.into_inner());

        if let Some(blocked_ip) = blocked.get(ip) {
            // Check if expired
            if let Some(expires_at) = blocked_ip.expires_at {
                if Instant::now() > expires_at {
                    return false;
                }
            }
            return true;
        }

        false
    }

    /// Unblock an IP
    pub fn unblock_ip(&self, ip: &str) {
        let mut blocked = self.blocked_ips.write().unwrap_or_else(|e| e.into_inner());
        blocked.remove(ip);
    }
}

/// Security configuration
pub struct SecurityConfig {
    pub rate_limiter: Arc<RateLimiter>,
    pub ip_blocker: Arc<IpBlocker>,
}

impl SecurityConfig {
    pub fn new() -> Self {
        Self {
            rate_limiter: Arc::new(RateLimiter::new()),
            ip_blocker: Arc::new(IpBlocker::new()),
        }
    }
}

impl Default for SecurityConfig {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_rate_limiting() {
        let limiter = RateLimiter::new();

        // First 5 requests should succeed
        for i in 0..5 {
            assert!(
                limiter.check_rate_limit("test", "auth"),
                "Request {} should succeed",
                i
            );
        }

        // 6th request should fail (limit is 5 for auth)
        assert!(
            !limiter.check_rate_limit("test", "auth"),
            "6th request should fail"
        );
    }

    #[test]
    fn test_ip_blocking() {
        let blocker = IpBlocker::new();

        assert!(!blocker.is_blocked("127.0.0.1"));

        blocker.block_ip("127.0.0.1".to_string(), "test".to_string(), None);
        assert!(blocker.is_blocked("127.0.0.1"));

        blocker.unblock_ip("127.0.0.1");
        assert!(!blocker.is_blocked("127.0.0.1"));
    }
}
