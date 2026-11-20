# ZKP Relay Auth — Autenticación Zero-Knowledge para Blind Relay

## 1. Visión General (Pilar 2 — Proyecto Anti-Burns)

El módulo `ZkpRelayAuth` conecta la capacidad de verificación ZKP (`rust-sidecar-core::api::zkp`) con el servicio de `Blind Relay`. Su objetivo es impedir que un observador de red o un atacante interno pueda rastrear identidades de dispositivos o correlacionar sesiones, desacoplando la autenticación de la revelación de credenciales.

## 2. Flujo de Autenticación

1. El cliente genera una prueba de conocimiento cero `ZkpProof` en su dispositivo local demostrando que posee la clave de acceso autorizada, sin exponer dicha clave.
2. El cliente envía la prueba al endpoint `POST /api/v1/zkp/relay-auth`.
3. El `ZkpGate` valida matemáticamente la prueba. Si es válida, emite un token de sesión opaco (`relay_token` UUID v4) con tiempo de vida efímero configurable vía `BYEBUT_ZKP_RELAY_TTL` (default: 300 segundos).
4. El cliente utiliza este `relay_token` para inicializar el túnel WebSocket de retransmisión en el Blind Relay, garantizando anonimato criptográfico de extremo a extremo.

## 3. Endpoints Disponibles

- `POST /api/v1/zkp/relay-auth` — Autentica la prueba ZKP y emite un `relay_token`.
- `GET /api/v1/zkp/relay-auth/health` — Verificación de salud y versión del módulo.
