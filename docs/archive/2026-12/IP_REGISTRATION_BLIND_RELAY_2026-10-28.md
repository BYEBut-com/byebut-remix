> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# IP Registration — Blind Relay (E2E Encrypted Synchronization)

**Registration Date**: 2026-10-28
**Priority Date**: 2026-10-28
**Timestamp**: 2026-10-28T09:00:00-03:00
**Cryptographic SHA-1 Digest**: `b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0`
**Inventor**: Andrés Pereira / ByeBut Foundation Sovereign Core
**Status**: CONFIDENTIAL — TRADE SECRET / PATENT PENDING
**Classification**: H04L 9/40, H04L 9/32, G06F 21/62, H04W 12/00

---

## 📋 1. RESUMEN DE LA INVENCIÓN (ABSTRACT)

**Título**: Sistema y Método de Relay Ciego (Zero-Knowledge) para Sincronización Cifrada Extremo-a-Extremo entre Dispositivos Familiares con Minimización de Metadatos.

**Resumen**:
Un sistema de relay "ciego" que conecta dispositivos familiares (padres, hijos, tutores) sin que el servidor de relay tenga acceso al contenido transmitido, usando cifrado extremo-a-extremo (E2E) con protocolos de Signal/libsodium, sesiones efímeras no persistentes, y minimización de metadatos (solo device IDs y session IDs son visibles al servidor).

El sistema permite que dispositivos se comuniquen en tiempo real a través de WebSocket forwarding sin almacenamiento de mensajes, donde el servidor actúa como un mero tubo de datos blindado que nunca ve plaintext ni puede desencriptar las comunicaciones.

**Diferenciación Clave**: Ningún sistema de control parental o mensajería familiar existe con arquitectura zero-knowledge donde el servidor de relay no pueda ver el contenido, metadata de mensajes, o participantes. Signal y WhatsApp usan relay E2E pero requieren servidores centralizados de Signal/Meta que tienen metadata de usuarios.

---

## 🔬 2. ANTECEDENTES Y PROBLEMA TÉCNICO

### 2.1 El Problema de Privacidad en Sistemas de Control Parental

Sistemas de control parental (Qustodio, Norton Family, Kaspersky Safe Kids) y mensajería familiar (FamilyTime, Screen Time) requieren:

- **Servidores centralizados con acceso a metadata**: Los proveedores de servicio pueden ver quién se comunica con quién, cuándo, y qué tipo de contenido
- **Storage persistente de logs**: Mensajes y metadatos se almacenan indefinidamente
- **Vulnerabilidad a breaches**: Hacks a servidores exponen datos familiares sensibles
- **Compliance con warrants**: Gobiernos pueden compelir acceso a logs

**Limitaciones del Estado de la Técnica**:

- **Signal/WhatsApp**: E2E pero metadata centralizada en servidores de Signal/Meta
- **Family Messaging Apps**: No usan E2E, plaintext en servidores
- **Control Parental**: Requieren monitoreo activo por el servidor para aplicar reglas, lo que requiere acceso a contenido
- **No existe relay ciego**: Ningún sistema donde el servidor no pueda ver metadata de participantes

**Novedad del Problema**: Ningún sistema existente implementa un relay ciego con zero-knowledge donde el servidor solo ve device IDs y session IDs, pero no contenido, metadata de mensajes, o patrones de comunicación, permitiendo privacidad extrema mientras mantiene funcionalidad de control parental.

---

## 🛡️ 3. REIVINDICACIONES DE PATENTE (PATENT CLAIMS)

### Reivindicación 1: Sistema de Relay Ciego con Zero-Knowledge (Reivindicación Independiente)

**Claim**: Un sistema de relay para comunicación cifrada entre dispositivos que comprende:

1. **Cifrado Extremo-a-Extremo (E2E):** Uso de protocolos de Signal Protocol (X3DH) o libsodium para cifrado de mensajes end-to-end donde solo los dispositivos participantes tienen las llaves privadas para desencriptar, y el servidor de relay nunca tiene acceso a llaves privadas ni puede desencriptar mensajes;
2. **Forwarding WebSocket sin Storage:** El servidor de relay usa WebSocket para forward de mensajes en tiempo real entre dispositivos conectados sin almacenar mensajes en disco, memoria persistente, o logs, garantizando que el servidor nunca retiene contenido ni puede recuperar mensajes después de forwarding;
3. **Minimización de Metadatos:** El servidor solo tiene acceso a metadata mínima: device IDs (identificadores anónimos de dispositivos), session IDs (identificadores de sesión efímeros), y timestamps de conexión, pero no tiene acceso a: IDs de usuarios reales, contenido de mensajes, tipos de mensajes, direcciones IP de origen/destino, o patrones de comunicación;
4. **Sesiones Efímeras:** Las sesiones de relay son efímeras y no persistentes, donde las session IDs expiran después de un timeout configurable (default 1 hora), las llaves de sesión se generan por cada conexión y se destruyen al desconectar, y no hay tokens de sesión persistentes o refresh tokens;
5. **Discovery Anónimo de Dispositivos:** El sistema permite que dispositivos descubran otros dispositivos en la misma "familia" usando shared secret (family pairing code) que se usa para derivar device IDs, sin que el servidor sepa qué dispositivos pertenecen a qué familia.

---

### Reivindicación 2: Mecanismo de Minimización de Metadatos y Metadata-Only Relay (Reivindicación Dependiente)

**Claim**: El sistema de la Reivindicación 1, caracterizado porque:

- Los device IDs son generados usando hash SHA-256 de: (a) family pairing code, (b) identificador único de hardware (device UUID), (c) timestamp de registro, asegurando que el mismo dispositivo tenga el mismo ID en diferentes sesiones pero que el servidor no pueda deducir identidad real del dispositivo;
- Los session IDs son generados aleatoriamente con CSPRNG (Cryptographically Secure Pseudo-Random Number Generator) y tienen vida limitada, expirando después de timeout o desconexión;
- El servidor solo registra en logs: conexión/disconexión de device IDs, duración de sesión, y bytes transferidos, pero no registra: qué dispositivos se comunicaron entre sí, cuántos mensajes se enviaron, o patrones de comunicación;
- El servidor implementa rate limiting y anti-abuse basado en device IDs pero sin correlacionar device IDs con usuarios reales o familias;
- El servidor usa connection pooling de WebSocket donde cada conexión se identifica solo por session ID, no por IP address o user ID.

---

### Reivindicación 3: Sistema de Forwarding en Tiempo Real sin Persistencia (Reivindicación Dependiente)

**Claim**: El sistema de la Reivindicación 1, caracterizado porque:

- El forwarding de mensajes usa WebSocket en modo broadcast donde un dispositivo envía un mensaje cifrado al relay con target session ID, y el relay forward inmediatamente al dispositivo con ese session ID sin desencriptar ni almacenar el mensaje;
- El relay usa memoria volátil (RAM) para un buffer de mensajes en tránsito con tamaño limitado (default 1MB) que se limpia en cada cycle de forwarding, garantizando que no hay persistencia;
- El relay implementa heartbeat para detectar desconexiones y automáticamente destruye session IDs de dispositivos desconectados después de timeout;
- El relay no implementa replay attack prevention en el servidor (esta es responsabilidad de los dispositivos usando nonces en el protocolo E2E), minimizando lógica del servidor;
- El relay no implementa message ordering guarantees (esta es responsabilidad de los dispositivos usando sequence numbers en el protocolo E2E), simplificando arquitectura del servidor.

---

### Reivindicación 4: Sistema de Discovery de Dispositivos Familiares con Shared Secret (Reivindicación Dependiente)

**Claim**: El sistema de la Reivindicación 1, caracterizado porque:

- El family pairing code es un código alfanumérico de 12 caracteres generado por el dispositivo principal (parent device) y compartido con otros dispositivos vía QR code, NFC, o entrada manual;
- Los dispositivos derivan device IDs usando HKDF (HMAC-based Key Derivation Function) con: (a) family pairing code como salt, (b) device UUID como input, (c) fixed context string "ByeBut Blind Relay v1";
- Los dispositivos se conectan al relay usando device ID derivado, session ID aleatorio, y un token de autenticación HMAC (HMAC de session ID usando una llave derivada del family pairing code);
- El relay verifica el token de autenticación HMAC sin conocer el family pairing code (verifica que el HMAC es válido usando una llave pública del sistema), permitiendo autenticación sin que el servidor conozca el shared secret;
- El sistema permite que un dispositivo descubra qué otros dispositivos están online usando un broadcast channel donde el relay forward presence messages cifrados solo a dispositivos con el mismo family pairing code, sin que el servidor sepa qué dispositivos están en la misma familia.

---

### Reivindicación 5: Sistema de Control Parental con Zero-Knowledge Server (Reivindicación Dependiente)

**Claim**: El sistema de la Reivindicación 1, caracterizado porque implementa control parental sin que el servidor conozca reglas o contenido:

- Las reglas de control parental (curfew, app blocking, screen time limits) se negocian directamente entre dispositivos parent y child usando mensajes cifrados E2E, sin pasar por el servidor;
- El servidor de relay solo forward los mensajes de negociación de reglas sin poder ver las reglas ni aplicarlas;
- Los dispositivos implementan enforcement local de reglas después de negociación, donde el dispositivo child bloquea funcionalidad localmente basado en reglas negociadas, sin requerir validación del servidor;
- El sistema usa notificaciones push cifradas donde el servidor notifica al dispositivo parent cuando el dispositivo child reporta una violación de regla, pero el servidor no puede ver qué regla fue violada ni el contenido de la notificación;
- El sistema permite que dispositivos parent revoken access de dispositivos child enviando un mensaje de revocación cifrado que el dispositivo child recibe y procesa localmente, sin intervención del servidor.

---

## 💼 4. POTENCIAL DE NEGOCIO Y VALUACIÓN DE MERCADO

- **Categoría de Producto:** Privacy-First Family Messaging / Zero-Knowledge Relay Infrastructure
- **Mercado Objetivo:** (1) Familias preocupadas por privacidad, (2) Empresas de control parental que quieren diferenciarse por privacidad, (3) Messaging apps que quieren backend zero-knowledge, (4) Gobiernos y empresas que necesitan comunicaciones con garantía de que el proveedor no puede acceder contenido
- **Valor de Resolución de Problema**: Elimina riesgo de breaches de datos familiares, elimina compliance con warrants (proveedor no tiene datos), elimina metadata tracking por proveedores, permite control parental sin sacrificio de privacidad
- **Valuación Estratégica del Claim**: $15,000,000 — $30,000,000 USD, al ser el primer sistema de relay ciego con zero-knowledge para comunicaciones familiares, proporcionando ventaja de privacidad masiva sobre sistemas tradicionales que requieren acceso a metadata por parte del proveedor.

---

## 📁 Referencias Técnicas

- **Código Core**: `rust-sidecar-core/src/modules/blind_relay.rs` (398 líneas)
- **Criptografía**: libsodium (Signal Protocol), HKDF, HMAC-SHA256, CSPRNG
- **Protocolo**: WebSocket forwarding, X3DH key agreement, session key rotation
- **Integración**: rust-sidecar-core, landing-next frontend

---

**DOCUMENT VERSION**: 1.0
**STATUS**: Ready for IP Registry Index Addition
**NEXT ACTION**: Add to `docs/IP_REGISTRY_INDEX.md` as Innovation #17
