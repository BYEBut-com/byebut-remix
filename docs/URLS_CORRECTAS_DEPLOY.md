# URLs Correctas de Deploy - ByeBut Remix

**Última actualización:** 19 Agosto 2026

## ⚠️ IMPORTANTE: Proyecto Correcto en Vercel

El proyecto en Vercel es **`byebut-remix`** (NO `landing-next`)

## 🌐 URLs de Producción

### Frontend (Vercel)

| Tipo                    | URL                                                                                                     | Estado                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------- |
| **Dominio Principal**   | `[https://www.byebut.com`](https://www.byebut.com`)                                                     | ✅ Activo                  |
| **Dominio Alternativo** | `[https://byebut.com`](https://byebut.com`)                                                             | ✅ Activo (redirect a www) |
| **URL Vercel**          | `[https://byebut-remix.vercel.app`](https://byebut-remix.vercel.app`)                                   | ✅ Activo                  |
| **URL Deployment**      | `[https://byebut-remix-m91y3pdqi-byebut.vercel.app`](https://byebut-remix-m91y3pdqi-byebut.vercel.app`) | ✅ Latest                  |

### Backend (Railway)

| Tipo            | URL                                                                                                 | Estado    |
| --------------- | --------------------------------------------------------------------------------------------------- | --------- |
| **API Backend** | `[https://byebut-remix-production.up.railway.app`](https://byebut-remix-production.up.railway.app`) | ✅ Activo |

---

## 📋 Configuración de URLs por Archivo

### `.env.example` (Raíz)

````bash
MERCADOPAGO_WEBHOOK_URL=[https://www.byebut.com/api/mercado-pago/webhook](https://www.byebut.com/api/mercado-pago/webhook)

```text
### `landing-next/.env.vercel`

```bash
MERCADOPAGO_WEBHOOK_URL=[https://www.byebut.com/api/mercado-pago/webhook](https://www.byebut.com/api/mercado-pago/webhook)
BACKEND_URL=[https://byebut-remix-production.up.railway.app](https://byebut-remix-production.up.railway.app)

```text
### `landing-next/.env.example`

```bash
NEXT_PUBLIC_API_URL=[http://localhost:3102](http://localhost:3102)
NEXT_PUBLIC_BACKEND_URL=[http://localhost:3102](http://localhost:3102)

```text
### `landing-next/.env.local` (Development)

```bash
NEXT_PUBLIC_API_URL=[http://localhost:3102](http://localhost:3102)
NEXT_PUBLIC_BACKEND_URL=[http://localhost:3102](http://localhost:3102)

```text
---

## 🚫 URLs Incorrectas (NO USAR)

| URL Incorrecta                      | Razón                      |
| ----------------------------------- | -------------------------- |
| `[https://byebut.vercel.app`](https://byebut.vercel.app`)         | Proyecto legacy/deprecated |
| `[https://landing-next-*.vercel.app`](https://landing-next-*.vercel.app`) | Proyecto pausado           |
| `[https://landing-next.vercel.app`](https://landing-next.vercel.app`)   | No existe                  |

---

## 📊 Speed Insights

**Proyecto Vercel**: `byebut-remix`
**Acceso**: [Vercel Dashboard]([https://vercel.com/byebut/byebut-remix](https://vercel.com/byebut/byebut-remix)) → Performance → Speed Insights

---

## 🔄 Flujo de Deploy

```Local Development
  ↓
git push origin main
  ↓
GitHub Actions (CI/CD)
  ↓
Vercel Deploy (byebut-remix)
  ↓
[https://www.byebut.com](https://www.byebut.com) ✅

```text
---

## 🛠️ Comandos de Deploy

### Desde la Raíz (Recomendado)

```bash
cd "c:\Users\byebu\Desktop\ByeBut Remix"
git add .
git commit -m "feat: update deployment"
git push origin main

```text
### Deploy Manual (CLI)

```bash
cd "c:\Users\byebu\Desktop\ByeBut Remix"
vercel --prod

```text
---

## 📖 Referencias

- [VERCEL_DEPLOYMENT_GUIDE.md](VERCEL_DEPLOYMENT_GUIDE.md)
- [INTEGRACION_SPEED_INSIGHTS.md](INTEGRACION_SPEED_INSIGHTS.md)
- [ARCHITECTURE.md](../ARCHITECTURE.md)

---

## ✅ Checklist de Verificación

- [ ] Speed Insights habilitado en Vercel Dashboard
- [ ] Dominio `www.byebut.com` apunta correctamente
- [ ] Backend Railway funcionando
- [ ] Webhooks Mercado Pago configurados con URL correcta
- [ ] CORS configurado para `www.byebut.com`

---

**Responsable:** ByeBut Remix Team
**Última verificación:** 19 Ago 2026
````
