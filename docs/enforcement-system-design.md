# Diseño del Sistema de Enforcement - ByeBut MVP Familiar

## Arquitectura General

### Enfoque: DNS Filtering + Device Agent Ligero

**Razón**: Más viable para un solo desarrollador/equipo pequeño que MDM enterprise-grade. No requiere integración con APIs de Apple/Google MDM, que son complejas y costosas.

### Componentes

1. **Device Agent** (Python/Node.js)
   - Se ejecuta en el dispositivo del menor (Windows/Mac inicialmente)
   - Polling periódico al backend para obtener reglas de enforcement
   - Modifica DNS local para bloquear/desbloquear internet
   - Heartbeat al backend para indicar online status

1. **Backend API** (Node.js - ya existe)
   - Nuevos endpoints para child devices
   - Sistema de device tokens para autenticación del agent
   - Endpoints de enforcement rules

1. **FamilyDashboard** (React - ya existe)
   - Conectado a API de child-devices
   - Pause/resume actualiza reglas en backend
   - Muestra estado real de enforcement

## Protocolo de Comunicación

### Registro del Device Agent

````POST /api/child-devices/register
Body: {
  device_name: string,
  platform: 'windows' | 'mac' | 'android' | 'ios',
  parent_user_id: string (del token de autenticación del padre)
}
Response: {
  device_id: string,
  device_token: string (JWT para el agent),
  registration_code: string (código para vincular en dashboard)
}

```text
### Polling de Reglas

```GET /api/enforcement/rules?device_id={device_id}
Headers: {
  Authorization: Bearer {device_token}
}
Response: {
  device_id: string,
  enforcement_status: 'active' | 'paused',
  last_updated: timestamp,
  rules: {
    block_all: boolean,
    allowed_domains: string[] (opcional),
    blocked_domains: string[] (opcional)
  }
}

```text
### Heartbeat

```POST /api/child-devices/{device_id}/heartbeat
Headers: {
  Authorization: Bearer {device_token}
}
Body: {
  status: 'online' | 'offline',
  timestamp: timestamp
}
Response: {
  success: boolean,
  last_heartbeat_at: timestamp
}

```text
## Esquema de Base de Datos

### Tabla: child_devices

```sql
CREATE TABLE child_devices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    parent_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Device identification
    device_id VARCHAR(255) NOT NULL UNIQUE, -- ID generado por el agent
    device_name VARCHAR(100) NOT NULL,
    platform VARCHAR(50) NOT NULL, -- 'windows', 'mac', 'android', 'ios'

    -- Authentication
    device_token_hash VARCHAR(255) NOT NULL, -- Hash del JWT del agent

    -- Registration
    registration_code VARCHAR(20) UNIQUE, -- Código para vincular en dashboard
    registered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    linked_at TIMESTAMP WITH TIME ZONE, -- Cuando el padre lo vincula en dashboard

    -- Status
    is_active BOOLEAN DEFAULT TRUE,
    last_heartbeat_at TIMESTAMP WITH TIME ZONE,
    heartbeat_interval_seconds INTEGER DEFAULT 30,

    -- Enforcement state
    enforcement_status VARCHAR(20) DEFAULT 'active', -- 'active', 'paused'
    last_enforcement_update TIMESTAMP WITH TIME ZONE,

    CONSTRAINT platform_valid CHECK (platform IN ('windows', 'mac', 'android', 'ios'))
);

CREATE INDEX idx_child_devices_parent ON child_devices(parent_user_id);
CREATE INDEX idx_child_devices_registration_code ON child_devices(registration_code);
CREATE INDEX idx_child_devices_last_heartbeat ON child_devices(last_heartbeat_at DESC);

```text
### Tabla: enforcement_rules (opcional, puede estar en child_devices)

```sql
CREATE TABLE enforcement_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    child_device_id UUID NOT NULL REFERENCES child_devices(id) ON DELETE CASCADE,

    -- Rules
    block_all BOOLEAN DEFAULT FALSE,
    allowed_domains JSONB, -- Array de dominios permitidos
    blocked_domains JSONB, -- Array de dominios bloqueados

    -- Metadata
    created_by VARCHAR(100) DEFAULT 'parent',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_enforcement_rules_device ON enforcement_rules(child_device_id);

```text
## Sistema de Autenticación del Device Agent

### Device Token (JWT)

```typescript
// Payload del device token
interface DeviceTokenPayload {
  device_id: string;
  parent_user_id: string;
  platform: string;
  iat: number;
  exp: number; // 30 días de expiración
}

// Generación en backend
const deviceToken = jwt.sign(
  {
    device_id: childDevice.device_id,
    parent_user_id: childDevice.parent_user_id,
    platform: childDevice.platform,
  },
  process.env.DEVICE_JWT_SECRET,
  { expiresIn: '30d' }
);

```text
### Middleware de Autenticación del Device Agent

```typescript
// server/middleware/deviceAuth.ts
import jwt from 'jsonwebtoken';

export function requireDeviceAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing device token' });
  }

  const token = authHeader.substring(7);
  try {
    const decoded = jwt.verify(token, process.env.DEVICE_JWT_SECRET) as DeviceTokenPayload;
    req.device = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid device token' });
  }
}

```text
## Flujo de Usuario

### 1. Instalación del Device Agent

1. Padre descarga installer del device agent (desde dashboard o sitio web)
2. Ejecuta installer en dispositivo del menor
3. Agent genera device_id único
4. Agent llama a `/api/child-devices/register` con device_name y platform
5. Backend crea registro con registration_code
6. Agent guarda device_token localmente

### 2. Vinculación en Dashboard

1. Padre ingresa registration_code en FamilyDashboard
2. Backend vincula child_device al parent_user_id (actualiza linked_at)
3. Device aparece en lista de dispositivos en dashboard

### 3. Enforcement de Pausa

1. Padre hace click en "Pausar" en dashboard
2. Dashboard llama a `/api/child-devices/{id}/pause`
3. Backend actualiza enforcement_status a 'paused' en DB
4. En próximo polling, agent recibe enforcement_status='paused'
5. Agent modifica DNS local para bloquear internet
6. Agent reporta nuevo estado en heartbeat

### 4. Enforcement de Reanudación

1. Padre hace click en "Reanudar" en dashboard
2. Dashboard llama a `/api/child-devices/{id}/resume`
3. Backend actualiza enforcement_status a 'active' en DB
4. En próximo polling, agent recibe enforcement_status='active'
5. Agent restaura DNS original
6. Agent reporta nuevo estado en heartbeat

## Implementación de DNS Filtering

### Opción 1: Modificación de DNS local (Windows)

```python
# Windows - Modificar DNS via PowerShell

import subprocess

def set_dns_block():
    # Cambiar DNS a un servidor que bloquea todo (o DNS no responde)
    subprocess.run([
        'netsh', 'interface', 'ip', 'set', 'dns',
        'name="Ethernet"', 'static', '127.0.0.1'
    ])

def restore_dns():
    # Restaurar DNS original (DHCP o DNS específico)
    subprocess.run([
        'netsh', 'interface', 'ip', 'set', 'dns',
        'name="Ethernet"', 'dhcp'
    ])

```text
### Opción 2: DNS-over-HTTPS con Filtering

```python
# Usar un servidor DNS DoH que soporte filtering
# Ejemplo: AdGuard Home (self-hosted) o Cloudflare for Families

import requests

def check_enforcement_status(device_id):
    response = requests.get(
        f'{BACKEND_URL}/api/enforcement/rules?device_id={device_id}',
        headers={'Authorization': f'Bearer {device_token}'}
    )
    return response.json()

def apply_dns_rules(rules):
    if rules['block_all']:
        # Cambiar DNS a servidor que bloquea todo
        set_blocking_dns()
    else:
        # Restaurar DNS normal
        restore_normal_dns()

```text
## Consideraciones de Seguridad

1. **Device Token Secret**: Usar un JWT_SECRET diferente para device tokens que para user tokens
2. **TLS**: Todas las comunicaciones agent ↔ backend deben ser HTTPS
3. **Rate Limiting**: Limitar polling frequency (mínimo 30 segundos entre heartbeats)
4. **Device ID Generation**: Usar UUID v4 para evitar colisiones
5. **Token Rotation**: Considerar rotación de device tokens cada 30 días

## MVP - Alcance Inicial

**Incluye**:

- Device agent para Windows
- DNS filtering básico (bloquear todo o nada)
- Polling de reglas cada 30 segundos
- Heartbeat cada 30 segundos
- Vinculación por registration code

**No incluye en MVP**:

- Device agent para Mac/Android/iOS (fases posteriores)
- Filtering por dominio específico
- VPN client (fase intermedia si DNS filtering es insuficiente)
- MDM integration (considerado demasiado complejo para MVP)

## Próximos Pasos

1. Crear migración SQL para tabla child_devices
2. Implementar endpoints de backend para child-devices
3. Crear device agent MVP en Python
4. Integrar con FamilyDashboard
5. Testing E2E de enforcement real
````
