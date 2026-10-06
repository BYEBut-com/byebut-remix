# REGISTRO DE ACTIVIDADES DE TRATAMIENTO (RoPA)

## ByeBut Remix – Bienestar Digital Familiar

**Versión:** 1.0  
**Fecha:** 2026-07-25  
**Base Legal:** GDPR Art. 30  
**Responsable:** ByeBut LATAM

---

## 1. Identificación del Responsable

| Campo                | Valor                 |
| -------------------- | --------------------- |
| **Nombre**           | ByeBut LATAM          |
| **DPO**              | privacidad@byebut.app |
| **Representante UE** | Por designar          |
| **Registro AGESIC**  | Pendiente             |

---

## 2. Registro de Actividades de Tratamiento

### 2.1 Gestión de Cuentas de Usuario

| Campo                              | Detalle                                                      |
| ---------------------------------- | ------------------------------------------------------------ |
| **Finalidad**                      | Gestión de cuentas de padres/tutores para acceso al servicio |
| **Base legal**                     | GDPR Art. 6(1)(b) - Ejecución de un contrato                 |
| **Categorías de interesados**      | Padres, madres, tutores legales                              |
| **Categorías de datos**            | Email, nombre/alias, contraseña (hash), idioma, zona horaria |
| **Destinatarios**                  | Supabase (subprocesador)                                     |
| **Transferencias internacionales** | Posible a EE.UU. (ver sección 3)                             |
| **Plazo de conservación**          | Hasta cierre de cuenta + 30 días                             |
| **Medidas de seguridad**           | Cifrado en reposo (AES-256), TLS 1.3, RLS, rate limiting     |

### 2.2 Registro de Dispositivos

| Campo                         | Detalle                                                                     |
| ----------------------------- | --------------------------------------------------------------------------- |
| **Finalidad**                 | Vincular dispositivos de menores a la cuenta del tutor                      |
| **Base legal**                | GDPR Art. 6(1)(b) - Ejecución de un contrato                                |
| **Categorías de interesados** | Padres/tutores y menores                                                    |
| **Categorías de datos**       | Device ID (hash), tipo de dispositivo, nombre, versión app, última conexión |
| **Destinatarios**             | Supabase (subprocesador)                                                    |
| **Plazo de conservación**     | Hasta eliminación del dispositivo + 30 días                                 |
| **Medidas de seguridad**      | Cifrado en reposo, RLS, autenticación requerida                             |

### 2.3 Gestión de Consentimientos

| Campo                         | Detalle                                                                                         |
| ----------------------------- | ----------------------------------------------------------------------------------------------- |
| **Finalidad**                 | Registrar consentimientos versionados (GDPR Art. 7)                                             |
| **Base legal**                | GDPR Art. 6(1)(c) - Obligación legal                                                            |
| **Categorías de interesados** | Padres/tutores (y menores vía representante)                                                    |
| **Categorías de datos**       | Tipo de consentimiento, versión del documento, IP, user agent, timestamp, metadatos adicionales |
| **Destinatarios**             | Supabase (subprocesador)                                                                        |
| **Plazo de conservación**     | 7 años (obligación legal de audit trail)                                                        |
| **Medidas de seguridad**      | Cifrado en reposo, RLS, inmutabilidad vía trigger                                               |

### 2.4 Procesamiento de Pagos (Mercado Pago)

| Campo                              | Detalle                                                              |
| ---------------------------------- | -------------------------------------------------------------------- |
| **Finalidad**                      | Gestión de suscripciones y facturación                               |
| **Base legal**                     | GDPR Art. 6(1)(b) - Ejecución de un contrato                         |
| **Categorías de interesados**      | Titulares de cuentas con plan de pago                                |
| **Categorías de datos**            | Email, plan contratado, estado de suscripción, fechas de facturación |
| **Destinatarios**                  | Mercado Pago (subprocesador)                                         |
| **Transferencias internacionales** | Posible a Argentina/Brasil                                           |
| **Plazo de conservación**          | 7 años (obligación fiscal)                                           |
| **Medidas de seguridad**           | Minimización de datos, tokenización de pagos                         |

### 2.5 Datos de Actividad de Menores (LocalFirst)

| Campo                              | Detalle                                                                                            |
| ---------------------------------- | -------------------------------------------------------------------------------------------------- |
| **Finalidad**                      | Bienestar digital familiar (control parental)                                                      |
| **Base legal**                     | GDPR Art. 8 - Consentimiento parental                                                              |
| **Categorías de interesados**      | Menores de edad                                                                                    |
| **Categorías de datos**            | Historial de navegación, apps usadas, tiempo de pantalla, mensajes, ubicación, reglas configuradas |
| **Almacenamiento**                 | **LOCAL – dispositivo del usuario** (no en servidores ByeBut)                                      |
| **Destinatarios**                  | **NINGUNO** – ByeBut no almacena ni procesa estos datos                                            |
| **Transferencias internacionales** | No aplica (datos no salen del dispositivo)                                                         |
| **Plazo de conservación**          | Controlado por el usuario en su dispositivo                                                        |
| **Medidas de seguridad**           | Cifrado E2E en tránsito, AES-256 en reposo local                                                   |

### 2.6 Registro de Auditoría

| Campo                         | Detalle                                                               |
| ----------------------------- | --------------------------------------------------------------------- |
| **Finalidad**                 | Seguridad, detección de accesos no autorizados, cumplimiento          |
| **Base legal**                | GDPR Art. 6(1)(f) - Interés legítimo (seguridad)                      |
| **Categorías de interesados** | Todos los usuarios                                                    |
| **Categorías de datos**       | ID de usuario, tipo de evento, IP, user agent, timestamp, éxito/fallo |
| **Destinatarios**             | Supabase (subprocesador)                                              |
| **Plazo de conservación**     | 7 años                                                                |
| **Medidas de seguridad**      | Inmutabilidad, acceso restringido a administradores                   |

---

## 3. Transferencias Internacionales

| Subprocesador     | Ubicación             | Datos                                                | Garantía                            |
| ----------------- | --------------------- | ---------------------------------------------------- | ----------------------------------- |
| Supabase          | EE.UU. / Multi-región | Datos de cuenta, dispositivos, consentimientos, logs | SCCs (Cláusulas Contractuales Tipo) |
| Mercado Pago      | Argentina / Brasil    | Datos de pago (minimizados)                          | DPA + SCCs                          |
| Hosting/Vercel    | EE.UU. / Global       | Aplicación frontend                                  | SCCs                                |
| Sentry (opcional) | EE.UU.                | Logs de error anónimos                               | DPA + SCCs                          |

---

## 4. Medidas de Seguridad Técnicas y Organizativas

### Técnicas

- Cifrado en reposo (AES-256) para datos en Supabase
- Cifrado en tránsito (TLS 1.3) para todas las comunicaciones
- Cifrado end-to-end (Web Crypto) para datos de actividad en sincronización
- Row Level Security (RLS) en PostgreSQL
- Rate limiting por IP y por ruta
- Helmet (headers de seguridad HTTP)
- Autenticación JWT con Supabase Auth
- Auditoría de todos los eventos de seguridad

### Organizativas

- Acceso a datos solo para personal autorizado
- Formación en privacidad para el equipo
- Procedimiento de notificación de brechas (72h)
- Designación de DPO
- Evaluaciones de impacto (DPIA) periódicas

---

## 5. Historial de Revisiones

| Versión | Fecha      | Cambios          | Aprobado por |
| ------- | ---------- | ---------------- | ------------ |
| 1.0     | 2026-07-25 | Creación inicial | DPO          |
