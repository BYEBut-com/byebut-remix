# Deployment Guide — PWA + Flutter + Backend

**Última actualización:** 2026-09-02

---

## 1. BACKEND (Express + Railway)

### 1.1 Configuración actual (ya hecha)

- **Plataforma:** Railway
- **Port:** 3002
- **Environment:** .env.railway, .env.railway.production
- **Deploy:** Push a main → automático

### 1.2 Variables de entorno (Railway)

En Railway dashboard, configurar:

\\\
DATABASE_URL=postgresql://user:pass@host:5432/byebut
SUPABASE_ANON_KEY=your-key
SUPABASE_SERVICE_ROLE_KEY=your-key
DEVICE_JWT_SECRET=your-32-byte-hex-key
JWT_SECRET=your-32-byte-hex-key
REDIS_URL=redis://user:pass@host:6379
NODE_ENV=production
LOG_LEVEL=info
\\\

### 1.3 Deploy workflow

\\\ash
git push origin main

# Railway detecta cambios en server/ → build + deploy automático

# Health check: GET [http://api.byebut.com/health](http://api.byebut.com/health)

\\\

### 1.4 Verificación post-deploy

\\\ash

# Test healthcheck

curl [https://api.byebut.com/health](https://api.byebut.com/health)

# Test auth endpoint

curl -X POST [https://api.byebut.com/auth/login](https://api.byebut.com/auth/login) \\
-H "Content-Type: application/json" \\
-d '{"email":"test@test.com","password":"test123"}'

# Monitorear logs

railway logs -f
\\\

---

## 2. PWA (Next.js + Vercel)

### 2.1 Configuración Vercel (una vez)

\\\ash
npm install -g vercel
vercel login
cd byebut-pwa
vercel
\\\

Preguntas:

- **Project name:** byebut-pwa
- **Framework:** Next.js
- **Build command:** npm run build
- **Install command:** npm install

### 2.2 Conectar a GitHub

1. Push a repo: \[https://github.com/byebut/remix\](https://github.com/byebut/remix\)
2. Vercel dashboard → Import project → Seleccionar repo
3. Framework: Next.js
4. Root directory: \yebut-pwa\

### 2.3 Variables de entorno (Vercel)

Settings → Environment Variables:

\\\
NEXT_PUBLIC_API_URL=[https://api.byebut.com](https://api.byebut.com) (producción)
\=[http://localhost:3102](http://localhost:3102) (dev)
NEXT_PUBLIC_SUPABASE_URL=[https://xxx.supabase.co](https://xxx.supabase.co)
NEXT_PUBLIC_SUPABASE_ANON_KEY=xxx
\\\

### 2.4 Deploy workflow

\\\ash

# Desarrollo

npm run dev # localhost:3100

# Staging (optional)

vercel --prebuilt

# Producción

git push origin main # Vercel auto-deploy
\\\

### 2.5 Verificación post-deploy

\\\ash

# PWA live en: [https://byebut-pwa.vercel.app](https://byebut-pwa.vercel.app)

# O dominio custom: [https://pwa.byebut.com](https://pwa.byebut.com)

#

curl [https://byebut-pwa.vercel.app](https://byebut-pwa.vercel.app)

# Debe devolver HTML de landing

\\\

---

## 3. FLUTTER (iOS + Android)

### 3.1 Prerequisitos

\\\ash

# iOS (solo macOS)

flutter pub global activate fastlane
gem install fastlane -NV

# Android (todo sistema)

flutter doctor -v # Validar setup
\\\

### 3.2 Build APK (Android)

\\\ash
cd byebut_app

# Build release

flutter build apk --release

# Output: build/app/outputs/flutter-app.apk

# Testing local

adb install build/app/outputs/flutter-app.apk
\\\

### 3.3 Deploy Play Store (Android)

#### Paso 1: Crear cuenta Google Play Developer

- Cost: USD 25 (una vez)
- [https://play.google.com/console/](https://play.google.com/console/)

#### Paso 2: Crear app en Play Console

1. New app → byebut
2. App type: App
3. Category: Parental Control

#### Paso 3: Firmar APK

\\\ash

# Generar signing key (una sola vez)

keytool -genkey -v -keystore ~/byebut-key.jks -keyalg RSA \\
-keysize 2048 -validity 10000 -alias byebut-key

# Build signed APK

flutter build apk --release -v

# Ubicación: build/app/outputs/app-release.apk

\\\

#### Paso 4: Upload a Play Console

\\\ash

#

1. Sign in
2. Select app (byebut)
3. Release → Production
4. Upload app-release.apk
5. Review app details + privacy policy
6. Submit for review (48-72h)
   \\\

#### Paso 5: Release

\\\ash

#

# Play Console → Release to Production

# ~30 min después: visible en Play Store

\\\

---

## 4. Entornos (Dev, Staging, Prod)

| Ambiente    | PWA URL            | Flutter API            | Backend         |
| ----------- | ------------------ | ---------------------- | --------------- |
| **DEV**     | localhost:3100     | localhost:3102         | localhost:3102  |
| **STAGING** | staging.byebut.com | api-staging.byebut.com | Railway staging |
| **PROD**    | byebut.com         | api.byebut.com         | Railway prod    |

---

## 5. CI/CD GitHub Actions

### 5.1 PWA Deploy (.github/workflows/deploy-pwa.yml)

\\\yaml
name: Deploy PWA
on:
push:
branches: [main]
paths: - 'byebut-pwa/**'
jobs:
build-and-deploy:
runs-on: ubuntu-latest
steps: - uses: actions/checkout@v3 - name: Setup Node
uses: actions/setup-node@v3
with:
node-version: '18' - name: Install & Build
run: |
cd byebut-pwa
npm install
npm run lint
npm run type-check
npm run build - name: Deploy to Vercel
env:
VERCEL_TOKEN: secrets.VERCEL_TOKEN
run: vercel deploy --prod
\\\

### 5.2 Flutter Build (.github/workflows/build-flutter.yml)

\\\yaml
name: Build Flutter
on:
push:
branches: [main]
paths: - 'byebut_app/**'
jobs:
build-apk:
runs-on: ubuntu-latest
steps: - uses: actions/checkout@v3 - name: Setup Flutter
uses: subosito/flutter-action@v2
with:
flutter-version: '3.13.0' - name: Build APK
run: |
cd byebut_app
flutter pub get
flutter build apk --release - name: Upload APK
uses: actions/upload-artifact@v3
with:
name: app-release.apk
path: byebut_app/build/app/outputs/app-release.apk
\\\

---

## 6. Domains & SSL

Subdomios necesarios:

- **pwa.byebut.com** → Vercel (CNAME)
- **api.byebut.com** → Railway (CNAME)

SSL: Automático en ambos (Let's Encrypt)

---

## 7. Launch Checklist

### Backend

- [ ] Todos los endpoints funciona
- [ ] Auth JWT activo
- [ ] RLS policies en Supabase
- [ ] Rate limiting
- [ ] Backups

### PWA

- [ ] Login/Register funciona
- [ ] Dashboard conecta al backend
- [ ] Responsive (mobile/desktop)
- [ ] Lighthouse score > 90
- [ ] HTTPS

### Flutter

- [ ] Login/Register funciona
- [ ] Mismo flujo que PWA
- [ ] Push notifications
- [ ] Testflight beta > 10 usuarios
- [ ] App Store & Play Store listings
