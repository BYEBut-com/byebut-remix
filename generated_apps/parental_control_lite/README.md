# Parental Control Lite

App móvil simplificada de control parental con content filtering, screen time management y geofencing.

## Características

- **Content Filtering**: Bloqueo de contenido inapropiado
- **Screen Time Management**: Control de tiempo de uso de apps
- **Geofencing**: Alertas cuando el niño sale de zonas seguras
- **Zero-Knowledge Encryption**: Comunicación encriptada end-to-end (Crypto Envelope)
- **P2P Mesh**: Sync offline entre dispositivos (Swarm Mesh)
- **Offline-first**: Funciona sin conexión con CRDT sync
- **Privacy-first**: Los datos se encriptan localmente

## Tech Stack

- **Android**: Kotlin + Native Rust (JNI)
- **iOS**: Swift + Native Rust (Swift Package)
- **Core Modules**: Rust (crypto_envelope, swarm_mesh)
- **Pagos**: Mercado Pago ($4.99/mo suscripción)

## Pricing

- **Free**: 7 días de prueba
- **Premium**: $4.99/mo (suscripción mensual)

## Estructura del Proyecto

```
parental_control_lite/
├── android/                    # Android app (Kotlin)
│   ├── app/
│   │   ├── src/main/
│   │   │   ├── java/com/byebut/parental/
│   │   │   │   ├── MainActivity.kt
│   │   │   │   ├── ContentFilter.kt
│   │   │   │   ├── ScreenTimeManager.kt
│   │   │   │   ├── GeofenceManager.kt
│   │   │   │   └── MercadoPagoManager.kt
│   │   │   ├── jniLibs/        # Rust native libraries
│   │   │   └── AndroidManifest.xml
│   │   └── build.gradle
│   └── build.gradle
├── ios/                        # iOS app (Swift)
│   ├── ParentalControl/
│   │   ├── AppDelegate.swift
│   │   ├── ContentView.swift
│   │   ├── ContentFilter.swift
│   │   ├── ScreenTimeManager.swift
│   │   ├── GeofenceManager.swift
│   │   └── MercadoPagoManager.swift
│   └── ParentalControl.xcodeproj
├── shared/                     # Shared Rust modules
│   ├── src/
│   │   ├── crypto_envelope.rs
│   │   ├── swarm_mesh.rs
│   │   └── lib.rs
│   └── Cargo.toml
└── README.md
```

## Instalación

### Prerrequisitos

- **Android**: Android Studio, Android SDK 21+
- **iOS**: Xcode 14+, iOS 13+
- **Rust**: 1.70+ (para compilar módulos nativos)

### Android

```bash
cd android
./gradlew assembleDebug
# Instalar en dispositivo/emulador
./gradlew installDebug
```

### iOS

```bash
cd ios/ParentalControl
xcodebuild -scheme ParentalControl -configuration Debug
# O abrir en Xcode y run desde ahí
```

## Build de Módulos Rust

Los módulos compartidos (crypto_envelope, swarm_mesh) se compilan como librerías nativas:

### Android (JNI)

```bash
cd shared
cargo build --target aarch64-linux-android --release
# Copiar .so a android/app/src/main/jniLibs/arm64-v8a/
```

### iOS (Swift Package)

```bash
cd shared
cargo build --target aarch64-apple-ios --release
# El .a se usa como Swift Package
```

## Características Principales

### 1. Content Filtering

Filtrado de contenido basado en listas de categorías:

- Adult content
- Violence
- Gambling
- Drugs
- Custom lists

```kotlin
// Android
val filter = ContentFilter(context)
filter.addCategory(ContentCategory.ADULT)
filter.addCategory(ContentCategory.VIOLENCE)
filter.enable()
```

```swift
// iOS
let filter = ContentFilter()
filter.addCategory(.adult)
filter.addCategory(.violence)
filter.enable()
```

### 2. Screen Time Management

Control de tiempo de uso por app:

- Límites diarios por app
- Bloqueo automático al alcanzar límite
- Reportes de uso

```kotlin
// Android
val screenTime = ScreenTimeManager(context)
screenTime.setDailyLimit("com.instagram.android", 2.hours)
screenTime.setDailyLimit("com.tiktok.android", 1.hour)
screenTime.enable()
```

```swift
// iOS
let screenTime = ScreenTimeManager()
screenTime.setDailyLimit(for: "com.instagram.android", hours: 2)
screenTime.setDailyLimit(for: "com.tiktok.android", hours: 1)
screenTime.enable()
```

### 3. Geofencing

Alertas cuando el niño sale de zonas seguras:

- Configurar zonas (casa, escuela, etc.)
- Alertas push al salir/entrar
- Historial de ubicaciones

```kotlin
// Android
val geofence = GeofenceManager(context)
geofence.addZone("Home", latitude, longitude, radius)
geofence.addZone("School", latitude, longitude, radius)
geofence.enable()
```

```swift
// iOS
let geofence = GeofenceManager()
geofence.addZone(name: "Home", lat: latitude, lon: longitude, radius: radius)
geofence.addZone(name: "School", lat: latitude, lon: longitude, radius: radius)
geofence.enable()
```

### 4. Zero-Knowledge Encryption

Comunicación encriptada entre dispositivo del niño y de los padres:

- Crypto Envelope para encriptación
- Ed25519 para firmas
- SHA-256 para integridad

```rust
// Rust (módulo compartido)
use crypto_envelope::{BlindCryptoRelayEngine, ZeroKnowledgeEnvelope};

let engine = BlindCryptoRelayEngine::new();
let envelope = ZeroKnowledgeEnvelope {
    protocol_version: 1,
    envelope_id: uuid,
    sender_device_id: "child_device".to_string(),
    recipient_device_id: "parent_device".to_string(),
    timestamp: Utc::now(),
    nonce: nonce,
    encrypted_payload: encrypted_data,
    payload_sha256: hash,
    sender_signature: signature,
};

let result = engine.verify_envelope(&envelope, Some(&public_key));
```

### 5. P2P Mesh Sync

Sync offline entre dispositivos usando Swarm Mesh:

- CRDT para resolver conflictos
- Sync cuando hay conexión
- Priority-based sync

```rust
// Rust (módulo compartido)
use swarm_mesh::{SwarmMeshManager, SwarmNodeRole};

let mesh = SwarmMeshManager::new(
    "device-child",
    SwarmNodeRole::EdgeEvaluator,
    "127.0.0.1:8080"
);

mesh.register_peer(
    "device-parent",
    &parent_pubkey,
    SwarmNodeRole::MasterSentinel,
    "parent-endpoint"
)?;
```

## Integración Mercado Pago

### 1. Suscripción

El app expone un endpoint para crear suscripción:

```kotlin
// Android
val mercadoPago = MercadoPagoManager(context)
mercadoPago.createSubscription(
    email = "parent@example.com",
    plan = "premium"
) { preference ->
    // Abrir checkout
    val checkoutUrl = preference.initPoint
    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(checkoutUrl)))
}
```

```swift
// iOS
let mercadoPago = MercadoPagoManager()
mercadoPago.createSubscription(email: "parent@example.com", plan: "premium") { preference in
    // Abrir checkout
    if let url = URL(string: preference.initPoint) {
        UIApplication.shared.open(url)
    }
}
```

### 2. Webhook

Configurar webhook en Mercado Pago apuntando a tu backend:

```
https://tu-backend.com/api/payments/webhook
```

El backend procesa:

- `payment.created`: Crear suscripción
- `payment.updated`: Actualizar estado
- `payment.approved`: Activar premium features

### 3. Estados de suscripción

- `trial`: 7 días de prueba
- `active`: Suscripción activa
- `past_due`: Pago pendiente
- `canceled`: Suscripción cancelada

## CRDT Sync

El app usa CRDTs (Conflict-free Replicated Data Types) para sync offline:

### Tipos de CRDT

- **G-Counter**: Para contadores (screen time)
- **LWW-Register**: Para último write gana (configuraciones)
- **OR-Set**: Para sets de datos (geofences, filters)

### Sync flow

1. App hace cambios localmente (CRDT)
2. Cuando hay conexión, sync con mesh
3. Merge de CRDTs (sin conflictos)
4. Actualizar UI con datos mergeados

## Permisos Requeridos

### Android

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />
<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
<uses-permission android:name="android.permission.USE_EXACT_ALARM" />
<uses-permission android:name="android.permission.PACKAGE_USAGE_STATS" />
```

### iOS

```swift
Info.plist:
- NSLocationAlwaysAndWhenInUseUsageDescription
- NSLocationWhenInUseUsageDescription
- NSFaceIDUsageDescription (para desbloquear settings)
```

## Deployment

### Android (Google Play Store)

1. Crear cuenta de desarrollador ($25 one-time)
2. Firmar app con keystore
3. Subir a Google Play Console
4. Configurar pricing ($4.99/mo)
5. Integrar Google Play Billing (opcional, alternativa a Mercado Pago)

### iOS (App Store)

1. Crear cuenta de desarrollador ($99/year)
2. Firmar app con certificado Apple
3. Subir a App Store Connect
4. Configurar pricing ($4.99/mo)
5. Integrar StoreKit (opcional, alternativa a Mercado Pago)

## Testing

### Android

```bash
./gradlew test
./gradlew connectedAndroidTest
```

### iOS

```bash
xcodebuild test -scheme ParentalControl -destination 'platform=iOS Simulator,name=iPhone 14'
```

## Roadmap

- [ ] AI-based content filtering (ML models)
- [ ] Social media integration (Instagram, TikTok, WhatsApp)
- [ ] Panic button (alerta de emergencia)
- [ ] Web dashboard para padres
- [ ] Multi-child support
- [ ] Location history heatmap

## Privacidad

- **Zero-Knowledge**: El sidecar no puede desencriptar payloads
- **Local-first**: Datos guardados localmente primero
- **E2E Encryption**: Comunicación encriptada entre dispositivos
- **No tracking**: Sin analytics de terceros
- **Open source crypto**: Ed25519, SHA-256 (auditable)

## Licencia

Copyright © 2026 ByeBut. Todos los derechos reservados.

## Soporte

Email: support@byebut.com
Issues: https://github.com/byebut/parental-control-lite/issues
