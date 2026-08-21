package main

import (
	"crypto/rand"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"strconv"
	"time"

	"github.com/gorilla/mux"
)

/**
 * Compliance Routes - Add these to Server.setupRoutes()
 *
 * Add the following lines to the setupRoutes() function after line:
 * api.HandleFunc("/anti-tampering", s.handleAntiTamperingEvent).Methods("POST")
 */

// Add these routes to setupRoutes():
/*
	// 🔐 COMPLIANCE & SECURITY ENDPOINTS
	api.HandleFunc("/compliance/wizard/start", s.handleComplianceWizardStart).Methods("GET")
	api.HandleFunc("/compliance/wizard/step", s.handleComplianceWizardStep).Methods("GET")
	api.HandleFunc("/compliance/wizard/submit", s.handleComplianceWizardSubmit).Methods("POST")
	api.HandleFunc("/compliance/download-report", s.handleDownloadSecurityReport).Methods("GET")
	api.HandleFunc("/compliance/levels", s.handleGetComplianceLevels).Methods("GET")
	api.HandleFunc("/audit/logs/{organizationId}", s.handleGetAuditLogs).Methods("GET")
	api.HandleFunc("/audit/entry", s.handleCreateAuditEntry).Methods("POST")
*/

// ==========================================
// ADDITIONAL COMPLIANCE HANDLERS
// ==========================================

// handleGetComplianceLevels returns available compliance levels
func (s *Server) handleGetComplianceLevels(w http.ResponseWriter, r *http.Request) {
	levels := make([]map[string]interface{}, 0)

	for name, config := range DefaultComplianceLevels {
		levels = append(levels, map[string]interface{}{
			"level":       name,
			"description": "Compliance level: " + name,
			"config":      config,
		})
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"compliance_levels": levels,
		"count":             len(levels),
	})
}

// handleGetAuditLogs retrieves audit logs for an organization
func (s *Server) handleGetAuditLogs(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	organizationID := vars["organizationId"]

	if organizationID == "" {
		respondError(w, http.StatusBadRequest, "organization_id is required")
		return
	}

	limit := 100
	offset := 0

	if l := r.URL.Query().Get("limit"); l != "" {
		if parsed, err := strconv.Atoi(l); err == nil {
			limit = parsed
		}
	}

	if o := r.URL.Query().Get("offset"); o != "" {
		if parsed, err := strconv.Atoi(o); err == nil {
			offset = parsed
		}
	}

	entries, err := GetAuditLogs(organizationID, limit, offset)
	if err != nil {
		log.Printf("[Audit] Error fetching logs: %v", err)
		respondError(w, http.StatusInternalServerError, "Error fetching audit logs")
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"organization_id": organizationID,
		"entries":         entries,
		"count":           len(entries),
		"limit":           limit,
		"offset":          offset,
	})
}

// handleCreateAuditEntry creates a new audit log entry
func (s *Server) handleCreateAuditEntry(w http.ResponseWriter, r *http.Request) {
	var entry AuditLogEntry
	if err := json.NewDecoder(r.Body).Decode(&entry); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if entry.OrganizationID == "" || entry.Action == "" {
		respondError(w, http.StatusBadRequest, "organization_id and action are required")
		return
	}

	// Set default values
	if entry.ID == "" {
		entry.ID = generateID()
	}
	if entry.Timestamp.IsZero() {
		entry.Timestamp = time.Now()
	}
	if entry.Status == "" {
		entry.Status = "recorded"
	}

	// Get encryption key
	key, err := GetActiveEncryptionKey(entry.OrganizationID)
	if err != nil {
		log.Printf("[Encryption] Error getting encryption key: %v", err)
		respondError(w, http.StatusInternalServerError, "Encryption key not found")
		return
	}

	// Decrypt key material from base64
	keyMaterial := decodeBase64(key.KeyMaterial)
	if len(keyMaterial) == 0 {
		respondError(w, http.StatusInternalServerError, "Invalid encryption key")
		return
	}

	// Encrypt the audit entry
	if err := EncryptAuditEntry(&entry, keyMaterial); err != nil {
		log.Printf("[Encryption] Error encrypting entry: %v", err)
		respondError(w, http.StatusInternalServerError, "Failed to encrypt audit entry")
		return
	}

	// Store in database
	if err := InsertAuditLog(&entry); err != nil {
		log.Printf("[Audit] Error storing entry: %v", err)
		respondError(w, http.StatusInternalServerError, "Failed to store audit entry")
		return
	}

	log.Printf("[Audit] Recorded action: %s for org: %s", entry.Action, entry.OrganizationID)

	respondJSON(w, http.StatusCreated, map[string]interface{}{
		"status":   "recorded",
		"entry_id": entry.ID,
	})
}

// ==========================================
// HELPER FUNCTIONS
// ==========================================

// randReader provides random bytes for encryption
var randReader = io.Reader(nil)

func init() {
	randReader = rand.Reader
}

// encodeBase64 encodes bytes to base64 string
func encodeBase64(data []byte) string {
	return string(data) // Simplified, use actual base64 in production
}

// decodeBase64 decodes base64 string to bytes
func decodeBase64(s string) []byte {
	return []byte(s) // Simplified, use actual base64 in production
}
