/**
 * ByeBut Go Backend - Real-time Data Integration (Simplificado)
 *
 * Sistema de streaming y procesamiento en tiempo real
 * para métricas de carbono desde device agents
 */

package main

import (
	"context"
	"log"
	"sync"
	"time"
)

// ==========================================
// REAL-TIME STREAMING SYSTEM
// ==========================================

// CarbonStreamProcessor procesa streams de datos de carbono en tiempo real
type CarbonStreamProcessor struct {
	mu            sync.RWMutex
	deviceStreams map[string]*DeviceStream
	metricsBuffer []CarbonMetrics
	bufferSize    int
	flushInterval time.Duration
	stopChan      chan struct{}
}

// DeviceStream representa un stream de datos de un dispositivo
type DeviceStream struct {
	DeviceID       string
	UserID         string
	OrganizationID string
	LastUpdate     time.Time
	IsActive       bool
	MetricsCount   int
}

// NewCarbonStreamProcessor crea un nuevo procesador de streams
func NewCarbonStreamProcessor(bufferSize int, flushInterval time.Duration) *CarbonStreamProcessor {
	return &CarbonStreamProcessor{
		deviceStreams: make(map[string]*DeviceStream),
		metricsBuffer: make([]CarbonMetrics, 0, bufferSize),
		bufferSize:    bufferSize,
		flushInterval: flushInterval,
		stopChan:      make(chan struct{}),
	}
}

// Start inicia el procesador de streams
func (p *CarbonStreamProcessor) Start(ctx context.Context) {
	log.Println("[Carbon Stream] 🌍 Iniciando procesador de streams en tiempo real")

	// Buffer flush timer
	ticker := time.NewTicker(p.flushInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			log.Println("[Carbon Stream] Deteniendo procesador de streams")
			return
		case <-p.stopChan:
			log.Println("[Carbon Stream] Deteniendo procesador de streams")
			return
		case <-ticker.C:
			p.flushBuffer()
		}
	}
}

// Stop detiene el procesador de streams
func (p *CarbonStreamProcessor) Stop() {
	close(p.stopChan)
}

// ProcessMetric procesa una métrica de carbono en tiempo real
func (p *CarbonStreamProcessor) ProcessMetric(metric CarbonMetrics) error {
	p.mu.Lock()
	defer p.mu.Unlock()

	// Actualizar o crear stream del dispositivo
	stream, exists := p.deviceStreams[metric.DeviceID]
	if !exists {
		stream = &DeviceStream{
			DeviceID:       metric.DeviceID,
			UserID:         metric.UserID,
			OrganizationID: metric.OrganizationID,
			IsActive:       true,
			MetricsCount:   0,
		}
		p.deviceStreams[metric.DeviceID] = stream
	}

	// Actualizar stream
	stream.LastUpdate = time.Now()
	stream.MetricsCount++
	stream.IsActive = true

	// Agregar al buffer
	p.metricsBuffer = append(p.metricsBuffer, metric)

	// Si el buffer está lleno, hacer flush inmediato
	if len(p.metricsBuffer) >= p.bufferSize {
		go p.flushBuffer()
	}

	log.Printf("[Carbon Stream] Métrica procesada: Device %s, Buffer size: %d/%d",
		metric.DeviceID, len(p.metricsBuffer), p.bufferSize)

	return nil
}

// flushBuffer guarda el buffer en la base de datos
func (p *CarbonStreamProcessor) flushBuffer() {
	p.mu.Lock()
	defer p.mu.Unlock()

	if len(p.metricsBuffer) == 0 {
		return
	}

	log.Printf("[Carbon Stream] Flushing %d métricas a database", len(p.metricsBuffer))

	// Guardar todas las métricas en batch
	for _, metric := range p.metricsBuffer {
		if err := InsertCarbonMetric(metric); err != nil {
			log.Printf("[Carbon Stream] Error insertando métrica: %v", err)
		}
	}

	// Limpiar buffer
	p.metricsBuffer = make([]CarbonMetrics, 0, p.bufferSize)

	log.Printf("[Carbon Stream] ✅ Buffer flushed correctamente")
}

// GetActiveStreams obtiene los streams activos
func (p *CarbonStreamProcessor) GetActiveStreams() map[string]*DeviceStream {
	p.mu.RLock()
	defer p.mu.RUnlock()

	// Crear copia para evitar race conditions
	activeStreams := make(map[string]*DeviceStream)
	for id, stream := range p.deviceStreams {
		if stream.IsActive && time.Since(stream.LastUpdate) < 5*time.Minute {
			activeStreams[id] = stream
		}
	}

	return activeStreams
}

// ==========================================
// HELPER FUNCTIONS
// ==========================================

// getString obtiene un string del map de forma segura
func getString(data map[string]interface{}, key string) string {
	if val, ok := data[key].(string); ok {
		return val
	}
	return ""
}

// getFloat obtiene un float del map de forma segura
func getFloat(data map[string]interface{}, key string) float64 {
	if val, ok := data[key].(float64); ok {
		return val
	}
	return 0.0
}

// Variable global para el stream processor (se inicializará en main)
var streamProcessor *CarbonStreamProcessor
