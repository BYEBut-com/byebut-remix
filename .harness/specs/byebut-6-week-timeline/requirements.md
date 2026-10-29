# Requirements Document: ByeBut Timeline de 6 Semanas

## Introduction

Este documento define los requisitos para la implementación completa del producto ByeBut en un timeline de 6 semanas, con un equipo full-time dedicado. El alcance incluye el setup inicial, endpoints de autenticación, dashboard MVP completo con PWA offline-first, y aplicación móvil Flutter con publicación en App Store y Play Store.

El sistema se construye sobre stack confirmado: Next.js 14 (App Router), Express.js backend, Supabase Postgres, y Flutter para móvil. El sistema de autenticación JWT ya está implementado.

## Glossary

- **ByeBut_System**: Sistema completo de control parental y bienestar digital
- **Dashboard**: Aplicación web Next.js 14 (App Router) desplegada en Vercel
- **PWA**: Progressive Web App con capacidades offline-first y notificaciones push
- **Backend_API**: Servidor Express.js con endpoints REST
- **Auth_System**: Sistema de autenticación JWT (usuario y dispositivo)
- **Device_Agent**: Agente Python instalado en dispositivos de menores
- **Flutter_App**: Aplicación móvil nativa multiplataforma
- **Supabase_DB**: Base de datos Postgres con RLS activo
- **Parent_User**: Usuario padre/madre con cuenta Supabase Auth
- **Device**: Dispositivo registrado del menor (phone, tablet, computer, smart_tv, console)
- **Telemetry**: Datos de uso, sensores, heartbeat enviados por Device_Agent
- **Storage_Mode**: Modo de almacenamiento (local, cloud, hybrid)
- **Service_Worker**: Componente PWA para funcionalidad offline
- **Push_Notification**: Notificación web push del navegador
- **App_Store**: Apple App Store para iOS
- **Play_Store**: Google Play Store para Android
- **Developer_Account**: Cuenta de desarrollador en App Store o Play Store

---

## Requirement 1: Setup e Infraestructura Base

**User Story:** Como desarrollador del equipo, quiero tener el entorno completo configurado y los endpoints de autenticación funcionando, para poder construir features sobre una base estable.

#### Acceptance Criteria - Requirement - Requirement 1

1. THE ByeBut_System SHALL tener repositorios configurados con CI/CD funcional en GitHub Actions
2. THE Backend_API SHALL estar desplegado en Railway con health check en `/health` respondiendo 200 OK
3. THE Dashboard SHALL estar desplegado en Vercel con dominio configurado
4. THE Supabase_DB SHALL tener todas las migraciones ejecutadas incluyendo `devices_unified` table
5. WHEN un Parent_User se registra, THE Auth_System SHALL crear cuenta en Supabase Auth y retornar JWT válido
6. WHEN un Parent_User hace login, THE Auth_System SHALL validar credenciales y retornar JWT con expiración de 7 días
7. WHEN un Device se registra, THE Backend_API SHALL validar ownership y retornar device_token JWT firmado con `DEVICE_JWT_SECRET`
8. WHEN un Device envía heartbeat con token válido, THE Backend_API SHALL aceptar request y retornar 200 OK
9. THE ByeBut_System SHALL tener variables de entorno documentadas en `.env.example` actualizado
10. THE Backend_API SHALL rechazar requests sin token válido con 401 Unauthorized

---

## Requirement 2: Dashboard MVP - Gestión de Dispositivos

**User Story:** Como Parent_User, quiero ver todos mis dispositivos registrados, agregar nuevos dispositivos, y editar configuraciones, para gestionar los dispositivos de mis hijos.

#### Acceptance Criteria - Requirement

1. WHEN Parent_User accede al Dashboard, THE Dashboard SHALL mostrar lista de todos los Device asociados al user_id
2. THE Dashboard SHALL mostrar para cada Device: nombre, tipo (phone/tablet/computer/smart_tv/console), estado (online/offline), último heartbeat
3. WHEN Parent_User hace clic en "Agregar Dispositivo", THE Dashboard SHALL mostrar modal con instrucciones y código QR para instalación
4. WHEN Parent_User completa registro de Device, THE Backend_API SHALL insertar registro en `devices_unified` con RLS enforcement
5. WHEN Parent_User selecciona un Device, THE Dashboard SHALL mostrar pantalla de detalle con configuración editable
6. THE Dashboard SHALL permitir editar: nombre del Device, storage_mode (local/cloud/hybrid), y metadata custom
7. WHEN Parent_User guarda cambios de Device, THE Backend_API SHALL actualizar registro y retornar 200 OK con datos actualizados
8. WHEN Parent_User intenta ver Device de otro usuario, THE Supabase_DB SHALL bloquear acceso vía RLS policy
9. THE Dashboard SHALL mostrar badge "online" verde si último heartbeat < 5 minutos, "offline" gris si > 5 minutos
10. THE Dashboard SHALL actualizar estados de Device cada 30 segundos sin reload completo

---

## Requirement 3: Dashboard MVP - Telemetría y Monitoreo

**User Story:** Como Parent_User, quiero ver datos de uso y actividad de cada dispositivo en tiempo real, para monitorear el comportamiento digital de mis hijos.

#### Acceptance Criteria - Requirement

1. WHEN Parent_User selecciona un Device, THE Dashboard SHALL mostrar gráfica de tiempo de uso de las últimas 24 horas
2. THE Dashboard SHALL mostrar top 5 aplicaciones más usadas con duración en minutos
3. WHEN hay datos de sensores disponibles, THE Dashboard SHALL mostrar métricas actuales: CO₂, luz, ruido, temperatura
4. THE Dashboard SHALL mostrar timeline de actividad con eventos: app abierta, app cerrada, device lock, device unlock
5. WHEN Device_Agent envía telemetry, THE Backend_API SHALL almacenar en `device_telemetry` table con timestamp UTC
6. THE Dashboard SHALL permitir filtrar telemetry por rango de fechas (hoy, ayer, última semana, último mes)
7. WHEN no hay datos para período seleccionado, THE Dashboard SHALL mostrar mensaje "Sin datos disponibles para este período"
8. THE Dashboard SHALL actualizar gráficas en tiempo real cuando llegue nueva Telemetry sin reload
9. WHEN Parent_User exporta reporte, THE Dashboard SHALL generar CSV con datos de telemetry del período seleccionado
10. THE Backend_API SHALL retornar telemetry solo de Device owned by Parent_User (RLS enforcement)

---

## Requirement 4: Dashboard MVP - Sistema de Alertas

**User Story:** Como Parent_User, quiero recibir alertas automáticas cuando se detecten comportamientos importantes, para poder actuar rápidamente cuando sea necesario.

#### Acceptance Criteria - Requirement

1. THE Dashboard SHALL mostrar panel de alertas con lista de alertas activas ordenadas por timestamp descendente
2. WHEN se detecta uso excesivo (>4 horas diarias), THE Backend_API SHALL crear alerta con severity "warning"
3. WHEN se detecta acceso a app bloqueada, THE Backend_API SHALL crear alerta con severity "critical"
4. WHEN Device no envía heartbeat por >30 minutos, THE Backend_API SHALL crear alerta con severity "info" (device offline)
5. THE Dashboard SHALL mostrar badge numérico en icono de alertas indicando count de alertas no leídas
6. WHEN Parent_User hace clic en alerta, THE Dashboard SHALL marcar alerta como leída y mostrar detalle completo
7. THE Dashboard SHALL permitir filtrar alertas por severity (all/info/warning/critical) y estado (all/unread/read)
8. WHEN Parent_User descarta alerta, THE Dashboard SHALL actualizar estado a "dismissed" y remover de vista activa
9. THE Backend_API SHALL almacenar alertas en `alerts` table con foreign key a user_id y device_id
10. THE Dashboard SHALL mostrar timestamp relativo para alertas (ej: "hace 5 minutos", "hace 2 horas")

---

## Requirement 5: Dashboard MVP - Reportes Semanales

**User Story:** Como Parent_User, quiero ver un reporte semanal consolidado del uso de todos los dispositivos, para entender patrones de comportamiento a lo largo del tiempo.

#### Acceptance Criteria - Requirement

1. THE Dashboard SHALL mostrar vista de "Reportes" con selector de semana (navegación anterior/siguiente)
2. THE Dashboard SHALL generar reporte semanal automáticamente cada lunes a las 00:00 UTC para semana anterior
3. THE Dashboard SHALL mostrar en reporte: total horas de uso por Device, promedio diario, día con más uso, día con menos uso
4. THE Dashboard SHALL incluir gráfica de barras comparando uso diario de lunes a domingo
5. THE Dashboard SHALL mostrar top 10 aplicaciones de la semana con tiempo total por app
6. WHEN hay múltiples Device registrados, THE Dashboard SHALL mostrar comparativa de uso entre dispositivos
7. THE Dashboard SHALL calcular y mostrar "score de bienestar" (0-100) basado en: tiempo total, distribución horaria, variedad de apps
8. THE Dashboard SHALL permitir descargar reporte como PDF con todas las gráficas renderizadas
9. WHEN no hay datos suficientes para generar reporte, THE Dashboard SHALL mostrar mensaje "Reporte no disponible - Datos insuficientes"
10. THE Backend_API SHALL pre-calcular reportes semanales y almacenar en `weekly_reports` table para carga rápida

---

## Requirement 6: PWA - Funcionalidad Offline-First

**User Story:** Como Parent_User, quiero usar el Dashboard sin conexión a internet y sincronizar cambios cuando vuelva la conexión, para tener acceso continuo desde cualquier lugar.

#### Acceptance Criteria - Requirement

1. THE Dashboard SHALL registrar Service_Worker en navegador al cargar por primera vez
2. THE Service_Worker SHALL cachear assets estáticos (HTML, CSS, JS, imágenes, fonts) en install event
3. WHEN Parent_User accede al Dashboard sin conexión, THE Service_Worker SHALL servir assets desde cache
4. THE Dashboard SHALL mostrar badge "Offline Mode" visible cuando no hay conexión de red
5. WHEN Parent_User hace cambios offline (edita Device, descarta alerta), THE Dashboard SHALL guardar cambios en IndexedDB local
6. WHEN conexión se restaura, THE Dashboard SHALL sincronizar cambios pendientes de IndexedDB a Backend_API automáticamente
7. THE Dashboard SHALL mostrar indicador de sincronización durante sync de cambios pendientes
8. WHEN sincronización falla después de 3 reintentos, THE Dashboard SHALL notificar error al Parent_User con opción de retry manual
9. THE Service_Worker SHALL actualizar cache en background cuando hay nueva versión disponible
10. THE Dashboard SHALL funcionar offline con datos read-only si no hay cambios pendientes

---

## Requirement 7: PWA - Push Notifications

**User Story:** Como Parent_User, quiero recibir notificaciones push en mi navegador cuando hay alertas importantes, para estar informado en tiempo real sin tener el Dashboard abierto.

#### Acceptance Criteria - Requirement

1. WHEN Parent_User accede al Dashboard por primera vez, THE Dashboard SHALL solicitar permiso de Push_Notification
2. WHEN Parent_User acepta permiso, THE Dashboard SHALL suscribir navegador a push notifications y enviar subscription a Backend_API
3. THE Backend_API SHALL almacenar push subscription en `push_subscriptions` table con foreign key a user_id
4. WHEN se crea alerta con severity "critical", THE Backend_API SHALL enviar Push_Notification a todas las subscriptions activas del Parent_User
5. THE Push_Notification SHALL incluir: título descriptivo, mensaje con contexto, timestamp, y deep link al Dashboard
6. WHEN Parent_User hace clic en Push_Notification, THE navegador SHALL abrir Dashboard en tab específico del Device/alerta
7. THE Backend_API SHALL manejar push subscriptions expiradas retornadas por push service y removerlas de DB
8. WHEN Parent_User revoca permiso de notificaciones, THE Dashboard SHALL remover subscription del Backend_API
9. THE Dashboard SHALL permitir configurar tipos de alertas que disparan Push_Notification (warning on/off, critical always on)
10. THE Backend_API SHALL usar Web Push protocol con VAPID keys configuradas en environment variables

---

## Requirement 8: PWA - Instalación Como App Nativa

**User Story:** Como Parent_User, quiero instalar el Dashboard como aplicación standalone en mi dispositivo, para tener acceso directo desde home screen con experiencia de app nativa.

#### Acceptance Criteria - Requirement

1. THE Dashboard SHALL incluir manifest.json con metadata completa: name, short_name, icons (192x192, 512x512), theme_color, background_color
2. THE Dashboard SHALL configurar manifest.json con "display": "standalone" y "start_url": "/"
3. WHEN navegador detecta PWA instalable, THE Dashboard SHALL mostrar prompt de instalación con botón "Instalar ByeBut"
4. WHEN Parent_User acepta instalación, THE navegador SHALL agregar ícono a home screen / app launcher
5. WHEN Parent_User abre PWA instalada, THE sistema operativo SHALL lanzar en ventana standalone sin barra de navegador
6. THE Dashboard SHALL mantener sesión activa después de instalar como PWA (no require re-login)
7. THE PWA instalada SHALL recibir Push_Notification igual que versión navegador
8. THE PWA instalada SHALL soportar funcionalidad offline-first completa
9. THE manifest.json SHALL incluir screenshots y description para Android install banner mejorado
10. THE Dashboard SHALL incluir meta tags apple-mobile-web-app-capable para instalación iOS

---

## Requirement 9: Flutter App - Preparación de Infraestructura

**User Story:** Como desarrollador del equipo, quiero tener el proyecto Flutter configurado con CI/CD y acceso a Developer_Account, para comenzar desarrollo móvil nativo.

#### Acceptance Criteria - Requirement

1. THE Flutter_App SHALL estar creado con Flutter 3.16+ y configurado para iOS y Android
2. THE Flutter_App SHALL tener estructura de carpetas estándar: lib/, android/, ios/, assets/
3. THE Flutter_App SHALL incluir dependencias core: http, provider, shared_preferences, flutter_secure_storage
4. THE Developer_Account para App_Store SHALL estar activo con Apple Developer Program ($99/año pagado)
5. THE Developer_Account para Play_Store SHALL estar activo con Google Play Console ($25 one-time pagado)
6. THE Flutter_App SHALL tener bundle ID configurado: com.byebut.app para iOS y Android
7. THE Flutter_App SHALL incluir assets: app icon (1024x1024), splash screen, imágenes de onboarding
8. THE CI/CD SHALL compilar Flutter_App en GitHub Actions para ambas plataformas
9. THE Flutter_App SHALL tener signing configurado: certificado iOS (App Store Distribution), keystore Android (release)
10. THE Flutter_App SHALL conectar a Backend_API usando environment variable base URL diferente por build flavor (staging/production)

---

## Requirement 10: Flutter App - Autenticación y Onboarding

**User Story:** Como Parent_User nuevo, quiero registrarme e iniciar sesión desde la app móvil con onboarding guiado, para comenzar a usar ByeBut fácilmente.

#### Acceptance Criteria - Requirement

1. WHEN Parent_User abre Flutter_App por primera vez, THE Flutter_App SHALL mostrar carousel de onboarding con 3 slides explicando features
2. THE Flutter_App SHALL mostrar botones "Registrarse" y "Iniciar Sesión" después de onboarding
3. WHEN Parent_User toca "Registrarse", THE Flutter_App SHALL mostrar formulario con: email, contraseña, confirmar contraseña, términos y condiciones checkbox
4. WHEN Parent_User completa registro, THE Flutter_App SHALL enviar POST a `/auth/register` del Backend_API
5. WHEN registro es exitoso, THE Backend_API SHALL retornar JWT y THE Flutter_App SHALL almacenar token en flutter_secure_storage
6. WHEN Parent_User toca "Iniciar Sesión", THE Flutter_App SHALL mostrar formulario con email y contraseña
7. WHEN login es exitoso, THE Flutter_App SHALL navegar a home screen y mostrar lista de Device
8. WHEN autenticación falla, THE Flutter_App SHALL mostrar error descriptivo (credenciales inválidas, email no verificado, etc)
9. THE Flutter_App SHALL mantener sesión activa con token almacenado y no requerir login en cada apertura
10. WHEN token expira, THE Flutter_App SHALL detectar 401 response y redirigir a login screen

---

## Requirement 11: Flutter App - Gestión de Dispositivos Móvil

**User Story:** Como Parent_User, quiero ver y gestionar mis dispositivos desde la app móvil con la misma funcionalidad que el Dashboard web, para tener control desde cualquier lugar.

#### Acceptance Criteria - Requirement

1. WHEN Parent_User accede a home screen, THE Flutter_App SHALL mostrar lista de Device con card design: nombre, tipo, estado (online/offline badge), último heartbeat
2. WHEN Parent_User hace pull-to-refresh, THE Flutter_App SHALL recargar lista de Device desde Backend_API
3. WHEN Parent_User toca un Device, THE Flutter_App SHALL navegar a pantalla de detalle mostrando telemetry y configuración
4. THE Flutter_App SHALL mostrar gráfica de tiempo de uso (últimas 24h) usando charts library (fl_chart)
5. THE Flutter_App SHALL mostrar top apps con iconos y duración en formato legible (2h 30m)
6. WHEN Parent_User toca "Editar", THE Flutter_App SHALL mostrar form para cambiar nombre y storage_mode
7. WHEN Parent_User guarda cambios, THE Flutter_App SHALL enviar PUT a Backend_API y actualizar UI con datos nuevos
8. THE Flutter_App SHALL mostrar estado de sincronización durante requests (loading spinner, success checkmark, error icon)
9. WHEN hay error de red, THE Flutter_App SHALL mostrar snackbar con mensaje de error y botón retry
10. THE Flutter_App SHALL cachear Device list localmente con shared_preferences para mostrar datos offline

---

## Requirement 12: Flutter App - Alertas y Notificaciones Push Móvil

**User Story:** Como Parent_User, quiero recibir notificaciones push en mi teléfono cuando hay alertas críticas, para poder reaccionar inmediatamente.

#### Acceptance Criteria - Requirement

1. THE Flutter_App SHALL integrar firebase_messaging para push notifications en Android y iOS
2. WHEN Flutter_App se abre por primera vez, THE Flutter_App SHALL solicitar permiso de notificaciones
3. WHEN Parent_User acepta permiso, THE Flutter_App SHALL obtener FCM token y enviarlo a Backend_API endpoint `/push/subscribe`
4. THE Backend_API SHALL almacenar FCM token en `mobile_push_tokens` table con foreign key a user_id
5. WHEN se crea alerta severity "critical", THE Backend_API SHALL enviar push notification via Firebase Cloud Messaging
6. THE Flutter_App SHALL mostrar notificación en notification tray con título, mensaje, icono, y timestamp
7. WHEN Parent_User toca notificación, THE Flutter_App SHALL abrir directamente en pantalla de Device/alerta específica
8. WHEN Flutter_App está en foreground, THE Flutter_App SHALL mostrar alerta in-app (dialog o banner) en lugar de notification tray
9. THE Flutter_App SHALL incluir badge en home screen con count de alertas no leídas (solo iOS, Android depende de launcher)
10. THE Flutter_App SHALL manejar token refresh de FCM y actualizar Backend_API automáticamente

---

## Requirement 13: Flutter App - Preparación para App Store

**User Story:** Como desarrollador del equipo, quiero tener todos los assets y metadata listos para submission a App Store, para completar el proceso de publicación iOS.

#### Acceptance Criteria - Requirement

1. THE Flutter_App SHALL tener app icon configurado en ios/Runner/Assets.xcassets con todos los tamaños requeridos (20pt a 1024pt)
2. THE Flutter_App SHALL tener splash screen configurado con flutter_native_splash package
3. THE Flutter_App SHALL tener version number y build number actualizados en ios/Runner/Info.plist
4. THE Flutter_App SHALL incluir privacy manifest (PrivacyInfo.xcprivacy) describiendo permisos: notificaciones, almacenamiento
5. THE Flutter_App SHALL tener screenshots preparados: 6.7" (iPhone 15 Pro Max), 6.5" (iPhone 14 Plus), 5.5" (iPhone 8 Plus)
6. THE App_Store listing SHALL tener metadata completo: nombre (ByeBut), subtítulo (Control Parental Inteligente), descripción, keywords
7. THE App_Store listing SHALL incluir promotional text, support URL, marketing URL
8. THE Flutter_App SHALL pasar validación de App Store Guidelines: no crashes, no contenido inapropiado, funcionalidad completa
9. THE Flutter_App SHALL estar firmada con App Store Distribution certificate y provisioning profile
10. THE Flutter_App SHALL subirse a App Store Connect usando Xcode o fastlane y enviarse a review

---

## Requirement 14: Flutter App - Preparación para Play Store

**User Story:** Como desarrollador del equipo, quiero tener todos los assets y metadata listos para submission a Play Store, para completar el proceso de publicación Android.

#### Acceptance Criteria - Requirement

1. THE Flutter_App SHALL tener app icon configurado en android/app/src/main/res con densities: mdpi, hdpi, xhdpi, xxhdpi, xxxhdpi
2. THE Flutter_App SHALL tener version name y version code actualizados en android/app/build.gradle
3. THE Flutter_App SHALL estar firmado con release keystore configurado en android/key.properties
4. THE Flutter_App SHALL tener feature graphic (1024x500), app icon (512x512), y screenshots para listing
5. THE Play_Store listing SHALL tener metadata completo: título corto (30 chars), descripción completa (4000 chars), descripción corta (80 chars)
6. THE Play_Store listing SHALL incluir categoría (Parenting), content rating (Everyone), y privacy policy URL
7. THE Flutter_App SHALL generar Android App Bundle (AAB) con comando `flutter build appbundle --release`
8. THE Flutter_App SHALL pasar Google Play pre-launch report: no crashes en test devices, todas permissions justificadas
9. THE Play_Store listing SHALL configurar países de distribución (initial: Uruguay, Argentina, Chile)
10. THE Flutter_App SHALL subirse a Play Console, completar content rating questionnaire, y enviarse a review

---

## Requirement 15: Publicación y Release Management

**User Story:** Como product owner, quiero tener las apps publicadas en ambas stores con proceso de actualización establecido, para que usuarios puedan descargar ByeBut y recibir updates futuros.

#### Acceptance Criteria - Requirement

1. WHEN App Store review aprueba Flutter_App, THE equipo SHALL hacer app disponible públicamente en App Store
2. WHEN Play Store review aprueba Flutter_App, THE equipo SHALL publicar app en production track (100% rollout)
3. THE Flutter_App SHALL tener versión inicial 1.0.0 en ambas stores
4. THE equipo SHALL configurar staged rollout para updates futuras: 10% → 25% → 50% → 100% en Play Store
5. THE equipo SHALL monitorear crash reports en Firebase Crashlytics para ambas plataformas después de launch
6. THE equipo SHALL responder a reviews en ambas stores dentro de 48 horas
7. WHEN se requiere hotfix crítico, THE equipo SHALL preparar versión patch (1.0.1) y expeditar review
8. THE CI/CD SHALL automatizar build de releases cuando se crea git tag (ej: v1.0.0)
9. THE equipo SHALL mantener changelog actualizado en repository y en store listings
10. THE equipo SHALL notificar a beta testers antes de cada release mayor con changelog y testing instructions

---

## Requirement 16: Calidad y Testing del Sistema Completo

**User Story:** Como desarrollador del equipo, quiero tener suite de tests automatizados cubriendo Dashboard, Backend, y Flutter app, para garantizar calidad y prevenir regressions.

#### Acceptance Criteria - Requirement

1. THE Dashboard SHALL tener tests unitarios con Vitest cubriendo >70% de componentes críticos
2. THE Dashboard SHALL tener tests E2E con Playwright cubriendo flows: login, registrar device, ver telemetry, gestionar alertas
3. THE Backend_API SHALL tener tests de integración con Supertest cubriendo todos los endpoints REST
4. THE Backend_API SHALL tener tests de RLS policies verificando isolation entre usuarios
5. THE Flutter_App SHALL tener widget tests cubriendo componentes UI principales
6. THE Flutter_App SHALL tener integration tests cubriendo flows críticos: login, ver devices, recibir push
7. THE CI/CD SHALL ejecutar suite de tests en cada push a main branch
8. WHEN tests fallan en CI, THE GitHub Actions SHALL bloquear merge y notificar al equipo
9. THE equipo SHALL mantener test coverage report visible en README con badges
10. THE equipo SHALL ejecutar manual QA en staging environment antes de cada release a production

---

## Requirement 17: Monitoreo y Observabilidad

**User Story:** Como equipo de desarrollo, queremos monitorear performance, errores, y usage en producción, para detectar y resolver issues rápidamente.

#### Acceptance Criteria - Requirement

1. THE Backend_API SHALL enviar logs estructurados a Railway con niveles: debug, info, warn, error
2. THE Backend_API SHALL trackear métricas: request rate, response time, error rate por endpoint
3. THE Dashboard SHALL integrar error tracking (Sentry) reportando JavaScript errors con stack traces
4. THE Flutter_App SHALL integrar Firebase Crashlytics reportando crashes con device info y stack traces
5. THE equipo SHALL configurar alertas en Railway cuando error rate > 5% o cuando servicio está down
6. THE Dashboard SHALL incluir analytics básico (Plausible o similar) tracking: page views, user sessions, feature usage
7. THE equipo SHALL revisar dashboards de monitoreo semanalmente para identificar patterns y bottlenecks
8. WHEN hay incident en producción, THE equipo SHALL documentar post-mortem en repository docs/incidents/
9. THE Backend_API SHALL exponer endpoint `/metrics` con Prometheus format para observability externa
10. THE equipo SHALL mantener runbook actualizado con troubleshooting steps para issues comunes

---

## Requirement 18: Documentación de Usuario Final

**User Story:** Como Parent_User nuevo, quiero tener guías claras de cómo instalar el device agent y usar todas las features, para aprovechar ByeBut sin fricción.

#### Acceptance Criteria - Requirement

1. THE Dashboard SHALL incluir sección "Ayuda" con guías paso a paso: registrar device, instalar agent, configurar alertas, leer reportes
2. THE Dashboard SHALL mostrar tooltips contextuales en features complejas (explicar storage modes, score de bienestar)
3. THE equipo SHALL mantener knowledge base público en docs/ con FAQs y troubleshooting común
4. THE Flutter_App SHALL incluir help screen accesible desde menú con links a support email y docs online
5. THE equipo SHALL grabar video tutorial (2-3 min) mostrando setup completo end-to-end y publicarlo en YouTube
6. THE landing page SHALL incluir demo interactivo o screenshots mostrando Dashboard y app móvil
7. WHEN Parent_User encuentra error, THE sistema SHALL mostrar mensaje de error claro con suggested action (no error codes técnicos)
8. THE equipo SHALL proveer email de soporte (support@byebut.com) con SLA de 48h para respuesta
9. THE Dashboard SHALL incluir changelog visible mostrando nuevas features en cada release
10. THE equipo SHALL solicitar feedback in-app después de 7 días de uso con 2-question survey (NPS y feature request)

---

## Requirement 19: Seguridad y Compliance

**User Story:** Como product owner, quiero garantizar que el sistema cumple con estándares de seguridad y protección de datos, para proteger información sensible de menores y familias.

#### Acceptance Criteria - Requirement

1. THE ByeBut_System SHALL cifrar datos en tránsito usando HTTPS/TLS 1.3 en todas las comunicaciones
2. THE Supabase_DB SHALL cifrar datos en reposo (encryption at rest habilitado por default)
3. THE Backend_API SHALL implementar rate limiting: 100 requests/minuto por IP, 1000 requests/hora por user_id
4. THE Auth_System SHALL hashear passwords con bcrypt (cost factor 12) antes de almacenar en DB
5. THE Backend_API SHALL validar todos los inputs con Zod schemas antes de procesar requests
6. THE ByeBut_System SHALL implementar RLS policies en todas las tablas de Supabase bloqueando acceso cross-user
7. THE Dashboard SHALL implementar Content Security Policy (CSP) headers bloqueando inline scripts
8. THE Flutter_App SHALL almacenar tokens en flutter_secure_storage (Keychain iOS, Keystore Android)
9. THE equipo SHALL documentar privacy policy describiendo: qué datos se recopilan, cómo se usan, cuánto tiempo se retienen
10. WHEN hay data breach, THE equipo SHALL notificar usuarios afectados dentro de 72 horas según GDPR guidelines

---

## Requirement 20: Performance y Escalabilidad

**User Story:** Como usuario del sistema, quiero que todas las operaciones sean rápidas y el sistema maneje crecimiento sin degradación, para tener experiencia fluida.

#### Acceptance Criteria - Requirement

1. THE Dashboard SHALL cargar initial view en <2 segundos en conexión 4G
2. THE Backend_API SHALL responder a GET requests en <200ms percentil 95
3. THE Dashboard SHALL implementar lazy loading en lista de Device cuando hay >20 devices
4. THE Dashboard SHALL usar React Query o SWR para caching de API responses con revalidation
5. THE Backend_API SHALL usar conexión pool de Postgres con max 20 connections
6. THE Backend_API SHALL implementar pagination en endpoints que retornan listas (devices, telemetry, alerts) con límite 50 items por página
7. THE Dashboard SHALL optimizar bundle size con code splitting por ruta (cada página <200KB gzipped)
8. THE Flutter_App SHALL usar image caching con cached_network_image para evitar re-downloads
9. WHEN hay >1000 usuarios concurrentes, THE Backend_API SHALL mantener response time <500ms percentil 95
10. THE equipo SHALL ejecutar load testing con k6 simulando 1000 usuarios antes de cada release mayor

---
