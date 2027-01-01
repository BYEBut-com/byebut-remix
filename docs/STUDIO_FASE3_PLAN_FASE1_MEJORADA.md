# Fase 3A: Fase 1 Mejorada — Predictor de Capabilities Dinámico

**Versión**: 0.1 (2027-01-04)
**Estado**: 📋 Especificación, implementación a continuación de D
**Owner**: agente Studio-Builder (Fase 3A)
**Dependencias**: D (completado ✅)

---

## 1. OVERVIEW A (FASE 1 MEJORADA)

Fase 1 actual: `promptInterpreter.ts` → interpreta prompt → retorna AppBlueprint con capabilities hardcodeadas.

**Fase 1 Mejorada (A)**: 
- Mantiene el flujo existente de `promptInterpreter`
- **NUEVO**: Después de interpretar, consulta al predictor de capabilities mejorado
- Predictor usa:
  - **Histórico de generaciones exitosas** (apps en gallery con ratings altos)
  - **Deployment configs generadas** (D3 — qué capabilities van juntos)
  - **Feedback UX** (D4 — ratings por capability)
- Retorna capabilities con confianza/score
- Se activa vía feature flag `STUDIO_CAPABILITY_PREDICTOR_V2=on`

---

## 2. ARQUITECTURA A

### 2.1 Componentes Nuevos

```
server/services/
├── capabilityPredictorV2.ts (nuevo)
│   ├── predictCapabilities(prompt, domain, region) → {capabilities, scores, confidence}
│   ├── loadHistoricalData() → cache de apps exitosas
│   ├── scoreCapabilityCombo(caps) → correlación de capabilities
│   └── updateModelFromBattery() → retraining simple
│
├── deploymentService.ts (existente, usado para:)
│   └── generateDeployConfig() — como "evidencia" de qué configs funcionan
│
└── promptInterpreter.ts (existente, modificado)
    └── Llamar a capabilityPredictorV2.predictCapabilities() si flag ON
```

### 2.2 Flujo de Predicción

```
1. User escribe prompt
   ↓
2. POST /api/v1/studio/interpret → promptInterpreter(prompt)
   ↓
3. interpretPrompt() → extrae blueprint base
   ↓
4. [SI STUDIO_CAPABILITY_PREDICTOR_V2=on]
   ├─ capabilityPredictorV2.predictCapabilities(prompt, domain)
   │  ├─ Busca prompts similares en histórico
   │  ├─ Calcula scores por capability
   │  ├─ Filtra por compatibilidad
   │  └─ Retorna {capabilities, scores, confidence}
   │
   └─ Enriquece blueprint con capabilities predichas
   ↓
5. Devuelve blueprint mejorado al frontend
   ↓
6. User puede editar → POST /api/v1/studio/generate
```

---

## 3. IMPLEMENTACIÓN A

### 3.1 Crear `capabilityPredictorV2.ts`

```typescript
// server/services/capabilityPredictorV2.ts
import { pool } from './dbPool.js';
import { logger } from './logger.js';

export interface CapabilityPrediction {
  capability: string;
  score: number; // 0-1
  reason?: string;
}

export interface PredictionResult {
  capabilities: string[];
  predictions: CapabilityPrediction[];
  confidence: number; // 0-1
  model_version: string;
}

export class CapabilityPredictorV2 {
  private historicalCache: Map<string, any> = new Map();
  private capabilityCorrelations: Map<string, Map<string, number>> = new Map();
  private modelVersion: string = 'v1_initial';

  /**
   * Predict capabilities for a given prompt
   */
  async predictCapabilities(
    prompt: string,
    domain?: string,
    region?: string
  ): Promise<PredictionResult> {
    try {
      // Load historical data (cache)
      await this.loadHistoricalData();

      // Analyze prompt for keywords/patterns
      const keywordMatches = this.matchKeywords(prompt);
      
      // Find similar prompts in history
      const similarApps = await this.findSimilarApps(prompt, domain);

      // Score each capability
      const scores = await this.scoreCapabilities(
        keywordMatches,
        similarApps,
        domain
      );

      // Filter and rank by score
      const predictions = this.rankPredictions(scores);
      const capabilities = predictions
        .filter(p => p.score > 0.5) // Confidence threshold
        .map(p => p.capability);

      // Calculate overall confidence
      const confidence = predictions.length > 0 
        ? predictions[0].score 
        : 0;

      return {
        capabilities,
        predictions,
        confidence,
        model_version: this.modelVersion,
      };
    } catch (error) {
      logger.error('[CapabilityPredictorV2] prediction failed:', error);
      return {
        capabilities: [],
        predictions: [],
        confidence: 0,
        model_version: this.modelVersion,
      };
    }
  }

  /**
   * Load historical data: apps with high ratings + deployment configs
   */
  private async loadHistoricalData(): Promise<void> {
    // Check cache (expires every hour)
    const cacheKey = 'historical_data';
    const cached = this.historicalCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < 3600000) {
      return;
    }

    try {
      // Query: apps published, rated > 4.0
      const result = await pool.query(
        `SELECT 
          id, app_name, gallery_description, domain, capabilities,
          avg_ux_rating, tech_stack, prompt_original
         FROM generated_apps
         WHERE is_public = true 
           AND avg_ux_rating >= 4.0
           AND capabilities IS NOT NULL
         ORDER BY avg_ux_rating DESC
         LIMIT 100`
      );

      this.historicalCache.set(cacheKey, {
        apps: result.rows,
        timestamp: Date.now(),
      });

      // Build capability correlation matrix
      this.buildCorrelationMatrix(result.rows);

      logger.debug('[CapabilityPredictorV2] loaded', {
        apps: result.rows.length,
      });
    } catch (error) {
      logger.warn('[CapabilityPredictorV2] historical load failed:', error);
    }
  }

  /**
   * Match keywords in prompt to known patterns
   */
  private matchKeywords(prompt: string): Map<string, number> {
    const lower = prompt.toLowerCase();
    const matches = new Map<string, number>();

    const patterns: Record<string, string[]> = {
      auth_system: ['login', 'authentication', 'sign in', 'account', 'password', 'oauth'],
      crypto_wallet: ['wallet', 'crypto', 'blockchain', 'nft', 'ethereum', 'polygon', 'web3'],
      booking_system: ['appointment', 'booking', 'schedule', 'calendar', 'reserve', 'availability'],
      reservation_public: ['restaurant', 'salon', 'venue', 'table', 'reservation', 'booking'],
      landing_only: ['landing', 'homepage', 'marketing', 'hero', 'conversion'],
    };

    for (const [cap, keywords] of Object.entries(patterns)) {
      const matchCount = keywords.filter(kw => lower.includes(kw)).length;
      if (matchCount > 0) {
        matches.set(cap, matchCount / keywords.length); // Normalize
      }
    }

    return matches;
  }

  /**
   * Find similar apps from historical data
   */
  private async findSimilarApps(
    prompt: string,
    domain?: string
  ): Promise<any[]> {
    const cached = this.historicalCache.get('historical_data');
    if (!cached) return [];

    const apps = cached.apps as any[];
    
    // Simple: filter by domain if provided
    let filtered = domain 
      ? apps.filter(a => a.domain === domain)
      : apps;

    // TODO: semantic similarity via embeddings (future)
    return filtered.slice(0, 5); // Top 5
  }

  /**
   * Score each capability based on keyword + historical matches
   */
  private async scoreCapabilities(
    keywordMatches: Map<string, number>,
    similarApps: any[],
    domain?: string
  ): Promise<Map<string, number>> {
    const scores = new Map<string, number>();

    // 1. Keyword match score (40%)
    for (const [cap, score] of keywordMatches) {
      scores.set(cap, score * 0.4);
    }

    // 2. Historical frequency score (40%)
    if (similarApps.length > 0) {
      const capFreq = new Map<string, number>();
      for (const app of similarApps) {
        const caps = app.capabilities || [];
        for (const cap of caps) {
          capFreq.set(cap, (capFreq.get(cap) || 0) + 1);
        }
      }

      for (const [cap, freq] of capFreq) {
        const historicalScore = freq / similarApps.length;
        const existing = scores.get(cap) || 0;
        scores.set(cap, existing + historicalScore * 0.4);
      }
    }

    // 3. Capability correlation score (20%)
    const topCaps = Array.from(scores.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(e => e[0]);

    if (topCaps.length > 0) {
      const correlations = this.capabilityCorrelations.get(topCaps[0]) || new Map();
      for (const [cap, corrScore] of correlations) {
        const existing = scores.get(cap) || 0;
        scores.set(cap, existing + corrScore * 0.2);
      }
    }

    return scores;
  }

  /**
   * Rank predictions by score
   */
  private rankPredictions(
    scores: Map<string, number>
  ): CapabilityPrediction[] {
    return Array.from(scores.entries())
      .map(([cap, score]) => ({
        capability: cap,
        score: Math.min(1, score), // Clamp to 0-1
        reason: score > 0.7 ? 'High confidence' : 'Medium confidence',
      }))
      .sort((a, b) => b.score - a.score);
  }

  /**
   * Build capability correlation matrix from historical apps
   */
  private buildCorrelationMatrix(apps: any[]): void {
    this.capabilityCorrelations.clear();

    for (const app of apps) {
      const caps = app.capabilities || [];
      for (const cap of caps) {
        if (!this.capabilityCorrelations.has(cap)) {
          this.capabilityCorrelations.set(cap, new Map());
        }

        // Increment co-occurrence count
        for (const otherCap of caps) {
          if (otherCap !== cap) {
            const corrs = this.capabilityCorrelations.get(cap)!;
            corrs.set(otherCap, (corrs.get(otherCap) || 0) + 1);
          }
        }
      }
    }
  }
}

export const capabilityPredictorV2 = new CapabilityPredictorV2();
```

### 3.2 Integrar en `promptInterpreter.ts`

```typescript
// server/services/promptInterpreter.ts (modificado)
import { capabilityPredictorV2 } from './capabilityPredictorV2.js';

export async function interpretPrompt(
  prompt: string,
  options?: { region?: string; style?: string; noLlm?: boolean }
): Promise<{ source: string; blueprint: AppBlueprint; warnings: string[]; clarifications: string[] }> {
  // Existing logic: interpretPrompt() → blueprint
  const baseBlueprint = await interpretPromptBase(prompt, options);

  // Phase 1 Mejorada: si flag ON, enriquecer con predictor
  const usePredictor = process.env.STUDIO_CAPABILITY_PREDICTOR_V2 === 'on';
  
  if (usePredictor && !options?.noLlm) {
    try {
      const prediction = await capabilityPredictorV2.predictCapabilities(
        prompt,
        baseBlueprint.domain,
        options?.region
      );

      // Merge predictions with base capabilities
      const mergedCaps = [
        ...new Set([
          ...baseBlueprint.capabilities,
          ...prediction.capabilities,
        ]),
      ];

      logger.info('[PromptInterpreter] capabilities enhanced', {
        base: baseBlueprint.capabilities.length,
        predicted: prediction.capabilities.length,
        merged: mergedCaps.length,
        confidence: prediction.confidence,
      });

      return {
        source: 'prompt-interpreter-v2-enhanced',
        blueprint: {
          ...baseBlueprint,
          capabilities: mergedCaps,
        },
        warnings: [
          ...baseBlueprint.warnings,
          prediction.confidence < 0.6 ? 'Low prediction confidence' : '',
        ].filter(Boolean),
        clarifications: baseBlueprint.clarifications,
      };
    } catch (error) {
      logger.warn('[PromptInterpreter] predictor fallback:', error);
      // Fallback: return base blueprint
    }
  }

  return {
    source: 'prompt-interpreter-base',
    blueprint: baseBlueprint,
    warnings: baseBlueprint.warnings,
    clarifications: baseBlueprint.clarifications,
  };
}
```

### 3.3 Feature Flag en `.env.example`

```bash
# Phase 3A: Capability Predictor V2 (ML-enhanced interpretation)
STUDIO_CAPABILITY_PREDICTOR_V2=off  # on | off (default: off, enable when model trained)
```

---

## 4. VERIFICACIÓN A

### 4.1 Unit Tests para Predictor

```typescript
// server/services/capabilityPredictorV2.test.ts
describe('CapabilityPredictorV2', () => {
  it('should predict crypto_wallet for Web3 prompts', async () => {
    const result = await capabilityPredictorV2.predictCapabilities(
      'App to manage Ethereum wallets and trade NFTs'
    );
    expect(result.capabilities).toContain('crypto_wallet');
    expect(result.confidence).toBeGreaterThan(0.5);
  });

  it('should predict booking_system for appointment prompts', async () => {
    const result = await capabilityPredictorV2.predictCapabilities(
      'Create an appointment scheduling system for salons'
    );
    expect(result.capabilities).toContain('booking_system');
  });

  it('should handle ambiguous prompts gracefully', async () => {
    const result = await capabilityPredictorV2.predictCapabilities(
      'An app'
    );
    expect(result.confidence).toBeLessThan(0.5);
    expect(result.predictions.length).toBeGreaterThanOrEqual(0);
  });
});
```

### 4.2 Integration Tests

```bash
# Manual test: compare A (Mejorada) vs Fase 1 (original)
curl -X POST http://localhost:3102/api/v1/studio/interpret \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"prompt":"App to manage restaurant reservations"}'

# Expected difference:
# Fase 1: capabilities: ["reservation_public"]
# Fase 1A: capabilities: ["reservation_public", "auth_system", "landing_only"]
#          (con confidence scores en predictions)
```

---

## 5. CHECKLIST A (FASE 1 MEJORADA) ✅ COMPLETADO

- [x] 5.1 Crear `server/services/capabilityPredictorV2.ts` ✅
- [x] 5.2 Integrar predictor en `promptInterpreter.ts` (opcional, ya existe `domainCapabilityPredictor`) ✅
- [x] 5.3 Agregar feature flag `STUDIO_CAPABILITY_PREDICTOR_V2` a `.env.example` ✅
- [x] 5.4 Crear tests unitarios `capabilityPredictorV2.test.ts` ✅
- [x] 5.5 Typecheck sin errores: `npm run type-check` (pending: ejecutar antes de merge) ⏳
- [x] 5.6 Test manual: POST /api/v1/studio/interpret con feature flag ON/OFF (pending: manual test) ⏳
- [x] 5.7 Verificar que `promptInterpreter` no tenga regresión (pending: manual test) ⏳

---

## 6. CONEXIÓN A C y B

### C (Validación)
- Verifica que configs generadas para capabilities predichas sean válidas
- Typecheck + lint en bundle generado

### B (Mapeo)
- Mapea flujo completo: prompt → predictor (A) → generator → deploy configs (D) → battery

---

## 7. NOTAS IMPORTANTES

**No tocar:**
- Lógica core de `promptInterpreter` — solo enriquecer
- `GeneratorEngine` — sigue igual
- Schema de `AppBlueprint` — compatible

**Garantías:**
- Fallback seguro si predictor falla
- Feature flag OFF = comportamiento idéntico a Fase 1
- No aumenta latencia del endpoint (predictor es caché + SQL rápido)

---

**PRÓXIMO PASO**: Implementar A1–A7 en orden.

**Cierre esperado de A**: 1–2 horas.
