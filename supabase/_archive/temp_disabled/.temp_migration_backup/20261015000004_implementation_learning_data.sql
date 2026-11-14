-- ============ IMPLEMENTATION LEARNING DATA ============
-- Task: Persist learning data from multi-domain implementation
-- COHESIÓN: Store errors, lessons, and cross-domain patterns from development
-- Date: 2026-10-15

-- Table for implementation learning records (errors, lessons, predictions)
CREATE TABLE IF NOT EXISTS implementation_learning_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain TEXT NOT NULL,
  phase TEXT NOT NULL, -- FASE A, FASE B, etc.
  task_name TEXT NOT NULL,

  -- Prediction data
  predicted_time_minutes DECIMAL(10, 2),
  actual_time_minutes DECIMAL(10, 2),
  predicted_difficulty TEXT, -- BAJA, MEDIA, ALTA, MUY ALTA
  actual_difficulty TEXT,

  -- Error data
  error_type TEXT, -- Type Mismatch, Compiler Warning, etc.
  error_description TEXT,
  error_file_path TEXT,
  error_line_number INTEGER,
  correction_time_seconds INTEGER,

  -- Learning data
  lessons_learned TEXT[], -- Array of lesson strings
  zero_egress_verified BOOLEAN DEFAULT false,
  knowledge_transfer_pattern TEXT, -- Pattern found cross-domain

  -- Metadata
  implementation_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  subagent_id TEXT, -- ID of subagent that implemented
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_implementation_learning_records_domain ON implementation_learning_records(domain);
CREATE INDEX IF NOT EXISTS idx_implementation_learning_records_phase ON implementation_learning_records(phase);
CREATE INDEX IF NOT EXISTS idx_implementation_learning_records_date ON implementation_learning_records(implementation_date);

-- Enable RLS
ALTER TABLE implementation_learning_records ENABLE ROW LEVEL SECURITY;

-- Backend can manage all learning records
CREATE POLICY "Backend can manage learning records" ON implementation_learning_records
  FOR ALL USING (TRUE);

-- Function to calculate accuracy percentage
CREATE OR REPLACE FUNCTION calculate_time_accuracy_pct(predicted DECIMAL, actual DECIMAL)
RETURNS DECIMAL(5, 2) AS $$
BEGIN
  IF predicted = 0 THEN
    RETURN 0.0;
  END IF;
  RETURN LEAST(100.0, GREATEST(0.0, (1 - ABS(predicted - actual) / predicted) * 100));
END;
$$ LANGUAGE plpgsql;

-- Function to insert learning record with automatic accuracy calculation
CREATE OR REPLACE FUNCTION insert_learning_record(
  p_domain TEXT,
  p_phase TEXT,
  p_task_name TEXT,
  p_predicted_time_minutes DECIMAL,
  p_actual_time_minutes DECIMAL,
  p_predicted_difficulty TEXT,
  p_actual_difficulty TEXT,
  p_error_type TEXT,
  p_error_description TEXT,
  p_error_file_path TEXT,
  p_error_line_number INTEGER,
  p_correction_time_seconds INTEGER,
  p_lessons_learned TEXT[],
  p_zero_egress_verified BOOLEAN,
  p_knowledge_transfer_pattern TEXT,
  p_subagent_id TEXT
) RETURNS UUID AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO implementation_learning_records (
    domain,
    phase,
    task_name,
    predicted_time_minutes,
    actual_time_minutes,
    predicted_difficulty,
    actual_difficulty,
    error_type,
    error_description,
    error_file_path,
    error_line_number,
    correction_time_seconds,
    lessons_learned,
    zero_egress_verified,
    knowledge_transfer_pattern,
    subagent_id
  ) VALUES (
    p_domain,
    p_phase,
    p_task_name,
    p_predicted_time_minutes,
    p_actual_time_minutes,
    p_predicted_difficulty,
    p_actual_difficulty,
    p_error_type,
    p_error_description,
    p_error_file_path,
    p_error_line_number,
    p_correction_time_seconds,
    p_lessons_learned,
    p_zero_egress_verified,
    p_knowledge_transfer_pattern,
    p_subagent_id
  ) RETURNING id INTO v_id;

  RETURN v_id;
END;
$$ LANGUAGE plpgsql;

-- Function to get learning records by domain
CREATE OR REPLACE FUNCTION get_learning_records_by_domain(p_domain TEXT)
RETURNS TABLE (
  id UUID,
  phase TEXT,
  task_name TEXT,
  predicted_time_minutes DECIMAL,
  actual_time_minutes DECIMAL,
  predicted_difficulty TEXT,
  actual_difficulty TEXT,
  error_type TEXT,
  error_description TEXT,
  error_file_path TEXT,
  error_line_number INTEGER,
  correction_time_seconds INTEGER,
  lessons_learned TEXT[],
  zero_egress_verified BOOLEAN,
  knowledge_transfer_pattern TEXT,
  implementation_date TIMESTAMP WITH TIME ZONE,
  subagent_id TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    id,
    phase,
    task_name,
    predicted_time_minutes,
    actual_time_minutes,
    predicted_difficulty,
    actual_difficulty,
    error_type,
    error_description,
    error_file_path,
    error_line_number,
    correction_time_seconds,
    lessons_learned,
    zero_egress_verified,
    knowledge_transfer_pattern,
    implementation_date,
    subagent_id
  FROM implementation_learning_records
  WHERE domain = p_domain
  ORDER BY implementation_date DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to get learning records by phase
CREATE OR REPLACE FUNCTION get_learning_records_by_phase(p_phase TEXT)
RETURNS TABLE (
  id UUID,
  domain TEXT,
  task_name TEXT,
  predicted_time_minutes DECIMAL,
  actual_time_minutes DECIMAL,
  predicted_difficulty TEXT,
  actual_difficulty TEXT,
  error_type TEXT,
  error_description TEXT,
  error_file_path TEXT,
  error_line_number INTEGER,
  correction_time_seconds INTEGER,
  lessons_learned TEXT[],
  zero_egress_verified BOOLEAN,
  knowledge_transfer_pattern TEXT,
  implementation_date TIMESTAMP WITH TIME ZONE,
  subagent_id TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    id,
    domain,
    task_name,
    predicted_time_minutes,
    actual_time_minutes,
    predicted_difficulty,
    actual_difficulty,
    error_type,
    error_description,
    error_file_path,
    error_line_number,
    correction_time_seconds,
    lessons_learned,
    zero_egress_verified,
    knowledge_transfer_pattern,
    implementation_date,
    subagent_id
  FROM implementation_learning_records
  WHERE phase = p_phase
  ORDER BY implementation_date DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to get global learning summary
CREATE OR REPLACE FUNCTION get_global_learning_summary()
RETURNS TABLE (
  domain TEXT,
  total_records BIGINT,
  total_errors BIGINT,
  avg_time_accuracy_pct DECIMAL(5, 2),
  zero_egress_pct DECIMAL(5, 2),
  total_lessons_learned BIGINT,
  knowledge_transfer_patterns BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    domain,
    COUNT(*) as total_records,
    COUNT(error_type) as total_errors,
    AVG(calculate_time_accuracy_pct(predicted_time_minutes, actual_time_minutes)) as avg_time_accuracy_pct,
    AVG(CASE WHEN zero_egress_verified THEN 100.0 ELSE 0.0 END) as zero_egress_pct,
    SUM(CARDINALITY(lessons_learned)) as total_lessons_learned,
    COUNT(knowledge_transfer_pattern) as knowledge_transfer_patterns
  FROM implementation_learning_records
  GROUP BY domain
  ORDER BY domain;
END;
$$ LANGUAGE plpgsql;

-- Insert sample learning data from 2026-10-15 implementation
-- Cryptocurrency - WalletAddress error
INSERT INTO implementation_learning_records (
  domain,
  phase,
  task_name,
  predicted_time_minutes,
  actual_time_minutes,
  predicted_difficulty,
  actual_difficulty,
  error_type,
  error_description,
  error_file_path,
  error_line_number,
  correction_time_seconds,
  lessons_learned,
  zero_egress_verified,
  knowledge_transfer_pattern,
  subagent_id
) VALUES (
  'Cryptocurrency',
  'FASE A',
  'WalletAddress error correction',
  2.0,
  3.0,
  'BAJA',
  'BAJA',
  'Type Mismatch / Conceptual Error',
  'Attempted to derive WalletAddress from VerifyingKey - incorrect types',
  'rust-sidecar/src/modules/ecosystem_fusion_engine.rs',
  396,
  180,
  ARRAY[
    'Separación de roles criptográficos: verifying key ≠ wallet address',
    'Simplicidad sobre conversión compleja',
    'Documentación de tipos antes de usar',
    'Zero Egress mantenido'
  ],
  true,
  'Type Mismatch Pattern → DevOps',
  'agent_4e6e812f'
);

-- PerformanceEngineering - rayon implementation
INSERT INTO implementation_learning_records (
  domain,
  phase,
  task_name,
  predicted_time_minutes,
  actual_time_minutes,
  predicted_difficulty,
  actual_difficulty,
  error_type,
  error_description,
  error_file_path,
  error_line_number,
  correction_time_seconds,
  lessons_learned,
  zero_egress_verified,
  knowledge_transfer_pattern,
  subagent_id
) VALUES (
  'PerformanceEngineering',
  'FASE B',
  'rayon parallel add implementation',
  2.5,
  3.0,
  'BAJA',
  'BAJA',
  'Compiler Warning',
  'dead_code warning on field parallel',
  'rust-sidecar/src/modules/scientific_calculator/performance.rs',
  89,
  30,
  ARRAY[
    'Verificación de dependencias antes de implementar',
    'Documentación de restricciones cuando crates no disponibles',
    'Gradual implementation: implementar lo posible, documentar restricciones',
    'Zero Egress verificado: operaciones CPU/GPU locales'
  ],
  true,
  'Dependency Check Pattern → All',
  'agent_931dd25e'
);

-- AutonomousSystems - roadmap auto-learner
INSERT INTO implementation_learning_records (
  domain,
  phase,
  task_name,
  predicted_time_minutes,
  actual_time_minutes,
  predicted_difficulty,
  actual_difficulty,
  error_type,
  error_description,
  error_file_path,
  error_line_number,
  correction_time_seconds,
  lessons_learned,
  zero_egress_verified,
  knowledge_transfer_pattern,
  subagent_id
) VALUES (
  'AutonomousSystems',
  'FASE D',
  'Roadmap auto-learner code examples',
  17.5,
  30.0,
  'MEDIA',
  'MEDIA',
  'Order of Implementation',
  'Methods not found - implemented in incorrect order',
  'rust-sidecar/src/modules/roadmap_auto_learner.rs',
  197,
  120,
  ARRAY[
    'Implementar todas las dependencias antes de compilar',
    'Análisis estático local para generación de code examples',
    'Pattern matching para detección de riesgos',
    'Scoring de complejidad para estimación de esfuerzo',
    'Zero Egress verificado: análisis 100% local'
  ],
  true,
  'Error Order Pattern → All',
  'agent_776d9850'
);

-- DevOps - git hooks
INSERT INTO implementation_learning_records (
  domain,
  phase,
  task_name,
  predicted_time_minutes,
  actual_time_minutes,
  predicted_difficulty,
  actual_difficulty,
  error_type,
  error_description,
  error_file_path,
  correction_time_seconds,
  lessons_learned,
  zero_egress_verified,
  knowledge_transfer_pattern,
  subagent_id
) VALUES (
  'DevOps',
  'FASE C',
  'Git hooks CI/CD prediction',
  NULL,
  NULL,
  'MEDIA',
  'MEDIA',
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  ARRAY[
    'Limitaciones de runtime: síncrono vs asíncrono',
    'Implementación local como fallback cuando agentes no disponibles',
    'Zero Egress en git hooks: validaciones locales'
  ],
  true,
  'Async vs Sync Pattern → AutonomousSystems',
  'agent_71e54e74'
);

-- SoftwareEngineering - WASM VM
INSERT INTO implementation_learning_records (
  domain,
  phase,
  task_name,
  predicted_time_minutes,
  actual_time_minutes,
  predicted_difficulty,
  actual_difficulty,
  error_type,
  error_description,
  error_file_path,
  correction_time_seconds,
  lessons_learned,
  zero_egress_verified,
  knowledge_transfer_pattern,
  subagent_id
) VALUES (
  'SoftwareEngineering',
  'FASE A',
  'WASM VM host functions',
  NULL,
  NULL,
  'ALTA',
  'ALTA',
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  ARRAY[
    'API wasmi 0.33 para host functions',
    'HMAC-SHA256 con crate hmac',
    'Conexión de host functions con ExecutionContext',
    'Gas metering real con aborto'
  ],
  true,
  NULL,
  'agent_69437170'
);

-- SystemsEngineering - State DB
INSERT INTO implementation_learning_records (
  domain,
  phase,
  task_name,
  predicted_time_minutes,
  actual_time_minutes,
  predicted_difficulty,
  actual_difficulty,
  error_type,
  error_description,
  error_file_path,
  correction_time_seconds,
  lessons_learned,
  zero_egress_verified,
  knowledge_transfer_pattern,
  subagent_id
) VALUES (
  'SystemsEngineering',
  'FASE A',
  'State DB + MPT persistencia',
  NULL,
  NULL,
  'MUY ALTA',
  'MUY ALTA',
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  ARRAY[
    'Transacciones ACID en SQLite',
    'Persistencia de MPT nodes en SQLite',
    'Verificación de state roots',
    'Rollback automático en caso de error'
  ],
  true,
  NULL,
  'agent_69437170'
);

-- Technology - P2P Network
INSERT INTO implementation_learning_records (
  domain,
  phase,
  task_name,
  predicted_time_minutes,
  actual_time_minutes,
  predicted_difficulty,
  actual_difficulty,
  error_type,
  error_description,
  error_file_path,
  correction_time_seconds,
  lessons_learned,
  zero_egress_verified,
  knowledge_transfer_pattern,
  subagent_id
) VALUES (
  'Technology',
  'FASE A',
  'P2P Network async init',
  NULL,
  NULL,
  'MEDIA',
  'MEDIA',
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  ARRAY[
    'P2PNetwork (libp2p Swarm) no es Sync',
    'Wrapping en Arc<Mutex<Option<>>> para Actix-Web',
    'Inicialización asíncrona en tokio::spawn',
    'Sleep para dar tiempo de inicialización'
  ],
  true,
  NULL,
  'agent_69437170'
);
