# Decisión propuesta — Consolidación de marketplaces NFT

**Fecha**: 2026-12-08 · **Estado**: propuesta — decisión final del humano
**Alcance**: `server/routes/nftMarketplace.ts`, `enterpriseNFT.ts`, `marketplace_carbon.ts`, `agent-marketplace.ts`, `b2bMarketplace.ts` + `landing-next/src/app/dashboard/{nft,marketplace}`

## Inventario real (verificado en disco)

Hay **5 superficies "marketplace" distintas** montadas, con propósitos diferentes pero nombres que se pisan:

| Superficie                                               | Qué es                                                                                        | Estado                                                                                     |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `/api/v1/nft/*` + `/dashboard/nft`                       | **Carbon NFT**: mintear NFTs desde créditos CO2, marketplace de NFTs verdes, stats, my-miners | Real, pero `claim-yield` y `listings/:id/buy` devuelven **501 honesto** (no implementados) |
| `/api/v1/enterprise/nft/*`                               | Bulk-mint NFTs para empleados (ESG equipo)                                                    | Real, B2B                                                                                  |
| `/api/v1/carbon-marketplace/*` + `/api/v1/marketplace/*` | **Créditos de carbono**: listings, compra con Mercado Pago, delivery                          | Real y con revenue path (MP checkout)                                                      |
| `/api/v1/agent-marketplace/*`                            | Capability ledger + leaderboard de agentes (interno)                                          | Placeholder en compose/evict                                                               |
| `/api/v1/public/data-packages/:id`                       | Data marketplace B2B (venta de datasets por API key)                                          | Real, B2B                                                                                  |
| `/dashboard/marketplace/nft`                             | Wrapper de "eco points marketplace" + link al Carbon NFT                                      | Duplica/confunde con `/dashboard/nft`                                                      |

## Diagnóstico

El problema no es que haya muchos marketplaces — es que **tres se llaman "marketplace"/"nft" y el usuario no puede distinguirlos**: Carbon NFT (collectibles verdes), créditos de carbono (commodity con precio real), y eco-points (puntos). Además hay 2 endpoints 501 que prometen funcionalidad inexistente.

## Opciones evaluadas

**A) Mantener todo separado**: honesto pero confuso — el usuario final ve "NFT" y "marketplace" y no sabe cuál es cuál.

**B) Unificar todo en un solo marketplace**: inviable — son productos distintos (NFT collectible ≠ commodity de carbono ≠ datos B2B).

**C) Consolidar por audiencia (recomendado)**: un hub de mercado por tipo de usuario, nombres explícitos, y resolver los 501.

## Propuesta C

**Regla de naming canónica** (aplicar en UI y docs):

- 🟢 **Carbon NFT** → renombrar UI a "Verdes NFT" / "Carbon Collectibles" (es el de `/dashboard/nft`; es gamificación/ESG, no commodity).
- ⚫ **Carbon Credits** → "Mercado de Carbono" (`/dashboard/marketplace` o nueva ruta clara) — el único con transacción real (MP).
- 🔵 **Eco Points** → eliminar o renombrar "Puntos" — hoy es el wrapper confuso de `/dashboard/marketplace/nft`.
- 🟣 **Data Marketplace** → queda B2B en `/public/data-packages` (sin UI pública, se vende por API).
- 🤖 **Agent Marketplace** → interno/admin, fuera del radar del usuario final.

**Acciones concretas**:

1. **Resolver los 501**: o implementar `claim-yield`/`buy` con Mercado Pago (mismo stack que carbon-marketplace) o quitarlos del UI hasta que existan. Recomendado: implementar `buy` reusando `mercadoPago` checkout de carbon-marketplace (~2-3 días) y dejar `claim-yield` como roadmap honesto.
2. **Fusionar navegación**: un solo item "Mercados" en el dashboard con 3 tabs claros (Carbono / NFT verdes / Puntos) en vez de dos rutas `/nft` y `/marketplace` separadas que se pisan.
3. **Deprecar** `/dashboard/marketplace/nft` (wrapper) → redirect a la tab correspondiente.

## Riesgos

- Renombrar rutas rompe links/bookmarks → usar redirects 307 (patrón ya usado para `/dashboard/*`→`/admin/internal/*`).
- NFT "buy" con MP es trabajo nuevo — si no se hace, el marketplace NFT queda como showcase (honesto pero sin revenue).

## Pasos si se aprueba

1. Decidir nombre canónico por superficie (propuesta arriba).
2. Implementar buy NFT vía MP o quitar del UI.
3. Consolidar nav + redirects.
4. Actualizar `docs/STATE.md` mapa de rutas.
