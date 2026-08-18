/**
 * ByeBut Remix - Authentication Middleware for Go Backend
 *
 * Purpose:
 * - JWT token validation for API endpoints
 * - User authentication and authorization
 * - Role-based access control (RBAC)
 * - Production-ready security for Go backend
 *
 * Requirements: P0 - Go Backend Authentication
 */

package main

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"strings"

	"github.com/golang-jwt/jwt/v5"
)

// ==========================================
// JWT CONFIGURATION
// ==========================================

// JWTClaims represents the claims in a JWT token
type JWTClaims struct {
	UserID       string   `json:"user_id"`
	Email        string   `json:"email"`
	Roles        []string `json:"roles"`
	Organization string   `json:"organization,omitempty"`
	jwt.RegisteredClaims
}

// AuthContext holds authentication information
type AuthContext struct {
	UserID       string
	Email        string
	Roles        []string
	Organization string
	Token        string
}

// ==========================================
// JWT UTILITIES
// ==========================================

// validateJWT validates a JWT token and returns the claims
func validateJWT(tokenString string, secret string) (*JWTClaims, error) {
	if secret == "" {
		return nil, jwt.ErrSignatureInvalid
	}

	token, err := jwt.ParseWithClaims(tokenString, &JWTClaims{}, func(token *jwt.Token) (interface{}, error) {
		// Validate signing method
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, jwt.ErrSignatureInvalid
		}
		return []byte(secret), nil
	})

	if err != nil {
		return nil, err
	}

	if claims, ok := token.Claims.(*JWTClaims); ok && token.Valid {
		return claims, nil
	}

	return nil, jwt.ErrSignatureInvalid
}

// extractBearerToken extracts the Bearer token from the Authorization header
func extractBearerToken(r *http.Request) string {
	authHeader := r.Header.Get("Authorization")
	if authHeader == "" {
		return ""
	}

	// Expected format: "Bearer <token>"
	parts := strings.Split(authHeader, " ")
	if len(parts) != 2 || parts[0] != "Bearer" {
		return ""
	}

	return parts[1]
}

// ==========================================
// AUTHENTICATION MIDDLEWARE
// ==========================================

// requireAuth middleware requires a valid JWT token
func (s *Server) requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token := extractBearerToken(r)
		if token == "" {
			respondError(w, http.StatusUnauthorized, "Authorization header required")
			return
		}

		claims, err := validateJWT(token, s.config.JWTSecret)
		if err != nil {
			log.Printf("[Auth] Token validation failed: %v", err)
			respondError(w, http.StatusUnauthorized, "Invalid or expired token")
			return
		}

		// Add auth context to request
		authCtx := AuthContext{
			UserID:       claims.UserID,
			Email:        claims.Email,
			Roles:        claims.Roles,
			Organization: claims.Organization,
			Token:        token,
		}

		ctx := context.WithValue(r.Context(), "auth", authCtx)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// optionalAuth middleware adds auth context if token is present, but doesn't require it
func (s *Server) optionalAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token := extractBearerToken(r)
		if token == "" {
			// No token provided, continue without auth
			next.ServeHTTP(w, r)
			return
		}

		claims, err := validateJWT(token, s.config.JWTSecret)
		if err != nil {
			// Invalid token, continue without auth (optional)
			log.Printf("[Auth] Optional auth validation failed: %v", err)
			next.ServeHTTP(w, r)
			return
		}

		// Add auth context to request
		authCtx := AuthContext{
			UserID:       claims.UserID,
			Email:        claims.Email,
			Roles:        claims.Roles,
			Organization: claims.Organization,
			Token:        token,
		}

		ctx := context.WithValue(r.Context(), "auth", authCtx)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// requireRole middleware requires specific role(s)
func (s *Server) requireRole(roles ...string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			auth, ok := r.Context().Value("auth").(AuthContext)
			if !ok {
				respondError(w, http.StatusUnauthorized, "Authentication required")
				return
			}

			// Check if user has any of the required roles
			hasRole := false
			for _, requiredRole := range roles {
				for _, userRole := range auth.Roles {
					if userRole == requiredRole {
						hasRole = true
						break
					}
				}
				if hasRole {
					break
				}
			}

			if !hasRole {
				respondError(w, http.StatusForbidden, "Insufficient permissions")
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

// requireAdmin middleware requires admin role
func (s *Server) requireAdmin(next http.Handler) http.Handler {
	return s.requireRole("admin")(next)
}

// ==========================================
// AUTHENTICATION HELPERS
// ==========================================

// getAuthContext extracts the auth context from the request
func getAuthContext(r *http.Request) (AuthContext, bool) {
	auth, ok := r.Context().Value("auth").(AuthContext)
	return auth, ok
}

// getUserID extracts the user ID from the request
func getUserID(r *http.Request) (string, bool) {
	auth, ok := getAuthContext(r)
	if !ok {
		return "", false
	}
	return auth.UserID, true
}

// getUserEmail extracts the user email from the request
func getUserEmail(r *http.Request) (string, bool) {
	auth, ok := getAuthContext(r)
	if !ok {
		return "", false
	}
	return auth.Email, true
}

// hasRole checks if the authenticated user has a specific role
func hasRole(r *http.Request, role string) bool {
	auth, ok := getAuthContext(r)
	if !ok {
		return false
	}

	for _, userRole := range auth.Roles {
		if userRole == role {
			return true
		}
	}

	return false
}

// ==========================================
// AUTHENTICATION ENDPOINTS
// ==========================================

// handleVerifyToken handles token verification endpoint
func (s *Server) handleVerifyToken(w http.ResponseWriter, r *http.Request) {
	token := extractBearerToken(r)
	if token == "" {
		respondError(w, http.StatusUnauthorized, "Authorization header required")
		return
	}

	claims, err := validateJWT(token, s.config.JWTSecret)
	if err != nil {
		log.Printf("[Auth] Token verification failed: %v", err)
		respondError(w, http.StatusUnauthorized, "Invalid or expired token")
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"valid":        true,
		"user_id":      claims.UserID,
		"email":        claims.Email,
		"roles":        claims.Roles,
		"organization": claims.Organization,
		"expires_at":   claims.ExpiresAt,
	})
}

// handleRefreshToken handles token refresh endpoint
func (s *Server) handleRefreshToken(w http.ResponseWriter, r *http.Request) {
	var request struct {
		RefreshToken string `json:"refresh_token"`
	}

	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if request.RefreshToken == "" {
		respondError(w, http.StatusBadRequest, "refresh_token is required")
		return
	}

	// In production, this would:
	// 1. Validate the refresh token against the database
	// 2. Check if it's not revoked
	// 3. Generate a new access token
	// 4. Return the new token

	// For now, return a mock response
	respondJSON(w, http.StatusOK, map[string]interface{}{
		"message":      "Token refresh not yet implemented",
		"access_token": "",
	})
}
