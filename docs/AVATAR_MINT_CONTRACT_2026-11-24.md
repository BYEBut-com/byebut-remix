# Avatar Mint Contract — ByeBut Avatar Forge

Fecha: 2026-11-24 · Estado: **v1 implementado (registro)**, firma on-chain pendiente.

## Activo

El activo minteable es el **ForgeSpec** (`landing-next/src/components/avatar3d/avatarForge.ts`):
`{ seed, name, rig: { rig_version, character?, appearance_variant?, palette }, voiceDesign }`. Determinista: mismo seed y personaje → mismo spec, variante 3D, paleta y voz. Los campos nuevos solo aparecen en specs forjados para un personaje; los mints históricos conservan su hash y metadata.

**Versionado del rig**: `rig.rig_version` = `AVATAR_RIG_VERSION` (`avatarRig.ts`). Entra al hash canónico — todo cambio de geometría/anatomía que altere el look de un personaje exige bump de la constante y los specs nuevos salen con hash distinto, mientras los mints viejos conservan hash y look histórico.

## spec_hash (ID del mint)

- `canonicalSpecJson(spec)`: JSON con claves ordenadas recursivamente.
- `avatarSpecHash(spec)`: **SHA-256** del JSON canónico (hex 64 chars). Fallback `fnv64:` solo en entornos sin WebCrypto.
- El `spec_hash` es a la vez **ID del activo** y **clave de idempotencia**.

## Metadata (estilo ERC-721)

`avatarMetadata(spec, specHash)` genera:

```json
{
  "name": "<spec.name> · ByeBut Avatar",
  "description": "Avatar 3D forjado por seed ...",
  "image": "byebut://avatar3d/spec/<hash16>",
  "attributes": [Seed, Name, Character?, Variant?, Shell, Accent, Primary, Glow, VoiceDesign]
}
```

`image` es una URI lógica del spec (no hay renderer off-chain todavía); no debe presentarse como una imagen ya renderizada. `Character` y `Variant` solo aparecen en mints nuevos que fijan el rig 3D; specs y mints históricos conservan su hash y metadata.

## Persistencia

- **Con sesión Supabase**: tabla `public.avatar_mints` (migración `20261124000001_avatar_mints.sql`), RLS owner-only, `unique(user_id, spec_hash)`.
- **Sin sesión**: `localStorage['byebut:avatar3d:mints']` — registro local transparente.

## Request / Response

`registerAvatarMint(spec, specHash?)` → `AvatarMintRecord`:

```ts
{ specHash, name, status, chain?, contract?, tokenId?, createdAt }
```

- `status`: `'registered'` (default) → `'minted'` (firma on-chain OK) | `'failed'`.
- Idempotente: re-registrar el mismo `(user, spec)` devuelve el registro existente, nunca duplica.

## Separación forge (gratis) vs mint (pagado/futuro)

- **Forge** (`forgeFromSeed`, botón Dices): preview determinista, gratis, sin registro.
- **Register/mint** (botón Hexágono): crea el registro del activo. Hoy status `registered`; la firma on-chain (`chain`, `contract`, `token_id`) se completa cuando se elija red y contrato — los campos ya existen en schema y record.

## Pendiente para mint real

1. Elegir cadena/contrato autoritativo (ByeBut Chain L1 vs Solana — ya existe infra de ambos).
2. Endpoint server-side `POST /api/v1/avatars/mint` que firme y actualice `status='minted'` + `token_id` (la firma nunca debe ser client-side).
3. Render del avatar a imagen para `metadata.image`.
4. Marketplace/transferencia (secondary sales).
