# ByeBut App - Control Parental Nativo

Flutter app nativa para iOS + Android. App Store + Play Store.

## Setup

### Prerequisitos

- Flutter 3.13+
- Xcode 14+ (para iOS)
- Android Studio + SDK 34+ (para Android)

### Instalación

```bash
flutter pub get
flutter run
```

Para plataforma específica:

```bash
flutter run -d android   # Android emulator
flutter run -d ios       # iOS simulator
```

## Estructura

```
byebut_app/
├── lib/
│   ├── main.dart              # Entry point
│   ├── config/
│   │   └── app_theme.dart     # Material Design theme
│   ├── models/                # Data models
│   ├── services/
│   │   ├── api_service.dart   # Dio HTTP client
│   │   └── notification_service.dart # Firebase
│   ├── providers/
│   │   └── auth_provider.dart # State management (Provider)
│   ├── screens/
│   │   ├── auth/
│   │   │   ├── splash_screen.dart
│   │   │   ├── login_screen.dart
│   │   │   └── register_screen.dart
│   │   └── dashboard/
│   │       └── dashboard_screen.dart
│   └── utils/
├── android/               # Android config
├── ios/                   # iOS config
└── pubspec.yaml          # Dependencies
```

## Tech Stack

- **Framework:** Flutter 3.13+
- **State Management:** Provider
- **HTTP:** Dio + interceptors
- **Security:** flutter_secure_storage
- **Auth:** Supabase Flutter + JWT
- **Notifications:** Firebase Cloud Messaging
- **Design:** Material Design 3

## Desarrollo

### Primeros pasos

1. Leer docs/API_CONTRACT.md (endpoints)
2. Asegurarse que Backend corre en 3002
3. Conectar auth (login/register)

### Hot Reload

```bash
flutter run
# Presionar 'r' para reload
# Presionar 'R' para full restart
```

### Debugin

```bash
flutter run -v    # Verbose logs
flutter logs       # Ver logs
```

## Build

### Android

```bash
# APK release
flutter build apk --release

# App Bundle (Play Store)
flutter build appbundle --release

# Output: build/app/outputs/
```

### iOS

```bash
# Build para simulator
flutter build ios --debug

# Build release
flutter build ios --release
# Luego open en Xcode: open ios/Runner.xcworkspace

# O con fastlane:
cd ios
fastlane beta
```

## Deploy

### Play Store

1. Generar keystore:

   ```bash
   keytool -genkey -v -keystore ~/byebut-key.jks \
     -keyalg RSA -keysize 2048 -validity 10000 \
     -alias byebut-key
   ```

2. Configurar signing en `android/app/build.gradle`

3. Build + upload en Play Console

### App Store

1. Configurar certificados en Xcode
2. Build + upload via Testflight o App Store Connect
3. Review (24-48h)

## Status

- [x] Setup Flutter + Material Design
- [x] Auth pages (login/register skeleton)
- [x] API client (Dio)
- [x] State management (Provider)
- [x] Notifications (Firebase)
- [ ] Dashboard full
- [ ] Devices list
- [ ] Alerts

**Próxima tarea:** Conectar endpoints de auth al backend.

## Troubleshooting

### Gradle error en Android

```bash
cd android
./gradlew clean
flutter pub get
flutter run
```

### iOS build error

```bash
cd ios
pod deintegrate
pod install
cd ..
flutter run
```

### API connection error

Verificar que:

- Backend corre en 3002
- Para Android emulator: usar `10.0.2.2` (no localhost)
- Para iOS simulator: usar `localhost:3002`
- Firewall no bloquea puerto 3002
