# ByeBut Mobile App

Aplicación móvil para ByeBut - Sistema de Control Parental Inteligente

## 🚀 Características

0. ✅ **Autenticación Segura** - Supabase Auth con JWT
1. ✅ **Gestión de Dispositivos** - Ver, agregar, editar dispositivos
2. ✅ **Telemetría en Tiempo Real** - Uso, apps, sensores
3. ✅ **Sistema de Alertas** - Notificaciones push críticas
4. ✅ **Reportes Semanales** - Análisis de comportamiento
5. ✅ **Funcionalidad Offline** - Cache local + sync background
6. ✅ **PWA** - Instalable como app standalone

## 📱 Plataformas Soportadas

- **iOS**: 14.0+
- **Android**: 8.0+ (API 26+)

## 🛠️ Stack Tecnológico

- **Flutter 3.16+** - Framework principal
- **Riverpod** - State management
- **GoRouter** - Navigation
- **Supabase** - Backend + Auth
- **Firebase** - Push notifications + Analytics
- **Hive** - Storage local

## 📁 Estructura del Proyecto

```
lib/
├── main.dart                    # Entry point
├── app/                         # Configuración de app
├── features/                    # Features por módulo
│   ├── auth/                   # Autenticación
│   ├── devices/                # Gestión de devices
│   ├── telemetry/              # Telemetría
│   └── alerts/                 # Alertas
├── core/                       # Core functionality
│   ├── api/                    # API client
│   ├── models/                 # Data models
│   ├── utils/                  # Utilities
│   └── navigation/             # Navigation
├── widgets/                    # Widgets reusables
└── services/                   # Services
```

## 🔧 Configuración del Entorno

### Prerequisitos

1. Flutter SDK 3.16.0+
2. Android Studio / Xcode
3. CocoaPods (iOS)
4. Java JDK 11+ (Android)

### Variables de Entorno

Crear archivo `.env` en la raíz:

```
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_supabase_anon_key
API_BASE_URL=your_backend_api_url
```

### Firebase Setup

1. Crear proyecto en Firebase Console
2. Agregar apps iOS y Android
3. Descargar `GoogleService-Info.plist` y `google-services.json`
4. Colocar en `ios/Runner/` y `android/app/` respectivamente

## 🚀 Build y Deploy

### Desarrollo

```bash
flutter run -d <device_id>
```

### Build iOS

```bash
flutter build ios --release
```

### Build Android

```bash
flutter build apk --release
# o para app bundle:
flutter build appbundle --release
```

### Tests

```bash
# Unit tests
flutter test

# Integration tests
flutter test integration_test/

# Coverage
flutter test --coverage
```

## 📱 App Stores

### iOS (App Store)

- Certificados de desarrollo y distribución
- App Store Connect configurado
- TestFlight para beta testing

### Android (Play Store)

- Keystore release configurado
- Google Play Console setup
- Internal testing track

## 🤝 Contribución

1. Fork el repositorio
2. Crear feature branch
3. Commit cambios
4. Push al branch
5. Crear Pull Request

## 📄 Licencia

MIT License - ver LICENSE.md
