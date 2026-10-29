# POLÍTICA DE RETENCIÓN DE DATOS – ByeBut

**Versión:** 1.0
**Fecha:** 2026-07-24
**Fase:** 1 – Estabilidad
**Cumplimiento:** GDPR Art.5(e), Uruguay Ley 18.331, COPPA

---

## 1. Principio rector

ByeBut aplica **privacidad por diseño** (GDPR Art.25). Los datos sensibles de menores se almacenan **localmente en los dispositivos familiares**, nunca en nuestra base de datos central.

Esta política aplica únicamente a los datos que sí se almacenan en Supabase.

---

## 2. Tablas y períodos de retención

| Tabla               | Tipo de dato                                  | Retención                                       | Justificación                                                                                                                  |
| ------------------- | --------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `audit_log`         | Eventos de seguridad y autenticación          | **7 años**                                      | Obligación legal de audit trail. GDPR considera los logs de seguridad necesarios para cumplimiento. Uruguay Ley 18.331 Art.18. |
| `activity_logs`     | Metadata de actividad (solo logs de conexión) | **90 días**                                     | Datos operativos. No contienen contenido de menores. Eliminación automática.                                                   |
| `relay_sessions`    | Metadata de sesiones de relay (no contenido)  | **30 días** activas; **7 días** cerradas        | Solo metadatos de conexión. Los payloads son E2E y nunca se almacenan.                                                         |
| `users`             | Cuentas de padres/tutores                     | Hasta cierre de cuenta + **30 días** de gracia  | GDPR Art.17 (derecho al olvido).                                                                                               |
| `devices`           | Dispositivos registrados                      | Hasta eliminación del dispositivo + **30 días** | Necesario para historial de auditoría de acceso.                                                                               |
| `subscriptions`     | Datos de facturación y plan                   | **7 años**                                      | Obligación fiscal y de facturación.                                                                                            |
| `curfew_configs`    | Configuración de horarios                     | Hasta eliminación + **30 días**                 | Datos de configuración, no sensibles.                                                                                          |
| `family_challenges` | Pactos familiares gamificados                 | **1 año** desde completado o cancelado          | Datos de bienestar digital.                                                                                                    |
| `family_state`      | Estado de gamificación                        | Hasta cierre de cuenta + **30 días**            | Datos de configuración.                                                                                                        |
| `xp_transactions`   | Ledger de XP y monedas                        | **1 año**                                       | Audit trail gamificación. Inmutable (no DELETE).                                                                               |

---

## 3. Datos que NUNCA se almacenan en la nube

Por diseño de privacidad (LocalFirst architecture), los siguientes datos **nunca llegan a Supabase**:

- 📵 Historial de navegación web
- 📱 Logs de uso de apps por menores
- 💬 Contenido de mensajes privados entre familias
- 🧠 Resultados de análisis de sentimiento
- ⏰ Registros de violaciones de toque de queda
- 📸 Capturas de pantalla o contenido multimedia
- 🔍 Búsquedas o actividad en línea de menores

Estos datos se procesan y almacenan **exclusivamente en el dispositivo local**.

---

## 4. Eliminación automática

### Jobs recomendados (Supabase Cron o pg_cron)

````sql
-- Limpiar relay_sessions cerradas con más de 7 días
DELETE FROM relay_sessions
WHERE is_active = FALSE
  AND closed_at < NOW() - INTERVAL '7 days';

-- Limpiar activity_logs con más de 90 días
DELETE FROM activity_logs
WHERE created_at < NOW() - INTERVAL '90 days';

-- Limpiar family_challenges completados hace más de 1 año
DELETE FROM family_challenges
WHERE status = 'completed'
  AND updated_at < NOW() - INTERVAL '1 year';

```text
> [!NOTE]
> Estos jobs deben configurarse en Supabase Dashboard → Database → Cron Jobs, o via `pg_cron` extension.

---

## 5. Derecho al olvido (GDPR Art.17)

Cuando un usuario solicita eliminación de cuenta:

1. Se eliminan en cascada todos los datos en tablas con `ON DELETE CASCADE`.
2. Los registros en `audit_log` se **anonimizán** (`user_id → NULL`) en lugar de eliminarse, para mantener el audit trail de seguridad.
3. Los datos de suscripción se conservan por obligación fiscal (7 años).
4. Se notifica al usuario la fecha de eliminación efectiva.

---

## 6. Responsable de datos

**Responsable:** ByeBut
**DPO de contacto:** privacidad@byebut.app
**Registro ante AGESIC (Uruguay):** _Pendiente de registro formal_

---

## 7. Historial de cambios

| Versión | Fecha      | Cambio                                |
| ------- | ---------- | ------------------------------------- |
| 1.0     | 2026-07-24 | Creación inicial – Fase 1 Estabilidad |
````
