# EVALUACIÓN DE IMPACTO PARA LA PROTECCIÓN DE DATOS (DPIA)

## ByeBut Remix – Bienestar Digital Familiar

**Versión:** 1.0  
**Fecha:** 2026-07-25  
**Base Legal:** GDPR Art. 35  
**Realizada por:** ByeBut LATAM (requiere validación por abogado especializado)

---

## 1. Resumen Ejecutivo

ByeBut es una plataforma de bienestar digital familiar con arquitectura **LocalFirst**. Los datos sensibles de menores se almacenan en dispositivos locales, no en servidores centrales. Este DPIA evalúa los riesgos residuales asociados al tratamiento de datos de menores y las decisiones automatizadas del Swarm.

**Riesgo general:** BAJO-MEDIO (mitigado por diseño LocalFirst + E2E)

---

## 2. Descripción del Tratamiento

### 2.1 ¿Qué datos se tratan?

| Tipo de dato             | ¿En servidor? | ¿En local? | Finalidad                   |
| ------------------------ | :-----------: | :--------: | --------------------------- |
| Email, contraseña (hash) |      ✅       |     ❌     | Autenticación               |
| Datos de perfil          |      ✅       |     ❌     | Configuración de cuenta     |
| Dispositivos registrados |      ✅       |     ❌     | Vinculación de dispositivos |
| Consentimientos          |      ✅       |     ❌     | Cumplimiento GDPR           |
| Pagos / suscripción      |      ✅       |     ❌     | Facturación                 |
| **Actividad de menores** |    **❌**     |   **✅**   | **Bienestar digital**       |
| **Reglas parentales**    |    **❌**     |   **✅**   | **Control parental**        |
| **Mensajes familiares**  |    **❌**     |   **✅**   | **Comunicación**            |

### 2.2 ¿Quién trata los datos?

| Actor               | Rol                                                       | Datos accesibles                              |
| ------------------- | --------------------------------------------------------- | --------------------------------------------- |
| Tutor (padre/madre) | Controlador de datos familiares                           | Todos los datos del grupo familiar            |
| Menor               | Interesado                                                | Datos propios (según configuración)           |
| ByeBut              | Proveedor de herramienta + Responsable de datos de cuenta | Solo datos de cuenta, NO actividad de menores |
| Supabase            | Subprocesador                                             | Datos de cuenta (cifrados)                    |
| Mercado Pago        | Subprocesador                                             | Datos de pago                                 |

---

## 3. Necesidad y Proporcionalidad

### 3.1 Base legal

| Tratamiento                | Base legal                             |
| -------------------------- | -------------------------------------- |
| Cuenta y autenticación     | Art. 6(1)(b) - Contrato                |
| Consentimiento parental    | Art. 8 + Art. 6(1)(a) - Consentimiento |
| Datos de actividad (LOCAL) | Decisión del tutor (Art. 8)            |
| Pagos                      | Art. 6(1)(b) - Contrato                |
| Logs de auditoría          | Art. 6(1)(f) - Interés legítimo        |

### 3.2 Minimización

**Punto fuerte:** La arquitectura LocalFirst garantiza minimización real. ByeBut no almacena datos de actividad de menores, lo que reduce drásticamente la superficie de riesgo.

---

## 4. Identificación y Evaluación de Riesgos

### 4.1 Riesgos para datos de menores en servidores

| Riesgo                          | Probabilidad |             Impacto              |   Nivel   | Mitigación                                                                  |
| ------------------------------- | :----------: | :------------------------------: | :-------: | --------------------------------------------------------------------------- |
| Brecha de seguridad en Supabase |     Baja     | Alto (datos de cuenta expuestos) | **Medio** | Cifrado en reposo, RLS, auditoría, minimización (no hay datos de actividad) |
| Acceso no autorizado interno    |     Baja     |              Medio               | **Bajo**  | Control de acceso, logs de auditoría                                        |
| Pérdida de datos de cuenta      |     Baja     |              Medio               | **Bajo**  | Backups, redundancia Supabase                                               |

### 4.2 Riesgos para datos de actividad de menores (LOCAL)

| Riesgo                              | Probabilidad | Impacto |   Nivel   | Mitigación                                           |
| ----------------------------------- | :----------: | :-----: | :-------: | ---------------------------------------------------- |
| Pérdida de datos en dispositivo     |    Media     |  Medio  | **Medio** | Backup cifrado en cloud del usuario (opt-in)         |
| Acceso no autorizado al dispositivo |    Media     |  Alto   | **Medio** | Cifrado en reposo local, autenticación biométrica    |
| Interceptación en sincronización    |     Baja     |  Alto   | **Medio** | Cifrado E2E, Perfect Forward Secrecy                 |
| Malware en dispositivo              |    Media     |  Alto   | **Alto**  | Responsabilidad del usuario; ByeBut no puede mitigar |

### 4.3 Riesgos del Swarm (decisiones automatizadas)

| Riesgo                           | Probabilidad | Impacto |  Nivel   | Mitigación                                                 |
| -------------------------------- | :----------: | :-----: | :------: | ---------------------------------------------------------- |
| Decisión incorrecta sobre curfew |     Baja     |  Medio  | **Bajo** | AutonomyLevel configurable, explicación, aprobación humana |
| Efectos jurídicos no deseados    |   Muy Baja   |  Alto   | **Bajo** | Default Shadow/Assisted, no Full sin opt-in explícito      |
| Perfilado sin transparencia      |     Baja     |  Medio  | **Bajo** | DecisionExplanation siempre visible                        |

---

## 5. Medidas para Abordar los Riesgos

### 5.1 Medidas ya implementadas

| Medida                         | Estado          |         Efectividad         |
| ------------------------------ | --------------- | :-------------------------: |
| Arquitectura LocalFirst        | ✅ Implementado |            Alta             |
| Cifrado E2E en sincronización  | ✅ Implementado |            Alta             |
| Cifrado en reposo (servidor)   | ✅ Implementado |            Alta             |
| TLS 1.3                        | ✅ Implementado |            Alta             |
| RLS en PostgreSQL              | ✅ Implementado |            Alta             |
| Rate limiting                  | ✅ Implementado |            Media            |
| Helmet (seguridad HTTP)        | ✅ Implementado |            Media            |
| Consentimiento versionado      | ✅ Implementado | Alta (para datos de cuenta) |
| Exportación de datos (Art. 20) | ✅ Implementado |            Alta             |
| Derecho al olvido (Art. 17)    | ✅ Implementado |            Alta             |
| Auditoría de eventos           | ✅ Implementado |            Alta             |
| AutonomyLevel configurable     | ✅ Implementado |            Alta             |
| DecisionExplanation en Swarm   | ✅ Implementado |            Alta             |

### 5.2 Medidas planificadas (post-auditoría)

| Medida                                    | Prioridad |  Estado   |
| ----------------------------------------- | :-------: | :-------: |
| DPA con Supabase, Mercado Pago, Vercel    |    P1     | Pendiente |
| Política de retención aplicada (jobs SQL) |    P2     | Pendiente |
| Procedimiento formal de brechas 72h       |    P2     | Pendiente |
| Pruebas de penetración anuales            |    P2     | Pendiente |
| Bug bounty program                        |    P2     | Pendiente |

---

## 6. Evaluación de Cumplimiento

### 6.1 Principios del Art. 5

| Principio                       | Cumplimiento | Evidencia                                                                        |
| ------------------------------- | :----------: | -------------------------------------------------------------------------------- |
| Licitud, lealtad, transparencia |  ⚠️ Parcial  | Consentimiento versionado implementado; falta transparencia en flujo de registro |
| Limitación de finalidad         |   ✅ Alto    | LocalFirst limita el tratamiento a lo necesario                                  |
| Minimización                    |   ✅ Alto    | Solo datos de cuenta en servidor                                                 |
| Exactitud                       |  ⚠️ Parcial  | Depende de datos de dispositivos                                                 |
| Limitación conservación         |  ⚠️ Parcial  | Política documentada, jobs pendientes                                            |
| Integridad y confidencialidad   |   ✅ Alto    | Cifrado E2E + en reposo + TLS                                                    |
| Responsabilidad proactiva       |  ⚠️ Parcial  | RoPA, DPIA, DPA pendientes                                                       |

### 6.2 Derechos de los interesados

| Derecho                            |     Estado      | Detalle                                                  |
| ---------------------------------- | :-------------: | -------------------------------------------------------- |
| Información (Art. 13/14)           |   ⚠️ Parcial    | Política de privacidad y T&C existen; falta flujo in-app |
| Acceso (Art. 15)                   |   ⚠️ Parcial    | Export vía /api/me/export; falta UI integrada            |
| Rectificación (Art. 16)            | ✅ Implementado | Perfil editable                                          |
| Supresión (Art. 17)                | ✅ Implementado | Flujo de eliminación con período de gracia               |
| Limitación (Art. 18)               |      ❌ No      | Pendiente de implementación                              |
| Portabilidad (Art. 20)             | ✅ Implementado | Export JSON                                              |
| Oposición (Art. 21)                |      ❌ No      | Pendiente                                                |
| Decisiones automatizadas (Art. 22) |   ⚠️ Parcial    | Swarm con explicación y niveles de autonomía             |

---

## 7. Consulta Previa

Este DPIA debe ser consultado con la autoridad de control competente si:

- El riesgo residual se evalúa como **ALTO** (actualmente es BAJO-MEDIO)
- Se implementan funcionalidades de perfilado automático sin intervención humana
- Se cambia la arquitectura LocalFirst

**No se requiere consulta previa en el estado actual.**

---

## 8. Conclusión

**Veredicto:**  
ByeBut presenta un **riesgo BAJO-MEDIO** para los derechos y libertades de los interesados, principalmente debido a:

1. **Arquitectura LocalFirst** que mantiene datos sensibles fuera de los servidores
2. **Cifrado E2E** que impide el acceso de terceros
3. **Consentimiento versionado** con registro de auditoría
4. **Control humano** sobre decisiones automatizadas (AutonomyLevel)
5. **Transparencia** mediante explicaciones del Swarm

**Recomendaciones para reducir aún más el riesgo:**

1. Formalizar DPAs con todos los subprocesadores
2. Implementar jobs automáticos de retención/eliminación
3. Establecer procedimiento formal de notificación de brechas
4. Realizar pruebas de penetración anuales
5. Implementar programa de bug bounty

---

## 9. Aprobación

| Rol               | Nombre       | Fecha | Firma |
| ----------------- | ------------ | :---: | :---: |
| DPO               | Por designar |       |       |
| CEO / Responsable | Por designar |       |       |

---

_Documento generado para gap analysis. Requiere revisión por abogado especializado en protección de datos._
