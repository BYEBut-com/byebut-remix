> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Reglas operativas de alineación de infraestructura y flujo de pagos

## Propósito

Este documento define el flujo operativo que debe mantenerse para que lo que se ve en producción y lo que realmente funciona sean consistentes.

Aplica a:

- Vercel
- Cloudflare
- Railway
- Supabase
- Mercado Pago
- backend Express
- frontend Next.js
- agentes, devs y futuras integraciones

## Principio base

No se acepta un entorno donde:

- el frontend apunta a un host equivocado
- el webhook de Mercado Pago apunta al frontend
- la API está mezclada con el sitio público
- las variables de entorno se duplican por nombre o entorno
- hay producción y preview mezclados sin criterio

La regla de oro es:

> Un host no puede servir dos funciones distintas sin una separación explícita.

---

## Arquitectura mínima correcta

### Dominio principal

- `byebut.com` → dominio real principal

### Frontend

- `app.byebut.com` → frontend de la app
- si no existe aún, debe configurarse como dominio custom en Vercel

### Backend

- `api.byebut.com` → backend Express / API / webhook
- debe estar publicado en Railway

### Página pública / marketing

- `byebut.com` puede ser landing o raíz pública
- no debe mezclarse con la API ni con el dashboard autenticado

### Webhook de pagos

- `https://api.byebut.com/api/payments/webhook`
- nunca apuntar a Vercel ni al frontend

---

## Propiedad de cada capa

### Vercel

Responsable de:

- frontend Next.js
- dominio de app
- deployment del sitio visible
- variables del frontend

Nunca debe ser la fuente de verdad para:

- backend secreto
- webhook privado
- token de acceso a Mercado Pago
- DB URL
- service role de Supabase

### Cloudflare

Responsable de:

- DNS
- SSL / HTTPS
- dominio principal
- routing del dominio hacia Vercel o Railway

Debe registrar y validar:

- `byebut.com`
- `app.byebut.com`
- `api.byebut.com`

### Railway

Responsable de:

- backend Express
- API REST
- webhook
- variables del backend
- servicio HTTP real para la app

### Supabase

Responsable de:

- auth
- base de datos
- storage y tablas
- claves de acceso

Separación necesaria:

- frontend usa anon / publishable
- backend usa service role

### Mercado Pago

Responsable de:

- pagos reales
- suscripciones
- webhook callback
- validación del ciclo de pago

Debe manejarse con:

- public key para frontend
- access token para backend
- webhook secret para backend
- sandbox o producción diferenciados

---

## Reglas operativas obligatorias

### Regla 1: una variable por función, no por casualidad

Cada variable debe cumplir una sola función y estar en el entorno correcto.

Ejemplo:

- `NEXT_PUBLIC_SUPABASE_URL` → frontend
- `SUPABASE_URL` → backend
- `NEXT_PUBLIC_API_URL` → frontend
- `DATABASE_URL` → backend
- `MERCADOPAGO_WEBHOOK_SECRET` → backend
- `NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY` → frontend

No se usan varias variables con el mismo propósito bajo nombres distintos sin justificación explícita.

### Regla 2: producción no se mezcla con preview

Cada entorno debe quedar aislado:

- production
- preview
- development

Si una variable existe en preview y production con el mismo nombre, debe justificarse por diseño. Si no, se considera duplicado o riesgo.

### Regla 3: el webhook no vive en el frontend

Todo webhook que reciba notificaciones de terceros debe apuntar al backend real.

Ejemplo correcto:

- `https://api.byebut.com/api/payments/webhook`

Ejemplo incorrecto:

- `https://byebut.com/api/mercado-pago/webhook`
- `https://app.byebut.com/api/payments/webhook`
- `https://byebut-remix.vercel.app/...`

### Regla 4: cada capa debe tener una sola fuente de verdad

Cuando se pregunta “¿qué apunta a qué?”, la respuesta debe ser verificable en:

- Vercel domains
- Cloudflare DNS
- Railway service URL
- env vars del proyecto
- rutas del backend

No vale "creo que es así".

### Regla 5: antes de tocar producción, se valida la arquitectura

Antes de cambiar dominios, env vars o webhook:

1. comprobar dominio actual
2. comprobar servicio que lo responde
3. comprobar qué entorno corresponde
4. comprobar qué var se usa en qué capa
5. aplicar cambio mínimo
6. validar deploy

### Regla 6: no se borran variables sin separar legacy y activo

Si una variable es legacy:

- se etiqueta como legacy
- no se elimina en caliente si puede afectar producción
- se mueve a una lista de limpieza segura

Esto evita bloqueos por cambios bruscos.

### Regla 7: el dominio y la URL real deben ser coherentes

Si el backend es `api.byebut.com`, entonces:

- `NEXT_PUBLIC_API_URL` debe apuntar a `https://api.byebut.com`
- el webhook en Mercado Pago debe apuntar a `https://api.byebut.com/...`
- la app de Vercel no debe “fingir” ser API

---

## Matriz de entorno recomendada

### Frontend (Vercel)

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<public-key>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<public-key>
NEXT_PUBLIC_API_URL=https://api.byebut.com
NEXT_PUBLIC_APP_URL=https://app.byebut.com
NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY=<mercado-pago-public-key>
NEXT_PUBLIC_SITE_URL=https://byebut.com
```

### Backend (Railway)

```env
PORT=3002
NODE_ENV=production
DATABASE_URL=<postgres-url>
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
JWT_SECRET=<secret>
FRONTEND_URL=https://app.byebut.com
MERCADOPAGO_WEBHOOK_SECRET=<webhook-secret>
MERCADOPAGO_WEBHOOK_URL=https://api.byebut.com/api/payments/webhook
MERCADOPAGO_ACCESS_TOKEN=<access-token>
MERCADOPAGO_PUBLIC_KEY=<public-key>
```

---

## Flujo operativo recomendado

### A. Preparación

- revisar dominio actual
- revisar DNS actual
- revisar env vars actuales
- identificar duplicados y legacies

### B. Alineación

- asignar `byebut.com` a landing o root principal
- asignar `app.byebut.com` al frontend de Vercel
- asignar `api.byebut.com` al backend de Railway
- ajustar `NEXT_PUBLIC_API_URL` a `https://api.byebut.com`

### C. Pagos

- dejar Mercado Pago con webhook apuntando al backend
- separar sandbox/production
- validar con entorno de prueba antes de producción real

### D. Verificación

Se considera correcto solo cuando:

- frontend responde en el dominio esperado
- API responde en `api.byebut.com`
- webhook de Mercado Pago llega al backend
- auth funciona con Supabase correcta
- no hay variables duplicadas ni contradictorias

---

## Checklist de validación antes de abrir producción

### Dominio

- [ ] `byebut.com` está apuntando al sitio correcto
- [ ] `app.byebut.com` apunta a Vercel
- [ ] `api.byebut.com` apunta a Railway

### Frontend

- [ ] `NEXT_PUBLIC_API_URL` apunta a `https://api.byebut.com`
- [ ] `NEXT_PUBLIC_SUPABASE_*` es público
- [ ] no hay claves secretas en frontend

### Backend

- [ ] `DATABASE_URL` es la correcta
- [ ] `SUPABASE_SERVICE_ROLE_KEY` está en backend
- [ ] `MERCADOPAGO_WEBHOOK_SECRET` coincide con panel de MP
- [ ] `MERCADOPAGO_WEBHOOK_URL` apunta al endpoint backend correcto

### Pagos

- [ ] webhook de sandbox validado
- [ ] webhook de producción validado
- [ ] entorno de prueba separado de producción

---

## Reglas para agentes y devs futuros

### Todo cambio de infra debe incluir:

1. objetivo del cambio
2. dominio afectado
3. variables implicadas
4. entorno afectado
5. validación de deploy
6. confirmación del resultado

### No se acepta:

- cambiar variables sin listar el impactado
- usar host del frontend como webhook
- mezclar `NEXT_PUBLIC_*` con secretos reales
- poner producción y preview en el mismo set de variables sin diferencia
- borrar variables sin liberar primero su legacy

---

## Regla final

Si una configuración no puede responder claramente estas preguntas, no está lista:

- ¿Qué host sirve al frontend?
- ¿Qué host sirve a la API?
- ¿Qué host recibe el webhook?
- ¿Qué env var es pública y qué env var es privada?
- ¿Qué variable queda activa y cuál es legacy?
- ¿Qué entorno es production y qué preview?

Si no se pueden responder con evidencia, el sistema no está alineado.

---

## Estado recomendado

El estado correcto es:

- frontend en Vercel
- backend en Railway
- DNS en Cloudflare
- Supabase autenticando bien
- Mercado Pago validado con webhook real
- no duplicados ni nombres ambiguos

Esto es el estándar que deben seguir todos los agentes y devs futuros.
