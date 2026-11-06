# Deployment Guide - Mercado Pago Integration

Guía completa para desplegar las 3 aplicaciones de ByeBut con integración de Mercado Pago en Uruguay.

## Índice

1. [Configuración Mercado Pago](#configuración-mercado-pago)
2. [App 1: Landing Generator SaaS](#app-1-landing-generator-saas)
3. [App 2: Code Clone Army CLI](#app-2-code-clone-army-cli)
4. [App 3: Parental Control Lite](#app-3-parental-control-lite)
5. [Testing de Pagos](#testing-de-pagos)
6. [Troubleshooting](#troubleshooting)

---

## Configuración Mercado Pago

### 1. Crear Cuenta de Desarrollador

1. Ir a [https://www.mercadopago.com.uy/developers](https://www.mercadopago.com.uy/developers)
2. Crear cuenta o login con cuenta existente
3. Completar verificación de identidad (requerido para producción)

### 2. Crear Aplicación

1. Dashboard → "Mis aplicaciones" → "Crear nueva aplicación"
2. Nombre: `ByeBut Apps`
3. Descripción: "SaaS y apps de ByeBut"
4. URL de producción: `https://byebut.com`
5. URL de callback: `https://byebut.com/api/mercado-pago/webhook`

### 3. Obtener Credenciales

Una vez creada la aplicación, copia:

- **ACCESS_TOKEN**: Token de acceso (secreto, nunca exponer en frontend)
- **PUBLIC_KEY**: Key pública (segura para usar en frontend)
- **WEBHOOK_SECRET**: Secreto para verificar firmas de webhooks

### 4. Configurar Webhook

1. En la aplicación, ir a "Webhooks"
2. Agregar URL: `https://tu-dominio.com/api/mercado-pago/webhook`
3. Seleccionar eventos:
   - `payment.created`
   - `payment.updated`
   - `payment.approved`
   - `payment.rejected`

### 5. Modo Sandbox vs Producción

- **Sandbox**: Para testing sin dinero real
- **Producción**: Para pagos reales

Cambiar entre modos en la configuración de la aplicación.

---

## App 1: Landing Generator SaaS

### Pricing

- **Free**: 3 landings gratis
- **Pro**: $29 UY/mo (suscripción mensual)

### Deploy Frontend (Vercel)

#### 1. Preparar repo

```bash
cd generated_apps/landing_generator/frontend
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/tu-usuario/landing-generator.git
git push -u origin main
```

#### 2. Conectar a Vercel

1. Ir a [https://vercel.com](https://vercel.com)
2. "Add New Project" → Import from GitHub
3. Seleccionar repo `landing-generator`
4. Configurar:
   - Framework Preset: Next.js
   - Root Directory: `frontend`
   - Environment Variables:
     ```
     NEXT_PUBLIC_BACKEND_URL=https://tu-backend.com
     ```
5. Deploy

#### 3. Configurar dominio (opcional)

1. En Vercel, Settings → Domains
2. Agregar dominio: `landing-generator.byebut.com`
3. Configurar DNS (CNAME apuntando a `cname.vercel-dns.com`)

### Deploy Backend (Railway)

#### 1. Preparar repo

```bash
cd generated_apps/landing_generator/backend
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/tu-usuario/landing-generator-backend.git
git push -u origin main
```

#### 2. Conectar a Railway

1. Ir a [https://railway.app](https://railway.app)
2. "New Project" → Deploy from GitHub
3. Seleccionar repo `landing-generator-backend`
4. Configurar variables de entorno:
   ```
   MERCADOPAGO_ACCESS_TOKEN=tu_access_token
   MERCADOPAGO_PUBLIC_KEY=tu_public_key
   MERCADOPAGO_WEBHOOK_SECRET=tu_webhook_secret
   ```
5. Deploy

#### 3. Obtener URL de backend

Railway generará una URL como:

```
https://landing-generator-backend.up.railway.app
```

Actualiza `NEXT_PUBLIC_BACKEND_URL` en Vercel con esta URL.

### Configurar Mercado Pago para Landing Generator

#### 1. Crear preferencia de suscripción

El backend expone `/api/subscription/create`:

```bash
curl -X POST https://tu-backend.com/api/subscription/create \
  -H "Content-Type: application/json" \
  -d '{
    "email": "usuario@example.com",
    "plan": "pro"
  }'
```

#### 2. Configurar webhook

En Mercado Pago Developers:

- Webhook URL: `https://landing-generator.byebut.com/api/mercado-pago/webhook`
- Este endpoint reenvía al backend en `/api/payments/webhook`

#### 3. Testing en Sandbox

1. Usa el `sandbox_init_point` de la preferencia
2. Paga con tarjeta de prueba de Mercado Pago
3. Verifica que el webhook reciba la notificación

---

## App 2: Code Clone Army CLI

### Pricing

- **Lifetime License**: $49 USD (pago único)

### Deploy Binaries

#### 1. Build para todas las plataformas

```bash
cd generated_apps/code_clone_army

# Windows
cargo build --release --target x86_64-pc-windows-msvc

# Mac (Intel)
cargo build --release --target x86_64-apple-darwin

# Mac (Apple Silicon)
cargo build --release --target aarch64-apple-darwin

# Linux
cargo build --release --target x86_64-unknown-linux-gnu
```

#### 2. Crear GitHub Release

1. Ir a repo en GitHub
2. "Releases" → "Create new release"
3. Tag: `v1.0.0`
4. Upload binaries:
   - `cca-x86_64-pc-windows-msvc.exe`
   - `cca-x86_64-apple-darwin`
   - `cca-aarch64-apple-darwin`
   - `cca-x86_64-unknown-linux-gnu`

#### 3. Crear instaladores (opcional)

**Windows (NSIS)**:

```bash
makensis installer.nsi
```

**Mac (create-dmg)**:

```bash
create-dmg --volname "Code Clone Army" cca-1.0.0.dmg cca.app
```

**Linux (deb)**:

```bash
cargo deb
```

### Backend de Licencias (Opcional)

Para producción, necesitas un backend para:

- Validar licencias
- Crear preferencias de pago
- Procesar webhooks

#### Deploy en Railway

1. Crear repo simple de backend (Node.js o Rust)
2. Exponer endpoints:
   - `POST /api/license/validate`
   - `POST /api/checkout/create`
   - `POST /api/payments/webhook`
3. Deploy en Railway con variables de Mercado Pago

#### Integrar con CLI

Actualizar `LicenseManager` en `src/main.rs` para llamar al backend:

```rust
async fn validate_license_backend(key: &str) -> Result<bool> {
    let client = reqwest::Client::new();
    let response = client
        .post("https://tu-backend.com/api/license/validate")
        .json(&serde_json::json!({ "key": key }))
        .send()
        .await?;

    let data: serde_json::Value = response.json().await?;
    Ok(data["valid"].as_bool().unwrap_or(false))
}
```

### Configurar Mercado Pago para Code Clone Army

#### 1. Crear preferencia de pago único

```bash
curl -X POST https://api.mercadopago.com/checkout/preferences \
  -H "Authorization: Bearer MERCADOPAGO_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "items": [{
      "title": "Code Clone Army - Lifetime License",
      "quantity": 1,
      "currency_id": "USD",
      "unit_price": 49.00
    }],
    "back_urls": {
      "success": "https://byebut.com/code-clone-army/success",
      "failure": "https://byebut.com/code-clone-army/failure",
      "pending": "https://byebut.com/code-clone-army/pending"
    },
    "auto_return": "approved"
  }'
```

#### 2. Generar license key

Cuando el pago se aprueba (webhook), generar una license key:

```rust
fn generate_license_key(email: &str) -> String {
    let mut hasher = sha2::Sha256::new();
    hasher.update(email.as_bytes());
    hasher.update(Utc::now().timestamp().to_be_bytes());
    hex::encode(hasher.finalize())[..32].to_string()
}
```

#### 3. Enviar license key por email

Usar SendGrid o similar para enviar la key al usuario.

---

## App 3: Parental Control Lite

### Pricing

- **Free**: 7 días de prueba
- **Premium**: $4.99 UY/mo (suscripción mensual)

### Deploy Android (Google Play Store)

#### 1. Preparar proyecto

```bash
cd generated_apps/parental_control_lite/android

# Build debug
./gradlew assembleDebug

# Build release (requiere keystore)
./gradlew assembleRelease
```

#### 2. Crear keystore (solo primera vez)

```bash
keytool -genkey -v -keystore parental-control.keystore \
  -alias parental-control-key \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

#### 3. Configurar signing en `app/build.gradle`

```gradle
android {
    signingConfigs {
        release {
            storeFile file("parental-control.keystore")
            storePassword "tu_password"
            keyAlias "parental-control-key"
            keyPassword "tu_password"
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled true
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }
}
```

#### 4. Subir a Google Play Console

1. Crear cuenta de desarrollador ($25 one-time)
2. Crear nueva app
3. Subir APK/AAB (`app/build/outputs/bundle/release/app-release.aab`)
4. Completar store listing:
   - Nombre: "Parental Control Lite"
   - Descripción: "Control parental con content filtering y geofencing"
   - Screenshots (mínimo 2)
   - Icono (512x512)
5. Configurar pricing:
   - Modelo: Subscription
   - Precio: $4.99 UY/mo
   - Trial: 7 días gratis
6. Integrar Google Play Billing (opcional, alternativa a Mercado Pago)

#### 5. Integrar Mercado Pago en Android

```kotlin
// MercadoPagoManager.kt
class MercadoPagoManager(private val context: Context) {
    private val accessToken = "MERCADOPAGO_ACCESS_TOKEN"
    private val publicKey = "MERCADOPAGO_PUBLIC_KEY"

    fun createSubscription(
        email: String,
        plan: String,
        callback: (Preference) -> Unit
    ) {
        val preference = Preference().apply {
            items = listOf(
                Item().apply {
                    title = "Parental Control Lite - Premium"
                    quantity = 1
                    currencyId = "UYU"
                    unitPrice = 499.00
                }
            )
            payer = Payer().apply {
                email = email
            }
        }

        // Llamar a API de Mercado Pago
        MercadoPagoSDK.createPreference(accessToken, preference) { result ->
            callback(result)
        }
    }

    fun openCheckout(context: Context, preferenceId: String) {
        val checkoutUrl = "https://mercadopago.com.uy/checkout?preference_id=$preferenceId"
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(checkoutUrl))
        context.startActivity(intent)
    }
}
```

### Deploy iOS (App Store)

#### 1. Preparar proyecto

```bash
cd generated_apps/parental_control_lite/ios/ParentalControl

# Abrir en Xcode
open ParentalControl.xcodeproj
```

#### 2. Configurar signing en Xcode

1. Project → Signing & Capabilities
2. Team: seleccionar tu equipo de desarrollador
3. Bundle Identifier: `com.byebut.parental-control-lite`
4. Signing Certificate: Automatic

#### 3. Build y Archive

1. Product → Archive
2. Distribute App → App Store Connect
3. Subir a App Store Connect

#### 4. Configurar en App Store Connect

1. Crear nueva app
2. Completar información:
   - Nombre: "Parental Control Lite"
   - SKU: `PARENTAL-CONTROL-LITE-001`
   - Bundle ID: `com.byebut.parental-control-lite`
3. Pricing:
   - Modelo: Subscription
   - Precio: $4.99 USD/mo (equivalente en UYU)
   - Trial: 7 días gratis
4. Subir screenshots
5. Submit for review

#### 5. Integrar Mercado Pago en iOS

```swift
// MercadoPagoManager.swift
import Foundation

class MercadoPagoManager {
    private let accessToken = "MERCADOPAGO_ACCESS_TOKEN"
    private let publicKey = "MERCADOPAGO_PUBLIC_KEY"

    func createSubscription(email: String, plan: String, completion: @escaping (Preference) -> Void) {
        let preference = Preference()
        preference.items = [
            Item(
                title: "Parental Control Lite - Premium",
                quantity: 1,
                currencyId: "UYU",
                unitPrice: 499.00
            )
        ]
        preference.payer = Payer(email: email)

        // Llamar a API de Mercado Pago
        MercadoPagoSDK.createPreference(accessToken: accessToken, preference: preference) { result in
            completion(result)
        }
    }

    func openCheckout(preferenceId: String) {
        let checkoutUrl = "https://mercadopago.com.uy/checkout?preference_id=\(preferenceId)"
        if let url = URL(string: checkoutUrl) {
            UIApplication.shared.open(url)
        }
    }
}
```

### Backend de Suscripciones (Compartido)

Parental Control Lite necesita un backend para:

- Validar suscripciones
- Procesar webhooks
- Gestionar geofences y filters (sync)

#### Deploy en Railway

1. Crear backend (Rust o Node.js)
2. Exponer endpoints:
   - `POST /api/subscription/create`
   - `POST /api/subscription/validate`
   - `POST /api/payments/webhook`
   - `POST /api/geofence/sync`
   - `POST /api/filter/sync`
3. Deploy en Railway con variables de Mercado Pago

---

## Testing de Pagos

### Mercado Pago Sandbox

#### Tarjetas de prueba

| Número              | Expiración | CVC | Resultado |
| ------------------- | ---------- | --- | --------- |
| 5031 7557 3453 0604 | 11/25      | 123 | Aprobado  |
| 5375 4142 9381 0159 | 11/25      | 123 | Rechazado |
| 4465 0552 8552 6231 | 11/25      | 123 | Pendiente |

#### Flow de testing

1. Crear preferencia en modo sandbox
2. Usar `sandbox_init_point` para checkout
3. Pagar con tarjeta de prueba
4. Verificar webhook recibe notificación
5. Verificar estado de suscripción en backend

### Testing de Webhooks

#### Simular webhook

```bash
curl -X POST https://tu-backend.com/api/payments/webhook \
  -H "Content-Type: application/json" \
  -H "X-Signature: test_signature" \
  -H "X-Timestamp: $(date +%s)" \
  -d '{
    "id": "test-event-123",
    "topic": "payment",
    "resource": "https://api.mercadopago.com/v1/payments/123456789",
    "action": "payment.created",
    "data": {
      "id": "123456789"
    }
  }'
```

#### Verificar logs

```bash
# Railway
railway logs

# Vercel
vercel logs
```

---

## Troubleshooting

### Webhook no recibe notificaciones

1. Verificar URL de webhook en Mercado Pago
2. Verificar que el endpoint sea HTTPS (requerido en producción)
3. Verificar logs del backend
4. Test con curl manual

### Pago aprobado pero suscripción no activa

1. Verificar que el webhook procese `payment.approved`
2. Verificar lógica de activación en backend
3. Verificar que se actualice la base de datos
4. Verificar que el frontend refresque el estado

### Error de firma en webhook

1. Verificar `WEBHOOK_SECRET` configurado correctamente
2. Verificar que se compute el hash correctamente
3. Verificar timestamp (anti-replay protection)

### Mercado Pago Access Token inválido

1. Regenerar token en Mercado Pago Developers
2. Verificar que el token sea de producción (no sandbox)
3. Verificar que el token tenga los permisos necesarios

### Usuario no puede pagar

1. Verificar que la preferencia sea válida
2. Verificar que el `init_point` sea correcto
3. Verificar que el usuario tenga métodos de pago disponibles
4. Verificar logs de Mercado Pago

---

## Seguridad

### Best Practices

1. **Nunca exponer ACCESS_TOKEN en frontend**
   - Usar solo PUBLIC_KEY en frontend
   - ACCESS_TOKEN solo en backend

2. **Verificar firmas de webhooks**
   - Usar `WEBHOOK_SECRET` para verificar
   - Verificar timestamp (anti-replay)

3. **HTTPS obligatorio en producción**
   - Vercel y Railway incluyen SSL gratis
   - Configurar dominios propios con certificados

4. **Rate limiting**
   - Limitar creaciones de preferencias
   - Limitar intentos de pago fallidos

5. **Validar email**
   - Verificar formato de email
   - Enviar email de confirmación

---

## Monitoreo

### Métricas a trackear

- Conversion rate (visitas → pagos)
- Churn rate (cancelaciones)
- MRR (Monthly Recurring Revenue)
- ARPU (Average Revenue Per User)
- Webhook success rate
- Payment failure rate

### Herramientas

- **Vercel Analytics**: Para frontend
- **Railway Metrics**: Para backend
- **Mercado Pago Dashboard**: Para pagos
- **Google Analytics**: Para tráfico

---

## Soporte

### Mercado Pago

- Documentación: [https://www.mercadopago.com.uy/developers](https://www.mercadopago.com.uy/developers)
- Soporte: developers@mercadopago.com

### ByeBut

- Email: support@byebut.com
- Issues: https://github.com/byebut/issues
- Docs: https://docs.byebut.com

---

## Licencia

Copyright © 2026 ByeBut. Todos los derechos reservados.
