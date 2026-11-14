#!/usr/bin/env node
// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Crear tablas que faltan directamente
 */

import { Client } from 'pg';

const client = new Client({
  connectionString:
    process.env.DATABASE_URL ||
    'postgresql://postgres:<DB_PASSWORD>%3A<DB_PASSWORD>@db.bcnlkieshcjseyyqnrwx.supabase.co:5432/postgres',
});

const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
};

const log = {
  success: (msg) => console.log(`${colors.green}✅ ${msg}${colors.reset}`),
  error: (msg) => console.log(`${colors.red}❌ ${msg}${colors.reset}`),
  warn: (msg) => console.log(`${colors.yellow}⚠️  ${msg}${colors.reset}`),
};

async function createDPATable() {
  try {
    await client.connect();
    log.success('Conectado a BD');

    // 1. Crear tabla dpa_providers
    await client.query(`
      CREATE TABLE IF NOT EXISTS dpa_providers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL UNIQUE,
        provider_type TEXT NOT NULL CHECK (provider_type IN ('database', 'payment', 'email', 'storage', 'cdn', 'analytics')),
        dpa_signed_at TIMESTAMP WITH TIME ZONE,
        dpa_expires_at TIMESTAMP WITH TIME ZONE,
        dpa_version TEXT,
        dpa_document_url TEXT,
        status TEXT NOT NULL DEFAULT 'unsigned' CHECK (status IN ('signed', 'expired', 'unsigned', 'pending_renewal')),
        contact_email TEXT,
        contact_name TEXT,
        last_reviewed_at TIMESTAMP WITH TIME ZONE,
        next_review_date TIMESTAMP WITH TIME ZONE,
        compliance_notes TEXT,
        metadata JSONB DEFAULT '{}',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    log.success('Tabla dpa_providers creada');

    // 2. Crear índices
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_dpa_providers_status ON dpa_providers(status);
      CREATE INDEX IF NOT EXISTS idx_dpa_providers_type ON dpa_providers(provider_type);
      CREATE INDEX IF NOT EXISTS idx_dpa_providers_expires ON dpa_providers(dpa_expires_at) WHERE dpa_expires_at IS NOT NULL;
    `);
    log.success('Índices de dpa_providers creados');

    // 3. Crear trigger y función para auditoría
    await client.query(`
      CREATE OR REPLACE FUNCTION audit_dpa_status_changes()
      RETURNS TRIGGER AS $$
      BEGIN
        INSERT INTO audit_log (
          event_type,
          event_timestamp,
          actor_type,
          resource_type,
          resource_id,
          action,
          additional_metadata
        ) VALUES (
          'dpa_status_changed',
          NOW(),
          'system',
          'dpa_provider',
          NEW.id::TEXT,
          CASE
            WHEN TG_OP = 'INSERT' THEN 'created'
            WHEN OLD.status != NEW.status THEN 'status_updated'
            ELSE 'updated'
          END,
          jsonb_build_object(
            'provider_name', NEW.name,
            'old_status', CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE NULL END,
            'new_status', NEW.status,
            'dpa_version', NEW.dpa_version,
            'expires_at', NEW.dpa_expires_at
          )
        );
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql SECURITY DEFINER;
    `);
    log.success('Función audit_dpa_status_changes creada');

    await client.query(`
      DROP TRIGGER IF EXISTS audit_dpa_changes ON dpa_providers;
      CREATE TRIGGER audit_dpa_changes
        BEFORE INSERT OR UPDATE ON dpa_providers
        FOR EACH ROW
        EXECUTE FUNCTION audit_dpa_status_changes();
    `);
    log.success('Trigger audit_dpa_changes creado');

    // 4. Verificación final
    const result = await client.query(`
      SELECT EXISTS(
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'dpa_providers'
      );
    `);

    if (result.rows[0].exists) {
      log.success('\n🎉 dpa_providers tabla creada exitosamente');
      process.exit(0);
    } else {
      log.error('dpa_providers NO fue creada');
      process.exit(1);
    }
  } catch (err) {
    log.error(`Error: ${err.message}`);
    process.exit(1);
  } finally {
    await client.end();
  }
}

createDPATable();
