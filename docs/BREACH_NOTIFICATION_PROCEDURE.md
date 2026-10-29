# PROCEDIMIENTO DE NOTIFICACIÓN DE BRECHAS DE SEGURIDAD

## ByeBut Remix – Bienestar Digital Familiar

**Versión:** 1.0
**Fecha:** 2026-07-25
**Base Legal:** GDPR Art. 33 (72h), Art. 34 (comunicación al interesado)
**Responsable:** DPO / Equipo de Seguridad

---

## 1. Definición de Brecha de Seguridad

Una **brecha de seguridad** es cualquier incidente que comprometa la confidencialidad, integridad o disponibilidad de datos personales tratados por ByeBut.

### Ejemplos

- Acceso no autorizado a la base de datos de Supabase
- Exposición de claves de API o tokens de servicio
- Fuga de datos de cuenta (emails, hashes de contraseña)
- Ataque de inyección SQL exitoso
- Acceso físico no autorizado a servidores
- Pérdida o robo de dispositivos con datos de ByeBut

### Lo que NO es una brecha bajo este procedimiento

- Datos de actividad de menores (están en dispositivos de usuarios, no en servidores ByeBut)
- Datos anonimizados (differential privacy + k-anonymity)
- Incidentes en dispositivos de usuarios (responsabilidad del usuario)

---

## 2. Equipo de Respuesta a Incidentes

| Rol                | Persona      | Responsabilidad                                                      |
| ------------------ | ------------ | -------------------------------------------------------------------- |
| **DPO**            | Por designar | Coordinar respuesta, notificar autoridades, comunicar a interesados  |
| **CISO**           | Por designar | Análisis técnico, contención, forense                                |
| **Legal**          | Por designar | Asesoría legal, contacto con autoridades, gestión de riesgos legales |
| **Comunicaciones** | Por designar | Comunicación interna y externa                                       |
| **Ingeniería**     | Por designar | Parche técnico, restauración                                         |

**Contacto de emergencia:** security@byebut.app

---

## 3. Timeline de Notificación (72h)

````T+0h: DETECCIÓN
  ↓
T+1h: CLASIFICACIÓN INICIAL

  - ¿Hay datos personales involucrados?
  - ¿Es una brecha o un casi-incidente?
  - ¿Afecta a menores?
  ↓
T+4h: CONTENCIÓN

  - Aislar sistemas afectados
  - Rotar credenciales comprometidas
  - Preservar evidencias (logs, snapshots)
  ↓
T+8h: EVALUACIÓN DE RIESGO

  - ¿Qué datos están comprometidos?
  - ¿Cuántos interesados afectados?
  - ¿Riesgo para derechos y libertades?
  ↓
T+24h: NOTIFICACIÓN INTERNA

  - Informar a todo el equipo
  - Activar plan de comunicación
  ↓
T+48h: NOTIFICACIÓN A AUTORIDAD (si aplica)

  - AGESIC (Uruguay), AEPD (España), ANPD (Brasil)
  ↓
T+72h: NOTIFICACIÓN A INTERESADOS (si aplica)

  - Email a usuarios afectados
  - Publicación en web

```text
---

## 4. Decisiones de Notificación

### 4.1 ¿Notificar a la autoridad de control? (Art. 33)

| Criterio                                       | ¿Notificar? | Acción                                          |
| ---------------------------------------------- | :---------: | ----------------------------------------------- |
| Datos de menores expuestos                     |  ✅ **SÍ**  | Notificar a AGESIC/AEPD/ANPD según jurisdicción |
| Emails + hashes de contraseñas expuestos       |  ✅ **SÍ**  | Notificar + forzar reseteo de contraseñas       |
| Solo metadatos técnicos (logs sin PII)         |  ❌ **NO**  | Documentar internamente                         |
| Datos de pago expuestos (Mercado Pago)         |  ✅ **SÍ**  | Notificar + coordinar con MP                    |
| Casi-incidente (contenido antes de exposición) |  ❌ **NO**  | Documentar, mejorar medidas                     |

### 4.2 ¿Notificar a los interesados? (Art. 34)

| Situación                                  |    ¿Notificar?    | Medio                |
| ------------------------------------------ | :---------------: | -------------------- |
| Alto riesgo para derechos y libertades     |     ✅ **SÍ**     | Email + in-app + web |
| Riesgo medio                               | ⚠️ **Considerar** | Email                |
| Riesgo bajo (datos no sensibles, cifrados) |     ❌ **NO**     | No requerido         |

### 4.3 Contenido de la notificación al interesado

```Asunto: [URGENTE] Notificación de incidente de seguridad - ByeBut

Estimado usuario,

Hemos detectado un incidente de seguridad que [descripción breve].

Detalles:
• Fecha del incidente: [fecha]
• Tipo de datos potencialmente afectados: [lista]
• Medidas tomadas: [descripción]
• Recomendaciones: [cambiar contraseña, etc.]

Contacto DPO: privacidad@byebut.app

Lamentamos las molestias. La seguridad de tus datos es nuestra prioridad.

```text
---

## 5. Registro de Brechas

Todas las brechas (incluso las no notificadas) deben registrarse:

| Campo                    | Descripción   |
| ------------------------ | ------------- |
| ID de incidente          | INT-YYYY-NNN  |
| Fecha de detección       |               |
| Fecha de notificación    |               |
| Descripción              |               |
| Datos afectados          |               |
| Interesados afectados    |               |
| Medidas tomadas          |               |
| Lecciones aprendidas     |               |
| Notificado a autoridad   | Sí/No - Fecha |
| Notificado a interesados | Sí/No - Fecha |

---

## 6. Plan de Mejora Post-Incidente

Después de cada brecha significativa:

1. **Análisis de causa raíz** (RCA) en 7 días
2. **Implementar medidas correctivas** en 30 días
3. **Actualizar este procedimiento** si es necesario
4. **Re-entrenar al equipo** si aplica
5. **Reportar a la autoridad** si hay hallazgos adicionales

---

## 7. Ventaja de LocalFront para Brechas

ByeBut tiene una ventaja fundamental: los datos de actividad de menores **no están en nuestros servidores**.

En caso de brecha:

- **Qustodio/Bark:** Millones de registros de actividad de menores expuestos
- **ByeBut:** Solo emails de cuenta y metadatos mínimos (los datos sensibles están en dispositivos de usuarios)

Esto reduce drásticamente el riesgo y la obligación de notificación.

---

## 8. Contacto

| Rol                | Contacto                |
| ------------------ | ----------------------- |
| Reportar incidente | security@byebut.app     |
| DPO                | privacidad@byebut.app   |
| Emergencia         | + [teléfono de guardia] |

**Tiempo de respuesta objetivo:** < 1 hora para incidentes críticos

---

## 9. Historial

| Versión | Fecha      | Cambio           |
| ------- | ---------- | ---------------- |
| 1.0     | 2026-07-25 | Creación inicial |
````
