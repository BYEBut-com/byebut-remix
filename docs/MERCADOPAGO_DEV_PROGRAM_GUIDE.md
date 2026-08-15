# Guía del Programa <dev>program de Mercado Pago

## 📋 ¿Qué es <dev>program?

El **<dev>program** es el programa de beneficios para desarrolladores de Mercado Pago que reconoce a aquellos que integran sus soluciones de pago.

### Características Principales

- **Certificaciones gratuitas**: Exámenes en línea gratuitos para productos específicos
- **Integrator ID**: Identificador único de desarrollador certificado
- **Beneficios exclusivos**: Acceso a ventajas especiales al certificarse
- **Certificadables**: Certificados descargables con código QR de autenticación
- **Insignias**: Identificadores visuales para perfiles profesionales
- **Compartible**: Certificables e insignias pueden compartirse en redes sociales

## 🎯 Beneficios para ByeBut

### 1. Credibilidad Técnica
- Certificación oficial de Mercado Pago
- Reconocimiento como integrador certificado
- Mayor confianza de clientes enterprise

### 2. Beneficios Exclusivos
- Acceso a features beta
- Soporte prioritario
- Posibles descuentos en comisiones
- Acceso a recursos exclusivos

### 3. Integrator ID
- Identificador único para integraciones
- Puede ser requerido para ciertas integraciones
- Mejor tracking de integraciones
- Acceso a analytics avanzados

### 4. Marketing
- Certificados para mostrar en sitio web
- Insignias para perfiles de LinkedIn
- Credibilidad con clientes potenciales
- Diferenciación competitiva

## 🔧 Certificaciones Disponibles

### Checkout Pro
- **Descripción**: Certificación para integración de Checkout Pro
- **Requisitos**: Conocimiento de integración Checkout Pro
- **Beneficios**: Integrator ID para Checkout Pro, soporte prioritario

### Checkout API
- **Descripción**: Certificación para integración de Checkout API
- **Requisitos**: Conocimiento de integración Checkout API
- **Beneficios**: Integrator ID para Checkout API, acceso a features avanzadas

### Suscripciones
- **Descripción**: Certificación para integración de Suscripciones
- **Requisitos**: Conocimiento de integración de suscripciones
- **Beneficios**: Integrator ID para suscripciones, soporte especializado

### Integraciones de Plataformas
- **WooCommerce**: Certificación específica para integración WooCommerce
- **Adobe Commerce (Magento)**: Certificación específica para Magento
- **Shopify**: Certificación específica para Shopify
- **VTEX**: Certificación específica para VTEX

## 📝 Proceso de Certificación

### Paso 1: Registro en <dev>program

1. Acceder a [https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/certifications](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/certifications)
2. Hacer clic en "Conocer más" en la certificación deseada
3. Registrarse en el programa <dev>program>
4. Completar perfil de desarrollador

### Paso 2: Preparación para el Examen

**Para Checkout Pro:**
- Estudiar documentación de Checkout Pro
- Revisar guía de integración
- Practicar con sandbox
- Completar integración de prueba

**Para Suscripciones:**
- Estudiar documentación de suscripciones
- Revisar planes y preapprovals
- Practicar con webhooks
- Completar integración de prueba

### Paso 3: Realizar el Examen

- Examen en línea gratuito
- Preguntas sobre integración técnica
- Preguntas sobre mejores prácticas
- Tiempo limitado (generalmente 30-60 minutos)
- Resultado inmediato

### Paso 4: Obtener Certificación

- Al aprobar, recibir certificado
- Obtener Integrator ID
- Descargar insignias
- Compartir en redes sociales

## 🔑 Integrator ID

### ¿Qué es el Integrator ID?

Número único que te identifica como miembro del <dev>program generado automáticamente después de tu primera certificación exitosa.

### Dónde Encontrarlo

1. Acceder a [Tus certificaciones](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/certifications)
2. Buscar junto a tu ID de Mercado Pago
3. Solo aparece después de certificación exitosa

### Cómo Usarlo en ByeBut

**IMPORTANTE:** Según la documentación oficial de Mercado Pago, el proceso de utilización del Integrator ID varía dependiendo del producto. Los productos que oficialmente documentan el uso del Integrator ID son:
- Checkout Pro
- Integración de WooCommerce
- Adobe Commerce (Magento)

**Para Suscripciones:** La documentación oficial no menciona explícitamente el uso del Integrator ID en suscripciones. Sin embargo, como ByeBut usa suscripciones como core del negocio, recomendamos:
1. Contactar a soporte de Mercado Pago para confirmar si el Integrator ID aplica a suscripciones
2. Si aplica, agregarlo de la siguiente manera:

```typescript
// En la creación de preapproval (SI APLICA)
const preapproval = await preapproval.create({
  body: {
    reason: '...',
    auto_recurring: {...},
    integrator_id: 'INTEGRATOR_ID_AQUI', // Verificar con soporte si aplica
    back_url: '...',
  },
});
```

**Para Checkout Pro (Documentado oficialmente):**

```typescript
// En la creación de preferencia
const preference = await preference.create({
  body: {
    items: [...],
    payer: { email: '...' },
    integrator_id: 'INTEGRATOR_ID_AQUI', // Documentado oficialmente
    external_reference: '...',
  },
});
```

**Para Orders API:** La documentación oficial no menciona Orders API específicamente. Como Orders API es la evolución de Checkout API, recomendamos:
1. Contactar a soporte de Mercado Pago para confirmar
2. Si aplica, agregarlo de la siguiente manera:

```typescript
// En la creación de orden (SI APLICA)
const order = await orderClient.create({
  body: {
    type: 'online',
    items: [...],
    integrator_id: 'INTEGRATOR_ID_AQUI', // Verificar con soporte si aplica
    metadata: {...},
  },
});
```

### Beneficios del Integrator ID

- **Soporte prioritario**: Tickets marcados como integrador certificado
- **Analytics avanzados**: Métricas detalladas de integración
- **Features beta**: Acceso anticipado a nuevas features
- **Mejor monitoreo**: Tracking más detallado de integraciones
- **Comisiones especiales**: Posibles descuentos en volúmenes altos

## 📊 Certificaciones Recomendadas para ByeBut

### Prioridad Alta: Suscripciones

**Por qué:**
- ByeBut usa suscripciones como modelo principal
- Core del negocio
- Mayor impacto en beneficios

**Prerequisitos:**
- Integración de suscripciones completa
- Webhooks configurados
- Testing en sandbox

**Pasos:**
1. Completar integración de suscripciones
2. Probar en sandbox
3. Estudiar documentación de suscripciones
4. Realizar examen de suscripciones
5. Obtener Integrator ID
6. Agregar a todas las integraciones de suscripciones

### Prioridad Media: Checkout Pro

**Por qué:**
- ByeBut usa Checkout Pro para pagos únicos
- Pagos enterprise
- Expansión de features

**Prerequisitos:**
- Integración de Checkout Pro completa
- Testing en sandbox

**Pasos:**
1. Completar integración de Checkout Pro
2. Probar en sandbox
3. Estudiar documentación de Checkout Pro
4. Realizar examen de Checkout Pro
5. Obtener Integrator ID
6. Agregar a todas las integraciones de Checkout Pro

### Prioridad Baja: Checkout API

**Por qué:**
- ByeBut usa Orders API (evolución de Checkout API)
- Preparación para futuras migraciones
- Conocimiento técnico adicional

**Prerequisitos:**
- Conocimiento de Checkout API
- Testing en sandbox

**Pasos:**
1. Estudiar documentación de Checkout API
2. Realizar examen de Checkout API
3. Obtener certificación para referencia

## 🎨 Uso de Certificaciones e Insignias

### En Sitio Web de ByeBut

```html
<!-- Página de equipo o tecnologías -->
<div class="certifications">
  <h3>Integraciones Certificadas</h3>
  <img src="/images/mercadopago-suscripciones-cert.png" alt="Mercado Pago Suscripciones Certificado" />
  <img src="/images/mercadopago-checkout-pro-cert.png" alt="Mercado Pago Checkout Pro Certificado" />
</div>
```

### En LinkedIn

```html
<!-- Perfil de LinkedIn -->
<div class="certifications">
  <img src="/images/mercadopago-badge.png" alt="Mercado Pago Certified Developer" />
</div>
```

### En Propuestas Enterprise

```markdown
## Certificaciones

- ✅ Mercado Pago Suscripciones Certified
- ✅ Mercado Pago Checkout Pro Certified
- ✅ Integrator ID: XXXXXX
```

## 📅 Roadmap de Certificación

### Fase 1: Preparación (1-2 semanas)

**Tareas:**
- [ ] Completar integración de suscripciones
- [ ] Completar integración de Checkout Pro
- [ ] Probar ambos en sandbox
- [ ] Documentar integraciones
- [ ] Estudiar documentación oficial

**Entregables:**
- Integraciones funcionales en sandbox
- Documentación interna
- Equipo preparado para exámenes

### Fase 2: Certificación Suscripciones (1 semana)

**Tareas:**
- [ ] Realizar examen de suscripciones
- [ ] Obtener Integrator ID
- [ ] Descargar certificado
- [ ] Descargar insignias
- [ ] Agregar Integrator ID a integraciones
- [ ] Probar con Integrator ID

**Entregables:**
- Certificado de suscripciones
- Integrator ID
- Integraciones actualizadas

### Fase 3: Certificación Checkout Pro (1 semana)

**Tareas:**
- [ ] Realizar examen de Checkout Pro
- [ ] Descargar certificado
- [ ] Descargar insignias
- [ ] Agregar Integrator ID a integraciones
- [ ] Probar con Integrator ID

**Entregables:**
- Certificado de Checkout Pro
- Integraciones actualizadas

### Fase 4: Implementación y Marketing (1 semana)

**Tareas:**
- [ ] Agregar certificaciones a sitio web
- [ ] Agregar insignias a LinkedIn
- [ ] Actualizar propuestas enterprise
- [ ] Notificar a clientes existentes
- [ ] Crear materiales de marketing

**Entregables:**
- Sitio web actualizado
- Perfiles actualizados
- Materiales de marketing

## ⚠️ Consideraciones Importantes

### Requisitos Previos

- **Integración funcional**: No puedes certificar sin integración funcional
- **Sandbox testing**: Debes probar en sandbox antes de examen
- **Conocimiento técnico**: Examen requiere conocimiento técnico profundo
- **Tiempo de preparación**: Dedicar tiempo suficiente para estudiar

### Mantenimiento de Certificación

- **Renovación**: Algunas certificaciones pueden requerir renovación
- **Actualizaciones**: Mercado Pago puede actualizar exámenes
- **Best practices**: Mantenerse al día con mejores prácticas
- **Soporte**: Estar atento a cambios en APIs

### Uso de Integrator ID

- **Obligatorio**: Para ciertas integraciones puede ser obligatorio
- **Único**: Cada integrador tiene un ID único
- **Confidencial**: No compartir públicamente
- **Tracking**: Permite tracking de tu integración

## 📞 Soporte y Recursos

### Documentación Oficial

- [<dev>program Overview](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/certifications)
- [Checkout Pro Certification](https://www.mercadopago.com.uy/developers/es/docs/checkout-pro/landing)
- [Suscripciones Certification](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/landing)

### Soporte Mercado Pago

- **Email**: developers@mercadopago.com
- **Slack**: #mercadopago-developers
- **Discord**: Comunidad de desarrolladores

### Recursos de Estudio

- Documentación oficial de cada producto
- Guías de integración
- Ejemplos de código
- Webinars y tutoriales

## ✅ Checklist de Certificación

### Preparación
- [ ] Integración de suscripciones funcional
- [ ] Integración de Checkout Pro funcional
- [ ] Testing en sandbox completado
- [ ] Documentación interna actualizada
- [ ] Equipo estudió documentación oficial

### Certificación Suscripciones
- [ ] Registro en <dev>program>
- [ ] Examen de suscripciones aprobado
- [ ] Certificado descargado
- [ ] Insignias descargadas
- [ ] Integrator ID obtenido
- [ ] Integrator ID agregado a código

### Certificación Checkout Pro
- [ ] Examen de Checkout Pro aprobado
- [ ] Certificado descargado
- [ ] Insignias descargadas
- [ ] Integrator ID agregado a código
- [ ] Testing con Integrator ID

### Implementación
- [ ] Certificaciones en sitio web
- [ ] Insignias en LinkedIn
- [ ] Propuestas actualizadas
- [ ] Notificación a clientes
- [ ] Materiales de marketing creados

## 🎯 Resumen de Beneficios

**Corto Plazo:**
- Credibilidad técnica inmediata
- Soporte prioritario
- Acceso a recursos exclusivos

**Mediano Plazo:**
- Mejor conversión enterprise
- Diferenciación competitiva
- Acceso a features beta

**Largo Plazo:**
- Posibles descuentos en comisiones
- Relación estratégica con Mercado Pago
- Ventaja competitiva sostenible

El programa <dev>program de Mercado Pago ofrece a ByeBut la oportunidad de obtener credibilidad técnica oficial, beneficios exclusivos, y diferenciación competitiva en el mercado de bienestar digital. La certificación en suscricciones y Checkout Pro proporcionará acceso a features avanzadas, soporte prioritario, y mejor integración con Mercado Pago.