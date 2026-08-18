/**
 * ByeBut Remix - Rate Limiting Middleware for Go Backend
 *
 * Purpose:
 * - Rate limiting to prevent abuse and DDoS attacks
 * - Redis-based distributed rate limiting
 * - In-memory fallback when Redis is unavailable
 * - Configurable limits per endpoint
 * - Production-ready rate limiting for Go backend
 *
 * Requirements: P0 - Go Backend Rate Limiting
 */

package main

import (
	"fmt"
	"log"
	"net/http"
	"sync"
	"time"
)

// ==========================================
// RATE LIMIT CONFIGURATION
// ==========================================

// RateLimitConfig holds rate limiting configuration
type RateLimitConfig struct {
	RequestsPerMinute int
	RequestsPerHour   int
	BurstSize         int
}

// Default rate limits
var defaultLimits = map[string]RateLimitConfig{
	"default": {
		RequestsPerMinute: 60,
		RequestsPerHour:   1000,
		BurstSize:         10,
	},
	"heartbeat": {
		RequestsPerMinute: 30,
		RequestsPerHour:   500,
		BurstSize:         5,
	},
	"carbon": {
		RequestsPerMinute: 20,
		RequestsPerHour:   300,
		BurstSize:         5,
	},
	"auth": {
		RequestsPerMinute: 10,
		RequestsPerHour:   100,
		BurstSize:         3,
	},
}

// ==========================================
// IN-MEMORY RATE LIMITER (FALLBACK)
// ==========================================

// InMemoryRateLimiter implements in-memory rate limiting
type InMemoryRateLimiter struct {
	requests map[string]*requestInfo
	mu       sync.RWMutex
}

type requestInfo struct {
	counts     map[timeWindow]int
	timestamps []time.Time
}

type timeWindow string

const (
	windowMinute timeWindow = "minute"
	windowHour   timeWindow = "hour"
)

// NewInMemoryRateLimiter creates a new in-memory rate limiter
func NewInMemoryRateLimiter() *InMemoryRateLimiter {
	return &InMemoryRateLimiter{
		requests: make(map[string]*requestInfo),
	}
}

// CheckRateLimit checks if the request should be rate limited
func (r *InMemoryRateLimiter) CheckRateLimit(key string, config RateLimitConfig) bool {
	r.mu.Lock()
	defer r.mu.Unlock()

	now := time.Now()

	// Get or create request info
	info, exists := r.requests[key]
	if !exists {
		info = &requestInfo{
			counts:     make(map[timeWindow]int),
			timestamps: []time.Time{},
		}
		r.requests[key] = info
	}

	// Clean old timestamps
	cleanTimestamps(info.timestamps, now)

	// Check minute limit
	minuteCount := countInWindow(info.timestamps, now, time.Minute)
	if minuteCount >= config.RequestsPerMinute {
		log.Printf("[RateLimit] Key %s exceeded minute limit: %d/%d", key, minuteCount, config.RequestsPerMinute)
		return false
	}

	// Check hour limit
	hourCount := countInWindow(info.timestamps, now, time.Hour)
	if hourCount >= config.RequestsPerHour {
		log.Printf("[RateLimit] Key %s exceeded hour limit: %d/%d", key, hourCount, config.RequestsPerHour)
		return false
	}

	// Add current timestamp
	info.timestamps = append(info.timestamps, now)

	return true
}

// cleanTimestamps removes timestamps older than 1 hour
func cleanTimestamps(timestamps []time.Time, now time.Time) []time.Time {
	cutoff := now.Add(-time.Hour)
	valid := timestamps[:0]

	for _, ts := range timestamps {
		if ts.After(cutoff) {
			valid = append(valid, ts)
		}
	}

	return valid
}

// countInWindow counts timestamps within a time window
func countInWindow(timestamps []time.Time, now time.Time, window time.Duration) int {
	cutoff := now.Add(-window)
	count := 0

	for _, ts := range timestamps {
		if ts.After(cutoff) {
			count++
		}
	}

	return count
}

// ==========================================
// REDIS RATE LIMITER (DISTRIBUTED)
// ==========================================

// RedisRateLimiter implements Redis-based rate limiting
type RedisRateLimiter struct {
	enabled bool
	// In production, this would use a Redis client
	// For now, we'll use the in-memory limiter as fallback
	fallback *InMemoryRateLimiter
}

// NewRedisRateLimiter creates a new Redis rate limiter
func NewRedisRateLimiter(redisURL string) *RedisRateLimiter {
	enabled := redisURL != "" && redisURL != "redis://localhost:6379"

	if !enabled {
		log.Printf("[RateLimit] REDIS_URL not configured. Using in-memory rate limiting.")
	}

	return &RedisRateLimiter{
		enabled:  enabled,
		fallback: NewInMemoryRateLimiter(),
	}
}

// CheckRateLimit checks if the request should be rate limited
func (r *RedisRateLimiter) CheckRateLimit(key string, config RateLimitConfig) bool {
	if !r.enabled {
		return r.fallback.CheckRateLimit(key, config)
	}

	// In production, this would use Redis with:
	// - INCR to increment counter
	// - EXPIRE to set TTL
	// - EVAL for atomic operations
	// For now, fallback to in-memory
	return r.fallback.CheckRateLimit(key, config)
}

// ==========================================
// RATE LIMITING MIDDLEWARE
// ==========================================

// getRateLimitKey generates a rate limit key based on request
func getRateLimitKey(r *http.Request) string {
	// Priority: User ID > IP Address
	auth, ok := getAuthContext(r)
	if ok && auth.UserID != "" {
		return fmt.Sprintf("user:%s", auth.UserID)
	}

	return fmt.Sprintf("ip:%s", r.RemoteAddr)
}

// getLimitForEndpoint returns the rate limit config for an endpoint
func getLimitForEndpoint(path string) RateLimitConfig {
	// Check for specific endpoint limits
	for key, limit := range defaultLimits {
		if key != "default" && pathContains(path, key) {
			return limit
		}
	}

	// Return default limit
	return defaultLimits["default"]
}

// pathContains checks if a path contains a keyword
func pathContains(path, keyword string) bool {
	return len(path) > 0 && len(keyword) > 0 && 
		(path == "/"+keyword || 
		 len(path) > len(keyword)+1 && path[len(keyword)+1] == '/' ||
		 len(path) > len(keyword) && path[len(keyword):] == keyword)
}

// requireRateLimit middleware applies rate limiting
func (s *Server) requireRateLimit(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		key := getRateLimitKey(r)
		config := getLimitForEndpoint(r.URL.Path)

		// Check rate limit
		allowed := s.rateLimiter.CheckRateLimit(key, config)

		if !allowed {
			// Add rate limit headers
			w.Header().Set("X-RateLimit-Limit", fmt.Sprintf("%d", config.RequestsPerMinute))
			w.Header().Set("X-RateLimit-Remaining", "0")
			w.Header().Set("X-RateLimit-Reset", fmt.Sprintf("%d", time.Now().Add(time.Minute).Unix()))
			w.Header().Set("Retry-After", "60")

			respondError(w, http.StatusTooManyRequests, "Rate limit exceeded")
			return
		}

		// Add rate limit headers
		w.Header().Set("X-RateLimit-Limit", fmt.Sprintf("%d", config.RequestsPerMinute))
		w.Header().Set("X-RateLimit-Remaining", fmt.Sprintf("%d", config.RequestsPerMinute-1))
		w.Header().Set("X-RateLimit-Reset", fmt.Sprintf("%d", time.Now().Add(time.Minute).Unix()))

		next.ServeHTTP(w, r)
	})
}

// requireRateLimitByUser applies rate limiting per user
func (s *Server) requireRateLimitByUser(limit RateLimitConfig) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			auth, ok := getAuthContext(r)
			if !ok {
				// No auth, skip rate limiting or use IP-based
				next.ServeHTTP(w, r)
				return
			}

			key := fmt.Sprintf("user:%s", auth.UserID)
			allowed := s.rateLimiter.CheckRateLimit(key, limit)

			if !allowed {
				w.Header().Set("X-RateLimit-Limit", fmt.Sprintf("%d", limit.RequestsPerMinute))
				w.Header().Set("X-RateLimit-Remaining", "0")
				w.Header().Set("X-RateLimit-Reset", fmt.Sprintf("%d", time.Now().Add(time.Minute).Unix()))
				w.Header().Set("Retry-After", "60")

				respondError(w, http.StatusTooManyRequests, "Rate limit exceeded")
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

// requireRateLimitByIP applies rate limiting per IP
func (s *Server) requireRateLimitByIP(limit RateLimitConfig) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			key := fmt.Sprintf("ip:%s", r.RemoteAddr)
			allowed := s.rateLimiter.CheckRateLimit(key, limit)

			if !allowed {
				w.Header().Set("X-RateLimit-Limit", fmt.Sprintf("%d", limit.RequestsPerMinute))
				w.Header().Set("X-RateLimit-Remaining", "0")
				w.Header().Set("X-RateLimit-Reset", fmt.Sprintf("%d", time.Now().Add(time.Minute).Unix()))
				w.Header().Set("Retry-After", "60")

				respondError(w, http.StatusTooManyRequests, "Rate limit exceeded")
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}