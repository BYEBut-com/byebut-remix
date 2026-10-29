# Deployment Guide - ByeBut Remix

**Fecha**: 2026-08-31
**Versión**: Post-implementación storage modes + E2E + blockchain verification

---

## 🚀 Quick Start

### 1. Environment Setup

Copia `.env.example` a `.env` y configura las variables:

````bash
cp .env.example .env

```text
**Variables mínimas requeridas**:

```bash
# Supabase

SUPABASE_URL=[https://your-project.supabase.co](https://your-project.supabase.co)
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
DATABASE_URL=postgresql://postgres:password@host:5432/postgres

# Backend

PORT=3002
JWT_SECRET=your_64_char_jwt_secret_here
DEVICE_JWT_SECRET=your_64_char_device_jwt_secret_here

# Frontend

NEXT_PUBLIC_SUPABASE_URL=[https://your-project.supabase.co](https://your-project.supabase.co)
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_anon_key
NEXT_PUBLIC_API_URL=[http://localhost:3002](http://localhost:3002)

```text
### 2. Database Migration

Ejecuta las migraciones de Supabase:

```bash
# Si tienes Supabase CLI instalado

supabase db push

#
# - supabase/migrations/20260827000002_drop_legacy_tables.sql
# - supabase/migrations/20260831000001_device_telemetry.sql

```text
### 3. Install Dependencies

```bash

cd server
npm install


cd ../landing-next
npm install

# Device Agent (Python)

cd ../device-agent
pip install -r requirements.txt

```text
### 4. Run Services

**Opción A: Todo junto (desarrollo)**

```bash
npm run dev:all

```text
**Opción B: Por separado**

```bash
# Terminal 1: Backend

cd server
npm run dev:server

# Terminal 2: Frontend

cd landing-next
npm run dev

# Terminal 3: Device Agent (en laptop del menor)

cd device-agent
python main.py --parent-user-id=<UUID_DEL_PADRE>

```text
---

## 🔧 Nuevas Features (2026-08-31)

### Feature 1: Storage Modes

Permite elegir dónde se almacena la telemetría del device agent.

**Modos disponibles**:

- `local`: Solo SQLite en el device, NO envía a server
- `cloud` (default): Todo a Supabase
- `hybrid`: Buffer SQLite + sync cada 15min a Supabase

**Configuración**:

**Opción A: Variable de entorno**

```bash
# .env o system env

BYEBUT_STORAGE_MODE=local  # o 'cloud' o 'hybrid'

```text
**Opción B: Flag de CLI**

```bash
python device-agent/main.py --storage=local --parent-user-id=<UUID>
python device-agent/main.py --storage=cloud --parent-user-id=<UUID>
python device-agent/main.py --storage=hybrid --parent-user-id=<UUID>

```text
**Cuándo usar cada modo**:

- **local**: Instituciones con restricciones de soberanía de datos (on-prem)
- **cloud**: Familias (default, más simple)
- **hybrid**: Empresas que quieren backup local + cloud analytics

**IMPORTANTE**: Mode `local` NO envía heartbeats al server. El device opera autónomo.

---

### Feature 2: E2E Encryption (Experimental)

Cifrado end-to-end OPCIONAL para telemetría sensible.

**Status**: ⚠️ EXPERIMENTAL - Default: OFF

**Activación**:

```bash
# .env

E2E_ENABLED=true
E2E_KEY_DERIVATION=pbkdf2


NEXT_PUBLIC_E2E_ENABLED=true

```text
**Algoritmo**: AES-256-GCM con PBKDF2 key derivation (100k iterations)

**Overhead**: ~10-15% en performance (cifrado/descifrado)

**NOTA**: E2E NO reemplaza TLS + AES-256 en reposo. Es una capa adicional.

**Cuándo activar**:

- Compliance estricto (HIPAA, financiero)
- Zero-knowledge requirement del cliente

**Cuándo NO activar**:

- Familias (innecesario)
- Contextos donde el overhead no es aceptable

---

### Feature 3: Blockchain Verification

NFT marketplace verifica estado de blockchain on-chain.

**Status**: ⚠️ OFF-CHAIN por default

**Configuración**:

```bash
# .env frontend

NEXT_PUBLIC_BLOCKCHAIN_ENABLED=false  # o 'true' si contratos desplegados

```text
**Cuando flag = false**:

- UI muestra "Off-chain (Preview)"
- NFT minting usa solo Supabase
- No hay llamadas a contratos

**Cuando flag = true**:

- UI muestra "Verificado On-Chain"
- Se esperan contratos desplegados en Polygon Amoy
- Requiere: NEXT_PUBLIC_CARBON_NFT_ADDRESS_TESTNET configurado

**Roadmap**:

1. ✅ Arquitectura off-chain (LIVE)
2. ⏭️ Deploy contratos a testnet
3. ⏭️ Integración wagmi/viem
4. ⏭️ Activar flag en producción

---

## 📊 Verificación Post-Deploy

### 1. Health Checks

```bash

curl [http://localhost:3002/health](http://localhost:3002/health)
# Expected: {"status":"ok","timestamp":"..."}


curl [http://localhost:3000](http://localhost:3000)
# Expected: HTML response

# Supabase connection

curl [http://localhost:3002/api/v1/devices](http://localhost:3002/api/v1/devices)
# Expected: 401 (requiere auth, pero confirma que la ruta existe)

```text
### 2. Storage Modes Test

```bash
# Modo local

python device-agent/main.py --storage=local --parent-user-id=test-uuid-123 &
sleep 10
ls -la device-agent/*.db
# Expected: device-agent/agent_data_*.db exists

# Modo cloud

python device-agent/main.py --storage=cloud --parent-user-id=test-uuid-123 &
# Verificar en Supabase Dashboard > device_telemetry table
# Expected: nuevos rows cada 15 segundos

# Modo hybrid

python device-agent/main.py --storage=hybrid --parent-user-id=test-uuid-123 &
sleep 900  # 15 min
# Verificar: SQLite local tiene data + Supabase tiene sync

```text
### 3. E2E Encryption Test (si enabled)

```bash
# Con flag OFF

E2E_ENABLED=false npm run dev:server

# Con flag ON

E2E_ENABLED=true npm run dev:server

#
# - OFF: telemetry logs show plaintext JSON
# - ON: telemetry logs show base64 encrypted strings

```text
---

## 🔒 Security Checklist

Antes de producción, verifica:

- [ ] `.env` NO está commiteado (en `.gitignore`)
- [ ] `JWT_SECRET` y `DEVICE_JWT_SECRET` son DIFERENTES
- [ ] Ambos secrets tienen ≥64 caracteres
- [ ] `SUPABASE_SERVICE_ROLE_KEY` solo en backend (NO en frontend)
- [ ] RLS policies activas en Supabase (`devices_unified`, `device_telemetry`)
- [ ] CORS configurado correctamente (`ALLOWED_ORIGINS`)
- [ ] TLS habilitado en producción (backend + frontend)
- [ ] Redis protegido con contraseña (si se usa)
- [ ] Device agent state file cifrado con DPAPI (Windows) o keyring (Linux/Mac)

---

## 🐛 Troubleshooting

### "ioredis not installed" warning

**Causa**: Redis es opcional. Solo se necesita para storage modes local/hybrid.

**Solución**:

```bash
cd server
npm install ioredis

```text
O ignorar si solo usas modo cloud.

---

### Device agent no se conecta

**Causas comunes**:

1. Backend no está corriendo (`npm run dev:server`)
2. `BACKEND_URL` incorrecto en `.env` del agent
3. Puerto 3002 bloqueado por firewall
4. `parent_user_id` inválido

**Debug**:

```bash
python device-agent/main.py \
  --backend-url=[http://localhost:3002](http://localhost:3002) \
  --parent-user-id=<UUID_VÁLIDO> \
  --log-level=DEBUG

```text
---

### Storage mode local no guarda en SQLite

**Causa**: Permisos de escritura en el directorio.

**Solución**:

```bash
# Linux/Mac

chmod 755 device-agent/
ls -la device-agent/*.db

# Windows (PowerShell como Admin)

icacls device-agent\ /grant Everyone:F

```text
---

### E2E encryption falla

**Causa**: `E2E_ENABLED=true` pero falta clave de usuario.

**Solución**: E2E requiere que cada usuario tenga su `userSecret`. En MVP, se deriva de `user_id + DEVICE_JWT_SECRET`. En producción, debe ser una clave gestionada por el usuario.

**Disable temporal**:

```bash
E2E_ENABLED=false

```text
---

### NFT marketplace muestra "Off-chain (Preview)"

**Causa**: `NEXT_PUBLIC_BLOCKCHAIN_ENABLED=false` (comportamiento esperado).

**Solución**: Si tienes contratos desplegados:

```bash
# landing-next/.env

NEXT_PUBLIC_BLOCKCHAIN_ENABLED=true
NEXT_PUBLIC_CARBON_NFT_ADDRESS_TESTNET=0xYourContractAddress

```text
Si NO tienes contratos, esto es correcto. El sistema funciona off-chain.

---

## 📦 Production Deployment

### Railway (Backend)

```bash
# Configurar variables en Railway Dashboard
# - DATABASE_URL (from Supabase)
# - JWT_SECRET
# - DEVICE_JWT_SECRET
# - Todas las SUPABASE_* vars

# Deploy automático desde GitHub

git push origin main

```text
### Vercel (Frontend)

```bash
# Configurar variables en Vercel Dashboard
# - NEXT_PUBLIC_SUPABASE_URL
# - NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
# - NEXT_PUBLIC_API_URL (Railway backend URL)


git push origin main

```text
### Device Agent (Installer)

**Opción A: Python standalone**

```bash
pyinstaller --onefile device-agent/main.py
# Output: dist/main.exe (Windows) o dist/main (Linux/Mac)

```text
**Opción B: MSI Installer (Windows)**

```bash
# Usar WiX Toolset o Inno Setup
#
# - main.exe
# - requirements (embedded Python)
# - Registro en startup (HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Run)

```text
---

## 📈 Monitoring

### Logs

```bash

tail -f server/logs/app.log

# Device Agent

tail -f device-agent/agent.log

```text
### Metrics (Opcional)

Si tienes Datadog configurado:

```bash
DD_API_KEY=your_key npm run dev:server

```text
---

## 🔄 Rollback

Si algo falla en producción:

### Backend

```bash
# Railway

railway rollback

```text
### Frontend

```bash
# Vercel

vercel rollback

```text
### Database

```bash
# Supabase: revertir migración manualmente en SQL Editor
# Ver: supabase/migrations/rollback_scripts/

```text
---

## 📚 Referencias

- [AGENTS.md](../AGENTS.md) - Manual operativo completo
- [product-truth.md](../.kiro/steering/product-truth.md) - Tabla canónica y features
- [tech-stack.md](../.kiro/steering/tech-stack.md) - Stack técnico real
- [audit-landing-copy-2026-08-31.md](./audit-landing-copy-2026-08-31.md) - Claims corregidos

---

_Deployment guide actualizado: 2026-08-31. Cubre storage modes, E2E encryption, y blockchain verification._
````
