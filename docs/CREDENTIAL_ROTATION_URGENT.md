# 🚨 ROTACIÓN URGENTE DE CREDENCIALES

**Fecha:** 19 de Agosto, 2026  
**Motivo:** Secretos expuestos en archivo .env commitado a git  
**Severidad:** CRÍTICA  
**Acción:** INMEDIATA (Rotar dentro de 24h)

---

## 🔴 CREDENCIALES COMPROMETIDAS

Las siguientes credenciales fueron encontradas hardcodeadas en el repositorio y DEBEN ser rotadas inmediatamente:

### 1. SUPABASE (CRÍTICO)

```
URL: https://bcnlkieshcjseyyqnrwx.supabase.co
SERVICE_ROLE_KEY: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
ANON_KEY: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
DB_PASSWORD: 5HmpA2HNxtVQb
```

**ACCIÓN INMEDIATA:**

1. Ir a Supabase Dashboard → Settings → API
2. Regenerar Service Role Key
3. Regenerar Anon Key
4. Cambiar password de base de datos
5. Verificar logs de acceso por actividad sospechosa

### 2. MERCADO PAGO (CRÍTICO)

```
ACCESS_TOKEN: APP_USR-7172391609550199-060915-fa76d12e526e0dfd85c3a1743b00f19c-1373442311
PUBLIC_KEY: APP_USR-4ed9b8c9-9cbb-4516-be76-60743a872ead
```

**ACCIÓN INMEDIATA:**

1. Ir a Mercado Pago Dashboard → Developers → Credentials
2. Regenerar Access Token
3. Regenerar Public Key
4. Verificar transacciones por actividad no autorizada
5. Configurar alertas de seguridad

### 3. CLOUDFLARE R2 (CRÍTICO)

```
ACCESS_KEY_ID: 12dd9295fe6f637d9bb19b9cdeeca51c
SECRET_ACCESS_KEY: 600ec662a11fc399853ff3e7613fa1435c82443f2c423d432bbb37d22bc740ad
API_TOKEN: cfat_SzDyxTDESUq87HP1ULlYNV7dpAy3hU9GFRokCxFUe33d2dd9
```

**ACCIÓN INMEDIATA:**

1. Ir a Cloudflare Dashboard → R2 → Manage R2 API tokens
2. Revocar token comprometido
3. Crear nuevo R2 token con permisos mínimos
4. Verificar logs de acceso al bucket

### 4. TWILIO (ALTO)

```
ACCOUNT_SID: AC7a2b8202a4f7c3a4991757f834475819
AUTH_TOKEN: 2adf0a565fed7ea0811aa497d73a7b9d
API_KEY: SK2d95260b6b552c54432db0eb96740807
```

**ACCIÓN INMEDIATA:**

1. Ir a Twilio Console → Account → API Keys
2. Revocar API Key comprometida
3. Regenerar Auth Token
4. Verificar uso de SMS/llamadas por actividad no autorizada

---

## ✅ CREDENCIALES YA CORREGIDAS

### JWT_SECRET

- ❌ **Anterior (DÉBIL):** `FYHGB_ATPQbdzJVBXV01nTZq17Vy51oJxZsDr9cMQ0` (43 chars)
- ✅ **Nuevo (SEGURO):** `RPcgTFwG6flq6x2I6U7R6EkOP5HbPveaPcYzWJ1Sx0vqXaCM5L9tbZBAUzrZ-QaW` (64 chars)

### ENCRYPTION_KEY

- ✅ **Regenerado:** `373e1193ba1b952a91bd3f3c52770eed79342328c7ae8cfb52eaa3d42cda83bc`

### SESSION_SECRET

- ✅ **Regenerado:** `491b1517f83447287783aaf75f93a66f`

---

## 📋 CHECKLIST DE ROTACIÓN

### Prioridad 1 (INMEDIATA - Próximas 4 horas)

- [ ] Supabase: Regenerar Service Role Key
- [ ] Supabase: Regenerar Anon Key
- [ ] Supabase: Cambiar DB password
- [ ] Mercado Pago: Regenerar Access Token
- [ ] Mercado Pago: Regenerar Public Key
- [ ] Cloudflare: Revocar y regenerar R2 tokens
- [ ] Twilio: Revocar y regenerar API keys

### Prioridad 2 (Próximas 24 horas)

- [ ] Verificar logs de Supabase por acceso no autorizado
- [ ] Verificar transacciones de Mercado Pago
- [ ] Verificar uso de Cloudflare R2
- [ ] Verificar uso de Twilio SMS/calls
- [ ] Configurar Sendgrid API key real
- [ ] Configurar alertas de seguridad en todos los servicios

### Prioridad 3 (Próximos 7 días)

- [ ] Auditoría completa de accesos
- [ ] Implementar rotación automática de secrets
- [ ] Configurar monitoring de seguridad
- [ ] Documentar proceso de rotación
- [ ] Entrenamiento del equipo en manejo de secrets

---

## 🛡️ PREVENCIÓN FUTURA

### 1. Git Hooks

Instalar pre-commit hook para detectar secrets:

```bash
# .husky/pre-commit
npm run validate:security
```

### 2. Secrets Management

- ✅ Usar Railway secrets para producción
- ✅ Usar GitHub Secrets para CI/CD
- ✅ Nunca commitear .env a git
- ✅ Usar .env.example con placeholders

### 3. Monitoring

- Configurar alertas de acceso sospechoso
- Logs de auditoría activados
- Monitoring de uso de APIs
- Rotación programada cada 90 días

---

## 🚀 COMANDOS RAILWAY ACTUALIZADOS

Después de rotar las credenciales, usar estos comandos:

```bash
# Supabase (nuevas credenciales)
railway variables set SUPABASE_URL="https://tu-nuevo-proyecto.supabase.co"
railway variables set SUPABASE_SERVICE_ROLE_KEY="tu-nuevo-service-role-key"
railway variables set SUPABASE_ANON_KEY="tu-nuevo-anon-key"

# JWT Secrets (ya actualizados)
railway variables set JWT_SECRET="RPcgTFwG6flq6x2I6U7R6EkOP5HbPveaPcYzWJ1Sx0vqXaCM5L9tbZBAUzrZ-QaW"
railway variables set SESSION_SECRET="491b1517f83447287783aaf75f93a66f"
railway variables set ENCRYPTION_KEY="373e1193ba1b952a91bd3f3c52770eed79342328c7ae8cfb52eaa3d42cda83bc"

# Mercado Pago (nuevas credenciales)
railway variables set MERCADOPAGO_ACCESS_TOKEN="tu-nuevo-access-token"
railway variables set MERCADOPAGO_PUBLIC_KEY="tu-nuevo-public-key"

# Cloudflare R2 (nuevas credenciales)
railway variables set R2_ACCESS_KEY_ID="tu-nuevo-access-key"
railway variables set R2_SECRET_ACCESS_KEY="tu-nuevo-secret-key"

# Sendgrid (configurar real)
railway variables set SENDGRID_API_KEY="SG.tu-api-key-real"
```

---

## ⏰ TIMELINE

| Tiempo       | Acción                      | Estado         |
| ------------ | --------------------------- | -------------- |
| **0-4h**     | Rotar credenciales críticas | 🔄 EN PROGRESO |
| **4-24h**    | Verificar logs y actividad  | ⏳ PENDIENTE   |
| **1-7 días** | Implementar prevención      | ⏳ PENDIENTE   |
| **Ongoing**  | Monitoring continuo         | ⏳ PENDIENTE   |

---

## 🆘 CONTACTOS DE EMERGENCIA

**Si detectas acceso no autorizado:**

1. **Supabase Support:** support@supabase.com
2. **Mercado Pago Security:** security@mercadopago.com
3. **Cloudflare Security:** abuse@cloudflare.com
4. **Twilio Security:** security@twilio.com

**Reportar inmediatamente:**

- Transacciones no autorizadas
- Accesos desde IPs sospechosas
- Uso anómalo de recursos
- Cambios no autorizados en configuración

---

**URGENTE:** Esta rotación debe completarse ANTES de las 23:59 del 19 de Agosto 2026.

**Responsable:** Equipo DevOps / Security  
**Verificación:** npm run validate:security debe pasar sin errores
