> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Estrategia de Consolidación de Migraciones - 2026-10-13

## Estado Actual

- **Total de migraciones**: 120 archivos SQL
- **Ubicación**: `supabase/migrations/`
- **Última migración**: `20261010133834_prediction_feedback_persistence.sql`
- **Primera migración**: `20240903000000_staging_baseline.sql`

## Análisis

### Migraciones Recientes (últimas 10 - mantener activas)

1. `20261010133834_prediction_feedback_persistence.sql` - Persistence de feedback de predicciones
2. `20261010000002_feature_flags.sql` - Feature flags por vertical
3. `20261010000001_websocket_config.sql` - Configuración de WebSocket
4. `20261009_performance_measurements.sql` - Métricas de performance
5. `20261009_performance_based_contracts.sql` - Contratos basados en performance
6. `20261009_invoices.sql` - Tabla de invoices
7. `20261009_esg_certifications.sql` - Certificaciones ESG
8. `20261009_data_analytics_subscriptions.sql` - Subscriptions de data analytics
9. `20261009_consulting_projects.sql` - Proyectos de consulting
10. `20261007102446_20261007000003_provider_neutral_billing_events.sql` - Billing events neutrales por proveedor

### Migraciones Históricas (110 archivos - candidatos a archivar)

- Desde `20240903000000_staging_baseline.sql` hasta `20261006000001_app_secrets.sql`
- Incluyen: schema inicial, RLS policies, organizaciones, pagos, ESG, NFTs, etc.

## Estrategia Propuesta

### Opción A: Rollup Mensual (Recomendada para Producción)

**Proceso:**

1. Crear migración de rollup que consolide todas las migraciones anteriores a 2026-10-01
2. Ejecutar rollup en staging primero
3. Verificar que el schema resultante es idéntico
4. Aplicar rollup en producción
5. Archivar migraciones históricas (solo después de rollup exitoso)

**Ventajas:**

- Mantiene historial completo en una sola migración
- Reduce tiempo de startup de Supabase
- Facilita rollback (una sola migración para revertir)

**Riesgos:**

- Rollup manual es propenso a errores
- Requiere verificación exhaustiva de schema

### Opción B: Archivo Simple (Más Seguro)

**Proceso:**

1. Crear directorio `supabase/migrations/archive/`
2. Mover migraciones anteriores a 2026-10-01 a archive/
3. Mantener solo últimas 10 migraciones activas
4. Documentar que migraciones están en archive/

**Ventajas:**

- Operación no destructiva (solo mover archivos)
- Fácil de revertir (mover archivos de vuelta)
- Migraciones archivadas aún accesibles

**Riesgos:**

- Supabase podría intentar ejecutar migraciones en orden cronológico
- Puede causar confusión en deployment

### Opción C: No Archivar (Más Conservador)

**Proceso:**

1. NO mover archivos
2. Documentar que hay 120 migraciones
3. Crear índice de migraciones por categoría
4. Planificar rollup futuro cuando sea seguro

**Ventajas:**

- Cero riesgo de romper deployment
- Migraciones siempre disponibles en orden

**Riesgos:**

- Tiempo de startup de Supabase puede ser lento
- 120 archivos es difícil de mantener

## Recomendación

**Opción C (Conservadora) - NO archivar migraciones ahora**

**Razones:**

1. Archivar migraciones en producción es operación destructiva
2. Requiere testing exhaustivo en staging
3. Rollup manual es propenso a errores
4. 120 migraciones no es crítico para performance (Supabase maneja bien)

**Plan Futuro:**

1. Crear script automatizado para generar rollup
2. Probar rollup en staging por 1 semana
3. Verificar schema diff
4. Aplicar rollup en producción solo después de aprobación manual

## Migraciones por Categoría

### Core Schema (2024-09 - 2024-07)

- devices_unified
- organizations
- user_profiles
- auth triggers

### Payments & Billing (2024-07 - 2024-10)

- payment_events
- subscriptions
- invoices
- billing_events

### ESG & Sustainability (2024-08 - 2024-09)

- esg_reports
- carbon_logs
- esg_certificates
- co2_real_sources

### Advanced Features (2024-09 - 2024-10)

- NFTs & gamification
- Web3 & Layer2
- Autonomous agents
- Feature flags

## Próximos Pasos

1. [ ] NO archivar migraciones (esperar aprobación manual)
2. [ ] Crear índice de migraciones por categoría
3. [ ] Documentar procedimiento de rollup futuro
4. [ ] Crear script automatizado para generar rollup
5. [ ] Probar rollup en staging

---

**Fecha de Análisis**: 2026-10-13
**Analista**: Devin AI Agent
**Estado**: Pendiente aprobación manual para archivar migraciones
