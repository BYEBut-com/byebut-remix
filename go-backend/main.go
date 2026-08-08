/**
 * ByeBut Remix - Microservicio Go de Alto Rendimiento
 * 
 * Responsabilidades:
 * - Ingesta ultrarrápida de señales de actividad de dispositivos
 * - Recepción de métricas de carbono y eventos anti-manipulación
 * - Procesamiento de latidos (heartbeats) de agentes de dispositivos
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
)

// ==========================================
// CONFIGURACIÓN
// ==========================================

type Config struct {
	Port            string
	DatabaseURL     string
	RedisURL        string
	JWTSecret       string
	EnableMetrics   bool
	EnableTracing   bool
	LogLevel        string
}

func loadConfig() Config {
	port := getEnv("PORT", "8081")
	return Config{
		Port:            port,
		DatabaseURL:     getEnv("DATABASE_URL", ""),
		RedisURL:        getEnv("REDIS_URL", "redis://localhost:6379"),
		JWTSecret:       getEnv("JWT_SECRET", ""),
		EnableMetrics:   getEnv("ENABLE_METRICS", "true") == "true",
		EnableTracing:   getEnv("ENABLE_TRACING", "true") == "true",
		LogLevel:        getEnv("LOG_LEVEL", "info"),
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
	DeviceID    string    `json:"device_id"`
	UserID      string    `json:"user_id"`
	EventType   string    `json:"event_type"` // "app_open", "app_close", "screen_on", "screen_off", etc.
	AppName     string    `json:"app_name,omitempty"`
	Timestamp   time.Time `json:"timestamp"`
	DurationMs  int64     `json:"duration_ms,omitempty"`
	Metadata    map[string]interface{} `json:"metadata,omitempty"`
}

// CarbonMetric representa una métrica de huella de carbono
type CarbonMetric struct {
	DeviceID      string    `json:"device_id"`
	UserID        string    `json:"user_id"`
	Timestamp     time.Time `json:"timestamp"`
	CO2Grams      float64   `json:"co2_grams"`
	Source        string    `json:"source"` // "screen_time", "network", "compute"
	Metadata      map[string]interface{} `json:"metadata,omitempty"`
}

// AntiTamperingEvent representa un evento anti-manipulación
type AntiTamperingEvent struct {
	DeviceID    string    `json:"device_id"`
	UserID      string    `json:"user_id"`
	EventType   string    `json:"event_type"` // "root_detected", "time_manipulation", "vpn_detected"
	Timestamp   time.Time `json:"timestamp"`
	Severity    string    `json:"severity"` // "low", "medium", "high", "critical"
	Description string    `json:"description"`
	Metadata    map[string]interface{} `json:"metadata,omitempty"`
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
	config     Config
	router     *mux.Router
	httpServer *http.Server
	startTime  time.Ticker
}

func NewServer(config Config) *Server {
	router := mux.NewRouter()
	
	server := &Server{
		config: config,
		router: router,
		startTime: *time.NewTicker(time.Second),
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
		"status": "received",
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
		"status": "received",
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
		"count": len(signals),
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
		"status": "received",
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
		"count": len(metrics),
	})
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
		"status": "received",
		"event_id": generateID(),
	})
}

func (s *Server) handleMetrics(w http.ResponseWriter, r *http.Request) {
	// Métricas básicas del servidor
	metrics := map[string]interface{}{
		"uptime_seconds": time.Since(time.Now()).Seconds(),
		"goroutines": runtime.NumGoroutine(),
		"memory_alloc": runtime.MemStats{}.Alloc,
		"heap_objects": runtime.MemStats{}.HeapObjects,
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
	config := loadConfig()
	
	server := NewServer(config)
	
	// Manejar shutdown gracefully
	go func() {
		sigChan := make(chan os.Signal, 1)
		signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)
		<-sigChan
		
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		
		if err := server.Stop(ctx); err != nil {
			log.Printf("[Go Backend] Error during shutdown: %v", err)
		}
	}()
	
	if err := server.Start(); err != nil && err != http.ErrServerClosed {
		log.Fatalf("[Go Backend] Failed to start server: %v", err)
	}
}
