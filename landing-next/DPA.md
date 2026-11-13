# Data Processing Agreement (DPA) - ByeBut Chain

**Fecha efectiva:** 3 de Noviembre de 2026

**Versión:** 1.0

---

## 1. Definiciones

### 1.1 "Data Controller" (Controlador)

"Data Controller" se refiere a la entidad que determina los propósitos y medios del procesamiento de datos personales. En el contexto de ByeBut Chain, el Data Controller es típicamente:

- El cliente enterprise que usa ByeBut Chain para procesar datos de sus propios usuarios
- ByeBut Remix cuando procesa datos directos de usuarios finales

### 1.2 "Data Processor" (Encargado)

"Data Processor" se refiere a la entidad que procesa datos personales en nombre del Data Controller. ByeBut Remix actúa como Data Processor cuando:

- Procesa datos personales en nombre de clientes enterprise
- Proporciona servicios de blockchain que involucran datos personales

### 1.3 "Data Subject" (Titular)

"Data Subject" se refiere a la persona física cuyos datos personales son procesados.

### 1.4 "Personal Data" (Datos Personales)

"Personal Data" se refiere a cualquier información que se relacione con una persona física identificada o identificable.

---

## 2. Objeto del Acuerdo

Este DPA regula el procesamiento de datos personales entre:

- **Data Controller:** [Nombre del Cliente]
- **Data Processor:** ByeBut Remix

El propósito es garantizar el cumplimiento con:

- **GDPR** (Reglamento (UE) 2016/679)
- **CCPA** (California Consumer Privacy Act)
- **Otras leyes de protección de datos aplicables**

---

## 3. Detalles del Procesamiento

### 3.1 Categorías de Datos Personales

ByeBut puede procesar las siguientes categorías de datos personales:

| Categoría             | Descripción                                             | Base Legal                                  |
| --------------------- | ------------------------------------------------------- | ------------------------------------------- |
| Datos de identidad    | Nombre, email, dirección, documento de identidad        | Ejecución de contrato, obligaciones legales |
| Datos de contacto     | Email, teléfono, dirección postal                       | Ejecución de contrato                       |
| Datos de transacción  | Historial de transacciones blockchain, wallet addresses | Ejecución de contrato                       |
| Datos técnicos        | IP address, user agent, device information              | Intereses legítimos (seguridad)             |
| Datos KYC (si aplica) | Documento de identidad, selfie, dirección física        | Obligaciones legales (AML/CFT)              |

### 3.2 Categorías de Data Subjects

- Usuarios del ecosistema ByeBut Chain
- Clientes enterprise y sus empleados
- Proveedores y partners
- Visitantes del sitio web

### 3.3 Propósitos del Procesamiento

El procesamiento de datos personales se realiza para los siguientes propósitos:

- **Provisión de servicios:** Proveer servicios de blockchain y ecosistema ByeBut
- **Seguridad:** Prevenir fraudes y actividades ilícitas
- **Compliance:** Cumplir con obligaciones legales (AML/CFT, sanciones)
- **Mejora del servicio:** Analizar uso para optimizar la plataforma
- **Soporte:** Proveer soporte técnico al cliente
- **Facturación:** Procesar pagos y facturación

### 3.4 Duración del Procesamiento

- **Durante la relación contractual:** Mientras el contrato esté activo
- **Post-contrato:** Según políticas de retención (ver Sección 8)
- **Data Subjects:** Hasta que el Data Subject solicite el borrado (con excepciones legales)

---

## 4. Obligaciones del Data Processor

### 4.1 Procesamiento Solo por Instrucciones

ByeBut (Data Processor) se compromete a:

- Procesar datos personales **solo** según instrucciones documentadas del Data Controller
- No procesar datos para propósitos adicionales sin autorización
- Notificar al Data Controller si una instrucción viola leyes de protección de datos

### 4.2 Confidencialidad

ByeBut se compromete a:

- Mantener todos los datos personales en confidencialidad
- No revelar datos a terceros sin autorización
- Implementar medidas de confidencialidad para todo el personal con acceso a datos

### 4.3 Seguridad

ByeBut implementa medidas de seguridad técnicas y organizacionales:

**Medidas Técnicas:**

- Encriptación AES-256 en reposo
- TLS 1.3 en tránsito
- Autenticación multifactor (MFA)
- Role-based access control (RBAC)
- Monitoreo y detección de intrusiones 24/7

**Medidas Organizacionales:**

- Training de seguridad para todo el personal
- Background checks para empleados con acceso a datos
- Políticas de seguridad documentadas
- Procedimientos de incident response

### 4.4 Sub-procesamiento

ByeBut puede usar sub-procesadores (third-party vendors) bajo las siguientes condiciones:

- **Notificación previa:** Notificación al Data Controller 30 días antes
- **Mismas obligaciones:** Sub-procesadores deben tener obligaciones equivalentes
- **Aprobación:** Data Controller puede objetar el uso de sub-procesadores
- **Responsabilidad:** ByeBut permanece responsable ante el Data Controller

**Sub-procesadores actuales:**

- AWS (Infraestructura cloud)
- Google Cloud (Infraestructura cloud)
- Cloudflare (CDN y seguridad)
- Mercado Pago (Procesamiento de pagos)
- SendGrid (Email services)

### 4.5 Asistencia al Data Controller

ByeBut asistirá al Data Controller en:

- **Respuesta a solicitudes de Data Subjects:** Right to access, right to deletion, etc.
- **Notificación de breaches:** Notificación de breaches de seguridad dentro de 72 horas
- **Data Protection Impact Assessments (DPIA):** Asistencia en DPIAs cuando sea necesario
- **Consultas regulatorias:** Asistencia en consultas de autoridades de protección de datos

### 4.6 Transferencias Internacionales

ByeBut puede transferir datos personales a países fuera del EEE bajo:

- **Adecuación:** Países con decisión de adecuación de la Comisión Europea
- **SCCs (Standard Contractual Clauses):** Cláusulas contractuales estándar aprobadas por la UE
- **BCRs (Binding Corporate Rules):** Reglas corporativas vinculantes (si aplica)
- **Derogaciones:** Excepciones bajo GDPR Art. 49 (si es necesario)

ByeBut proporcionará al Data Controller:

- Cópia de SCCs firmados
- Información sobre medidas de seguridad en el país de destino
- Asistencia en compliance con requisitos de transferencia

---

## 5. Derechos de Data Subjects

### 5.1 Asistencia en Ejercicios de Derechos

ByeBut asistirá al Data Controller en responder a solicitudes de Data Subjects:

**Derechos bajo GDPR:**

- **Right to access:** Derecho de acceso
- **Right to rectification:** Derecho de rectificación
- **Right to erasure (Right to be forgotten):** Derecho de borrado
- **Right to restriction of processing:** Derecho de restricción
- **Right to data portability:** Derecho de portabilidad
- **Right to object:** Derecho de oposición
- **Right to not be subject to automated decision-making:** Derecho a no ser sujeto a decisiones automatizadas

**Derechos bajo CCPA:**

- **Right to know:** Derecho a saber qué datos son recolectados
- **Right to delete:** Derecho a borrado
- **Right to opt-out:** Derecho a opt-out de venta de datos
- **Right to non-discrimination:** Derecho a no discriminación

### 5.2 Procesos de Solicitudes

- **Tiempo de respuesta:** ByeBot responderá dentro de 30 días hábiles
- **Verificación:** Verificación de identidad del Data Subject
- **Formato:** Proporcionar datos en formato estructurado y legible por máquina
- **Costo:** Sin costo para el Data Subject (salvo casos de solicitudes manifiestamente infundadas)

---

## 6. Breaches de Seguridad

### 6.1 Notificación de Breaches

ByeBut notificará al Data Controller de breaches de seguridad:

- **Tiempo:** Dentro de 72 horas de descubrimiento del breach
- **Contenido:** Descripción del breach, categorías de datos afectados, consecuencias, medidas mitigatorias
- **Seguimiento:** Actualizaciones según se obtenga más información

### 6.2 Notificación a Autoridades

ByeBut asistirá al Data Controller en:

- **Notificación a autoridades:** Si el breach requiere notificación a autoridades de protección de datos
- **Documentación:** Documentación del breach y medidas tomadas
- **Timeline:** Cumplimiento con timelines regulatorios (72 horas bajo GDPR)

### 6.3 Notificación a Data Subjects

ByeBut asistirá al Data Controller en:

- **Evaluación de riesgo:** Determinar si el breach presenta alto riesgo para Data Subjects
- **Notificación:** Si es necesario, notificar a Data Subjects afectados
- **Contenido:** Descripción clara del breach, medidas recomendadas, contacto para información

---

## 7. Auditoría y Compliance

### 7.1 Derecho de Auditoría

El Data Controller tiene derecho a auditar el cumplimiento de ByeBut con este DPA:

- **Frecuencia:** Una vez por año, o ante sospecha de incumplimiento
- **Notificación:** 30 días de anticipación
- **Alcance:** Procesamiento de datos personales, medidas de seguridad, sub-procesadores
- **Costo:** El Data Controller cubre costos de auditoría (salvo si se encuentra incumplimiento)

### 7.2 Información de Compliance

ByeBut proporcionará al Data Controller:

- **Certificaciones:** Copias de certificaciones de seguridad (ISO 27001, SOC 2, etc.)
- **Audits:** Summaries de audits de seguridad y third-party reviews
- **Incidents:** Reporte de incidents de seguridad y su resolución
- **Policies:** Copias de políticas de seguridad y privacidad

### 7.3 Data Protection Impact Assessment (DPIA)

ByeBut asistirá al Data Controller en DPIAs cuando:

- El procesamiento conlleva alto riesgo para Data Subjects
- Se introducen nuevas tecnologías de procesamiento
- Hay cambios significativos en el procesamiento

---

## 8. Retención y Borrado de Datos

### 8.1 Políticas de Retención

ByeBut retiene datos personales según:

| Tipo de Dato          | Período de Retención         | Base Legal            |
| --------------------- | ---------------------------- | --------------------- |
| Datos KYC             | 5 años post-cierre de cuenta | Obligaciones AML/CFT  |
| Logs de transacciones | 7 años                       | Obligaciones fiscales |
| Metadata técnica      | 1 año                        | Intereses legítimos   |
| Audit logs            | 90 días                      | Security              |
| Datos de ecosistema   | Mientras activo + 2 años     | Ejecución de contrato |

### 8.2 Borrado de Datos

Al final del período de retención o a solicitud del Data Controller:

- **Borrado seguro:** Eliminación segura (no simple delete)
- **Backup retention:** Retención de backups según políticas de backup
- **Blockchain data:** Datos en blockchain son inmutables (no pueden borrarse)

### 8.3 Datos en Blockchain

**Limitación:** Datos en blockchain son inmutables por diseño.

- **No se pueden borrar:** Transacciones confirmadas no pueden revertirse
- **No se pueden modificar:** Smart contracts no pueden modificar datos históricos
- **Mitigación:** Minimizar datos personales en blockchain, usar hashes en lugar de datos directos

---

## 9. Devolución o Eliminación de Datos

### 9.1 Al Terminación del Contrato

Al terminación del contrato:

- **Opción del Data Controller:** Elegir entre devolución o eliminación de datos
- **Devuelta:** ByeBut devuelve todos los datos al Data Controller en formato estructurado
- **Eliminación:** ByeBut elimina todos los datos según políticas de retención
- **Backup retention:** ByeBut puede retener backups según políticas de backup y compliance

### 9.2 Excepciones

ByeBut puede retener datos si:

- Es requerido por ley (AML, tax, regulatorio)
- Es necesario para defensa legal
- Hay disputas pendientes entre las partes

---

## 10. Responsabilidad y Indemnización

### 10.1 Responsabilidad del Data Processor

ByeBut es responsable por:

- Daños causados por incumplimiento de este DPA
- Daños causados por breaches de seguridad bajo su control
- Daños causados por sub-procesadores no autorizados

### 10.2 Limitación de Responsabilidad

La responsabilidad total de ByeBut se limita a:

- El monto pagado por el Data Controller por los servicios en los 12 meses previos
- $100,000 USD máximo para breaches de seguridad
- Exclusión de daños indirectos, consecuentes, punitivos

### 10.3 Indemnización

El Data Controller indemniza a ByeBut por:

- Reclamaciones derivadas de instrucciones que violan leyes de protección de datos
- Reclamaciones derivadas de uso no autorizado de los servicios
- Reclamaciones derivadas de datos proporcionados por el Data Controller que violan leyes

---

## 11. Duración y Terminación

### 11.1 Duración

Este DPA entra en vigor en la fecha efectiva y permanece vigente:

- Mientras el contrato de servicios entre las partes esté activo
- Post-terminación hasta que todos los datos sean devueltos o eliminados

### 11.2 Terminación

Este DPA puede terminarse:

- **Por mutuo acuerdo:** Por acuerdo escrito de ambas partes
- **Por incumplimiento:** Si una parte incumple significativamente el DPA
- **Por terminación del contrato:** Automáticamente al terminación del contrato de servicios

### 11.3 Efectos de Terminación

Al terminación:

- ByeBut devuelve o elimina datos según Sección 9
- ByeBut retiene datos según excepciones legales
- Obligaciones de confidencialidad y seguridad permanecen post-terminación

---

## 12. Disputas y Jurisdicción

### 12.1 Resolución de Disputas

Las disputas bajo este DPA se resolverán:

1. **Negociación:** Negociación de buena fe entre las partes
2. **Mediación:** Mediación por un mediador neutral
3. **Arbitraje:** Arbitraje vinculante bajo reglas de la Cámara de Comercio Internacional

### 12.2 Jurisdicción

Este DPA se rige por:

- **Leyes aplicables:** Leyes de la República Argentina
- **Tribunales competentes:** Tribunales de Buenos Aires
- **Regulación internacional:** GDPR, CCPA, y otras leyes aplicables según el contexto

---

## 13. Modificaciones

### 13.1 Modificaciones por ByeBut

ByeBut puede modificar este DPA:

- **Notificación:** 30 días de anticipación
- **Causa:** Cambios en leyes de protección de datos, cambios en servicios
- **Objeción:** Data Controller puede objetar cambios materiales
- **Grandfathering:** Términos originales aplican por 12 meses post-cambio

### 13.2 Modificaciones por Acuerdo

Las partes pueden modificar este DPA por acuerdo escrito mutuo.

---

## 14. Disposiciones Generales

### 14.1 Acuerdo Completo

Este DPA constituye el acuerdo completo entre las partes respecto al procesamiento de datos personales. Reemplaza cualquier acuerdo previo o contemporáneo.

### 14.2 Severabilidad

Si alguna cláusula es declarada inválida:

- Las demás cláusulas permanecen válidas
- La cláusula inválida será modificada para ser válida
- Manteniendo el espíritu original del acuerdo

### 14.3 Waiver

El no hacer cumplir una cláusula:

- NO constituye waiver de esa cláusula
- NO impide hacerla cumplir en el futuro
- NO constituye waiver de ninguna otra cláusula

### 14.4 Idioma

Este DPA está disponible en español e inglés. En caso de conflicto entre versiones, la versión en español prevalecerá.

---

## 15. Anexos

### Anexo A: Standard Contractual Clauses (SCCs)

[Incluir SCCs de la UE si aplica]

### Anexo B: Lista de Sub-procesadores

[Lista actualizada de sub-procesadores autorizados]

### Anexo C: Medidas Técnicas y Organizacionales

[Detalle de medidas de seguridad implementadas]

---

## 16. Contacto

Para preguntas sobre este DPA:

- **Email:** dpa@byebut.com
- **Data Protection Officer (DPO):** dpo@byebut.com
- **Asunto:** "Consulta DPA - [Nombre de Empresa]"

Para asuntos legales:

- **Email:** legal@byebut.com

---

_Este DPA es específico para ByeBut Chain, la blockchain L1 de ByeBut. Para información sobre el ecosistema ByeBut (control parental, bienestar digital), consulta nuestro DPA general._
