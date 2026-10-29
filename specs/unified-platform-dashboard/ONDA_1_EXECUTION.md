# FASE 4 - ONDA 1: PWA + i18n Infrastructure

## Spec de Ejecución Inmediata

Rama: feature/pwa-i18n-phase4
Fecha: 2026-09-01
Duración: 5 días
Status: READY FOR EXECUTION

---

## TASK 4.1: PWA Manifest Implementation

Objetivo: Crear app manifest funcional + iconos

Archivos:

- landing-next/app/manifest.ts (crear)
- landing-next/public/icons/ (crear)
- 5 iconos en tamaños: 72x72, 96x96, 128x128, 192x192, 512x512

Verificación:

1. npm run build
2. Lighthouse PWA audit >= 80
3. manifest.json válido
4. Iconos presentes

---

## TASK 4.2: Service Worker Implementation

Objetivo: Service Worker funcional con caching offline

Archivos:

- landing-next/public/service-worker.js (crear)
- landing-next/app/offline.tsx (crear)
- Registrar en landing-next/app/layout.tsx

Estrategias:

- API: network-first (timeout 10s)
- Assets: cache-first
- HTML: network-first

---

## TASK 4.3: i18n Infrastructure Setup

Objetivo: Configurar next-intl con 3 idiomas

Instalar: npm install next-intl

Archivos:

- landing-next/i18n/config.ts
- landing-next/middleware.ts
- landing-next/i18n/locales/en.json
- landing-next/i18n/locales/es.json
- landing-next/i18n/locales/pt.json

---

## TASK 4.4: Core Component Translations

Objetivo: Traducir componentes core a 3 idiomas

Componentes:

- Login page
- Register page
- Dashboard page
- Navigation
- Error messages

Usar patrón:
const t = useTranslations();
<h1>{t('auth.login')}</h1>

---

## TIMELINE

Lunes: 4.1 PWA Manifest
Martes: 4.2 Service Worker
Miércoles: 4.3 i18n Setup
Jueves: 4.4 Core Translations
Viernes: Testing + Final merge

Total: 40-50 horas en 5 días

---

## TESTING CHECKLIST

4.1 PWA:

- npm run build OK
- Lighthouse PWA 80+
- manifest.json válido
- Iconos presentes

4.2 SW:

- Registra sin errores
- DevTools: active and running
- Offline fallback OK
- Cache sirve assets

4.3 i18n:

- /en, /es, /pt funcionan
- Locale persiste
- Fallback a EN

4.4 Translations:

- 100% traducido
- npm run build sin warnings
- Todos 3 idiomas OK

---

INICIO INMEDIATO
