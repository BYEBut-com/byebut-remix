# 🚀 CHEATSHEET DE COMANDOS DE DESARROLLO (BYEBUT REMIX)
> Archivo de referencia rápida para copiar y pegar en tu terminal (PowerShell o bash).
> Ubicación en la raíz del proyecto: `COMANDOS_DESARROLLO.md`

---

## ⚡ 1. LEVANTAMIENTO RÁPIDO DEL ENTORNO COMPLETO

### Todo junto (Local Stack)
```powershell
# Iniciar todo el ecosistema local (Node + Next.js + Servicios)
npm run local:start:win

# Ver estado de los servicios locales
npm run local:status:win

# Detener todo limpiamente
npm run local:stop:win

# Reiniciar todo
npm run local:restart:win
```

### Limpieza de puertos bloqueados (Muy común en Windows)
```powershell
npm run clean:ports
```

---

## 🖥️ 2. FRONTEND & BACKEND (NODE / NEXT.JS / EXPRESS)

### Frontend (Next.js - Puerto 3000)
```powershell
# Desde la raíz:
npm run dev

# O entrando a la carpeta:
cd landing-next
npm run dev
```

### Backend API (Express - Puerto 3002)
```powershell
# Modo desarrollo con tsx:
npm run dev:server
# Alternativo:
npm run local:server
```

### Fullstack simultáneo (Front + Back en la misma consola)
```powershell
npm run local:dev
```

### Build & Typecheck
```powershell
# Typecheck TypeScript (Core)
npm run type-check

# Build frontend completo
npm run build

# Analizar tamaño de bundles
npm run build:analyze
```

---

## 🦀 3. SIDECARS RUST (MICROSERVICIOS)

### Levantar TODOS los sidecars automáticamente
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/setup/start-all-sidecars.ps1
```

### Levantar sidecars individualmente (En terminales separadas)

#### `rust-dev-core-gateway` (Puerto 4040 - Aduana Central & Router de Desarrollo)
```powershell
cd rust-dev-core-gateway
cargo run
```

#### `rust-sidecar-core` (Puerto 8080 - Superpoderes, DRP, ESG)
```powershell
cd rust-sidecar-core
cargo run
```

#### `rust-media-sidecar` (Puerto 8083 - Neural Media Studio)
```powershell
cd rust-media-sidecar
cargo run
```

#### `rust-autonomous-sidecar` (Puerto 8084 - Motores Autónomos)
```powershell
cd rust-autonomous-sidecar
cargo run
```

#### `rust-prediction-sidecar` (Puerto 8087 - Prediction Engine & DIANA/SPARK)
```powershell
cd rust-prediction-sidecar
cargo run
```

#### `rust-game-dev-sidecar` (Puerto 8090 - Game Development Tools)
```powershell
cd rust-game-dev-sidecar
cargo run
```

---

## 🗄️ 4. BASE DE DATOS Y SUPABASE

### Estado y CLI de Supabase
```powershell
supabase status
supabase start
supabase stop
```

### Migraciones
```powershell
# Ejecutar todas las migraciones pendientes
npm run migrate:db

# Migración asistida por script PowerShell
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/EJECUTAR_MIGRACIONES_AUTO.ps1

# Verificar migraciones
npm run verify:supabase-migrations
```

### Seeders (Poblar BD con datos de prueba)
```powershell
# Seed general
npm run seed:db

# Seed para demo padre/familia
npm run seed:demo-parent
```

### Backups de Base de Datos
```powershell
# Crear backup manual
npm run backup:create

# Listar backups existentes
npm run backup:list

# Verificar integridad del último backup
npm run backup:verify
```

---

## 🧪 5. TESTING & CONTROL DE CALIDAD

### Tests Unitarios e Integración (Vitest)
```powershell
# Todos los tests unitarios
npm run test:unit

# Modo interactivo con interfaz gráfica (UI)
npm run test:ui

# Tests con reporte de cobertura
npm run test:coverage

# Tests de integración
npm run test:integration

# Tests específicos de Mercado Pago
npm run test:mercadopago
```

### Tests E2E (Playwright)
```powershell
# Instalar navegadores de Playwright (primera vez)
npm run test:e2e:install

# Ejecutar todos los tests E2E
npm run test:e2e

# Ejecutar con interfaz interactiva (Playwright UI)
npm run test:e2e:ui
```

### Verificación de Seguridad y RLS
```powershell
# Verificar políticas RLS de Supabase
npm run test:rls

# Smoke test general
npm run test:smoke

# Health check general del sistema
npm run health-check
```

---

## 🧹 6. LINTERS, FORMATEO Y LIMPIEZA

### Formateo y Linter
```powershell
# Revisar errores de ESLint
npm run lint

# Arreglar errores de ESLint automáticamente
npm run lint:fix

# Formatear todo el proyecto con Prettier
npm run format

# Verificar si hay archivos sin formatear
npm run format:check
```

### Limpiezas profundas de caché y artefactos
```powershell
# Limpieza de temporales y builds
npm run clean

# Limpieza completa (node_modules, caches, coverage, playwright)
npm run clean:all

# Limpiar caches batch
scripts\limpiar-caches.bat
```

---

## 🌐 7. URLs Y PUERTOS LOCALES DE REFERENCIA

| Servicio | Puerto | URL Local | Healthcheck |
| :--- | :--- | :--- | :--- |
| **Next.js Frontend** | `3000` | [http://localhost:3100](http://localhost:3100) | - |
| **Express Backend API** | `3002` | [http://localhost:3102](http://localhost:3102) | `http://localhost:3102/health` |
| **Rust Dev Core Gateway**| `4040` | [http://127.0.0.1:4040](http://127.0.0.1:4040) | `http://127.0.0.1:4040/health` |
| **Rust Core Sidecar** | `8080` | [http://127.0.0.1:8080](http://127.0.0.1:8080) | `http://127.0.0.1:8080/health` |
| **Rust Media Sidecar** | `8083` | [http://127.0.0.1:8083](http://127.0.0.1:8083) | `http://127.0.0.1:8083/health` |
| **Rust Autonomous Sidecar**| `8084` | [http://127.0.0.1:8084](http://127.0.0.1:8084) | `http://127.0.0.1:8084/health` |
| **Rust Prediction Sidecar**| `8087` | [http://127.0.0.1:8087](http://127.0.0.1:8087) | `http://127.0.0.1:8087/health` |
| **Rust Game Dev Sidecar**| `8090` | [http://127.0.0.1:8090](http://127.0.0.1:8090) | `http://127.0.0.1:8090/health` |
| **Supabase Studio (Local)**| `54323`| [http://127.0.0.1:54323](http://127.0.0.1:54323) | - |

