# Guía de Términos y Condiciones para Desarrolladores de Mercado Pago

## 📋 Resumen Ejecutivo

Los Términos y Condiciones para Desarrolladores de Mercado Pago establecen las reglas para usar la API de Mercado Pago. Al usar la API, ByeBut acepta estos términos automáticamente.

**Última modificación:** 14/08/2024  
**Jurisdicción:** Ley uruguaya, tribunales de Montevideo

## 🔑 Puntos Clave para ByeBut

### 1. Licencia de Uso

**Tipo de licencia:**
- Limitada
- No exclusiva
- Personal
- Revocable
- No transferible

**Permisos:**
- Facilitar, mejorar y potenciar el uso de servicios de Mercado Pago
- Permitir a la aplicación interactuar con el Contenido de Mercado Pago
- Realizar copias intermedias solo cuando sea estrictamente necesario
- Publicar el Contenido de Mercado Pago en la aplicación con medidas de seguridad

**Restricciones:**
- No comercializar o sublicenciar la API
- No distribuir el Contenido de Mercado Pago fuera de la aplicación
- No modificar, desensamblar o realizar ingeniería inversa de la API
- No usar robots, spiders o scraping para acceder al contenido

### 2. Acceso y Claves de Acceso

**Requisitos:**
- Mercado Pago puede requerir Claves de Acceso (passwords, access tokens)
- ByeBut debe mantener las claves en confidencialidad
- ByeBut es responsable del uso que se les dé a las claves
- ByeBut es responsable de las acciones realizadas al acceder a la API

**Implementación:**
```typescript
// Almacenar claves de forma segura
const APP_ID = process.env.MERCADOPAGO_APP_ID;
const APP_SECRET = process.env.MERCADOPAGO_APP_SECRET;
const ACCESS_TOKEN = process.env.MERCADOPAGO_ACCESS_TOKEN;

// Nunca exponer en frontend
// Nunca enviar en URLs
// Nunca compartir públicamente
```

### 3. Límites de Llamadas a la API

**Politica:**
- Mercado Pago puede limitar la cantidad de llamadas a la API
- Los límites se determinan según uso esperado y volumen
- Mercado Pago puede cobrar por llamadas que excedan el límite
- Mercado Pago puede interrumpir el acceso si se excede el límite
- Las llamadas no usadas no se acumulan

**Implementación:**
```typescript
// Implementar rate limiting en backend
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 100, // máximo 100 llamadas por ventana
  message: 'Too many requests from this IP',
});

router.use('/api/mercado-pago', limiter);
```

### 4. Restricciones de Marcas

**Palabras PROHIBIDAS en el título de la aplicación:**
- "mercado"
- "libre"
- "pago"
- "shops"
- "envíos"
- "crédito"

**Restricciones dentro de la aplicación:**
- No usar denominaciones anteriores
- No usar combinación de colores idénticos o similares a Mercado Pago
- No usar elementos de pantalla idénticos o similares
- No usar formato idéntico o similar que cause confusión

**Ejemplo:**
- ❌ INCORRECTO: "ByeBut Pago" / "ByeBut Shops"
- ✅ CORRECTO: "ByeBut" / "ByeBut Wellness"

### 5. Certificaciones (Developer Partner Program)

**Opciones:**
- Mercado Pago puede solicitar u otorgar certificaciones
- Certificaciones confirman que ByeBut conoce la API y usa buenas prácticas
- Certificaciones pueden dar acceso a beneficios adicionales
- ByeBut paga los costos de certificación

**Requisitos:**
- Cumplir con requisitos fijados por Mercado Pago
- Mercado Pago puede revocar certificaciones si no se cumplen requisitos
- Modificaciones a la aplicación pueden requerir recertificación

**Véase:** `MERCADOPAGO_DEV_PROGRAM_GUIDE.md` para más detalles.

### 6. Protección de Datos Personales

**Roles:**
- **Mercado Pago (Usuario):** Responsable de Tratamiento
- **ByeBut (Desarrollador):** Encargado de Tratamiento

**Obligaciones de ByeBut:**
- Tratar datos solo según instrucciones y autorizaciones de Mercado Pago
- Tratar datos exclusivamente para finalidades establecidas en los Términos
- No tratar datos fuera del contexto de los Términos
- ByeBut es el único responsable de tratamiento fuera del contexto

**Subcontratación:**
- Si ByeBut contrata subprocesadores, debe asegurar que:
  - Limiten el uso de datos a finalidades autorizadas
  - Tengan capacidad de mantener datos seguros y confidenciales
  - Cumplan con los Términos y Leyes de Protección de Datos

**Notificación de autoridades:**
- Notificar a Mercado Pago inmediatamente si recibe requerimientos de autoridades
- Colaborar con Mercado Pago para responder a requerimientos

**Indemnización:**
- ByeBut debe indemnizar a Mercado Pago por daños resultantes de incumplimiento

**Seguridad y confidencialidad:**
- Adoptar medidas técnicas y organizativas de seguridad adecuadas
- Notificar incidentes de privacidad a Mercado Pago (privacidad@mercadolibre.com)
- Colaborar en investigación y auditoría

**Plazo de conservación:**
- No conservar datos más tiempo del necesario
- Puede conservar datos adicionales si lo permiten leyes o si hay autorización del titular

### 7. Actividades Restringidas

**PROHIBIDO:**

A. Comercializar o sublicenciar la API para uso de terceros

B. Distribuir o publicar el Contenido de Mercado Pago fuera de la aplicación

C. Permitir vínculos a la API o Contenido desde fuera de la aplicación

D. Copiar, reproducir o almacenar el Contenido para fines no permitidos

E. Modificar, desensamblar o realizar ingeniería inversa de la API

F. Usar robots, spiders o scraping para acceder al contenido

G. Crear aplicaciones que violen Términos de Uso o leyes aplicables

H. Usar la API de manera que exceda volumen razonable o abuse del servicio

I. Permitir que la aplicación:
   - Sea falsa, incompleta, imprecisa o engañosa
   - Infrinja derechos de terceros (copyright, patentes, marcas, etc.)
   - Viole leyes aplicables (comercio, servicios financieros, protección al consumidor, etc.)
   - Sea difamatoria o amenazante
   - Contenga virus o rutinas dañinas
   - Perjudique el funcionamiento de Mercado Pago
   - Genere responsabilidad para Mercado Pago
   - **INFRA NORMAS PCI_DSS** (ver sección 10)
   - Capture o almacene datos de tarjetas de crédito/débito
   - Capture o almacene claves de seguridad o documentos de identidad no autorizados

J. Proporcionar datos a Mercado Pago sin garantizar veracidad y titularidad de derechos

### 8. Requisitos de Seguridad

**Medidas obligatorias:**

**(i) Programa de seguridad por escrito:**
- Cumplir con leyes y regulaciones aplicables
- Diseñado para garantizar seguridad, integridad y confidencialidad de datos
- Proteger contra procesamiento, pérdida, uso, divulgación o acceso no autorizados

**(ii) Política de seguridad informática:**
- Aplicable a empleados, dependientes, contratistas y proveedores
- Resguardar y garantizar seguridad de información confidencial

**(iii) Cumplimiento de Normas ISO:**
- ISO/IEC 27552:2019 (Gestión de la Privacidad)
- ISO/IEC 27001:2013 (Código de Prácticas de Gestión de Seguridad de la Información)

**(iv) Red segura:**
- Usar firewalls y proxies cuando corresponda
- Implementar política de contraseñas apropiada

**(v) Protección de datos de tarjetas:**
- Usar conexiones cifradas para transmisión de datos
- Tomar medidas para cuidado de información personal

**(vi) Gestión de vulnerabilidades:**
- Usar antivirus
- Sistemas operativos y aplicaciones actualizados
- Procedimientos seguros de desarrollo
- Auditorías internas

**(vii) Control de acceso:**
- Políticas de acceso lógico y físico
- Para sistemas e instalaciones

**(viii) Monitoreo constante:**
- Evaluar estado de seguridad en redes informáticas

**(ix) Cumplimiento PCI-DSS:**
- **OBLIGATORIO** si supera 2.500.000 transacciones/año con American Express
- **OBLIGATORIO** si supera 6.000.000 transacciones/año con otras tarjetas
- Debe proporcionar evidencia de certificación PCI-DSS vigente anualmente

**(x) SAQ (Self Assessment Questionnaire):**
- **OBLIGATORIO** si NO supera 6.000.000 transacciones/año
- **OBLIGATORIO** si NO supera 2.500.000 transacciones/año con American Express
- Completar SAQ proporcionado por Mercado Pago anualmente

**(xi) Clasificación de datos:**
- Clasificar datos según criticidad, controles y tratamientos

### 9. Incidentes de Seguridad

**Notificación:**
- Notificar incidente a Mercado Pago dentro de **24 horas**
- Usar formulario: [Google Form](https://docs.google.com/forms/d/e/1FAIpQLSeHWBN3reOqGm7H_ZqYtlLQBP9drp_KlekNH-4PAilGXru70g/viewform?usp=sf_link)
- Detallar circunstancias y particularidades
- Incluir toda información disponible y relevante

**Documentación adicional (24 horas):**
- Copia de comunicaciones de entes gubernamentales/regulatorios
- Demandas o peticiones ante justicia o entes gubernamentales
- Relacionadas con el incidente

**Medidas correctivas:**
- Tomar acciones correctivas solicitadas por Mercado Pago
- Cursar notificaciones a individuos afectados
- Seguir fases: detección, análisis, mitigación, erradicación, recuperación
- Notificar avance de medidas a Mercado Pago

**Reembolso:**
- Reembolsar a Mercado Pago costos y gastos razonablemente incurridos
- Por medidas correctivas y resarcitorias adicionales
- Por pedido escrito de Mercado Pago con detalle

**Declaraciones públicas:**
- NO emitir comunicados de prensa sin consentimiento escrito de Mercado Pago
- NO cursar notificaciones a individuos sin consentimiento
- NO realizar declaraciones públicas sin consentimiento
- Cooperar de buena fe con Mercado Pago

**Consecuencias:**
- Mercado Pago puede suspender o terminar relación contractual inmediatamente
- Si hay publicidad negativa por incidente

### 10. Modificaciones de la API

**Derechos de Mercado Pago:**
- No tiene obligación de actualizar la API
- Puede modificar la API en cualquier momento
- Puede modificar cantidad de llamadas permitidas
- Puede modificar bases de datos
- Puede modificar beneficios o funciones

**Responsabilidades de ByeBut:**
- Reconoce que actualizaciones pueden implicar cambios sustanciales
- Puede requerir cambios a la aplicación a cargo de ByeBut
- ByeBut debe mantener compatibilidad a su propio cargo y costo
- Mercado Pago no tiene obligación de brindar soporte o mantenimiento

### 11. Monitoreo y Auditorías

**Derechos de Mercado Pago:**
- Monitorear o supervisar uso de la API
- Monitorear funcionamiento de aplicaciones
- No se puede bloquear o interferir en monitoreo
- Puede contrarrestar métodos que bloqueen monitoreo

**Auditorías de seguridad:**
- Mercado Pago puede realizar auditorías si sospecha violación de seguridad
- Puede suspender acceso si hay incumplimiento
- Puede auditar periódicamente de forma aleatoria sin notificación previa
- Auditorías no invasivas sobre redes y aplicaciones
- Pueden incluir pedidos de documentación

**Cooperación:**
- ByeBut debe cooperar con auditorías
- Debe demostrar cumplimiento de Términos y Condiciones
- Mercado Pago proporciona resultados detallados
- ByeBut tiene 30 días para resolver inconvenientes identificados
- Si no resuelve, Mercado Pago puede suspender acceso sin preaviso

### 12. Exención y Limitación de Responsabilidad

**NO GARANTIZA:**
- Disponibilidad, uso continuo o ininterrumpido de la API
- Adecuación o idoneidad para propósitos determinados
- Ausencia de errores o comercialidad
- Funcionamiento seguro del sitio y servicios

**"EN EL ESTADO EN QUE SE ENCUENTREN":**
- La API se provee "as is", "con todos los defectos", "según disponibilidad"
- ByeBut asume el riesgo de utilizarla
- No aceptó términos sobre base de garantías no contenidas

**NO RESPONSABILIDAD:**
- Daños emergentes, directos, indirectos
- Lucro cesante o pérdida de chances
- Indemnización de cualquier naturaleza

### 13. Indemnidad

**ByeBut debe mantener indemnes a Mercado Pago por:**
- Reclamos administrativos, judiciales o extrajudiciales
- Daños, costos, gastos, condenas, sanciones, infracciones o pérdidas
- Originados en:
  - Uso que ByeBut haga de la API
  - Desarrollo, mantenimiento y contenidos de la aplicación
  - Violación de derechos de terceros
  - Incumplimiento de Términos y Condiciones
  - Uso del Contenido de Mercado Pago
  - Uso de la aplicación por usuarios
  - Falsedad o inexactitud de declaraciones
  - Divulgación o uso incorrecto de información confidencial

**Representación:**
- ByeBut faculta a Mercado Pago a intervenir y representarlo en reclamos
- Mercado Pago puede celebrar acuerdos transaccionales en nombre de ByeBut
- ByeBut no puede celebrar acuerdos sin consentimiento previo de Mercado Pago

### 14. Confidencialidad

**Información Confidencial incluye:**
- API
- Contenido de Mercado Pago
- Claves de Acceso
- Información recibida a través de la API
- Información provista por Mercado Pago

**Uso:**
- Solo usar cuando sea necesario para cumplir con Términos
- No divulgar información confidencial fuera de lo permitido

### 15. Terminación

**Derechos de Mercado Pago:**
- Revocar, suspender o interrumpir licencia de uso
- Sin expresión de causa
- En cualquier momento
- Sin necesidad de notificar
- Sin responsabilidad hacia ByeBut

**Por incumplimiento:**
- Mercado Pago puede adoptar medidas: advertencia, investigación, suspensión o revocación
- Sin previo aviso

**En caso de revocación, ByeBut debe:**
- Dejar de usar y acceder a la API y Contenido
- Pagar tarifas atrasadas y devengadas
- Destruir todas las copias intermedias del Contenido
- Dejar de identificarse como Desarrollador
- Dejar de usar Marcas de Mercado Pago

### 16. Jurisdicción y Ley Aplicable

**Jurisdicción:**
- Leyes vigentes en la República Oriental del Uruguay
- Tribunales de paz o tribunales de Montevideo

### 17. Modificaciones a los Términos

**Proceso:**
- Mercado Pago puede modificar Términos en cualquier momento
- Notifica cambios publicando versión actualizada en el Sitio
- Con expresión de fecha de última modificación
- Términos modificados entran en vigor a los 10 días de publicación

## ✅ Checklist de Cumplimiento para ByeBut

### Seguridad
- [ ] Implementar programa de seguridad por escrito
- [ ] Implementar política de seguridad informática
- [ ] Cumplir con ISO/IEC 27552:2019 (Gestión de la Privacidad)
- [ ] Cumplir con ISO/IEC 27001:2013 (Gestión de Seguridad de la Información)
- [ ] Construir red segura con firewalls y proxies
- [ ] Implementar política de contraseñas apropiada
- [ ] Usar conexiones cifradas para datos de tarjetas
- [ ] Mantener programa de gestión de vulnerabilidades
- [ ] Implementar control de acceso lógico y físico
- [ ] Monitorear constantemente estado de seguridad
- [ ] Clasificar datos según criticidad

### PCI-DSS
- [ ] Completar SAQ anualmente si < 6.000.000 transacciones/año
- [ ] Obtener certificación PCI-DSS si > 6.000.000 transacciones/año
- [ ] No capturar ni almacenar datos de tarjetas de crédito/débito
- [ ] No capturar ni almacenar datos de tarjetahabientes
- [ ] No capturar ni almacenar códigos de seguridad

### Protección de Datos
- [ ] Actuar como Encargado de Tratamiento
- [ ] Tratar datos solo según instrucciones de Mercado Pago
- [ ] Notificar a Mercado Pago requerimientos de autoridades
- [ ] Colaborar con Mercado Pago en respuestas a autoridades
- [ ] Indemnizar a Mercado Pago por incumplimientos
- [ ] Notificar incidentes de privacidad a privacidad@mercadolibre.com
- [ ] No conservar datos más tiempo del necesario
- [ ] Implementar medidas de seguridad adecuadas

### Marcas
- [ ] No usar "mercado", "libre", "pago", "shops", "envíos", "crédito" en título
- [ ] No usar colores idénticos o similares a Mercado Pago
- [ ] No usar elementos de pantalla idénticos o similares
- [ ] No usar formato idéntico o similar que cause confusión

### Incidentes
- [ ] Notificar incidentes a Mercado Pago dentro de 24 horas
- [ ] Usar formulario de Google para notificación
- [ ] Proporcionar documentación adicional en 24 horas
- [ ] Tomar medidas correctivas solicitadas
- [ ] Reembolsar costos a Mercado Pago si es solicitado
- [ ] No emitir declaraciones públicas sin consentimiento

### Auditorías
- [ ] Cooperar con auditorías de Mercado Pago
- [ ] Permitir monitoreo y supervisión
- [ ] No bloquear o interferir en monitoreo
- [ ] Resolver inconvenientes identificados en 30 días

### General
- [ ] Mantener claves de acceso en confidencialidad
- [ ] Implementar rate limiting para llamadas a API
- [ ] No comercializar o sublicenciar la API
- [ ] No distribuir Contenido de Mercado Pago fuera de la aplicación
- [ ] No realizar ingeniería inversa de la API
- [ ] No usar robots o scraping
- [ ] No crear aplicaciones que violen leyes aplicables
- [ ] No exceder volumen razonable de llamadas a API
- [ ] Indemnizar a Mercado Pago por reclamos
- [ ] Cumplir con todas las leyes aplicables en Uruguay

## 📞 Recursos

**Documentación Legal:**
- [Términos y Condiciones de Mercado Pago](https://www.mercadopago.com.uy/ayuda/299)
- [Términos y Condiciones para Desarrolladores](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/security/owasp)

**Notificación de Incidentes:**
- Formulario: [Google Form](https://docs.google.com/forms/d/e/1FAIpQLSeHWBN3reOqGm7H_ZqYtlLQBP9drp_KlekNH-4PAilGXru70g/viewform?usp=sf_link)
- Email: privacidad@mercadolibre.com

**Soporte Mercado Pago:**
- Email: developers@mercadopago.com
- Slack: #mercadopago-developers
- Discord: Comunidad de desarrolladores

## 🎯 Resumen

**Cumplimiento CRÍTICO para ByeBut:**
1. ✅ Seguridad: Implementar medidas según normas ISO
2. ✅ PCI-DSS: Completar SAQ anualmente o certificar según volumen
3. ✅ Datos Personales: Actuar como Encargado de Tratamiento
4. ✅ Incidentes: Notificar dentro de 24 horas
5. ✅ Marcas: No usar palabras prohibidas en título
6. ✅ Auditorías: Cooperar con auditorías de Mercado Pago
7. ✅ Indemnidad: Mantener indemnes a Mercado Pago

**Jurisdicción:** Uruguay, tribunales de Montevideo

**Última modificación:** 14/08/2024

Esta guía resume los puntos más relevantes de los Términos y Condiciones para Desarrolladores de Mercado Pago. ByeBut debe cumplir con todos estos términos para usar la API de Mercado Pago legalmente.