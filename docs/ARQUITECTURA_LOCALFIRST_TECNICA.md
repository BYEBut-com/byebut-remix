# ARQUITECTURA LOCALFIRST - IMPLEMENTACIÓN TÉCNICA

**Garantizando la Promesa de Privacidad**  
**Versión**: 1.0  
**Fecha**: 22 Julio 2026

---

## 🎯 OBJETIVO

Documentar cómo ByeBut implementa técnicamente su promesa LocalFirst, de modo que:

1. Los T&C no sean solo palabras, sino garantías arquitectónicas
2. Auditorías independientes puedan verificar el cumplimiento
3. El equipo técnico tenga guía clara de implementación
4. Se prevenga "feature creep" que viole principios LocalFirst

---

## 🏗️ PRINCIPIOS ARQUITECTÓNICOS IRRENUNCIABLES

### Principio 1: Data Sovereignty
> "Los datos del Menor permanecen bajo control directo de la Familia/Institución, no de ByeBut"

**Implementación**:
- Almacenamiento primario: SQLite/IndexedDB local
- Sincronización: P2P directo o mediante relay ciego
- Backup: Usuario elige proveedor (no ByeBut)

**Verificación**:
```bash
# Auditoría debe confirmar:
grep -r "upload.*to.*byebut.*server" ./src  # Debe dar 0 resultados para datos de actividad
```

### Principio 2: E2E Encryption
> "Si los datos salen del dispositivo (sync, backup opcional), van cifrados con llaves que ByeBut NO tiene"

**Implementación**:
- Algoritmo: AES-256-GCM
- Key derivation: PBKDF2 con salt único por familia
- Llaves: Solo en dispositivos del Usuario
- ByeBut: Solo ve blobs cifrados

**Verificación**:
```typescript
// Auditoría debe confirmar que NO existe código como:
// ❌ const decryptionKey = await fetchFromServer()
// ✅ const decryptionKey = deriveFromUserPassword()
```

### Principio 3: Transparency
> "Código relacionado con privacidad debe ser open source o auditable"

**Implementación**:
- Módulos de encryption: Open source
- Protocolo de sync: Documentado públicamente
- APIs de ByeBut: Especificadas en OpenAPI

**Verificación**:
- Código publicado en GitHub (bajo licencia apropiada)
- Auditoría independiente anual

### Principio 4: Data Minimization
> "Si ByeBut NO necesita un dato para proveer el servicio, NO lo recolecta"

**Implementación**:
- Lista blanca de datos procesados por ByeBut
- Todo lo demás: Local-only

**Verificación**:
```typescript
// Toda llamada a backend debe justificarse:
interface ApiCall {
  endpoint: string;
  data: any;
  justification: string; // "Authentication", "Billing", "Anonymous metrics"
  requiresOptIn: boolean;
}
```

---

## 📱 ARQUITECTURA POR CAPAS

### Layer 1: Dispositivos (Local-Only)

```
┌──────────────────────────────────────────┐
│         Dispositivo Menor                │
│                                          │
│  [App ByeBut]                            │
│     ↓                                    │
│  [SQLite Local]                          │
│     - activity_log                       │
│     - app_usage                          │
│     - messages (si activado)             │
│     - location_history                   │
│     - screenshots (si activado)          │
│                                          │
│  [Encryption Module]                     │
│     - AES-256-GCM                        │
│     - Keys derived from device PIN      │
│                                          │
└──────────────────────────────────────────┘
         ↕ (E2E encrypted sync)
┌──────────────────────────────────────────┐
│         Dispositivo Padre                │
│                                          │
│  [App ByeBut]                            │
│     ↓                                    │
│  [SQLite Local]                          │
│     - activity_log (replica)             │
│     - rules_configured                   │
│     - alerts_generated                   │
│     - reports_generated                  │
│                                          │
│  [Encryption Module]                     │
│     - Same key as Menor's device        │
│                                          │
└──────────────────────────────────────────┘
```

**Características Clave**:
- Todo almacenado localmente (SQLite en móvil, IndexedDB en web)
- Cifrado en reposo con AES-256
- Biometric unlock si disponible
- Auto-wipe después de X intentos fallidos

### Layer 2: Sincronización (P2P o Relay Ciego)

**Opción A: Sync Directo (WiFi Local)**
```
[Dispositivo Menor] ←──────→ [Dispositivo Padre]
      (E2E cifrado, protocolo WebRTC o custom)
```

**Ventajas**:
- No sale de la red local
- Máxima privacidad
- Funciona offline

**Desventajas**:
- Requiere misma red WiFi
- No funciona si padre está fuera de casa

**Opción B: Sync vía Relay Ciego**
```
[Dispositivo Menor] 
     ↓ (datos cifrados E2E)
[Relay ByeBut] ← (NO puede descifrar)
     ↓ (forward encrypted blob)
[Dispositivo Padre]
```

**Relay ByeBut solo ve**:
- Origen: Device ID (hash anónimo)
- Destino: Device ID (hash anónimo)
- Payload: Blob cifrado (no puede leer)
- Timestamp: Cuándo se sincronizó

**Relay ByeBut NO ve**:
- Contenido de la actividad
- Identidad real del Usuario
- Qué app está usando el Menor

**Implementación**:
```rust
// rust-sidecar/src/relay/blind_relay.rs

pub struct BlindRelay {
    // Solo almacena mapeo temporal device_id -> connection
    active_connections: HashMap<DeviceId, Connection>,
    // NO almacena payload
}

impl BlindRelay {
    pub async fn relay_message(&self, from: DeviceId, to: DeviceId, encrypted_blob: Vec<u8>) {
        // Verify NO decryption attempt
        assert!(encrypted_blob.len() > 0, "Empty blob");
        
        // Forward sin leer
        if let Some(connection) = self.active_connections.get(&to) {
            connection.send(encrypted_blob).await;
        }
        
        // NO log payload, solo metadata mínima
        tracing::info!(
            from = %from.anonymized(),
            to = %to.anonymized(),
            size = encrypted_blob.len(),
            "Message relayed"
        );
    }
}
```

**Auditoría del Relay**:
```bash
# Debe confirmar que NO existe código de descifrado en relay
grep -r "decrypt" ./rust-sidecar/src/relay/  # Debe dar 0 resultados
```

### Layer 3: Backup Opcional (Cloud del Usuario)

**Si Usuario activa backup**:

```typescript
// frontend/src/services/backup.ts

interface BackupConfig {
  provider: 'icloud' | 'google_drive' | 'dropbox' | 'nextcloud';
  userCredentials: CloudCredentials; // Usuario provee
  encryptionPassword: string;        // Usuario provee
}

class BackupService {
  async backupData(config: BackupConfig) {
    // 1. Obtener datos locales
    const localData = await this.getLocalData();
    
    // 2. Cifrar con password del usuario (NO con key de ByeBut)
    const encryptedBlob = await this.encryptWithUserPassword(
      localData,
      config.encryptionPassword
    );
    
    // 3. Subir al cloud ELEGIDO POR EL USUARIO
    const cloudClient = this.getCloudClient(config.provider, config.userCredentials);
    await cloudClient.upload('byebut_backup.enc', encryptedBlob);
    
    // ByeBut NO guarda ni la password ni las credenciales del cloud
  }
  
  private encryptWithUserPassword(data: any, password: string): EncryptedBlob {
    // Key derivation con PBKDF2
    const key = pbkdf2(password, randomSalt(), 100000, 32);
    
    // Cifrado AES-256-GCM
    return encrypt_aes256gcm(data, key);
  }
}
```

**Garantías**:
- ByeBut NO tiene password de cifrado
- ByeBut NO tiene credenciales del cloud del usuario
- ByeBut NO puede descifrar los backups
- Usuario puede restaurar desde cualquier dispositivo con su password

### Layer 4: ByeBut Servers (Solo Metadata Mínima)

```
┌────────────────────────────────────────────────┐
│         Servidores ByeBut                      │
│                                                │
│  [PostgreSQL]                                  │
│    - users (email, password_hash)              │
│    - subscriptions (plan, billing_info)        │
│    - devices (device_id_hash, os_version)      │
│    - relay_sessions (device_from_hash,         │
│                       device_to_hash,          │
│                       timestamp, blob_size)    │
│                                                │
│  ❌ NO ALMACENA:                               │
│    - activity_log                              │
│    - app_usage                                 │
│    - messages                                  │
│    - location                                  │
│    - screenshots                               │
│    - rules_configured                          │
│                                                │
└────────────────────────────────────────────────┘
```

**Schema de DB Auditado**:
```sql
-- Auditoría debe confirmar que NO existen tablas como:
-- ❌ CREATE TABLE minor_activity_log (...)
-- ❌ CREATE TABLE browsing_history (...)
-- ❌ CREATE TABLE messages (...)

-- Solo permitido:
CREATE TABLE users (
  id UUID PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL, -- bcrypt
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE devices (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  device_id_hash VARCHAR(64) NOT NULL, -- SHA-256 hash
  os_type VARCHAR(50),
  os_version VARCHAR(50),
  last_seen TIMESTAMP
);

-- Relay sessions (solo para debugging, TTL 7 días)
CREATE TABLE relay_sessions (
  id UUID PRIMARY KEY,
  from_device_hash VARCHAR(64),
  to_device_hash VARCHAR(64),
  blob_size_bytes INT,
  timestamp TIMESTAMP,
  -- NO blob_content!
);
CREATE INDEX idx_relay_ttl ON relay_sessions(timestamp);
-- Auto-delete después de 7 días
```

---

## 🔐 PROTOCOLOS DE CIFRADO

### Protocolo 1: Sync E2E

**Key Exchange (First Time)**:
```
1. Padre genera keypair (ECDH P-256)
2. Padre escanea QR code en dispositivo de Menor
3. QR contiene public key de Padre
4. Menor genera su keypair
5. Menor deriva shared secret (ECDH)
6. Ambos dispositivos tienen misma shared secret
7. De shared secret se derivan encryption keys (HKDF)
```

**Message Encryption**:
```typescript
interface SyncMessage {
  version: 1;
  from_device: string;      // Device ID (hash)
  to_device: string;        // Device ID (hash)
  nonce: string;            // 96-bit random (para GCM)
  ciphertext: string;       // AES-256-GCM encrypted
  mac: string;              // Authentication tag
}

function encryptSyncMessage(payload: any, sharedSecret: Uint8Array): SyncMessage {
  const nonce = randomBytes(12); // 96 bits
  const key = hkdf(sharedSecret, 'byebut-sync-v1', 32);
  const ciphertext = aes256gcm_encrypt(JSON.stringify(payload), key, nonce);
  
  return {
    version: 1,
    from_device: hashDeviceId(currentDeviceId),
    to_device: hashDeviceId(targetDeviceId),
    nonce: base64(nonce),
    ciphertext: base64(ciphertext),
    mac: base64(ciphertext.authTag)
  };
}
```

**Relay Ciego recibe esto**:
```json
{
  "version": 1,
  "from_device": "a3f5b7c...",  // hash
  "to_device": "d8e2f1a...",    // hash
  "nonce": "Xy9Kp2Lm...",       // opaco para relay
  "ciphertext": "9fj2kL...",   // opaco para relay
  "mac": "3hF7dK..."            // opaco para relay
}
```

**Relay NO puede**:
- Descifrar ciphertext (no tiene key)
- Vincular device hash a identidad real (es hash)
- Ver contenido del mensaje

### Protocolo 2: Backup Cifrado

**User-Controlled Encryption**:
```typescript
function backupToUserCloud(data: LocalData, userPassword: string, cloudProvider: CloudProvider) {
  // 1. Derivar key de password del usuario
  const salt = randomBytes(32);
  const key = pbkdf2(userPassword, salt, 100000, 32, 'sha256');
  
  // 2. Cifrar datos
  const nonce = randomBytes(12);
  const ciphertext = aes256gcm_encrypt(JSON.stringify(data), key, nonce);
  
  // 3. Preparar blob cifrado
  const encryptedBlob = {
    version: 1,
    salt: base64(salt),
    nonce: base64(nonce),
    ciphertext: base64(ciphertext)
  };
  
  // 4. Subir al cloud del usuario (NO de ByeBut)
  await cloudProvider.upload('byebut_backup_encrypted.json', encryptedBlob);
  
  // ByeBut NUNCA ve userPassword ni key
}
```

**Restauración**:
```typescript
function restoreFromUserCloud(userPassword: string, cloudProvider: CloudProvider): LocalData {
  // 1. Descargar blob cifrado
  const encryptedBlob = await cloudProvider.download('byebut_backup_encrypted.json');
  
  // 2. Derivar key de password del usuario
  const key = pbkdf2(userPassword, base64decode(encryptedBlob.salt), 100000, 32, 'sha256');
  
  // 3. Descifrar
  const plaintext = aes256gcm_decrypt(
    base64decode(encryptedBlob.ciphertext),
    key,
    base64decode(encryptedBlob.nonce)
  );
  
  return JSON.parse(plaintext);
}
```

**Garantía**: Si usuario olvida password, datos se pierden. ByeBut NO puede recuperarlos (no tiene key).

---

## 🛡️ GARANTÍAS ANTI-BACKDOOR

### Compromiso Público

**ByeBut se compromete a**:
1. NO implementar puertas traseras
2. NO implementar "master keys" de recuperación
3. NO implementar telemetría oculta
4. Resistir órdenes gubernamentales de backdoors (y publicarlo si ocurre)

**Implementación**:
```typescript
// Código que NUNCA debe existir:

// ❌ PROHIBIDO:
const BYEBUT_MASTER_KEY = "...";  // NO master keys

// ❌ PROHIBIDO:
async function sendActivityToByebutServer(activity: Activity) {
  await fetch('https://byebut.com/api/collect', {
    method: 'POST',
    body: JSON.stringify(activity)  // NO enviar actividad
  });
}

// ❌ PROHIBIDO:
function encryptWithRecoveryKey(data: any) {
  const ciphertext = encrypt(data, userKey);
  const backupCiphertext = encrypt(data, byebutRecoveryKey);  // NO
  return { ciphertext, backupCiphertext };
}
```

**Auditoría**:
```bash
# Estas búsquedas deben dar 0 resultados:
grep -ri "master.?key" ./src
grep -ri "recovery.?key.*byebut" ./src
grep -ri "backdoor" ./src
grep -ri "bypass.*encryption" ./src
```

### Warrant Canary

**Publicación trimestral**:
> "Al [Fecha], ByeBut NO ha recibido solicitudes gubernamentales de implementar backdoors, master keys o mecanismos de vigilancia ocultos. Si esta declaración desaparece o cambia, asuman que recibimos y rechazamos una orden de este tipo."

---

## 📊 MÉTRICAS ANÓNIMAS (OPT-IN)

### Qué SÍ se puede enviar (con opt-in)

```typescript
interface AnonymousMetrics {
  // Categorías agregadas
  app_categories_usage: {
    'social_media': 120,      // minutos totales, NO apps específicas
    'education': 45,
    'games': 60,
    'productivity': 30
  };
  
  // Rangos etarios amplios
  age_range: '10-12' | '13-15' | '16-17';
  
  // Región amplia
  region: 'LATAM' | 'NA' | 'EU';
  
  // Métricas de bienestar
  daily_screen_time_avg: 180;  // minutos
  focus_blocks_completed: 3;
  bedtime_compliance_rate: 0.85;
  
  // K-anonymity guarantee
  anonymity_set_size: number;  // Mínimo 1000
}
```

### Qué NUNCA se envía

```typescript
// ❌ PROHIBIDO enviar:
interface ForbiddenData {
  user_id: string;           // NO IDs
  device_id: string;         // NO IDs específicos
  app_names: string[];       // NO apps específicas (solo categorías)
  urls_visited: string[];    // NO URLs
  search_queries: string[];  // NO búsquedas
  message_content: string;   // NO contenido de mensajes
  contacts: string[];        // NO contactos
  location_coordinates: { lat: number, lng: number };  // NO ubicación precisa
  photos: Blob;              // NO fotos
  screenshots: Blob;         // NO screenshots
}
```

### Técnica: Differential Privacy

```typescript
import { addLaplaceNoise } from 'differential-privacy-lib';

function anonymizeMetrics(metrics: RawMetrics): AnonymousMetrics {
  // 1. Agregar ruido matemático
  const noisyScreenTime = addLaplaceNoise(metrics.screen_time_minutes, epsilon=1.0);
  
  // 2. Generalizar edad
  const ageRange = generalizeAge(metrics.exact_age);
  
  // 3. Generalizar ubicación
  const region = generalizeLocation(metrics.country);
  
  // 4. Agregar a dataset grande (k-anonymity)
  if (dataset.size < 1000) {
    // No enviar hasta tener 1000+ usuarios similares
    return null;
  }
  
  return {
    app_categories_usage: categorizeSafely(metrics.apps_used),
    age_range: ageRange,
    region: region,
    daily_screen_time_avg: noisyScreenTime,
    anonymity_set_size: dataset.size
  };
}
```

---

## 🔍 AUDITORÍAS Y VERIFICACIÓN

### Auditoría Anual Independiente

**Scope**:
1. **Code Review**: Módulos de encryption, sync, backup
2. **Database Audit**: Confirmar que NO existen tablas prohibidas
3. **Network Traffic Analysis**: Confirmar que actividad NO sale a ByeBut
4. **Penetration Testing**: Intentar extraer datos desde servidores
5. **Compliance Check**: GDPR, LGPD, COPPA

**Publicación**:
- Reporte completo (redactado para seguridad)
- Publicado en: byebut.com/security/audits
- Badge de "Audited by [Firma]"

### Open Source Parcial

**Módulos Open Source** (GitHub público):
- Encryption primitives
- Sync protocol
- Backup logic
- Client-side storage

**Módulos Closed Source**:
- Backend APIs (protección contra scraping)
- Business logic de billing

**Ventaja**:
- Comunidad puede auditar lo crítico (privacidad)
- Competencia no puede copiar toda la plataforma

### Bug Bounty

**Programa**:
- Recompensas: $100 - $10,000
- Targets: Romper E2E encryption, extraer datos de relay, bypass de LocalFirst

---

## 📝 CHECKLIST DE IMPLEMENTACIÓN

### Para Cada Nueva Feature

Antes de mergear, verificar:

- [ ] ¿Esta feature requiere enviar datos a ByeBut servers?
  - Si SÍ: ¿Es absolutamente necesario?
  - ¿Está en la lista blanca de T&C?
  - ¿Requiere opt-in del usuario?
  
- [ ] ¿Esta feature almacena PII del Menor?
  - Si SÍ: ¿Está cifrado en reposo?
  - ¿Se almacena localmente (no en ByeBut servers)?
  - ¿El Usuario puede exportar/eliminar?
  
- [ ] ¿Esta feature sincroniza entre dispositivos?
  - Si SÍ: ¿Usa E2E encryption?
  - ¿El relay es ciego (no puede descifrar)?
  - ¿Funciona offline (graceful degradation)?
  
- [ ] ¿Esta feature recolecta métricas?
  - Si SÍ: ¿Son anónimas? (differential privacy)
  - ¿Requiere opt-in explícito?
  - ¿K-anonymity >= 1000?

### Para Cada Release

Antes de deployar:

- [ ] Auditoría de código (buscar patrones prohibidos)
- [ ] Network traffic analysis (confirm no data leaks)
- [ ] Database schema review (no new PII tables)
- [ ] Update Warrant Canary
- [ ] Publicar changelog de privacidad (si aplica)

---

## 🚀 ROADMAP TÉCNICO

### Q3 2026: MVP LocalFirst
- [x] SQLite local storage
- [ ] E2E encrypted sync (P2P WiFi)
- [ ] Backup cifrado (iCloud/Google Drive)
- [ ] Relay ciego básico

### Q4 2026: Hardening
- [ ] Auditoría independiente
- [ ] Differential privacy para métricas
- [ ] Open source encryption modules
- [ ] Bug bounty launch

### Q1 2027: Institucional
- [ ] On-premise deployment option
- [ ] Multi-tenancy seguro
- [ ] Compliance dashboard
- [ ] Plan Ceibal pilot

---

**Mantenido por**: Tech Lead + Data Protection Officer  
**Última revisión**: 22 Julio 2026  
**Próxima auditoría**: [Fecha]
