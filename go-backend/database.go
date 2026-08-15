/**
 * ByeBut Go Backend - Database Connection
 *
 * Conexión a PostgreSQL para Carbon Engine
 * usando lib/pq (driver PostgreSQL puro)
 */

package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"time"

	_ "github.com/lib/pq"
)

// DB representa la conexión a la base de datos
var DB *sql.DB

// maskPassword oculta la contraseña en logs
func maskPassword(connStr string) string {
	// Reemplazar password=VALUE con password=***
	replaced := ""
	start := 0
	for i := 0; i < len(connStr); i++ {
		if i+9 < len(connStr) && connStr[i:i+9] == "password=" {
			replaced += connStr[start:i] + "password=***"
			j := i + 9
			for j < len(connStr) && connStr[j] != ' ' && connStr[j] != '&' {
				j++
			}
			start = j
			i = j - 1
		}
	}
	if start < len(connStr) {
		replaced += connStr[start:]
	}
	if replaced == "" {
		return connStr
	}
	return replaced
}

// DatabaseConfig configuración de la base de datos
type DatabaseConfig struct {
	Host        string
	Port        string
	User        string
	Password    string
	DBName      string
	SSLMode     string
	DatabaseURL string // Optional: complete DATABASE_URL for Supabase
}

// InitDatabase inicializa la conexión a la base de datos
func InitDatabase(config DatabaseConfig) error {
	var connStr string

	// Use DATABASE_URL if available (preferred for Supabase)
	if config.DatabaseURL != "" {
		connStr = config.DatabaseURL
		log.Printf("[Database] Using DATABASE_URL for connection: %s", maskPassword(connStr))
	} else {
		connStr = fmt.Sprintf(
			"host=%s port=%s user=%s password=%s dbname=%s sslmode=%s",
			config.Host, config.Port, config.User, config.Password, config.DBName, config.SSLMode,
		)
		log.Printf("[Database] Using individual params: %s", maskPassword(connStr))
	}

	var err error
	DB, err = sql.Open("postgres", connStr)
	if err != nil {
		return fmt.Errorf("error opening database: %w", err)
	}

	// Configurar connection pool
	DB.SetMaxOpenConns(25)
	DB.SetMaxIdleConns(5)
	DB.SetConnMaxLifetime(5 * time.Minute)

	// Verificar conexión
	if err = DB.Ping(); err != nil {
		return fmt.Errorf("error connecting to database: %w", err)
	}

	log.Println("[Database] ✅ Conexión a PostgreSQL establecida correctamente")
	return nil
}

// CloseDatabase cierra la conexión a la base de datos
func CloseDatabase() error {
	if DB != nil {
		return DB.Close()
	}
	return nil
}

// ==========================================
// CARBON METRICS QUERIES
// ==========================================

// InsertCarbonMetric inserta una métrica de carbono en la base de datos
func InsertCarbonMetric(metric CarbonMetrics) error {
	// Usar el tipo json para PostgreSQL
	var metadataJSON interface{} = "{}"
	if metric.Metadata != nil {
		metadataJSON = metric.Metadata
	}

	query := `
		INSERT INTO carbon_metrics (
			device_id, user_id, organization_id,
			screen_time_reduction_kwh, battery_optimization_kwh, network_efficiency_kwh, total_energy_saved_kwh,
			co2_saved_grams, co2_equivalent_tonnes,
			device_lifetime_extended_days, e_waste_reduced_kg,
			productivity_hours_saved, productivity_value_usd,
			metadata
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
	`

	_, err := DB.Exec(query,
		metric.DeviceID, metric.UserID, metric.OrganizationID,
		metric.ScreenTimeReductionKWh, metric.BatteryOptimizationKWh, metric.NetworkEfficiencyKWh, metric.TotalEnergySavedKWh,
		metric.CO2SavedGrams, metric.CO2EquivalentTonnes,
		metric.DeviceLifetimeExtendedDays, metric.EWasteReducedKg,
		metric.ProductivityHoursSaved, metric.ProductivityValueUSD,
		metadataJSON,
	)

	if err != nil {
		return fmt.Errorf("error inserting carbon metric: %w", err)
	}

	log.Printf("[Database] Carbon metric insertada para device %s", metric.DeviceID)
	return nil
}

// GetCarbonMetricsByOrganization obtiene métricas de carbono para una organización
func GetCarbonMetricsByOrganization(organizationID string, periodStart, periodEnd time.Time) ([]CarbonMetrics, error) {
	query := `
		SELECT device_id, user_id, organization_id,
			   screen_time_reduction_kwh, battery_optimization_kwh, network_efficiency_kwh, total_energy_saved_kwh,
			   co2_saved_grams, co2_equivalent_tonnes,
			   device_lifetime_extended_days, e_waste_reduced_kg,
			   productivity_hours_saved, productivity_value_usd,
			   metadata, timestamp
		FROM carbon_metrics
		WHERE organization_id = $1 AND timestamp BETWEEN $2 AND $3
		ORDER BY timestamp DESC
	`

	rows, err := DB.Query(query, organizationID, periodStart, periodEnd)
	if err != nil {
		return nil, fmt.Errorf("error querying carbon metrics: %w", err)
	}
	defer rows.Close()

	var metrics []CarbonMetrics
	for rows.Next() {
		var metric CarbonMetrics
		err := rows.Scan(
			&metric.DeviceID, &metric.UserID, &metric.OrganizationID,
			&metric.ScreenTimeReductionKWh, &metric.BatteryOptimizationKWh, &metric.NetworkEfficiencyKWh, &metric.TotalEnergySavedKWh,
			&metric.CO2SavedGrams, &metric.CO2EquivalentTonnes,
			&metric.DeviceLifetimeExtendedDays, &metric.EWasteReducedKg,
			&metric.ProductivityHoursSaved, &metric.ProductivityValueUSD,
			&metric.Metadata, &metric.Timestamp,
		)
		if err != nil {
			return nil, fmt.Errorf("error scanning carbon metric: %w", err)
		}
		metrics = append(metrics, metric)
	}

	return metrics, nil
}

// ==========================================
// CARBON CREDITS QUERIES
// ==========================================

// InsertCarbonCredit inserta un crédito de carbono en la base de datos
func InsertCarbonCredit(credit CarbonCredit) error {
	// Convertir a JSON string para PostgreSQL
	var verificationDataJSON []byte
	var err error
	if credit.VerificationData != nil {
		verificationDataJSON, err = json.Marshal(credit.VerificationData)
		if err != nil {
			log.Printf("[Database] Warning: Error marshaling verification_data: %v", err)
			verificationDataJSON = []byte("{}")
		}
	} else {
		verificationDataJSON = []byte("{}")
	}

	var metadataJSON []byte
	if credit.Metadata != nil {
		metadataJSON, err = json.Marshal(credit.Metadata)
		if err != nil {
			log.Printf("[Database] Warning: Error marshaling metadata: %v", err)
			metadataJSON = []byte("{}")
		}
	} else {
		metadataJSON = []byte("{}")
	}

	query := `
		INSERT INTO carbon_credits (
			credit_id, organization_id, co2_grams, co2_tonnes, energy_saved_kwh,
			status, issued_at, expires_at, certification_id, certification_level, verification_data, metadata
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		RETURNING id
	`

	var id string
	err = DB.QueryRow(query,
		credit.CreditID, credit.OrganizationID, credit.CO2Grams, credit.CO2Tonnes, credit.EnergySavedKWh,
		credit.Status, credit.IssuedAt, credit.ExpiresAt, credit.CertificationID, credit.CertificationLevel,
		verificationDataJSON, metadataJSON,
	).Scan(&id)

	if err != nil {
		return fmt.Errorf("error inserting carbon credit: %w", err)
	}

	log.Printf("[Database] Carbon credit %s insertado para organización %s", credit.CreditID, credit.OrganizationID)
	return nil
}

// GetCarbonCredit obtiene un crédito de carbono por ID
func GetCarbonCredit(creditID string) (*CarbonCredit, error) {
	query := `
		SELECT id, credit_id, organization_id, co2_grams, co2_tonnes, energy_saved_kwh,
			   status, issued_at, expires_at, used_at, certification_id, certification_level, verification_data, metadata
		FROM carbon_credits
		WHERE credit_id = $1
	`

	var credit CarbonCredit
	var verificationDataJSON []byte
	var metadataJSON []byte

	err := DB.QueryRow(query, creditID).Scan(
		&credit.ID, &credit.CreditID, &credit.OrganizationID, &credit.CO2Grams, &credit.CO2Tonnes, &credit.EnergySavedKWh,
		&credit.Status, &credit.IssuedAt, &credit.ExpiresAt, &credit.UsedAt, &credit.CertificationID,
		&credit.CertificationLevel, &verificationDataJSON, &metadataJSON,
	)

	if err != nil {
		return nil, fmt.Errorf("error getting carbon credit: %w", err)
	}

	// Unmarshal JSON fields
	if len(verificationDataJSON) > 0 {
		json.Unmarshal(verificationDataJSON, &credit.VerificationData)
	}
	if len(metadataJSON) > 0 {
		json.Unmarshal(metadataJSON, &credit.Metadata)
	}

	return &credit, nil
}

// GetActiveCarbonCreditsByOrganization obtiene créditos activos de una organización
func GetActiveCarbonCreditsByOrganization(organizationID string) ([]CarbonCredit, error) {
	query := `
		SELECT id, credit_id, organization_id, co2_grams, co2_tonnes, energy_saved_kwh,
			   status, issued_at, expires_at, used_at, certification_id, certification_level, verification_data, metadata
		FROM carbon_credits
		WHERE organization_id = $1 AND status = 'active' AND expires_at > NOW()
		ORDER BY issued_at DESC
	`

	rows, err := DB.Query(query, organizationID)
	if err != nil {
		return nil, fmt.Errorf("error querying carbon credits: %w", err)
	}
	defer rows.Close()

	var credits []CarbonCredit
	for rows.Next() {
		var credit CarbonCredit
		var verificationDataJSON []byte
		var metadataJSON []byte

		err := rows.Scan(
			&credit.ID, &credit.CreditID, &credit.OrganizationID, &credit.CO2Grams, &credit.CO2Tonnes, &credit.EnergySavedKWh,
			&credit.Status, &credit.IssuedAt, &credit.ExpiresAt, &credit.UsedAt, &credit.CertificationID,
			&credit.CertificationLevel, &verificationDataJSON, &metadataJSON,
		)
		if err != nil {
			return nil, fmt.Errorf("error scanning carbon credit: %w", err)
		}

		// Unmarshal JSON fields
		if len(verificationDataJSON) > 0 {
			json.Unmarshal(verificationDataJSON, &credit.VerificationData)
		}
		if len(metadataJSON) > 0 {
			json.Unmarshal(metadataJSON, &credit.Metadata)
		}

		credits = append(credits, credit)
	}

	return credits, nil
}

// UpdateCarbonCreditStatus actualiza el estado de un crédito de carbono
func UpdateCarbonCreditStatus(creditID string, status string, usedAt *time.Time) error {
	query := `
		UPDATE carbon_credits
		SET status = $1, used_at = $2, updated_at = NOW()
		WHERE credit_id = $3
	`

	_, err := DB.Exec(query, status, usedAt, creditID)
	if err != nil {
		return fmt.Errorf("error updating carbon credit status: %w", err)
	}

	log.Printf("[Database] Carbon credit %s status updated to %s", creditID, status)
	return nil
}

// ExpireCarbonCredits marca como expirados los créditos vencidos
func ExpireCarbonCredits() error {
	query := `
		UPDATE carbon_credits
		SET status = 'expired', updated_at = NOW()
		WHERE status = 'active' AND expires_at < NOW()
	`

	result, err := DB.Exec(query)
	if err != nil {
		return fmt.Errorf("error expiring carbon credits: %w", err)
	}

	rowsAffected, _ := result.RowsAffected()
	log.Printf("[Database] %d carbon credits expired", rowsAffected)
	return nil
}

// GetCarbonCreditsSummary obtiene un resumen de créditos de carbono por organización
func GetCarbonCreditsSummary(organizationID string) (map[string]interface{}, error) {
	query := `
		SELECT
			COUNT(*) FILTER (WHERE status = 'active' AND expires_at > NOW()) as active_credits,
			COUNT(*) FILTER (WHERE status = 'used') as used_credits,
			COUNT(*) FILTER (WHERE status = 'expired') as expired_credits,
			COALESCE(SUM(co2_tonnes) FILTER (WHERE status = 'active' AND expires_at > NOW()), 0) as active_co2_tonnes,
			COALESCE(SUM(co2_tonnes) FILTER (WHERE status = 'used'), 0) as used_co2_tonnes,
			COALESCE(SUM(energy_saved_kwh) FILTER (WHERE status = 'active' AND expires_at > NOW()), 0) as active_energy_kwh
		FROM carbon_credits
		WHERE organization_id = $1
	`

	var (
		activeCredits   int
		usedCredits     int
		expiredCredits  int
		activeCO2Tonnes float64
		usedCO2Tonnes   float64
		activeEnergyKWh float64
	)

	err := DB.QueryRow(query, organizationID).Scan(
		&activeCredits, &usedCredits, &expiredCredits,
		&activeCO2Tonnes, &usedCO2Tonnes, &activeEnergyKWh,
	)

	if err != nil {
		return nil, fmt.Errorf("error getting carbon credits summary: %w", err)
	}

	return map[string]interface{}{
		"active_credits":    activeCredits,
		"used_credits":      usedCredits,
		"expired_credits":   expiredCredits,
		"active_co2_tonnes": activeCO2Tonnes,
		"used_co2_tonnes":   usedCO2Tonnes,
		"active_energy_kwh": activeEnergyKWh,
	}, nil
}

// ==========================================
// CARBON CREDIT TRANSACTIONS (MARKETPLACE)
// ==========================================

// CarbonCreditTransaction representa una transacción de créditos de carbono
type CarbonCreditTransaction struct {
	ID                  string                 `json:"id,omitempty"`
	TransactionID       string                 `json:"transaction_id"`
	FromCreditID        string                 `json:"from_credit_id,omitempty"`
	ToCreditID          string                 `json:"to_credit_id,omitempty"`
	FromOrganizationID  string                 `json:"from_organization_id,omitempty"`
	ToOrganizationID    string                 `json:"to_organization_id,omitempty"`
	TransactionType     string                 `json:"transaction_type"` // "issued", "transferred", "used", "expired", "revoked"
	CO2Tonnes           float64                `json:"co2_tonnes"`
	PriceUSD            float64                `json:"price_usd,omitempty"`
	Status              string                 `json:"status"` // "pending", "completed", "failed", "cancelled"
	MarketplaceID       string                 `json:"marketplace_id,omitempty"`
	ListingPriceUSD     float64                `json:"listing_price_usd,omitempty"`
	SoldPriceUSD        float64                `json:"sold_price_usd,omitempty"`
	TransactionMetadata map[string]interface{} `json:"transaction_metadata,omitempty"`
	InitiatedAt         time.Time              `json:"initiated_at"`
	CompletedAt         *time.Time             `json:"completed_at,omitempty"`
}

// InsertCarbonCreditTransaction inserta una transacción de créditos de carbono
func InsertCarbonCreditTransaction(transaction CarbonCreditTransaction) error {
	var transactionMetadataJSON []byte
	var err error
	if transaction.TransactionMetadata != nil {
		transactionMetadataJSON, err = json.Marshal(transaction.TransactionMetadata)
		if err != nil {
			log.Printf("[Database] Warning: Error marshaling transaction_metadata: %v", err)
			transactionMetadataJSON = []byte("{}")
		}
	} else {
		transactionMetadataJSON = []byte("{}")
	}

	query := `
		INSERT INTO carbon_credit_transactions (
			transaction_id, from_credit_id, to_credit_id, from_organization_id, to_organization_id,
			transaction_type, co2_tonnes, price_usd, status,
			marketplace_id, listing_price_usd, sold_price_usd, transaction_metadata
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
		RETURNING id
	`

	var id string
	err = DB.QueryRow(query,
		transaction.TransactionID, transaction.FromCreditID, transaction.ToCreditID,
		transaction.FromOrganizationID, transaction.ToOrganizationID,
		transaction.TransactionType, transaction.CO2Tonnes, transaction.PriceUSD, transaction.Status,
		transaction.MarketplaceID, transaction.ListingPriceUSD, transaction.SoldPriceUSD,
		transactionMetadataJSON,
	).Scan(&id)

	if err != nil {
		return fmt.Errorf("error inserting carbon credit transaction: %w", err)
	}

	log.Printf("[Database] Carbon credit transaction %s inserted", transaction.TransactionID)
	return nil
}

// GetCarbonCreditTransactions obtiene transacciones de créditos de carbono
func GetCarbonCreditTransactions(organizationID string, limit int) ([]CarbonCreditTransaction, error) {
	query := `
		SELECT id, transaction_id, from_credit_id, to_credit_id, from_organization_id, to_organization_id,
			   transaction_type, co2_tonnes, price_usd, status,
			   marketplace_id, listing_price_usd, sold_price_usd, transaction_metadata,
			   initiated_at, completed_at
		FROM carbon_credit_transactions
		WHERE from_organization_id = $1 OR to_organization_id = $1
		ORDER BY initiated_at DESC
		LIMIT $2
	`

	rows, err := DB.Query(query, organizationID, limit)
	if err != nil {
		return nil, fmt.Errorf("error querying carbon credit transactions: %w", err)
	}
	defer rows.Close()

	var transactions []CarbonCreditTransaction
	for rows.Next() {
		var transaction CarbonCreditTransaction
		var transactionMetadataJSON []byte

		err := rows.Scan(
			&transaction.ID, &transaction.TransactionID, &transaction.FromCreditID, &transaction.ToCreditID,
			&transaction.FromOrganizationID, &transaction.ToOrganizationID,
			&transaction.TransactionType, &transaction.CO2Tonnes, &transaction.PriceUSD, &transaction.Status,
			&transaction.MarketplaceID, &transaction.ListingPriceUSD, &transaction.SoldPriceUSD,
			&transactionMetadataJSON, &transaction.InitiatedAt, &transaction.CompletedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("error scanning carbon credit transaction: %w", err)
		}

		// Unmarshal JSON field
		if len(transactionMetadataJSON) > 0 {
			json.Unmarshal(transactionMetadataJSON, &transaction.TransactionMetadata)
		}

		transactions = append(transactions, transaction)
	}

	return transactions, nil
}

// ==========================================
// AGGREGATED METRICS
// ==========================================

// CarbonAggregatedMetrics representa métricas agregadas por período
type CarbonAggregatedMetrics struct {
	ID                      string                 `json:"id,omitempty"`
	OrganizationID          string                 `json:"organization_id"`
	PeriodStart             time.Time              `json:"period_start"`
	PeriodEnd               time.Time              `json:"period_end"`
	PeriodType              string                 `json:"period_type"` // "daily", "weekly", "monthly", "quarterly", "yearly"
	TotalEnergySavedKWh     float64                `json:"total_energy_saved_kwh"`
	TotalCO2SavedTonnes     float64                `json:"total_co2_saved_tonnes"`
	TotalCO2SavedGrams      float64                `json:"total_co2_saved_grams"`
	DeviceCount             int                    `json:"device_count"`
	EmployeeCount           int                    `json:"employee_count"`
	MonetaryValueUSD        float64                `json:"monetary_value_usd"`
	ProductivityValueUSD    float64                `json:"productivity_value_usd"`
	TotalValueUSD           float64                `json:"total_value_usd"`
	CarbonCreditMarketValue float64                `json:"carbon_credit_market_value"`
	CarbonIntensityAvg      float64                `json:"carbon_intensity_avg"`
	EnergyEfficiencyScore   float64                `json:"energy_efficiency_score"`
	WellnessScore           float64                `json:"wellness_score"`
	TotalCreditsIssued      int                    `json:"total_credits_issued"`
	ActiveCredits           int                    `json:"active_credits"`
	UsedCredits             int                    `json:"used_credits"`
	ExpiredCredits          int                    `json:"expired_credits"`
	Metadata                map[string]interface{} `json:"metadata,omitempty"`
	CreatedAt               time.Time              `json:"created_at"`
	UpdatedAt               time.Time              `json:"updated_at"`
}

// InsertAggregatedMetrics inserta métricas agregadas
func InsertAggregatedMetrics(metrics CarbonAggregatedMetrics) error {
	var metadataJSON []byte
	var err error
	if metrics.Metadata != nil {
		metadataJSON, err = json.Marshal(metrics.Metadata)
		if err != nil {
			log.Printf("[Database] Warning: Error marshaling metadata: %v", err)
			metadataJSON = []byte("{}")
		}
	} else {
		metadataJSON = []byte("{}")
	}

	query := `
		INSERT INTO carbon_aggregated_metrics (
			organization_id, period_start, period_end, period_type,
			total_energy_saved_kwh, total_co2_saved_tonnes, total_co2_saved_grams,
			device_count, employee_count, monetary_value_usd, productivity_value_usd, total_value_usd,
			carbon_credit_market_value, carbon_intensity_avg, energy_efficiency_score, wellness_score,
			total_credits_issued, active_credits, used_credits, expired_credits, metadata
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
		ON CONFLICT (organization_id, period_start, period_end, period_type)
		DO UPDATE SET
			total_energy_saved_kwh = EXCLUDED.total_energy_saved_kwh,
			total_co2_saved_tonnes = EXCLUDED.total_co2_saved_tonnes,
			total_co2_saved_grams = EXCLUDED.total_co2_saved_grams,
			device_count = EXCLUDED.device_count,
			employee_count = EXCLUDED.employee_count,
			monetary_value_usd = EXCLUDED.monetary_value_usd,
			productivity_value_usd = EXCLUDED.productivity_value_usd,
			total_value_usd = EXCLUDED.total_value_usd,
			carbon_credit_market_value = EXCLUDED.carbon_credit_market_value,
			carbon_intensity_avg = EXCLUDED.carbon_intensity_avg,
			energy_efficiency_score = EXCLUDED.energy_efficiency_score,
			wellness_score = EXCLUDED.wellness_score,
			total_credits_issued = EXCLUDED.total_credits_issued,
			active_credits = EXCLUDED.active_credits,
			used_credits = EXCLUDED.used_credits,
			expired_credits = EXCLUDED.expired_credits,
			metadata = EXCLUDED.metadata,
			updated_at = NOW()
		RETURNING id
	`

	var id string
	err = DB.QueryRow(query,
		metrics.OrganizationID, metrics.PeriodStart, metrics.PeriodEnd, metrics.PeriodType,
		metrics.TotalEnergySavedKWh, metrics.TotalCO2SavedTonnes, metrics.TotalCO2SavedGrams,
		metrics.DeviceCount, metrics.EmployeeCount, metrics.MonetaryValueUSD, metrics.ProductivityValueUSD, metrics.TotalValueUSD,
		metrics.CarbonCreditMarketValue, metrics.CarbonIntensityAvg, metrics.EnergyEfficiencyScore, metrics.WellnessScore,
		metrics.TotalCreditsIssued, metrics.ActiveCredits, metrics.UsedCredits, metrics.ExpiredCredits, metadataJSON,
	).Scan(&id)

	if err != nil {
		return fmt.Errorf("error inserting aggregated metrics: %w", err)
	}

	log.Printf("[Database] Aggregated metrics inserted for organization %s, period %s", metrics.OrganizationID, metrics.PeriodType)
	return nil
}

// GetAggregatedMetricsByPeriod obtiene métricas agregadas por período
func GetAggregatedMetricsByPeriod(organizationID string, periodType string, limit int) ([]CarbonAggregatedMetrics, error) {
	query := `
		SELECT id, organization_id, period_start, period_end, period_type,
			   total_energy_saved_kwh, total_co2_saved_tonnes, total_co2_saved_grams,
			   device_count, employee_count, monetary_value_usd, productivity_value_usd, total_value_usd,
			   carbon_credit_market_value, carbon_intensity_avg, energy_efficiency_score, wellness_score,
			   total_credits_issued, active_credits, used_credits, expired_credits, metadata,
			   created_at, updated_at
		FROM carbon_aggregated_metrics
		WHERE organization_id = $1 AND period_type = $2
		ORDER BY period_end DESC
		LIMIT $3
	`

	rows, err := DB.Query(query, organizationID, periodType, limit)
	if err != nil {
		return nil, fmt.Errorf("error querying aggregated metrics: %w", err)
	}
	defer rows.Close()

	var metricsList []CarbonAggregatedMetrics
	for rows.Next() {
		var metrics CarbonAggregatedMetrics
		var metadataJSON []byte

		err := rows.Scan(
			&metrics.ID, &metrics.OrganizationID, &metrics.PeriodStart, &metrics.PeriodEnd, &metrics.PeriodType,
			&metrics.TotalEnergySavedKWh, &metrics.TotalCO2SavedTonnes, &metrics.TotalCO2SavedGrams,
			&metrics.DeviceCount, &metrics.EmployeeCount, &metrics.MonetaryValueUSD, &metrics.ProductivityValueUSD, &metrics.TotalValueUSD,
			&metrics.CarbonCreditMarketValue, &metrics.CarbonIntensityAvg, &metrics.EnergyEfficiencyScore, &metrics.WellnessScore,
			&metrics.TotalCreditsIssued, &metrics.ActiveCredits, &metrics.UsedCredits, &metrics.ExpiredCredits, &metadataJSON,
			&metrics.CreatedAt, &metrics.UpdatedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("error scanning aggregated metrics: %w", err)
		}

		// Unmarshal JSON field
		if len(metadataJSON) > 0 {
			json.Unmarshal(metadataJSON, &metrics.Metadata)
		}

		metricsList = append(metricsList, metrics)
	}

	return metricsList, nil
}

// AggregateMetricsFromRaw agrega métricas desde carbon_metrics
func AggregateMetricsFromRaw(organizationID string, periodStart, periodEnd time.Time, periodType string) error {
	query := `
		WITH raw_metrics AS (
			SELECT
				organization_id,
				COUNT(DISTINCT device_id) as device_count,
				SUM(total_energy_saved_kwh) as total_energy_saved_kwh,
				SUM(co2_saved_grams) as total_co2_saved_grams,
				SUM(co2_equivalent_tonnes) as total_co2_saved_tonnes,
				SUM(productivity_value_usd) as productivity_value_usd,
				AVG(productivity_hours_saved) as avg_productivity_hours
			FROM carbon_metrics
			WHERE organization_id = $1 AND timestamp BETWEEN $2 AND $3
			GROUP BY organization_id
		)
		INSERT INTO carbon_aggregated_metrics (
			organization_id, period_start, period_end, period_type,
			total_energy_saved_kwh, total_co2_saved_grams, total_co2_saved_tonnes,
			device_count, productivity_value_usd, employee_count,
			total_value_usd, monetary_value_usd, carbon_credit_market_value,
			carbon_intensity_avg, energy_efficiency_score, wellness_score,
			total_credits_issued, active_credits, used_credits, expired_credits, metadata
		)
		SELECT
			organization_id,
			$2 as period_start,
			$3 as period_end,
			$4 as period_type,
			COALESCE(total_energy_saved_kwh, 0),
			COALESCE(total_co2_saved_grams, 0),
			COALESCE(total_co2_saved_tonnes, 0),
			COALESCE(device_count, 0),
			COALESCE(productivity_value_usd, 0),
			COALESCE(device_count, 0) as employee_count,
			COALESCE(productivity_value_usd, 0) as total_value_usd,
			COALESCE(productivity_value_usd, 0) as monetary_value_usd,
			0 as carbon_credit_market_value,
			COALESCE(total_co2_saved_grams / NULLIF(device_count, 0), 0) as carbon_intensity_avg,
			0 as energy_efficiency_score,
			0 as wellness_score,
			0 as total_credits_issued,
			0 as active_credits,
			0 as used_credits,
			0 as expired_credits,
			'{}'::jsonb as metadata
		FROM raw_metrics
		ON CONFLICT (organization_id, period_start, period_end, period_type)
		DO UPDATE SET
			total_energy_saved_kwh = EXCLUDED.total_energy_saved_kwh,
			total_co2_saved_grams = EXCLUDED.total_co2_saved_grams,
			total_co2_saved_tonnes = EXCLUDED.total_co2_saved_tonnes,
			device_count = EXCLUDED.device_count,
			productivity_value_usd = EXCLUDED.productivity_value_usd,
			employee_count = EXCLUDED.employee_count,
			total_value_usd = EXCLUDED.total_value_usd,
			metadata = EXCLUDED.metadata,
			updated_at = NOW()
	`

	_, err := DB.Exec(query, organizationID, periodStart, periodEnd, periodType)
	if err != nil {
		return fmt.Errorf("error aggregating metrics: %w", err)
	}

	log.Printf("[Database] Metrics aggregated for organization %s, period %s", organizationID, periodType)
	return nil
}

// ==========================================
// CARBON CERTIFICATIONS
// ==========================================

// InsertCarbonCertification inserta una certificación de carbono
func InsertCarbonCertification(certification CarbonCertification) error {
	var metadataJSON []byte
	var err error
	if certification.Metadata != nil {
		metadataJSON, err = json.Marshal(certification.Metadata)
		if err != nil {
			log.Printf("[Database] Warning: Error marshaling metadata: %v", err)
			metadataJSON = []byte("{}")
		}
	} else {
		metadataJSON = []byte("{}")
	}

	query := `
		INSERT INTO carbon_certifications (
			certification_id, organization_id, certification_level, certification_type,
			esg_score, environmental_score, social_score, governance_score,
			issued_at, valid_from, valid_until, revoked_at, revocation_reason,
			verification_method, verification_status, verified_by, verified_at,
			certificate_url, report_url, metadata
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
		RETURNING id
	`

	var id string
	err = DB.QueryRow(query,
		certification.CertificationID, certification.OrganizationID, certification.CertificationLevel, certification.CertificationType,
		certification.ESGScore, certification.EnvironmentalScore, certification.SocialScore, certification.GovernanceScore,
		certification.IssuedAt, certification.ValidFrom, certification.ValidUntil, certification.RevokedAt, certification.RevocationReason,
		certification.VerificationMethod, certification.VerificationStatus, certification.VerifiedBy, certification.VerifiedAt,
		certification.CertificateURL, certification.ReportURL, metadataJSON,
	).Scan(&id)

	if err != nil {
		return fmt.Errorf("error inserting carbon certification: %w", err)
	}

	log.Printf("[Database] Carbon certification %s inserted for organization %s", certification.CertificationID, certification.OrganizationID)
	return nil
}

// GetActiveCertificationsByOrganization obtiene certificaciones activas
func GetActiveCertificationsByOrganization(organizationID string) ([]CarbonCertification, error) {
	query := `
		SELECT id, certification_id, organization_id, certification_level, certification_type,
			   esg_score, environmental_score, social_score, governance_score,
			   issued_at, valid_from, valid_until, revoked_at, revocation_reason,
			   verification_method, verification_status, verified_by, verified_at,
			   certificate_url, report_url, metadata, created_at, updated_at
		FROM carbon_certifications
		WHERE organization_id = $1 AND valid_until > NOW() AND verification_status = 'verified'
		ORDER BY valid_until DESC
	`

	rows, err := DB.Query(query, organizationID)
	if err != nil {
		return nil, fmt.Errorf("error querying carbon certifications: %w", err)
	}
	defer rows.Close()

	var certifications []CarbonCertification
	for rows.Next() {
		var certification CarbonCertification
		var metadataJSON []byte

		err := rows.Scan(
			&certification.ID, &certification.CertificationID, &certification.OrganizationID,
			&certification.CertificationLevel, &certification.CertificationType,
			&certification.ESGScore, &certification.EnvironmentalScore, &certification.SocialScore, &certification.GovernanceScore,
			&certification.IssuedAt, &certification.ValidFrom, &certification.ValidUntil, &certification.RevokedAt, &certification.RevocationReason,
			&certification.VerificationMethod, &certification.VerificationStatus, &certification.VerifiedBy, &certification.VerifiedAt,
			&certification.CertificateURL, &certification.ReportURL, &metadataJSON, &certification.CreatedAt, &certification.UpdatedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("error scanning carbon certification: %w", err)
		}

		// Unmarshal JSON field
		if len(metadataJSON) > 0 {
			json.Unmarshal(metadataJSON, &certification.Metadata)
		}

		certifications = append(certifications, certification)
	}

	return certifications, nil
}

// ==========================================
// ESG SCORE QUERIES
// ==========================================

// InsertESGScore inserta un puntaje ESG en la base de datos
func InsertESGScore(score ESGScore) error {
	// Convertir a JSON string para PostgreSQL
	var calculationMetadataJSON []byte
	var err error
	if score.CalculationMetadata != nil {
		calculationMetadataJSON, err = json.Marshal(score.CalculationMetadata)
		if err != nil {
			log.Printf("[Database] Warning: Error marshaling calculation_metadata: %v", err)
			calculationMetadataJSON = []byte("{}")
		}
	} else {
		calculationMetadataJSON = []byte("{}")
	}

	query := `
		INSERT INTO esg_scores (
			organization_id, score, environmental, social, governance,
			carbon_intensity, energy_efficiency, waste_reduction, wellness_score,
			esg_compliance, certification_level, calculation_metadata
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		ON CONFLICT (organization_id)
		DO UPDATE SET
			score = EXCLUDED.score,
			environmental = EXCLUDED.environmental,
			social = EXCLUDED.social,
			governance = EXCLUDED.governance,
			carbon_intensity = EXCLUDED.carbon_intensity,
			energy_efficiency = EXCLUDED.energy_efficiency,
			waste_reduction = EXCLUDED.waste_reduction,
			wellness_score = EXCLUDED.wellness_score,
			esg_compliance = EXCLUDED.esg_compliance,
			certification_level = EXCLUDED.certification_level,
			calculation_metadata = EXCLUDED.calculation_metadata,
			calculated_at = NOW()
	`

	_, err = DB.Exec(query,
		score.OrganizationID, score.Score, score.Environmental, score.Social, score.Governance,
		score.CarbonIntensity, score.EnergyEfficiency, score.WasteReduction, score.WellnessScore,
		score.ESGCompliance, score.CertificationLevel, calculationMetadataJSON,
	)

	if err != nil {
		return fmt.Errorf("error inserting ESG score: %w", err)
	}

	log.Printf("[Database] ESG score insertado para organización %s: %.1f", score.OrganizationID, score.Score)
	return nil
}

// GetESGScore obtiene el puntaje ESG de una organización
func GetESGScore(organizationID string) (*ESGScore, error) {
	query := `
		SELECT organization_id, score, environmental, social, governance,
			   carbon_intensity, energy_efficiency, waste_reduction, wellness_score,
			   esg_compliance, certification_level, calculation_metadata, calculated_at
		FROM esg_scores
		WHERE organization_id = $1
	`

	var score ESGScore
	var calculationMetadataJSON []byte

	err := DB.QueryRow(query, organizationID).Scan(
		&score.OrganizationID, &score.Score, &score.Environmental, &score.Social, &score.Governance,
		&score.CarbonIntensity, &score.EnergyEfficiency, &score.WasteReduction, &score.WellnessScore,
		&score.ESGCompliance, &score.CertificationLevel, &calculationMetadataJSON, &score.CalculatedAt,
	)

	if err != nil {
		return nil, fmt.Errorf("error getting ESG score: %w", err)
	}

	// Unmarshal JSON field
	if len(calculationMetadataJSON) > 0 {
		json.Unmarshal(calculationMetadataJSON, &score.CalculationMetadata)
	}

	return &score, nil
}

// ==========================================
// AGGREGATED METRICS QUERIES
// ==========================================

// GetOrganizationCarbonMetrics obtiene métricas agregadas de carbono para una organización
func GetOrganizationCarbonMetrics(organizationID string) (map[string]interface{}, error) {
	// Query para métricas agregadas
	query := `
		SELECT 
			COALESCE(SUM(total_energy_saved_kwh), 0) as total_energy_saved_kwh,
			COALESCE(SUM(co2_saved_tonnes), 0) as total_co2_saved_tonnes,
			COALESCE(SUM(co2_saved_grams), 0) as total_co2_saved_grams,
			COALESCE(COUNT(DISTINCT device_id), 0) as device_count,
			COALESCE(AVG(carbon_intensity_avg), 0) as carbon_intensity_avg,
			COALESCE(AVG(energy_efficiency_score), 0) as energy_efficiency_score,
			COALESCE(AVG(wellness_score), 0) as wellness_score
		FROM carbon_aggregated_metrics
		WHERE organization_id = $1
		ORDER BY period_end DESC
		LIMIT 1
	`

	var (
		totalEnergySavedKWh   float64
		totalCO2SavedTonnes   float64
		totalCO2SavedGrams    float64
		deviceCount           int
		carbonIntensityAvg    float64
		energyEfficiencyScore float64
		wellnessScore         float64
	)

	err := DB.QueryRow(query, organizationID).Scan(
		&totalEnergySavedKWh, &totalCO2SavedTonnes, &totalCO2SavedGrams,
		&deviceCount, &carbonIntensityAvg, &energyEfficiencyScore, &wellnessScore,
	)

	if err != nil {
		return nil, fmt.Errorf("error querying aggregated metrics: %w", err)
	}

	// Query para créditos
	creditsQuery := `
		SELECT 
			COUNT(*) as total_credits,
			COUNT(*) FILTER (WHERE status = 'active') as active_credits,
			COUNT(*) FILTER (WHERE status = 'used') as used_credits
		FROM carbon_credits
		WHERE organization_id = $1
	`

	var totalCredits, activeCredits, usedCredits int
	err = DB.QueryRow(creditsQuery, organizationID).Scan(&totalCredits, &activeCredits, &usedCredits)
	if err != nil {
		log.Printf("[Database] Warning: error querying credits: %v", err)
	}

	// Query para ESG score
	esgScore, err := GetESGScore(organizationID)
	if err != nil {
		log.Printf("[Database] Warning: error getting ESG score: %v", err)
	}

	// Calcular valores monetarios (usando constants del Carbon Engine)
	const costPerKWh = 0.14
	const averageHourlyWage = 25.0
	const carbonCreditPricePerTonne = 50.0 // USD por tonelada de CO2

	monetaryValue := totalEnergySavedKWh * costPerKWh
	productivityValue := calculateProductivityValue(organizationID) // Función auxiliar
	totalValue := monetaryValue + productivityValue
	carbonCreditMarketValue := totalCO2SavedTonnes * carbonCreditPricePerTonne

	return map[string]interface{}{
		"organization_id":         organizationID,
		"total_energy_saved_kwh":  totalEnergySavedKWh,
		"total_co2_saved_tonnes":  totalCO2SavedTonnes,
		"total_credits_issued":    totalCredits,
		"active_credits":          activeCredits,
		"used_credits":            usedCredits,
		"device_count":            deviceCount,
		"carbon_intensity_avg":    carbonIntensityAvg,
		"energy_efficiency_score": energyEfficiencyScore,
		"wellness_score":          wellnessScore,
		"esg_compliance":          esgScore != nil && esgScore.ESGCompliance,
		"certification_level": func() string {
			if esgScore != nil {
				return esgScore.CertificationLevel
			}
			return "developing"
		}(),
		"monetary_value_usd":         monetaryValue,
		"productivity_value_usd":     productivityValue,
		"total_value_usd":            totalValue,
		"carbon_credit_market_value": carbonCreditMarketValue,
	}, nil
}

// calculateProductivityValue calcula el valor de productividad basado en métricas
func calculateProductivityValue(organizationID string) float64 {
	// En una implementación real, esto calcularía basado en:
	// - Horas de productividad ahorradas
	// - Salario promedio de empleados
	// - Métricas de performance

	// Por ahora, valor estimado
	return 45000.0 // Mock value para desarrollo
}

// ==========================================
// HEALTH CHECK
// ==========================================

// CheckDatabaseHealth verifica la salud de la conexión a la base de datos
func CheckDatabaseHealth() error {
	if DB == nil {
		return fmt.Errorf("database connection not initialized")
	}

	if err := DB.Ping(); err != nil {
		return fmt.Errorf("database ping failed: %w", err)
	}

	// Verificar que las tablas del Carbon Engine existan
	tables := []string{
		"carbon_metrics",
		"carbon_credits",
		"esg_scores",
		"carbon_aggregated_metrics",
	}

	for _, table := range tables {
		var exists bool
		query := `
			SELECT EXISTS (
				SELECT FROM information_schema.tables 
				WHERE table_name = $1
			)
		`
		err := DB.QueryRow(query, table).Scan(&exists)
		if err != nil {
			return fmt.Errorf("error checking table %s: %w", table, err)
		}

		if !exists {
			log.Printf("[Database] Warning: Table %s does not exist", table)
		}
	}

	return nil
}
