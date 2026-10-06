# TÉRMINOS Y CONDICIONES - BYEBUT

## Protección Especial para Datos de Menores

**Versión**: 1.0  
**Fecha de Vigencia**: [A definir]  
**Jurisdicción Principal**: República Oriental del Uruguay  
**Empresa**: ByeBut LATAM [Entidad legal a constituir]

---

## ⚠️ AVISO IMPORTANTE PARA PADRES/TUTORES

**ByeBut es una plataforma LocalFirst**. Esto significa que:

✅ Los datos de actividad de su hijo/a se almacenan EN SUS DISPOSITIVOS, no en nuestros servidores  
✅ Nosotros NO podemos ver qué hace su hijo/a online  
✅ Usted controla qué datos se guardan, dónde y por cuánto tiempo  
✅ Su hijo/a puede recuperar sus datos al cumplir la mayoría de edad

Esta arquitectura es fundamentalmente diferente de otras plataformas de control parental. Le recomendamos leer este documento completo para entender sus derechos y responsabilidades.

---

## 1. DEFINICIONES

**1.1 Partes**

- **"ByeBut" o "Nosotros"**: ByeBut LATAM, proveedor del software
- **"Usuario Adulto"**: Padre, madre, tutor legal o institución responsable
- **"Menor"**: Persona menor de 18 años (o edad legal según jurisdicción)
- **"Familia"**: Grupo familiar que usa ByeBut
- **"Institución"**: Escuela, hospital, organización autorizada

**1.2 Términos Técnicos**

- **"LocalFirst"**: Arquitectura donde los datos se almacenan primariamente en dispositivos locales, no en servidores centrales
- **"Datos de Actividad"**: Información sobre uso de apps, tiempo de pantalla, navegación, mensajes, ubicación
- **"Datos Agregados Anónimos"**: Métricas estadísticas sin información identificable
- **"Opt-in"**: Aceptación explícita y voluntaria de una funcionalidad opcional
- **"PII"**: Personally Identifiable Information (Información Personal Identificable)

---

## 2. MODELO DE RESPONSABILIDAD

### 2.1 Responsabilidad de ByeBut (Proveedor del Software)

**Nosotros SOMOS responsables de**:

- ✅ Proveer un software funcional y seguro
- ✅ Mantener la arquitectura LocalFirst prometida
- ✅ Corregir bugs y vulnerabilidades de seguridad
- ✅ Documentar claramente qué datos procesamos (si activás opt-ins)
- ✅ Cumplir con las regulaciones aplicables de privacidad

**Nosotros NO SOMOS responsables de**:

- ❌ El contenido que el Menor accede online (responsabilidad parental)
- ❌ La decisión de qué reglas aplicar (decisión familiar/institucional)
- ❌ Los datos almacenados en dispositivos del Usuario (son suyos)
- ❌ El uso que el Usuario hace de los datos del Menor
- ❌ Backups o pérdida de datos en dispositivos del Usuario

**Cláusula Clave**:

> ByeBut actúa como **proveedor de herramienta tecnológica**, no como custodio, procesador ni controlador de los datos de actividad del Menor. Estos datos permanecen bajo control directo del Usuario Adulto o Institución responsable.

### 2.2 Responsabilidad del Usuario Adulto

**Usted ES responsable de**:

- ✅ Obtener consentimiento legal para usar ByeBut con el Menor
- ✅ Decidir qué funcionalidades activar (monitoreo, reglas, etc.)
- ✅ Informar al Menor sobre el uso de ByeBut según su edad/madurez
- ✅ Respetar la privacidad y dignidad del Menor
- ✅ Cumplir con leyes locales de protección de menores
- ✅ Mantener seguro el dispositivo donde se guardan los datos
- ✅ Hacer backups de datos importantes (si lo considera necesario)
- ✅ Permitir al Menor acceder/exportar sus datos al cumplir 18 años

---

## 3. EDAD Y CONSENTIMIENTO

### 3.1 Edad Mínima del Usuario Adulto

- Debe tener 18+ años (Uruguay) o edad legal según jurisdicción
- Debe ser padre, madre, tutor legal o representante institucional autorizado

### 3.2 Edad del Menor

**Sin Restricción de Edad**:

- ByeBut puede usarse con menores de cualquier edad
- El Usuario Adulto determina si es apropiado según madurez del menor

**Consideraciones Especiales por Rango de Edad**:

**0-7 años** (Primera Infancia):

- Enfoque: Tiempo de pantalla, contenido apropiado
- Recomendación: Uso supervisado directo
- Menor generalmente no interactúa directamente con configuraciones

**8-12 años** (Niñez):

- Enfoque: Desarrollo de hábitos digitales saludables
- Recomendación: Involucrar al menor en establecer reglas
- Comenzar educación sobre privacidad digital

**13-17 años** (Adolescencia):

- Enfoque: Autonomía progresiva, co-gestión
- **Importante**: Respetar necesidad de privacidad creciente
- Recomendación: Transición gradual hacia auto-regulación

### 3.3 Consentimiento Parental

**Para Menores de 13 años** (COPPA-like):

- Usuario Adulto da consentimiento en nombre del Menor
- No se requiere consentimiento del Menor (decisión parental)

**Para Menores de 13-17 años** (Mejores Prácticas):

- **Recomendamos fuertemente** informar al Menor y obtener su acuerdo
- Promover diálogo familiar sobre uso de tecnología
- Respetar espacios de privacidad apropiados a la edad

**Al cumplir 18 años**:

- El Menor se convierte en Usuario Adulto con control total de sus datos
- Puede exportar, modificar o eliminar datos históricos
- Puede cambiar configuraciones o desactivar funcionalidades

---

## 4. RECOLECCIÓN Y PROCESAMIENTO DE DATOS

### 4.1 Arquitectura LocalFirst (Default)

**Datos que PERMANECEN en dispositivos locales** (no salen salvo opt-in):

| Tipo de Dato            | Dónde se Almacena       | ByeBut Puede Verlo |
| ----------------------- | ----------------------- | ------------------ |
| Historial navegación    | Dispositivo Menor/Padre | ❌ NO              |
| Apps usadas + tiempo    | Dispositivo Menor/Padre | ❌ NO              |
| Mensajes/conversaciones | Dispositivo Menor       | ❌ NO              |
| Ubicación GPS           | Dispositivo Menor/Padre | ❌ NO              |
| Fotos/videos            | Dispositivo Menor       | ❌ NO              |
| Reglas configuradas     | Dispositivo Padre       | ❌ NO              |
| Métricas de bienestar   | Dispositivo Padre       | ❌ NO              |

**Sincronización Local**:

- Dispositivos se comunican entre sí (P2P, WiFi local, Bluetooth)
- Datos cifrados en tránsito (E2E encryption)
- ByeBut NO intercepta ni almacena esta comunicación

### 4.2 Datos que ByeBut SÍ Procesa (Siempre)

**Datos de Cuenta (Mínimos)**:

- Email del Usuario Adulto (para login/recuperación)
- Número de dispositivos activados (para límites de plan)
- País/región (para cumplimiento legal regional)
- Fecha de creación de cuenta

**Datos Técnicos (Anónimos)**:

- Versión de app instalada
- Tipo de dispositivo (Android/iOS/Windows/etc.)
- Logs de errores (crash reports anónimos)

**Estos datos se procesan con finalidad**:

- Proveer el servicio
- Soporte técnico
- Mejorar seguridad
- Cumplimiento legal

### 4.3 Opt-In: Agregación Anonimizada (OPCIONAL)

**Si el Usuario Adulto ACTIVA esta opción**:

**Qué se envía**:

- Categorías de apps usadas (ej: "redes sociales", "educación")
- Tiempo total por categoría
- Franjas horarias de uso
- Región (nivel país/estado, no ciudad)
- Rango de edad del Menor (ej: "10-12 años")

**Qué NO se envía**:

- ❌ Nombres/IDs de usuarios
- ❌ Contenido de mensajes
- ❌ URLs específicas visitadas
- ❌ Ubicación precisa
- ❌ Fotos/videos
- ❌ Contactos o relaciones sociales

**Técnicas de Anonimización**:

- **Differential Privacy**: Ruido matemático agregado
- **K-Anonymity**: Mínimo 1000 usuarios con características similares
- **Aggregation**: Solo promedios/totales, nunca datos individuales

**Finalidad**:

- Investigación académica sobre bienestar digital infantil
- Reportes agregados para instituciones (ej: "promedio nacional")
- Mejorar algoritmos de recomendaciones de bienestar

**Revocación**:

- Usuario puede desactivar en cualquier momento
- Datos futuros dejan de enviarse inmediatamente
- Datos pasados permanecen en datasets agregados (no pueden "des-anonimizarse")

### 4.4 Opt-In: Backup en Cloud Privado del Usuario (OPCIONAL)

**Si el Usuario Adulto configura backup en su propio cloud**:

**Opciones Soportadas**:

- iCloud (Apple)
- Google Drive
- Nextcloud (self-hosted)
- Dropbox

**Funcionamiento**:

- Datos se cifran en dispositivo (E2E encryption)
- Se envían al cloud ELEGIDO POR EL USUARIO
- **ByeBut NO tiene las llaves de descifrado**
- Solo el Usuario puede acceder a estos backups

**Responsabilidad**:

- Usuario es responsable de seguridad de su cuenta de cloud
- ByeBut no controla, accede ni procesa estos backups
- Es como guardar un archivo ZIP cifrado en su Dropbox personal

### 4.5 Institucional: Deployment On-Premise (OPCIONAL)

**Si una Institución despliega ByeBut en su infraestructura**:

**Modelo**:

- ByeBut provee el software (licencia/SaaS)
- Institución provee servidores (propios o contratados)
- Datos quedan en servidores de la Institución

**ByeBut NO tiene acceso**:

- ❌ Datos de estudiantes/pacientes/usuarios
- ❌ Configuraciones institucionales
- ❌ Reportes generados

**ByeBut SÍ puede**:

- ✅ Proveer actualizaciones de software
- ✅ Soporte técnico (sin ver datos sensibles)
- ✅ Logs de performance (anónimos)

**Ejemplo: Plan Ceibal**:

- Plan Ceibal despliega ByeBut en servidores en Uruguay
- Datos de estudiantes uruguayos quedan en Uruguay
- ByeBut (empresa) no tiene acceso a datos de estudiantes

---

## 5. DERECHOS DEL MENOR

### 5.1 Derechos Durante la Minoría de Edad

**El Menor tiene derecho a**:

- ✅ Ser informado sobre el uso de ByeBut (según edad/madurez)
- ✅ Privacidad apropiada para su edad
- ✅ No ser avergonzado o expuesto por datos recogidos
- ✅ Participar en decisiones sobre reglas (según madurez)

**Recomendamos al Usuario Adulto**:

- Tener conversaciones abiertas sobre tecnología
- Adaptar nivel de monitoreo a la edad y madurez
- Respetar espacios de privacidad apropiados
- Usar ByeBut como herramienta educativa, no punitiva

### 5.2 Derechos al Cumplir 18 Años (o Mayoría de Edad)

**Transición Automática**:

- Al configurar fecha de nacimiento, ByeBut calcula mayoría de edad
- 30 días antes, notifica al Menor y Usuario Adulto

**El Ahora-Adulto puede**:

- ✅ **Exportar** todos sus datos históricos (formato abierto JSON/CSV)
- ✅ **Eliminar** datos que considere inapropiados
- ✅ **Transferir** control de su cuenta a su nombre
- ✅ **Desconectar** dispositivos de padres
- ✅ **Cambiar** todas las configuraciones

**Usuario Adulto debe**:

- ❌ NO puede impedir exportación/eliminación
- ⚠️ Puede conservar una copia de datos (responsabilidad propia)
- ✅ Debe respetar autonomía del ahora-adulto

**Cláusula Clave**:

> Los datos del Menor son, en última instancia, **del Menor**. El Usuario Adulto tiene custodia temporal durante la minoría de edad, pero no ownership permanente. ByeBut facilita la transición de custodia a propiedad al cumplir 18 años.

### 5.3 Derecho al Olvido (Durante Minoría de Edad)

**Situaciones Especiales**:

**Menor solicita eliminar datos** (13-17 años):

- Usuario Adulto debe considerar seriamente la solicitud
- ByeBut recomienda diálogo familiar
- Si hay desacuerdo irreconciliable, consultar con profesional

**Divorcio/Separación**:

- Ambos padres deben acordar uso continuado
- En caso de disputa, resolución judicial
- ByeBut no toma partido, solo ejecuta órdenes judiciales

**Fallecimiento del Usuario Adulto**:

- Herederos o nuevo tutor legal asume control
- Datos del Menor se preservan para el Menor
- ByeBut provee asistencia en transición

---

## 6. SEGURIDAD Y PROTECCIÓN DE DATOS

### 6.1 Medidas Técnicas

**En Dispositivos**:

- Cifrado en reposo (AES-256)
- Cifrado en tránsito (TLS 1.3)
- Autenticación biométrica (si disponible)
- Sesión auto-expire por inactividad

**En Sincronización**:

- E2E encryption entre dispositivos
- Perfect forward secrecy
- Certificado pinning

**En Servidores ByeBut** (para datos de cuenta):

- Cifrado en reposo
- Firewall + WAF
- Penetration testing anual
- Logs de acceso con seguridad enterprise

### 6.2 Acceso Restringido

**Quién puede acceder a datos de actividad del Menor**:

| Actor                | Acceso     | Condiciones                              |
| -------------------- | ---------- | ---------------------------------------- |
| **Menor**            | Parcial    | Solo lo que configuración permite        |
| **Usuario Adulto**   | Completo   | Durante minoría de edad                  |
| **ByeBut Empresa**   | ❌ NINGUNO | Arquitectura LocalFirst                  |
| **Institución**      | Completo   | Si deployment on-premise                 |
| **Gobierno/Policía** | Limitado   | Solo con orden judicial + Usuario Adulto |
| **Terceros**         | ❌ NINGUNO | Sin excepciones                          |

**Cláusula Anti-Backdoor**:

> ByeBut se compromete a NO implementar puertas traseras, accesos remotos no autorizados ni mecanismos de vigilancia ocultos. Si una autoridad solicita acceso a datos de un Menor, requerimos orden judicial válida Y notificamos al Usuario Adulto (salvo prohibición judicial explícita).

### 6.3 Breach Notification

**Si ocurre un breach de seguridad**:

**Notificación en 72 horas** (GDPR-compliant):

- Email a Usuario Adulto
- Descripción del incidente
- Datos potencialmente afectados
- Medidas tomadas

**Importante**:

- Como arquitectura LocalFirst, breach de ByeBut NO expone datos de actividad del Menor
- Solo podría afectar: emails de cuenta, configuraciones generales
- Datos sensibles están en dispositivos del Usuario, no en ByeBut

---

## 7. JURISDICCIÓN Y CUMPLIMIENTO LEGAL

### 7.1 Leyes Aplicables

**Uruguay** (Jurisdicción Principal):

- Ley 18.331 - Protección de Datos Personales
- Ley 17.823 - Código de la Niñez y la Adolescencia
- Ley 19.670 - Desconexión Digital (para empleados, pero principios aplicables)

**Internacional**:

- GDPR (Unión Europea)
- LGPD (Brasil)
- COPPA (USA)
- PIPEDA (Canadá)

**Principio de Jurisdicción**:

- Si Usuario y Menor están en Uruguay → ley uruguaya
- Si están en Brasil → LGPD aplica
- Si multinacional → la más estricta aplica

### 7.2 Compliance Específico por Región

**GDPR (Europa)**:

- ✅ Lawful basis: Consentimiento parental
- ✅ Data minimization: LocalFirst por diseño
- ✅ Right to access: Exportar datos
- ✅ Right to erasure: Eliminar cuenta + datos
- ✅ Data portability: Formato abierto
- ✅ Privacy by design: Arquitectura LocalFirst

**LGPD (Brasil)**:

- ✅ Base legal: Consentimiento + proteção do menor
- ✅ Dados ficam no Brasil (se deployment local ou opt-out de cloud)
- ✅ ANPD notification em caso de breach
- ✅ Direitos do titular (acesso, correção, eliminação)

**COPPA (USA)**:

- ✅ Parental consent antes de recoger datos de <13
- ✅ Notificação clara de práticas de dados
- ✅ Opção de revisar e eliminar dados
- ✅ NO disclosure a terceros sin consentimiento
- ⚠️ Nota: Como LocalFirst, cumplimiento es superior a requisitos mínimos

### 7.3 Solicitudes Gubernamentales

**Transparencia Total**:

- Publicamos reporte anual de solicitudes recibidas
- Indicamos cuántas fueron rechazadas, cumplidas, en proceso

**Proceso**:

1. Gobierno solicita datos de un Menor
2. ByeBut valida legalidad de la solicitud
3. Si válida, ByeBut notifica al Usuario Adulto (salvo prohibición judicial)
4. ByeBut provee lo que tiene (datos de cuenta, NO de actividad)
5. Usuario Adulto decide si provee datos de dispositivos locales

**Cláusula Clave**:

> ByeBut NO puede entregar datos de actividad del Menor porque NO los tiene. Solo podemos entregar: email de cuenta, fecha de registro, plan contratado, dispositivos registrados. Los datos sensibles están en poder del Usuario Adulto, quien decide si cumple con la solicitud gubernamental.

---

## 8. CAMBIOS A ESTOS TÉRMINOS

### 8.1 Notificación de Cambios

**Cambios Menores** (clarificaciones, typos):

- Notificación in-app
- Email a Usuario Adulto
- 7 días para revisión

**Cambios Sustanciales** (afectan privacidad/funcionalidad):

- Notificación destacada in-app
- Email con resumen de cambios
- **30 días para aceptar o rechazar**
- Si rechaza, puede exportar datos y cerrar cuenta

**Cambios que NUNCA haremos sin consentimiento explícito**:

- ❌ Cambiar de LocalFirst a cloud-first
- ❌ Empezar a recoger datos que antes no recogíamos
- ❌ Vender o monetizar datos de Menores
- ❌ Compartir con terceros no declarados

### 8.2 Versiones Anteriores

- Todas las versiones de T&C se archivan en: [URL]
- Usuario puede ver qué aceptó en cada momento
- Cambios se registran con timestamp y changelog

---

## 9. CONTACTO Y SOPORTE

### 9.1 Consultas sobre Privacidad

**Data Protection Officer**:

- Email: privacy@byebut.com
- Formulario web: [URL]
- Respuesta en 72 horas

### 9.2 Soporte Técnico

- Email: support@byebut.com
- Chat in-app
- FAQ: [URL]
- Comunidad: [URL foro]

### 9.3 Reportar Abuso

**Si crees que un Usuario Adulto está abusando de ByeBut**:

- Email: abuse@byebut.com
- Investigamos todas las denuncias
- Podemos suspender cuentas por violaciones

**Ejemplos de abuso**:

- Monitoreo excesivo e inapropiado para la edad
- Compartir públicamente datos privados del Menor
- Uso de datos para humillar o castigar desproporcionadamente

---

## 10. ACEPTACIÓN DE TÉRMINOS

### 10.1 Por el Usuario Adulto

Al crear una cuenta y usar ByeBut, usted:

☑ Confirma tener 18+ años (o edad legal en su jurisdicción)  
☑ Confirma ser padre, madre, tutor legal o representante institucional autorizado  
☑ Ha leído y entendido estos Términos  
☑ Entiende la arquitectura LocalFirst y sus implicaciones  
☑ Acepta responsabilidad por el uso de ByeBut con el Menor  
☑ Se compromete a respetar derechos y dignidad del Menor  
☑ Se compromete a facilitar transición cuando Menor cumpla 18 años

### 10.2 Registro del Menor

**Para Menores 13-17 años** (opcional pero recomendado):

- ByeBut puede mostrar resumen adaptado a la edad
- Menor puede aceptar (no es legalmente vinculante, pero éticamente valioso)
- Fomenta transparencia y diálogo familiar

---

## 11. ANEXO: GLOSARIO PARA FAMILIAS

**¿Qué significa LocalFirst?**

> Que los datos se guardan en tus dispositivos (tu celular, tablet, laptop), no en los servidores de ByeBut. Es como tener tus fotos en tu computadora vs en Facebook.

**¿ByeBut puede ver lo que hace mi hijo/a?**

> No. Técnicamente no podemos, porque los datos no pasan por nuestros servidores. Solo vos (el padre/madre) podés ver eso, en tu propio dispositivo.

**¿Qué pasa si pierdo mi celular?**

> Si no hiciste backup, perdés los datos (como perderías fotos si tu celular no tiene backup). Por eso ByeBut ofrece backup cifrado en TU nube (iCloud, Google Drive). Pero igual NO tenemos acceso nosotros.

**¿Puedo cambiarme a otra app de control parental?**

> Sí. Podés exportar todos los datos en formato abierto (JSON, CSV) y llevártelos a donde quieras. No te "encerramos".

**¿Qué ve ByeBut entonces?**

> Solo tu email (para login), cuántos dispositivos tenés (para límite de plan), y tu país (para cumplir leyes locales). Nada sobre qué hace tu hijo/a.

**¿Es más seguro que Qustodio u otras apps?**

> Sí, porque si hackean ByeBut, los hackers NO tienen acceso a los datos de tu familia (están en tus dispositivos). En Qustodio/Bark, si hackean la empresa, exponen datos de millones de menores.

---

**Última Actualización**: [Fecha]  
**Versión**: 1.0  
**Efectiva desde**: [Fecha]

---

**¿Preguntas? Contactanos: legal@byebut.com**
