# Política de Protección de Datos de Menores - ByeBut Remix

**Fecha:** 2026-08-17
**Versión:** 1.0
**Regulaciones Aplicables:** COPPA (EE.UU.), GDPR Art. 8 (UE), LGPD (Brasil)

---

## 1. Objetivo

Esta política establece los estándares y procedimientos para la protección, retención y borrado de datos de menores de edad en ByeBut Remix, asegurando cumplimiento con COPPA, GDPR y LGPD.

---

## 2. Alcance

Esta política aplica a:

- Todos los usuarios menores de 18 años
- Datos personales recopilados de menores
- Padres/tutores legales que gestionan cuentas de menores
- Procesos de retención y borrado de datos
- Auditoría y monitoreo de compliance

---

## 3. Definiciones

### 3.1 Menor

- **COPPA:** Menor de 13 años
- **GDPR Art. 8:** Menor de 16 años (puede variar por estado miembro a 13-15)
- **LGPD:** Menor de 12 años
- **ByeBut Remix:** Aplica el estándar más estricto (13 años mínimo)

### 3.2 Datos Personales de Menores

Cualquier información que identifique o pueda identificar a un menor:

- Nombre, fecha de nacimiento, email
- Información de ubicación
- Datos de uso de dispositivos
- Información de padres/tutores
- Metadatos de actividad

### 3.3 Consentimiento Parental Verificable

Proceso por el cual un padre/tutor legal autoriza explícitamente la recopilación y uso de datos de su hijo, con verificación de identidad.

---

## 4. Recolección de Datos

### 4.1 Onboarding Obligatorio

**Requisito:** `birthDate` es OBLIGATORIO durante el registro

````typescript
// Validación en /api/auth/register
{
  email: string,
  password: string,
  birthDate: string, // OBLIGATORIO - ISO 8601 format
  displayName?: string
}

```text
### 4.2 Validación de Edad

- **Edad mínima:** 13 años (COPPA)
- **Edad adulta:** 18 años (GDPR Art. 8)
- **Cálculo preciso:** Considera mes y día, no solo año

```typescript
const MINIMUM_AGE = 13; // COPPA
const ADULT_AGE = 18; // GDPR Art. 8

if (age < MINIMUM_AGE) {
  // Rechazar registro - COPPA violation
  return 403;
}

if (age < ADULT_AGE) {
  // Requerir consentimiento parental
  requiresParentalConsent = true;
}

```text
### 4.3 Flujo para Menores (13-17 años)

1. **Registro:** Usuario ingresa `birthDate`
2. **Detección:** Sistema identifica al usuario como menor
3. **Bloqueo:** Features sensibles bloqueadas
4. **Prompt:** Sistema solicita consentimiento parental
5. **Verificación:** Padre/tutor completa flujo de verificación
6. **Activación:** Features desbloqueadas tras consentimiento

---

## 5. Consentimiento Parental

### 5.1 Métodos de Verificación

- **Email verification:** Verificación básica (nivel 1)
- **Phone verification:** SMS + validación (nivel 2)
- **Digital signature:** Firma electrónica (nivel 3)
- **Identity verification:** KYC completo (nivel 4 - recomendado COPPA)

### 5.2 Flujo de Consentimiento

```typescript
// 1. Usuario menor solicita consentimiento
POST /api/age-verification/parental-consent/request
{
  parentEmail: string,
  parentName: string,
  consentMethod: 'digital_signature' | 'email_verification' | 'phone_verification' | 'identity_verification'
}

// 2. Padre recibe enlace/token de verificación
// 3. Padre completa verificación
POST /api/age-verification/parental-consent/verify
{
  token: string
}

// 4. Sistema valida y activa features

```text
### 5.3 Renovación de Consentimiento

- **Período de validez:** 1-2 años (configurable)
- **Alerta:** 30 días antes de expiración
- **Re-verificación:** Volver a validar identidad del padre

---

## 6. Políticas de Retención

### 6.1 Categorías de Retención

| Política            | Descripción                       | Período                 | Aplicación           |
| ------------------- | --------------------------------- | ----------------------- | -------------------- |
| `standard`          | Retención estándar de adultos     | Hasta 18 años           | Usuarios ≥18         |
| `minor_extended`    | Retención extendida para menores  | Hasta 19 años           | Menores 13-17        |
| `parent_controlled` | Control parental de retención     | Configurable por padres | A elección de padres |
| `legal_hold`        | Retención por requerimiento legal | Indefinido              | Orden judicial       |

### 6.2 Cálculo Automático

```sql
-- Trigger automático en registro
IF is_minor = TRUE THEN
  data_retention_policy = 'minor_extended';
  data_retention_until = birth_date + INTERVAL '19 years';
END IF;

```text
### 6.3 Modificación por Padres

Los padres pueden modificar la política de retención:

```typescript
POST /api/minor-protection/retention/set
{
  policy: 'parent_controlled',
  retentionUntil: '2030-05-15', // Opcional
  reason: 'Parent choice for extended retention'
}

```text
---

## 7. Borrado de Datos

### 7.1 Tipos de Borrado

#### Borrado Lógico (Soft Delete)

- Marca datos como eliminados
- Mantiene registro para auditoría
- Permite cancelación durante grace period
- **Grace period:** 7 días (configurable)

#### Borrado Permanente (Hard Delete)

- Eliminación irreversible de datos personales
- Anonimización de identificadores
- Mantenimiento de logs de auditoría
- Ejecutado después de período de retención

### 7.2 Solicitud de Borrado

#### Por el Usuario Menor

```typescript
POST /api/minor-protection/deletion/request
{
  requestedBy: 'user',
  reason: 'user_request',
  reasonDetails: 'User wants to delete account'
}

```text
#### Por Padre/Tutor

```typescript
POST /api/minor-protection/deletion/request/:userId
{
  requesterEmail: 'parent@example.com',
  requesterRelation: 'father',
  reason: 'parent_request',
  reasonDetails: 'Father requesting deletion of child data'
}

```text
#### Por Autoridad Legal

```typescript
POST /api/minor-protection/deletion/request
{
  requestedBy: 'legal_authority',
  reason: 'legal_requirement',
  legalReference: 'CASE-12345',
  immediate: true // Saltar grace period
}

```text
### 7.3 Proceso de Borrado

1. **Solicitud:** Usuario/parent solicita borrado
2. **Validación:** Sistema verifica elegibilidad
3. **Soft Delete:** Marca datos como eliminados
4. **Grace Period:** 7 días para cancelación
5. **Hard Delete:** Borrado permanente después de retención
6. **Auditoría:** Registro completo del proceso

### 7.4 Cancelación de Borrado

```typescript
POST / api / minor - protection / deletion / cancel;
{
  reason: 'Changed mind';
}

```text
Solo permitido dentro del grace period (7 días).

---

## 8. Auditoría y Monitoreo

### 8.1 Eventos Auditados

- Registro de usuarios menores
- Solicitudes de consentimiento parental
- Otorgamiento/revocación de consentimiento
- Cambios en políticas de retención
- Solicitudes de borrado
- Ejecución de borrados permanentes
- Accesos a datos de menores

### 8.2 Monitoreo de Compliance

```typescript
GET /api/minor-protection/admin/compliance-status
{
  compliance: {
    totalMinors: number,
    softDeletedMinors: number,
    activeRetentionPolicies: number,
    policiesRequiringAction: number,
    minorsWithPolicies: array
  }
}

```text
### 8.3 Alertas Automáticas

- Menores sin consentimiento parental
- Consentimientos por expirar (30 días)
- Políticas de retención vencidas
- Solicitudes de borrado pendientes
- Accesos anómalos a datos de menores

---

## 9. Endpoints de Compliance

### 9.1 Registro y Verificación

- `POST /api/auth/register` - Registro con birthDate obligatorio
- `POST /api/age-verification/birth-date` - Actualizar fecha de nacimiento
- `GET /api/age-verification/status` - Estado de verificación
- `GET /api/age-verification/restricted-features` - Features restringidas

### 9.2 Consentimiento Parental

- `POST /api/age-verification/parental-consent/request` - Solicitar consentimiento
- `POST /api/age-verification/parental-consent/verify` - Verificar consentimiento
- `GET /api/age-verification/parental-consent/status` - Estado de consentimiento
- `POST /api/age-verification/parental-consent/revoke` - Revocar consentimiento

### 9.3 Protección de Datos de Menores

- `POST /api/minor-protection/deletion/request` - Solicitar borrado
- `POST /api/minor-protection/deletion/request/:userId` - Padre solicita borrado
- `GET /api/minor-protection/deletion/status` - Estado de borrado
- `POST /api/minor-protection/deletion/cancel` - Cancelar borrado
- `POST /api/minor-protection/retention/set` - Configurar retención
- `GET /api/minor-protection/retention/policies` - Ver políticas (admin)
- `POST /api/minor-protection/admin/process-deletions` - Procesar borrados (admin)
- `GET /api/minor-protection/admin/compliance-status` - Status compliance (admin)

---

## 10. Seguridad y Protección

### 10.1 Control de Acceso

- **Autenticación requerida:** Todos los endpoints protegidos
- **Rate limiting:** Limitación de requests por usuario/IP
- **Role-based access:** Admin vs user vs parent
- **IP whitelisting:** Para endpoints sensibles

### 10.2 Encriptación

- **En tránsito:** TLS 1.3 para todas las conexiones
- **En reposo:** AES-256 para datos sensibles
- **Tokens:** JWT con firma RSA

### 10.3 Separación de Datos

- **Menores:** Tabla `profiles` con flag `is_minor`
- **Consentimiento:** Tabla `parental_consent` separada
- **Auditoría:** Logs separados por compliance

---

## 11. Procedimientos de Emergencia

### 11.1 Brecha de Datos de Menores

1. **Detección:** Sistema alerta automáticamente
2. **Contención:** Bloqueo inmediato de accesos
3. **Notificación:** Padres/tutores en 72h
4. **Investigación:** Auditoría forense
5. **Remediación:** Borrado/cifrado de datos expuestos
6. **Reporte:** Autoridades de protección de datos

### 11.2 Requerimiento Legal

1. **Validación:** Verificar orden judicial
2. **Preservación:** Activar `legal_hold`
3. **Cooperación:** Proporcionar datos solicitados
4. **Auditoría:** Registrar cada acceso
5. **Notificación:** Informar a padres/tutores (si permitido)

---

## 12. Capacitación y Conciencia

### 12.1 Staff

- **Capacitación obligatoria:** COPPA/GDPR/LGPD
- **Certificación:** Anual
- **Procedimientos:** Documentados y accesibles
- **Simulacros:** Semestrales

### 12.2 Padres/Tutores

- **Guías claras:** Procesos de consentimiento
- **FAQ:** Preguntas frecuentes
- **Soporte:** Canal dedicado
- **Transparencia:** Políticas accesibles

---

## 13. Revisión y Actualización

### 13.1 Revisión Periódica

- **Frecuencia:** Anual
- **Trigger:** Cambios regulatorios
- **Stakeholders:** Legal, Seguridad, Producto

### 13.2 Versión

- **Versión actual:** 1.0 (2026-08-17)
- **Próxima revisión:** 2027-08-17
- **Historial:** Mantenido en git

---

## 14. Contacto

**Equipo de Compliance:** compliance@byebut.com
**DPO (Data Protection Officer):** dpo@byebut.com
**Emergencias:** security@byebut.com

---

**Aprobado por:** Staff Engineer + Legal Team
**Implementado por:** Engineering Team
**Estado:** Activo - Producción
````
