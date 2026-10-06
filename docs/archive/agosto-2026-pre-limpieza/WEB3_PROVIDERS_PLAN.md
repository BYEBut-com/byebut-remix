# Plan y Arquitectura de Web3 (ByeBut Carbon NFT)

## Estado Actual (24/08/2026) — ✅ CONFIGURADO Y SEPARADO DE PRODUCCIÓN

El entorno Web3 está completamente operativo para **desarrollo local** y aislado de **producción**:

- **Producción (`byebut.com`)**: Web3 está desactivado (`NEXT_PUBLIC_ENABLE_WEB3=false`). El wrapper condicional (`Web3ConditionalProvider`) no carga librerías blockchain en los clientes de producción.
- **Desarrollo Local**: Web3 está habilitado (`NEXT_PUBLIC_ENABLE_WEB3=true`) en `.env.local` con WalletConnect / Reown Project ID configurado.
- **Playground**: Disponible en `/web3-dev` (bloqueado en producción por `middleware.ts`).

---

## Arquitectura Implementada

```
[ Root Layout (layout.tsx) ]
            │
            ▼
[ Web3ConditionalProvider ]
            │
  ┌─────────┴─────────┐
  │                   │
NEXT_PUBLIC_ENABLE_WEB3=false     NEXT_PUBLIC_ENABLE_WEB3=true
  │ (Producción)      │ (Desarrollo Local)
  ▼                   ▼
{children}        [ Web3Providers (dynamic import) ]
(Cero Web3 code)      ├── WagmiProvider (Polygon / Amoy)
                      ├── RainbowKitProvider (Dark Theme)
                      └── QueryClientProvider (Web3 Cache)
```

---

## Variables de Entorno

| Variable                                         | Dev (.env.local)      | Prod (.env.production) | Descripción                               |
| :----------------------------------------------- | :-------------------- | :--------------------- | :---------------------------------------- |
| `NEXT_PUBLIC_ENABLE_WEB3`                        | `true`                | `false`                | Feature flag maestro Web3                 |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`           | `4a5a54881d3c5d7a...` | (Opcional)             | ID de proyecto Reown / WalletConnect      |
| `NEXT_PUBLIC_CARBON_NFT_ADDRESS_TESTNET`         | Placeholder / 0x0...  | Placeholder            | Smart contract CarbonNFT (Polygon Amoy)   |
| `NEXT_PUBLIC_CARBON_MARKETPLACE_ADDRESS_TESTNET` | Placeholder / 0x0...  | Placeholder            | Smart contract Marketplace (Polygon Amoy) |

---

## Cómo Probar en Desarrollo Local

1. Levantar el servidor de desarrollo:
   ```bash
   cd landing-next
   npm run dev
   ```
2. Abrir en el navegador: [http://localhost:3000/web3-dev](http://localhost:3000/web3-dev)
3. Conectar tu wallet (MetaMask, Coinbase Wallet, etc.) con el botón interactivo de RainbowKit.
4. Explorar el estado de red, chain ID, balance y contratos.

---

## Próximos Pasos para el Desarrollo Web3

1. **Obtener MATIC de Testnet**:
   - Red: Polygon Amoy Testnet (Chain ID: 80002)
   - Faucet oficial: [https://faucet.polygon.technology/](https://faucet.polygon.technology/)
2. **Despliegue de Contratos (Cuando corresponda)**:
   - Desplegar `CarbonNFT.sol` y `CarbonMarketplace.sol` en Polygon Amoy.
   - Configurar los addresses resultantes en `.env.local`.
3. **Integración con Dashboard**:
   - Utilizar los hooks existentes en `src/lib/web3/hooks/` (`useMintNFT`, `useMarketplace`, `useNFTBalance`, `useYield`).
