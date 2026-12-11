# Residencia de Datos y Disponibilidad — ByeBut

**Fecha efectiva:** 3 de Noviembre de 2026

**Versión:** 1.1 — Revisión de exactitud (los compromisos contractuales de nivel de servicio se definen caso por caso en contratos Enterprise)

---

## 1. Alcance

Este documento describe cómo ByeBut gestiona la disponibilidad de sus servicios y dónde residen los datos. **No constituye un acuerdo de nivel de servicio (SLA) automático.** Los SLA con compromisos de uptime, créditos por incumplimiento y tiempos de respuesta específicos se negocian y firman por contrato, principalmente para clientes Enterprise.

## 2. Dónde residen los datos

ByeBut opera en dos modos:

- **Modo Cloud (por defecto):** autenticación y base de datos se alojan en infraestructura gestionada (Supabase, Postgres, Redis). Los datos se procesan en la región configurada del proveedor.
- **Modo On-Premises / Self-hosted:** para clientes con requisitos de soberanía, la plataforma puede desplegarse dentro de la infraestructura del cliente. En ese modo, los datos no salen del perímetro del cliente.

Si tu organización requiere que los datos residan en un territorio específico, debe contratarse el modo on-premises o una región dedicada acordada por contrato.

## 3. Objetivos de disponibilidad (no garantizados)

Los siguientes valores son **objetivos de ingeniería**, no compromisos contractuales:

| Servicio | Objetivo típico |
|----------|-----------------|
| API y landing | Alta disponibilidad con balanceo estándar |
| Sidecars de IA | Degradación elegante: si un sidecar cae, el servicio principal sigue respondiendo |
| Pagos | Procesados por Mercado Pago (sandbox en desarrollo; producción según contrato) |

El uptime real se mide internamente, pero no se publica un porcentaje garantizado ni un status page público en este momento.

## 4. Soporte

- **Canal:** a través del formulario de contacto y los canales indicados en tu contrato.
- **Tiempos de respuesta:** los tiempos de primera respuesta se acuerdan por contrato según el plan. No existe un SLA de respuesta publicado de forma automática.
- **Severidades:** se clasifican como P1 (crítico), P2 (alto), P3 (medio), P4 (bajo) según impacto.

## 5. Compromisos de seguridad (prácticas vigentes)

- Contraseñas y tokens gestionados por el proveedor de autenticación.
- Rate limiting (limitación de peticiones por IP) activo en producción.
- Validación de webhooks de pago mediante firma HMAC.
- Secretos cargados desde variables de entorno, nunca hardcodeados.
- Logs de auditoría para acciones sensibles.

Estos son controles implementados, no certificaciones. ByeBut no ostenta certificaciones ISO 27001, SOC 2 ni auditorías HIPAA a la fecha.

## 6. Créditos y compensaciones

No hay créditos automáticos por downtime. Cualquier compensación se evalúa caso por caso dentro de un contrato Enterprise que lo prevea expresamente.

## 7. Cambios a este documento

ByeBut puede actualizar este documento. Los cambios se publican en esta página con nueva fecha de vigencia.

---

*Para consultas sobre residencias de datos, despliegue on-premises o acuerdos de nivel de servicio, contactá al equipo comercial.*
