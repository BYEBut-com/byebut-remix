# PWA + Flutter Scaffolds Setup Guide

**Última actualización:** 2026-09-02

---

## A. Setup PWA (Next.js 14)

### 1. Crear proyecto
\\\ash
npx create-next-app@latest byebut-pwa \
  --typescript \
  --tailwind \
  --app \
  --eslint \
  --no-git
cd byebut-pwa
\\\

### 2. Instalar dependencias
\\\ash
npm install axios zustand @supabase/ssr next-auth
npm install --save-dev @types/node @types/react
\\\

### 3. Estructura de carpetas
\\\
byebut-pwa/
├── app/
│   ├── layout.tsx              ← Root layout
│   ├── page.tsx                ← Home/Landing
│   ├── (auth)/
│   │   ├── layout.tsx
│   │   ├── login/page.tsx
│   │   └── register/page.tsx
│   ├── (dashboard)/
│   │   ├── layout.tsx          ← Sidebar, nav
│   │   ├── page.tsx            ← Dashboard principal
│   │   ├── devices/page.tsx    ← Listado de devices
│   │   ├── alerts/page.tsx     ← Alertas
│   │   ├── children/page.tsx   ← Hijos/perfiles
│   │   └── settings/page.tsx   ← Configuración
│   └── api/
│       ├── auth/[...nextauth]/route.ts
│       └── webhooks/heartbeat/route.ts  (optional: recibir heartbeat)
├── lib/
│   ├── api/
│   │   ├── client.ts           ← Axios instance
│   │   ├── auth.ts             ← POST /auth/*
│   │   ├── devices.ts          ← GET/POST /devices
│   │   ├── dashboard.ts        ← GET /dashboard/*
│   │   └── children.ts         ← GET/POST /children/*
│   ├── hooks/
│   │   ├── useAuth.ts
│   │   ├── useDevices.ts
│   │   └── useAlerts.ts
│   ├── stores/
│   │   ├── authStore.ts        ← Zustand store
│   │   └── deviceStore.ts
│   ├── types/
│   │   ├── auth.ts
│   │   ├── device.ts
│   │   └── alert.ts
│   └── utils/
│       ├── storage.ts
│       └── validators.ts
├── components/
│   ├── Header.tsx
│   ├── Sidebar.tsx
│   ├── DeviceCard.tsx
│   ├── AlertItem.tsx
│   └── ChildProfile.tsx
├── public/
├── .env.local                  ← gitignored
├── .env.example
├── package.json
├── tsconfig.json
├── next.config.js
└── tailwind.config.ts
\\\

### 4. Archivos clave

**lib/api/client.ts:**
\\\	ypescript
import axios from 'axios';

const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor: agregar JWT a requests
apiClient.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined' 
    ? localStorage.getItem('user_jwt')
    : null;
  
  if (token) {
    config.headers.Authorization = \Bearer \\;
  }
  return config;
});

// Interceptor: manejar 401 (token expirado)
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Redirigir a login
      localStorage.removeItem('user_jwt');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default apiClient;
\\\

**lib/stores/authStore.ts:**
\\\	ypescript
import { create } from 'zustand';

interface AuthState {
  user_id: string | null;
  email: string | null;
  jwt_token: string | null;
  setAuth: (user: { user_id: string; email: string; jwt_token: string }) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user_id: null,
  email: null,
  jwt_token: null,
  setAuth: (user) => {
    localStorage.setItem('user_jwt', user.jwt_token);
    set(user);
  },
  logout: () => {
    localStorage.removeItem('user_jwt');
    set({ user_id: null, email: null, jwt_token: null });
  },
}));
\\\

**app/(dashboard)/page.tsx (skeleton):**
\\\	ypescript
'use client';

import { useEffect, useState } from 'react';
import apiClient from '@/lib/api/client';

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSummary = async () => {
      try {
        const response = await apiClient.get('/dashboard/summary');
        setSummary(response.data);
      } catch (error) {
        console.error('Error fetching dashboard:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchSummary();
  }, []);

  if (loading) return <div>Loading...</div>;

  return (
    <div className="p-6">
      <h1 className="text-3xl font-bold mb-6">Dashboard</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded shadow">
          <p className="text-gray-600">Dispositivos en línea</p>
          <p className="text-2xl font-bold">{summary?.devices_online || 0}</p>
        </div>
        <div className="bg-white p-4 rounded shadow">
          <p className="text-gray-600">Alertas pendientes</p>
          <p className="text-2xl font-bold">{summary?.alerts_pending || 0}</p>
        </div>
        <div className="bg-white p-4 rounded shadow">
          <p className="text-gray-600">Hijos</p>
          <p className="text-2xl font-bold">{summary?.children_count || 0}</p>
        </div>
      </div>
    </div>
  );
}
\\\

### 5. .env.example
\\\
NEXT_PUBLIC_API_URL=http://localhost:3002
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=xxx
\\\

---

## B. Setup Flutter (iOS + Android)

### 1. Crear proyecto
\\\ash
flutter create byebut_app
cd byebut_app
\\\

### 2. Agregar dependencias
\\\ash
flutter pub add dio
flutter pub add flutter_secure_storage
flutter pub add provider
flutter pub add supabase_flutter
flutter pub add firebase_messaging
flutter pub add uuid
flutter pub add intl
\\\

### 3. Estructura de carpetas
\\\
byebut_app/
├── lib/
│   ├── main.dart
│   ├── config/
│   │   ├── api_config.dart
│   │   ├── app_theme.dart
│   │   └── app_routes.dart
│   ├── models/
│   │   ├── user_model.dart
│   │   ├── device_model.dart
│   │   ├── alert_model.dart
│   │   └── child_model.dart
│   ├── services/
│   │   ├── api_service.dart
│   │   ├── auth_service.dart
│   │   ├── device_service.dart
│   │   ├── storage_service.dart
│   │   └── notification_service.dart
│   ├── providers/
│   │   ├── auth_provider.dart
│   │   ├── device_provider.dart
│   │   ├── alert_provider.dart
│   │   └── child_provider.dart
│   ├── screens/
│   │   ├── auth/
│   │   │   ├── login_screen.dart
│   │   │   ├── register_screen.dart
│   │   │   └── splash_screen.dart
│   │   ├── dashboard/
│   │   │   ├── dashboard_screen.dart
│   │   │   ├── devices_screen.dart
│   │   │   ├── alerts_screen.dart
│   │   │   ├── children_screen.dart
│   │   │   └── settings_screen.dart
│   │   └── widgets/
│   │       ├── device_card.dart
│   │       ├── alert_item.dart
│   │       └── bottom_nav_bar.dart
│   └── utils/
│       ├── validators.dart
│       └── constants.dart
├── android/
│   └── app/build.gradle        ← Configurar para App Store
├── ios/
│   └── Runner.xcodeproj/       ← Configurar para Play Store
├── pubspec.yaml
├── pubspec.lock
├── .env (gitignored)
└── .env.example
\\\

### 4. Archivos clave

**lib/config/api_config.dart:**
\\\dart
class ApiConfig {
  static const String baseUrl = 'http://10.0.2.2:3002'; // Android emulator
  // static const String baseUrl = 'http://localhost:3002'; // iOS simulator
  // static const String baseUrl = 'https://api.byebut.com'; // Producción
  
  static const Duration timeout = Duration(seconds: 10);
}
\\\

**lib/services/api_service.dart:**
\\\dart
import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../config/api_config.dart';

class ApiService {
  late Dio dio;
  final storage = const FlutterSecureStorage();

  ApiService() {
    dio = Dio(BaseOptions(
      baseUrl: ApiConfig.baseUrl,
      connectTimeout: ApiConfig.timeout,
      receiveTimeout: ApiConfig.timeout,
      contentType: 'application/json',
    ));

    dio.interceptors.add(_AuthInterceptor(storage));
  }

  Future<Response> get(String path) => dio.get(path);
  Future<Response> post(String path, {dynamic data}) => 
    dio.post(path, data: data);
  Future<Response> put(String path, {dynamic data}) => 
    dio.put(path, data: data);
  Future<Response> delete(String path) => dio.delete(path);
}

class _AuthInterceptor extends Interceptor {
  final FlutterSecureStorage storage;

  _AuthInterceptor(this.storage);

  @override
  void onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    final token = await storage.read(key: 'user_jwt');
    if (token != null) {
      options.headers['Authorization'] = 'Bearer \';
    }
    handler.next(options);
  }

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    if (err.response?.statusCode == 401) {
      // Token expirado - manejar logout
      storage.delete(key: 'user_jwt');
      // Redirigir a login (usar context desde provider)
    }
    handler.next(err);
  }
}
\\\

**lib/screens/auth/login_screen.dart (skeleton):**
\\\dart
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/auth_provider.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({Key? key}) : super(key: key);

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final emailCtrl = TextEditingController();
  final passwordCtrl = TextEditingController();
  bool isLoading = false;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Iniciar Sesión')),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            TextField(
              controller: emailCtrl,
              decoration: const InputDecoration(labelText: 'Email'),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: passwordCtrl,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Contraseña'),
            ),
            const SizedBox(height: 32),
            ElevatedButton(
              onPressed: isLoading
                  ? null
                  : () async {
                setState(() => isLoading = true);
                await context.read<AuthProvider>().login(
                      emailCtrl.text,
                      passwordCtrl.text,
                    );
                setState(() => isLoading = false);
              },
              child: isLoading
                  ? const CircularProgressIndicator()
                  : const Text('Entrar'),
            ),
          ],
        ),
      ),
    );
  }
}
\\\

**pubspec.yaml (dependencias relevantes):**
\\\yaml
name: byebut_app
description: ByeBut control parental - Flutter app

environment:
  sdk: '>=3.0.0 <4.0.0'

dependencies:
  flutter:
    sdk: flutter
  dio: ^5.3.0
  flutter_secure_storage: ^9.0.0
  provider: ^6.0.0
  supabase_flutter: ^1.10.0
  firebase_messaging: ^14.0.0
  uuid: ^4.0.0
  intl: ^0.19.0

dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_linter: ^2.0.0

flutter:
  uses-material-design: true
\\\

### 5. .env.example
\\\
API_BASE_URL=http://10.0.2.2:3002
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_ANON_KEY=xxx
\\\

---

## C. Backend Setup (Express)

### 1. Endpoints que deben existir

Revisar \server/routes/\ para confirmar:

\\\
✓ POST /auth/signup
✓ POST /auth/login
✓ POST /auth/refresh
✓ POST /devices/register
✓ POST /devices/heartbeat
✓ GET  /devices
✓ GET  /devices/:device_id
✓ DELETE /devices/:device_id
✓ GET  /dashboard/summary
✓ GET  /dashboard/alerts
✓ POST /dashboard/alerts/:alert_id/acknowledge
✓ GET  /children
✓ POST /children
✓ GET  /children/:child_id/activity
✓ POST /children/:child_id/restrictions
✓ POST /telemetry/report
\\\

Si falta alguno, crear en:
\\\
server/routes/
├── auth.ts
├── devices.ts
├── dashboard.ts
├── children.ts
└── telemetry.ts
\\\

### 2. Middlewares necesarios

**server/middleware/auth.ts:**
\\\	ypescript
export const requireUserJwt = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
};

export const requireDeviceJwt = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  
  try {
    const decoded = jwt.verify(token, process.env.DEVICE_JWT_SECRET);
    req.device = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid device token' });
  }
};
\\\

### 3. Validación con Zod

**server/schemas/devices.ts:**
\\\	ypescript
import { z } from 'zod';

export const DeviceRegisterSchema = z.object({
  device_id: z.string().uuid(),
  device_type: z.enum(['phone', 'tablet', 'computer', 'smart_tv', 'console']),
  device_name: z.string().min(1).max(100),
  storage_mode: z.enum(['local', 'cloud', 'hybrid']).default('cloud'),
});

export const HeartbeatSchema = z.object({
  timestamp: z.string().datetime(),
  battery_level: z.number().min(0).max(100).optional(),
  wifi_connected: z.boolean().optional(),
  telemetry: z.object({
    cpu_usage: z.number(),
    memory_usage: z.number(),
  }).optional(),
});
\\\

---

## D. CI/CD Hooks

### 1. Pre-commit (ambos clientes)

**Lint + Type check:**
\\\ash
# PWA
npm run lint
npm run type-check

# Flutter
dart analyze
dart format --set-exit-if-changed .
\\\

### 2. GitHub Actions

**PWA deploy:**
\\\yaml
- Trigger: push a main
- Run: npm run build
- Deploy: Vercel (automático)
\\\

**Flutter build:**
\\\yaml
- Trigger: push a main
- Run: flutter build apk + flutter build ios
- Upload: artifacts a releases
\\\

**Backend deploy:**
\\\yaml
- Trigger: push a main
- Run: npm run build + tests
- Deploy: Railway (automático)
\\\

