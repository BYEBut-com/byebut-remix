/**
 * ByeBut Remix - Microservicio Go de Alto Rendimiento
 *
 * Responsabilidades:
 * - Ingesta ultrarrápida de señales de actividad de dispositivos
 * - Recepción de métricas de carbono y eventos anti-manipulación
 * - Procesamiento de latidos (heartbeats) de agentes de dispositivos
 * - 🌍 CARBON ENGINE: Cálculo de huella de carbono en tiempo real
 * - 📊 ESG SCORING: Sistema de puntuación de sostenibilidad
 * - 💰 CARBON CREDITS: Generación y gestión de créditos de carbono
 * - API REST ligera con net/http estándar
 * - Puerto 8081 (junto con Node.js Express en 3002 y Rust sidecar en 8080)
 */

package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"runtime"
	"syscall"
	"time"

	"github.com/gorilla/mux"
	"github.com/joho/godotenv"
	_ "github.com/lib/pq"
)

// ==========================================
// CONFIGURACIÓN
// ==========================================

type Config struct {
	Port          string
	DatabaseURL   string
	RedisURL      string
	JWTSecret     string
	EnableMetrics bool
	EnableTracing bool
	LogLevel      string
	// 🌍 Carbon Engine Database Config
	DBHost     string
	DBPort     string
	DBUser     string
	DBPassword string
	DBName     string
	DBSSLMode  string
}

func loadConfig() Config {
	port := getEnv("PORT", "8081")
	return Config{
		Port:          port,
		DatabaseURL:   getEnv("DATABASE_URL", ""),
		RedisURL:      getEnv("REDIS_URL", "redis://localhost:6379"),
		JWTSecret:     getEnv("JWT_SECRET", ""),
		EnableMetrics: getEnv("ENABLE_METRICS", "true") == "true",
		EnableTracing: getEnv("ENABLE_TRACING", "true") == "true",
		LogLevel:      getEnv("LOG_LEVEL", "info"),
		// 🌍 Carbon Engine Database Config
		DBHost:     getEnv("DB_HOST", "localhost"),
		DBPort:     getEnv("DB_PORT", "5432"),
		DBUser:     getEnv("DB_USER", "postgres"),
		DBPassword: getEnv("DB_PASSWORD", ""),
		DBName:     getEnv("DB_NAME", "byebut"),
		DBSSLMode:  getEnv("DB_SSLMODE", "disable"),
	}
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

// ==========================================
// MODELOS DE DATOS
// ==========================================

// Heartbeat representa un latido de un dispositivo
type Heartbeat struct {
	DeviceID      string    `json:"device_id"`
	UserID        string    `json:"user_id"`
	Timestamp     time.Time `json:"timestamp"`
	BatteryLevel  float64   `json:"battery_level"`
	IsCharging    bool      `json:"is_charging"`
	ScreenOn      bool      `json:"screen_on"`
	NetworkStatus string    `json:"network_status"`
	AppVersion    string    `json:"app_version"`
}

// ActivitySignal representa una señal de actividad
type ActivitySignal struct {
	DeviceID   string                 `json:"device_id"`
	UserID     string                 `json:"user_id"`
	EventType  string                 `json:"event_type"` // "app_open", "app_close", "screen_on", "screen_off", etc.
	AppName    string                 `json:"app_name,omitempty"`
	Timestamp  time.Time              `json:"timestamp"`
	DurationMs int64                  `json:"duration_ms,omitempty"`
	Metadata   map[string]interface{} `json:"metadata,omitempty"`
}

// CarbonMetric representa una métrica de huella de carbono
type CarbonMetric struct {
	DeviceID  string                 `json:"device_id"`
	UserID    string                 `json:"user_id"`
	Timestamp time.Time              `json:"timestamp"`
	CO2Grams  float64                `json:"co2_grams"`
	Source    string                 `json:"source"` // "screen_time", "network", "compute"
	Metadata  map[string]interface{} `json:"metadata,omitempty"`
}

// AntiTamperingEvent representa un evento anti-manipulación
type AntiTamperingEvent struct {
	DeviceID    string                 `json:"device_id"`
	UserID      string                 `json:"user_id"`
	EventType   string                 `json:"event_type"` // "root_detected", "time_manipulation", "vpn_detected"
	Timestamp   time.Time              `json:"timestamp"`
	Severity    string                 `json:"severity"` // "low", "medium", "high", "critical"
	Description string                 `json:"description"`
	Metadata    map[string]interface{} `json:"metadata,omitempty"`
}

// ==========================================
// CARBON FOOTPRINT MODELS 🌍
// ==========================================

// CarbonMetrics representa métricas de huella de carbono
type CarbonMetrics struct {
	DeviceID       string    `json:"device_id"`
	UserID         string    `json:"user_id"`
	OrganizationID string    `json:"organization_id,omitempty"`
	Timestamp      time.Time `json:"timestamp"`

	// Energy savings (kWh)
	ScreenTimeReductionKWh float64 `json:"screen_time_reduction_kwh"`
	BatteryOptimizationKWh float64 `json:"battery_optimization_kwh"`
	NetworkEfficiencyKWh   float64 `json:"network_efficiency_kwh"`
	TotalEnergySavedKWh    float64 `json:"total_energy_saved_kwh"`

	// Carbon footprint (grams CO2)
	CO2SavedGrams       float64 `json:"co2_saved_grams"`
	CO2EquivalentTonnes float64 `json:"co2_equivalent_tonnes"`

	// Device longevity impact
	DeviceLifetimeExtendedDays int     `json:"device_lifetime_extended_days"`
	EWasteReducedKg            float64 `json:"e_waste_reduced_kg"`

	// Productivity impact
	ProductivityHoursSaved float64 `json:"productivity_hours_saved"`
	ProductivityValueUSD   float64 `json:"productivity_value_usd"`

	// Metadata
	Metadata map[string]interface{} `json:"metadata,omitempty"`
}

// CarbonCreditRequest representa una solicitud de generación de créditos de carbono
type CarbonCreditRequest struct {
	OrganizationID     string    `json:"organization_id"`
	PeriodStart        time.Time `json:"period_start"`
	PeriodEnd          time.Time `json:"period_end"`
	CertificationLevel string    `json:"certification_level"` // "basic", "pro", "enterprise"
}

// MarketplaceCreditRequest representa una solicitud para listar un crédito en el marketplace
type MarketplaceCreditRequest struct {
	CreditID       string  `json:"credit_id"`
	OrganizationID string  `json:"organization_id"`
	PriceUSD       float64 `json:"price_usd"`
	MarketplaceID  string  `json:"marketplace_id,omitempty"`
}

// BuyCreditRequest representa una solicitud para comprar un crédito
type BuyCreditRequest struct {
	CreditID    string  `json:"credit_id"`
	BuyerOrgID  string  `json:"buyer_org_id"`
	MaxPriceUSD float64 `json:"max_price_usd"`
}

// TransferCreditRequest representa una solicitud para transferir un crédito
type TransferCreditRequest struct {
	CreditID         string  `json:"credit_id"`
	FromOrganization string  `json:"from_organization"`
	ToOrganization   string  `json:"to_organization"`
	PriceUSD         float64 `json:"price_usd,omitempty"`
}

// CarbonCredit representa un crédito de carbono generado
type CarbonCredit struct {
	ID                 string                 `json:"id,omitempty"`
	CreditID           string                 `json:"credit_id"`
	OrganizationID     string                 `json:"organization_id"`
	CO2Grams           float64                `json:"co2_grams"`
	CO2Tonnes          float64                `json:"co2_tonnes"`
	EnergySavedKWh     float64                `json:"energy_saved_kwh"`
	IssuedAt           time.Time              `json:"issued_at"`
	ExpiresAt          time.Time              `json:"expires_at"`
	Status             string                 `json:"status"` // "active", "used", "expired"
	CertificationID    string                 `json:"certification_id,omitempty"`
	CertificationLevel string                 `json:"certification_level,omitempty"`
	VerificationData   map[string]interface{} `json:"verification_data,omitempty"`
	Metadata           map[string]interface{} `json:"metadata,omitempty"`
	UsedAt             *time.Time             `json:"used_at,omitempty"`
}

// ESGScore representa el puntaje ESG de una organización
type ESGScore struct {
	OrganizationID string    `json:"organization_id"`
	Score          float64   `json:"score"`         // 0-100
	Environmental  float64   `json:"environmental"` // 0-100
	Social         float64   `json:"social"`        // 0-100
	Governance     float64   `json:"governance"`    // 0-100
	CalculatedAt   time.Time `json:"calculated_at"`

	// Detailed metrics
	CarbonIntensity  float64 `json:"carbon_intensity"`  // gCO2 per employee
	EnergyEfficiency float64 `json:"energy_efficiency"` // kWh per employee
	WasteReduction   float64 `json:"waste_reduction"`   // kg e-waste reduced
	WellnessScore    float64 `json:"wellness_score"`    // employee wellness

	// Compliance
	ESGCompliance       bool                   `json:"esg_compliance"`
	CertificationLevel  string                 `json:"certification_level"` // "basic", "silver", "gold", "platinum"
	CalculationMetadata map[string]interface{} `json:"calculation_metadata,omitempty"`
}

// CarbonCertification representa una certificación ESG
type CarbonCertification struct {
	ID                 string                 `json:"id,omitempty"`
	CertificationID    string                 `json:"certification_id"`
	OrganizationID     string                 `json:"organization_id"`
	CertificationLevel string                 `json:"certification_level"` // "basic", "silver", "gold", "platinum"
	CertificationType  string                 `json:"certification_type"`  // "carbon-positive", "esg-compliant", "sustainability-leader"
	ESGScore           float64                `json:"esg_score"`
	EnvironmentalScore float64                `json:"environmental_score"`
	SocialScore        float64                `json:"social_score"`
	GovernanceScore    float64                `json:"governance_score"`
	IssuedAt           time.Time              `json:"issued_at"`
	ValidFrom          time.Time              `json:"valid_from"`
	ValidUntil         time.Time              `json:"valid_until"`
	RevokedAt          *time.Time             `json:"revoked_at,omitempty"`
	RevocationReason   string                 `json:"revocation_reason,omitempty"`
	VerificationMethod string                 `json:"verification_method"` // "automatic", "manual", "third-party"
	VerificationStatus string                 `json:"verification_status"` // "pending", "verified", "rejected"
	VerifiedBy         string                 `json:"verified_by,omitempty"`
	VerifiedAt         *time.Time             `json:"verified_at,omitempty"`
	CertificateURL     string                 `json:"certificate_url,omitempty"`
	ReportURL          string                 `json:"report_url,omitempty"`
	Metadata           map[string]interface{} `json:"metadata,omitempty"`
	CreatedAt          time.Time              `json:"created_at"`
	UpdatedAt          time.Time              `json:"updated_at"`
}

// HealthResponse representa la respuesta de health check
type HealthResponse struct {
	Status    string    `json:"status"`
	Timestamp time.Time `json:"timestamp"`
	Version   string    `json:"version"`
	Uptime    string    `json:"uptime"`
	GoVersion string    `json:"go_version"`
}

// ==========================================
// SERVIDOR HTTP
// ==========================================

type Server struct {
	config      Config
	router      *mux.Router
	httpServer  *http.Server
	startTime   time.Ticker
	rateLimiter *InMemoryRateLimiter
}

func NewServer(config Config) *Server {
	router := mux.NewRouter()

	server := &Server{
		config:      config,
		router:      router,
		startTime:   *time.NewTicker(time.Second),
		rateLimiter: NewInMemoryRateLimiter(),
	}

	server.setupRoutes()

	return server
}

func (s *Server) setupRoutes() {
	// Middleware
	s.router.Use(s.loggingMiddleware)
	s.router.Use(s.corsMiddleware)
	s.router.Use(s.recoveryMiddleware)

	// Health check
	s.router.HandleFunc("/health", s.handleHealth).Methods("GET")
	s.router.HandleFunc("/api/v1/health", s.handleHealth).Methods("GET")

	// API v1
	api := s.router.PathPrefix("/api/v1").Subrouter()

	// Heartbeat endpoint
	api.HandleFunc("/heartbeat", s.handleHeartbeat).Methods("POST")

	// Activity signals
	api.HandleFunc("/activity", s.handleActivitySignal).Methods("POST")
	api.HandleFunc("/activity/batch", s.handleActivitySignalBatch).Methods("POST")

	// Carbon metrics
	api.HandleFunc("/carbon", s.handleCarbonMetric).Methods("POST")
	api.HandleFunc("/carbon/batch", s.handleCarbonMetricBatch).Methods("POST")

	// 🌍 CARBON ENGINE - New endpoints
	api.HandleFunc("/carbon/calculate", s.handleCarbonCalculation).Methods("POST")
	api.HandleFunc("/carbon/credits/generate", s.handleGenerateCarbonCredits).Methods("POST")
	api.HandleFunc("/carbon/credits/{creditId}", s.handleGetCarbonCredit).Methods("GET")
	api.HandleFunc("/carbon/credits/organization/{organizationId}", s.handleGetOrganizationCredits).Methods("GET")
	api.HandleFunc("/carbon/credits/{creditId}/use", s.handleUseCarbonCredit).Methods("POST")
	api.HandleFunc("/carbon/credits/summary/{organizationId}", s.handleCarbonCreditsSummary).Methods("GET")
	api.HandleFunc("/esg/score/{organizationId}", s.handleESGScore).Methods("GET")
	api.HandleFunc("/esg/calculate", s.handleCalculateESGScore).Methods("POST")
	api.HandleFunc("/carbon/organization/{organizationId}", s.handleOrganizationCarbonMetrics).Methods("GET")
	api.HandleFunc("/carbon/aggregate", s.handleAggregateMetrics).Methods("POST")
	api.HandleFunc("/carbon/aggregated/{organizationId}", s.handleGetAggregatedMetrics).Methods("GET")
	api.HandleFunc("/carbon/certifications/generate", s.handleGenerateCertification).Methods("POST")
	api.HandleFunc("/carbon/certifications/{organizationId}", s.handleGetCertifications).Methods("GET")

	// 🌍 Marketplace endpoints
	api.HandleFunc("/marketplace/credits", s.handleListMarketplaceCredits).Methods("GET")
	api.HandleFunc("/marketplace/credits/list", s.handleListCreditForSale).Methods("POST")
	api.HandleFunc("/marketplace/credits/buy", s.handleBuyCredit).Methods("POST")
	api.HandleFunc("/marketplace/transactions/{organizationId}", s.handleGetMarketplaceTransactions).Methods("GET")
	api.HandleFunc("/marketplace/transfer", s.handleTransferCredit).Methods("POST")

	// 🌍 Real-time WebSocket status endpoint
	api.HandleFunc("/ws/status", func(w http.ResponseWriter, r *http.Request) {
		activeStreams := streamProcessor.GetActiveStreams()

		respondJSON(w, http.StatusOK, map[string]interface{}{
			"active_devices": len(activeStreams),
			"streams":        activeStreams,
			"timestamp":      time.Now(),
		})
	}).Methods("GET")

	// Anti-tampering events
	api.HandleFunc("/anti-tampering", s.handleAntiTamperingEvent).Methods("POST")

	// Metrics endpoint (si está habilitado)
	if s.config.EnableMetrics {
		s.router.HandleFunc("/metrics", s.handleMetrics).Methods("GET")
	}
}

// ==========================================
// HANDLERS
// ==========================================

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	uptime := time.Since(time.Now())

	response := HealthResponse{
		Status:    "healthy",
		Timestamp: time.Now(),
		Version:   "1.0.0",
		Uptime:    uptime.String(),
		GoVersion: runtime.Version(),
	}

	respondJSON(w, http.StatusOK, response)
}

func (s *Server) handleHeartbeat(w http.ResponseWriter, r *http.Request) {
	var heartbeat Heartbeat
	if err := json.NewDecoder(r.Body).Decode(&heartbeat); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	// Validar campos requeridos
	if heartbeat.DeviceID == "" || heartbeat.UserID == "" {
		respondError(w, http.StatusBadRequest, "device_id and user_id are required")
		return
	}

	// Procesar heartbeat (aquí se implementaría la lógica de persistencia)
	log.Printf("[Heartbeat] Device: %s, User: %s, Battery: %.1f%%",
		heartbeat.DeviceID, heartbeat.UserID, heartbeat.BatteryLevel)

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status":    "received",
		"device_id": heartbeat.DeviceID,
		"timestamp": heartbeat.Timestamp,
	})
}

func (s *Server) handleActivitySignal(w http.ResponseWriter, r *http.Request) {
	var signal ActivitySignal
	if err := json.NewDecoder(r.Body).Decode(&signal); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if signal.DeviceID == "" || signal.UserID == "" || signal.EventType == "" {
		respondError(w, http.StatusBadRequest, "device_id, user_id, and event_type are required")
		return
	}

	log.Printf("[Activity] Device: %s, Event: %s, App: %s",
		signal.DeviceID, signal.EventType, signal.AppName)

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status":    "received",
		"signal_id": generateID(),
	})
}

func (s *Server) handleActivitySignalBatch(w http.ResponseWriter, r *http.Request) {
	var signals []ActivitySignal
	if err := json.NewDecoder(r.Body).Decode(&signals); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if len(signals) == 0 {
		respondError(w, http.StatusBadRequest, "No signals provided")
		return
	}

	log.Printf("[Activity Batch] Device: %s, Count: %d", signals[0].DeviceID, len(signals))

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status": "received",
		"count":  len(signals),
	})
}

func (s *Server) handleCarbonMetric(w http.ResponseWriter, r *http.Request) {
	var metric CarbonMetric
	if err := json.NewDecoder(r.Body).Decode(&metric); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if metric.DeviceID == "" || metric.UserID == "" {
		respondError(w, http.StatusBadRequest, "device_id and user_id are required")
		return
	}

	log.Printf("[Carbon] Device: %s, CO2: %.2fg, Source: %s",
		metric.DeviceID, metric.CO2Grams, metric.Source)

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status":    "received",
		"metric_id": generateID(),
	})
}

func (s *Server) handleCarbonMetricBatch(w http.ResponseWriter, r *http.Request) {
	var metrics []CarbonMetric
	if err := json.NewDecoder(r.Body).Decode(&metrics); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if len(metrics) == 0 {
		respondError(w, http.StatusBadRequest, "No metrics provided")
		return
	}

	log.Printf("[Carbon Batch] Device: %s, Count: %d", metrics[0].DeviceID, len(metrics))

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status": "received",
		"count":  len(metrics),
	})
}

// ==========================================
// 🌍 CARBON ENGINE HANDLERS
// ==========================================

func (s *Server) handleCarbonCalculation(w http.ResponseWriter, r *http.Request) {
	var metrics CarbonMetrics
	if err := json.NewDecoder(r.Body).Decode(&metrics); err != nil {
		log.Printf("[Carbon Calculation] JSON decode error: %v", err)
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if metrics.DeviceID == "" || metrics.UserID == "" {
		respondError(w, http.StatusBadRequest, "device_id and user_id are required")
		return
	}

	// 🌍 Calculate comprehensive carbon footprint
	calculated := s.calculateCarbonFootprint(metrics)

	// 🌍 Insertar en database
	if err := InsertCarbonMetric(calculated); err != nil {
		log.Printf("[Database] Error inserting carbon metric: %v", err)
		// Continuar incluso si falla la inserción en database
	}

	log.Printf("[Carbon Calculation] Device: %s, CO2 Saved: %.2fg, Energy: %.2fkWh",
		metrics.DeviceID, calculated.CO2SavedGrams, calculated.TotalEnergySavedKWh)

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status":    "calculated",
		"metrics":   calculated,
		"metric_id": generateID(),
	})
}

func (s *Server) handleGenerateCarbonCredits(w http.ResponseWriter, r *http.Request) {
	var request CarbonCreditRequest
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if request.OrganizationID == "" {
		respondError(w, http.StatusBadRequest, "organization_id is required")
		return
	}

	// 🌍 Generate carbon credits based on period
	credits := s.generateCarbonCredits(request)

	// 🌍 Insertar en database
	if err := InsertCarbonCredit(credits); err != nil {
		log.Printf("[Database] Error inserting carbon credit: %v", err)
		// Continuar incluso si falla la inserción
	}

	log.Printf("[Carbon Credits] Organization: %s, Credits: %.2f tonnes CO2",
		request.OrganizationID, credits.CO2Tonnes)

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status":  "generated",
		"credits": credits,
	})
}

func (s *Server) handleGetCarbonCredit(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	creditId := vars["creditId"]

	if creditId == "" {
		respondError(w, http.StatusBadRequest, "credit_id is required")
		return
	}

	// 🌍 Fetch from database
	credit, err := GetCarbonCredit(creditId)
	if err != nil {
		log.Printf("[Database] Error getting carbon credit: %v", err)
		respondError(w, http.StatusNotFound, "Credit not found")
		return
	}

	respondJSON(w, http.StatusOK, credit)
}

func (s *Server) handleGetOrganizationCredits(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	organizationId := vars["organizationId"]

	if organizationId == "" {
		respondError(w, http.StatusBadRequest, "organization_id is required")
		return
	}

	// 🌍 Fetch active credits from database
	credits, err := GetActiveCarbonCreditsByOrganization(organizationId)
	if err != nil {
		log.Printf("[Database] Error getting organization credits: %v", err)
		respondError(w, http.StatusInternalServerError, "Error fetching credits")
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"organization_id": organizationId,
		"credits":         credits,
		"count":           len(credits),
	})
}

func (s *Server) handleUseCarbonCredit(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	creditId := vars["creditId"]

	if creditId == "" {
		respondError(w, http.StatusBadRequest, "credit_id is required")
		return
	}

	var request struct {
		UsedAt time.Time `json:"used_at"`
	}
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if request.UsedAt.IsZero() {
		request.UsedAt = time.Now()
	}

	// 🌍 Update credit status to 'used'
	err := UpdateCarbonCreditStatus(creditId, "used", &request.UsedAt)
	if err != nil {
		log.Printf("[Database] Error using carbon credit: %v", err)
		respondError(w, http.StatusInternalServerError, "Error using credit")
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"credit_id": creditId,
		"status":    "used",
		"used_at":   request.UsedAt,
	})
}

func (s *Server) handleCarbonCreditsSummary(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	organizationId := vars["organizationId"]

	if organizationId == "" {
		respondError(w, http.StatusBadRequest, "organization_id is required")
		return
	}

	// 🌍 Get summary from database
	summary, err := GetCarbonCreditsSummary(organizationId)
	if err != nil {
		log.Printf("[Database] Error getting credits summary: %v", err)
		respondError(w, http.StatusInternalServerError, "Error fetching summary")
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"organization_id": organizationId,
		"summary":         summary,
	})
}

func (s *Server) handleCalculateESGScore(w http.ResponseWriter, r *http.Request) {
	var request struct {
		OrganizationID string    `json:"organization_id"`
		PeriodStart    time.Time `json:"period_start"`
		PeriodEnd      time.Time `json:"period_end"`
	}

	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if request.OrganizationID == "" {
		respondError(w, http.StatusBadRequest, "organization_id is required")
		return
	}

	// 🌍 Calculate ESG score
	esgScore := s.calculateESGScore(request.OrganizationID)

	// 🌍 Insert in database
	if err := InsertESGScore(esgScore); err != nil {
		log.Printf("[Database] Error inserting ESG score: %v", err)
	}

	log.Printf("[ESG Score] Organization: %s, Score: %.1f, Level: %s",
		request.OrganizationID, esgScore.Score, esgScore.CertificationLevel)

	respondJSON(w, http.StatusOK, esgScore)
}

func (s *Server) handleAggregateMetrics(w http.ResponseWriter, r *http.Request) {
	var request struct {
		OrganizationID string    `json:"organization_id"`
		PeriodStart    time.Time `json:"period_start"`
		PeriodEnd      time.Time `json:"period_end"`
		PeriodType     string    `json:"period_type"` // "daily", "weekly", "monthly", "quarterly", "yearly"
	}

	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if request.OrganizationID == "" || request.PeriodType == "" {
		respondError(w, http.StatusBadRequest, "organization_id and period_type are required")
		return
	}

	// 🌍 Aggregate metrics from raw data
	err := AggregateMetricsFromRaw(request.OrganizationID, request.PeriodStart, request.PeriodEnd, request.PeriodType)
	if err != nil {
		log.Printf("[Database] Error aggregating metrics: %v", err)
		respondError(w, http.StatusInternalServerError, "Error aggregating metrics")
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status":          "aggregated",
		"organization_id": request.OrganizationID,
		"period_type":     request.PeriodType,
		"period_start":    request.PeriodStart,
		"period_end":      request.PeriodEnd,
	})
}

func (s *Server) handleGetAggregatedMetrics(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	organizationId := vars["organizationId"]
	periodType := r.URL.Query().Get("period_type")
	limit := 10

	if organizationId == "" {
		respondError(w, http.StatusBadRequest, "organization_id is required")
		return
	}

	if periodType == "" {
		periodType = "monthly" // default
	}

	// 🌍 Get aggregated metrics from database
	metrics, err := GetAggregatedMetricsByPeriod(organizationId, periodType, limit)
	if err != nil {
		log.Printf("[Database] Error getting aggregated metrics: %v", err)
		respondError(w, http.StatusInternalServerError, "Error fetching aggregated metrics")
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"organization_id": organizationId,
		"period_type":     periodType,
		"metrics":         metrics,
		"count":           len(metrics),
	})
}

func (s *Server) handleGenerateCertification(w http.ResponseWriter, r *http.Request) {
	var request struct {
		OrganizationID     string `json:"organization_id"`
		CertificationLevel string `json:"certification_level"` // "basic", "silver", "gold", "platinum"
		CertificationType  string `json:"certification_type"`  // "carbon-positive", "esg-compliant", "sustainability-leader"
	}

	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if request.OrganizationID == "" || request.CertificationLevel == "" {
		respondError(w, http.StatusBadRequest, "organization_id and certification_level are required")
		return
	}

	// 🌍 Get current ESG score
	esgScore, err := GetESGScore(request.OrganizationID)
	if err != nil {
		log.Printf("[Database] ESG score not found, calculating: %v", err)
		calculatedScore := s.calculateESGScore(request.OrganizationID)
		esgScore = &calculatedScore
		InsertESGScore(*esgScore)
	}

	// 🌍 Generate certification
	certification := CarbonCertification{
		CertificationID:    generateID(),
		OrganizationID:     request.OrganizationID,
		CertificationLevel: request.CertificationLevel,
		CertificationType:  request.CertificationType,
		ESGScore:           esgScore.Score,
		EnvironmentalScore: esgScore.Environmental,
		SocialScore:        esgScore.Social,
		GovernanceScore:    esgScore.Governance,
		IssuedAt:           time.Now(),
		ValidFrom:          time.Now(),
		ValidUntil:         time.Now().AddDate(1, 0, 0), // 1 year validity
		VerificationMethod: "automatic",
		VerificationStatus: "verified",
		VerifiedBy:         "system",
		VerifiedAt:         &[]time.Time{time.Now()}[0],
	}

	// 🌍 Insert certification
	err = InsertCarbonCertification(certification)
	if err != nil {
		log.Printf("[Database] Error inserting certification: %v", err)
		respondError(w, http.StatusInternalServerError, "Error generating certification")
		return
	}

	log.Printf("[Certification] Generated for organization %s, level %s", request.OrganizationID, request.CertificationLevel)

	respondJSON(w, http.StatusOK, certification)
}

func (s *Server) handleGetCertifications(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	organizationId := vars["organizationId"]

	if organizationId == "" {
		respondError(w, http.StatusBadRequest, "organization_id is required")
		return
	}

	// 🌍 Get active certifications from database
	certifications, err := GetActiveCertificationsByOrganization(organizationId)
	if err != nil {
		log.Printf("[Database] Error getting certifications: %v", err)
		respondError(w, http.StatusInternalServerError, "Error fetching certifications")
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"organization_id": organizationId,
		"certifications":  certifications,
		"count":           len(certifications),
	})
}

func (s *Server) handleESGScore(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	organizationId := vars["organizationId"]

	if organizationId == "" {
		respondError(w, http.StatusBadRequest, "organization_id is required")
		return
	}

	// 🌍 Try to get from database first
	esgScore, err := GetESGScore(organizationId)
	if err != nil {
		log.Printf("[Database] ESG score not found in database, calculating: %v", err)
		// 🌍 Calculate ESG score for organization if not in database
		calculatedScore := s.calculateESGScore(organizationId)

		// 🌍 Insert in database
		if insertErr := InsertESGScore(calculatedScore); insertErr != nil {
			log.Printf("[Database] Error inserting ESG score: %v", insertErr)
		}

		esgScore = &calculatedScore
	}

	log.Printf("[ESG Score] Organization: %s, Score: %.1f, Level: %s",
		organizationId, esgScore.Score, esgScore.CertificationLevel)

	respondJSON(w, http.StatusOK, esgScore)
}

func (s *Server) handleOrganizationCarbonMetrics(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	organizationId := vars["organizationId"]

	if organizationId == "" {
		respondError(w, http.StatusBadRequest, "organization_id is required")
		return
	}

	// 🌍 Get aggregate carbon metrics for organization from database
	metrics, err := GetOrganizationCarbonMetrics(organizationId)
	if err != nil {
		log.Printf("[Database] Error getting organization metrics: %v", err)
		// Fallback to mock data if database fails
		metrics = s.getOrganizationCarbonMetrics(organizationId)
	}

	respondJSON(w, http.StatusOK, metrics)
}

func (s *Server) handleAntiTamperingEvent(w http.ResponseWriter, r *http.Request) {
	var event AntiTamperingEvent
	if err := json.NewDecoder(r.Body).Decode(&event); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if event.DeviceID == "" || event.EventType == "" {
		respondError(w, http.StatusBadRequest, "device_id and event_type are required")
		return
	}

	log.Printf("[Anti-Tampering] Device: %s, Event: %s, Severity: %s",
		event.DeviceID, event.EventType, event.Severity)

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status":   "received",
		"event_id": generateID(),
	})
}

// ==========================================
// 🌍 CARBON ENGINE CALCULATIONS
// ==========================================

// calculateCarbonFootprint calcula la huella de carbono completa
func (s *Server) calculateCarbonFootprint(metrics CarbonMetrics) CarbonMetrics {
	// 🌍 Constants for carbon calculation (based on scientific research)
	const (
		// Average carbon intensity: ~450g CO2 per kWh (global average)
		carbonIntensityPerKWh = 450.0
		// Battery manufacturing carbon cost: ~75kg CO2 per laptop battery
		batteryManufacturingCO2 = 75000.0
		// Device manufacturing carbon cost: ~300kg CO2 per laptop
		deviceManufacturingCO2 = 300000.0
		// Average device lifetime: 3 years (1095 days)
		averageDeviceLifetimeDays = 1095.0
		// Cost per kWh (USD) - global average
		costPerKWh = 0.14
		// Average hourly wage (USD) - for productivity calculation
		averageHourlyWage = 25.0
	)

	// Calculate total energy savings
	metrics.TotalEnergySavedKWh = metrics.ScreenTimeReductionKWh +
		metrics.BatteryOptimizationKWh +
		metrics.NetworkEfficiencyKWh

	// Calculate CO2 savings
	metrics.CO2SavedGrams = metrics.TotalEnergySavedKWh * carbonIntensityPerKWh
	metrics.CO2EquivalentTonnes = metrics.CO2SavedGrams / 1000000.0 // Convert to metric tonnes

	// Calculate device longevity impact
	if metrics.DeviceLifetimeExtendedDays > 0 {
		// Extend device life = proportional reduction in manufacturing carbon footprint
		longevityFactor := float64(metrics.DeviceLifetimeExtendedDays) / averageDeviceLifetimeDays
		totalManufacturingCO2 := deviceManufacturingCO2 + batteryManufacturingCO2
		metrics.EWasteReducedKg = float64(totalManufacturingCO2) * longevityFactor / 1000.0
	}

	// Calculate productivity value
	if metrics.ProductivityHoursSaved > 0 {
		metrics.ProductivityValueUSD = metrics.ProductivityHoursSaved * averageHourlyWage
	}

	// Add timestamp if not set
	if metrics.Timestamp.IsZero() {
		metrics.Timestamp = time.Now()
	}

	return metrics
}

// generateCarbonCredits genera créditos de carbono basados en el período
func (s *Server) generateCarbonCredits(request CarbonCreditRequest) CarbonCredit {
	// 🌍 In production, this would:
	// 1. Query database for all carbon metrics in the period
	// 2. Aggregate total CO2 savings
	// 3. Apply verification and certification rules
	// 4. Generate official carbon credits

	// Mock implementation for demonstration
	totalCO2Grams := 500000.0 // 500kg CO2 saved (mock value)
	totalEnergyKWh := 1111.0  // ~1111 kWh saved (mock value)

	credit := CarbonCredit{
		CreditID:        fmt.Sprintf("CARBON-%s", generateID()),
		OrganizationID:  request.OrganizationID,
		CO2Grams:        totalCO2Grams,
		CO2Tonnes:       totalCO2Grams / 1000000.0,
		EnergySavedKWh:  totalEnergyKWh,
		IssuedAt:        time.Now(),
		ExpiresAt:       time.Now().AddDate(1, 0, 0), // Valid for 1 year
		Status:          "active",
		CertificationID: fmt.Sprintf("CERT-%s", generateID()),
		VerificationData: map[string]interface{}{
			"method":              "byebut-verified",
			"period_start":        request.PeriodStart,
			"period_end":          request.PeriodEnd,
			"certification_level": request.CertificationLevel,
			"verified_at":         time.Now(),
		},
	}

	return credit
}

// calculateESGScore calcula el puntaje ESG para una organización
func (s *Server) calculateESGScore(organizationId string) ESGScore {
	// 🌍 In production, this would:
	// 1. Query all carbon metrics for the organization
	// 2. Calculate environmental score based on carbon reduction
	// 3. Calculate social score based on employee wellness
	// 4. Calculate governance score based on compliance
	// 5. Aggregate into overall ESG score

	// Mock implementation for demonstration
	now := time.Now()

	esgScore := ESGScore{
		OrganizationID: organizationId,
		Score:          78.5, // Mock score
		Environmental:  85.0,
		Social:         72.0,
		Governance:     78.0,
		CalculatedAt:   now,

		// Detailed metrics
		CarbonIntensity:  125.5, // gCO2 per employee (mock)
		EnergyEfficiency: 89.2,  // kWh per employee (mock)
		WasteReduction:   45.8,  // kg e-waste reduced (mock)
		WellnessScore:    82.0,  // employee wellness (mock)

		// Compliance
		ESGCompliance:      true,
		CertificationLevel: "silver", // Based on score
	}

	// Determine certification level based on score
	switch {
	case esgScore.Score >= 90:
		esgScore.CertificationLevel = "platinum"
	case esgScore.Score >= 80:
		esgScore.CertificationLevel = "gold"
	case esgScore.Score >= 70:
		esgScore.CertificationLevel = "silver"
	case esgScore.Score >= 60:
		esgScore.CertificationLevel = "basic"
	default:
		esgScore.CertificationLevel = "developing"
	}

	return esgScore
}

// getOrganizationCarbonMetrics obtiene métricas agregadas de carbono para una organización
func (s *Server) getOrganizationCarbonMetrics(organizationId string) map[string]interface{} {
	// 🌍 In production, this would query the database for aggregated metrics
	// Mock implementation for demonstration

	return map[string]interface{}{
		"organization_id": organizationId,
		"period": map[string]string{
			"start": time.Now().AddDate(0, -1, 0).Format("2006-01-02"),
			"end":   time.Now().Format("2006-01-02"),
		},
		"total_energy_saved_kwh":     15678.5,
		"total_co2_saved_tonnes":     7.055,
		"total_credits_issued":       14,
		"active_credits":             12,
		"used_credits":               2,
		"device_count":               245,
		"employee_count":             180,
		"carbon_intensity_avg":       39.2, // gCO2 per employee
		"energy_efficiency_score":    85.5,
		"wellness_score":             78.0,
		"esg_compliance":             true,
		"certification_level":        "silver",
		"monetary_value_usd":         12500.0, // Estimated value of carbon savings
		"productivity_value_usd":     45000.0, // Estimated productivity gains
		"total_value_usd":            57500.0, // Total economic value
		"carbon_credit_market_value": 3500.0,  // Potential carbon credit market value
	}
}

func (s *Server) handleMetrics(w http.ResponseWriter, r *http.Request) {
	// Métricas básicas del servidor
	metrics := map[string]interface{}{
		"uptime_seconds": time.Since(time.Now()).Seconds(),
		"goroutines":     runtime.NumGoroutine(),
		"memory_alloc":   runtime.MemStats{}.Alloc,
		"heap_objects":   runtime.MemStats{}.HeapObjects,
	}

	respondJSON(w, http.StatusOK, metrics)
}

// ==========================================
// MIDDLEWARE
// ==========================================

func (s *Server) loggingMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()

		log.Printf("[%s] %s %s", r.Method, r.URL.Path, r.RemoteAddr)

		next.ServeHTTP(w, r)

		duration := time.Since(start)
		log.Printf("[%s] %s completed in %v", r.Method, r.URL.Path, duration)
	})
}

func (s *Server) corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}

		next.ServeHTTP(w, r)
	})
}

func (s *Server) recoveryMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if err := recover(); err != nil {
				log.Printf("[PANIC] %v", err)
				respondError(w, http.StatusInternalServerError, "Internal server error")
			}
		}()

		next.ServeHTTP(w, r)
	})
}

// ==========================================
// UTILIDADES
// ==========================================

func respondJSON(w http.ResponseWriter, status int, payload interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(payload)
}

func respondError(w http.ResponseWriter, status int, message string) {
	respondJSON(w, status, map[string]interface{}{
		"error": message,
	})
}

func generateID() string {
	return fmt.Sprintf("%d", time.Now().UnixNano())
}

// ==========================================
// MARKETPLACE HANDLERS
// ==========================================

func (s *Server) handleListMarketplaceCredits(w http.ResponseWriter, r *http.Request) {
	// 🌍 List all available credits in marketplace
	query := `
		SELECT credit_id, organization_id, co2_tonnes, energy_saved_kwh,
			   issued_at, expires_at, certification_level
		FROM carbon_credits
		WHERE status = 'active' AND expires_at > NOW()
		ORDER BY issued_at DESC
		LIMIT 50
	`

	rows, err := DB.Query(query)
	if err != nil {
		log.Printf("[Marketplace] Error listing credits: %v", err)
		respondError(w, http.StatusInternalServerError, "Error listing marketplace credits")
		return
	}
	defer rows.Close()

	var credits []struct {
		CreditID           string  `json:"credit_id"`
		OrganizationID     string  `json:"organization_id"`
		CO2Tonnes          float64 `json:"co2_tonnes"`
		EnergySavedKWh     float64 `json:"energy_saved_kwh"`
		IssuedAt           string  `json:"issued_at"`
		ExpiresAt          string  `json:"expires_at"`
		CertificationLevel string  `json:"certification_level"`
	}

	for rows.Next() {
		var credit struct {
			CreditID           string  `json:"credit_id"`
			OrganizationID     string  `json:"organization_id"`
			CO2Tonnes          float64 `json:"co2_tonnes"`
			EnergySavedKWh     float64 `json:"energy_saved_kwh"`
			IssuedAt           string  `json:"issued_at"`
			ExpiresAt          string  `json:"expires_at"`
			CertificationLevel string  `json:"certification_level"`
		}

		err := rows.Scan(
			&credit.CreditID, &credit.OrganizationID, &credit.CO2Tonnes, &credit.EnergySavedKWh,
			&credit.IssuedAt, &credit.ExpiresAt, &credit.CertificationLevel,
		)
		if err != nil {
			log.Printf("[Marketplace] Error scanning credit: %v", err)
			continue
		}
		credits = append(credits, credit)
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"credits": credits,
		"count":   len(credits),
	})
}

func (s *Server) handleListCreditForSale(w http.ResponseWriter, r *http.Request) {
	var request MarketplaceCreditRequest
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if request.CreditID == "" || request.OrganizationID == "" || request.PriceUSD <= 0 {
		respondError(w, http.StatusBadRequest, "credit_id, organization_id and price_usd are required")
		return
	}

	// 🌍 Create marketplace listing transaction
	marketplaceID := request.MarketplaceID
	if marketplaceID == "" {
		marketplaceID = "MKT-" + generateID()
	}

	transaction := CarbonCreditTransaction{
		TransactionID:      "TXN-" + generateID(),
		FromCreditID:       request.CreditID,
		FromOrganizationID: request.OrganizationID,
		TransactionType:    "issued",
		CO2Tonnes:          0,
		PriceUSD:           request.PriceUSD,
		Status:             "pending",
		MarketplaceID:      marketplaceID,
		ListingPriceUSD:    request.PriceUSD,
		InitiatedAt:        time.Now(),
	}

	// Get credit info for CO2 amount
	credit, err := GetCarbonCredit(request.CreditID)
	if err == nil {
		transaction.CO2Tonnes = credit.CO2Tonnes
	}

	err = InsertCarbonCreditTransaction(transaction)
	if err != nil {
		log.Printf("[Marketplace] Error listing credit: %v", err)
		respondError(w, http.StatusInternalServerError, "Error listing credit for sale")
		return
	}

	log.Printf("[Marketplace] Credit %s listed for sale at $%.2f", request.CreditID, request.PriceUSD)

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status":         "listed",
		"marketplace_id": marketplaceID,
		"transaction_id": transaction.TransactionID,
		"price_usd":      request.PriceUSD,
	})
}

func (s *Server) handleBuyCredit(w http.ResponseWriter, r *http.Request) {
	var request BuyCreditRequest
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if request.CreditID == "" || request.BuyerOrgID == "" {
		respondError(w, http.StatusBadRequest, "credit_id and buyer_org_id are required")
		return
	}

	// 🌍 Get credit details
	credit, err := GetCarbonCredit(request.CreditID)
	if err != nil {
		log.Printf("[Marketplace] Credit not found: %v", err)
		respondError(w, http.StatusNotFound, "Credit not found")
		return
	}

	// Check if credit is active
	if credit.Status != "active" {
		respondError(w, http.StatusBadRequest, "Credit is not available for purchase")
		return
	}

	// 🌍 Transfer credit ownership
	now := time.Now()
	err = UpdateCarbonCreditStatus(request.CreditID, "used", &now)
	if err != nil {
		log.Printf("[Marketplace] Error updating credit status: %v", err)
		respondError(w, http.StatusInternalServerError, "Error updating credit")
		return
	}

	// 🌍 Create transaction record
	transaction := CarbonCreditTransaction{
		TransactionID:      "TXN-" + generateID(),
		FromCreditID:       request.CreditID,
		FromOrganizationID: credit.OrganizationID,
		ToOrganizationID:   request.BuyerOrgID,
		TransactionType:    "transferred",
		CO2Tonnes:          credit.CO2Tonnes,
		PriceUSD:           request.MaxPriceUSD,
		Status:             "completed",
		SoldPriceUSD:       request.MaxPriceUSD,
		InitiatedAt:        time.Now(),
		CompletedAt:        &now,
	}

	err = InsertCarbonCreditTransaction(transaction)
	if err != nil {
		log.Printf("[Marketplace] Error recording transaction: %v", err)
	}

	log.Printf("[Marketplace] Credit %s sold to organization %s for $%.2f",
		request.CreditID, request.BuyerOrgID, request.MaxPriceUSD)

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status":         "purchased",
		"credit_id":      request.CreditID,
		"buyer_org_id":   request.BuyerOrgID,
		"price_usd":      request.MaxPriceUSD,
		"transaction_id": transaction.TransactionID,
	})
}

func (s *Server) handleGetMarketplaceTransactions(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	organizationId := vars["organizationId"]

	if organizationId == "" {
		respondError(w, http.StatusBadRequest, "organization_id is required")
		return
	}

	// 🌍 Get transactions for organization
	transactions, err := GetCarbonCreditTransactions(organizationId, 50)
	if err != nil {
		log.Printf("[Marketplace] Error getting transactions: %v", err)
		respondError(w, http.StatusInternalServerError, "Error fetching transactions")
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"organization_id": organizationId,
		"transactions":    transactions,
		"count":           len(transactions),
	})
}

func (s *Server) handleTransferCredit(w http.ResponseWriter, r *http.Request) {
	var request TransferCreditRequest
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		respondError(w, http.StatusBadRequest, "Invalid JSON payload")
		return
	}

	if request.CreditID == "" || request.FromOrganization == "" || request.ToOrganization == "" {
		respondError(w, http.StatusBadRequest, "credit_id, from_organization and to_organization are required")
		return
	}

	// 🌍 Get credit details
	credit, err := GetCarbonCredit(request.CreditID)
	if err != nil {
		log.Printf("[Marketplace] Credit not found: %v", err)
		respondError(w, http.StatusNotFound, "Credit not found")
		return
	}

	// Verify ownership
	if credit.OrganizationID != request.FromOrganization {
		respondError(w, http.StatusForbidden, "Credit does not belong to the specified organization")
		return
	}

	// 🌍 Transfer credit
	now := time.Now()
	err = UpdateCarbonCreditStatus(request.CreditID, "used", &now)
	if err != nil {
		log.Printf("[Marketplace] Error updating credit status: %v", err)
		respondError(w, http.StatusInternalServerError, "Error transferring credit")
		return
	}

	// 🌍 Create transaction record
	transaction := CarbonCreditTransaction{
		TransactionID:      "TXN-" + generateID(),
		FromCreditID:       request.CreditID,
		FromOrganizationID: request.FromOrganization,
		ToOrganizationID:   request.ToOrganization,
		TransactionType:    "transferred",
		CO2Tonnes:          credit.CO2Tonnes,
		PriceUSD:           request.PriceUSD,
		Status:             "completed",
		InitiatedAt:        time.Now(),
		CompletedAt:        &now,
	}

	err = InsertCarbonCreditTransaction(transaction)
	if err != nil {
		log.Printf("[Marketplace] Error recording transaction: %v", err)
	}

	log.Printf("[Marketplace] Credit %s transferred from %s to %s",
		request.CreditID, request.FromOrganization, request.ToOrganization)

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"status":         "transferred",
		"credit_id":      request.CreditID,
		"from_org":       request.FromOrganization,
		"to_org":         request.ToOrganization,
		"transaction_id": transaction.TransactionID,
	})
}

// ==========================================
// INICIO DEL SERVIDOR
// ==========================================

func (s *Server) Start() error {
	addr := fmt.Sprintf(":%s", s.config.Port)
	s.httpServer = &http.Server{
		Addr:         addr,
		Handler:      s.router,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	log.Printf("[Go Backend] Starting server on port %s", s.config.Port)
	log.Printf("[Go Backend] Go version: %s", runtime.Version())
	log.Printf("[Go Backend] CPUs: %d", runtime.NumCPU())

	return s.httpServer.ListenAndServe()
}

func (s *Server) Stop(ctx context.Context) error {
	log.Println("[Go Backend] Shutting down server...")
	return s.httpServer.Shutdown(ctx)
}

// ==========================================
// MAIN
// ==========================================

func main() {
	// Load .env file
	if err := godotenv.Load(); err != nil {
		log.Printf("[Go Backend] Warning: Error loading .env file: %v", err)
	}

	config := loadConfig()

	// 🌍 Initialize database connection
	dbConfig := DatabaseConfig{
		Host:        config.DBHost,
		Port:        config.DBPort,
		User:        config.DBUser,
		Password:    config.DBPassword,
		DBName:      config.DBName,
		SSLMode:     config.DBSSLMode,
		DatabaseURL: config.DatabaseURL, // Use DATABASE_URL if available
	}

	if err := InitDatabase(dbConfig); err != nil {
		log.Printf("[Go Backend] Warning: Database initialization failed: %v", err)
		log.Println("[Go Backend] Continuing without database (mock mode)")
	} else {
		// Verificar health de database
		if err := CheckDatabaseHealth(); err != nil {
			log.Printf("[Go Backend] Database health check failed: %v", err)
		} else {
			log.Println("[Go Backend] ✅ Database health check passed")
		}
	}

	// 🌍 Initialize real-time stream processor
	streamProcessor = NewCarbonStreamProcessor(100, 30*time.Second)
	ctx := context.Background()
	go streamProcessor.Start(ctx)
	log.Println("[Go Backend] 🌍 Real-time carbon stream processor iniciado")

	server := NewServer(config)

	// Manejar shutdown gracefully
	go func() {
		sigChan := make(chan os.Signal, 1)
		signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)
		<-sigChan

		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()

		// Cerrar database connection
		if err := CloseDatabase(); err != nil {
			log.Printf("[Go Backend] Error closing database: %v", err)
		}

		if err := server.Stop(ctx); err != nil {
			log.Printf("[Go Backend] Error during shutdown: %v", err)
		}
	}()

	if err := server.Start(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("[Go Backend] Failed to start server: %v", err)
	}
}
