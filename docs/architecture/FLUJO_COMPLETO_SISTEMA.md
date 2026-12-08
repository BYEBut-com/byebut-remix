# 🔄 FLUJO COMPLETO DEL SISTEMA BYEBUT

## 📐 ARQUITECTURA HÍBRIDA DETALLADA

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         ARQUITECTURA HÍBRIDA BYEBUT                          │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  CAPA 1: CLIENTE (FRONTEND + PWA)                                           │
│  ├── Next.js 16 Dashboard (web)                                            │
│  ├── PWA instalable en móvil de padres                                     │
│  ├── LocalFirst: IndexedDB (5 stores)                                       │
│  └── SyncEngine: WebSocket para offline-first                                │
│                                                                             │
│  CAPA 2: BACKEND (Node.js/Express)                                          │
│  ├── API Server (Vercel serverless o VPS)                                   │
│  ├── WebSocket Server (real-time updates)                                   │
│  ├── 45+ endpoints para todas las features                                 │
│  └── Rate limiting + auth middleware                                       │
│                                                                             │
│  CAPA 3: RUST SIDECAR (Computación Pesada)                                  │
│  ├── Swarm AI Agents (multi-agent decision making)                          │
│  ├── Curfew Engine (time-based enforcement)                                │
│  ├── CO2 Tracker (environmental metrics)                                    │
│  └── Port: 8080 (deployed en VPS)                                          │
│                                                                             │
│  CAPA 4: DEVICE AGENT (Enforcement Local)                                  │
│  ├── Windows Agent (Python + C# installer)                                  │
│  ├── macOS Agent (Python)                                                   │
│  ├── Linux Agent (Python)                                                   │
│  └── Se instala en dispositivo del hijo                                     │
│                                                                             │
│  CAPA 5: DATABASE (Supabase/PostgreSQL)                                     │
│  ├── 35 migraciones con schema completo                                     │
│  ├── RLS policies para multi-tenant                                         │
│  └── Backup automatizado                                                    │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 🚀 MODOS DE DESPLIEGUE

### MODO 1: CLOUD (TOTALMENTE ONLINE)

**Uso:** Familias estándar, multi-dispositivo

**Flujo:**

```
1. Padre accede dashboard web (Vercel)
2. Dashboard se conecta a backend (Vercel serverless)
3. Datos almacenados en Supabase
4. Device agent envía datos a backend
5. Todo es online, funciona con internet
```

**Ventajas:**

- ✅ Acceso desde cualquier dispositivo
- ✅ Backup automático
- ✅ Analytics centralizados
- ✅ Colaboración familiar

**Desventajas:**

- ❌ Requiere internet constante
- ❌ Costos de servidor
- ❌ Menos privacidad

### MODO 2: LOCAL-FIRST (MÁXIMA PRIVACIDAD)

**Uso:** Plan Ceibal, entornos sensibles, máxima privacidad

**Flujo:**

```
1. Padre accede dashboard web (Vercel)
2. Dashboard selecciona modo "Local-First"
3. Datos críticos se almacenan en IndexedDB del navegador
4. Solo analytics agregados van a nube (si aplica)
5. Device agent mantiene enforcement local
6. Funciona sin internet para datos críticos
```

**Ventajas:**

- ✅ Máxima privacidad
- ✅ Funciona sin internet
- ✅ Sin costos de servidor para datos críticos
- ✅ Cumplimiento perfecto GDPR/LGPD

**Desventajas:**

- ❌ Datos no accesibles desde otros dispositivos
- ❌ Pérdida de datos si dispositivo falla
- ❌ Limited a un dispositivo por usuario

### MODO 3: HÍBRIDO (BALANCE)

**Uso:** Enterprise, balance entre privacidad y conveniencia

**Flujo:**

```
1. Padre accede dashboard web (Vercel)
2. Dashboard selecciona modo "Híbrido"
3. Datos críticos (rules, settings) → IndexedDB local
4. Analytics agregados → Supabase cloud
5. Device agent mantiene enforcement local
6. SyncEngine sincroniza cuando hay internet
7. Funciona offline para enforcement crítico
```

**Ventajas:**

- ✅ Privacidad de datos sensibles
- ✅ Conveniencia de analytics en nube
- ✅ Funciona offline para datos críticos
- ✅ Backup automático de analytics

**Desventajas:**

- ❌ Complejidad de configuración
- ❌ Costos moderados de servidor
- ❌ Más complejo de mantener

## 📱 FLUJO COMPLETO DEL USUARIO (PASO A PASO)

### FLUJO PARENTAL (PADRE)

#### PASO 1: REGISTRO

```
1. Padre accede landing page (Vercel)
2. Click en "Registrarse"
3. Formulario: email, password, nombre
4. Registro vía Supabase Auth
5. Email verification (opcional)
6. Login automático
7. Redirect al dashboard
```

**Technical:**

- Frontend: `landing-next/src/app/page.tsx`
- Auth: Supabase Auth (JWT)
- Backend: `server/routes/auth.ts`

#### PASO 2: ONBOARDING

```
1. Dashboard inicial muestra wizard
2. Selección de storage mode (LocalFirst/Cloud/Híbrido)
3. Explicación de beneficios de cada modo
4. Configuración inicial de perfil
5. Creación de hijo(s)
6. Configuración de timezone
7. Completar onboarding
```

**Technical:**

- Component: `StorageModeSelector.tsx`
- Hook: `useStorageModeSelector.ts`
- Backend: `server/routes/storage.ts`

#### PASO 3: DEVICE ENROLLMENT

```
1. Padre accede "Agregar Dispositivo"
2. Wizard Device Enrollment se abre
3. Paso 1: Seleccionar plataforma (Windows/Mac/Linux)
4. Paso 2: Download installer automático
5. Paso 3: QR code generation o código manual
6. Opción A: PWA scan con cámara
7. Opción B: Ingresar código manual en dispositivo del hijo
8. Paso 4: Verificación de dispositivo
9. Paso 5: Completar enrollment
10. Dispositivo listo para enforcement
```

**Technical:**

- Component: `DeviceEnrollmentWizard.tsx`
- Hook: `useDeviceEnrollment.ts`
- Backend: `server/routes/deviceEnrollment.ts`
- Installer: `device-agent/installer/`

#### PASO 4: DASHBOARD MONITORING

```
1. Dashboard muestra estado del dispositivo
2. WebSocket connection para real-time updates
3. Cards con:
   - Screen time hoy
   - App actualmente en uso
   - Estado del dispositivo (online/offline)
   - Alertas activas
4. Gráficos de uso por categoría
5. Timeline de actividad
```

**Technical:**

- Component: `AllDashboard.tsx`
- WebSocket: `server/services/websocketServer.ts`
- Real-time: WebSocket + Polling fallback

#### PASO 5: CONTROL PARENTAL

```
1. Padre configura rules:
   - Screen time limits
   - Curfew (toque de queda)
   - App blocking
   - Domain filtering
2. Rules se guardan en storage seleccionado (local/cloud/híbrido)
3. SyncEngine envía rules a device agent vía WebSocket
4. Device agent aplica enforcement local
5. Dashboard muestra confirmación
```

**Technical:**

- Storage: IndexedDB (local) o Supabase (cloud)
- Sync: WebSocket + SyncEngine
- Enforcement: Device agent Python

#### PASO 6: GAMIFICACIÓN

```
1. Padre configura challenges/rewards
2. Hijo completa challenges
3. Sistema asigna XP
4. Badges desbloqueados
5. Dashboard muestra progreso
6. Leaderboard familiar
```

**Technical:**

- Component: `GamificationPanel.tsx`
- Backend: `server/routes/challenges.ts`, `rewards.ts`

#### PASO 7: DIFERENCIADORES IMPERIALES

```
1. Swarm AI Dashboard:
   - Decisiones AI en tiempo real
   - Aprobación humana
   - Insights predictivos

2. Digital DNA Wellness:
   - 5 segmentos de wellness
   - Vulnerabilidades detectadas
   - Recomendaciones personalizadas

3. Quantum Security:
   - Zero-knowledge proofs
   - Homomorphic encryption
   - Post-quantum keys

4. Metaverse Parenting:
   - Avatar 3D del hijo
   - Time-space parenting
   - Control espacial
```

**Technical:**

- Components: `SwarmAIDashboard.tsx`, `DigitalDNADashboard.tsx`, etc.
- Hooks: `useSwarmAIReal.ts`, `useDigitalDNA.ts`, etc.

### FLUJO HIJO (DISPOSITIVO)

#### PASO 1: INSTALACIÓN

```
1. Padre inicia enrollment en dashboard
2. Installer se descarga automáticamente
3. Hijo ejecuta installer en dispositivo
4. Installer:
   - Verifica permisos
   - Crea directorio de instalación
   - Instala agente Python
   - Configura tray icon
   - Registra servicio (systemd/launchd)
5. Agente se inicia automáticamente
```

**Technical:**

- Installer: `device-agent/installer/build_windows/install.bat`
- Agent: `device-agent/main.py`
- Service: systemd (Linux), launchd (macOS), Windows Service

#### PASO 2: LINKING

```
Opción A - QR Code:
1. PWA de padres muestra QR code
2. PWA camera access activado
3. Hijo escanea QR con PWA
4. Automatic linking

Opción B - Código Manual:
1. Dashboard muestra código de 6 caracteres
2. Hijo ingresa código en device agent
3. Device agent envía código a backend
4. Backend verifica y vincula
5. Dashboard confirma linking
```

**Technical:**

- QR: `useDeviceEnrollment.ts` genera QR
- Backend: `server/routes/deviceEnrollment.ts`
- Agent: `device-agent/main.py` handles linking

#### PASO 3: ENFORCEMENT

```
1. Device agent:
   - Check rules cada 30 segundos
   - Verifica screen time
   - Verifica curfew
   - Verifica app blocking
   - Aplica enforcement local

2. Si violación detectada:
   - Bloquea app/dispositivo
   - Muestra mensaje al hijo
   - Envía alerta a padres vía WebSocket
   - Registra evento en log local

3. Datos enviados a backend:
   - Si LocalFirst: Solo analytics agregados
   - Si Cloud: Todos los datos
   - Si Híbrido: Analytics agregados + datos críticos locales
```

**Technical:**

- Agent: `device-agent/screen_time_tracker.py`
- Enforcement: `device-agent/windows_enforcement.py`
- Backend: `server/routes/childDevices.ts`

#### PASO 4: SYNC

```
1. Device agent mantiene queue de sync
2. Cuando hay internet:
   - SyncEngine envía datos a backend
   - Backend confirma receipt
   - Agent borra datos de queue
3. Si no hay internet:
   - Datos quedan en queue local
   - Enforcement sigue funcionando
   - Sync pendiente cuando internet vuelva
```

**Technical:**

- Sync: `landing-next/src/lib/lib/syncEngine.ts`
- Queue: IndexedDB `syncQueue` store
- Backend: WebSocket para real-time sync

## 🌐 DEPLOYMENT DETALLADO

### DESPLIEGUE ACTUAL (LOCAL/DEV)

```
Frontend: localhost:3100 (Next.js dev server)
Backend: localhost:3102 (Node.js/Express)
Rust Sidecar: localhost:8080 (Rust server)
WebSocket: localhost:8082 (WebSocket server)
Database: Supabase cloud
```

### DESPLIEGUE PRODUCCIÓN RECOMENDADO

#### OPCIÓN 1: VERCEL + VPS (RECOMENDADO)

```
Frontend: Vercel (Next.js)
Backend: Vercel serverless functions + VPS opcional
Rust Sidecar: DigitalOcean Droplet ($6/mes)
WebSocket: DigitalOcean Droplet (mismo VPS)
Database: Supabase cloud
Device Agent: Instalado en dispositivos del hijo
```

**Ventajas:**

- ✅ Frontend gratis en Vercel
- ✅ Backend serverless (pay-per-use)
- ✅ Rust sidecar económico en VPS
- ✅ Escalable
- ✅ Fácil deployment

**Configuración:**

```yaml
# vercel.json
{
  'functions': { 'api/**/*.js': { 'memory': 1024, 'maxDuration': 30 } },
  'build':
    {
      'env':
        {
          'RUST_SIDECAR_URL': '@rust-sidecar-url',
          'SUPABASE_URL': '@supabase-url',
          'SUPABASE_ANON_KEY': '@supabase-anon-key',
        },
    },
}
```

#### OPCIÓN 2: TOTAL VPS (ALTERNATIVA)

```
Frontend: VPS (DigitalOcean $6/mes)
Backend: Mismo VPS
Rust Sidecar: Mismo VPS
WebSocket: Mismo VPS
Database: Supabase cloud
Device Agent: Instalado en dispositivos del hijo
```

**Ventajas:**

- ✅ Todo en un VPS
- ✅ Control total
- ✅ Más económico a escala

**Desventajas:**

- ❌ Requiere más DevOps
- ❌ Menos escalable

## 📊 DIAGRAMA DE FLUJO DE DATOS

### MODO CLOUD

```
Dashboard (Browser)
    ↓ HTTP/HTTPS
Backend (Vercel Serverless)
    ↓ Supabase Client
Supabase Database
    ↑ (Device Agent data)
Device Agent (Child Device)
```

### MODO LOCAL-FIRST

```
Dashboard (Browser)
    ↓ IndexedDB
IndexedDB (Local Storage)
    ↓ SyncEngine (WebSocket)
Backend (Vercel Serverless)
    ↓ Supabase Client
Supabase Database (Analytics only)
    ↑ (Analytics aggregated)
Device Agent (Child Device)
```

### MODO HÍBRIDO

```
Dashboard (Browser)
    ↓ IndexedDB (critical data)
IndexedDB (Local Storage)
    ↓ SyncEngine (WebSocket)
Backend (Vercel Serverless)
    ↓ Supabase Client
Supabase Database (Analytics)
    ↑ (Analytics aggregated)
Device Agent (Child Device)
```

## 🔐 SEGURIDAD

### AUTENTICACIÓN

- Supabase Auth (JWT tokens)
- Refresh tokens automáticos
- RLS policies en Supabase
- Rate limiting en backend

### ENCRYPTACIÓN

- Datos en tránsito: TLS 1.3
- Datos en reposo: AES-256 (Supabase)
- Local storage: Ed25519 signatures
- Zero-knowledge proofs (opcional)

### ANTI-TAMPERING

- Code signing de installer
- Agent signature verification
- Tamper detection en device agent
- Auto-recovery de corruptions

## 🎯 RESUMEN DE FLUJO

**PADRE:**

1. Registro → Dashboard
2. Onboarding → Storage mode
3. Device enrollment → Wizard QR/Manual
4. Dashboard monitoring → Real-time
5. Configurar rules → Enforcement
6. Gamificación → Challenges
7. Diferenciadores → AI/DNA/Quantum/Metaverse

**HIJO:**

1. Instalación → Installer
2. Linking → QR/Manual
3. Enforcement → Agent local
4. Sync → Queue + WebSocket

**SISTEMA:**

- Frontend: Vercel (Next.js)
- Backend: Vercel serverless + VPS
- Rust Sidecar: VPS
- Database: Supabase
- Device Agent: Dispositivos del hijo
- LocalFirst: IndexedDB + SyncEngine

**ESTADO ACTUAL:** 75% COMPLETO

- ✅ Frontend y backend funcionales
- ✅ LocalFirst implementado
- ✅ Device agent funcional
- ✅ Diferenciadores implementados
- ⚠️ Deployment híbrido pendiente
- ⚠️ CI/CD pipeline pendiente
- ⚠️ Monitoring/Alerting pendiente
