# 🧪 P1 Testing Plan - Validación Completa

**Fecha:** Agosto 19, 2026  
**Estado:** 🔄 EN EJECUCIÓN  
**Objetivo:** Validar todos los componentes de P1 antes de deploy

---

## 📋 Scope de Testing

```
✅ #1 Gradientes (VISUAL)
✅ #2-3 Social Proof (VISUAL + FUNCIONAL)
✅ #4 Backend API (FUNCIONAL + INTEGRACIÓN)
✅ #5 Email System (FUNCIONAL)
✅ #6 PricingCard (FUNCIONAL)
🔄 #7 Testing (TU ESTÁS AQUÍ)
```

---

## 🎯 Checklist de Testing

### A. Testing Visual (Desktop + Mobile)

#### ✅ Página Inicio
- [ ] Gradiente hero visible y correcto
- [ ] SocialProofStats renderiza correctamente
- [ ] SocialProofReal muestra testimonios
- [ ] TrustBuilders muestra 4 pilares
- [ ] Responsive en mobile (375px, 768px, 1024px)

#### ✅ Página Families (/families)
- [ ] Gradiente families (verde esmeralda) correcto
- [ ] PricingCard renderiza 3 planes
- [ ] Plan destacado (Premium) con ring azul + scale
- [ ] Botones con URLs correctas
- [ ] Métodos de pago visibles

#### ✅ Página Schools (/schools)
- [ ] Gradiente schools (púrpura) correcto
- [ ] PricingCard renderiza 3 planes
- [ ] Colores del gradient adaptados
- [ ] Links a contact page

#### ✅ Página Enterprise (/enterprise)
- [ ] Gradiente enterprise (azul corporativo) correcto
- [ ] PricingCard renderiza 3 planes
- [ ] Styling corporativo

#### ✅ Responsive
- [ ] Mobile (375px): Cards apiladas verticalmente
- [ ] Tablet (768px): Grid 2 columnas
- [ ] Desktop (1024px+): Grid 3 columnas

---

### B. Testing Funcional - Frontend

#### ✅ Signup Flow
1. [ ] Click "Probar 30 días" → Redirecciona a `/signup?plan=trial-30`
2. [ ] Formulario email/password acepta input
3. [ ] Validación: email inválido muestra error
4. [ ] Validación: password < 8 chars muestra error
5. [ ] Submit → POST /api/auth/signup
6. [ ] Response exitoso → Redirecciona a /dashboard
7. [ ] Token guardado en localStorage
8. [ ] Usuario loggeado vuelve a `/families` → No muestra signup

#### ✅ Pricing Flow
1. [ ] Click "Plan Gratis" → Redirecciona a /families
2. [ ] Click "Premium" → Redirecciona a /signup
3. [ ] Click "Extended" → Redirecciona a /signup

---

### C. Testing Funcional - Backend API

#### ✅ POST /api/auth/signup
```bash
curl -X POST http://localhost:3102/api/v1/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "TestPass123!",
    "displayName": "Test User",
    "country": "AR",
    "plan": "trial-30",
    "deviceCount": 2
  }'
```

**Validar:**
- [ ] Status 201 Created
- [ ] Response tiene token JWT
- [ ] Response tiene userId
- [ ] Response tiene plan: { type: "trial", trialDays: 30 }
- [ ] Usuario creado en Supabase Auth
- [ ] Subscription creada en BD (status: "trial")
- [ ] Audit log registrado

**Error cases:**
- [ ] Email inválido → 400
- [ ] Email ya existe → 409
- [ ] Password < 8 chars → 400
- [ ] Missing fields → 400

#### ✅ GET /api/auth/signup/plans
```bash
curl http://localhost:3102/api/v1/auth/signup/plans
```

**Validar:**
- [ ] Status 200
- [ ] Response tiene trial, familyBasic, familyExtended
- [ ] Cada plan tiene: id, name, monthlyUSD, features, durationDays
- [ ] merchantConfigured: true
- [ ] supportedCountries incluye AR, BR, MX

#### ✅ POST /api/auth/signup/checkout
```bash
curl -X POST http://localhost:3102/api/v1/auth/signup/checkout \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "planId": "family-9.99",
    "paymentMethod": "mercado-pago"
  }'
```

**Validar:**
- [ ] Status 200
- [ ] Response tiene paymentUrl (MP redirect)
- [ ] Response tiene subscriptionId
- [ ] Response tiene mercadoPagoId
- [ ] BD actualizada: subscription status = "active"
- [ ] Webhook payload en logs

**Error cases:**
- [ ] No autenticado → 401
- [ ] Plan inválido → 400
- [ ] No hay trial activo → 404

---

### D. Testing Funcional - Email System

#### ✅ Welcome Email (Immediately after signup)
- [ ] Template renderiza correctamente
- [ ] Variables interpoladas: userName, trialEndDate
- [ ] Links funcionan: Dashboard, Help
- [ ] Estilos responsive

#### ✅ Trial Expiring Email (Día 25)
- [ ] Template renderiza correctamente
- [ ] Muestra daysLeft correcto
- [ ] CTA destacado: "Ver mis opciones de pago"
- [ ] Info sobre downgrade a free plan

#### ✅ Trial Expired Email (Día 30)
- [ ] Template renderiza correctamente
- [ ] Muestra status correcto: "Plan Gratis"
- [ ] CTA: "Suscribirse a Premium"

#### ✅ Payment Confirmation Email
- [ ] Template renderiza correctamente
- [ ] Muestra plan, monto, fecha renovación
- [ ] Info sobre cancelación

#### ✅ Cron Job
- [ ] Ejecuta sin errores
- [ ] Logs muestran emails enviados
- [ ] Columnas de tracking actualizadas en BD

---

### E. Testing Integración

#### ✅ Flujo Completo: Signup → Trial → Pago
1. [ ] Usuario hace signup → trial activo
2. [ ] Dashboard muestra "30 días restantes"
3. [ ] Click "Actualizar a Premium" → Checkout
4. [ ] Redirecciona a MP
5. [ ] Pagar en MP (test mode)
6. [ ] Webhook MP → API recibe confirmation
7. [ ] BD actualizada: status = "active"
8. [ ] Email de confirmación enviado
9. [ ] Dashboard muestra "Suscripción activa"

#### ✅ Flujo: Trial Expiring
1. [ ] Día 25: Cron job envía "Trial expiring" email
2. [ ] Usuario ve recordatorio
3. [ ] Click CTA → Checkout
4. [ ] Completa pago
5. [ ] Suscripción activa

#### ✅ Flujo: Trial Expired (No payment)
1. [ ] Día 30: Cron job envía "Trial expired" email
2. [ ] BD actualizada: status = "completed"
3. [ ] Dashboard muestra "Plan gratis activo"
4. [ ] Features limitadas activadas

---

### F. Testing Responsive + Mobile

#### ✅ Breakpoints
- [ ] Mobile (375px - iPhone SE): OK
- [ ] Mobile (414px - iPhone 12): OK
- [ ] Tablet (768px - iPad): OK
- [ ] Desktop (1024px): OK
- [ ] Desktop XL (1440px): OK

#### ✅ Mobile-specific
- [ ] PricingCard: 1 columna, no scale
- [ ] Buttons: Altura mínima 44px (tap target)
- [ ] Text: Legible sin zoom
- [ ] Images: No overflow
- [ ] Payment icons: Visibles y proporcionales

---

### G. Testing Performance

#### ✅ Lighthouse
- [ ] Performance: > 90
- [ ] Accessibility: > 90
- [ ] Best Practices: > 90
- [ ] SEO: > 90

#### ✅ Load Time
- [ ] Homepage: < 3s
- [ ] Signup: < 2s
- [ ] Pricing pages: < 2s
- [ ] API endpoints: < 500ms

#### ✅ Bundle Size
- [ ] Landing-next: < 150KB (gzip)
- [ ] No unused dependencies
- [ ] Tree-shaking funcionando

---

### H. Testing Security

#### ✅ Frontend
- [ ] CSRF tokens en forms
- [ ] No secrets hardcodeados
- [ ] HTTPS en todos los links externos
- [ ] Content Security Policy headers

#### ✅ Backend
- [ ] Rate limiting activo en /auth/signup
- [ ] Input validation en todos los endpoints
- [ ] SQL injection protection (Supabase)
- [ ] JWT expiration configurado
- [ ] CORS headers correctos

#### ✅ Data
- [ ] Passwords hasheados en BD
- [ ] Sensible data no en logs
- [ ] Payment info en MP (no en BD)
- [ ] Audit logs registran acciones

---

### I. Testing de Errores

#### ✅ Error Handling - Frontend
- [ ] Network error → "Error de conexión. Reintenta"
- [ ] 400 error → Muestra mensaje específico
- [ ] 401 error → Redirecciona a login
- [ ] 500 error → "Error servidor. Contacta soporte"

#### ✅ Error Handling - Backend
- [ ] Invalid JSON → 400
- [ ] Missing auth → 401
- [ ] Not found → 404
- [ ] Conflict (email exists) → 409
- [ ] Server error → 500 + logs

---

## 🧩 Testing Scripts

### Script 1: Visual Testing (Manual)
```bash
# 1. Start landing-next dev server
cd landing-next
npm run dev
# Open http://localhost:3100

# 2. Test each page
- http://localhost:3100/
- http://localhost:3100/families
- http://localhost:3100/schools
- http://localhost:3100/enterprise

# 3. Check responsive
- Dev Tools → Toggle device toolbar (F12)
- Test 375px, 768px, 1024px, 1440px
```

### Script 2: API Testing (Automated)
```bash
# Run in server directory
cd server

# Test signup
npm run test:api:signup

# Test plans
npm run test:api:plans

# Test checkout
npm run test:api:checkout

# All tests
npm run test:api
```

### Script 3: Lighthouse Testing
```bash
# Install lighthouse CLI
npm install -g @lhci/cli@0.11.x

# Run audit
lhci autorun --config=lighthouserc.json
```

### Script 4: End-to-End Testing
```bash
# Run E2E with Playwright
cd landing-next
npm run test:e2e

# Specific test
npm run test:e2e -- --grep "signup flow"

# Headless mode
npm run test:e2e -- --headed=false
```

---

## 📊 Matriz de Decisión

| Componente | Tipo | Status | Blocker |
|-----------|------|--------|---------|
| Gradientes | Visual | ✅ | NO |
| Social Proof | Visual | ✅ | NO |
| Backend API | Funcional | ✅ | SÍ (crítico) |
| Email System | Funcional | ⏳ | SÍ (próximo) |
| PricingCard | Funcional | ✅ | NO |
| Flujo Signup | Integración | ⏳ | SÍ (crítico) |
| Flujo Trial→Pago | Integración | ⏳ | SÍ (crítico) |
| Responsive | Performance | ✅ | NO |

**Requisitos para Deploy:**
1. ✅ Backend API funciona
2. ⏳ Flujo signup→pago completo
3. ⏳ Emails se envían correctamente
4. ✅ Responsive en mobile

---

## 🚀 Plan de Ejecución (2h)

### Hora 0-30min: Setup
- [ ] Levantar landing-next dev server
- [ ] Levantar server backend dev
- [ ] Conectar a BD staging
- [ ] Conectar a MP test mode

### Hora 30-60min: Testing Manual
- [ ] Visual: Verificar todas las páginas
- [ ] Responsive: Mobile (375, 768, 1024)
- [ ] Signup flow: Email → Password → Submit
- [ ] Pricing: Click botones, verificar URLs

### Hora 60-90min: Testing API
- [ ] POST /signup: Crear usuario
- [ ] GET /plans: Obtener planes
- [ ] POST /checkout: Crear subscription
- [ ] Verificar BD: User + Subscription creados

### Hora 90-120min: Integración Completa
- [ ] Flujo end-to-end: Signup → Checkout → MP → Webhook
- [ ] Emails: Verificar templates en logs
- [ ] Performance: Lighthouse audit
- [ ] Errores: Test edge cases

---

## ✅ Criterios de Éxito

### P1 COMPLETADA SI:
1. ✅ Todas las 6 tareas anteriores funcionan
2. ✅ Flujo signup → trial → pago sin errores
3. ✅ Emails se envían en formato correcto
4. ✅ Responsive en desktop (1024+) y mobile (375+)
5. ✅ Performance: Lighthouse > 85
6. ✅ No errores críticos en console
7. ✅ Rate limiting no bloquea requests

### Conversión Meta:
```
+15% (gradientes)
+20% (social proof)
+100% (API habilitada)
_____________
= +135% teórico
  pero conservador
= +70% realista (meta)
```

---

## 📝 Checklist Final

- [ ] Todos los endpoints responden sin error
- [ ] BD tiene datos correctos (users, subscriptions)
- [ ] Emails en templates correctamente formateados
- [ ] No hay warnings en browser console
- [ ] Responsive funciona en todos los breakpoints
- [ ] Lighthouseaudit > 85 en todas las métricas
- [ ] No secrets expuestos en código
- [ ] Rate limiting funciona
- [ ] Audit logs registran acciones
- [ ] Documentación completada

---

## 🎯 Próximo Paso: Deploy

Una vez que pase todo el testing:

1. **Staging Deploy:**
   - Railway staging
   - Supabase staging DB
   - Mercado Pago test account

2. **Production Ready:**
   - Crear tabla subscriptions en prod
   - Configurar SMTP (SendGrid)
   - Activar cron job
   - Configurar Mercado Pago production keys

3. **Go-Live:**
   - Deploy a prod
   - Monitor primeros usuarios
   - Verificar emails se envían
   - Track conversión real

---

## 📞 Support

Si algo falla durante testing:

1. Check logs: `server/.logs/`
2. Check BD: `Supabase Dashboard → SQL Editor`
3. Check MP: `MP Dashboard → Webhooks`
4. Check email: `server/.logs/email`

*P1 Testing ready: Agosto 19, 2026*
