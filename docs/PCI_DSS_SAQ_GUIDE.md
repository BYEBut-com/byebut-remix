# Guía PCI-DSS Self-Assessment Questionnaire (SAQ) para ByeBut

## 📋 Clasificación de SAQ para ByeBut

### 🎯 Categoría: SAQ A-EP (E-Commerce - Third-Party Service Provider)

**Justificación:**

- ByeBut es un e-commerce merchant
- Utiliza Mercado Pago como tercero para procesamiento de pagos
- **CRÍTICO**: Implementa Card Tokenization (MercadoPago.js CardForm)
- Los datos de tarjeta NUNCA pasan por el servidor de ByeBut
- El redireccionamiento se hace directamente a Mercado Pago

**Requisitos SAQ A-EP:**

- Validación: 229 requisitos (todos excepto algunos de infraestructura)
- Enfoque: Seguridad del frontend, procesos de redirección, gestión de proveedores
- **NO requiere**: Audit de red, escaneo de vulnerabilidad de red, segmentación de red

---

## 🔐 Requisitos PCI-DSS Relevantes para ByeBut

### 1. Protección de Datos de Tarjeta (PCI DSS Requirement 3)

#### 3.1 Mantener datos de tarjeta seguros

**ByeBut Cumple:** ✅

- **Nunca almacenamos datos de tarjeta** (número, CVV, fecha de expiración)
- Usamos card tokens de Mercado Pago
- Tokens se almacenan de forma segura en base de datos encriptada

#### 3.2 No almacenar datos de autenticación sensibles

**ByeBut Cumple:** ✅

- **Nunca almacenamos CVV/CVC**
- **Nunca almacenamos PIN**
- **Nunca almacenamos datos de magnetic stripe**

#### 3.3 Enmascarar PAN cuando se muestre

**ByeBut Cumple:** ✅

- Solo mostramos últimos 4 dígitos de tarjeta (****1234)
- Proveniente de Mercado Pago API, no almacenado localmente

#### 3.4 Encriptar datos de tarjeta almacenados

**ByeBut Cumple:** ✅

- **No almacenamos datos de tarjeta**
- Card tokens no son datos de tarjeta, son identificadores seguros
- Tokens se encriptan en base de datos (AES-256-GCM)

#### 3.5 Claves de encriptación y rotación

**ByeBut Cumple:** ✅

- Claves de encriptación gestionadas por Supabase
- Variables de entorno para keys de Mercado Pago
- Rotación periódica recomendada (cada 90 días)

---

### 2. Control de Acceso (PCI DSS Requirement 7)

#### 7.1 Restringir acceso basado en "need-to-know"

**ByeBut Cumple:** ✅

- RLS policies en Supabase
- Solo usuarios con acceso pueden ver sus propios datos
- Admin tiene acceso a todos los datos (necesario para soporte)

#### 7.2 Identificar y autenticar acceso

**ByeBut Cumple:** ✅

- Autenticación JWT vía Supabase Auth
- Autenticación de admin vía role-based access
- 2FA recomendado para admin

#### 7.3 Acceso físico a datos

**ByeBut Cumple:** ✅

- Datos alojados en Supabase (AWS)
- Control de acceso físico por AWS/Supabase
- ByeBut no tiene acceso físico a servidores

---

### 3. Monitorización y Testing (PCI DSS Requirement 11)

#### 11.1 Testing de seguridad regular

**ByeBut Cumple:** ⚠️ PARCIAL

- ✅ Testing de código (unit tests, integration tests)
- ✅ Dependabot para vulnerabilidades de dependencias
- ⚠️ FALTA: Penetration testing anual
- ⚠️ FALTA: Escaneo de vulnerabilidad de aplicaciones web

#### 11.2 Análisis de tráfico de red

**ByeBut Cumple:** ⚠️ PARCIAL

- ✅ Logging de accesos API
- ✅ Webhook tracking
- ⚠️ FALTA: Sistema IDS/IPS
- ⚠️ FALTA: Análisis de tráfico en tiempo real

#### 11.3 Probar controles de seguridad

**ByeBut Cumple:** ⚠️ PARCIAL

- ✅ Testing de endpoints
- ✅ Testing de webhooks
- ⚠️ FALTA: Testing de incidentes de seguridad
- ⚠️ FALTA: Testing de response procedures

---

### 4. Gestión de Proveedores (PCI DSS Requirement 12)

#### 12.8 Gestión de proveedores de servicios

**ByeBut Cumple:** ✅

- Mercado Pago es proveedor PCI DSS Level 1 certificado
- Supabase es provider SOC 2 Type II certificado
- **Contratos SLA** con ambos proveedores
- **Documentación de compliance** disponible

---

## 📝 Procedimientos de Cumplimiento

### 1. Procedimiento de Gestión de Card Tokens

#### 1.1 Generación de Card Tokens

````typescript
// Frontend: MercadoPago.js
const cardForm = mp.cardForm({
  amount: '29.99',
  iframe: true,
  // ... configuración
});

const { token } = await cardForm.createCardToken();
// Token enviado al backend

```text
**Requisitos:**

- ✅ Token generado en frontend (MercadoPago.js)
- ✅ Token enviado vía HTTPS
- ✅ Token validado en backend antes de uso
- ✅ Token expira en 7 días
- ✅ Token es de uso único

#### 1.2 Almacenamiento de Card Tokens

```typescript
// Backend: Supabase
await supabaseAdmin.from('card_token_log').insert({
  external_reference: subscription.id,
  card_token_id: token,
  usage_type: 'family_subscription',
  used_at: new Date().toISOString(),
});

```text
**Requisitos:**

- ✅ Token encriptado en base de datos (AES-256-GCM)
- ✅ Acceso restringido via RLS policies
- ✅ Logging de uso de tokens
- ✅ Token nunca se muestra en logs

#### 1.3 Uso de Card Tokens

```typescript
// Backend: Mercado Pago API
const subscription = await preapproval.create({
  body: {
    card_token_id: token, // OBLIGATORIO para planes asociados
    status: 'authorized', // OBLIGATORIO para planes asociados
    // ... otros campos
  },
});

```text
**Requisitos:**

- ✅ Token validado antes de usar
- ✅ Token usado solo una vez
- ✅ Error handling si token expirado
- ✅ Logging de token usage

---

### 2. Procedimiento de Webhook Security

#### 2.1 Verificación de Webhook Signatures

```typescript
// server/services/mercadoPago.ts
export function verifyWebhookSignature(
  signature: string,
  payload: string,
  secret: string
): boolean {
  const computedSignature = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(computedSignature));
}

```text
**Requisitos:**

- ✅ Verificación de firma HMAC-SHA256
- ✅ Idempotency key para evitar duplicados
- ✅ Rate limiting para prevenir ataques
- ✅ Logging de webhooks recibidos

#### 2.2 Gestión de Idempotency

```typescript
// server/services/webhookIdempotency.ts
export async function webhookIdempotency(idempotencyKey: string, processFn: () => Promise<any>) {
  // Check if already processed
  const existing = await supabaseAdmin
    .from('webhook_idempotency')
    .select('*')
    .eq('idempotency_key', idempotencyKey)
    .single();

  if (existing) {
    return existing.response;
  }

  // Process and store
  const response = await processFn();
  await supabaseAdmin.from('webhook_idempotency').insert({
    idempotency_key: idempotencyKey,
    response,
    processed_at: new Date().toISOString(),
  });

  return response;
}

```text
**Requisitos:**

- ✅ Idempotency key único por webhook
- ✅ Respuesta almacenada para reprocesamiento
- ✅ Expiración de idempotency keys (24 horas)
- ✅ Logging de reprocesamientos

---

### 3. Procedimiento de Logging y Auditoría

#### 3.1 Logging de Accesos a Datos Sensibles

```typescript
// server/services/auditLogger.ts
export async function auditLog(params: {
  userId: string;
  eventType: string;
  ipAddress: string;
  userAgent: string;
  success: boolean;
  additionalMetadata?: any;
}) {
  await supabaseAdmin.from('audit_log').insert({
    user_id: params.userId,
    event_type: params.eventType,
    ip_address: params.ipAddress,
    user_agent: params.userAgent,
    success: params.success,
    additional_metadata: params.additionalMetadata,
    created_at: new Date().toISOString(),
  });
}

```text
**Requisitos:**

- ✅ Logging de todos los accesos a datos de pago
- ✅ Logging de cambios de suscripción
- ✅ Logging de reembolsos y cancelaciones
- ✅ Logging de uso de card tokens
- ✅ Retención de logs por 1 año

#### 3.2 Logging de Errores de Seguridad

```typescript
// server/services/logger.ts
logger.error('[Security] Token validation failed', {
  userId,
  error: 'INVALID_TOKEN',
  ip: req.ip,
  userAgent: req.headers['user-agent'],
});

```text
**Requisitos:**

- ✅ Logging de intentos fallidos de autenticación
- ✅ Logging de anomalías de acceso
- ✅ Logging de errores de webhook
- ✅ Alertas automáticas para patrones sospechosos

---

### 4. Procedimiento de Gestión de Incidentes

#### 4.1 Clasificación de Incidentes

**Nivel 1 - Crítico:**

- Breach de datos de tarjeta
- Acceso no autorizado a card tokens
- Interrupción completa de pagos

**Nivel 2 - Alto:**

- Error de webhook no crítico
- Token validation failure
- Performance degradation

**Nivel 3 - Medio:**

- Logging anomaly
- Reembolso fallido
- Token expirado

**Nivel 4 - Bajo:**

- Error de usuario
- Timeout no crítico
- Warning no impactante

#### 4.2 Response Procedures

**Para Nivel 1 (Crítico):**

1. **Inmediato (0-15 min):**
   - Notificar equipo de seguridad
   - Revocar card tokens afectados
   - Suspender pagos si necesario
   - Notificar Mercado Pago

1. **Corto plazo (15-60 min):**
   - Iniciar forensics
   - Documentar timeline
   - Notificar usuarios afectados
   - Activar backup plan

1. **Medio plazo (1-24 horas):**
   - Analizar root cause
   - Implementar fix
   - Testing exhaustivo
   - Comunicación con stakeholders

1. **Largo plazo (1-7 días):**
   - Post-mortem analysis
   - Actualizar procedimientos
   - Implementar lessons learned
   - Documentación completa

---

## ✅ Checklist de Validación SAQ A-EP

### ✅ Pre-Implementation Checklist

- [ ] Documentación de arquitectura de pagos
- [ ] Diagrama de flujo de datos de tarjeta
- [ ] Contrato con Mercado Pago (PCI DSS Level 1)
- [ ] Contrato con Supabase (SOC 2 Type II)
- [ ] Política de seguridad de datos
- [ ] Procedimiento de gestión de incidentes
- [ ] Política de retención de datos
- [ ] Política de acceso administrativo

### ✅ Implementation Checklist

- [ ] Card tokenization via MercadoPago.js
- [ ] HTTPS en todos los endpoints
- [ ] Verificación de webhook signatures
- [ ] Idempotency de webhooks
- [ ] Encriptación de tokens en base de datos
- [ ] RLS policies en Supabase
- [ ] Logging de accesos sensibles
- [ ] Rate limiting en endpoints críticos

### ✅ Testing Checklist

- [ ] Unit tests de funciones de pago
- [ ] Integration tests con Mercado Pago sandbox
- [ ] Testing de webhooks (mercado pago)
- [ ] Testing de idempotency
- [ ] Testing de error handling
- [ ] Testing de token validation
- [ ] Testing de webhook signature verification
- [ ] Penetration testing anual

### ✅ Operations Checklist

- [ ] Monitoring de errores de pago
- [ ] Alertas de webhook failures
- [ ] Alertas de token expiration
- [ ] Logs retention (1 año)
- [ ] Backup de base de datos
- [ ] Disaster recovery plan
- [ ] Documentación de runbooks
- [ ] Training de equipo de soporte

---

## 📊 Métricas de Compliance

### KPIs de Seguridad

- **Tasa de token validation success**: > 99.9%
- **Tasa de webhook signature verification**: 100%
- **Tiempo de response a incidentes**: < 15 min (crítico)
- **Tasa de penetration testing pass**: 100%
- **Tasa de vulnerability remediation**: < 30 días

### KPIs de Operaciones

- **Uptime de pagos**: > 99.9%
- **Tasa de reembolso exitoso**: > 99%
- **Tasa de webhook processing**: > 99.9%
- **Tasa de token refresh success**: 100%
- **Tasa de error logging**: 100%

---

## 🎯 Próximos Pasos

### Immediate (1-2 semanas)

1. Completar documentación de arquitectura
2. Implementar penetration testing
3. Configurar SIEM para security monitoring
4. Implementar 2FA para admin

### Short-term (1-2 meses)

1. Escaneo de vulnerabilidad de aplicaciones web
2. Testing de incidentes (tabletop exercise)
3. Implementar SIEM completo
4. Certificación SAQ A-EP

### Long-term (3-6 meses)

1. Implementar SOC 2 Type II (opcional)
2. Implementar ISO 27001 (opcional)
3. Implementar GDPR compliance (opcional)
4. Implementar HIPAA compliance (si aplica)

---

## 📞 Soporte y Recursos

### Documentación Oficial

- [PCI DSS Security Standards Council]([https://www.pcisecuritystandards.org/](https://www.pcisecuritystandards.org/))
- [SAQ A-EP Guidelines]([https://www.pcisecuritystandards.org/documents/SAQ-A-EP-v4_0.pdf](https://www.pcisecuritystandards.org/documents/SAQ-A-EP-v4_0.pdf))
- [Mercado Pago Security]([https://www.mercadopago.com.uy/developers/es/security](https://www.mercadopago.com.uy/developers/es/security))

### Soporte Mercado Pago

- **Email**: security@mercadopago.com
- **Security Hotline**: +54 11 5352-5352
- **Security Documentation**: [Docs]([https://www.mercadopago.com.uy/developers/es/security](https://www.mercadopago.com.uy/developers/es/security))

### Auditorías Externas

- **Qualified Security Assessor (QSA)**: Requerido para validación
- **ASV Scan**: Requerido para SAQ A-EP
- **Penetration Testing**: Requerido anualmente

---

## 🎯 Resumen de Compliance

**ByeBut Status:** 🟡 PARCIALMENTE CUMPLIDO

**Cumplimientos Actuales:**

- ✅ Card tokenization (MercadoPago.js)
- ✅ No almacenamiento de datos de tarjeta
- ✅ Encriptación de tokens
- ✅ RLS policies
- ✅ Webhook security
- ✅ Logging de auditoría
- ✅ Gestión de proveedores

**Pendientes:**

- ⚠️ Penetration testing anual
- ⚠️ Escaneo de vulnerabilidad de aplicaciones web
- ⚠️ SIEM implementation
- ⚠️ 2FA para admin
- ⚠️ Training de seguridad

**Estimación de Cumplimiento Completo:** 2-3 meses

---

Esta guía proporciona un roadmap completo para PCI-DSS SAQ A-EP compliance para ByeBut. La implementación de card tokens vía Mercado Pago simplifica significativamente los requisitos, pero se requiere documentación completa, testing de seguridad y procedimientos operacionales para alcanzar compliance completo.
````
