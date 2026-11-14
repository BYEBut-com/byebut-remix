-- 035_fix_organizations_table.sql
-- Corrección de la tabla organizations existente
-- Agregar columnas faltantes si no existen

-- Verificar y agregar slug si no existe
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' AND column_name = 'slug'
    ) THEN
        ALTER TABLE organizations ADD COLUMN slug TEXT UNIQUE;
    END IF;
END $$;

-- Verificar y agregar plan_tier si no existe
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' AND column_name = 'plan_tier'
    ) THEN
        ALTER TABLE organizations ADD COLUMN plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'starter', 'enterprise'));
    END IF;
END $$;

-- Verificar y agregar industry si no existe
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' AND column_name = 'industry'
    ) THEN
        ALTER TABLE organizations ADD COLUMN industry TEXT;
    END IF;
END $$;

-- Verificar y agregar size si no existe
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' AND column_name = 'size'
    ) THEN
        ALTER TABLE organizations ADD COLUMN size INTEGER DEFAULT 0;
    END IF;
END $$;

-- Verificar y agregar country si no existe
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' AND column_name = 'country'
    ) THEN
        ALTER TABLE organizations ADD COLUMN country TEXT;
    END IF;
END $$;

-- Verificar y agregar timezone si no existe
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' AND column_name = 'timezone'
    ) THEN
        ALTER TABLE organizations ADD COLUMN timezone TEXT DEFAULT 'America/Montevideo';
    END IF;
END $$;

-- Verificar y agregar settings si no existe
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' AND column_name = 'settings'
    ) THEN
        ALTER TABLE organizations ADD COLUMN settings JSONB DEFAULT '{}';
    END IF;
END $$;

-- Verificar y agregar is_active si no existe
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' AND column_name = 'is_active'
    ) THEN
        ALTER TABLE organizations ADD COLUMN is_active BOOLEAN DEFAULT true;
    END IF;
END $$;

-- Crear índices si no existen
CREATE INDEX IF NOT EXISTS idx_organizations_slug ON organizations(slug);
CREATE INDEX IF NOT EXISTS idx_organizations_plan_tier ON organizations(plan_tier);
CREATE INDEX IF NOT EXISTS idx_organizations_is_active ON organizations(is_active);
