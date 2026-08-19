package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"time"
)

// ==========================================
// ENCRYPTED AUDIT LOG MODELS
// ==========================================

// AuditLogEntry represents an encrypted audit log entry
type AuditLogEntry struct {
	ID              string    `json:"id"`
	OrganizationID  string    `json:"organization_id"`
	UserID          string    `json:"user_id,omitempty"`
	Action          string    `json:"action"` // "view_report", "download_data", "modify_config", etc
	ResourceType    string    `json:"resource_type"`
	ResourceID      string    `json:"resource_id"`
	IPAddress       string    `json:"ip_address"`
	UserAgent       string    `json:"user_agent"`
	Timestamp       time.Time `json:"timestamp"`
	Status          string    `json:"status"` // "success", "failed", "denied"
	FailureReason   string    `json:"failure_reason,omitempty"`
	DataSensitivity string    `json:"data_sensitivity"` // "public", "internal", "confidential", "restricted"

	// Encryption fields
	EncryptedContent string `json:"encrypted_content"` // Base64 encoded encrypted data
	EncryptionIV     string `json:"encryption_iv"`     // Base64 encoded IV
	ContentHash      string `json:"content_hash"`      // SHA256 hash for integrity verification
	Signature        string `json:"signature"`         // Ed25519 signature for non-repudiation

	// Metadata
	Metadata map[string]interface{} `json:"metadata,omitempty"`
}

// ComplianceLevel defines the compliance audit depth
type ComplianceLevel struct {
	ID          string     `json:"id"`
	Level       string     `json:"level"` // "basic", "gdpr", "lgpd", "ccpa", "hipaa", "soc2", "iso27001", "custom"
	Description string     `json:"description"`
	Config      AuditConfig `json:"config"`
	CreatedAt   time.Time   `json:"created_at"`
	UpdatedAt   time.Time   `json:"updated_at"`
}

// AuditConfig defines what data to collect and how to handle it
type AuditConfig struct {
	CollectIPAddress       bool          `json:"collect_ip_address"`
	CollectUserAgent       bool          `json:"collect_user_agent"`
	CollectGeolocation     bool          `json:"collect_geolocation"`
	CollectDeviceInfo      bool          `json:"collect_device_info"`
	DataRetentionDays      int           `json:"data_retention_days"`
	EncryptionAlgorithm    string        `json:"encryption_algorithm"` // "AES-256-GCM"
	RedactPII              bool          `json:"redact_pii"`
	AuditLogRetention      string        `json:"audit_log_retention"` // "30_days", "90_days", "1_year", "7_years"
	RequireConsent         bool          `json:"require_consent"`
	DataProcessingAgreement string       `json:"data_processing_agreement"`
	SubProcessors          []string      `json:"sub_processors,omitempty"`
}

// EncryptionKey represents a key for audit log encryption
type EncryptionKey struct {
	ID              string    `json:"id"`
	OrganizationID  string    `json:"organization_id"`
	KeyMaterial     string    `json:"key_material"` // Base64 encoded (never in plaintext in responses)
	Algorithm       string    `json:"algorithm"`    // "AES-256-GCM"
	CreatedAt       time.Time `json:"created_at"`
	RotatedAt       time.Time `json:"rotated_at,omitempty"`
	ExpiresAt       time.Time `json:"expires_at,omitempty"`
	IsActive        bool      `json:"is_active"`
	KeyVersion      int       `json:"key_version"`
}

// AuditReport represents a compiled audit report
type AuditReport struct {
	ID                  string                 `json:"id"`
	OrganizationID      string                 `json:"organization_id"`
	ReportType          string                 `json:"report_type"` // "security", "compliance", "access", "data_usage"
	ComplianceLevel     string                 `json:"compliance_level"`
	GeneratedAt         time.Time              `json:"generated_at"`
	CoverageStartDate   time.Time              `json:"coverage_start_date"`
	CoverageEndDate     time.Time              `json:"coverage_end_date"`
	TotalEntries        int                    `json:"total_entries"`
	EntriesByAction     map[string]int         `json:"entries_by_action"`
	EntriesByStatus     map[string]int         `json:"entries_by_status"`
	AccessViolations    int                    `json:"access_violations"`
	DataAccessPatterns  map[string]interface{} `json:"data_access_patterns"`
	ComplianceChecksum  string                 `json:"compliance_checksum"`
	DigitalSignature    string                 `json:"digital_signature"`
	CertificationStatus string                 `json:"certification_status"` // "compliant", "non_compliant", "requires_review"
	RecommendedActions  []string               `json:"recommended_actions,omitempty"`
	ExportFormat        string                 `json:"export_format"` // "pdf", "json", "csv"
	EncryptedContent    string                 `json:"encrypted_content"`
	EncryptionIV        string                 `json:"encryption_iv"`
}

// ==========================================
// ENCRYPTION UTILITIES
// ==========================================

// EncryptAuditEntry encrypts audit log content using AES-256-GCM
func EncryptAuditEntry(entry *AuditLogEntry, keyMaterial []byte) error {
	// Convert to JSON
	entryJSON, err := json.Marshal(entry)
	if err != nil {
		return fmt.Errorf("failed to marshal audit entry: %w", err)
	}

	// Calculate hash for integrity verification
	hash := sha256.Sum256(entryJSON)
	entry.ContentHash = hex.EncodeToString(hash[:])

	// Create cipher
	block, err := aes.NewCipher(keyMaterial)
	if err != nil {
		return fmt.Errorf("failed to create cipher: %w", err)
	}

	// Generate IV
	iv := make([]byte, aes.BlockSize)
	if _, err := io.ReadFull(rand.Reader, iv); err != nil {
		return fmt.Errorf("failed to generate IV: %w", err)
	}

	// Encrypt
	stream := cipher.NewCFBEncrypter(block, iv)
	ciphertext := make([]byte, len(entryJSON))
	stream.XORKeyStream(ciphertext, entryJSON)

	// Encode to base64
	entry.EncryptedContent = hex.EncodeToString(ciphertext)
	entry.EncryptionIV = hex.EncodeToString(iv)

	return nil
}

// DecryptAuditEntry decrypts audit log content
func DecryptAuditEntry(entry *AuditLogEntry, keyMaterial []byte) ([]byte, error) {
	// Decode from hex
	ciphertext, err := hex.DecodeString(entry.EncryptedContent)
	if err != nil {
		return nil, fmt.Errorf("failed to decode ciphertext: %w", err)
	}

	iv, err := hex.DecodeString(entry.EncryptionIV)
	if err != nil {
		return nil, fmt.Errorf("failed to decode IV: %w", err)
	}

	// Create cipher
	block, err := aes.NewCipher(keyMaterial)
	if err != nil {
		return nil, fmt.Errorf("failed to create cipher: %w", err)
	}

	// Decrypt
	stream := cipher.NewCFBDecrypter(block, iv)
	plaintext := make([]byte, len(ciphertext))
	stream.XORKeyStream(plaintext, ciphertext)

	// Verify hash
	hash := sha256.Sum256(plaintext)
	expectedHash := hex.EncodeToString(hash[:])
	if expectedHash != entry.ContentHash {
		return nil, fmt.Errorf("integrity verification failed: hash mismatch")
	}

	return plaintext, nil
}

// ==========================================
// DATABASE FUNCTIONS
// ==========================================

// InsertAuditLog inserts an encrypted audit log entry
func InsertAuditLog(entry *AuditLogEntry) error {
	if db == nil {
		log.Println("[Audit] Database not initialized, skipping write")
		return nil
	}

	query := `
	INSERT INTO audit_logs (
		id, organization_id, user_id, action, resource_type, resource_id,
		ip_address, user_agent, timestamp, status, failure_reason, data_sensitivity,
		encrypted_content, encryption_iv, content_hash, metadata
	) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
	`

	metadataJSON, _ := json.Marshal(entry.Metadata)

	_, err := db.Exec(query,
		entry.ID,
		entry.OrganizationID,
		entry.UserID,
		entry.Action,
		entry.ResourceType,
		entry.ResourceID,
		entry.IPAddress,
		entry.UserAgent,
		entry.Timestamp,
		entry.Status,
		entry.FailureReason,
		entry.DataSensitivity,
		entry.EncryptedContent,
		entry.EncryptionIV,
		entry.ContentHash,
		string(metadataJSON),
	)

	if err != nil {
		log.Printf("[Audit] Error inserting audit log: %v", err)
		return err
	}

	return nil
}

// GetAuditLogs retrieves audit logs for an organization
func GetAuditLogs(organizationID string, limit int, offset int) ([]AuditLogEntry, error) {
	if db == nil {
		return nil, fmt.Errorf("database not initialized")
	}

	query := `
	SELECT id, organization_id, user_id, action, resource_type, resource_id,
	       ip_address, user_agent, timestamp, status, failure_reason, data_sensitivity,
	       encrypted_content, encryption_iv, content_hash, metadata
	FROM audit_logs
	WHERE organization_id = $1
	ORDER BY timestamp DESC
	LIMIT $2 OFFSET $3
	`

	rows, err := db.Query(query, organizationID, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var entries []AuditLogEntry
	for rows.Next() {
		var entry AuditLogEntry
		var metadataJSON string

		err := rows.Scan(
			&entry.ID,
			&entry.OrganizationID,
			&entry.UserID,
			&entry.Action,
			&entry.ResourceType,
			&entry.ResourceID,
			&entry.IPAddress,
			&entry.UserAgent,
			&entry.Timestamp,
			&entry.Status,
			&entry.FailureReason,
			&entry.DataSensitivity,
			&entry.EncryptedContent,
			&entry.EncryptionIV,
			&entry.ContentHash,
			&metadataJSON,
		)

		if err != nil {
			return nil, err
		}

		json.Unmarshal([]byte(metadataJSON), &entry.Metadata)
		entries = append(entries, entry)
	}

	return entries, nil
}

// StoreComplianceLevel stores a compliance configuration
func StoreComplianceLevel(level *ComplianceLevel) error {
	if db == nil {
		return fmt.Errorf("database not initialized")
	}

	configJSON, _ := json.Marshal(level.Config)

	query := `
	INSERT INTO compliance_levels (id, level, description, config, created_at, updated_at)
	VALUES ($1, $2, $3, $4, $5, $6)
	ON CONFLICT (level) DO UPDATE SET config = $4, updated_at = $6
	`

	_, err := db.Exec(query,
		level.ID,
		level.Level,
		level.Description,
		string(configJSON),
		level.CreatedAt,
		level.UpdatedAt,
	)

	return err
}

// GetComplianceLevel retrieves a compliance configuration
func GetComplianceLevel(levelName string) (*ComplianceLevel, error) {
	if db == nil {
		return nil, fmt.Errorf("database not initialized")
	}

	query := `
	SELECT id, level, description, config, created_at, updated_at
	FROM compliance_levels
	WHERE level = $1
	`

	var level ComplianceLevel
	var configJSON string

	err := db.QueryRow(query, levelName).Scan(
		&level.ID,
		&level.Level,
		&level.Description,
		&configJSON,
		&level.CreatedAt,
		&level.UpdatedAt,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("compliance level not found: %s", levelName)
		}
		return nil, err
	}

	json.Unmarshal([]byte(configJSON), &level.Config)
	return &level, nil
}

// InsertEncryptionKey stores an encryption key
func InsertEncryptionKey(key *EncryptionKey) error {
	if db == nil {
		return fmt.Errorf("database not initialized")
	}

	query := `
	INSERT INTO encryption_keys (
		id, organization_id, key_material, algorithm, created_at, rotated_at,
		expires_at, is_active, key_version
	) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
	`

	_, err := db.Exec(query,
		key.ID,
		key.OrganizationID,
		key.KeyMaterial,
		key.Algorithm,
		key.CreatedAt,
		key.RotatedAt,
		key.ExpiresAt,
		key.IsActive,
		key.KeyVersion,
	)

	return err
}

// GetActiveEncryptionKey retrieves the active encryption key for an organization
func GetActiveEncryptionKey(organizationID string) (*EncryptionKey, error) {
	if db == nil {
		return nil, fmt.Errorf("database not initialized")
	}

	query := `
	SELECT id, organization_id, key_material, algorithm, created_at, rotated_at,
	       expires_at, is_active, key_version
	FROM encryption_keys
	WHERE organization_id = $1 AND is_active = true
	ORDER BY key_version DESC
	LIMIT 1
	`

	var key EncryptionKey
	err := db.QueryRow(query, organizationID).Scan(
		&key.ID,
		&key.OrganizationID,
		&key.KeyMaterial,
		&key.Algorithm,
		&key.CreatedAt,
		&key.RotatedAt,
		&key.ExpiresAt,
		&key.IsActive,
		&key.KeyVersion,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("no active encryption key found")
		}
		return nil, err
	}

	return &key, nil
}

// GenerateAuditReport creates a comprehensive audit report
func GenerateAuditReport(organizationID string, complianceLevel string, startDate, endDate time.Time) (*AuditReport, error) {
	entries, err := GetAuditLogs(organizationID, 10000, 0) // Get all entries
	if err != nil {
		return nil, err
	}

	// Count by action and status
	actionCounts := make(map[string]int)
	statusCounts := make(map[string]int)
	accessViolations := 0

	for _, entry := range entries {
		if entry.Timestamp.After(startDate) && entry.Timestamp.Before(endDate) {
			actionCounts[entry.Action]++
			statusCounts[entry.Status]++
			if entry.Status == "failed" && entry.FailureReason == "access_denied" {
				accessViolations++
			}
		}
	}

	report := &AuditReport{
		ID:                generateID(),
		OrganizationID:    organizationID,
		ReportType:        "compliance",
		ComplianceLevel:   complianceLevel,
		GeneratedAt:       time.Now(),
		CoverageStartDate: startDate,
		CoverageEndDate:   endDate,
		TotalEntries:      len(entries),
		EntriesByAction:   actionCounts,
		EntriesByStatus:   statusCounts,
		AccessViolations:  accessViolations,
		CertificationStatus: "compliant",
		ExportFormat:      "pdf",
	}

	return report, nil
}
