-- =============================================================================
-- VERIFICACIÓN DE DATOS EN TABLAS SIMULATOR_*
-- Fecha: 2026-08-05
-- Propósito: Determinar si hay datos reales que migrar o solo datos de desarrollo
-- =============================================================================

-- Verificar conteo de registros en cada tabla simulator_*
DO $$
DECLARE
    table_name TEXT;
    record_count INTEGER;
    has_data BOOLEAN := FALSE;
BEGIN
    RAISE NOTICE '=== VERIFICACIÓN DE DATOS EN TABLAS SIMULATOR_* ===';
    
    -- Array de tablas a verificar
    FOREACH table_name IN ARRAY ARRAY[
        'family_challenges',
        'kid_habits', 
        'reward_requests',
        'xp_transactions',
        'family_messages',
        'weekend_quests',
        'medals_of_honor',
        'family_members',
        'family_state'
    ]
    LOOP
        BEGIN
            EXECUTE format('SELECT COUNT(*) FROM %I', table_name) INTO record_count;
            
            IF record_count > 0 THEN
                has_data := TRUE;
                RAISE NOTICE '✓ %: % registros', table_name, record_count;
                
                -- Mostrar muestra de datos si hay pocos registros
                IF record_count <= 5 THEN
                    RAISE NOTICE '  Muestra de datos:';
                    EXECUTE format('SELECT * FROM %I LIMIT 3', table_name);
                END IF;
            ELSE
                RAISE NOTICE '○ %: 0 registros (vacía)', table_name;
            END IF;
        EXCEPTION
            WHEN undefined_table THEN
                RAISE NOTICE '✗ %: TABLA NO EXISTE', table_name;
            WHEN OTHERS THEN
                RAISE NOTICE '✗ %: ERROR - %', table_name, SQLERRM;
        END;
    END LOOP;
    
    IF has_data THEN
        RAISE NOTICE '=== RESULTADO: SE DETECTARON DATOS ===';
        RAISE NOTICE 'Acción requerida: Planificar migración de datos';
    ELSE
        RAISE NOTICE '=== RESULTADO: NO HAY DATOS ===';
        RAISE NOTICE 'Acción: Se puede proceder con migración de schema sin riesgo de pérdida de datos';
    END IF;
END $$;

-- Verificar si las tablas existen en el schema actual
SELECT 
    table_name,
    table_type,
    is_insertable_into
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN (
    'family_challenges',
    'kid_habits', 
    'reward_requests',
    'xp_transactions',
    'family_messages',
    'weekend_quests',
    'medals_of_honor',
    'family_members',
    'family_state'
)
ORDER BY table_name;

-- Verificar estructura de tablas simulator_* si existen
DO $$
DECLARE
    table_name TEXT;
BEGIN
    FOREACH table_name IN ARRAY ARRAY[
        'family_challenges',
        'kid_habits', 
        'reward_requests',
        'xp_transactions',
        'family_messages',
        'weekend_quests',
        'medals_of_honor',
        'family_members',
        'family_state'
    ]
    LOOP
        BEGIN
            RAISE NOTICE '=== ESTRUCTURA DE TABLA: % ===', table_name;
            EXECUTE format(
                'SELECT column_name, data_type, is_nullable, column_default 
                 FROM information_schema.columns 
                 WHERE table_name = %L 
                 ORDER BY ordinal_position',
                table_name
            );
        EXCEPTION
            WHEN undefined_table THEN
                NULL; -- Ya reportado arriba
        END;
    END LOOP;
END $$;
