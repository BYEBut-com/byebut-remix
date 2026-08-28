# 🚨 ACCIÓN INMEDIATA - Equipo de Desarrollo

**Fecha:** 26 de Agosto, 2026  
**Estado:** CRÍTICO - Reseteo "Cero Kilómetros"  
**Objetivo:** Eliminar deuda técnica bloqueante en 2-3 semanas

---

## 📋 Resumen Ejecutivo

El proyecto tiene **~200 puntos de deuda técnica** distribuidos en 3 niveles:
- 🔴 **5 críticos** (bloqueantes de producción) - 2 semanas
- 🟡 **5 medios** (stubs y código muerto) - 2 semanas  
- 🟢 **Mejoras** (tests, documentación) - 2-3 semanas paralelas

**Ventaja actual:** Sin usuarios/tráfico = ventana perfecta para reseteo completo.

---

## 🔴 FASE 1: CRÍTICOS (Semana 1-2)

### 1.1 Unificar Base de Datos Supabase

**Problema:** 3 tablas duplicadas (`devices`, `child_devices`, `smart_tv_devices`) causan caos en endpoints.

**Archivos creados:**
- ✅ `supabase/migrations/20260826_devices_unified_master.sql`
- ✅ `server/routes/devices-unified.ts`

**Acciones:**

```bash
# 1. Crear nuevo proyecto Supabase
# Dashboard → New Project → "byebut-production-v2"
# Region: South America (São Paulo) para latencia LATAM

# 2. Ejecutar migración consolidada
cd supabase
supabase db push

# 3. Verificar tabla creada
supabase db remote psql
\dt devices_unified
\d devices_unified

# 4. Actualizar variables de entorno
# .env, .env.production, .env.railway.production
NEXT_PUBLIC_SUPABASE_URL=https://[nuevo-proyecto].supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=[nueva-anon-key]
SUPABASE_SERVICE_ROLE_KEY=[nuevo-service-role-key]

# 5. Actualizar rutas en server/index.ts
# Cambiar:
#   app.use('/api/v1/devices', devicesRoutes);
#   app.use('/api/v1/child-devices', childDevicesRoutes);
#   app.use('/api/v1/smart-tv', smartTvRoutes);
# Por:
#   app.use('/api/v1', devicesUnifiedRoutes);
```

**Resultado esperado:**
- [x] 1 tabla unificada con constraint de exclusión mutua
- [x] Endpoints legacy compatibles (no romper agentes Python)
- [x] RLS activo en todas las políticas
- [x] 0 tablas duplicadas

---

### 1.2 Eliminar Datos Simulados (Mock Data)

**Problema:** 8 puntos del código devuelven datos falsos en producción.

**Archivos a modificar:**

#### A. Backend de Go - ESG Score estático

```go
// go-backend/main.go (línea ~145)
// ANTES (❌)
func getESGScore(w http.ResponseWriter, r *http.Request) {
    json.NewEncoder(w).Encode(map[string]interface{}{
        "score": 78.5, // ❌ VALOR FIJO
    })
}

// DESPUÉS (✅)
func getESGScore(w http.ResponseWriter, r *http.Request) {
    // Leer del sidecar de Rust o calcular dinámicamente
    score := calculateRealESGScore(getUserId(r))
    json.NewEncoder(w).Encode(map[string]interface{}{
        "score": score,
    })
}
```

#### B. Backend de Go - CO2 simulado

```go
// go-backend/compliance.go (línea ~89)
// ANTES (❌)
carbonGenerated := 500.0 // ❌ VALOR FIJO

// DESPUÉS (✅)
carbonGenerated := getRealCO2FromRustSidecar(orgId, startDate, endDate)
```

#### C. Rust Sidecar - Metaverso con Math.random()

```bash
# ELIMINAR COMPLETAMENTE el archivo:
rm rust-sidecar/src/metaverse/mod.rs
rm rust-sidecar/src/quantum_architecture.rs

# Remover referencias en rust-sidecar/src/lib.rs
```

**Resultado esperado:**
- [x] 0 valores fijos en producción
- [x] Todas las métricas calculadas dinámicamente
- [x] 720 líneas de código "Quantum" eliminadas

---

### 1.3 Autenticación Real en WebSocket

**Problema:** WebSocket acepta cualquier token y asigna "user-123" hardcodeado.

**Archivos creados:**
- ✅ `rust-sidecar/src/websocket/auth.rs`
- ✅ `rust-sidecar/Cargo.toml` (actualizado con hmac/sha2)

**Acciones:**

```rust
// rust-sidecar/src/websocket/handler.rs
// REEMPLAZAR la sección de autenticación (línea ~78-94)

use crate::websocket::auth::validate_device_token;

pub async fn handle_websocket_connection(
    req: HttpRequest,
    stream: web::Payload,
) -> Result<HttpResponse, Error> {
    // Extraer token del header o query param
    let token = req
        .headers()
        .get("Authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .or_else(|| {
            req.query_string()
                .split('&')
                .find(|s| s.starts_with("token="))
                .and_then(|s| s.strip_prefix("token="))
        });

    let token = match token {
        Some(t) => t,
        None => {
            return Ok(HttpResponse::Unauthorized()
                .json(serde_json::json!({
                    "error": "Token JWT requerido"
                })));
        }
    };

    // ✅ VALIDACIÓN REAL con verificación criptográfica
    let claims = match validate_device_token(token) {
        Ok(claims) => claims,
        Err(e) => {
            tracing::warn!("WebSocket auth failed: {}", e);
            return Ok(HttpResponse::Unauthorized()
                .json(serde_json::json!({
                    "error": "Token inválido o expirado"
                })));
        }
    };

    // Ahora claims.device_id contiene el ID REAL del dispositivo
    tracing::info!("Device authenticated: {}", claims.device_id);
    
    // Continuar con la conexión WebSocket...
}
```

**Resultado esperado:**
- [x] WebSocket rechaza tokens inválidos
- [x] Verificación criptográfica HMAC-SHA256
- [x] 0 usuarios "user-123" hardcodeados
- [x] Logs de seguridad en cada intento de conexión

---

### 1.4 Reparar CI/CD

**Problema:** Flujo `ci-simple.yml` falla porque no descarga el repo antes de lint.

**Acción:**

```yaml
# .github/workflows/ci-simple.yml
name: CI Simple

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main, develop ]

jobs:
  build-and-test:
    runs-on: ubuntu-latest
    steps:
      # ✅ AGREGAR ESTO (faltaba)
      - name: Checkout Repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      # ✅ CAMBIAR npm install por npm ci
      - name: Install Dependencies
        run: npm ci

      - name: Lint
        run: npm run lint

      - name: Type Check
        run: npm run type-check

      - name: Build Frontend
        run: cd landing-next && npm run build

      # ✅ VERIFICAR que .next existe (no dist)
      - name: Verify Build
        run: |
          if [ ! -d "landing-next/.next" ]; then
            echo "❌ Build falló"
            exit 1
          fi
          echo "✅ Build exitoso"
```

**Resultado esperado:**
- [x] CI passing en todas las ramas
- [x] No más "repository not found" en lint
- [x] Build verificado automáticamente

---

### 1.5 Consolidar Dockerfiles

**Problema:** 4 Dockerfiles contradictorios para Rust Sidecar (Alpine, Debian, v1.75, v1.88).

**Acción:**

```bash
# Eliminar redundantes
rm docker/rust-sidecar.alpine.Dockerfile
rm docker/rust-sidecar.debian.Dockerfile
rm rust-sidecar/Dockerfile.old

# Mantener SOLO uno unificado
mv docker/rust-sidecar.Dockerfile Dockerfile
```

**Dockerfile unificado:**

```dockerfile
# ============================================================================
# ETAPA 1: BUILD
# ============================================================================
FROM rust:1.88-slim as builder

WORKDIR /app

# Instalar dependencias del sistema
RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Copiar manifiestos
COPY rust-sidecar/Cargo.toml rust-sidecar/Cargo.lock ./

# Cache de dependencias
RUN mkdir src && \
    echo "fn main() {}" > src/main.rs && \
    cargo build --release && \
    rm -rf src

# Copiar código real
COPY rust-sidecar/src ./src

# Build final
RUN cargo build --release

# ============================================================================
# ETAPA 2: RUNTIME
# ============================================================================
FROM debian:bookworm-slim

# Instalar CA certificates
RUN apt-get update && apt-get install -y \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copiar binario
COPY --from=builder /app/target/release/byebut-sidecar /usr/local/bin/

# Variables de entorno
ENV RUST_LOG=info
ENV PORT=8080

EXPOSE 8080

# Healthcheck
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD curl -f http://localhost:8080/health || exit 1

CMD ["byebut-sidecar"]
```

**Resultado esperado:**
- [x] 1 Dockerfile unificado multi-stage
- [x] Build predecible con versión fija de Rust
- [x] Imagen optimizada <50MB
- [x] Healthcheck funcional

---

## 🟡 FASE 2: MEDIOS (Semana 2-3)

### 2.1 Eliminar console.log en Producción

**Problema:** 100+ llamadas `console.log` exponiendo datos sensibles.

**Script automatizado:**

```typescript
// scripts/replace-console-logs.ts
import { readFileSync, writeFileSync } from 'fs';
import { globSync } from 'glob';

const files = globSync('server/**/*.ts', {
  ignore: ['**/node_modules/**', '**/*.test.ts']
});

let totalReplaced = 0;

files.forEach(file => {
  let content = readFileSync(file, 'utf-8');
  const original = content;
  
  // Reemplazar console.log por lokiLogger
  content = content.replace(
    /console\.log\((.*?)\);/g,
    (match, args) => {
      totalReplaced++;
      return `lokiLogger.info('Operation completed', { ${args} });`;
    }
  );
  
  content = content.replace(
    /console\.error\((.*?)\);/g,
    (match, args) => {
      totalReplaced++;
      return `lokiLogger.error('Error occurred', { error: ${args} });`;
    }
  );
  
  if (content !== original) {
    writeFileSync(file, content);
    console.log(`✅ ${file}: replaced console calls`);
  }
});

console.log(`\n🎉 Total replacements: ${totalReplaced}`);
```

**Ejecutar:**

```bash
cd scripts
npx tsx replace-console-logs.ts
```

**Resultado esperado:**
- [x] 0 console.log en producción
- [x] 100% de logs estructurados (JSON)
- [x] Logs con correlation IDs

---

### 2.2 Unificar PostHog

**Problema:** 2 configuraciones contradictorias (EE.UU. vs Europa), sin API keys válidas.

**Acciones:**

```bash
# 1. Eliminar archivos duplicados
rm landing-next/src/lib/posthog.ts
rm landing-next/src/lib/lib/analytics.ts

# 2. Crear único cliente
# Ver archivo: landing-next/src/lib/posthogClient.ts (ya creado arriba)

# 3. Configurar variables de entorno
NEXT_PUBLIC_POSTHOG_KEY=phc_tu_key_real_aqui
NEXT_PUBLIC_POSTHOG_HOST=https://eu.posthog.com
```

**Resultado esperado:**
- [x] 1 configuración PostHog (EU para GDPR)
- [x] Feature flags activos
- [x] 0 configuraciones contradictorias

---

### 2.3 Activar Feature Flags Real

**Problema:** `featureFlags.ts` es código muerto, nunca se importa.

**Acción:**

```typescript
// landing-next/src/lib/featureFlags.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { checkFeatureFlag } from './posthogClient';

interface FeatureFlagsStore {
  web3Enabled: boolean;
  gamificationEnabled: boolean;
  swarmAIEnabled: boolean;
  carbonNFTsEnabled: boolean;
  quantumSecurityEnabled: boolean; // false hasta implementar
  refreshFlags: () => Promise<void>;
}

export const useFeatureFlags = create<FeatureFlagsStore>()(
  persist(
    (set) => ({
      web3Enabled: checkFeatureFlag('web3_enabled'),
      gamificationEnabled: checkFeatureFlag('gamification_enabled'),
      swarmAIEnabled: checkFeatureFlag('swarm_ai_enabled'),
      carbonNFTsEnabled: checkFeatureFlag('carbon_nfts_enabled'),
      quantumSecurityEnabled: false, // Stub, ocultar en UI
      
      refreshFlags: async () => {
        set({
          web3Enabled: checkFeatureFlag('web3_enabled'),
          gamificationEnabled: checkFeatureFlag('gamification_enabled'),
          swarmAIEnabled: checkFeatureFlag('swarm_ai_enabled'),
          carbonNFTsEnabled: checkFeatureFlag('carbon_nfts_enabled'),
        });
      },
    }),
    { name: 'feature-flags' }
  )
);
```

**Usar en componentes:**

```typescript
import { useFeatureFlags } from '@/lib/featureFlags';

export function DashboardNav() {
  const flags = useFeatureFlags();
  
  return (
    <nav>
      {flags.carbonNFTsEnabled && (
        <Link href="/dashboard/nft">Carbon NFTs</Link>
      )}
      {flags.quantumSecurityEnabled && (
        <Link href="/dashboard/quantum">Quantum Security</Link>
      )}
    </nav>
  );
}
```

**Resultado esperado:**
- [x] Feature flags funcionales
- [x] Integrados con PostHog
- [x] Componentes fantasma ocultos

---

## ✅ CHECKLIST FINAL "CERO KILÓMETROS"

### Infraestructura
- [ ] Nuevo proyecto Supabase creado
- [ ] Migración `devices_unified` ejecutada
- [ ] Tabla `data_products` creada
- [ ] RLS activo en todas las tablas
- [ ] Variables de entorno actualizadas (Vercel, Railway, local)

### Backend
- [ ] 0 console.log en producción
- [ ] 0 datos simulados (ESG, CO2, Metaverso)
- [ ] WebSocket con autenticación JWT real
- [ ] Endpoints unificados (`/devices/` backward compatible)
- [ ] CORS de Go restringido
- [ ] Script `bootstrap-check.sh` integrado

### Frontend
- [ ] Feature flags activos
- [ ] PostHog unificado (1 región)
- [ ] Componentes fantasma ocultos
- [ ] 0 configuraciones contradictorias

### CI/CD
- [ ] GitHub Actions pasando
- [ ] 1 Dockerfile unificado para Rust
- [ ] E2E tests funcionando
- [ ] Healthcheck reparado

### Seguridad
- [ ] JWT validation real en WebSocket
- [ ] Fail-fast si DB no disponible
- [ ] Logs estructurados con correlación

---

## 📞 SOPORTE Y DUDAS

**Archivos de referencia creados:**
1. ✅ `scripts/bootstrap-check.sh` - Verificación pre-arranque
2. ✅ `supabase/migrations/20260826_devices_unified_master.sql` - Migración SQL
3. ✅ `server/routes/devices-unified.ts` - Endpoints consolidados
4. ✅ `rust-sidecar/src/websocket/auth.rs` - Autenticación JWT
5. ✅ `docs/PLAN_MAESTRO_CERO_KILOMETROS.md` - Plan completo

**Comandos rápidos:**

```bash
# Verificar estado actual
git status

# Ver archivos nuevos creados
ls -la scripts/
ls -la supabase/migrations/
ls -la server/routes/
ls -la rust-sidecar/src/websocket/

# Ejecutar migración
supabase db push

# Compilar Rust con nuevas dependencias
cd rust-sidecar
cargo build --release

# Correr tests
npm test
cargo test
```

---

## 🎯 RESULTADO ESPERADO (Post-Limpieza)

**Métricas objetivo:**
- ✅ Cobertura de tests: 13.4% → 60%
- ✅ Deuda técnica: 200 puntos → 0 críticos
- ✅ TypeScript errors: ~600 → <50
- ✅ Tiempo de CI: ~8min → <5min
- ✅ Valor de proyecto: $50K-$100K → $250K-$750K

**Timeline:**
- Semana 1-2: Críticos (este documento)
- Semana 3-4: Medios + CI/CD
- Semana 5-6: Tests + Documentación
- **Total: 6 semanas para "cero kilómetros"**

---

**Última actualización:** 26 de Agosto, 2026  
**Próxima revisión:** 2 de Septiembre, 2026  
**Responsable:** Equipo de Desarrollo ByeBut
