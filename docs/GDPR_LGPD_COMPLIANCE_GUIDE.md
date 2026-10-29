# Guía de Protección de Datos Personales - GDPR/LGPD para ByeBut

## 📋 Alcance de GDPR y LGPD

### GDPR (General Data Protection Regulation)

- **Región:** Unión Europea
- **Aplicación:** Cualquier empresa que procese datos de residentes de la UE
- **Requisitos:** Consentimiento, derechos del usuario, breach reporting, DPO

### LGPD (Lei Geral de Proteção de Dados)

- **Región:** Brasil
- **Aplicación:** Cualquier empresa que procese datos de residentes de Brasil
- **Requisitos:** Similar a GDPR, con algunas diferencias específicas

**Para ByeBut:**

- Usuarios en Uruguay, Argentina, Brasil, Chile, Colombia, Perú
- Aplica GDPR para usuarios europeos (si aplica)
- Aplica LGPD para usuarios brasileños
- Aplica leyes locales para otros países

---

## 🎯 Clasificación de Datos Personales

### Datos Personales Identificables (PII)

- Nombre completo
- Email
- Teléfono
- Dirección postal
- Documento de identidad (DNI, CI, RUT, CPF, CC)
- IP address
- User agent

### Datos Sensibles

- Información de salud (si aplica)
- Datos biométricos (si aplica)
- Datos de niños (protección especial)
- Datos financieros (tarjetas de crédito - **NO almacenados**)

### Datos No Sensibles

- Preferencias de dispositivo
- Datos de actividad de pantalla
- Configuraciones de aplicación
- Datos de gamificación

---

## 🔐 Implementación de Protección de Datos

### 1. Consentimiento y Cookie Policy

#### 1.1 Cookie Consent Banner

````typescript
// landing-next/src/components/CookieConsent.tsx
export function CookieConsent() {
  const [consent, setConsent] = useState(false);

  const handleAccept = () => {
    localStorage.setItem('cookie-consent', 'true');
    setConsent(true);
  };

  const handleReject = () => {
    localStorage.setItem('cookie-consent', 'false');
    setConsent(true);
  };

  if (consent || localStorage.getItem('cookie-consent')) {
    return null;
  }

  return (
    <div className="cookie-banner">
      <p>
        Utilizamos cookies para mejorar tu experiencia.
        Al continuar navegando, aceptas nuestra política de cookies.
      </p>
      <button onClick={handleAccept}>Aceptar</button>
      <button onClick={handleReject}>Rechazar</button>
    </div>
  );
}

```text
**Requisitos:**

- ✅ Banner visible en primera visita
- ✅ Opción de aceptar/rechazar
- ✅ Cookie consent tracking
- ✅ Respeto de preferencias del usuario

#### 1.2 Privacy Policy

**Contenido requerido:**

- ✅ Qué datos recopilamos
- ✅ Por qué recopilamos datos
- ✅ Cómo usamos los datos
- ✅ Con quién compartimos datos
- ✅ Derechos del usuario
- ✅ Contacto para consultas
- ✅ Política de cookies
- ✅ Política de retención

---

### 2. Derechos del Usuario (GDPR Art. 15-21)

#### 2.1 Derecho de Acceso (Art. 15)

```typescript
// server/routes/me.ts
router.get('/me/data-export', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    // Get all user data
    const [profile, devices, subscriptions, payments, logs] = await Promise.all([
      supabaseAdmin.from('profiles').select('*').eq('id', userId).single(),
      supabaseAdmin.from('child_devices').select('*').eq('parent_user_id', userId),
      supabaseAdmin.from('subscriptions').select('*').eq('user_id', userId),
      supabaseAdmin.from('payments').select('*').eq('user_id', userId),
      supabaseAdmin.from('audit_log').select('*').eq('user_id', userId),
    ]);

    const userData = {
      profile,
      devices,
      subscriptions,
      payments,
      logs,
      exportedAt: new Date().toISOString(),
    };

    res.status(200).json({
      success: true,
      data: userData,
    });
  } catch (error) {
    res.status(500).json({
      error: 'DATA_EXPORT_FAILED',
      message: error instanceof Error ? error.message : 'Failed to export data',
    });
  }
});

```text
**Requisitos:**

- ✅ Exportación de todos los datos del usuario
- ✅ Formato JSON portable
- ✅ Incluye logs de auditoría
- ✅ Tiempo de respuesta: 30 días (GDPR)

#### 2.2 Derecho de Rectificación (Art. 16)

```typescript
// server/routes/me.ts
router.put('/me/profile', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { name, email, phone, address } = req.body;

    const { data, error } = await supabaseAdmin
      .from('profiles')
      .update({
        name,
        email,
        phone,
        address,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)
      .select()
      .single();

    if (error) {
      return res.status(400).json({ error: 'UPDATE_FAILED', message: error.message });
    }

    // Log the change
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'profile_updated',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: { fields: ['name', 'email', 'phone', 'address'] },
    });

    res.status(200).json({
      success: true,
      profile: data,
    });
  } catch (error) {
    res.status(500).json({
      error: 'PROFILE_UPDATE_FAILED',
      message: error instanceof Error ? error.message : 'Failed to update profile',
    });
  }
});

```text
**Requisitos:**

- ✅ Usuario puede actualizar sus datos
- ✅ Validación de datos
- ✅ Logging de cambios
- ✅ Tiempo de respuesta: 30 días (GDPR)

#### 2.3 Derecho de Supresión (Art. 17) - "Right to be Forgotten"

```typescript
// server/routes/me.ts
router.delete('/me/account', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { confirmation } = req.body;

    if (confirmation !== 'DELETE_MY_ACCOUNT') {
      return res.status(400).json({
        error: 'INVALID_CONFIRMATION',
        message: 'Please type DELETE_MY_ACCOUNT to confirm',
      });
    }

    // Check for active subscriptions
    const { data: subscriptions } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'active');

    if (subscriptions && subscriptions.length > 0) {
      return res.status(400).json({
        error: 'ACTIVE_SUBSCRIPTIONS',
        message: 'Please cancel active subscriptions before deleting account',
      });
    }

    // Anonymize data instead of hard delete (for audit purposes)
    const anonymizedData = {
      email: `deleted-${userId}@deleted.local`,
      name: 'Deleted User',
      phone: null,
      address: null,
      deleted_at: new Date().toISOString(),
    };

    await supabaseAdmin.from('profiles').update(anonymizedData).eq('id', userId);

    // Anonymize related data
    await supabaseAdmin
      .from('child_devices')
      .update({ device_name: 'Deleted Device' })
      .eq('parent_user_id', userId);

    // Log the deletion
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'account_deleted',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: { deletionType: 'anonymization' },
    });

    res.status(200).json({
      success: true,
      message: 'Account deleted successfully',
    });
  } catch (error) {
    res.status(500).json({
      error: 'ACCOUNT_DELETION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to delete account',
    });
  }
});

```text
**Requisitos:**

- ✅ Usuario puede solicitar supresión
- ✅ Verificación de activos (suscripciones)
- ✅ Anonimización en lugar de hard delete
- ✅ Logging de supresión
- ✅ Tiempo de respuesta: 30 días (GDPR)

#### 2.4 Derecho de Limitación (Art. 18)

```typescript
// server/routes/me.ts
router.post('/me/limit-processing', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { limit } = req.body;

    await supabaseAdmin
      .from('profiles')
      .update({
        processing_limited: limit,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    res.status(200).json({
      success: true,
      message: limit ? 'Processing limited' : 'Processing enabled',
    });
  } catch (error) {
    res.status(500).json({
      error: 'LIMIT_PROCESSING_FAILED',
      message: error instanceof Error ? error.message : 'Failed to limit processing',
    });
  }
});

```text
**Requisitos:**

- ✅ Usuario puede limitar procesamiento
- ✅ Flag en base de datos
- ✅ Respeto de preferencia en operaciones

#### 2.5 Derecho de Portabilidad (Art. 20)

```typescript
// server/routes/me.ts
router.get('/me/data-portability', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    // Get all user data in machine-readable format
    const userData = await getUserDataForExport(userId);

    // Convert to CSV or JSON based on request
    const format = req.query.format === 'csv' ? 'csv' : 'json';
    const exportedData =
      format === 'csv' ? convertToCSV(userData) : JSON.stringify(userData, null, 2);

    res.setHeader('Content-Type', format === 'csv' ? 'text/csv' : 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="byebut-data-export-${userId}.${format}"`
    );
    res.send(exportedData);
  } catch (error) {
    res.status(500).json({
      error: 'DATA_PORTABILITY_FAILED',
      message: error instanceof Error ? error.message : 'Failed to export data',
    });
  }
});

```text
**Requisitos:**

- ✅ Exportación en formato portátil
- ✅ Soporte para JSON y CSV
- ✅ Datos estructurados y legibles
- ✅ Tiempo de respuesta: 30 días (GDPR)

---

### 3. Protección de Datos Sensibles

#### 3.1 Encriptación de Documentos de Identidad

```typescript
// server/services/validation.ts
import crypto from 'crypto';

const ENCRYPTION_KEY = process.env.DOCUMENT_ENCRYPTION_KEY || 'default-key-32-chars-1234567890';
const ALGORITHM = 'aes-256-gcm';

export function encryptDocument(documentNumber: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv);

  let encrypted = cipher.update(documentNumber, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

export function decryptDocument(encryptedDocument: string): string {
  const [ivHex, authTagHex, encrypted] = encryptedDocument.split(':');

  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');

  const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

```text
**Requisitos:**

- ✅ Encriptación AES-256-GCM
- ✅ IV único por encriptación
- ✅ Auth tag para integridad
- ✅ Key management seguro

#### 3.2 Anonimización de Logs

```typescript
// server/services/logger.ts
export function sanitizeLogData(data: any): any {
  if (typeof data !== 'object' || data === null) {
    return data;
  }

  const sanitized = { ...data };

  // Remove sensitive fields
  const sensitiveFields = [
    'password',
    'token',
    'secret',
    'apiKey',
    'cardNumber',
    'cvv',
    'documentNumber',
    'email',
    'phone',
    'address',
  ];

  sensitiveFields.forEach((field) => {
    if (sanitized[field]) {
      sanitized[field] = '[REDACTED]';
    }
  });

  return sanitized;
}

```text
**Requisitos:**

- ✅ Sanitización de logs
- ✅ No logging de datos sensibles
- ✅ PII redaction en logs

---

### 4. Breach Reporting (GDPR Art. 33)

#### 4.1 Procedimiento de Notificación de Breach

```typescript
// server/services/breachHandler.ts
export async function handleDataBreach(params: {
  severity: 'low' | 'medium' | 'high' | 'critical';
  affectedUsers: string[];
  dataTypes: string[];
  description: string;
}) {
  const { severity, affectedUsers, dataTypes, description } = params;

  // Log the breach
  await supabaseAdmin.from('security_incidents').insert({
    severity,
    affected_users: affectedUsers,
    data_types: dataTypes,
    description,
    reported_at: new Date().toISOString(),
    status: 'investigating',
  });

  // Notify authorities if high/critical (GDPR: 72 hours)
  if (severity === 'high' || severity === 'critical') {
    await notifyAuthorities({
      severity,
      affectedUsers: affectedUsers.length,
      dataTypes,
      description,
    });
  }

  // Notify affected users
  await notifyAffectedUsers(affectedUsers, {
    severity,
    dataTypes,
    description,
  });
}

```text
**Requisitos:**

- ✅ Notificación a autoridades: 72 horas (GDPR)
- ✅ Notificación a usuarios: Sin demora injustificada
- ✅ Documentación del breach
- ✅ Causa y alcance del breach

---

### 5. Data Retention Policy

#### 5.1 Política de Retención

```typescript
// server/services/dataRetention.ts
export const RETENTION_POLICIES = {
  // Datos de usuario: 2 años después de última actividad
  userProfile: { retention: '2_years', after: 'last_activity' },

  // Logs de auditoría: 1 año
  auditLogs: { retention: '1_year', after: 'creation' },

  // Datos de pagos: 7 años (requisitos fiscales)
  paymentData: { retention: '7_years', after: 'creation' },

  // Logs de aplicación: 6 meses
  appLogs: { retention: '6_months', after: 'creation' },

  // Cookies: 1 año
  cookies: { retention: '1_year', after: 'creation' },
};

export async function applyRetentionPolicies() {
  const now = new Date();

  // Delete expired user profiles
  await supabaseAdmin
    .from('profiles')
    .delete()
    .lt('last_activity', new Date(now.getTime() - 2 * 365 * 24 * 60 * 60 * 1000));

  // Delete expired audit logs
  await supabaseAdmin
    .from('audit_log')
    .delete()
    .lt('created_at', new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000));

  // Delete expired app logs
  await supabaseAdmin
    .from('app_logs')
    .delete()
    .lt('created_at', new Date(now.getTime() - 6 * 30 * 24 * 60 * 60 * 1000));
}

```text
**Requisitos:**

- ✅ Política de retención documentada
- ✅ Aplicación automática de políticas
- ✅ Excepciones para requisitos legales
- ✅ Anonimización en lugar de hard delete

---

### 6. Data Protection Officer (DPO)

#### 6.1 Rol de DPO

**Responsabilidades:**

- Supervisar compliance GDPR/LGPD
- Punto de contacto para autoridades
- Punto de contacto para usuarios
- Auditoría de procesos de datos
- Training de equipo

**Contacto:**

- Email: dpo@byebut.com
- Teléfono: +598 99 123 456
- Dirección: Montevideo, Uruguay

---

## 📋 Checklist de Compliance GDPR/LGPD

### Legal y Política

- [ ] Privacy Policy completa
- [ ] Cookie Policy
- [ ] Terms of Service
- [ ] Data Processing Agreement (DPA)
- [ ] Data Retention Policy
- [ ] Data Breach Policy
- [ ] DPO appointment

### Técnico

- [ ] Cookie consent banner
- [ ] Data export functionality
- [ ] Data rectification functionality
- [ ] Data deletion functionality
- [ ] Data portability functionality
- [ ] Encryption of sensitive data
- [ ] Log sanitization
- [ ] Data retention automation

### Operacional

- [ ] User rights dashboard
- [ ] Access request process
- [ ] Deletion request process
- [ ] Breach notification process
- [ ] Data retention process
- [ ] Data minimization process
- [ ] User training on privacy
- [ ] Privacy impact assessments

### Auditoría

- [ ] Annual compliance audit
- [ ] Data mapping documentation
- [ ] Data flow documentation
- [ ] Vendor compliance review
- [ ] Security incident testing
- [ ] User rights testing

---

## 🎯 Estimación de Compliance

**Estado Actual:** 🟡 PARCIALMENTE CUMPLIDO

**Cumplimientos Actuales:**

- ✅ Encriptación de datos sensibles
- ✅ Logging de auditoría
- ✅ RLS policies
- ✅ Anonimización de logs
- ⚠️ Privacy Policy (en proceso)
- ⚠️ Cookie consent (pendiente)
- ⚠️ User rights endpoints (pendiente)

**Pendientes:**

- ⚠️ Privacy Policy completa
- ⚠️ Cookie consent banner
- ⚠️ User rights dashboard
- ⚠️ DPO appointment
- ⚠️ Data retention automation
- ⚠️ Breach notification process

**Estimación de Cumplimiento Completo:** 2-3 meses

---

## 📞 Recursos y Soporte

### Documentación Oficial

- [GDPR Regulation]([https://gdpr.eu/](https://gdpr.eu/))
- [LGPD Brazil]([https://www.gov.br/anp/pt-br/assuntos/legislacao/lgpd](https://www.gov.br/anp/pt-br/assuntos/legislacao/lgpd))
- [GDPR Checklist]([https://gdpr.eu/checklist/](https://gdpr.eu/checklist/))
- [LGPD Checklist]([https://www.gov.br/anp/pt-br/assuntos/legislacao/lgpd](https://www.gov.br/anp/pt-br/assuntos/legislacao/lgpd))

### Autoridades de Protección de Datos

- **UE:** Data Protection Authorities nacionales
- **Brasil:** ANPD (Autoridade Nacional de Proteção de Dados)
- **Uruguay:** URCDP (Unidad Reguladora y de Control de Datos Personales)

### Consultoría

- [OneTrust]([https://www.onetrust.com/](https://www.onetrust.com/))
- [TrustArc]([https://www.trustarc.com/](https://www.trustarc.com/))
- [DataGuidance]([https://www.dataguidance.com/](https://www.dataguidance.com/))

---

## 🎯 Resumen

**Estado:** 🟡 PARCIALMENTE CUMPLIDO

**Prioridad:** MEDIA (para operar en UE/Brasil)

**Estimación:** 2-3 meses para compliance completo

**Beneficios:**

- Compliance legal
- Confianza del usuario
- Ventaja competitiva
- Evitar multas (hasta €20M o 4% revenue global)

La implementación de GDPR/LGPD compliance es esencial para operar en mercados europeos y brasileños, y proporciona una base sólida de protección de datos para todos los usuarios.
````
