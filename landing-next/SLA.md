# Residencia de Datos y Disponibilidad — ByeBut

**Fecha efectiva:** 3 de Noviembre de 2026

**Versión:** 1.1 — Revisión de exactitud (los compromisos contractuales de nivel de servicio se definen caso por caso en contratos Enterprise)

---

## 1. Alcance

Este documento describe cómo ByeBut gestiona la disponibilidad de sus servicios y dónde residen los datos. **No constituye un acuerdo de nivel de servicio (SLA) automático.** Los SLA con compromisos de uptime, créditos por incumplimiento y tiempos de respuesta específicos se negocian y firman por contrato, principalmente para clientes Enterprise.

## 2. Dónde residen los datos

La autenticación y la persistencia de algunas funciones utilizan servicios remotos. El flujo y la
ubicación de los datos dependen del módulo, de los proveedores que use y de la configuración
vigente. Que el registro de un dispositivo admita una modalidad de almacenamiento no implica que
todos los módulos funcionen en esa modalidad.

Este documento no ofrece una modalidad de despliegue local, autoalojado o en una región dedicada.
Consultá la Política de Privacidad y el alcance confirmado de cada servicio antes de enviar
información sensible.

## 3. Objetivos de disponibilidad (no garantizados)

Los siguientes valores son **objetivos de ingeniería**, no compromisos contractuales:

| Servicio | Objetivo típico |
|----------|-----------------|
| API y landing | Alta disponibilidad con balanceo estándar |
| Sidecars de IA | Degradación elegante: si un sidecar cae, el servicio principal sigue respondiendo |
| Pagos | Procesados por Mercado Pago (sandbox en desarrollo; producción según contrato) |

No se publica aquí un porcentaje de uptime verificado ni una garantía de disponibilidad.

## 4. Soporte

- **Canal:** a través del formulario de contacto y los canales indicados en tu contrato.
- **Tiempos de respuesta:** los tiempos de primera respuesta se acuerdan por contrato según el plan. No existe un SLA de respuesta publicado de forma automática.
- **Severidades:** se clasifican como P1 (crítico), P2 (alto), P3 (medio), P4 (bajo) según impacto.

## 5. Seguridad y certificaciones

Las medidas de seguridad dependen del servicio, de su configuración y del proveedor involucrado.
Este documento no certifica controles, auditorías externas ni cumplimiento normativo. No se
declaran certificaciones de seguridad o privacidad ni una auditoría HIPAA.

## 6. Créditos y compensaciones

No hay créditos automáticos por downtime. Cualquier compensación se evalúa caso por caso dentro de un contrato Enterprise que lo prevea expresamente.

## 7. Cambios a este documento

ByeBut puede actualizar este documento. Los cambios se publican en esta página con nueva fecha de vigencia.

---

*Para consultar el flujo de datos y las condiciones vigentes de un servicio, escribinos desde el formulario de contacto.*
