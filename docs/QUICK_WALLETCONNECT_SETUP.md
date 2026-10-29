# 🚀 Setup Rápido WalletConnect - ByeBut

## ✅ Configuración Completada (Local)

````env
# Ya configurado en .env

NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c
VITE_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c

```text
---

## ⚡ Próximos 3 Pasos (5 minutos)

### 1️⃣ Configurar en Vercel (2 min)

```bash
# 1. Ir a: [https://vercel.com/your-team/byebut/settings/environment-variables](https://vercel.com/your-team/byebut/settings/environment-variables)
# 2. Click "Add New"
#
Name:  NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
Value: 4a5a54881d3c5d7a5b6f54ae4a1c834c

# 4. Marcar: ☑ Production ☑ Preview ☑ Development
# 5. Click "Save"

```text
### 2️⃣ Configurar Domains en Reown (2 min)

```bash
# 1. Ir a: [https://dashboard.reown.com/a4b2042c-1f4a-4405-b967-c210f2b02e9f/709ff593-3011-47cd-97da-70c5cda6a89c](https://dashboard.reown.com/a4b2042c-1f4a-4405-b967-c210f2b02e9f/709ff593-3011-47cd-97da-70c5cda6a89c)
# 2. Settings → Allowed Domains
#
[https://byebut.com](https://byebut.com)
[https://www.byebut.com](https://www.byebut.com)
[https://*.vercel.app](https://*.vercel.app)
[http://localhost:3000](http://localhost:3000)

# 4. Save

```text
### 3️⃣ Deploy y Verificar (1 min)

```bash
# Opción A: Deploy automático (push a main)

git add .
git commit -m "feat: configure WalletConnect Project ID"
git push origin main

# Opción B: Deploy manual desde Vercel Dashboard
# Click "Deploy" en [https://vercel.com/your-team/byebut](https://vercel.com/your-team/byebut)

#
# Ir a [https://byebut.com/dashboard/nft](https://byebut.com/dashboard/nft)
# Click "Connect Wallet"
# ✅ Debe mostrar wallets disponibles

```text
---

## 📋 Checklist

- [x] **Local:** Variables en `.env`
- [ ] **Vercel:** Variable agregada
- [ ] **Reown:** Domains configurados
- [ ] **Deploy:** Push a producción
- [ ] **Testing:** Wallet connection funciona

---

## 🔗 Links Importantes

| Recurso                    | URL                                                                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Reown Dashboard**        | [https://dashboard.reown.com/a4b2042c-1f4a-4405-b967-c210f2b02e9f/709ff593-3011-47cd-97da-70c5cda6a89c](https://dashboard.reown.com/a4b2042c-1f4a-4405-b967-c210f2b02e9f/709ff593-3011-47cd-97da-70c5cda6a89c) |
| **Vercel Settings**        | [https://vercel.com/your-team/byebut/settings/environment-variables](https://vercel.com/your-team/byebut/settings/environment-variables)                                    |
| **Dashboard NFT**          | [https://byebut.com/dashboard/nft](https://byebut.com/dashboard/nft)                                                                      |
| **Documentación Completa** | `docs/WALLETCONNECT_CONFIG.md`                                                                        |

---

## 🐛 Si algo falla

```bash
# Error: "Missing Project ID"

→ Reiniciar dev server: npm run dev

# Error: "Domain not allowed"

→ Agregar domain en Reown Dashboard

# Error: No abre modal de wallet

→ Verificar variable en Vercel Environment Variables
→ Limpiar cache: rm -rf .next && npm run build

```text
---

## ✅ Resultado Final

Cuando todo esté configurado, usuarios podrán:

- 💰 Conectar su wallet (MetaMask, Trust, Rainbow, etc.)
- 🌱 Mintear Carbon NFTs
- 🛒 Comprar/vender en marketplace
- 💳 Pagar con crypto (Solana Pay)
- 📊 Ver historial de transacciones

---

**Total tiempo:** ~5 minutos
**Dificultad:** Fácil
**Estado:** ⏳ Pendiente de deploy

**Próximo paso:** Agregar variable en Vercel y hacer deploy 🚀
````
