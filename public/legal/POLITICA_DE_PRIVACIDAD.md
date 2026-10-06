# POLÍTICA DE PRIVACIDAD - BYEBUT

**Versión**: 1.0  
**Efectiva desde**: [Fecha]  
**Última actualización**: 22 Julio 2026

---

## 🔒 En Pocas Palabras

**ByeBut es diferente**: Los datos de actividad de tu hijo/a **no salen de tus dispositivos**. Nosotros no los vemos, no los almacenamos en nuestros servidores, y no los procesamos.

Esta es una versión resumida. Para detalles completos, ver [Términos y Condiciones](./TERMINOS_Y_CONDICIONES_MENORES.md).

---

## 📱 Qué Datos Permanecen EN TUS DISPOSITIVOS

Estos datos **NUNCA salen** hacia servidores de ByeBut (salvo que actives opciones específicas):

- ✅ Historial de navegación
- ✅ Apps usadas y tiempo en cada una
- ✅ Mensajes y conversaciones
- ✅ Ubicación GPS
- ✅ Fotos y videos
- ✅ Contactos
- ✅ Reglas que configuraste
- ✅ Métricas de bienestar

**Almacenamiento**: SQLite en tu dispositivo, IndexedDB en navegador  
**Sincronización**: Entre tus dispositivos con cifrado end-to-end  
**Acceso de ByeBut**: ❌ NINGUNO (técnicamente imposible)

---

## 🏢 Qué Datos SÍ Procesamos

Solo procesamos lo mínimo para proveer el servicio:

### Datos de Cuenta

- Email (para login y recuperación)
- Password (hasheado con bcrypt, nunca en texto plano)
- País/región (para cumplimiento legal)
- Fecha de registro

### Datos de Dispositivos

- Device ID (hash anónimo)
- Tipo de dispositivo (Android/iOS/Windows)
- Versión de app instalada
- Última vez que se conectó

### Datos de Facturación (si pagas)

- Plan contratado
- Método de pago (procesado por Mercado Pago, nosotros NO vemos tu tarjeta)
- Historial de facturas

**Dónde se almacenan**: PostgreSQL cifrado (Supabase)  
**Quién puede acceder**: Solo personal autorizado de ByeBut, con auditoría  
**Cuánto tiempo**: Mientras tengas cuenta activa + 90 días después de cerrarla

---

## 🔐 Cómo Protegemos tus Datos

### En Dispositivos

- Cifrado en reposo (AES-256)
- Biometric unlock (si disponible)
- Auto-wipe después de intentos fallidos

### En Sincronización

- End-to-end encryption (E2E)
- Tus dispositivos tienen las llaves, nosotros NO
- Relay ciego: solo forward blobs cifrados

### En Servidores

- Cifrado en reposo y en tránsito (TLS 1.3)
- Firewall + WAF
- Penetration testing anual
- Logs de acceso con seguridad enterprise

---

## 📊 Métricas Anónimas (OPCIONAL)

Si activás esta opción, podemos recolectar métricas agregadas como:

**Qué SÍ enviamos**:

- Categorías de apps (ej: "redes sociales", no "Instagram")
- Tiempo total por categoría (no individual)
- Rango de edad ("10-12 años", no fecha de nacimiento exacta)
- Región ("LATAM", no ciudad específica)

**Qué NO enviamos**:

- ❌ Nombres o IDs
- ❌ URLs específicas
- ❌ Contenido de mensajes
- ❌ Ubicación precisa
- ❌ Fotos o videos

**Técnica**: Differential privacy (ruido matemático) + K-anonymity (mínimo 1000 usuarios)  
**Finalidad**: Investigación sobre bienestar digital infantil  
**Desactivar**: En cualquier momento desde configuración

---

## 👨‍👩‍👧 Derechos del Menor

### Durante la Minoría de Edad

- Derecho a ser informado sobre uso de ByeBut
- Privacidad apropiada para su edad
- Participar en decisiones sobre reglas (según madurez)

### Al Cumplir 18 Años

- **Exportar** todos sus datos históricos
- **Eliminar** datos que considere inapropiados
- **Transferir** control de cuenta a su nombre
- **Desconectar** dispositivos de padres

**Importante**: Los datos son del Menor. Los padres tienen custodia temporal, no ownership permanente.

---

## 🌎 Cumplimiento Legal

### Uruguay (Jurisdicción Principal)

- Ley 18.331 - Protección de Datos Personales
- Ley 17.823 - Código de la Niñez y la Adolescencia

### Internacional

- **GDPR** (Europa): Minimización real, no solo declarada
- **LGPD** (Brasil): Datos quedan en Brasil si usuario está en Brasil
- **COPPA** (USA): Protección superior a requisitos mínimos

---

## 🚫 Lo que NUNCA Haremos

- ❌ Vender tus datos o los de tu hijo/a
- ❌ Compartir con terceros (sin tu consentimiento explícito)
- ❌ Implementar "master keys" o backdoors
- ❌ Cambiar de LocalFirst a cloud-first
- ❌ Usar datos de menores para publicidad o perfilado

---

## 🔄 Cambios a esta Política

**Cambios Menores**: Email + 7 días de aviso  
**Cambios Sustanciales**: Email destacado + 30 días + opción de exportar y cerrar cuenta

**Nunca haremos sin tu consentimiento**:

- Cambiar arquitectura LocalFirst
- Recolectar datos que antes no recolectábamos
- Compartir con nuevos terceros

---

## 📞 Contacto

**Privacidad**: privacy@byebut.com  
**Soporte**: support@byebut.com  
**Data Protection Officer**: dpo@byebut.com

**Respuesta en**: 72 horas

---

## ❓ Preguntas Frecuentes

### ¿Por qué es diferente a Qustodio o Bark?

Ellos envían todos los datos a sus servidores para procesarlos. Nosotros NO - los datos quedan en tus dispositivos.

### ¿Qué pasa si hackean ByeBut?

Los hackers NO tendrían acceso a los datos de actividad de tu hijo/a (están en tus dispositivos, no en nuestros servidores). Solo podrían ver emails de cuentas.

### ¿Puedo exportar mis datos?

Sí, en cualquier momento. Formato JSON/CSV abierto.

### ¿Puedo migrar a otra app?

Sí, exportás tus datos y los llevás donde quieras.

### ¿ByeBut puede recuperar mi contraseña?

No. Si la olvidás, podemos resetear (con verificación de email), pero NO podemos ver tu contraseña actual.

### ¿Funciona offline?

Sí. Como los datos están en tus dispositivos, funciona sin internet. La sincronización ocurre cuando volvés a conectarte.

---

**Ver también**:

- [Términos y Condiciones Completos](./TERMINOS_Y_CONDICIONES_MENORES.md)
- [Arquitectura Técnica LocalFirst](../docs/ARQUITECTURA_LOCALFIRST_TECNICA.md)
- [Comparación con Competencia](../docs/POSICIONAMIENTO_VS_COMPETENCIA.md)

---

**Última actualización**: 22 Julio 2026  
**Versión**: 1.0
