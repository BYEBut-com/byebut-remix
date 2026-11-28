/**
 * Seed Asset Inventory
 * Pobla la tabla asset_inventory con activos existentes del repo
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const VERTICALS = [
  {
    asset_type: 'vertical',
    asset_key: 'family',
    name: 'Familias',
    description: 'Control parental, screen time, gamificación familiar',
    category: 'b2c',
    stage: 'mvp',
    pricing_tier: 'freemium',
    repo_path: 'landing-next/src/app/dashboard/family',
    docs_url: '/docs/ROADMAP_FAMILIAS_2026-11-22.md',
  },
  {
    asset_type: 'vertical',
    asset_key: 'school',
    name: 'Escuelas',
    description: 'Gestión de aulas, docentes, dispositivos escolares',
    category: 'b2b',
    stage: 'prototype',
    pricing_tier: 'paid',
    repo_path: 'landing-next/src/app/dashboard/school',
  },
  {
    asset_type: 'vertical',
    asset_key: 'enterprise',
    name: 'Empresas',
    description: 'Gestión de organizaciones, departamentos, métricas',
    category: 'b2b',
    stage: 'prototype',
    pricing_tier: 'enterprise',
    repo_path: 'landing-next/src/app/dashboard/enterprise',
  },
  {
    asset_type: 'vertical',
    asset_key: 'government',
    name: 'Gobierno',
    description: 'Organizaciones gubernamentales, métricas ESG',
    category: 'b2b',
    stage: 'idea',
    pricing_tier: 'enterprise',
    repo_path: 'landing-next/src/app/dashboard/government',
  },
  {
    asset_type: 'vertical',
    asset_key: 'healthcare',
    name: 'Salud',
    description: 'Gestión de departamentos, profesionales de salud',
    category: 'b2b',
    stage: 'idea',
    pricing_tier: 'enterprise',
    repo_path: 'landing-next/src/app/dashboard/healthcare',
  },
  {
    asset_type: 'vertical',
    asset_key: 'retail',
    name: 'Retail',
    description: 'Gestión de retail, métricas de organización',
    category: 'b2b',
    stage: 'idea',
    pricing_tier: 'paid',
    repo_path: 'landing-next/src/app/dashboard/retail',
  },
  {
    asset_type: 'vertical',
    asset_key: 'casino',
    name: 'Casino',
    description: 'Juegos provably-fair B2B, RNG certificado',
    category: 'b2b',
    stage: 'production',
    pricing_tier: 'paid',
    repo_path: 'landing-next/src/app/dashboard/casino',
  },
  {
    asset_type: 'vertical',
    asset_key: 'office',
    name: 'Oficina',
    description: 'Gestión de oficina, métricas',
    category: 'b2b',
    stage: 'idea',
    pricing_tier: 'paid',
    repo_path: 'landing-next/src/app/dashboard/office',
  },
  {
    asset_type: 'vertical',
    asset_key: 'video-studio',
    name: 'Video Studio',
    description: 'Generación de video/imagen adaptativa',
    category: 'b2b',
    stage: 'mvp',
    pricing_tier: 'freemium',
    repo_path: 'landing-next/src/app/dashboard/video-studio',
  },
];

const PRODUCTS = [
  {
    asset_type: 'product',
    asset_key: 'factcheck-api',
    name: 'FactCheck API',
    description: 'API de verificación de afirmaciones con ClaimReview, tiers y billing',
    category: 'b2b',
    stage: 'production',
    pricing_tier: 'paid',
    repo_path: 'server/routes/factcheckBilling.ts',
    docs_url: '/docs/FACTCHECK_API.md',
  },
  {
    asset_type: 'product',
    asset_key: 'research-api',
    name: 'Research API',
    description: 'Servicio multi-fuente de investigación web con 19 providers',
    category: 'b2b',
    stage: 'production',
    pricing_tier: 'paid',
    repo_path: 'rust-prediction-sidecar/src/research.rs',
  },
  {
    asset_type: 'product',
    asset_key: 'carbon-api',
    name: 'Carbon API',
    description: 'API de cálculo de huella de carbono con metering por API key',
    category: 'b2b',
    stage: 'production',
    pricing_tier: 'paid',
    repo_path: 'rust-sidecar/src/carbon.rs',
  },
  {
    asset_type: 'product',
    asset_key: 'family-safety',
    name: 'Family Safety',
    description: 'Control parental completo con devices, rules, challenges',
    category: 'b2c',
    stage: 'mvp',
    pricing_tier: 'freemium',
    repo_path: 'landing-next/src/app/dashboard/family',
  },
  {
    asset_type: 'product',
    asset_key: 'casino-b2b',
    name: 'Casino B2B',
    description: 'Plataforma de juegos provably-fair para operadores',
    category: 'b2b',
    stage: 'production',
    pricing_tier: 'enterprise',
    repo_path: 'rust-game-dev-sidecar/src/modules/casino',
  },
];

const SIDECARS = [
  {
    asset_type: 'sidecar',
    asset_key: 'rust-sidecar',
    name: 'Rust Sidecar (Monolito)',
    description: 'Sidecar principal con blockchain L1, UDLP, engines',
    category: 'infrastructure',
    stage: 'production',
    repo_path: 'rust-sidecar',
  },
  {
    asset_type: 'sidecar',
    asset_key: 'rust-sidecar-core',
    name: 'Rust Sidecar Core',
    description: '5 Superpoderes: Intelligence, Crypto Envelope, CO2 Tracker, Security, Energy',
    category: 'infrastructure',
    stage: 'production',
    repo_path: 'rust-sidecar-core',
  },
  {
    asset_type: 'sidecar',
    asset_key: 'rust-autonomous-sidecar',
    name: 'Rust Autonomous Sidecar',
    description: '41 agentes, swarm orchestration, prediction bridge',
    category: 'infrastructure',
    stage: 'production',
    repo_path: 'rust-autonomous-sidecar',
  },
  {
    asset_type: 'sidecar',
    asset_key: 'rust-game-dev-sidecar',
    name: 'Rust Game Dev Sidecar',
    description: 'API de generación de assets para Unity/Unreal/Godot',
    category: 'infrastructure',
    stage: 'production',
    repo_path: 'rust-game-dev-sidecar',
  },
  {
    asset_type: 'sidecar',
    asset_key: 'rust-prediction-sidecar',
    name: 'Rust Prediction Sidecar',
    description: 'Motor de predicción multi-dominio con learning',
    category: 'infrastructure',
    stage: 'production',
    repo_path: 'rust-prediction-sidecar',
  },
  {
    asset_type: 'sidecar',
    asset_key: 'rust-media-sidecar',
    name: 'Rust Media Sidecar',
    description: 'Neural Media Studio - generación de imágenes y videos',
    category: 'infrastructure',
    stage: 'prototype',
    repo_path: 'rust-media-sidecar',
  },
];

const COMPONENTS = [
  {
    asset_type: 'component',
    asset_key: 'diana-engine',
    name: 'DIANA Engine',
    description: 'Debt Intelligence & Automated Remediation Assistant',
    category: 'internal',
    stage: 'production',
    repo_path: 'rust-autonomous-sidecar/src/subagents/diana_agent.rs',
  },
  {
    asset_type: 'component',
    asset_key: 'spark-engine',
    name: 'SPARK Engine',
    description: 'Smart Performance & Auto-Recovery Kit',
    category: 'internal',
    stage: 'production',
    repo_path: 'rust-autonomous-sidecar/src/subagents/spark_agent.rs',
  },
  {
    asset_type: 'component',
    asset_key: 'omni-test-engine',
    name: 'OMNI-TEST Engine',
    description: 'Omni-Test Engine para testing multi-lenguaje',
    category: 'internal',
    stage: 'production',
    repo_path: 'rust-autonomous-sidecar/src/subagents/omni_test_agent.rs',
  },
  {
    asset_type: 'component',
    asset_key: 'nexus-router',
    name: 'NEXUS Router',
    description: 'Mesh Router para routing de agentes',
    category: 'internal',
    stage: 'production',
    repo_path: 'rust-autonomous-sidecar/src/subagents/nexus_agent.rs',
  },
  {
    asset_type: 'component',
    asset_key: 'chronos-resolver',
    name: 'CHRONOS Resolver',
    description: 'Conflict Resolver para dependencias',
    category: 'internal',
    stage: 'production',
    repo_path: 'rust-autonomous-sidecar/src/subagents/chronos_agent.rs',
  },
  {
    asset_type: 'component',
    asset_key: 'guardian-auditor',
    name: 'GUARDIAN Auditor',
    description: 'Security Auditor automático',
    category: 'internal',
    stage: 'production',
    repo_path: 'rust-autonomous-sidecar/src/subagents/guardian_agent.rs',
  },
  {
    asset_type: 'component',
    asset_key: 'compass',
    name: 'Compass',
    description: 'Sistema de análisis de métricas y correlación',
    category: 'internal',
    stage: 'production',
    repo_path: 'server/routes/compass.ts',
  },
  {
    asset_type: 'component',
    asset_key: 'escuadra',
    name: 'Escuadra',
    description: 'Sistema de análisis de cuadratura y calidad',
    category: 'internal',
    stage: 'production',
    repo_path: 'server/routes/square.ts',
  },
  {
    asset_type: 'component',
    asset_key: 'pulso',
    name: 'Pulso',
    description: 'Sistema de monitoreo de health del sistema',
    category: 'internal',
    stage: 'production',
    repo_path: 'server/routes/health.ts',
  },
];

async function seedAssets() {
  console.log('Seeding asset inventory...');

  // Insertar verticals
  for (const vertical of VERTICALS) {
    const { error } = await supabase.from('asset_inventory').upsert({
      ...vertical,
      status: 'beta',
      xp_points: 50,
      level: 1,
      badges: [],
    });

    if (error) {
      console.error(`Error inserting vertical ${vertical.asset_key}:`, error);
    } else {
      console.log(`✓ Inserted vertical: ${vertical.asset_key}`);
    }
  }

  // Insertar productos
  for (const product of PRODUCTS) {
    const { error } = await supabase.from('asset_inventory').upsert({
      ...product,
      status: 'beta',
      xp_points: 75,
      level: 1,
      badges: [],
    });

    if (error) {
      console.error(`Error inserting product ${product.asset_key}:`, error);
    } else {
      console.log(`✓ Inserted product: ${product.asset_key}`);
    }
  }

  // Insertar sidecars
  for (const sidecar of SIDECARS) {
    const { error } = await supabase.from('asset_inventory').upsert({
      ...sidecar,
      status: sidecar.stage === 'production' ? 'ga' : 'beta',
      xp_points: 100,
      level: 2,
      badges: sidecar.stage === 'production' ? ['production-ready'] : [],
    });

    if (error) {
      console.error(`Error inserting sidecar ${sidecar.asset_key}:`, error);
    } else {
      console.log(`✓ Inserted sidecar: ${sidecar.asset_key}`);
    }
  }

  // Insertar componentes
  for (const component of COMPONENTS) {
    const { error } = await supabase.from('asset_inventory').upsert({
      ...component,
      status: 'ga',
      xp_points: 25,
      level: 1,
      badges: [],
    });

    if (error) {
      console.error(`Error inserting component ${component.asset_key}:`, error);
    } else {
      console.log(`✓ Inserted component: ${component.asset_key}`);
    }
  }

  console.log('Seed completed!');
}

seedAssets().catch(console.error);
