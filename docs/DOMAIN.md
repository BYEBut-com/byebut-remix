# DOMAIN.md — Dominio canónico ByeBut

> **SSOT (fuente única de verdad)** del dominio público del producto.
> Registrado: **2026-11-19**. Todo agente que genere URLs públicas DEBE leer esto.

## Dominio raíz

```
byebut.com
```

- `BYEBUT_DOMAIN=byebut.com` (raíz, sin protocolo)
- `BYEBUT_PUBLIC_URL=https://byebut.com` (derivado — no definir independiente)

## Subdominios reservados (convención del repo)

| Subdominio                      | Uso                           |
| ------------------------------- | ----------------------------- |
| `byebut.com` / `www.byebut.com` | Landing, marketing, checkout  |
| `app.byebut.com`                | App/dashboard autenticado     |
| `api.byebut.com`                | API pública (factcheck, etc.) |
| `api-staging.byebut.com`        | API staging                   |
| `docs.byebut.com`               | Documentación pública         |
| `status.byebut.com`             | Status page                   |
| `cdn.byebut.com`                | Assets estáticos              |
| `updates.byebut.com`            | Update feed / agent releases  |
| `unsub.byebut.com`              | Unsubscribe de emails         |
| `payment.byebut.com`            | Webhooks/retorno de pagos     |
| `help.byebut.com`               | Soporte                       |

Dominios hermanos ya referenciados en el código (NO son el canónico de producto,
pero existen como namespaces del proyecto): `byebut.app`, `byebut.network`,
`explorer.byebut.network` (blockchain explorer).

## Reglas para agentes (best practices)

1. **Nunca hardcodear un dominio literal** en código nuevo. Resolver en este orden:
   `BYEBUT_PUBLIC_URL` → `https://{BYEBUT_DOMAIN}` → este archivo como fallback doc.
2. Todo lo que emita URL pública usa el dominio canónico: ClaimReview JSON-LD del
   factcheck, webhooks, emails, canonical/OG tags, sitemap, docs, SEO.
3. URLs provisionales (`*.up.railway.app`, `*.vercel.app`, `*.onrender.com`,
   `localhost`, `*.example.*`, `byebut.test`) son SOLO para dev/staging/tests —
   nunca para producción ni contenido indexable.
4. Al crear un subdominio nuevo: registrarlo en la tabla de arriba en el mismo
   commit que lo use.

## Estado de implementación (configuración en disco, 2026-12-25)

La configuración de hosting descripta por `docs/DEPLOYMENT.md` y
`docs/BYEBUT_DEPLOY.md` es Vercel para la landing, Express autoalojado en la PC
vía Cloudflare Tunnel para la API y Supabase para Auth/Postgres. La frase de
hosting en la viñeta de Supabase que sigue es histórica y no describe el destino
actual. Esta sección documenta configuración, no confirma disponibilidad en
vivo.

- `byebut.com` ya aparece ~129 veces en el repo y `www.byebut.com` ~20 —
  es el dominio de facto; este documento lo vuelve SSOT.
- La configuración y las referencias a Vercel y Supabase que aparecen en el
  repo no confirman el estado actual de esos servicios ni su disponibilidad.
  La nota histórica que atribuía el backend y Redis a Railway ya no describe
  el hosting disponible; el estado del backend y cualquier alternativa
  self-hosted deben verificarse en vivo.
- GitHub org: `BYEBut-com/byebut-remix`.
- `BYEBUT_PUBLIC_URL` ya es consumido por `rust-prediction-sidecar/src/api/factcheck.rs`
  (ClaimReview + docs JSON).
- Provisorios detectados en código/docs (candidatos a migrar a env vars):
  `byebut-backend-production.railway.app`, `byebut-remix-*.up.railway.app`,
  `test-node.byebut.network`, `byebut.test`.

## Checklist externo (vive FUERA del repo — DNS/registrador)

Esto no lo puede hacer un agente desde el código; es paso a paso para el owner:

1. **Verificar propiedad del dominio**: entrar al registrador donde está
   registrado `byebut.com` (¿Namecheap, GoDaddy, NIC Uruguay, Cloudflare?).
   Si no está registrado todavía → registrarlo YA (~$10-15/año .com).
2. **DNS**: en el panel del registrador/DNS provider crear los registros:
   - `A`/`CNAME` apex `byebut.com` → hosting de la landing (Vercel/Railway).
   - `CNAME` `www`, `app`, `api`, `api-staging`, `docs`, `status`, `cdn`,
     `updates`, `unsub`, `payment`, `help` → destino correspondiente.
3. **SSL**: si el hosting es Vercel/Railway/Cloudflare, el certificado se
   emite automático al apuntar el DNS — verificar que https://byebut.com
   responda con candado antes de anunciar la URL.
4. **Deploys**: conservar `byebut.com` y `www.byebut.com` en el proyecto
   canónico `byebut-remix` de Vercel; configurar el dominio de la API por
   separado para `api.byebut.com`. Los workflows de GitHub ya tienen URLs —
   actualizar secrets `NEXT_PUBLIC_APP_URL`/`BYEBUT_PUBLIC_URL` al dominio real.
5. **Email**: para enviar desde `@byebut.com` (Resend/Postmark/SendGrid
   ya referenciados en el repo), configurar SPF + DKIM + DMARC en el DNS
   del registrador con los registros que te dé el proveedor de email.
6. **OAuth/redirects**: Google OAuth y MercadoPago webhook URLs deben
   whitelistear `https://byebut.com` y `https://api.byebut.com` en sus
   dashboards respectivos.
7. **SEO**: verificar `https://byebut.com` en Google Search Console y
   Bing Webmaster; el sitemap ya debería apuntar al dominio canónico.
