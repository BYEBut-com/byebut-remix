# MAPA DE TRANSFERENCIAS INTERNACIONALES DE DATOS

## ByeBut Remix – Bienestar Digital Familiar

**Versión:** 1.0
**Fecha:** 2026-07-25
**Base Legal:** GDPR Art. 44-49 (Capítulo V)
**Responsable:** ByeBut LATAM

---

## 1. Principio General

ByeBut aplica **arquitectura LocalFirst**: los datos sensibles de actividad de menores **no salen de los dispositivos de los usuarios**. Esto elimina la mayoría de los riesgos de transferencia internacional.

Los únicos datos que se transfieren a servidores son los mínimos necesarios para la operación del servicio.

---

## 2. Flujo de Datos

### 2.1 Datos de Cuenta (servidor)

````Usuario (cualquier país)
    ↓ HTTPS/TLS 1.3
Supabase API Gateway (EE.UU. - multi-región)
    ↓
PostgreSQL (cifrado en reposo)
    ├── EE.UU. (us-east-1, us-west-2)
    ├── UE (eu-west-1, eu-central-1) ⚠️ Según plan
    └── Brasil (sa-east-1) ⚠️ Según plan

```text
### 2.2 Datos de Actividad de Menores (LocalFirst)

```Dispositivo del menor (LOCAL)
    │
    ├── Almacenamiento local (SQLite / IndexedDB)
    │
    └── Sincronización E2E → Dispositivo del padre (LOCAL)
         │
         └── Relay cifrado (opcional si no están en misma red)
              └── Servidor relay (blobs cifrados, no legibles)

```text
**El relay solo maneja blobs cifrados. ByeBut no puede descifrarlos.**

### 2.3 Pagos

```Usuario → ByeBut Backend → Mercado Pago API (Argentina/Brasil)
                                     │
                                     └── Datos: email, monto, plan (minimizados)

```text
---

## 3. Tabla de Transferencias

| Origen         | Destino              | Datos                                       | Base legal para transferencia  |            Garantía            |
| -------------- | -------------------- | ------------------------------------------- | :----------------------------: | :----------------------------: |
| Cualquier país | Supabase (EE.UU.)    | Cuenta, dispositivos, consentimientos, logs | Decisión de adecuación / SCCs  |     SCCs estándar de la UE     |
| Cualquier país | Supabase (UE)        | Ídem (si se elige región UE)                |     Mercado único digital      | No requiere garantía adicional |
| Cualquier país | Mercado Pago (AR/BR) | Email, monto, plan                          | SCCs / Binding Corporate Rules |              SCCs              |
| Cualquier país | Vercel (EE.UU.)      | App frontend (no almacena datos)            | No aplica (no hay tratamiento) |              N/A               |
| Cualquier país | Sentry (EE.UU.)      | Logs de error anónimos                      |   No aplica (datos anónimos)   |              N/A               |

---

## 4. Evaluación de Riesgos por País

| País de origen del usuario | Riesgo de transferencia | Comentario                                      |
| -------------------------- | :---------------------: | ----------------------------------------------- |
| **Uruguay**                |          Bajo           | Ley 18.331 - Nivel adecuado (reconocido por UE) |
| **Brasil**                 |          Bajo           | LGPD - Nivel adecuado                           |
| **España / UE**            |          Bajo           | GDPR - Plena protección                         |
| **Argentina**              |          Bajo           | Ley 25.326 - Nivel adecuado                     |
| **EE.UU.**                 |          Bajo           | Data Privacy Framework (UE-EE.UU.)              |
| **Otros países LATAM**     |       Bajo-Medio        | Evaluar caso por caso                           |

---

## 5. Garantías Aplicadas

### 5.1 Cláusulas Contractuales Tipo (SCCs)

| Proveedor    |    SCCs aplicadas    | Fecha de firma |
| ------------ | :------------------: | :------------: |
| Supabase     |     ⚠️ Pendiente     |       —        |
| Mercado Pago |     ⚠️ Pendiente     |       —        |
| Vercel       | N/A (no trata datos) |       —        |
| Sentry       | N/A (datos anónimos) |       —        |

### 5.2 Otras garantías

- **Minimización de datos:** Solo se transfieren los datos estrictamente necesarios
- **Cifrado en tránsito (TLS 1.3):** Todas las transferencias
- **Cifrado en reposo (AES-256):** Datos almacenados en servidores
- **E2E encryption:** Datos de actividad en relay (no descifrables por ByeBut)

---

## 6. Datos que NUNCA se transfieren internacionalmente

| Dato                               | Razón                                   |
| ---------------------------------- | --------------------------------------- |
| Historial de navegación de menores | LocalFirst - nunca sale del dispositivo |
| Apps usadas + tiempo               | LocalFirst                              |
| Mensajes y conversaciones          | LocalFirst + E2E                        |
| Ubicación GPS                      | LocalFirst                              |
| Fotos y videos                     | LocalFirst                              |
| Reglas configuradas                | LocalFirst                              |
| Métricas de bienestar              | LocalFirst                              |

---

## 7. Recomendaciones

1. **Formalizar SCCs** con Supabase y Mercado Pago a la mayor brevedad
2. **Configurar región de datos** en Supabase para mantener datos en UE si hay usuarios europeos
3. **Documentar** excepciones de transferencia si se implementan nuevas funcionalidades
4. **Revisar** este mapa anualmente o ante cambios significativos en la infraestructura
5. **Incluir** en la política de privacidad información clara sobre transferencias

---

## 8. Historial

| Versión | Fecha      | Cambio           |
| ------- | ---------- | ---------------- |
| 1.0     | 2026-07-25 | Creación inicial |
````
