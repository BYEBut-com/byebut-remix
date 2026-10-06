# 🚀 QUICK START — PWA + Flutter Parallel Development

**Creado:** 2026-09-02  
**Para:** Development Teams (PWA, Flutter, Backend)

---

## 📍 COMIENZA AQUÍ

### 1️⃣ Lee esto primero (5 min)

👉 **docs/PWA_FLUTTER_PARALLEL_SUMMARY.md**

- Visión general
- Teams y responsabilidades
- Timeline
- Primeros pasos

### 2️⃣ Luego lee por tu rol (15-30 min)

**Si eres Backend:**

- docs/API_CONTRACT.md → Todos los endpoints que debes exponer
- docs/SCAFFOLDS_SETUP.md → Sección C (Backend Setup)
- Crear endpoints en \server/routes/\

**Si eres PWA (Next.js):**

- docs/API_CONTRACT.md → Entiende cada endpoint
- docs/SCAFFOLDS_SETUP.md → Sección A (PWA Setup)
- docs/DEPLOYMENT_GUIDE.md → Cómo deployar en Vercel
- Crear proyecto en \yebut-pwa/\

**Si eres Flutter:**

- docs/API_CONTRACT.md → Entiende cada endpoint
- docs/SCAFFOLDS_SETUP.md → Sección B (Flutter Setup)
- docs/DEPLOYMENT_GUIDE.md → Cómo deployar en Play Store + App Store
- Crear proyecto en \yebut_app/\

---

## 🎯 Today's Action Items

### Backend

\\\
[ ] Leer API_CONTRACT.md completamente
[ ] Crear POST /auth/signup en server/routes/auth.ts
[ ] Crear POST /auth/login en server/routes/auth.ts
[ ] Crear POST /devices/register en server/routes/devices.ts
[ ] Setup Zod validators para requests
[ ] Pushear a branch feature/backend-endpoints
\\\

### PWA

\\\
[ ] Leer SCAFFOLDS_SETUP.md sección A
[ ] npx create-next-app@latest byebut-pwa --typescript --tailwind
[ ] npm install axios zustand @supabase/ssr
[ ] Crear lib/api/client.ts con axios interceptor
[ ] Crear app/(auth)/login/page.tsx
[ ] Pushear a branch feature/pwa-dashboard
\\\

### Flutter

\\\
[ ] Leer SCAFFOLDS_SETUP.md sección B
[ ] flutter create byebut_app
[ ] flutter pub add dio flutter_secure_storage provider
[ ] Crear lib/services/api_service.dart con dio
[ ] Crear lib/screens/auth/login_screen.dart
[ ] Pushear a branch feature/flutter-auth
\\\

---

## 📦 Files Created (4 documentos)

| Documento                           | Tamaño | Propósito                                             | Audiencia      |
| ----------------------------------- | ------ | ----------------------------------------------------- | -------------- |
| **API_CONTRACT.md**                 | 10 KB  | Todos los endpoints (15+) con request/response/errors | Todos          |
| **SCAFFOLDS_SETUP.md**              | 15 KB  | Setup inicial, estructura carpetas, código base       | Por tech stack |
| **DEPLOYMENT_GUIDE.md**             | 6 KB   | Cómo deployar en Vercel, Play Store, App Store        | Ops/Leads      |
| **PWA_FLUTTER_PARALLEL_SUMMARY.md** | 8 KB   | Visión general ejecutiva, timeline, sincronización    | Managers/Leads |

---

## 🔄 Synchronization

### Daily Standup (15 min)

**Time:** Mañana a las 10:00 AM (todos los días)

`

1. ¿Bloqueado?
2. ¿API_CONTRACT cambió?
3. ¿Testing verde?
4. ¿Qué terminas hoy?
   `

### Source of Truth

**docs/API_CONTRACT.md es LAW**

- Cambios = aprobación de todos
- No mergear si rompe contrato
- Update en mismo commit

---

## 💡 Key Principles

✅ **Compartir Backend**

- UN server Express para PWA + Flutter
- Backend es source of truth
- API_CONTRACT es el contrato

✅ **Teams Independientes**

- PWA team = 1-2 devs (Next.js)
- Flutter team = 1-2 devs (Dart)
- Backend team = 1-2 devs (Express)
- Sin bloqueos entre teams

✅ **Coordinar en API Contract**

- Cambios en contract = reunión
- Merge a main = contrato validado
- Git flow es estricto

---

## 🚨 Critical Paths

1. **Backend debe exponer endpoints en Semana 1**
   - PWA + Flutter esperan esto
   - Sin endpoints = bloqueados

2. **API_CONTRACT.md nunca se debe romper**
   - Si necesitas cambiar = aprobación
   - Versioná endpoints si es crítico

3. **RLS en Supabase desde Día 1**
   - Un usuario NO ve datos de otro
   - Seguridad > feature velocity

---

## 📞 Need Help?

**Documento confuso?**
→ Leer la sección correspondiente en el documento

**API endpoint no está claro?**
→ Buscar en API_CONTRACT.md, tiene ejemplos

**No sé cómo deployar?**
→ Leer DEPLOYMENT_GUIDE.md por plataforma

**Team bloqueado?**
→ Daily standup (mañana 10 AM)

---

## ✅ Done When...

- [ ] Todos los 4 documentos han sido leídos
- [ ] Backend expone 5 endpoints iniciales
- [ ] PWA puede hacer login (conecta a backend)
- [ ] Flutter puede hacer login (conecta a backend)
- [ ] Proyectos pusheados a branches separadas
- [ ] Primera daily completada mañana

---

**Next Step:** Mañana 10 AM - Daily Standup  
**Lugar:** TBD  
**Invitados:** Backend, PWA, Flutter leads
