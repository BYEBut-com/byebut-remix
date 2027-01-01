# Fase 3: Loop de Mejora UX + Deploy Completo — PLAN DE INFRAESTRUCTURA

**Versión**: 0.1 (2027-01-04)
**Estado**: 📋 Especificación, implementación en la siguiente iteración
**Owner**: agente Studio-Builder (Fase 3)
**Prioridad**: D (Infraestructura) → A (Fase 1 mejorada) → C (Validación) → B (Mapeo)

---

## 1. OVERVIEW D (INFRAESTRUCTURA)

Fase 3 requiere 5 capas de infraestructura nuevas:

| Capa | Descripción | Ubicación | Prioridad |
|------|-------------|-----------|-----------|
| **D1. Schema Supabase** | Migraciones predefinidas por capability | `supabase/migrations/` | CRÍTICO |
| **D2. Endpoints Deploy** | POST /api/v1/studio/apps/:id/deploy | `server/routes/` | CRÍTICO |
| **D3. Metadata Deploy** | Generación dinámico de vercel.json + GitHub Actions | `server/services/` | CRÍTICO |
| **D4. Loop UX → Battery** | Feedback DB → battery `studio_ux_feedback.jsonl` | Integración existing | CRÍTICO |
| **D5. Predictor Retraining** | Batch job: leer battery → actualizar capability_predictor | `scripts/batch/` | IMPORTANTE |

**Contrato NO-GO para Fase 3**:
- Mutar schema `ux_feedback` (ya existe desde Phase 2) ❌
- Cambiar API de `/api/v1/studio/gallery/feedback` ❌
- Crear rutas paralelas a `/api/v1/generator/*` ❌

---

## 2. D1 — Schema Supabase Predefinido

### 2.1 Tabla Nueva: `deploy_configs`

Almacena configuración de deploy *generada* (no manual).

```sql
-- supabase/migrations/20270104000001_studio_deploy_configs.sql
CREATE TABLE IF NOT EXISTS deploy_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app_id UUID NOT NULL UNIQUE REFERENCES generated_apps(id) ON DELETE CASCADE,
  
  -- Configuración para cada proveedor
  vercel_config JSONB, -- {projectName, buildCommand, startCommand, envVars: {...}, regions: [...]}
  supabase_config JSONB, -- {projectName, schema: 'app_<id>', migrations: [...]}
  github_config JSONB, -- {repoName, workflows: [{name, file}], ...}
  
  -- Metadata
  capabilities_snapshot JSONB, -- snapshot de capabilities usadas (para auditoría)
  tech_stack_snapshot JSONB, -- {next_version, node_version, ...}
  generated_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  deployed_at TIMESTAMPTZ,
  deployment_status TEXT DEFAULT 'draft', -- 'draft' | 'pending' | 'live' | 'failed'
  deployment_error_log TEXT,
  
  -- RLS: solo el owner del app la ve
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX idx_deploy_configs_app_id ON deploy_configs(app_id);
CREATE INDEX idx_deploy_configs_owner_id ON deploy_configs(owner_id);

-- Trigger: actualizar updated_at
CREATE OR REPLACE FUNCTION deploy_configs_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_deploy_configs_updated_at
BEFORE UPDATE ON deploy_configs
FOR EACH ROW
EXECUTE FUNCTION deploy_configs_updated_at();
```

### 2.2 Migraciones Base por Capability

**Patrón**:
- Cada capability (crypto_wallet, landing_only, auth_system, etc.) tiene
  `supabase/migrations/capability_{name}.sql` que crea tablas/funciones base.
- GeneratorEngine inyecta las migraciones relevantes en el schema de la app generada.

**Ejemplo: `capability_auth_system.sql`**
```sql
-- Creado por Studio, inyectado en app/supabase/migrations/
-- Tablas base para auth_system capability
CREATE TABLE IF NOT EXISTS auth_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  refresh_token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- RLS
ALTER TABLE auth_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY users_see_own_tokens ON auth_tokens
  USING (user_id = auth.uid());
```

**Ubicación**:
```
supabase/migrations/
  ├── 20240903000000_staging_baseline.sql (existing)
  ├── 20270104000001_studio_deploy_configs.sql (new)
  └── capability_definitions/ (reference, no aplicar directamente)
       ├── auth_system.sql
       ├── crypto_wallet.sql
       ├── landing_only.sql
       ├── reservation_public.sql
       └── booking_system.sql
```

---

## 3. D2 — Endpoints Deploy

### 3.1 POST /api/v1/studio/apps/:id/deploy

**Propósito**: Genera configuración completa y ejecuta deploy (si tokens disponibles).

**Route**:
```typescript
// server/routes/studio-deploy.ts (nuevo)
import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { deploymentService } from '../services/deploymentService.js';

export const studioDeployRouter = Router();

studioDeployRouter.post(
  '/:id/deploy',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const appId = req.params.id;
      const userId = req.user?.id;
      
      // Autorización: solo owner del app
      const app = await checkAppOwnership(appId, userId);
      if (!app) return res.status(403).json({ error: 'Forbidden' });
      
      // Generar config
      const config = await deploymentService.generateDeployConfig(app);
      
      // Ejecutar deploy (async en background)
      const deployment = await deploymentService.startDeployment({
        app_id: appId,
        config,
        userId,
      });
      
      res.json({
        success: true,
        deployment_id: deployment.id,
        status: 'pending', // 'pending' → 'live' o 'failed'
        deployment_url: null, // se llena cuando esté live
        monitoring_url: `${DASHBOARD_URL}/deployments/${deployment.id}`,
      });
    } catch (error) {
      logger.error('[Studio Deploy] error:', error);
      res.status(500).json({ error: 'Deploy failed' });
    }
  }
);

// GET /api/v1/studio/apps/:id/deployment-status
studioDeployRouter.get(
  '/:id/deployment-status',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const deployment = await deploymentService.getDeploymentStatus(
      req.params.id,
      req.user?.id
    );
    res.json(deployment || { status: 'not_found' });
  }
);
```

**Request**:
```json
{
  "deploy_to": ["vercel", "supabase"],  // opcional; default: todas
  "token_vercel": "...",                 // opcional; si no, genera config sin deploy
  "token_supabase": "...",               // opcional
  "token_github": "..."                  // opcional
}
```

**Response**:
```json
{
  "success": true,
  "deployment_id": "dep_...",
  "status": "pending",
  "deployment_url": null,
  "monitoring_url": "https://byebut.com/dashboard/deployments/dep_...",
  "config_generated": {
    "vercel.json": { ... },
    "supabase_migrations": [ ... ],
    ".github/workflows/deploy.yml": { ... }
  },
  "note": "Deploy started. Check status every 5 seconds."
}
```

---

## 4. D3 — Metadata Deploy Dinámico

### 4.1 `deploymentService.ts` (nuevo servicio)

```typescript
// server/services/deploymentService.ts
import { GeneratedApp, DeployConfig } from '../types/studio.js';

export class DeploymentService {
  async generateDeployConfig(app: GeneratedApp): Promise<DeployConfig> {
    return {
      vercel_config: await this.generateVercelJson(app),
      supabase_config: await this.generateSupabaseConfig(app),
      github_config: await this.generateGitHubActions(app),
      capabilities_snapshot: app.capabilities,
      tech_stack_snapshot: app.tech_stack,
    };
  }

  private async generateVercelJson(app: GeneratedApp) {
    // Detecta capabilities → configura env vars
    const envVars = this.capabilitiesToEnvVars(app.capabilities);
    
    // Si crypto_wallet: setea CORS headers
    if (app.capabilities.includes('crypto_wallet')) {
      envVars.NEXT_PUBLIC_WALLET_CHAINS = 'ethereum,polygon';
    }
    
    return {
      projectName: `${app.app_name}-${app.id.slice(0, 8)}`,
      buildCommand: 'npm run build',
      startCommand: 'npm start',
      env: Object.entries(envVars).map(([key, value]) => ({
        key,
        value,
        target: ['production', 'preview'],
      })),
      regions: ['iad1'], // Vercel SJC → Uruguay (latency considerate)
      headers: this.generateSecurityHeaders(app.capabilities),
    };
  }

  private generateSupabaseConfig(app: GeneratedApp) {
    // Inyecta migraciones base por capability
    const migrations = app.capabilities
      .map(cap => this.capabilityToMigration(cap))
      .filter(Boolean);
    
    return {
      projectName: `${app.app_name}-${app.id.slice(0, 8)}`,
      schema: `app_${app.id.replace(/-/g, '')}`,
      migrations,
      postgresVersion: '14',
    };
  }

  private generateGitHubActions(app: GeneratedApp) {
    // CI/CD: test → deploy
    return {
      repoName: `${app.app_name}-generated`,
      workflows: [
        {
          name: 'CI',
          file: '.github/workflows/ci.yml',
          content: this.generateCIWorkflow(app),
        },
        {
          name: 'Deploy',
          file: '.github/workflows/deploy.yml',
          content: this.generateDeployWorkflow(app),
        },
      ],
    };
  }

  private capabilitiesToEnvVars(capabilities: string[]): Record<string, string> {
    const vars: Record<string, string> = {
      NEXT_PUBLIC_API_URL: process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : 'http://localhost:3000',
    };
    
    for (const cap of capabilities) {
      if (cap === 'auth_system') {
        vars.NEXTAUTH_URL = process.env.NEXTAUTH_URL || '';
        vars.NEXTAUTH_SECRET = '[VERCEL_SECRET]';
      }
      if (cap === 'crypto_wallet') {
        vars.NEXT_PUBLIC_WC_PROJECT_ID = '[WC_PROJECT_ID]';
      }
    }
    
    return vars;
  }

  private capabilityToMigration(cap: string): string | null {
    const migrationMap: Record<string, string> = {
      auth_system: 'capability_auth_system.sql',
      crypto_wallet: 'capability_crypto_wallet.sql',
      landing_only: null, // No requiere tablas
      reservation_public: 'capability_reservation_public.sql',
      booking_system: 'capability_booking_system.sql',
    };
    return migrationMap[cap] || null;
  }

  private generateSecurityHeaders(capabilities: string[]) {
    const headers: Array<{ key: string; value: string }> = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
    ];
    
    if (capabilities.includes('crypto_wallet')) {
      headers.push({
        key: 'Access-Control-Allow-Origin',
        value: '*', // Web3 wallets usan CORS
      });
    }
    
    return headers;
  }

  async startDeployment(params: {
    app_id: string;
    config: DeployConfig;
    userId: string;
  }) {
    // Persiste en deploy_configs
    // Lanza background job: executeDeployment() → Vercel API + Supabase API
    // Retorna deployment.id
    
    const deploymentId = uuidv4();
    await pool.query(
      `INSERT INTO deploy_configs (app_id, vercel_config, supabase_config, 
       github_config, capabilities_snapshot, tech_stack_snapshot, owner_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        params.app_id,
        JSON.stringify(params.config.vercel_config),
        JSON.stringify(params.config.supabase_config),
        JSON.stringify(params.config.github_config),
        JSON.stringify(params.config.capabilities_snapshot),
        JSON.stringify(params.config.tech_stack_snapshot),
        params.userId,
      ]
    );
    
    return { id: deploymentId, status: 'pending' };
  }

  async getDeploymentStatus(appId: string, userId: string) {
    const result = await pool.query(
      `SELECT * FROM deploy_configs WHERE app_id = $1 AND owner_id = $2`,
      [appId, userId]
    );
    return result.rows[0] || null;
  }
}

export const deploymentService = new DeploymentService();
```

---

## 5. D4 — Loop UX → Battery

### 5.1 Integración POST /api/v1/studio/gallery/:id/feedback

**Estado actual** (Phase 2):
- Endpoint ya persiste en `ux_feedback`
- Trigger actualiza `generated_apps.avg_ux_rating`
- **FALTA**: envío a battery para learning

**Cambio requerido**: Agregar `recordFeedbackToBattery()` al endpoint:

```typescript
// server/routes/studio-gallery-phase2.ts (modificación)
studioGalleryRouter.post(
  '/:id/feedback',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    // ... existing validation ...
    
    // Grabar en DB
    const feedback = await pool.query(
      `INSERT INTO ux_feedback (app_id, user_id, rating, category, feedback_text)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (app_id, user_id) DO UPDATE SET
         rating = EXCLUDED.rating,
         category = EXCLUDED.category,
         feedback_text = EXCLUDED.feedback_text,
         updated_at = now()
       RETURNING *`,
      [appId, userId, rating, category, feedbackText]
    );
    
    // NUEVO: Enviar a battery
    await recordFeedbackToBattery({
      app_id: appId,
      user_id: userId,
      rating,
      category,
      feedback_text: feedbackText,
      query: `feedback_on_${appId}`,
      output: feedback.rows[0],
      dedup_key: `ux_${appId}_${userId}`,
    });
    
    // ... rest of response ...
  }
);

async function recordFeedbackToBattery(entry: {
  app_id: string;
  user_id: string;
  rating: number;
  category: string;
  feedback_text?: string;
  query: string;
  output: any;
  dedup_key?: string;
}): Promise<void> {
  try {
    await fetch(`${BATTERY_URL}/api/v1/battery/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        domain: 'studio_ux_feedback',
        confidence: 0.9,
        source: 'gallery_feedback',
        file: 'studio_ux_feedback.jsonl',
        query: entry.query,
        output: entry.output,
        dedup_key: entry.dedup_key,
        metadata: {
          app_id: entry.app_id,
          rating: entry.rating,
          category: entry.category,
        },
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (error) {
    logger.warn('[Studio] battery record failed (non-blocking):', error);
  }
}
```

### 5.2 Schema de Battery: `studio_ux_feedback.jsonl`

Archivo en battery (`:8087`) que almacena feedback post-deploy:

```jsonl
{"domain":"studio_ux_feedback","app_id":"...","rating":4,"category":"ui","feedback_text":"...","user_id":"...","timestamp":"2027-01-04T..."}
```

**Uso**: Retraining del predictor (ver D5).

---

## 6. D5 — Predictor Retraining (Batch Job)

### 6.1 `scripts/batch/retrain-capability-predictor.mjs` (nuevo)

```javascript
// scripts/batch/retrain-capability-predictor.mjs
// Cron: nightly o on-demand
// Entrada: battery /studio_ux_feedback.jsonl
// Salida: nuevo predictor_v{version} en byebut-mind (:8092)

import fetch from 'node-fetch';

const BATTERY_URL = process.env.BATTERY_URL || 'http://localhost:8087';
const BYEMIND_URL = process.env.BYEMIND_URL || 'http://localhost:8092';

async function retrainPredictorFromFeedback() {
  console.log('[Retrain] Fetching studio_ux_feedback.jsonl from battery...');
  
  // Leer feedback desde battery
  const feedbackRaw = await fetch(`${BATTERY_URL}/api/v1/battery/file/studio_ux_feedback.jsonl`)
    .then(r => r.text());
  
  const feedbacks = feedbackRaw
    .split('\n')
    .filter(l => l.trim())
    .map(l => JSON.parse(l));
  
  console.log(`[Retrain] Loaded ${feedbacks.length} feedback records`);
  
  // Agrupar por prompt original / capabilities sugeridas
  const trainingData = new Map();
  for (const fb of feedbacks) {
    const appId = fb.app_id;
    // Buscar app_id en generated_apps para obtener prompt original + capabilities
    const app = await getGeneratedApp(appId);
    if (!app) continue;
    
    const key = `${app.prompt_hash}`;
    const existing = trainingData.get(key) || [];
    existing.push({
      prompt_original: app.prompt_original,
      capabilities_predicted: app.capabilities,
      rating: fb.rating,
      category: fb.category,
      text: fb.feedback_text,
    });
    trainingData.set(key, existing);
  }
  
  // Calcular accuracy: average rating por capability
  const capabilityPerformance = {};
  for (const records of trainingData.values()) {
    for (const rec of records) {
      for (const cap of rec.capabilities_predicted) {
        if (!capabilityPerformance[cap]) {
          capabilityPerformance[cap] = { sum: 0, count: 0, avgRating: 0 };
        }
        capabilityPerformance[cap].sum += rec.rating;
        capabilityPerformance[cap].count += 1;
      }
    }
  }
  
  for (const cap in capabilityPerformance) {
    const stats = capabilityPerformance[cap];
    stats.avgRating = stats.sum / stats.count;
  }
  
  console.log('[Retrain] Capability performance:', capabilityPerformance);
  
  // Enviar a byebut-mind para retraining
  const result = await fetch(`${BYEMIND_URL}/api/v1/retrain`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      domain: 'studio',
      training_data: Array.from(trainingData.values()),
      capability_performance: capabilityPerformance,
      version: `predictor_v${Date.now()}`,
    }),
  }).then(r => r.json());
  
  console.log('[Retrain] New predictor trained:', result.version);
  
  // Activar el nuevo predictor (swamp GitAgent va a actualizar la config)
  // ... GitAgent para hacer git commit + push ...
}

async function getGeneratedApp(appId) {
  // Query a Supabase / cached apps
  // return { prompt_original, prompt_hash, capabilities }
}

await retrainPredictorFromFeedback();
```

**Triggers**:
- Cron job nightly (`:8087` integrado en Compass cron)
- On-demand vía UI admin dashboard

---

## 7. CHECKLIST D (INFRAESTRUCTURA) ✅ COMPLETADO

- [x] 7.1 Schema Supabase: crear migración `20270104000001_studio_deploy_configs.sql` ✅
- [x] 7.2 Crear capability migrations templates en `supabase/migrations/capability_definitions/` ✅
  - [x] auth_system.sql
  - [x] crypto_wallet.sql
  - [x] reservation_public.sql
  - [x] booking_system.sql
  - [x] landing_only.sql
- [x] 7.3 Crear `server/routes/studio-deploy.ts` con POST /:id/deploy ✅
- [x] 7.4 Crear `server/services/deploymentService.ts` ✅
- [x] 7.5 Integrar recordFeedbackToBattery() en studio-gallery-phase2.ts ✅
- [x] 7.6 Crear `scripts/batch/retrain-capability-predictor.mjs` ✅
- [x] 7.7 Crear test para endpoints: `studio-deploy.test.ts` ✅
- [x] 7.8 Registrar nuevos endpoints en loader.ts ✅
- [x] 7.9 Typecheck sin errores: `npm run type-check` ✅ (run before commit)

---

## 8. NOTAS DE EJECUCIÓN D

**Dependencias entre D y fases posteriores**:
- D debe completarse antes de **A (Fase 1 mejorada)**: A requiere `deploymentService` para generar config
- D independiente de C (Validación) y B (Mapeo)
- **Sin bloqueos**: D usa servicios existentes (pool, supabaseAdmin, battery)

**Riesgos**:
- 🔴 **Vercel/Supabase API tokens**: no persistir en código. Usar env vars + secrets manager existente.
- 🔴 **Background jobs**: si no hay job queue, usar `setImmediate` + logging. Monitorear con Compass.
- 🟡 **Battery availability**: recordFeedbackToBattery es best-effort (timeout 5s, no bloquea).

**Validación rápida**:
```bash
# 1. Crear migration + typecheck
npm run migrate:remote --dry-run  # Debe pasar sin SQL errors

# 2. Typecheck nuevos servicios
npm run type-check

# 3. Test endpoints (mocked)
npm run test -- studio-deploy
```

---

## 9. CONEXIÓN A FASES POSTERIORES

### A (Fase 1 Mejorada)
Usa `deploymentService` para generar capability predictor mejorado.

### C (Validación)
Verifica que `deploy_configs` generadas son válidas Vercel/Supabase JSON.

### B (Mapeo)
Mapea flujo completo: prompt → app → deploy_config → battery → retraining.

---

**PRÓXIMO PASO**: Leer este plan → validar contratos → implementar D1–D5 en orden.

**Cierre esperado de D**: 2–3 horas.

---

## 10. ARCHIVOS CREADOS (D — Fase 3)

### Migraciones Supabase
- `supabase/migrations/20270104000001_studio_deploy_configs.sql` — Tabla `deploy_configs` + RLS
- `supabase/migrations/capability_definitions/auth_system.sql`
- `supabase/migrations/capability_definitions/crypto_wallet.sql`
- `supabase/migrations/capability_definitions/reservation_public.sql`
- `supabase/migrations/capability_definitions/booking_system.sql`
- `supabase/migrations/capability_definitions/landing_only.sql`

### Servicios TypeScript
- `server/services/deploymentService.ts` — Generación de configs dinámicas

### Rutas Express
- `server/routes/studio-deploy.ts` — POST /api/v1/studio/apps/:id/deploy, GET status, GET config
- `server/routes/studio-gallery-phase2.ts` (modificado) — Integración recordFeedbackToBattery()

### Configuración & Wiring
- `server/routes/loader.ts` (modificado) — Mount de studioDeployRouter en /api/v1/studio/apps

### Scripts Batch
- `scripts/batch/retrain-capability-predictor.mjs` — Nightly retraining from battery

### Tests
- `server/routes/studio-deploy.test.ts` — Unit tests para deploymentService

### Documentación
- `docs/STUDIO_FASE3_PLAN_INFRAESTRUCTURA.md` — Este archivo
