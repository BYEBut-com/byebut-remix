# INVENTARIO DE SUBPROCESADORES Y DPAs

## ByeBut Remix – Bienestar Digital Familiar

**Versión:** 1.0
**Fecha:** 2026-07-25
**Base Legal:** GDPR Art. 28
**Responsable:** ByeBut LATAM

---

## 1. Subprocesadores Actuales

| Subprocesador          | Servicio                                  | Datos tratados                                              | Ubicación             | DPA Firmado  |        SCCs        |
| ---------------------- | ----------------------------------------- | ----------------------------------------------------------- | --------------------- | :----------: | :----------------: |
| **Supabase**           | Base de datos PostgreSQL + Auth + Storage | Cuentas, dispositivos, consentimientos, logs, suscripciones | EE.UU. (multi-región) | ⚠️ Pendiente |    ⚠️ Pendiente    |
| **Mercado Pago**       | Procesamiento de pagos                    | Email, plan, monto (tokenizado)                             | Argentina / Brasil    | ⚠️ Pendiente | ✅ Incluido en TOS |
| **Vercel** (o similar) | Hosting frontend                          | No almacena datos, solo sirve app                           | Global (CDN)          | ⚠️ Pendiente |    ⚠️ Pendiente    |
| **Sentry** (opcional)  | Monitoreo de errores                      | Logs de error anónimos (sin PII)                            | EE.UU.                | ⚠️ Pendiente |    ⚠️ Pendiente    |

> **Nota:** Todos los DPAs están pendientes de firma. Los TOS de los proveedores ofrecen protecciones estándar, pero se requieren acuerdos formales bajo Art. 28 GDPR.

---

## 2. Modelo de DPA Recomendado

### 2.1 Cláusulas mínimas que debe incluir cada DPA

- [ ] Objeto y duración del tratamiento
- [ ] Naturaleza y finalidad del tratamiento
- [ ] Tipo de datos personales tratados
- [ ] Categorías de interesados
- [ ] Obligaciones y derechos del responsable
- [ ] Confidencialidad del personal autorizado
- [ ] Medidas de seguridad técnicas y organizativas
- [ ] Notificación de brechas de seguridad
- [ ] Subcontratación (requiere autorización previa)
- [ ] Asistencia al responsable en derechos ARCO
- [ ] Devolución o destrucción de datos al término
- [ ] Auditorías e inspecciones
- [ ] Legislación aplicable y jurisdicción
- [ ] Cláusulas Contractuales Tipo (SCCs) si hay transferencia internacional

### 2.2 Prioridad de formalización

| Prioridad | Subprocesador | Acción                             |          Esfuerzo           |
| :-------: | ------------- | ---------------------------------- | :-------------------------: |
|  **P1**   | Supabase      | DPA + SCCs (datos más sensibles)   |  Bajo (plantilla estándar)  |
|  **P1**   | Mercado Pago  | DPA (datos de pago)                | Bajo (incluido en contrato) |
|  **P2**   | Vercel        | DPA (hosting, sin datos sensibles) |            Bajo             |
|  **P2**   | Sentry        | DPA (solo logs anónimos)           |            Bajo             |

---

## 3. Plantilla de Correo para Solicitar DPA

````Asunto: Solicitud de DPA / Data Processing Agreement

Estimado equipo de [SUBPROCESADOR],

ByeBut LATAM está implementando su programa de cumplimiento GDPR
y necesitamos formalizar un Data Processing Agreement (DPA) con
ustedes, según lo requerido por el Artículo 28 del GDPR.

Nuestro representante legal contactará para:

1. Revisar las cláusulas estándar
2. Confirmar las medidas de seguridad implementadas
3. Acordar SCCs si aplica transferencia internacional
4. Establecer procedimiento de notificación de brechas

Agradecemos nos indiquen su proceso estándar para DPA.

Saludos,
DPO - ByeBut LATAM
privacidad@byebut.app

```text
---

## 4. Matriz de Subprocesadores (para registro)

| Proveedor    | Naturaleza | Datos                                       |  Riesgo  | DPA | SCCs | Última revisión |
| ------------ | ---------- | ------------------------------------------- | :------: | :-: | :--: | :-------------: |
| Supabase     | BBDD/Auth  | Cuenta, dispositivos, consentimientos, logs |  Medio   | ⚠️  |  ⚠️  |        —        |
| Mercado Pago | Pagos      | Email, monto, plan                          |   Bajo   | ⚠️  |  ⚠️  |        —        |
| Vercel       | Hosting    | Ninguno (app estática)                      | Muy bajo | ⚠️  | N/A  |        —        |
| Sentry       | Monitoreo  | Logs anónimos                               | Muy bajo | ⚠️  | N/A  |        —        |

---

## 5. Responsabilidades

| Rol                              | Responsabilidad                                                                |
| -------------------------------- | ------------------------------------------------------------------------------ |
| **ByeBut (Responsable)**         | Elegir subprocesadores adecuados, firmar DPAs, notificar cambios a interesados |
| **Supabase (Subprocesador)**     | Implementar medidas de seguridad, notificar brechas, asistir en derechos ARCO  |
| **Mercado Pago (Subprocesador)** | Procesar pagos de forma segura, no usar datos para otros fines                 |
| **DPO**                          | Mantener inventario actualizado, revisar DPAs anualmente                       |

---

## 6. Historial

| Versión | Fecha      | Cambio           |
| ------- | ---------- | ---------------- |
| 1.0     | 2026-07-25 | Creación inicial |
````
