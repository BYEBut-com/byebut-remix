package main

import (
	"encoding/json"
	"log"
	"net/http"
	"time"
)

// ==========================================
// COMPLIANCE CONFIGURATION WIZARD HANDLERS
// ==========================================

// ComplianceWizardStep represents a step in the configuration wizard
type ComplianceWizardStep struct {
	StepNumber  int           `json:"step_number"`
	StepName    string        `json:"step_name"`
	Title       string        `json:"title"`
	Description string        `json:"description"`
	Fields      []WizardField `json:"fields"`
	Navigation  struct {
		Next     bool `json:"next"`
		Previous bool `json:"previous"`
	} `json:"navigation"`
}

// WizardField represents a form field in the wizard
type WizardField struct {
	FieldName     string        `json:"field_name"`
	FieldType     string        `json:"field_type"` // "text", "select", "password", "checkbox", "textarea"
	Label         string        `json:"label"`
	Required      bool          `json:"required"`
	Placeholder   string        `json:"placeholder,omitempty"`
	Options       []FieldOption `json:"options,omitempty"`
	Validation    string        `json:"validation,omitempty"` // "email", "url", "apikey", etc
	HelpText      string        `json:"help_text,omitempty"`
	SensitiveData bool          `json:"sensitive_data"` // Won't be logged
}

// FieldOption represents an option for select fields
type FieldOption struct {
	Value       string `json:"value"`
	Label       string `json:"label"`
	Description string `json:"description,omitempty"`
}

// ComplianceWizardSubmission represents the user's wizard submission
type ComplianceWizardSubmission struct {
	OrganizationID          string                 `json:"organization_id"`
	ComplianceLevel         string                 `json:"compliance_level"`  // "basic", "gdpr", "lgpd", "ccpa", "hipaa", "soc2", "iso27001"
	APIKey                  string                 `json:"api_key,omitempty"` // For external compliance services
	APISecret               string                 `json:"api_secret,omitempty"`
	DataRetention           int                    `json:"data_retention"` // Days
	DataProcessingAgreement string                 `json:"data_processing_agreement,omitempty"`
	SubProcessors           []string               `json:"sub_processors,omitempty"`
	AuditConfig             AuditConfig            `json:"audit_config"`
	ComplianceCheckbox      bool                   `json:"compliance_checkbox"` // Accept compliance terms
	Metadata                map[string]interface{} `json:"metadata,omitempty"`
}

// ComplianceWizardResponse represents the wizard state
type ComplianceWizardResponse struct {
	CurrentStep int                  `json:"current_step"`
	TotalSteps  int                  `json:"total_steps"`
	StepData    ComplianceWizardStep `json:"step_data"`
	Progress    float64              `json:"progress"` // 0.0-1.0
}

// DefaultComplianceLevels defines compliance templates
var DefaultComplianceLevels = map[string]AuditConfig{
	"basic": {
		CollectIPAddress:    false,
		CollectUserAgent:    false,
		CollectGeolocation:  false,
		CollectDeviceInfo:   false,
		DataRetentionDays:   30,
		EncryptionAlgorithm: "AES-256-GCM",
		RedactPII:           true,
		AuditLogRetention:   "30_days",
		RequireConsent:      false,
	},
	"gdpr": {
		CollectIPAddress:        true,
		CollectUserAgent:        true,
		CollectGeolocation:      true,
		CollectDeviceInfo:       true,
		DataRetentionDays:       90,
		EncryptionAlgorithm:     "AES-256-GCM",
		RedactPII:               false,
		AuditLogRetention:       "1_year",
		RequireConsent:          true,
		DataProcessingAgreement: "https://example.com/dpa",
	},
	"lgpd": {
		CollectIPAddress:        true,
		CollectUserAgent:        true,
		CollectGeolocation:      false, // LGPD stricter on location
		CollectDeviceInfo:       true,
		DataRetentionDays:       365,
		EncryptionAlgorithm:     "AES-256-GCM",
		RedactPII:               false,
		AuditLogRetention:       "1_year",
		RequireConsent:          true,
		DataProcessingAgreement: "https://example.com/lgpd-dpa",
	},
	"ccpa": {
		CollectIPAddress:        true,
		CollectUserAgent:        true,
		CollectGeolocation:      true,
		CollectDeviceInfo:       true,
		DataRetentionDays:       45,
		EncryptionAlgorithm:     "AES-256-GCM",
		RedactPII:               false,
		AuditLogRetention:       "90_days",
		RequireConsent:          true,
		DataProcessingAgreement: "https://example.com/ccpa-privacy",
	},
	"hipaa": {
		CollectIPAddress:        true,
		CollectUserAgent:        true,
		CollectGeolocation:      true,
		CollectDeviceInfo:       true,
		DataRetentionDays:       2555, // 7 years
		EncryptionAlgorithm:     "AES-256-GCM",
		RedactPII:               false,
		AuditLogRetention:       "7_years",
		RequireConsent:          true,
		DataProcessingAgreement: "https://example.com/hipaa-baa",
	},
	"soc2": {
		CollectIPAddress:        true,
		CollectUserAgent:        true,
		CollectGeolocation:      true,
		CollectDeviceInfo:       true,
		DataRetentionDays:       180,
		EncryptionAlgorithm:     "AES-256-GCM",
		RedactPII:               false,
		AuditLogRetention:       "1_year",
		RequireConsent:          true,
		DataProcessingAgreement: "https://example.com/soc2-agreement",
	},
	"iso27001": {
		CollectIPAddress:        true,
		CollectUserAgent:        true,
		CollectGeolocation:      true,
		CollectDeviceInfo:       true,
		DataRetentionDays:       365,
		EncryptionAlgorithm:     "AES-256-GCM",
		RedactPII:               false,
		AuditLogRetention:       "1_year",
		RequireConsent:          true,
		DataProcessingAgreement: "https://example.com/iso27001-agreement",
	},
}

// ==========================================
// WIZARD HANDLERS
// ==========================================

// handleComplianceWizardStart begins the compliance configuration wizard
func (s *Server) handleComplianceWizardStart(w http.ResponseWriter, r *http.Request) {
	// Step 1: Select compliance level
	step := ComplianceWizardStep{
		StepNumber:  1,
		StepName:    "select_compliance",
		Title:       "Select Your Compliance Level",
		Description: "Choose the compliance framework that applies to your organization",
		Fields: []WizardField{
			{
				FieldName: "compliance_level",
				FieldType: "select",
				Label:     "Compliance Level",
				Required:  true,
				HelpText:  "Select the primary compliance framework for your audit",
				Options: []FieldOption{
					{Value: "basic", Label: "Basic (No compliance)", Description: "Standard audit configuration"},
					{Value: "gdpr", Label: "GDPR (EU)", Description: "General Data Protection Regulation"},
					{Value: "lgpd", Label: "LGPD (Brazil)", Description: "Lei Geral de Proteção de Dados"},
					{Value: "ccpa", Label: "CCPA (California)", Description: "California Consumer Privacy Act"},
					{Value: "hipaa", Label: "HIPAA (Healthcare)", Description: "Health Insurance Portability and Accountability Act"},
					{Value: "soc2", Label: "SOC 2 (Enterprise)", Description: "Service Organization Control 2"},
					{Value: "iso27001", Label: "ISO 27001", Description: "Information Security Management"},
				},
			},
			{
				FieldName:   "organization_id",
				FieldType:   "text",
				Label:       "Organization ID",
				Required:    true,
				Placeholder: "org_123456",
				Validation:  "required",
				HelpText:    "Unique identifier for your organization",
			},
		},
		Navigation: struct {
			Next     bool `json:"next"`
			Previous bool `json:"previous"`
		}{Next: true, Previous: false},
	}

	response := ComplianceWizardResponse{
		CurrentStep: 1,
		TotalSteps:  4,
		StepData:    step,
		Progress:    0.25,
	}

	respondJSON(w, http.StatusOK, response)
}

// handleComplianceWizardStep handles each wizard step
func (s *Server) handleComplianceWizardStep(w http.ResponseWriter, r *http.Request) {
	stepNumber := r.URL.Query().Get("step")
	if stepNumber == "" {
		stepNumber = "1"
	}

	var step ComplianceWizardStep

	switch stepNumber {
	case "1":
		// Already handled above
		step = ComplianceWizardStep{StepNumber: 1}

	case "2":
		// Step 2: Configure audit settings
		step = ComplianceWizardStep{
			StepNumber:  2,
			StepName:    "configure_audit",
			Title:       "Configure Audit Settings",
			Description: "Specify what data to collect and how to handle it",
			Fields: []WizardField{
				{
					FieldName: "collect_ip_address",
					FieldType: "checkbox",
					Label:     "Collect IP Address",
					Required:  false,
				},
				{
					FieldName: "collect_geolocation",
					FieldType: "checkbox",
					Label:     "Collect Geolocation",
					Required:  false,
				},
				{
					FieldName:   "data_retention_days",
					FieldType:   "text",
					Label:       "Data Retention (days)",
					Required:    true,
					Placeholder: "90",
					Validation:  "number",
				},
				{
					FieldName: "audit_log_retention",
					FieldType: "select",
					Label:     "Audit Log Retention",
					Required:  true,
					Options: []FieldOption{
						{Value: "30_days", Label: "30 Days"},
						{Value: "90_days", Label: "90 Days"},
						{Value: "1_year", Label: "1 Year"},
						{Value: "7_years", Label: "7 Years"},
					},
				},
			},
			Navigation: struct {
				Next     bool `json:"next"`
				Previous bool `json:"previous"`
			}{Next: true, Previous: true},
		}

	case "3":
		// Step 3: API credentials (optional)
		step = ComplianceWizardStep{
			StepNumber:  3,
			StepName:    "api_credentials",
			Title:       "External Audit Service (Optional)",
			Description: "Provide API credentials for external compliance services",
			Fields: []WizardField{
				{
					FieldName:     "api_key",
					FieldType:     "password",
					Label:         "API Key",
					Required:      false,
					Placeholder:   "sk_live_...",
					SensitiveData: true,
					HelpText:      "Your API key for the compliance service",
				},
				{
					FieldName:     "api_secret",
					FieldType:     "password",
					Label:         "API Secret",
					Required:      false,
					SensitiveData: true,
					HelpText:      "Your API secret (never stored in logs)",
				},
				{
					FieldName: "service_provider",
					FieldType: "select",
					Label:     "Service Provider",
					Required:  false,
					Options: []FieldOption{
						{Value: "datadog", Label: "Datadog"},
						{Value: "splunk", Label: "Splunk"},
						{Value: "sumo_logic", Label: "Sumo Logic"},
						{Value: "elastic", Label: "Elastic"},
						{Value: "custom", Label: "Custom Provider"},
					},
				},
			},
			Navigation: struct {
				Next     bool `json:"next"`
				Previous bool `json:"previous"`
			}{Next: true, Previous: true},
		}

	case "4":
		// Step 4: Review and confirm
		step = ComplianceWizardStep{
			StepNumber:  4,
			StepName:    "review_confirm",
			Title:       "Review & Confirm",
			Description: "Review your compliance configuration and accept the terms",
			Fields: []WizardField{
				{
					FieldName: "compliance_checkbox",
					FieldType: "checkbox",
					Label:     "I confirm that this configuration complies with our organizational policies",
					Required:  true,
				},
				{
					FieldName: "accept_dpa",
					FieldType: "checkbox",
					Label:     "I accept the Data Processing Agreement",
					Required:  true,
				},
			},
			Navigation: struct {
				Next     bool `json:"next"`
				Previous bool `json:"previous"`
			}{Next: true, Previous: true},
		}

	default:
		respondError(w, http.StatusBadRequest, "Invalid step number")
		return
	}

	var stepNum int
	if stepNumber == "4" {
		stepNum = 4
	} else if stepNumber == "3" {
		stepNum = 3
	} else if stepNumber == "2" {
		stepNum = 2
	} else {
		stepNum = 1
	}

	progress := float64(stepNum) * 0.25

	response := ComplianceWizardResponse{
		CurrentStep: stepNum,
		TotalSteps:  4,
		StepData:    step,
		Progress:    progress,
	}

	respondJSON(w, http.StatusOK, response)
}

// handleComplianceWizardSubmit processes the wizard submission
func (s *Server) handleComplianceWizardSubmit(w http.ResponseWriter, r *http.Request) {
	var submission ComplianceWizardSubmission
	if err := json.NewDecoder(r.Body).Decode(&submission); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if submission.OrganizationID == "" || submission.ComplianceLevel == "" {
		respondError(w, http.StatusBadRequest, "organization_id and compliance_level are required")
		return
	}

	// Get the compliance config template
	config, exists := DefaultComplianceLevels[submission.ComplianceLevel]
	if !exists {
		respondError(w, http.StatusBadRequest, "Invalid compliance level")
		return
	}

	// Merge with user's config
	if submission.AuditConfig.DataRetentionDays > 0 {
		config.DataRetentionDays = submission.AuditConfig.DataRetentionDays
	}
	if submission.AuditConfig.AuditLogRetention != "" {
		config.AuditLogRetention = submission.AuditConfig.AuditLogRetention
	}

	// Store compliance level
	level := &ComplianceLevel{
		ID:          generateID(),
		Level:       submission.ComplianceLevel,
		Description: "User-configured compliance level",
		Config:      config,
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}

	if err := InsertComplianceLevel(level); err != nil {
		log.Printf("[Compliance] Error storing compliance level: %v", err)
		respondError(w, http.StatusInternalServerError, "Failed to store compliance configuration")
		return
	}

	// Generate encryption key for audit logs
	keyMaterial := make([]byte, 32) // 256 bits
	_, _ = randReader.Read(keyMaterial)

	key := &EncryptionKey{
		ID:             generateID(),
		OrganizationID: submission.OrganizationID,
		KeyMaterial:    encodeBase64(keyMaterial),
		Algorithm:      "AES-256-GCM",
		CreatedAt:      time.Now(),
		IsActive:       true,
		KeyVersion:     1,
	}

	if err := InsertEncryptionKey(key); err != nil {
		log.Printf("[Encryption] Error storing encryption key: %v", err)
		respondError(w, http.StatusInternalServerError, "Failed to create encryption key")
		return
	}

	// Create audit log entry for this configuration
	auditEntry := &AuditLogEntry{
		ID:              generateID(),
		OrganizationID:  submission.OrganizationID,
		Action:          "compliance_configuration",
		ResourceType:    "compliance_level",
		ResourceID:      level.ID,
		Timestamp:       time.Now(),
		Status:          "success",
		DataSensitivity: "confidential",
		Metadata: map[string]interface{}{
			"compliance_level": submission.ComplianceLevel,
			"configured_by":    "wizard",
		},
	}

	if err := InsertAuditLog(auditEntry); err != nil {
		log.Printf("[Audit] Error inserting audit log: %v", err)
	}

	log.Printf("[Compliance] Configuration saved for organization %s, level %s",
		submission.OrganizationID, submission.ComplianceLevel)

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status":            "configured",
		"organization_id":   submission.OrganizationID,
		"compliance_level":  submission.ComplianceLevel,
		"encryption_key_id": key.ID,
		"configuration_id":  level.ID,
		"message":           "Compliance configuration saved successfully",
	})
}

// handleDownloadSecurityReport generates and serves the security report
func (s *Server) handleDownloadSecurityReport(w http.ResponseWriter, r *http.Request) {
	organizationID := r.URL.Query().Get("organization_id")
	complianceLevel := r.URL.Query().Get("compliance_level")
	if complianceLevel == "" {
		complianceLevel = "basic"
	}

	if organizationID == "" {
		respondError(w, http.StatusBadRequest, "organization_id is required")
		return
	}

	// Generate report
	startDate := time.Now().AddDate(0, 0, -90) // Last 90 days
	endDate := time.Now()

	report, err := GenerateAuditReport(organizationID, complianceLevel, startDate, endDate)
	if err != nil {
		log.Printf("[Report] Error generating report: %v", err)
		respondError(w, http.StatusInternalServerError, "Failed to generate report")
		return
	}

	// TODO: Convert to PDF format using a library like gofpdf
	// For now, return as JSON

	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Content-Disposition", "attachment; filename=security-report.json")

	json.NewEncoder(w).Encode(report)
}
